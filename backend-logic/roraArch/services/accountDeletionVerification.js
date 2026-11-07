import { supabase } from '../../shared/db.js';
import { sendDeletionVerificationAlert } from './maintenanceOperatorAlert.js';

// Completion and inventory are committed by finish_account_purge_v2. Delivery
// is retryable and never required before erasure. No subject fields are read.
export async function maintainDeletionVerifications({ db = supabase, alert = sendDeletionVerificationAlert, now = Date.now } = {}) {
  const expired = new Date(now() - 90 * 86400000).toISOString();
  const pruned = await db.from('account_deletion_verifications').delete()
    .eq('state', 'verified').lt('verified_at', expired);
  if (pruned.error) throw Object.assign(new Error('Verification retention unavailable'), { code: 'deletion_verification_unavailable' });
  // PS-LEGAL-API-DEL-ALERT (round 2.2.6): every completed deletion that still awaits the operator's verification is
  // read, not only the unalerted ones, so the sweep can report it. A delivered alert is not a resolved review: the
  // job stays non-ok (deletion_review_pending) until each item is verified. Bounded, ids and revisions only.
  const { data, error } = await db.from('account_deletion_verifications').select('request_id,revision,alerted_at')
    .not('completed_at', 'is', null).neq('state', 'verified').order('completed_at').limit(200);
  if (error) throw Object.assign(new Error('Verification notification unavailable'), { code: 'deletion_verification_unavailable' });
  const awaitingReview = data?.length || 0;
  const unalerted = (data || []).filter((item) => item.alerted_at == null);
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
