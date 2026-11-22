// REFINEMENT List 02 follow-up 3: If-None-Match uses the WEAK comparison (RFC 9110 §13.1.2).
// Live (2.2.19s, in-container, read-only): upstream Storage answered `W/"<etag>"` with a full 200 (4/4 objects, via
// /media/v1/o and /media/owned) while the exact tag got 304. The gateway now forwards the tags with `W/` stripped and
// checks an upstream 200 once more against the client's tags before streaming.
// Real: the media routes, the streamer, its conditional handling. Faked: the DB/session boundary and an upstream that,
// like Storage, compares If-None-Match byte for byte (tests/helpers/mediaAuthorityFixture.mjs).
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { state, resetAuthorityFixture } from './helpers/mediaAuthorityFixture.mjs';

const { default: express } = await import('express');
const { default: request } = await import('supertest');
const { mountMediaGateway } = await import('../mediaArch/mediaRouter.js');
const { default: ownedRouter } = await import('../mediaArch/ownedMedia.js');
const { ifNoneMatchWeakHit } = await import('../mediaArch/storageObjectStream.js');
const { mintObjectReference, resetMediaReferenceKeys } = await import('../mediaArch/mediaReference.js');

const PFP = 'users/28/pfp/4b1f7c2e-9a3d-4e8b-a1c2-3d4e5f607182.jpg';
let app, urls;
beforeEach(() => {
  resetAuthorityFixture(PFP); resetMediaReferenceKeys(); state.audience = 'profile';
  app = express(); mountMediaGateway(app); app.use('/media', ownedRouter);
  urls = ['/media/v1/o/' + mintObjectReference({ bucket: 'rora-media', objectKey: PFP }), '/media/owned/' + state.id];
});
afterEach(() => vi.unstubAllGlobals());

test('the weak comparison', () => {
  expect(ifNoneMatchWeakHit('"a"', '"a"')).toBe(true);
  expect(ifNoneMatchWeakHit('W/"a"', '"a"')).toBe(true);
  expect(ifNoneMatchWeakHit('"a"', 'W/"a"')).toBe(true);
  expect(ifNoneMatchWeakHit('"x", W/"a"', '"a"')).toBe(true);
  expect(ifNoneMatchWeakHit('*', '"a"')).toBe(true);
  expect(ifNoneMatchWeakHit('"b"', '"a"')).toBe(false);
  expect(ifNoneMatchWeakHit('', '"a"')).toBe(false);
  expect(ifNoneMatchWeakHit('"a"', null)).toBe(false);
});

test('a weak validator, a list, or * revalidates to 304 on both routes; another tag still gets the bytes', async () => {
  for (const url of urls) {
    for (const inm of ['"fixture"', 'W/"fixture"', '"stale", W/"fixture"', '*']) {
      const r = await request(app).get(url).set('If-None-Match', inm).expect(304);
      expect(r.text).toBe('');
      expect(r.headers.etag).toBe('"fixture"');
      expect(r.headers['cache-control']).toBe('public, max-age=604800, s-maxage=3600, immutable');
    }
    const fresh = await request(app).get(url).set('If-None-Match', '"stale"').expect(200);
    expect(fresh.text).toBe('synthetic-fixture-bytes');
  }
});

test('authorization still precedes the 304: a refused object answers 404 to any validator', async () => {
  state.allowed = false;
  for (const url of urls) for (const inm of ['W/"fixture"', '*']) {
    expect((await request(app).get(url).set('If-None-Match', inm).expect(404)).headers['cache-control']).toContain('no-store');
  }
});
