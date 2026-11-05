// Authority/legacy-regression suites use this RPC seam to seed legacy-format
// calls, retaining their existing join/token/end assertions. New v2 transitions
// are exercised with the real RPCs in callLifecycle225.pgproof.mjs.
import { randomUUID } from 'node:crypto';
export async function legacyCallCreateFixture(from, name, a) {
  if (name !== 'create_call_v2') throw Error('Unexpected RPC in legacy call fixture');
  const { data: session, error } = await from('call_sessions').insert({
    creator_user_id: a.p_user, creator_subaccount_id: a.p_sub,
    scope: a.p_scope, verse_key: a.p_verse, thread_id: a.p_thread,
    mode: 'vc', status: 'waiting', provider: 'livekit', provider_room_id: `rora-call-${randomUUID()}`,
  }).select('*').single();
  if (error) return { data: null, error };
  await from('call_participants').insert({ session_id: session.id, user_id: a.p_user,
    subaccount_id: a.p_sub, role: 'host', left_at: null });
  return { data: { session, isExisting: false }, error: null };
}
