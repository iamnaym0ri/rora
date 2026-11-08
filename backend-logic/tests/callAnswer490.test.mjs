// PS-FUNC-WEB-490 (round 2.2.7, android contract-request #2216): the incoming-call answer contract.
// Runs the exact declared route lines from mainController.js with fixture auth and in-memory tables; no provider, no
// network, synthetic ids only.
//   GET  /calls/state     a plain open: the canonical card, now with the call's original `video` intent; never joins
//   POST /calls/join      only an explicit Answer; current-account authority; coded refusals (additive)
//   GET  /calls/history   the end card in the conversation, with `video`
// Every fixture in docs/.../server/contracts/call-answer-2026-11-08.1.json is checked against the real output here.
// RORA_WRITE_CALL_ANSWER_FIXTURES=1 rewrites only that file's `fixtures` from this output (the prose is hand-written).
import express from 'express';
import request from 'supertest';
import vm from 'node:vm';
import { readFileSync, writeFileSync } from 'node:fs';
import { beforeEach, expect, test, vi } from 'vitest';
import { createMemoryTables } from './helpers/memoryTables.mjs';
import { validate } from '../middlewares/validate.js';
import { callSessionSchema } from '../roraArch/schemas/callSessionSchema.js';
import { callHistoryQuery, callStateQuery, validateCallQuery } from '../roraArch/schemas/callReadSchema.js';

const h = vi.hoisted(() => ({ store: null, blocked: new Set(), minorAllowed: true, now: '2026-11-08T12:00:00.000Z' }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: Object.fromEntries(['info', 'warn', 'error', 'debug'].map((level) => [level, () => {}])) }));
vi.mock('../roraArch/services/contactBoundary.js', () => ({
  assertContactUsers: async (_viewer, ids) => { if (ids.some((id) => h.blocked.has(Number(id)))) throw new Error('fixture blocked'); },
  assertContactPersonas: async () => {},
}));
// The real refusal body; only the follow predicate is a fixture.
vi.mock('../roraArch/services/callMinorRule.js', async (load) => ({ ...await load(), minorCallPeersAllowed: async () => h.minorAllowed }));
vi.mock('livekit-server-sdk', () => ({ AccessToken: class {}, RoomServiceClient: class {}, WebhookReceiver: class {} }));

const CONTRACT = new URL('../../docs/reports/platform-sweep-2026-10/server/contracts/call-answer-2026-11-08.1.json', import.meta.url);
const WRITE = process.env.RORA_WRITE_CALL_ANSWER_FIXTURES === '1';
const produced = {};

const FUTURE = '2099-01-01T00:00:00.000Z', PAST = '2026-11-08T11:59:30.000Z';
const call = (id, over = {}) => ({ id, scope: 'main', thread_id: '42', verse_key: null, creator_user_id: 1, creator_subaccount_id: null,
  mode: 'vc', status: 'waiting', provider: 'livekit', provider_room_id: `rora-call-fixture-${id}`, created_at: '2026-11-08T11:59:50.000Z',
  lifecycle_version: 2, answered_at: null, ringing_until: FUTURE, unanswered_until: FUTURE, ended_at: null, end_reason: null, ...over });

// Mirrors migration 38's transition_call_v2 refresh and join branches (the SQL is proven by callLifecycle225.pgproof).
function transition({ p_session, p_action, p_user }, t) {
  const s = t.call_sessions.find((row) => Number(row.id) === Number(p_session));
  if (!s) return { session: null };
  let participant = null;
  if (s.status !== 'ended' && s.answered_at == null && h.now >= s.unanswered_until) {
    Object.assign(s, { status: 'ended', ended_at: s.unanswered_until, end_reason: 'unanswered' });
  } else if (s.status !== 'ended' && p_action === 'join') {
    participant = t.call_participants.filter((p) => Number(p.session_id) === Number(s.id) && Number(p.user_id) === Number(p_user))
      .sort((a, b) => ((b.left_at == null) - (a.left_at == null)) || (b.id - a.id))[0] || null;
    if (!participant) {
      participant = { id: 500 + t.call_participants.length, session_id: s.id, user_id: p_user, subaccount_id: null, role: 'participant', joined_at: h.now, left_at: null };
      t.call_participants.push(participant);
    } else if (participant.left_at) Object.assign(participant, { left_at: null, joined_at: h.now });
    if (s.answered_at == null && Number(p_user) !== Number(s.creator_user_id)) Object.assign(s, { answered_at: h.now, status: 'active' });
  }
  const state = s.status === 'ended' ? 'ended' : s.answered_at ? 'answered' : h.now < s.ringing_until ? 'ringing' : 'waiting';
  return { session: { ...s }, participant: participant ? { ...participant } : null, changed: false, serverNow: h.now, state };
}

function seed({ failures = {} } = {}) {
  const sessions = [
    call(10),                                                                     // ringing, video
    call(11),                                                                     // ringing, voice
    call(12, { status: 'active', answered_at: '2026-11-08T11:59:55.000Z' }),       // answered (reopen)
    call(13, { status: 'ended', ended_at: '2026-11-08T11:59:58.000Z', end_reason: 'hangup' }),
    call(14, { unanswered_until: PAST, ringing_until: PAST }),                    // deadline passed, not yet swept
  ];
  h.store = createMemoryTables({
    call_sessions: sessions,
    call_participants: sessions.map((s) => ({ id: 100 + s.id, session_id: s.id, user_id: 1, subaccount_id: null, role: 'host', joined_at: s.created_at, left_at: null })),
    main_message_participants: [{ user_id: 1, thread_id: '42' }, { user_id: 2, thread_id: '42' }, { user_id: 3, thread_id: '77' }],
    call_events: [{ id: 1, session_id: 10, event_type: 'call_media', payload: { video: true } }],
  }, { failures, rpc: { transition_call_v2: transition } });
}
beforeEach(() => { h.blocked = new Set(); h.minorAllowed = true; seed(); });

async function app(userId = 2) {
  vi.resetModules();
  process.env.LIVEKIT_URL = 'wss://fixture.invalid'; process.env.LIVEKIT_API_KEY = 'fixture'; process.env.LIVEKIT_API_SECRET = 'fixture';
  const calls = await import('../roraArch/services/callService.js');
  const server = express(); server.use(express.json());
  server.use((req, _res, next) => { req.session = { user: { id: userId } }; next(); });
  const source = readFileSync(new URL('../roraArch/mainController.js', import.meta.url), 'utf8').split('\n');
  for (const prefix of ['router.get("/calls/state"', 'router.get("/calls/history"', 'router.post("/calls/join"']) {
    vm.runInNewContext(source.find((row) => row.startsWith(prefix)), { router: server, validate, callSessionSchema, validateCallQuery,
      callStateQuery, callHistoryQuery, calls, rateLimit: () => (_req, _res, next) => next(),
      requireAuth: (req, res, next) => (req.session?.user?.id ? next() : res.status(401).json({ code: 'unauthorized' })) });
  }
  return server;
}
const state = async (sessionId, userId) => request(await app(userId)).get(`/calls/state?sessionId=${sessionId}`);
const join = async (sessionId, userId) => request(await app(userId)).post('/calls/join').send({ sessionId });
const keep = (group, name, req, res) => { (produced[group] ||= {})[name] = { request: req, status: res.status, body: res.body }; };

test('open: /calls/state shows the call ringing with its original video intent and never joins', async () => {
  const video = await state(10, 2);
  expect(video.status).toBe(200);
  expect(video.body.call).toMatchObject({ sessionId: '10', threadId: '42', status: 'active', canJoin: true, video: true,
    lifecycle: { version: 2, state: 'ringing' } });
  expect(video.body.replayAllowed).toBe(false);
  keep('open', 'ringingVideo', 'GET /calls/state?sessionId=10 (account 2)', video);
  const voice = await state(11, 2);
  expect(voice.body.call).toMatchObject({ sessionId: '11', video: false, lifecycle: { state: 'ringing' } });
  keep('open', 'ringingVoice', 'GET /calls/state?sessionId=11 (account 2)', voice);
  const answered = await state(12, 2);
  expect(answered.body.call).toMatchObject({ video: false, lifecycle: { state: 'answered' }, canJoin: true });
  keep('open', 'answeredReopen', 'GET /calls/state?sessionId=12 (account 2)', answered);
  const ended = await state(13, 2);
  expect(ended.body.call).toMatchObject({ status: 'ended', canJoin: false, lifecycle: { state: 'ended' } });
  keep('open', 'ended', 'GET /calls/state?sessionId=13 (account 2)', ended);
  // A plain open wrote nothing: no participant, no answer.
  expect(h.store.tables.call_participants.filter((p) => p.user_id === 2)).toHaveLength(0);
  expect(h.store.tables.call_sessions.find((s) => s.id === 10).answered_at).toBeNull();
});

test('open: blocked, wrong account, unknown and unavailable are refused with codes; nothing is listed or joined', async () => {
  h.blocked.add(1);
  const blocked = await state(10, 2);
  expect([blocked.status, blocked.body.code]).toEqual([403, 'call_not_allowed']);
  keep('open', 'blocked', 'GET /calls/state?sessionId=10 (account 2, caller blocked)', blocked);
  h.blocked = new Set();
  const wrong = await state(10, 3);
  expect([wrong.status, wrong.body.code]).toEqual([403, 'call_not_allowed']);
  keep('open', 'wrongAccount', 'GET /calls/state?sessionId=10 (account 3, not in the thread)', wrong);
  const unknown = await state(999, 2);
  expect([unknown.status, unknown.body.code]).toEqual([404, 'call_unknown']);
  keep('open', 'unknown', 'GET /calls/state?sessionId=999 (account 2)', unknown);
  seed({ failures: { 'call_sessions:select': { code: 'XX000', message: 'fixture read failure' } } });
  const down = await state(10, 2);
  expect([down.status, down.body.code]).toEqual([503, 'call_state_unavailable']);
  keep('open', 'unavailable', 'GET /calls/state?sessionId=10 (read failure)', down);
});

test('answer: an explicit join answers the ringing call once; a repeated answer is the same participant', async () => {
  const first = await join(10, 2);
  expect(first.status).toBe(200);
  expect(first.body.session).toMatchObject({ id: 10, status: 'active', answered_at: h.now, lifecycle: { version: 2, state: 'answered' } });
  expect(first.body.participant).toMatchObject({ session_id: 10, user_id: 2, left_at: null });
  keep('answer', 'ringing', 'POST /calls/join { sessionId: "10" } (account 2)', first);
  const again = await join(10, 2);
  expect(again.status).toBe(200);
  expect(again.body.participant.id).toBe(first.body.participant.id);
  expect(h.store.tables.call_participants.filter((p) => p.session_id === 10 && p.user_id === 2)).toHaveLength(1);
  keep('answer', 'repeatedSameAccount', 'POST /calls/join { sessionId: "10" } again (account 2)', again);
});

test('answer: stale, wrong-account, blocked, minor-rule and unknown answers are coded refusals and write nothing', async () => {
  const ended = await join(13, 2);
  expect([ended.status, ended.body]).toEqual([400, { error: 'Call has ended', code: 'call_ended' }]);
  keep('answer', 'ended', 'POST /calls/join { sessionId: "13" } (account 2, hung up)', ended);
  const expired = await join(14, 2);
  expect([expired.status, expired.body.code, expired.body.session?.end_reason]).toEqual([400, 'call_ended', 'unanswered']);
  keep('answer', 'deadlinePassed', 'POST /calls/join { sessionId: "14" } (account 2, unanswered deadline passed)', expired);
  const wrong = await join(10, 3);
  expect([wrong.status, wrong.body]).toEqual([403, { error: 'Not authorized to join this call', code: 'call_not_allowed' }]);
  keep('answer', 'wrongAccount', 'POST /calls/join { sessionId: "10" } (account 3, not in the thread)', wrong);
  h.blocked.add(1);
  const blocked = await join(10, 2);
  expect([blocked.status, blocked.body.code]).toEqual([403, 'call_not_allowed']);
  keep('answer', 'blocked', 'POST /calls/join { sessionId: "10" } (account 2, caller blocked)', blocked);
  h.blocked = new Set(); h.minorAllowed = false;
  const minor = await join(10, 2);
  expect([minor.status, minor.body]).toEqual([403, { error: "This call isn't available.", code: 'call_not_allowed' }]);
  keep('answer', 'minorRule', 'POST /calls/join { sessionId: "10" } (account 2, minor-mode call rule)', minor);
  h.minorAllowed = true;
  const unknown = await join(999, 2);
  expect([unknown.status, unknown.body]).toEqual([404, { error: 'Call session not found', code: 'call_unknown' }]);
  keep('answer', 'unknown', 'POST /calls/join { sessionId: "999" } (account 2)', unknown);
  expect(h.store.tables.call_participants.filter((p) => p.user_id !== 1)).toHaveLength(0);
  expect(h.store.tables.call_sessions.find((s) => s.id === 10).answered_at).toBeNull();
});

test('history: the end card in the conversation carries the original video intent', async () => {
  const res = await request(await app(2)).get('/calls/history?scope=main&threadId=42&limit=10');
  expect(res.status).toBe(200);
  expect(Object.fromEntries(res.body.calls.map((c) => [c.sessionId, c.video]))).toEqual({ 10: true, 11: false, 12: false, 13: false, 14: false });
  keep('history', 'thread', 'GET /calls/history?scope=main&threadId=42&limit=10 (account 2)', res);
});

test('the client contract fixtures are exactly what the routes above answered', () => {
  const contract = JSON.parse(readFileSync(CONTRACT, 'utf8'));
  if (WRITE) writeFileSync(CONTRACT, `${JSON.stringify({ ...contract, fixtures: produced }, null, 2)}\n`);
  else expect(produced).toEqual(contract.fixtures);
  expect(Object.keys(produced.answer)).toEqual(['ringing', 'repeatedSameAccount', 'ended', 'deadlinePassed', 'wrongAccount', 'blocked', 'minorRule', 'unknown']);
});
