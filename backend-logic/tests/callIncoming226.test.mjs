// Round 2.2.6 S-01: the UI round's call additions, reviewed by their owner (server). Runs the exact declared route
// lines from mainController.js with fixture auth and in-memory tables; no provider, no network, synthetic ids only.
//   GET  /calls/incoming   ringing Main calls this account may join (the incoming-call island)
//   POST /calls/create     `video: true` on a NEW call records call_events 'call_media' (the island's "is video calling")
// The client contract fixture (docs/.../server/contracts/call-incoming-226.json) is checked against real output.
import express from 'express';
import request from 'supertest';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { beforeEach, expect, test, vi } from 'vitest';
import { createMemoryTables } from './helpers/memoryTables.mjs';
import { validate } from '../middlewares/validate.js';
import { createCallSchema } from '../roraArch/schemas/createCallSchema.js';

const h = vi.hoisted(() => ({ store: null, blocked: new Set(), minorAllowed: true, logs: [], now: '2026-11-07T12:00:00.000Z' }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: Object.fromEntries(['info', 'warn', 'error', 'debug'].map((level) => [level, (...a) => h.logs.push(a)])) }));
vi.mock('../roraArch/services/contactBoundary.js', () => ({
  assertContactUsers: async (_viewer, ids) => { if (ids.some((id) => h.blocked.has(Number(id)))) throw new Error('fixture blocked'); },
  assertContactPersonas: async () => {},
}));
vi.mock('../roraArch/services/callMinorRule.js', () => ({ minorCallPeersAllowed: async () => h.minorAllowed, CALL_NOT_ALLOWED: { code: 'call_not_allowed' } }));
vi.mock('livekit-server-sdk', () => ({ AccessToken: class {}, RoomServiceClient: class {}, WebhookReceiver: class {} }));

const FUTURE = '2099-01-01T00:00:00.000Z', PAST = '2000-01-01T00:00:00.000Z';
const call = (id, over = {}) => ({ id, scope: 'main', thread_id: '42', verse_key: null, creator_user_id: 1, creator_subaccount_id: null,
  status: 'active', created_at: `2026-11-07T11:59:${String(id).padStart(2, '0')}.000Z`, lifecycle_version: 2, answered_at: null,
  ringing_until: FUTURE, unanswered_until: FUTURE, ended_at: null, end_reason: null, ...over });
function seed({ sessions = [call(10)], events = [], failures = {}, state = () => 'ringing' } = {}) {
  h.store = createMemoryTables({
    call_sessions: sessions,
    call_participants: sessions.map((s) => ({ id: s.id, session_id: s.id, user_id: s.creator_user_id, subaccount_id: null, left_at: null })),
    main_message_participants: [{ user_id: 1, thread_id: '42' }, { user_id: 2, thread_id: '42' }, { user_id: 3, thread_id: '77' }, { user_id: 1, thread_id: '77' }],
    call_events: events,
  }, { failures, rpc: {
    transition_call_v2: async ({ p_session }, tables) => {
      const session = tables.call_sessions.find((s) => Number(s.id) === Number(p_session));
      return { session, state: state(session), serverNow: h.now };
    },
    create_call_v2: async ({ p_thread, p_operation }, tables) => {
      const replay = p_operation === '00000000-0000-4000-8000-000000000004', existing = p_operation === '00000000-0000-4000-8000-000000000003';
      const session = call(existing ? 10 : 90, { thread_id: p_thread, creator_user_id: existing ? 1 : 2 });
      if (!tables.call_sessions.some((s) => s.id === session.id)) tables.call_sessions.push(session);
      return { session, state: 'ringing', serverNow: h.now, isExisting: existing, replayed: replay };
    },
  } });
}
beforeEach(() => { h.blocked = new Set(); h.minorAllowed = true; h.logs = []; seed(); });

async function app(userId = 2) {
  vi.resetModules();
  process.env.LIVEKIT_URL = 'wss://fixture.invalid'; process.env.LIVEKIT_API_KEY = 'fixture'; process.env.LIVEKIT_API_SECRET = 'fixture';
  const calls = await import('../roraArch/services/callService.js');
  const server = express(); server.use(express.json());
  server.use((req, _res, next) => { req.session = { user: { id: userId } }; next(); });
  const source = readFileSync(new URL('../roraArch/mainController.js', import.meta.url), 'utf8').split('\n');
  for (const prefix of ['router.get("/calls/incoming"', 'router.post("/calls/create"']) {
    vm.runInNewContext(source.find((row) => row.startsWith(prefix)), { router: server, validate, createCallSchema, calls,
      rateLimit: () => (_req, _res, next) => next(),
      requireAuth: (req, res, next) => (req.session?.user?.id ? next() : res.status(401).json({ code: 'unauthorized' })) });
  }
  return server;
}
const contract = JSON.parse(readFileSync(new URL('../../docs/reports/platform-sweep-2026-10/server/contracts/call-incoming-226.json', import.meta.url), 'utf8'));

test('a ringing call in a thread the account is in is listed with ids and lifecycle only (contract example)', async () => {
  const res = await request(await app()).get('/calls/incoming');
  expect(res.status).toBe(200);
  expect(res.body).toEqual(contract.examples.ringingVoice);
});

test('video: the caller\'s own call_media start event marks it; no event (or an unreadable one) reads as voice', async () => {
  seed({ events: [{ id: 1, session_id: 10, event_type: 'call_media', payload: { video: true } }] });
  expect((await request(await app()).get('/calls/incoming')).body).toEqual(contract.examples.ringingVideo);
  seed({ events: [{ id: 1, session_id: 10, event_type: 'call_media', payload: { video: true } }], failures: { 'call_events:select': { code: '08006' } } });
  expect((await request(await app()).get('/calls/incoming')).body.calls[0].video).toBe(false);
});

test('not listed: the caller\'s own call, a thread the account is not in, a blocked caller, the minor rule, answered, ended, past or no longer ringing', async () => {
  const empty = { available: true, calls: [] };
  const cases = [
    [() => seed({ sessions: [call(10, { creator_user_id: 2 })] })],
    [() => seed({ sessions: [call(10, { thread_id: '77' })] })],
    [() => { seed(); h.blocked.add(1); }],
    [() => { seed(); h.minorAllowed = false; }],
    [() => seed({ sessions: [call(10, { answered_at: '2026-11-07T11:59:30.000Z' })] })],
    [() => seed({ sessions: [call(10, { status: 'ended' })] })],
    [() => seed({ sessions: [call(10, { unanswered_until: PAST })] })],
    [() => seed({ sessions: [call(10, { scope: 'verse', verse_key: 'aesthetic' })] })],
    [() => seed({ state: () => 'answered' })],
  ];
  for (const [arrange] of cases) {
    arrange();
    expect((await request(await app()).get('/calls/incoming')).body).toEqual(empty);
  }
});

test('at most 3 calls, newest first; a failed read answers 503 call_state_unavailable, never an empty list', async () => {
  seed({ sessions: [call(11), call(12), call(13), call(14)] });
  expect((await request(await app()).get('/calls/incoming')).body.calls.map((c) => c.sessionId)).toEqual(['14', '13', '12']);
  for (const failure of ['call_sessions:select', 'main_message_participants:select']) {
    seed({ failures: { [failure]: { code: '08006' } } });
    const res = await request(await app()).get('/calls/incoming');
    expect([res.status, res.body]).toEqual([503, contract.errors.unavailable]);
  }
});

test('createCall: video:true on a NEW call records exactly one call_media event; voice, an existing call and a replay record none', async () => {
  const media = () => h.store.tables.call_events.filter((e) => e.event_type === 'call_media');
  const create = async (body) => request(await app()).post('/calls/create').send({ scope: 'main', threadId: '42', mode: 'vc', ...body });
  let res = await create({ video: true, operationId: '00000000-0000-4000-8000-000000000001' });
  expect(res.status).toBe(200); expect(media()).toEqual([expect.objectContaining({ session_id: 90, payload: { video: true } })]);
  seed(); res = await create({ operationId: '00000000-0000-4000-8000-000000000002' }); expect(res.status).toBe(200); expect(media()).toEqual([]);
  seed(); res = await create({ video: true, operationId: '00000000-0000-4000-8000-000000000003' }); expect(res.status).toBe(200); expect(media()).toEqual([]);
  seed(); res = await create({ video: true, operationId: '00000000-0000-4000-8000-000000000004' }); expect(res.status).toBe(200); expect(media()).toEqual([]);
  seed(); res = await create({ video: 'yes', operationId: '00000000-0000-4000-8000-000000000005' }); expect(res.status).toBe(400);
});

test('the client contract names the route, the shape and the rules this test proves', () => {
  expect(contract.contract).toBe('call-incoming-2026-11-07.1');
  expect(contract.request.route).toBe('GET /rora/main/calls/incoming');
  expect(contract.create.field).toBe('video');
});

test('PS-FUNC-API-760: fifty newer calls in threads the account is not in never hide its own incoming call', async () => {
  // The iMac's #2152 fixture, now asserting the corrected outcome.
  const own = call(10, { created_at: '2026-11-07T11:58:00.000Z' });
  const unrelated = Array.from({ length: 50 }, (_, i) => call(100 + i, { thread_id: '77', created_at: new Date(Date.parse('2026-11-07T11:59:00Z') + i).toISOString() }));
  seed({ sessions: [own, ...unrelated] });
  const res = await request(await app()).get('/calls/incoming');
  expect(res.status).toBe(200); expect(res.body.calls.map((c) => c.sessionId)).toEqual(['10']);
  // Own outgoing calls do not crowd it out either (they are excluded before the bound).
  const mine = Array.from({ length: 60 }, (_, i) => call(200 + i, { creator_user_id: 2, created_at: new Date(Date.parse('2026-11-07T11:59:30Z') + i).toISOString() }));
  seed({ sessions: [own, ...mine] });
  expect((await request(await app()).get('/calls/incoming')).body.calls.map((c) => c.sessionId)).toEqual(['10']);
});

test('PS-FUNC-API-760: memberships are read first and paged; calls are read per chunk of the account\'s threads', async () => {
  // 400 threads for the recipient (3 chunks of at most 150); the eligible call sits in the last chunk.
  const threads = Array.from({ length: 400 }, (_, i) => ({ user_id: 2, thread_id: String(1000 + i) }));
  seed({ sessions: [call(10, { thread_id: '1399' })] });
  h.store.tables.main_message_participants.push(...threads);
  const reads = [];
  const from = h.store.client.from.bind(h.store.client);
  h.store.client.from = (table) => { reads.push(table); return from(table); };
  const res = await request(await app()).get('/calls/incoming');
  expect(res.body.calls.map((c) => c.sessionId)).toEqual(['10']);
  expect(reads[0]).toBe('main_message_participants');
  expect(reads.filter((t) => t === 'call_sessions').length).toBeGreaterThanOrEqual(3);
  // No thread for the account: an empty list without reading calls.
  seed(); h.store.tables.main_message_participants = h.store.tables.main_message_participants.filter((m) => m.user_id !== 2);
  const none = await request(await app()).get('/calls/incoming');
  expect(none.body).toEqual({ available: true, calls: [] });
});
