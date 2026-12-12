import { esc } from '../lib.mjs';
import { icon } from '../icons.mjs';

const unfinished = p => p.total > 0 && p.done < p.total;
const nodeOf = (model, sectionId) => model.graph.nodes.find(n => n.sectionId === sectionId);

export const runnable = (model, sectionId) => {
  const n = nodeOf(model, sectionId);
  return !!n && unfinished(n.progress);
};

export function blockedBy(model, sectionId) {
  const n = nodeOf(model, sectionId);
  if (!n) return [];
  return model.graph.edges.filter(e => e[1] === n.key)
    .map(e => model.graph.nodes.find(x => x.key === e[0]))
    .filter(x => x && unfinished(x.progress))
    .map(x => x.key);
}

export function runState(comments, sectionId, kind = 'run') {
  const open = comments.find(c => c.kind === kind && c.anchor.sectionId === sectionId && (c.status === 'draft' || c.status === 'queued'));
  return open ? open.status : null;
}

export function renderRunButton({ model, sectionId, comments }) {
  if (!runnable(model, sectionId)) return '';
  const st = runState(comments, sectionId);
  const disabled = st || runState(comments, sectionId, 'verify');
  const label = st === 'draft' ? 'Queued' : st === 'queued' ? 'Running…' : `${icon('play', 11)} Run`;
  return `<button class="run${st ? ' on' : ''}" data-act="run" data-sec="${esc(sectionId)}"${disabled ? ' disabled' : ''}>${label}</button>`;
}

export function renderVerification({ contract, id }, comments) {
  if (!contract) return '';
  const { criteria } = contract;
  const complete = item => item.checked && item.evidence;
  const count = criteria.filter(complete).length;
  const state = runState(comments, id, 'verify');
  const label = state === 'draft' ? 'Queued' : state === 'queued' ? 'Verifying…' : 'Verify';
  const disabled = state || runState(comments, id);
  const rows = criteria.map(item => {
    const status = complete(item) ? 'Checked with evidence' : item.checked ? 'Missing evidence' : 'Pending';
    return `<li><strong>${esc(item.label)}</strong><span>${status}</span>`
      + (item.evidence ? `<p>${esc(item.evidence)}</p>` : '') + '</li>';
  }).join('');
  return `<div class="verification"><details><summary>Verification <b>${count}/${criteria.length}</b>`
    + `<progress aria-label="Checked criteria with evidence" value="${count}" max="${criteria.length}"></progress></summary>`
    + `<ul>${rows}</ul></details><button class="btn" data-act="verify" data-sec="${esc(id)}"${disabled ? ' disabled' : ''}>${label}</button></div>`;
}
