import { legacyCallCreateFixture } from './helpers/callLegacyCreateFixture.mjs';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createMemoryTables } from './helpers/memoryTables.mjs';

const state = vi.hoisted(() => ({ db: null, failures: {}, close: vi.fn(), grants: [], tokenHook: null, providerOptions: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...args) => state.db.client.from(...args), rpc: (name,args) => legacyCallCreateFixture((...a)=>state.db.client.from(...a),name,args) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../roraArch/services/contactBoundary.js', () => ({ assertContactUsers: vi.fn(), assertContactPersonas: vi.fn() }));
vi.mock('../roraArch/services/callMinorRule.js', () => ({ minorCallPeersAllowed: async () => true, CALL_NOT_ALLOWED: { code: 'call_not_allowed' } }));
vi.mock('livekit-server-sdk', () => ({
  AccessToken: class { addGrant(grant) { state.grants.push(grant); } async toJwt() { await state.tokenHook?.(); return 'synthetic-call-credential'; } },
  RoomServiceClient: class { constructor(_url, _key, _secret, options) { state.providerOptions.push(options); } deleteRoom(...args) { return state.close(...args); } },
  WebhookReceiver: class {},
}));
process.env.LIVEKIT_URL = 'wss://fixture.invalid';
process.env.LIVEKIT_API_KEY = 'fixture';
process.env.LIVEKIT_API_SECRET = 'fixture';
const calls = await import('../roraArch/services/callService.js');
const response = () => ({ statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } });
const request = (userId = 2, body = { sessionId: '10' }) => ({ session: { user: { id: userId } }, body });
const invoke = async (handler, userId = 2, body) => { const res = response(); await calls[handler](request(userId, body), res); return res; };
const session = () => state.db.tables.call_sessions[0];
const participants = () => state.db.tables.call_participants;
function seed({ scope = 'main', group = false, mode = 'vc', status = 'active', memberCount = 2 } = {}, options = {}) {
  const verse = scope === 'verse';
  const members = Array.from({ length: memberCount }, (_, i) => i + 1);
  state.db = createMemoryTables({
    call_sessions: [{ id: 10, scope, verse_key: verse ? 'aesthetics' : null, thread_id: '42', mode, status,
      creator_user_id: verse ? null : 1, creator_subaccount_id: verse ? 101 : null,
      provider: 'livekit', provider_room_id: 'fixture-room-10', ended_at: status === 'ended' ? '2026-11-01T00:00:00Z' : null }],
    call_participants: [1, 2].map(id => ({ id, session_id: 10, user_id: verse ? null : id,
      subaccount_id: verse ? id + 100 : null, left_at: status === 'ended' ? '2026-11-01T00:00:00Z' : null, role: id === 1 ? 'host' : 'participant' })),
    main_message_threads: [{ id: '42', kind: group ? 'group' : 'dm' }],
    main_message_participants: members.map(user_id => ({ thread_id: '42', user_id })),
    dm_threads: [{ id: '42', is_group: group, verse_type: 'aesthetics' }],
    dm_members: members.map(id => ({ thread_id: '42', subaccount_id: id + 100 })),
    verse_sub_accounts: members.map(id => ({ id: id + 100, user_id: id, versetype: 'aesthetics', deactivated_at: null })),
  }, { failures: state.failures, ...options });
}
beforeEach(() => { state.failures = {}; state.close.mockReset().mockResolvedValue(undefined); state.grants = []; state.tokenHook = null; state.providerOptions = []; seed(); });

describe('1:1 hang-up uses conversation kind, never connected participant count', () => {
  test.each(['main', 'verse'])('%s: either participant ends both via existing leave and end routes', async scope => {
    for (const route of ['leaveCall', 'endCall']) for (const actor of [1, 2]) {
      seed({ scope }); state.close.mockClear();
      const res = await invoke(route, actor);
      expect(res.statusCode).toBe(200);
      expect(session().status).toBe('ended');
      expect(participants().every(row => !!row.left_at)).toBe(true);
      expect(state.close).toHaveBeenCalledWith('fixture-room-10');
      expect(res.body.providerRoomClosed).toBe(true);
      expect(res.body.participantsClosed).toBe(true);
      if (route === 'leaveCall') expect(res.body).toMatchObject({ ok: true, callEnded: true });
    }
  });
  test.each(['main', 'verse'])('%s group of two: a guest leaves without closing the host', async scope => {
    seed({ scope, group: true });
    const res = await invoke('leaveCall');
    expect(res.statusCode).toBe(200); expect(res.body.callEnded).toBe(false);
    expect(session().status).toBe('active'); expect(participants()[0].left_at).toBeNull();
    expect(participants()[1].left_at).toBeTruthy(); expect(state.close).not.toHaveBeenCalled();
  });
  test.each([{ group: true }, { mode: 'stage' }, { memberCount: 3 }])('a guest cannot end a group/stage/malformed direct call %j', async options => {
    seed(options); const res = await invoke('endCall');
    expect(res.statusCode).toBe(403); expect(session().status).toBe('active'); expect(state.close).not.toHaveBeenCalled();
  });
  test.each(['main', 'verse'])('%s host can still end a group', async scope => {
    seed({ scope, group: true }); const res = await invoke('endCall', 1);
    expect(res.statusCode).toBe(200); expect(session().status).toBe('ended'); expect(state.close).toHaveBeenCalledOnce();
  });
  test('waiting 1:1 host cancellation closes the session', async () => {
    seed({ status: 'waiting' }); state.db.tables.call_participants.pop();
    const res = await invoke('leaveCall', 1); expect(res.body.callEnded).toBe(true); expect(session().status).toBe('ended');
  });
  test('a thread member who never joined cannot end the call', async () => {
    participants().pop(); const res = await invoke('endCall'); expect(res.statusCode).toBe(403); expect(state.close).not.toHaveBeenCalled();
  });
  test.each(['endCall', 'leaveCall'])('%s still ends a direct call when the disconnect webhook arrived first', async route => {
    participants()[1].left_at = '2026-11-01T00:00:00Z';
    const res = await invoke(route); expect(res.statusCode).toBe(200); expect(session().status).toBe('ended'); expect(state.close).toHaveBeenCalledOnce();
  });
  test('current thread membership is required to end a live direct call as guest', async () => {
    state.db.tables.main_message_participants.pop();
    const res = await invoke('endCall'); expect(res.statusCode).toBe(403); expect(session().status).toBe('active');
  });
  test('a call participant can always leave after a block/follow change (termination is not admission)', async () => {
    const { assertContactUsers } = await import('../roraArch/services/contactBoundary.js');
    assertContactUsers.mockRejectedValueOnce(new Error('blocked'));
    const res = await invoke('leaveCall'); expect(res.body.callEnded).toBe(true);
    assertContactUsers.mockReset();
  });
});

describe('authorized idempotent termination and truthful cleanup', () => {
  test.each(['endCall', 'leaveCall'])('%s rejects an outsider even after the call ended', async route => {
    seed({ status: 'ended' }); const res = await invoke(route, 99);
    expect(res.statusCode).toBe(403); expect(res.body.session).toBeUndefined(); expect(state.close).not.toHaveBeenCalled();
  });
  test.each(['endCall', 'leaveCall'])('%s replay by a former participant retries failed cleanup without rewriting end time', async route => {
    state.close.mockRejectedValueOnce(new Error('provider unavailable'));
    const first = await invoke(route); expect(first.body.providerRoomClosed).toBe(false);
    const endedAt = session().ended_at;
    const retry = await invoke(route); expect(retry.statusCode).toBe(200); expect(retry.body.providerRoomClosed).toBe(true);
    expect(session().ended_at).toBe(endedAt); expect(state.close).toHaveBeenCalledTimes(2);
    expect(state.db.tables.call_events.filter(row => row.event_type === 'session_ended')).toHaveLength(1);
  });
  test('provider not_found is a proven closed room', async () => {
    state.close.mockRejectedValueOnce(Object.assign(new Error('absent'), { code: 'not_found', status: 404 }));
    const res = await invoke('endCall', 1); expect(res.body.providerRoomClosed).toBe(true);
  });
  test('room cleanup timeout uses the installed SDK seconds unit', async () => {
    await invoke('endCall', 1); expect(state.providerOptions[0]).toEqual({ requestTimeout: 5 });
  });
  test('a provider 404 without not_found is still unknown', async () => {
    state.close.mockRejectedValueOnce(Object.assign(new Error('proxy'), { status: 404 }));
    const res = await invoke('endCall', 1); expect(res.body.providerRoomClosed).toBe(false);
  });
  test('concurrent direct hang-ups preserve one end time and one event', async () => {
    const results = await Promise.all([invoke('endCall', 1), invoke('leaveCall', 2)]);
    expect(results.map(res => res.statusCode)).toEqual([200, 200]);
    for (const res of results) expect(res.body).toMatchObject({ session: { status: 'ended' } });
    expect(results[0].body.session.ended_at).toBe(results[1].body.session.ended_at);
    expect(state.db.tables.call_events.filter(row => row.event_type === 'session_ended')).toHaveLength(1);
  });
  test('group leave replay is idempotent, and the last group participant ends the room', async () => {
    seed({ group: true }); const first = await invoke('leaveCall');
    const at = participants()[1].left_at; const replay = await invoke('leaveCall');
    expect(first.body.callEnded).toBe(false); expect(replay.body.callEnded).toBe(false);
    expect(participants()[1].left_at).toBe(at);
    expect(state.db.tables.call_events.filter(row => row.event_type === 'participant_left')).toHaveLength(1);
    const last = await invoke('leaveCall', 1); expect(last.body.callEnded).toBe(true); expect(state.close).toHaveBeenCalledOnce();
    expect(state.db.tables.call_events.filter(row => row.event_type === 'session_auto_ended')).toHaveLength(1);
  });
  test('participant-write failure does not prevent provider disconnect and reports pending cleanup', async () => {
    state.failures['call_participants:update'] = { code: 'fixture' };
    const res = await invoke('endCall', 1);
    expect(res.statusCode).toBe(200); expect(res.body.participantsClosed).toBe(false);
    expect(res.body.providerRoomClosed).toBe(true); expect(state.close).toHaveBeenCalledOnce();
    delete state.failures['call_participants:update'];
    const retry = await invoke('endCall', 1); expect(retry.body.participantsClosed).toBe(true);
  });
  test('an ended-session retry never deletes a newer active session sharing its legacy room', async () => {
    seed({ status: 'ended' });
    state.db.tables.call_sessions.push({ ...session(), id: 11, status: 'active', ended_at: null });
    const res = await invoke('endCall', 1); expect(res.body.providerRoomClosed).toBe(false); expect(state.close).not.toHaveBeenCalled();
  });
  test('unknown thread type refuses direct end and leaves all rows untouched', async () => {
    state.failures['main_message_threads:select'] = { code: 'fixture' };
    const res = await invoke('leaveCall'); expect(res.statusCode).toBe(503);
    expect(session().status).toBe('active'); expect(participants().every(row => row.left_at === null)).toBe(true);
    expect(state.close).not.toHaveBeenCalled();
  });
  test('a session read error is unavailable, never missing', async () => {
    state.failures['call_sessions:select'] = { code: 'fixture' };
    const res = await invoke('endCall', 1); expect(res.statusCode).toBe(500); expect(state.close).not.toHaveBeenCalled();
  });
  test('an active-participant read error cannot authorize cleanup', async () => {
    state.failures['call_participants:select'] = { code: 'fixture' };
    const res = await invoke('leaveCall'); expect(res.statusCode).toBe(500); expect(state.close).not.toHaveBeenCalled();
  });
  test.each(['call_sessions:select', 'call_participants:select'])('active-call recovery read %s error is unavailable, never a false absence', async failed => {
    state.failures[failed] = { code: 'fixture' };
    const req = { ...request(), query: { scope: 'main', threadId: '42' } }, res = response();
    await calls.getActiveCall(req, res);
    expect(res.statusCode).toBe(503); expect(res.body.activeCall).toBeUndefined();
  });
  test('active-call recovery distinguishes a real ended call from a read failure', async () => {
    seed({ status: 'ended' }); const res = response();
    await calls.getActiveCall({ ...request(), query: { scope: 'main', threadId: '42' } }, res);
    expect(res.statusCode).toBe(200); expect(res.body).toEqual({ activeCall: null });
  });
});

describe('room identity and admission races', () => {
  test('successive calls in one thread have different provider rooms', async () => {
    session().status = 'ended';
    const first = await invoke('createCall', 1, { scope: 'main', threadId: '42' });
    expect(first.statusCode).toBe(200);
    state.db.tables.call_sessions.at(-1).status = 'ended';
    const second = await invoke('createCall', 1, { scope: 'main', threadId: '42' });
    expect(second.statusCode).toBe(200);
    expect(first.body.session.provider_room_id).not.toBe(second.body.session.provider_room_id);
  });
  test('join cannot resurrect a waiting session ended while its participant was inserted', async () => {
    seed({ status: 'waiting' }, { triggers: { call_participants: (_row, tables) => { tables.call_sessions[0].status = 'ended'; } } });
    participants().pop();
    const res = await invoke('joinCall'); expect(res.statusCode).toBe(400);
    expect(session().status).toBe('ended'); expect(participants().find(row => row.user_id === 2).left_at).toBeTruthy();
  });
  test('token minted during hang-up is withheld after the fresh session check', async () => {
    state.tokenHook = () => { session().status = 'ended'; };
    const res = await invoke('getCallToken'); expect(res.statusCode).toBe(400); expect(res.body.token).toBeUndefined();
  });
  test('UI state uses existing participant data permission, with no new provider authority', async () => {
    const res = await invoke('getCallToken'); expect(res.statusCode).toBe(200);
    expect(state.grants[0]).toEqual({ room: 'fixture-room-10', roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  });
  test('token count failure remains unknown', async () => {
    state.tokenHook = () => {
      const from = state.db.client.from;
      state.db.client.from = name => {
        const q = from(name), select = q.select;
        q.select = (fields, options) => {
          if (name === 'call_participants' && options?.count) state.failures['call_participants:select'] = { code: 'fixture' };
          return select(fields, options);
        };
        return q;
      };
    };
    const res = await invoke('getCallToken'); expect(res.statusCode).toBe(200); expect(res.body.session.participantCount).toBeNull();
  });
});
