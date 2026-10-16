// Isolated own-account read -> actual projection -> actual media gateway.
// Only database/session/Storage boundaries are substituted; no live social writes.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';

const state = vi.hoisted(() => ({}));
vi.mock('../shared/db.js', () => ({ supabase: {
  from(table) {
    const call = { table, filters: {} }; state.reads.push(call);
    const query = {
      select(columns) { call.columns = columns; return this; },
      eq(key, value) { call.filters[key] = value; return this; },
      order() { return this; },
      in: async (key, ids) => {
        call.filters[key] = ids;
        if (state.throwTable === table) throw Error('isolated profile read failure');
        if (state.errorTable === table) return { error: { code: 'isolated_unavailable' } };
        if (table === 'user_profiles') return { data: state.profiles.filter(row => ids.includes(Number(row.user_id))) };
        if (table === 'rora_main_settings') return { data: state.settings.filter(row => ids.includes(Number(row.user_id))) };
        throw Error(`Unexpected table ${table}`);
      },
      maybeSingle: async () => {
        if (table !== 'owned_media_objects') throw Error(`Unexpected table ${table}`);
        return { data: state.registered && call.filters.bucket === 'rora-media' && call.filters.object_key === state.objectKey
          ? { id: state.objectId } : null };
      },
      limit: async () => {
        if (table !== 'media_content_restrictions') throw Error(`Unexpected table ${table}`);
        return { data: [] };
      },
    };
    return query;
  },
  async rpc(name, args) {
    state.rpcs.push({ name, args });
    if (state.errorRpc === name) return { error: { code: 'isolated_unavailable' } };
    if (name === 'feed_share_recipients_v1') return { data: state.recipients };
    if (name === 'authorize_public_resource_media') return { data: false };
    if (name !== 'authorize_owned_media') throw Error(`Unexpected RPC ${name}`);
    const permitted = state.available && args.p_id === state.objectId && (args.p_viewer == null
      ? state.publicAllowed : state.allowedViewers.includes(args.p_viewer));
    return { data: permitted ? [{ id: state.objectId, bucket: 'rora-media', object_key: state.objectKey, audience: 'owner' }] : [] };
  },
} }));
vi.mock('../roraArch/contracts/sessionGuard.js', () => ({ validateSessionUser: async req => {
  state.sessionChecks++;
  if (!state.sessionValid) return { ok: false };
  req.user = req.session.user; return { ok: true };
} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: (...args) => state.warnings.push(args), error() {}, info() {} } }));

const { getFeedShareRecipients } = await import('../roraArch/services/feedShareRecipientsService.js');
const { resolveOwnMediaUrl, resetMediaReferenceKeys } = await import('../mediaArch/mediaReference.js');
const { projectMediaUrl } = await import('../mediaArch/mediaProjection.js');
const { mountMediaGateway } = await import('../mediaArch/mediaRouter.js');
const { CACHE_POLICY } = await import('../mediaArch/mediaContract.js');
const oldOrigin = 'https://tsghhaohnxlbdsrawsbc.supabase.co';
const stored = key => `${oldOrigin}/storage/v1/object/public/rora-media/${key}`;
const recipient = (id, count = 0) => ({ user_id: id, username: `friend${id}`, sort_username: `friend${id}`, share_count: count, sort_count: count });
const profile = (id, picture, visibility = 'public') => ({ user_id: id, profile_picture: picture, privacy_settings: { profileVisibility: visibility } });
const setting = (id, visibility) => ({ user_id: id, settings: { privacy: { profileVisibility: visibility } } });
const invoke = async (query = {}, userId = 28) => {
  const res = { statusCode: 200, headers: {}, set(k, v) { this.headers[k] = v; return this; },
    status(n) { this.statusCode = n; return this; }, json(body) { this.body = body; return this; } };
  await getFeedShareRecipients({ query, session: { user: { id: userId } } }, res);
  return res;
};
let png;
beforeEach(async () => {
  Object.assign(state, { reads: [], rpcs: [], warnings: [], recipients: [recipient(30, 4)],
    profiles: [profile(30, stored('rora/30/pfp/current.png'))], settings: [setting(30, 'friends')],
    errorTable: null, throwTable: null, errorRpc: null, objectId: '11000000-0000-4000-8000-000000000030',
    objectKey: 'rora/30/pfp/current.png', registered: true, available: true, publicAllowed: false,
    allowedViewers: [28, 30], sessionChecks: 0, sessionValid: true, storageCalls: 0, storageMissing: false, duringFetch: null });
  vi.stubEnv('SUPABASE_URL', 'https://storage.example.test');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'isolated-test-only');
  vi.stubEnv('RORA_PUBLIC_MEDIA_ORIGIN', 'https://api.rorasocial.com');
  vi.stubEnv('RORA_MEDIA_REFERENCE_SECRET', 'isolated-share-reference');
  resetMediaReferenceKeys();
  png ??= await sharp({ create: { width: 3, height: 2, channels: 3, background: '#336699' } }).png().toBuffer();
  vi.stubGlobal('fetch', async () => {
    state.storageCalls++;
    if (state.storageMissing) return new Response(null, { status: 404 });
    state.duringFetch?.();
    return new Response(png, { status: 200, headers: { 'content-type': 'image/png', 'content-length': String(png.length) } });
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); resetMediaReferenceKeys(); });

test('projects the selected friend Main profile through R12 resolution with original object identity', async () => {
  state.profiles.push(profile(28, stored('rora/28/pfp/self.png')), profile(90, stored('rora/90/pfp/other.png')));
  const res = await invoke();
  expect(res.statusCode).toBe(200);
  const picture = res.body.friends[0].profilePicture;
  expect(picture).toBe(projectMediaUrl(state.profiles[0].profile_picture));
  expect(resolveOwnMediaUrl(picture)).toMatchObject({ bucket: 'rora-media', objectKey: state.objectKey });
  expect(state.reads.map(row => row.table)).toEqual(['user_profiles', 'rora_main_settings']);
  expect(state.reads.every(row => JSON.stringify(row.filters) === '{"user_id":[30]}')).toBe(true);
  expect(res.headers['Cache-Control']).toBe('private, no-store');
  expect(state.storageCalls).toBe(0);
});

test('avatar lookup preserves RPC order, counts, search and raw pagination; sentinel is not hydrated', async () => {
  state.recipients = [recipient(40, 7), recipient(30, 3), recipient(50, 2)];
  state.profiles = [profile(30, stored(state.objectKey)), profile(40, 'https://example.test/friend40.png')];
  const res = await invoke({ q: '@FRIEND', limit: 2 });
  expect(res.body.friends.map(row => [row.userId, row.shareCount, row.profilePicture])).toEqual([
    [40, 7, 'https://example.test/friend40.png'], [30, 3, projectMediaUrl(stored(state.objectKey))],
  ]);
  expect(res.body).toMatchObject({ hasMore: true, query: 'friend', order: 'username_id' });
  expect(JSON.parse(Buffer.from(res.body.nextCursor, 'base64url').toString())).toMatchObject({ userId: 28, q: 'friend', count: 3, username: 'friend30', id: 30 });
  expect(state.reads.every(row => JSON.stringify(row.filters) === '{"user_id":[40,30]}')).toBe(true);
  expect(state.rpcs).toHaveLength(1);
});

test.each(['private', 'no_one', 'none', 'self'])('Main visibility %s withholds image without removing an eligible recipient', async visibility => {
  state.settings = [setting(30, visibility)];
  const res = await invoke();
  expect(res.body.friends).toEqual([{ userId: 30, username: 'friend30', displayName: 'friend30', profilePicture: null, shareCount: 4 }]);
  expect(state.storageCalls).toBe(0);
});
test.each(['public', 'friends', 'followers', 'everyone'])('Main visibility %s overrides a private legacy profile for eligible friends', async visibility => {
  state.profiles[0].privacy_settings.profileVisibility = 'private';
  state.settings = [setting(30, visibility)];
  expect((await invoke()).body.friends[0].profilePicture).toBe(projectMediaUrl(stored(state.objectKey)));
});
test('legacy private fallback is respected when Main setting is absent', async () => {
  state.profiles[0].privacy_settings.profileVisibility = 'private'; state.settings = [];
  expect((await invoke()).body.friends[0].profilePicture).toBeNull();
});
test('a later read reflects current picture and privacy without stale avatar caching', async () => {
  expect((await invoke()).body.friends[0].profilePicture).toBe(projectMediaUrl(stored(state.objectKey)));
  state.profiles[0].profile_picture = stored('rora/30/pfp/new.png');
  expect((await invoke()).body.friends[0].profilePicture).toBe(projectMediaUrl(state.profiles[0].profile_picture));
  state.settings = [setting(30, 'private')];
  expect((await invoke()).body.friends[0].profilePicture).toBeNull();
});
test.each([null, '', '  ', { src: 'untyped-value' }])('missing or malformed stored picture %j retains a null placeholder', async value => {
  state.profiles[0].profile_picture = value;
  expect((await invoke()).body.friends[0].profilePicture).toBeNull();
});
test('a missing profile row keeps its eligible recipient and null picture', async () => {
  state.profiles = []; expect((await invoke()).body.friends[0].profilePicture).toBeNull();
});
test('retired default is resolved to the existing local default', async () => {
  state.profiles[0].profile_picture = 'https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg';
  expect((await invoke()).body.friends[0].profilePicture).toBe('/brand/default-avatar.png');
});
test.each(['https://unrelated.supabase.co/storage/v1/object/public/rora-media/image.png', 'https://images.example.test/avatar.png'])('non-Rora URL is not rewritten or fetched: %s', async url => {
  state.profiles[0].profile_picture = url;
  expect((await invoke()).body.friends[0].profilePicture).toBe(url); expect(state.storageCalls).toBe(0);
});
test('already canonical descriptor is preserved', async () => {
  const url = projectMediaUrl(state.profiles[0].profile_picture); state.profiles[0].profile_picture = url;
  expect((await invoke()).body.friends[0].profilePicture).toBe(url);
});
test.each(['user_profiles', 'rora_main_settings'])('failed %s read withholds pictures and preserves safe recipient pagination', async table => {
  state.errorTable = table; state.recipients.push(recipient(40));
  const res = await invoke({ limit: 1 });
  expect(res.statusCode).toBe(200); expect(res.body.friends[0].profilePicture).toBeNull();
  expect(res.body.hasMore).toBe(true); expect(res.body.nextCursor).toBeTruthy();
  expect(JSON.stringify(res.body)).not.toContain('isolated_unavailable');
});
test.each(['user_profiles', 'rora_main_settings'])('thrown %s read also fails closed for pictures', async table => {
  state.throwTable = table; const res = await invoke();
  expect(res.statusCode).toBe(200); expect(res.body.friends[0].profilePicture).toBeNull();
});
test('empty eligibility result does not query profiles or invent recipients', async () => {
  state.recipients = [];
  expect((await invoke()).body.friends).toEqual([]); expect(state.reads).toEqual([]);
});
test('unauthenticated request does not reach eligibility or profiles', async () => {
  expect((await invoke({}, null)).statusCode).toBe(401); expect(state.rpcs).toEqual([]); expect(state.reads).toEqual([]);
});
test('failed recipient authority retains 503 and never falls back to profiles', async () => {
  state.errorRpc = 'feed_share_recipients_v1'; const res = await invoke();
  expect(res.statusCode).toBe(503); expect(res.body.code).toBe('share_recipients_unavailable'); expect(state.reads).toEqual([]);
});
test('maximum page hydrates 50 IDs in two batch reads, never the sentinel', async () => {
  state.recipients = Array.from({ length: 51 }, (_, index) => recipient(index + 100));
  const res = await invoke({ limit: 50 });
  expect(res.body.friends).toHaveLength(50); expect(res.body.hasMore).toBe(true);
  expect(state.reads).toHaveLength(2); expect(state.reads.every(row => row.filters.user_id.length === 50)).toBe(true);
  expect(state.reads.every(row => !row.filters.user_id.includes(150))).toBe(true);
});

function app(viewerId = 28) {
  const application = express();
  application.use((req, _res, next) => { if (viewerId) req.session = { user: { id: viewerId } }; next(); });
  application.get('/rora/main/feed/share/recipients', getFeedShareRecipients);
  mountMediaGateway(application);
  return application;
}
async function picturePath(application) {
  const res = await request(application).get('/rora/main/feed/share/recipients').expect(200);
  expect(res.body.friends[0].profilePicture).toBeTypeOf('string');
  return new URL(res.body.friends[0].profilePicture).pathname;
}
test('gateway serves and fully decodes the projected friend image for a permitted viewer', async () => {
  const application = app(); const url = await picturePath(application);
  const res = await request(application).get(url).expect(200);
  expect(res.headers['content-type']).toMatch(/image\/png/);
  expect(res.headers['cache-control']).toBe(CACHE_POLICY.PRIVATE);
  const decoded = await sharp(res.body).raw().toBuffer({ resolveWithObject: true });
  expect(decoded.info).toMatchObject({ width: 3, height: 2, channels: 3 });
  expect(res.body).toEqual(png); expect(state.storageCalls).toBe(1);
  expect(state.rpcs.filter(row => row.name === 'authorize_owned_media').map(row => row.args.p_viewer)).toContain(28);
});
test.each([null, 99])('gateway denies projected private bytes to viewer %s without fetching Storage', async viewer => {
  const url = await picturePath(app());
  const res = await request(app(viewer)).get(url).expect(404);
  expect(res.headers['cache-control']).toContain('no-store'); expect(state.storageCalls).toBe(0);
});
test.each(['deleted', 'unregistered', 'revoked', 'invalid-session'])('gateway withholds %s image instead of widening access', async kind => {
  const application = app(); const url = await picturePath(application);
  if (kind === 'deleted') state.available = false;
  if (kind === 'unregistered') state.registered = false;
  if (kind === 'revoked') state.allowedViewers = [];
  if (kind === 'invalid-session') state.sessionValid = false;
  await request(application).get(url).expect(404); expect(state.storageCalls).toBe(0);
});
test('gateway rechecks authority after Storage fetch and withholds revoked bytes', async () => {
  const application = app(); const url = await picturePath(application);
  state.duringFetch = () => { state.available = false; };
  await request(application).get(url).expect(404); expect(state.storageCalls).toBe(1);
});
test('missing Storage bytes return unavailable, never a successful image', async () => {
  const application = app(); const url = await picturePath(application); state.storageMissing = true;
  await request(application).get(url).expect(404);
});
