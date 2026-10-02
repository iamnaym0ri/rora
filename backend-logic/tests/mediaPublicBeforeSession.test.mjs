// Public media is answered BEFORE the session stack (server.js), so a logged-in
// viewer's request for an object anyone may read carries no rolling
// Set-Cookie and the edge can cache it. Everything else falls through to the
// session-aware gateway, which decides exactly as before.
//
// The "session" here stands in for express-session with rolling: true: it
// counts its runs and sets a cookie on every response it touches, which is
// what made Cloudflare answer BYPASS for every logged-in media request.
import { beforeEach, afterEach, expect, test, vi } from 'vitest';
import { state, resetAuthorityFixture } from './helpers/mediaAuthorityFixture.mjs';
const { default: express } = await import('express'), { default: request } = await import('supertest');
const { mountMediaGateway, mountPublicMediaGateway } = await import('../mediaArch/mediaRouter.js');
const { default: ownedRouter } = await import('../mediaArch/ownedMedia.js');
const { CACHE_POLICY } = await import('../mediaArch/mediaContract.js');
const { mintObjectReference, resetMediaReferenceKeys } = await import('../mediaArch/mediaReference.js');

let app, url, sessionRuns;
beforeEach(() => {
  resetAuthorityFixture(); resetMediaReferenceKeys(); sessionRuns = 0;
  app = express();
  mountPublicMediaGateway(app);
  app.use((req, res, next) => {
    sessionRuns += 1;
    res.setHeader('Set-Cookie', 'connect.sid=rolling; Path=/; HttpOnly; Secure; SameSite=None');
    if (state.session) req.session = { user: { id: 77 } };
    next();
  });
  mountMediaGateway(app); app.use('/media', ownedRouter);
  url = '/media/v1/o/' + mintObjectReference({ bucket: 'rora-media', objectKey: state.objectKey });
});
afterEach(() => vi.unstubAllGlobals());

test('a public object is served before the session: no Set-Cookie, shared cache policy', async () => {
  state.session = true; // a logged-in viewer
  const get = await request(app).get(url).set('Cookie', 'connect.sid=abc').expect(200);
  expect(get.headers['set-cookie']).toBeUndefined();
  expect(get.headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
  expect(get.headers['cross-origin-resource-policy']).toBe('cross-origin');
  const head = await request(app).head(url + '?v=1').expect(200);
  expect(head.headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
  expect(head.headers['set-cookie']).toBeUndefined();
  const range = await request(app).get(url).set('Range', 'bytes=0-3').expect(206);
  expect(range.headers['set-cookie']).toBeUndefined();
  expect(sessionRuns).toBe(0);
  expect(state.sessionChecks).toBe(0);
  expect(state.calls.filter((c) => c.name === 'authorize_owned_media').every((c) => c.p_viewer === null)).toBe(true);
});

test('a private object falls through to the session route and stays private', async () => {
  state.publicAllowed = false; state.session = true;
  const res = await request(app).get(url).expect(200);
  expect(sessionRuns).toBe(1);
  expect(res.headers['cache-control']).toBe(CACHE_POLICY.PRIVATE);
  expect(res.headers['cross-origin-resource-policy']).toBe('same-site');
  expect(res.headers['set-cookie']).toBeDefined();
  // The viewer decides only on the session route; the public check never used it.
  const viewers = state.calls.filter((c) => c.name === 'authorize_owned_media').map((c) => c.p_viewer);
  expect(viewers[0]).toBe(null);
  expect(viewers).toContain(77);
});

test('a restricted object is never served by the public route', async () => {
  state.restriction = 'mature'; state.session = true;
  const res = await request(app).get(url);
  expect(sessionRuns).toBe(1);
  expect(res.headers['cache-control']).not.toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
});

test('an anonymous visitor is denied a private object exactly as before', async () => {
  state.publicAllowed = false;
  const res = await request(app).get(url).expect(404);
  expect(sessionRuns).toBe(1);
  expect(res.headers['cache-control']).toContain('no-store');
});

test('a malformed reference falls through to the canonical answer', async () => {
  const res = await request(app).get('/media/v1/o/not-a-reference.jpg').expect(404);
  expect(sessionRuns).toBe(1);
  expect(res.headers['cache-control']).toContain('no-store');
});

test('a failed authority lookup falls through; the session route owns the failure answer', async () => {
  state.rpcError = 'authorize_owned_media'; state.session = true;
  const res = await request(app).get(url).expect(502);
  expect(sessionRuns).toBe(1);
  expect(res.headers['cache-control']).toContain('no-store');
  expect(state.storageCalls).toBe(0);
});
