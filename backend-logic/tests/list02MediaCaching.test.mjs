// REFINEMENT List 02 S2: versioned media may be kept by the device; semi-permanent JSON answers 304.
// Real: the media routes, the delivery and cache decisions, the reference and version signing, the streamer
// (upstream Storage is the fixture's fetch stub), and the revalidatedJson middleware.
// Mocked: only the database/session boundary (tests/helpers/mediaAuthorityFixture.mjs).
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { state, resetAuthorityFixture } from './helpers/mediaAuthorityFixture.mjs';

const { default: express } = await import('express');
const { default: request } = await import('supertest');
const { mountMediaGateway } = await import('../mediaArch/mediaRouter.js');
const { default: ownedRouter } = await import('../mediaArch/ownedMedia.js');
const { CACHE_POLICY, isWriteOnceObjectKey } = await import('../mediaArch/mediaContract.js');
const { mintObjectReference, mediaUrlForObject, resetMediaReferenceKeys } = await import('../mediaArch/mediaReference.js');
const { revalidatedJson } = await import('../middlewares/revalidatedJson.js');

const PFP = 'users/28/pfp/4b1f7c2e-9a3d-4e8b-a1c2-3d4e5f607182.jpg';
const DM = 'main/messages/214/28/7f0e2d1c-3b4a-4c5d-8e6f-708192a3b4c5.jpg';
const STABLE = 'verse/aesthetics/displayImages/AestheticHero.jpg';
const SHOWN = ['cache-control', 'etag', 'cross-origin-resource-policy', 'content-type', 'content-length'];
const shown = (r) => Object.fromEntries(SHOWN.filter((k) => r.headers[k] != null).map((k) => [k, r.headers[k]]));
let app;
const path = (objectKey) => '/media/v1/o/' + mintObjectReference({ bucket: 'rora-media', objectKey });
const pathOf = (url) => { const u = new URL(url); return u.pathname + u.search; };

beforeEach(() => {
  resetAuthorityFixture(PFP); resetMediaReferenceKeys();
  app = express();
  app.use((req, _res, next) => { if (state.session) req.session = { user: { id: 77 } }; next(); });
  mountMediaGateway(app); app.use('/media', ownedRouter);
});
afterEach(() => vi.unstubAllGlobals());

test('a versioned public image (a write-once upload) is kept 7 days by the device, immutable; the edge keeps 3,600 s', async () => {
  state.audience = 'profile';
  expect(isWriteOnceObjectKey(PFP)).toBe(true);
  for (const url of [path(PFP), '/media/owned/' + state.id]) {
    const r = await request(app).get(url).expect(200);
    console.log('S2 versioned public image', url.startsWith('/media/owned') ? '(owned route)' : '', JSON.stringify(shown(r)));
    expect(r.headers['cache-control']).toBe('public, max-age=604800, s-maxage=3600, immutable');
    expect(r.headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_IMMUTABLE);
    expect(r.headers['cross-origin-resource-policy']).toBe('cross-origin');
  }
});

test('a private DM image the viewer was authorised for is kept 1 day on the device, never the edge', async () => {
  resetAuthorityFixture(DM); state.publicAllowed = false; state.session = true;
  const r = await request(app).get(path(DM)).expect(200);
  console.log('S2 private DM image', JSON.stringify(shown(r)));
  expect(r.headers['cache-control']).toBe('private, max-age=86400, immutable');
  expect(r.headers['cache-control']).not.toMatch(/s-maxage|public/);
  expect(r.headers['cross-origin-resource-policy']).toBe('same-site');
  // The full access check still runs on every request that reaches the API.
  expect(state.calls.filter((c) => c.name === 'authorize_owned_media').map((c) => c.p_viewer)).toEqual([null, 77, 77]);
  state.viewerAllowed = false;
  expect((await request(app).get(path(DM)).expect(404)).headers['cache-control']).toContain('no-store');
});

test('a restricted private object (or one whose restriction was not read) is never kept on the device', async () => {
  const { deliveryCacheControl } = await import('../mediaArch/ownedMedia.js');
  const privateDelivery = (restricted) => ({ publicDelivery: false, restricted, object: {} });
  expect(deliveryCacheControl(privateDelivery(false), false, { immutable: true })).toBe(CACHE_POLICY.PRIVATE_IMMUTABLE);
  expect(deliveryCacheControl(privateDelivery(true), false, { immutable: true })).toBe(CACHE_POLICY.PRIVATE);
  expect(deliveryCacheControl(privateDelivery(undefined), false, { immutable: true })).toBe(CACHE_POLICY.PRIVATE);
  expect(deliveryCacheControl(privateDelivery(false), true, { immutable: false })).toBe(CACHE_POLICY.PRIVATE);
  // Through the route: a restricted object the viewer may not have is refused, uncached.
  resetAuthorityFixture(DM); state.publicAllowed = false; state.session = true; state.restriction = 'prohibited';
  expect((await request(app).get(path(DM)).expect(404)).headers['cache-control']).toContain('no-store');
});

test('unversioned URLs keep their policy; a stable name is versioned only by a v the server signed', async () => {
  resetAuthorityFixture(STABLE); state.audience = 'profile';
  expect(isWriteOnceObjectKey(STABLE)).toBe(false);
  const plain = await request(app).get(path(STABLE)).expect(200);
  console.log('S2 unversioned URL', JSON.stringify(shown(plain)));
  expect(plain.headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
  expect(plain.headers['cache-control']).toBe('public, max-age=0, s-maxage=300, must-revalidate');
  // An unsigned (or forged) v keeps the old edge-only rule.
  expect((await request(app).get(path(STABLE) + '?v=7').expect(200)).headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
  expect((await request(app).get(path(STABLE) + '?v=8&vs=AAAAAAAAAAAAAAAA').expect(200)).headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
  // The URL the server mints for a cache-buster carries its signature, and is immutable.
  const minted = mediaUrlForObject({ bucket: 'rora-media', objectKey: STABLE, query: { v: '7' } });
  expect(new URL(minted).searchParams.get('v')).toBe('7');
  expect(new URL(minted).searchParams.get('vs')).toMatch(/^[A-Za-z0-9_-]{16}$/);
  const signed = await request(app).get(pathOf(minted)).expect(200);
  console.log('S2 signed cache-buster on a stable name', JSON.stringify(shown(signed)));
  expect(signed.headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_IMMUTABLE);
  // The signature is bound to the version: the next bump's v with this vs is not signed.
  const replayed = pathOf(minted).replace('v=7', 'v=8');
  expect((await request(app).get(replayed).expect(200)).headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
});

test('semi-permanent JSON: strong ETag, private no-cache, 304 on If-None-Match (profile and hub list)', async () => {
  const json = express();
  const bodies = { profile: { user: { id: 28, name: 'Fixture' }, content: [] }, hub: { message: 'Verse hub fetched', joined: [{ verseId: '77' }] } };
  let handled = 0;
  json.get('/rora/main/profile/:userId', revalidatedJson, (_req, res) => { handled += 1; res.json(bodies.profile); });
  json.get('/rora/main/verses/hub', revalidatedJson, (_req, res) => { handled += 1; res.json(bodies.hub); });
  json.get('/rora/main/verses/fails', revalidatedJson, (_req, res) => res.status(500).json({ message: 'no' }));
  for (const [name, url] of [['profile', '/rora/main/profile/28'], ['hub list', '/rora/main/verses/hub']]) {
    const first = await request(json).get(url).expect(200);
    console.log(`S2 ${name} 200`, JSON.stringify(shown(first)));
    expect(first.headers['cache-control']).toBe('private, no-cache');
    expect(first.headers.etag).toMatch(/^"[A-Za-z0-9_-]{32}"$/); // strong: no W/
    const hit = await request(json).get(url).set('If-None-Match', first.headers.etag).expect(304);
    console.log(`S2 ${name} If-None-Match hit`, hit.status, JSON.stringify(shown(hit)));
    expect(hit.text).toBe('');
    expect(hit.headers.etag).toBe(first.headers.etag);
    expect(hit.headers['cache-control']).toBe('private, no-cache');
    expect((await request(json).get(url).set('If-None-Match', 'W/' + first.headers.etag).expect(304)).text).toBe('');
    expect((await request(json).get(url).set('If-None-Match', '"stale"').expect(200)).headers.etag).toBe(first.headers.etag);
  }
  // A change is a new tag and a full answer; the handler ran on every request (authorization included).
  const before = (await request(json).get('/rora/main/verses/hub')).headers.etag;
  bodies.hub.joined.push({ verseId: '78' });
  const changed = await request(json).get('/rora/main/verses/hub').set('If-None-Match', before).expect(200);
  expect(changed.headers.etag).not.toBe(before);
  expect(handled).toBe(10);
  // Errors are untouched.
  const failed = await request(json).get('/rora/main/verses/fails').expect(500);
  expect(failed.headers['cache-control']).toBeUndefined();
  // Wired on the four production routes.
  const source = readFileSync(new URL('../roraArch/mainController.js', import.meta.url), 'utf8');
  for (const route of ['"/verses/hub", requireAuth, revalidatedJson', '"/verses/metadata", requireAuth, revalidatedJson',
    '"/verses/metadata/:verseKey", requireAuth, revalidatedJson', '"/profile/:userId", requireAuth, rateLimit("profile", 60, 10), revalidatedJson']) {
    expect(source).toContain(route);
  }
});
