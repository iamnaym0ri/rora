import { supabase } from '../../shared/db.js';
import { sendDeletionVerificationAlert } from './maintenanceOperatorAlert.js';

// Completion and inventory are committed by finish_account_purge_v2. Delivery
// is retryable and never required before erasure. No subject fields are read.
export async function maintainDeletionVerifications({ db = supabase, alert = sendDeletionVerificationAlert, now = Date.now } = {}) {
  const expired = new Date(now() - 90 * 86400000).toISOString();
  const pruned = await db.from('account_deletion_verifications').delete()
    .eq('state', 'verified').lt('verified_at', expired);
  if (pruned.error) throw Object.assign(new Error('Verification retention unavailable'), { code: 'deletion_verification_unavailable' });
  const { data, error } = await db.from('account_deletion_verifications').select('request_id,revision')
    .not('completed_at', 'is', null).neq('state', 'verified').is('alerted_at', null).order('completed_at').limit(200);
  if (error) throw Object.assign(new Error('Verification notification unavailable'), { code: 'deletion_verification_unavailable' });
  if (!data?.length) return { alertsPending: 0 };
  const result = await alert({ count: data.length });
  if (!result?.sent) return { alertsPending: data.length };
  let alertsPending = 0;
  for (const item of data) {
    // A concurrently reported copy increments revision and must keep its alert.
    const ack = await db.from('account_deletion_verifications').update({ alerted_at: new Date(now()).toISOString() })
      .eq('request_id', item.request_id).eq('revision', item.revision).is('alerted_at', null);
    if (ack.error) alertsPending += 1;
  }
  return { alertsPending };
}
