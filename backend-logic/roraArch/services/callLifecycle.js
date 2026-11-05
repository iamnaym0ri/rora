import { supabase } from '../../shared/db.js';
import { logger } from '../../shared/logger.js';

export function callLifecycleUnavailable() {
  return Object.assign(new Error('Call state unavailable'), { status: 503, code: 'call_state_unavailable' });
}
export function lifecycleResult(result) {
  if (!result || !Object.hasOwn(result, 'session')) throw callLifecycleUnavailable();
  const s = result.session;
  if (!s || s.lifecycle_version !== 2) return result;
  if (!['ringing', 'waiting', 'answered', 'ended'].includes(result.state) || !result.serverNow) throw callLifecycleUnavailable();
  return { ...result, session: { ...s, lifecycle: {
    version: 2, state: result.state, serverNow: result.serverNow,
    startedAt: s.created_at, ringingUntil: s.ringing_until, unansweredUntil: s.unanswered_until,
    answeredAt: s.answered_at, endedAt: s.ended_at, endReason: s.end_reason,
  } } };
}
export async function transitionCall(sessionId, action = 'refresh', identity = null, db = supabase) {
  const { data, error } = await db.rpc('transition_call_v2', {
    p_session: sessionId, p_action: action,
    p_user: identity?.identityColumn === 'user_id' ? identity.identityValue : null,
    p_sub: identity?.identityColumn === 'subaccount_id' ? identity.identityValue : null,
  });
  if (error) throw callLifecycleUnavailable();
  return lifecycleResult(data);
}
export async function createLifecycleCall({ scope, verseKey, threadId, identity, operationId }, db = supabase) {
  const { data, error } = await db.rpc('create_call_v2', {
    p_scope: scope, p_verse: scope === 'verse' ? verseKey : null, p_thread: threadId,
    p_user: scope === 'main' ? identity.identityValue : null,
    p_sub: scope === 'verse' ? identity.identityValue : null, p_operation: operationId || null,
  });
  if (error) throw callLifecycleUnavailable();
  if (data?.conflict) return data;
  return lifecycleResult(data);
}

// One persisted deadline, not per-device timers. Lazy reads use the same RPC so
// a suspended/restarted worker cannot admit a caller past the deadline.
export async function drainCallLifecycle({ db = supabase, closeRoom } = {}) {
  const { data: expiredChecked, error } = await db.rpc('expire_unanswered_calls_v2');
  if (error || !Number.isInteger(expiredChecked) || expiredChecked < 0) throw callLifecycleUnavailable();
  const pending = await db.from('call_sessions').select('*').eq('lifecycle_version', 2)
    .eq('status', 'ended').is('provider_closed_at', null)
    .order('provider_cleanup_attempted_at', { ascending: true, nullsFirst: true }).order('id').limit(100);
  if (pending.error || !Array.isArray(pending.data)) throw callLifecycleUnavailable();
  let closed = 0;
  for (const s of pending.data) {
    const attempted = await db.from('call_sessions').update({ provider_cleanup_attempted_at: new Date().toISOString() }).eq('id', s.id);
    if (attempted.error) throw callLifecycleUnavailable();
    if (await closeRoom(s, 'callLifecycle.expiry')) {
      const written = await db.from('call_sessions').update({ provider_closed_at: new Date().toISOString() }).eq('id', s.id).eq('status', 'ended');
      if (written.error) throw callLifecycleUnavailable();
      closed += 1;
    }
  }
  return { expiredChecked, closed, pending: pending.data.length - closed };
}
export function startCallLifecycleScheduler({ run, intervalMs = 1000, log = logger } = {}) {
  let running = false, stopped = false;
  const tick = async () => {
    if (running || stopped) return;
    running = true;
    try { await run(); } catch { log.warn({ context: 'callLifecycle' }, 'Call lifecycle maintenance pending retry'); }
    finally { running = false; }
  };
  const timer = setInterval(() => void tick(), intervalMs); timer.unref?.(); void tick();
  return { tick, stop() { stopped = true; clearInterval(timer); } };
}
