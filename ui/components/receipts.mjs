import { esc } from '../lib.mjs';

function receiptLines(record) {
  const { git } = record;
  const lines = [
    record.task, `Request: ${record.kind} · ${record.id}`, `Resolved: ${record.at}`,
    record.complete ? 'All recorded steps and criteria complete' : 'Incomplete steps or evidence',
    `Revision at resolution: ${git?.revision ?? 'unavailable'}`,
  ];
  if (git) {
    lines.push(`Branch: ${git.branch ?? 'detached'} · ${git.dirty ? 'uncommitted changes' : 'clean'}`);
    if (git.upstream) lines.push(`Cached upstream: ${git.upstream} ${git.aheadBehind ?? ''}`);
  }
  lines.push('Remote delivery unconfirmed', '', 'Steps');
  for (const step of record.steps) lines.push(`[${step.checked ? 'x' : ' '}] ${step.text}`);
  if (record.criteria.length) lines.push('', 'Reported checks');
  for (const item of record.criteria) lines.push(`${item.label}: ${item.evidence || 'missing evidence'}`);
  if (record.note) lines.push('', 'Resolution note', record.note);
  return lines.join('\n');
}

export function receiptMarkdown(record) {
  const body = receiptLines(record).replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return '# Plan Live completion receipt\n\n' + body.split(/\r\n?|\n/).map(line => '    ' + line).join('\n') + '\n';
}

export function renderReceipts(records) {
  if (!records.length) return '';
  return '<div class="receipts">' + records.map(record =>
    `<details data-receipt="${esc(record.id)}"><summary>${record.complete ? 'Completion' : 'Partial'} receipt · ${esc(record.at)}</summary>`
    + `<pre>${esc(receiptLines(record))}</pre>`
    + '<button class="btn" data-act="compare-receipt">Compare now</button> '
    + '<button class="btn" data-act="receipt-md">Markdown</button> '
    + '<button class="btn" data-act="receipt-json">JSON</button><p role="status"></p></details>'
  ).join('') + '</div>';
}
