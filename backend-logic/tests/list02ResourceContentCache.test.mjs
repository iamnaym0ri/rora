// REFINEMENT List 02 follow-up 4: the Verse resource picture imac saw answering `private, no-store` after a cold start
// is a Verse listing picture (hero / background / banner). Those are stored as `/verses/:id/resources/:rid/content`
// (mediaArch/verseListingVisuals.js RESOURCE_ROUTE), Resource Core's file route, which always answered no-store, while
// the rendition gate (`/renditions/:key`) already kept write-once, unrestricted bytes for a day. Both now use one rule.
// Real: the resource controller handlers and the cache rule. Mocked: the resource service, the restriction read and
// the streamer (which records the cache policy it was handed).
import { beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ target: null, restriction: null, streamed: [] }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../verseArch/resources/verseResourceService.js', () => ({
  getResourceContentTarget: async () => ({ ok: true, target: h.target }),
  getProfileImageRenditionTarget: async () => ({ ok: true, target: h.target }),
}));
vi.mock('../mediaArch/mediaRestrictions.js', () => ({ restrictionForObject: async () => h.restriction }));
vi.mock('../mediaArch/storageObjectStream.js', () => ({
  streamStorageObject: async (args) => { h.streamed.push(args.cacheControl); args.res.statusCode = 200; },
  sendMediaFailure: () => {},
}));

const { getResourceContent, getProfileImageRendition } = await import('../verseArch/resources/verseResourceController.js');
const { CACHE_POLICY } = await import('../mediaArch/mediaContract.js');

const res = () => { const headers = {}; return { headers, statusCode: 200, setHeader: (k, v) => { headers[k.toLowerCase()] = v; }, status() { return this; }, json() { return this; } }; };
const req = (extra = {}) => ({ params: { id: '334', resourceId: '7f0e2d1c-3b4a-4c5d-8e6f-708192a3b4c5', renditionKey: 'avatar.sq' }, query: {}, user: { id: 28 }, session: { user: { id: 28 } }, ...extra });
const UUID = '7f0e2d1c-3b4a-4c5d-8e6f-708192a3b4c5';
beforeEach(() => { h.streamed = []; h.restriction = null; });

test('a Verse listing picture on /content (write-once, unrestricted) may stay on the device for a day', async () => {
  for (const key of [`verse/334/resources/${UUID}.jpg`, `verse/334/resources/1769300000000-${UUID}.png`]) {
    h.target = { bucket: 'rora-resources', objectKey: key, accessMode: 'private', mimeType: 'image/jpeg' };
    await getResourceContent(req(), res());
  }
  expect(h.streamed).toEqual([CACHE_POLICY.PRIVATE_IMMUTABLE, CACHE_POLICY.PRIVATE_IMMUTABLE]);
  expect(CACHE_POLICY.PRIVATE_IMMUTABLE).toBe('private, max-age=86400, immutable');
});

test('a restricted object, or a name that is not write-once, stays no-store (both routes)', async () => {
  h.target = { bucket: 'rora-resources', objectKey: `verse/334/resources/${UUID}.jpg`, accessMode: 'private', mimeType: 'image/jpeg' };
  h.restriction = 'mature';
  await getResourceContent(req(), res());
  const r1 = res(); await getProfileImageRendition(req(), r1);
  h.restriction = null;
  h.target = { bucket: 'rora-resources', objectKey: 'verse/334/resources/cover.jpg', accessMode: 'private', mimeType: 'image/jpeg' };
  await getResourceContent(req(), res());
  const r2 = res(); await getProfileImageRendition(req(), r2);
  expect(h.streamed).toEqual(Array(4).fill(CACHE_POLICY.PRIVATE));
  expect(r1.headers['cache-control']).toBe(CACHE_POLICY.PRIVATE);
  expect(r2.headers['cache-control']).toBe(CACHE_POLICY.PRIVATE);
});

test('the rendition gate keeps its rule', async () => {
  h.target = { bucket: 'rora-resources', objectKey: `verse/334/resources/${UUID}.webp`, accessMode: 'private', mimeType: 'image/webp' };
  const r = res(); await getProfileImageRendition(req(), r);
  expect(r.headers['cache-control']).toBe(CACHE_POLICY.PRIVATE_IMMUTABLE);
  expect(h.streamed).toEqual([CACHE_POLICY.PRIVATE_IMMUTABLE]);
});
