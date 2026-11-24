import { supabase } from '../../shared/db.js';
import { logger } from '../../shared/logger.js';
import { sendDeletionVerificationAlert } from './maintenanceOperatorAlert.js';
import { runSystemDeletionChecks } from './deletionSystemCheck.js';

// At most this many first alerts are acknowledged per run; the rest are read on the next run (oldest first).
const UNALERTED_BATCH = 200;
// REFINEMENT #2752: what still needs a person. Copies found (by the automatic check or a person), and open items the
// automatic check could not verify (an unreadable check, a legal hold, a child-safety record). An item waiting for a
// documented copy window is normal and is not counted here.
export const EXCEPTION_FILTER = 'state.eq.copies_found,and(state.eq.pending,system_outcome.eq.exception)';
const dailyLine = { day: null };

// Completion and inventory are committed by finish_account_purge_v2. Delivery
// is retryable and never required before erasure. No subject fields are read.
export async function maintainDeletionVerifications({ db = supabase, alert = sendDeletionVerificationAlert, now = Date.now,
  check = runSystemDeletionChecks, log = logger, daily = dailyLine } = {}) {
  const expired = new Date(now() - 90 * 86400000).toISOString();
  const pruned = await db.from('account_deletion_verifications').delete()
    .eq('state', 'verified').lt('verified_at', expired);
  if (pruned.error) throw Object.assign(new Error('Verification retention unavailable'), { code: 'deletion_verification_unavailable' });
  // REFINEMENT #2752 (owner, 24 Nov): the system checks each completed deletion itself and records the outcome.
  const system = await check({ db, now });
  // PS-LEGAL-API-DEL-ALERT / PS-LEGAL-API-761: the count of ALL exceptions and the bounded read of the UNALERTED ones
  // are separate queries, so older already-alerted exceptions can never starve a new one's first alert.
  const exceptions = (query) => query.not('completed_at', 'is', null).or(EXCEPTION_FILTER);
  const total = await exceptions(db.from('account_deletion_verifications').select('request_id', { count: 'exact', head: true }));
  if (total.error || !Number.isFinite(Number(total.count))) throw Object.assign(new Error('Verification notification unavailable'), { code: 'deletion_verification_unavailable' });
  const awaitingReview = Number(total.count);
  const { data, error } = await exceptions(db.from('account_deletion_verifications').select('request_id,revision'))
    .is('alerted_at', null).order('completed_at').limit(UNALERTED_BATCH);
  if (error) throw Object.assign(new Error('Verification notification unavailable'), { code: 'deletion_verification_unavailable' });
  const unalerted = data || [];
  let alertsPending = 0;
  // The owner is told once per exception (durable alerted_at), never for a deletion that is only waiting.
  if (unalerted.length) {
    const result = await alert({ count: unalerted.length });
    if (!result?.sent) alertsPending = unalerted.length;
    else for (const item of unalerted) {
      // A concurrently reported copy increments revision and must keep its alert.
      const ack = await db.from('account_deletion_verifications').update({ alerted_at: new Date(now()).toISOString() })
        .eq('request_id', item.request_id).eq('revision', item.revision).is('alerted_at', null);
      if (ack.error) alertsPending += 1;
    }
  }
  // At most one quiet line a day with counts (no ids): waiting for a window is normal and never warns per run.
  const day = new Date(now()).toISOString().slice(0, 10);
  if (daily.day !== day) {
    const waiting = await db.from('account_deletion_verifications').select('request_id', { count: 'exact', head: true })
      .not('completed_at', 'is', null).eq('state', 'pending').eq('system_outcome', 'waiting');
    if (!waiting.error) {
      daily.day = day;
      log.info({ context: 'deletion.verification', waiting: Number(waiting.count) || 0, exceptions: awaitingReview,
        verifiedBySystem: system.verified, checked: system.checked }, 'Deletion verification daily counts');
    }
  }
  // A check that could not be read or recorded this run is retried next run; the job reports it meanwhile.
  if (system.unrecorded > 0) throw Object.assign(new Error('Deletion verification check unavailable'), { code: 'deletion_verification_unavailable' });
  return { alertsPending, awaitingReview };
}
