import { ACTION_MAX_AGE, ACTION_MAX_ATTEMPTS } from '../../platform/reliableActions.js';

export const normalizeRecipientQuery = value => String(value || '').trim().replace(/^@+/, '').toLowerCase();

export function mergeRecipients(previous, incoming) {
  const rows = new Map(previous.map(row => [String(row.userId), row]));
  for (const row of incoming || []) {
    if (!Number.isSafeInteger(Number(row.userId)) || Number(row.userId) <= 0 || !row.username) continue;
    rows.set(String(row.userId), { ...row, userId: Number(row.userId) });
  }
  return [...rows.values()];
}

// The status URL is already scoped to this account and operation. A recovered
// result need not expose the now-private source preview; its canonical message
// and thread identify the committed delivery. Never match on text or a title.
export function acknowledgedShare(response, pending) {
  const data = response?.data, fields = pending?.snapshot?.fields;
  if (!pending?.id || !fields?.friendId || !fields.contentId || !['verse_post', 'profile', 'verse'].includes(fields.contentType)) return null;
  if (response.reconciled === true) {
    if (data?.threadId && data?.payload?.id) return { messageId: String(data.payload.id), threadId: String(data.threadId) };
    return null;
  }
  return data?.shared === true && data.committed === true && data.messageId && data.threadId
    && String(data.operationId) === pending.id && String(data.deliveredToUserId) === String(fields.friendId)
    ? { messageId: String(data.messageId), threadId: String(data.threadId) } : null;
}

// Release 2.2.19c follow-up (owner: "the failed test from last time still isnt gone, there is an x on the available
// friends"). A saved share the server definitely refused ('failed': an explicit rejection of its first POST, recorded
// by reliableActions only when nothing committed) sent nothing, so its record holds nothing to recover. It must not
// block that recipient for good: the sheet clears it when it opens, and a tap on its X starts a fresh share (a new
// operation). An uncertain record ('unknown', 'sending') is untouched: it may have been sent.
export const REFUSED_SHARE_LABEL = 'Not sent: the share was refused. Tap to try again.';
export function refusedShare(row) {
  return Boolean(row && row.state === 'failed' && !row.committedUnavailable && !row.removal);
}
/** A recipient row's state: a refused share can be tried again afresh, unless the recipient cannot access the post. */
export function recipientDeliveryState(row, now = Date.now()) {
  if (refusedShare(row) && row.failureCode !== 'share_recipient_post_access_denied') return { retry: true, label: REFUSED_SHARE_LABEL };
  return shareDeliveryState(row, now);
}

// Start each independent recipient together. A retry uses the saved handle,
// whose engine checks status before any repeat write. Never recreate its body.
export async function deliverShares(handles, { contentId, contentType, owns, progress, onSent }) {
  return Promise.all(handles.map(async ({ handle, friend }) => {
    if (!owns()) return false;
    progress(friend.userId, { status: 'sending' });
    try {
      let saved = handle.get();
      // A refused share sent nothing: release its record and send this recipient afresh (a new operation id).
      if (refusedShare(saved) && handle.clear()) saved = null;
      if (saved && !shareDeliveryState(saved)?.retry) throw new Error('Delivery cannot be retried safely');
      if (!saved) await handle.prepare({ friendId: friend.userId, contentId: String(contentId), contentType });
      if (!owns()) return false;
      const response = await handle.send();
      const receipt = acknowledgedShare(response, handle.get());
      if (!owns()) return false;
      if (!receipt || !handle.clear()) throw new Error('Delivery not confirmed');
      progress(friend.userId, { status: 'sent', label: 'Sent' });
      // A UI callback cannot turn a committed receipt into a failed send.
      try { onSent?.({ ...receipt, friendId: friend.userId }); } catch { /* Receipt already confirmed. */ }
      return true;
    } catch {
      if (owns()) progress(friend.userId, { status: 'failed', ...(recipientDeliveryState(handle.get()) || { retry: true, label: 'Could not save this share. Tap to retry.' }) });
      return false;
    }
  }));
}

export function shareDeliveryState(row, now = Date.now()) {
  if (!row) return null;
  if (row.committedUnavailable) return { retry: false, label: 'Sent. This content is no longer available.' };
  if (row.stopped) return { retry: false, label: row.state === 'failed' ? 'Not sent.' : 'Further attempts stopped. This share may already have been sent.' };
  if (row.failureCode === 'share_recipient_post_access_denied') return { retry: false, label: 'This person cannot access this post. It was not shared.' };
  if (row.state === 'failed') return { retry: false, label: 'This share was not sent. Access or delivery was refused.' };
  if (row.state === 'confirmed') return { retry: false, label: 'Delivery details could not be refreshed yet.' };
  if ([401, 403, 404, 409, 410].includes(row.failureStatus) || ['operation_expired', 'idempotency_conflict', 'operation_cancelled'].includes(row.failureCode)
    || now - row.at > ACTION_MAX_AGE || row.attempts >= ACTION_MAX_ATTEMPTS) return { retry: false, label: 'This saved share cannot be retried safely. Its delivery information is kept.' };
  return { retry: true, label: 'Delivery not confirmed.' };
}
