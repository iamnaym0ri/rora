import { heldTextItems, heldTextReceipt } from '../../../platform/heldText.js';

export const mainMessageHeldTarget = threadId => ({ surface: 'main_dm', target: { type: 'main_thread', id: String(threadId) }, context: { threadId: String(threadId) } });
const editTarget = messageId => ({ surface: 'main_dm', target: { type: 'main_message', id: String(messageId) }, context: { messageId: String(messageId) } });

export function mainMessageHeldItems(data, scope, messages) {
  if (!scope || data?.ok !== true || !Array.isArray(data.items)) throw Error('Review status is unavailable.');
  // .5 keeps threadId even for unloaded edits. Older records still require a
  // canonical loaded message; equal text never establishes identity.
  const ids = new Set(messages.filter(row => row?.id != null && !row.pending && !row.failed
    && String(row.threadId) === scope.target.id).map(row => String(row.id)));
  const items = data.items.filter(item => item?.surface === scope.surface && (item.kind === 'edit'
    ? item.target?.type === 'main_message' && (item.context?.threadId === scope.target.id || item.context?.threadId == null && ids.has(item.target.id)) && item.context?.messageId === item.target.id
    : item.target?.type === scope.target.type && item.target.id === scope.target.id && item.context?.threadId === scope.target.id));
  if (new Set(items.map(item => item.heldId)).size !== items.length) throw Error('Review status is unavailable.');
  return items.flatMap(item => heldTextItems({ ok: true, items: [item] }, item.kind === 'edit' ? editTarget(item.target.id) : scope));
}

// Use the original submission, including after a restart. Never correlate a
// message by its text, and never treat a review receipt as a delivered row.
export function mainMessageHeldReceipt(response, job, { kind = 'create' } = {}) {
  if ((response?.status === 202 || response?.data?.held === true || response?.reconciled) && response?.data?.code !== 'content_held'
    && !response?.data?.payload?.id && !response?.data?.id) {
    throw Error('The review receipt could not be matched. Your saved text is kept.');
  }
  const snapshot = job.actions?.get?.()?.snapshot;
  const fields = Array.isArray(snapshot?.fields) ? Object.fromEntries(snapshot.fields) : snapshot?.fields || {};
  const payload = job.payload;
  const text = typeof FormData !== 'undefined' && payload instanceof FormData ? payload.get('text')
    : payload?.text ?? fields.text ?? job.row?.body ?? '';
  if (kind === 'edit' && job.messageId == null && response?.data?.code === 'content_held') throw Error('The edited message could not be matched. Your saved text is kept.');
  return heldTextReceipt(response, kind === 'edit' ? editTarget(job.messageId) : mainMessageHeldTarget(job.threadId), { kind, text, recovered: Boolean(response?.reconciled) });
}
