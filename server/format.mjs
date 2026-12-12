const anchorText = a => `§ ${a.sectionId}${a.taskId && a.quote ? ` › task "${a.quote}"` : ''}`;

const shellQuote = s => `'${String(s).replace(/'/g, `'\\''`)}'`;

const OUTLINE_MAX = 60;

function planRanges(model, lineCount) {
  const secs = model.sections;
  const introEnd = secs.length ? secs[0].line - 1 : lineCount;
  const byId = new Map(secs.map(s => [s.id, [s.line, s.endLine]]));
  if (introEnd >= 1) byId.set('intro', [1, introEnd]);
  const outline = [...(introEnd >= 1 ? [[1, introEnd, 'intro']] : []), ...secs.map(s => [s.line, s.endLine, s.heading])];
  return { byId, outline };
}

export function formatBatch({ batch, comments, plan, cli, model, lineCount = 0 }) {
  const byId = new Map(comments.map(c => [c.id, c]));
  const items = batch.commentIds.map(id => byId.get(id)).filter(Boolean);
  const run = `node "${cli}"`;
  const out = [
    `plan-live review batch ${batch.id} for ${plan} — ${items.length} comment${items.length === 1 ? '' : 's'}.`,
    'For each comment: edit the plan as needed (or decide to decline), then run:',
    `  ${run} resolve ${shellQuote(plan)} <id> --status resolved|declined --note "<one line>"`,
    `When every comment is resolved, restart the watcher in the background: ${run} watch ${shellQuote(plan)}`,
    '',
  ];
  const ranges = model ? planRanges(model, lineCount) : null;
  if (ranges) {
    out.push('Plan outline (line numbers as of this batch; they shift after edits, so re-read before editing):');
    for (const [a, b, title] of ranges.outline.slice(0, OUTLINE_MAX)) out.push(`  ${a}-${b} ${title}`);
    if (ranges.outline.length > OUTLINE_MAX) out.push(`  ... and ${ranges.outline.length - OUTLINE_MAX} more sections`);
    out.push('');
  }
  for (const c of items) {
    out.push(`[${c.id}] ${c.kind} on ${anchorText(c.anchor)}${c.orphaned ? ' (anchor no longer found in the plan)' : ''}`);
    if (ranges) {
      const r = c.orphaned ? null : ranges.byId.get(c.anchor.sectionId);
      out.push(r ? `  context: lines ${r[0]}-${r[1]}` : '  context: not found, read the whole plan');
    }
    if (c.kind === 'run' || c.kind === 'verify') {
      const contract = !c.orphaned && model?.sections.find(section => section.id === c.anchor.sectionId)?.contract;
      if (c.kind === 'verify') {
        out.push('  Verification only. Never execute implementation steps or modify project files. Only update acceptance checkboxes and evidence in this plan. If the task or criteria have disappeared, decline.');
        if (!contract) {
          out.push('  Missing contract. Decline this request without making changes.', '');
          continue;
        }
      }
      if (contract) {
        const missing = contract.criteria.filter(item => !item.evidence).map(item => item.line);
        out.push('  Verify every acceptance criterion against the current work, including checked items. Record observed proof under #### Evidence as "- Exact criterion label: result" before ticking each criterion. Stop and decline if verification fails or is unavailable.');
        if (missing.length) out.push(`  Evidence missing for criteria on lines ${missing.join(', ')}.`);
      }
      if (c.kind === 'verify') {
        out.push('');
        continue;
      }
      out.push('  Execute this section: work through its unchecked steps in order, tick each checkbox in the plan as you finish it, and stop at the first step you cannot complete (say why in the resolve note).', '');
      continue;
    }
    if (c.anchor.quote && !c.anchor.taskId) out.push(`  quote: "${c.anchor.quote}"`);
    if (c.kind === 'suggestion') {
      out.push(`  replace: "${c.anchor.quote ?? ''}"`);
      out.push(`  with:    "${c.replacement}"`);
    }
    out.push(...c.body.split('\n').map(l => `  > ${l}`), '');
  }
  return out.join('\n').trimEnd();
}

export function formatRejections({ revisions, comments, plan }) {
  const lines = [`plan-live: review outcomes for ${plan}`];
  for (const r of revisions) {
    const who = r.commentId ?? 'an unlinked change';
    const change = `"${r.hunk.bLines.join(' / ') || '(deletion)'}"`;
    if (r.status === 'rejected') lines.push(`- The user rejected your change for ${who} (${change}); it was reverted; do not re-apply it.`);
    if (r.status === 'conflict') lines.push(`- The user rejected ${change} but plan-live could not undo ${r.id} automatically; revert it by hand in the plan.`);
  }
  return lines.join('\n');
}
