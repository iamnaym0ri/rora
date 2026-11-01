import { supabase } from '../../shared/db.js';
import { OPERATION_RETENTION_MS } from '../reliability/operationIdentity.js';
import { logger } from '../../shared/logger.js';

const DAY = 24 * 3600_000;
const boundedLimit = (value) => Math.min(200, Math.max(1, Number(value) || 100));
const checked = ({ data, error }) => { if (error) throw error; return data || []; };

// Invoked under the existing essential_worker_v1 lease. Each tick is bounded;
// predicates are repeated on delete so a refreshed/rebound record survives.
export async function cleanupReliableActionReceipts({ db = supabase, now = Date.now(), limit = 100 } = {}) {
  const cutoff = new Date(now - OPERATION_RETENTION_MS).toISOString();
  const rows = checked(await db.from('client_operation_receipts').select('user_id,kind,operation_id')
    .lt('created_at', cutoff).order('created_at').limit(boundedLimit(limit)));
  let completed = 0;
  for (const row of rows) {
    completed += checked(await db.from('client_operation_receipts').delete()
      .eq('user_id', row.user_id).eq('kind', row.kind).eq('operation_id', row.operation_id)
      .lt('created_at', cutoff).select('operation_id')).length;
  }
  const native = await db.rpc('expire_verse_dm_operations_v1', { p_limit: boundedLimit(limit) });
  if (native.error) throw native.error;
  // CS6-ROOM-RETRY (migration 22): keyed room send receipts and tombstones, the same 30 days. A database
  // without 22 yet has neither table: skipped, never an error for the rest of this tick.
  let roomExpired = 0;
  for (const [table, column] of [['verse_chat_operation_receipts', 'created_at'], ['verse_chat_operation_tombstones', 'cancelled_at']]) {
    const read = await db.from(table).select('user_id,operation_id').lt(column, cutoff).order(column).limit(boundedLimit(limit));
    if (read.error && ['42P01', 'PGRST205'].includes(String(read.error.code))) continue;
    for (const row of checked(read)) {
      roomExpired += checked(await db.from(table).delete()
        .eq('user_id', row.user_id).eq('operation_id', row.operation_id).lt(column, cutoff).select('operation_id')).length;
    }
  }
  return { completed, nativeExpired: Number(native.data) || 0, ...(roomExpired ? { roomExpired } : {}) };
}

export async function cleanupPushRetention({ db = supabase, now = Date.now(), limit = 100, env = process.env } = {}) {
  const days = (value, floor) => Math.max(floor, Number.isFinite(Number(value)) ? Number(value) : floor);
  const deliveryCutoff = new Date(now - days(env.RORA_PUSH_DELIVERY_RETENTION_DAYS, 30) * DAY).toISOString();
  const installationCutoff = new Date(now - days(env.RORA_PUSH_INSTALLATION_RETENTION_DAYS, 90) * DAY).toISOString();
  const deliveries = checked(await db.from('push_deliveries').select('id')
    .not('terminal_at', 'is', null).lt('terminal_at', deliveryCutoff)
    .order('terminal_at').limit(boundedLimit(limit)));
  let completed = 0;
  if (deliveries.length) completed += checked(await db.from('push_deliveries').delete()
    .in('id', deliveries.map(row => row.id)).not('terminal_at', 'is', null)
    .lt('terminal_at', deliveryCutoff).select('id')).length;
  const retired = `disabled_at.lt.${installationCutoff},and(user_id.is.null,detached_at.lt.${installationCutoff})`;
  const installations = checked(await db.from('push_installations').select('id')
    .or(retired).order('id').limit(boundedLimit(limit)));
  if (installations.length) completed += checked(await db.from('push_installations').delete()
    .in('id', installations.map(row => row.id)).or(retired).select('id')).length;
  return { completed };
}

/** Manual entrypoints share the scheduler's lease, so a cron cannot overlap it. */
export async function runMobileRetentionOnce(kind, { db = supabase } = {}) {
  const run = { action_receipts: cleanupReliableActionReceipts, push_retention: cleanupPushRetention }[kind];
  if (!run) throw new Error('unknown_mobile_retention_job');
  const name = `essential.${kind}`;
  const lease = async (action, token, summary = {}) => {
    const { data, error } = await db.rpc('essential_worker_v1', {
      p_name: name, p_action: action, p_token: token, p_summary: summary,
    });
    if (error) throw error;
    return data;
  };
  const claim = await lease('claim', null);
  if (!claim) return { skipped: 'leased_or_not_due' };
  let lost = false;
  const renewal = setInterval(() => { void lease('renew', claim.token).catch(() => { lost = true; }); }, 30_000);
  renewal.unref?.();
  try {
    const result = await run({ db });
    if (lost) throw Object.assign(new Error('worker_claim_lost'), { code: 'worker_claim_lost' });
    await lease('succeeded', claim.token, result);
    logger.info({ worker: name, ...result }, 'Mobile retention completed');
    return result;
  } catch (error) {
    await lease('failed', claim.token, { code: 'mobile_retention_failed' }).catch(() => {});
    throw error;
  } finally { clearInterval(renewal); }
}
