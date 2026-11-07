import { supabase } from '../../shared/db.js';
import { sendDeletionVerificationAlert } from './maintenanceOperatorAlert.js';

// At most this many first alerts are acknowledged per run; the rest are read on the next run (oldest first).
const UNALERTED_BATCH = 200;

// Completion and inventory are committed by finish_account_purge_v2. Delivery
// is retryable and never required before erasure. No subject fields are read.
export async function maintainDeletionVerifications({ db = supabase, alert = sendDeletionVerificationAlert, now = Date.now } = {}) {
  const expired = new Date(now() - 90 * 86400000).toISOString();
  const pruned = await db.from('account_deletion_verifications').delete()
    .eq('state', 'verified').lt('verified_at', expired);
  if (pruned.error) throw Object.assign(new Error('Verification retention unavailable'), { code: 'deletion_verification_unavailable' });
  // PS-LEGAL-API-DEL-ALERT (round 2.2.6): every completed deletion that still awaits the operator's verification counts,
  // not only the unalerted ones, so the sweep can report it. A delivered alert is not a resolved review: the job stays
  // non-ok (deletion_review_pending) until each item is verified.
  // PS-LEGAL-API-761 (iMac #2152): the count of ALL awaiting reviews and the bounded read of the UNALERTED ones are
  // separate queries, so older already-alerted reviews can never starve a new item's first alert.
  const awaiting = (query) => query.not('completed_at', 'is', null).neq('state', 'verified');
  const total = await awaiting(db.from('account_deletion_verifications').select('request_id', { count: 'exact', head: true }));
  if (total.error || !Number.isFinite(Number(total.count))) throw Object.assign(new Error('Verification notification unavailable'), { code: 'deletion_verification_unavailable' });
  const awaitingReview = Number(total.count);
  const { data, error } = await awaiting(db.from('account_deletion_verifications').select('request_id,revision'))
    .is('alerted_at', null).order('completed_at').limit(UNALERTED_BATCH);
  if (error) throw Object.assign(new Error('Verification notification unavailable'), { code: 'deletion_verification_unavailable' });
  const unalerted = data || [];
  if (!unalerted.length) return { alertsPending: 0, awaitingReview };
  // The owner is told when the review is first needed (durable alerted_at), never again for the same item.
  const result = await alert({ count: unalerted.length });
  if (!result?.sent) return { alertsPending: unalerted.length, awaitingReview };
  let alertsPending = 0;
  for (const item of unalerted) {
    // A concurrently reported copy increments revision and must keep its alert.
    const ack = await db.from('account_deletion_verifications').update({ alerted_at: new Date(now()).toISOString() })
      .eq('request_id', item.request_id).eq('revision', item.revision).is('alerted_at', null);
    if (ack.error) alertsPending += 1;
  }
  return { alertsPending, awaitingReview };
}
