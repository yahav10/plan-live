import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitSnapshot, completionReceipt, compareReceipt } from '../../server/receipts.mjs';
import { parse } from '../../server/parse.mjs';
import { renderReceipts, receiptMarkdown } from '../../ui/components/receipts.mjs';

test('Git snapshots cover the repository, excluding only the review file', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'plan-live-git-'));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  mkdirSync(join(cwd, 'plans'));
  const plan = join(cwd, 'plans', 'task.md');
  assert.equal(await gitSnapshot(plan), null);
  git('init', '-q', '-b', 'example');
  writeFileSync(plan, '### Task 1: Test');
  git('add', '.');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'test(receipts): fixture');
  writeFileSync(join(cwd, 'plans', 'task.review.json'), '{}');
  const snapshot = await gitSnapshot(plan);
  assert.equal(snapshot.revision, git('rev-parse', 'HEAD'));
  assert.equal(snapshot.branch, 'example');
  assert.equal(snapshot.dirty, false);
  assert.equal(snapshot.upstream, null);
  writeFileSync(join(cwd, 'change'), 'new');
  assert.equal((await gitSnapshot(plan)).dirty, true);
});

test('receipts preserve evidence and distinguish incomplete, changed and uncertain work', () => {
  const section = parse('### Task 1: Test\n- [x] Build\n#### Acceptance criteria\n- [x] Safe\n#### Evidence\n- Safe: <img src=x>\n').sections[0];
  const git = { revision: 'abc', branch: 'branch', dirty: false, upstream: null };
  const receipt = completionReceipt(section, git);
  assert.equal(receipt.complete, true);
  assert.match(compareReceipt(receipt, section, git), /matches/);
  assert.match(compareReceipt(receipt, section, { ...git, revision: 'xyz' }), /changed/);
  assert.match(compareReceipt(receipt, section, { ...git, dirty: true }), /uncommitted/i);
  assert.match(compareReceipt(receipt, section, null), /unavailable/i);
  section.contract.criteria[0].evidence = null;
  assert.equal(completionReceipt(section, null).complete, false);
  assert.match(compareReceipt(receipt, section, git), /changed/);
  const record = { ...receipt, at: '2026-12-12', id: 'c_1', kind: 'verify', note: '<script>alert(1)</script>' };
  const html = renderReceipts([record]);
  assert.doesNotMatch(html, /<img|<script/);
  assert.match(html, /&lt;img/);
  assert.match(receiptMarkdown(record), /abc/);
  assert.doesNotMatch(receiptMarkdown(record), /<img|<script/);
});
