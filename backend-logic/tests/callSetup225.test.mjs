import express from 'express';
import request from 'supertest';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { beforeEach, expect, test, vi } from 'vitest';
import { createMemoryTables } from './helpers/memoryTables.mjs';
import { validate } from '../middlewares/validate.js';
import { callTokenSchema, callSetupEnvelope } from '../roraArch/contracts/callSetup.js';
import { callSessionSchema } from '../roraArch/schemas/callSessionSchema.js';

const h = vi.hoisted(() => ({ store: null, from: vi.fn(), grants: [], minted: 0, blocked: false, minorAllowed: true, logs: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...args) => h.from(...args) } }));
vi.mock('../shared/logger.js', () => ({ logger: Object.fromEntries(['info','warn','error'].map(level => [level, (...a) => h.logs.push(a)])) }));
vi.mock('../roraArch/services/contactBoundary.js', () => ({
  assertContactUsers: async () => { if (h.blocked) throw new Error('fixture blocked'); }, assertContactPersonas: async () => {},
}));
vi.mock('../roraArch/services/callMinorRule.js', () => ({ minorCallPeersAllowed: async () => h.minorAllowed, CALL_NOT_ALLOWED: { code: 'call_not_allowed' } }));
vi.mock('livekit-server-sdk', () => ({
  AccessToken: class { addGrant(g) { h.grants.push(g); } async toJwt() { h.minted++; return 'synthetic-call-credential'; } },
  RoomServiceClient: class {}, WebhookReceiver: class {},
}));
beforeEach(() => {
  h.grants = []; h.minted = 0; h.blocked = false; h.minorAllowed = true; h.logs = [];
  h.store = createMemoryTables({
    call_sessions: [{ id: 10, status: 'active', scope: 'main', thread_id: '42', creator_user_id: 1, provider: 'livekit', provider_room_id: 'fixture-room' }],
    call_participants: [1,2].map(id => ({ id, user_id: id, subaccount_id: null, session_id: 10, left_at: null })),
    main_message_participants: [1,2].map(user_id => ({ user_id, thread_id: '42' })),
  });
  h.from.mockReset().mockImplementation((...args) => h.store.client.from(...args));
});
async function app({ configured = true, userId = 2 } = {}) {
  vi.resetModules();
  process.env.LIVEKIT_URL = configured ? 'wss://fixture.invalid' : '';
  process.env.LIVEKIT_API_KEY = configured ? 'fixture' : '';
  process.env.LIVEKIT_API_SECRET = configured ? 'fixture' : '';
  const calls = await import('../roraArch/services/callService.js');
  const server = express(); server.use(express.json());
  server.use((req, _res, next) => { req.session = userId ? { user: { id: userId } } : {}; next(); });
  // Execute the exact declared route chain, with fixture auth and IO; never
  // bootstrap the production controller (whose other imports have side effects).
  const source = readFileSync(new URL('../roraArch/mainController.js', import.meta.url), 'utf8');
  const line = source.split('\n').find(row => row.startsWith('router.post("/calls/token"'));
  vm.runInNewContext(line, { router: server, validate, callTokenSchema, callSessionSchema, calls,
    requireAuth: (req, res, next) => req.session?.user?.id ? next() : res.status(401).json({ code: 'unauthorized' }) });
  return server;
}
const body = setup => ({ sessionId: '10', ...(setup === undefined ? {} : { setup }) });
const envelope = encodedTransforms => ({ version: 1, mediaEncryption: 'transport', e2eeEnabled: false,
  keyExchange: null, recording: false, clientCapabilities: { encodedTransforms, source: 'client_reported' } });

test('legacy token request keeps all fields and gains the disabled setup envelope', async () => {
  const res = await request(await app()).post('/calls/token').send({ ...body(), scope: 'main', threadId: '42' });
  expect(res.status).toBe(200); expect(res.body).toMatchObject({ provider: 'livekit', status: 'ready', sessionId: 10, roomName: 'fixture-room', token: 'synthetic-call-credential' });
  expect(res.body.setup).toEqual(envelope(null)); expect(h.minted).toBe(1);
  expect(h.grants).toEqual([{ room: 'fixture-room', roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true }]);
});
test.each([true, false, null])('client transform capability %j never changes the encryption policy or grants', async encodedTransforms => {
  const res = await request(await app()).post('/calls/token').send(body({ version: 1, encodedTransforms }));
  expect(res.status).toBe(200); expect(res.body.setup).toEqual(envelope(encodedTransforms));
  expect(h.store.writes).toEqual([]); expect(JSON.stringify(h.logs)).not.toMatch(/encodedTransforms|clientCapabilities|synthetic-call-credential/);
});
test('provider unavailable retains its null credential and the same policy envelope', async () => {
  const res = await request(await app({ configured: false })).post('/calls/token').send(body({ version: 1, encodedTransforms: false }));
  expect(res.status).toBe(200); expect(res.body).toMatchObject({ provider: 'pending', status: 'provider_not_configured', token: null, wsUrl: null });
  expect(res.body.setup).toEqual(envelope(false)); expect(h.minted).toBe(0); expect(h.store.writes).toEqual([]);
});
test.each([true, false])('required E2EE refuses before minting regardless of capability %j', async encodedTransforms => {
  const res = await request(await app()).post('/calls/token').send(body({ version: 1, requiredMediaEncryption: 'e2ee', encodedTransforms }));
  expect(res.status).toBe(409); expect(res.body).toEqual({ error: 'The requested call encryption is unavailable.', code: 'call_encryption_unavailable' });
  expect(h.minted).toBe(0); expect(h.grants).toEqual([]); expect(h.store.writes).toEqual([]);
});
test.each([
  null, {}, { version: 2 }, { version: 1, encodedTransforms: 'true' },
  { version: 1, requiredMediaEncryption: 'future' }, { version: 1, keyMaterial: 'benign-fixture-marker' },
  { version: 1, keyMessages: [] }, { version: 1, e2eeEnabled: true },
])('unsupported setup %j rejected by the actual route validator before IO', async setup => {
  const res = await request(await app()).post('/calls/token').send(body(setup));
  expect(res.status).toBe(400); expect(res.body.code).toBe('validation_error'); expect(h.from).not.toHaveBeenCalled();
  expect(h.minted).toBe(0); expect(JSON.stringify(res.body)).not.toContain('benign-fixture-marker');
});
test('unauthenticated request stops before capability validation and IO', async () => {
  const res = await request(await app({ userId: null })).post('/calls/token').send(body({ version: 99 }));
  expect(res.status).toBe(401); expect(h.from).not.toHaveBeenCalled(); expect(h.minted).toBe(0);
});
test.each(['blocked', 'minor', 'former', 'outsider', 'ended'])('%s authority denies a token regardless of claimed capability', async kind => {
  if (kind === 'blocked') h.blocked = true;
  if (kind === 'minor') h.minorAllowed = false;
  if (kind === 'former') h.store.tables.call_participants[1].left_at = '2026-11-01T00:00:00Z';
  if (kind === 'ended') h.store.tables.call_sessions[0].status = 'ended';
  const res = await request(await app({ userId: kind === 'outsider' ? 99 : 2 })).post('/calls/token')
    .send(body({ version: 1, encodedTransforms: true, requiredMediaEncryption: 'e2ee' }));
  expect(res.status).toBe(kind === 'ended' ? 400 : 403); expect(h.minted).toBe(0); expect(res.body.setup).toBeUndefined();
});
test('envelope has no activation toggle and cannot be changed by prior response mutation', () => {
  const first = callSetupEnvelope({ encodedTransforms: true, e2eeEnabled: true });
  first.e2eeEnabled = true; first.clientCapabilities.encodedTransforms = false;
  expect(callSetupEnvelope({ encodedTransforms: true })).toEqual(envelope(true));
});
