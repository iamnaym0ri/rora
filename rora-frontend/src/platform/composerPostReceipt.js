import { sameAttachmentSource } from '../main/messages/lib/mainAttachmentActions.js';

export const COMPOSER_STAGE_VERSION = 'composer-stage-2026-11-01.3';
export const composerStageVersion = value => [COMPOSER_STAGE_VERSION, 'composer-stage-2026-11-01.2'].includes(value);
const postId = value => (typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value))
  || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0);

// A status read is already bound to the session, destination, operation, slot
// and exact source. Never correlate by caption, newest post or a media URL.
export function composerPostSlot(data, item, now) {
  if (!composerStageVersion(data?.contract)) return { state: 'unknown' };
  const stored = data.state === 'stored' && data.media?.slot === item.slot
    && sameAttachmentSource(data.media?.source, item.source);
  const published = data.state === 'published' && data.reconciliationRequired === true;
  if (data.contract === COMPOSER_STAGE_VERSION && data.consumer != null) {
    const consumer = data.consumer;
    if (consumer.state === 'post' && postId(consumer.post?.id)
      && ['posted', 'removed', 'unavailable'].includes(consumer.post.state)
      && (stored || published || data.state === 'consumed')) {
      return { state: 'post', id: String(consumer.post.id), postState: consumer.post.state };
    }
    if (consumer.state === 'unknown' && published) return { state: 'committed_unknown' };
    if (consumer.state !== 'none' || !stored) return { state: 'unknown' };
  }
  // A server without migration 47 may still omit consumer. The existing
  // database constraint allows only a same-stage/key retry from stored.
  if (published) return { state: 'committed_unknown' };
  if (stored && Date.parse(data.expiresAt) > now) {
    // composer-stage .3 consumer `none` is the server's own answer that no post consumed this stage.
    return data.contract === COMPOSER_STAGE_VERSION && data.consumer?.state === 'none'
      ? { state: 'stored', unconsumed: true } : { state: 'stored' };
  }
  // Absent also describes a different owner/destination. It is not a receipt
  // proving that a dispatched Create did nothing.
  return { state: 'unknown' };
}

export function composerPostReceipt(slots) {
  if (!slots.length) return { state: 'unknown' };
  if (slots.every(slot => slot.state === 'post' && slot.id === slots[0].id
    && slot.postState === slots[0].postState)) {
    return { state: 'published', receipt: { data: { postId: slots[0].id, postState: slots[0].postState } } };
  }
  if (slots.every(slot => slot.state === 'stored')) {
    return slots.every(slot => slot.unconsumed) ? { state: 'stored', unconsumed: true } : { state: 'stored' };
  }
  // Any proof of consumption fences the whole request, even when another
  // slot is temporarily unreadable or returns a different parent/state.
  if (slots.some(slot => ['post', 'committed_unknown'].includes(slot.state))) {
    return { state: 'published', receiptUnavailable: true };
  }
  return { state: 'unknown' };
}
