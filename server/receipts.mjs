import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { basename, dirname } from 'node:path';
import { reviewPathFor } from './review-store.mjs';

const execute = promisify(execFile);

export async function gitSnapshot(planPath) {
  try {
    const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1' };
    for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete env[key];
    const { stdout } = await execute('git', [
      '-c', 'core.fsmonitor=false', 'status', '--porcelain=v2', '--branch', '--no-renames',
      '--untracked-files=normal', '--', ':/', ':(exclude,literal)' + basename(reviewPathFor(planPath)),
    ], { cwd: dirname(planPath), env, timeout: 3000 });
    const headers = Object.fromEntries([...stdout.matchAll(/^# branch\.(\w+) (.+)$/gm)].map(match => [match[1], match[2]]));
    return {
      revision: headers.oid === '(initial)' ? null : headers.oid,
      branch: headers.head === '(detached)' ? null : headers.head,
      dirty: /^[12u?] /m.test(stdout),
      upstream: headers.upstream ?? null,
      aheadBehind: headers.ab ?? null,
    };
  } catch {
    return null;
  }
}

export function completionReceipt(section, git) {
  const criteria = (section.contract?.criteria ?? []).map(({ label, checked, evidence }) => ({ label, checked, evidence }));
  const steps = section.blocks.flatMap(block => block.type === 'list'
    ? block.items.filter(item => item.task).map(item => ({ text: item.text, checked: item.task.checked })) : []);
  const complete = steps.length > 0 && steps.every(step => step.checked) && criteria.every(item => item.checked && item.evidence);
  return { version: 1, task: section.heading, steps, criteria, complete, git };
}

export function compareReceipt(receipt, section, git) {
  if (!section) return 'Task no longer available.';
  const current = completionReceipt(section, git);
  if (JSON.stringify([current.task, current.steps, current.criteria]) !== JSON.stringify([receipt.task, receipt.steps, receipt.criteria])) {
    return 'Task or evidence changed. Check again.';
  }
  if (!receipt.git?.revision || !git?.revision) return 'Git revision unavailable. Cannot compare.';
  if (git.revision !== receipt.git.revision) return 'Revision changed. Check again.';
  if (git.dirty || receipt.git.dirty) return 'Uncommitted changes prevent a reliable comparison.';
  return 'Clean revision matches the receipt.';
}
