import { heldTextReceipt } from '../../../platform/heldText.js';

export const mainMessageHeldTarget = threadId => ({ surface: 'main_dm', target: { type: 'main_thread', id: String(threadId) } });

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
  return heldTextReceipt(response, mainMessageHeldTarget(job.threadId), { kind, text, recovered: Boolean(response?.reconciled) });
}
