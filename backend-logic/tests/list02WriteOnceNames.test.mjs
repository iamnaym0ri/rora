// REFINEMENT List 02 follow-up (#2494): the legacy upload names are write-once too, so their images get the
// immutable policy. Measured live (2.2.19r): every not-immutable referenced object was named
// `<ms time>-<uuid>.<ext>` (uploadToBucket and Resource uploads, Jan-Sep 2026) or
// `<ms time>-<uuid>-<legacy name>` (the January migration script). Both writers minted a fresh time + uuid per upload
// and wrote with `upsert: false`; nothing ever wrote such a name twice. Anything else keeps its old policy.
// Real: the rule, the media routes and their cache decisions (mocked: only the database/session boundary).
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { state, resetAuthorityFixture } from './helpers/mediaAuthorityFixture.mjs';

const { default: express } = await import('express');
const { default: request } = await import('supertest');
const { mountMediaGateway } = await import('../mediaArch/mediaRouter.js');
const { CACHE_POLICY, isWriteOnceObjectKey } = await import('../mediaArch/mediaContract.js');
const { mintObjectReference, resetMediaReferenceKeys } = await import('../mediaArch/mediaReference.js');

const U = '2abbdad4-35f1-4c80-9b5c-639d9f38f225';
const LEGACY_POST = `verse/aesthetics/posts/28/1780855697284-${U}.jpeg`;
const MIGRATED_PFP = `legacy/users/28/pfp/1769300000000-${U}-1769299999999-713722714.png`;

test('write-once shapes: the staged name, the legacy upload name, the migrated name; nothing else', () => {
  const yes = [`users/28/pfp/${U}.jpg`, LEGACY_POST, MIGRATED_PFP, `main/messages/2/28/1780855697284-${U}`,
    `verse/aesthetics/dm/${U}/1780855697284-${U}.mp4`, `users/28/background/1780855697284-${U.toUpperCase()}.webp`];
  const no = [
    'verse/aesthetics/displayImages/AestheticHero.jpg',                          // a stable operator name (signed v instead)
    'seed/aesthetics/k/img/0123456789abcdef0123456789abcdef01234567.jpg',        // seed images: hash names, upsert: true
    `main/messages/2/28/${U}-photo.jpg`,                                         // the old forward copy: not measured, left out
    `x/178085569728-${U}.jpg`,                                                   // not a millisecond time
    `x/1780855697284-${U}-a b.jpg`, `x/1780855697284-${U}-`,                     // tail outside the written alphabet
    'x/1780855697284-notauuid.jpg', 'x/1780855697284.jpg', `x/${U}.toolongext1`, '',
  ];
  for (const key of yes) expect(isWriteOnceObjectKey(key), key).toBe(true);
  for (const key of no) expect(isWriteOnceObjectKey(key), key).toBe(false);
});

let app;
const path = (objectKey) => '/media/v1/o/' + mintObjectReference({ bucket: 'rora-media', objectKey });
beforeEach(() => {
  resetAuthorityFixture(LEGACY_POST); resetMediaReferenceKeys();
  app = express();
  app.use((req, _res, next) => { if (state.session) req.session = { user: { id: 77 } }; next(); });
  mountMediaGateway(app);
});
afterEach(() => vi.unstubAllGlobals());

test('a legacy-named public post image (post 1417 shape) is now kept 7 days by the device', async () => {
  state.audience = 'owner';
  const r = await request(app).get(path(LEGACY_POST)).expect(200);
  expect(r.headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_IMMUTABLE);
});

test('a migrated private image is kept 1 day on the device, never the edge', async () => {
  resetAuthorityFixture(MIGRATED_PFP); state.publicAllowed = false; state.session = true;
  const r = await request(app).get(path(MIGRATED_PFP)).expect(200);
  expect(r.headers['cache-control']).toBe(CACHE_POLICY.PRIVATE_IMMUTABLE);
});

test('a stable name still answers the revalidating policy', async () => {
  resetAuthorityFixture('verse/aesthetics/displayImages/AestheticHero.jpg'); state.audience = 'profile';
  expect((await request(app).get(path('verse/aesthetics/displayImages/AestheticHero.jpg')).expect(200)).headers['cache-control'])
    .toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
});
