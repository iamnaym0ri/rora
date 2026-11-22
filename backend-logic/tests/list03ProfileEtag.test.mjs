// REFINEMENT List 03 S2: the Main profile's ETag is stable between reads and changes at once on an update.
// Real: the profile projection (roraArch/contracts/profilePrivacy.js buildAggregatedProfile, the one GET
// /rora/main/profile/:userId answers with), the media URL minting, and the revalidatedJson middleware that route uses.
// Faked: the rows the route reads (user, profile, friends, presence), as plain objects.
//
// Live, read-only, through the deployed route (List 03, 22 Nov): two back-to-back reads of an own profile and of
// another's both answered 304 to the first read's tag. The tag moves only when the body does, and the only body fields
// that move without anyone editing anything are the presence states (`presence.status` and each friend's
// `presenceStatus`), derived per request from the last heartbeat at 5 / 30 / 60 minutes.
import { expect, test } from 'vitest';

process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
process.env.RORA_MEDIA_REFERENCE_SECRET = 'list03-profile-etag-secret-0123456789abcdef';
const { default: express } = await import('express');
const { default: request } = await import('supertest');
const ref = await import('../mediaArch/mediaReference.js');
ref.resetMediaReferenceKeys();
const { buildAggregatedProfile } = await import('../roraArch/contracts/profilePrivacy.js');
const { revalidatedJson } = await import('../middlewares/revalidatedJson.js');

const U1 = '2abbdad4-35f1-4c80-9b5c-639d9f38f225';
const U2 = '7f0e2d1c-3b4a-4c5d-8e6f-708192a3b4c5';
const media = (objectKey) => ref.mediaUrlForObject({ bucket: 'rora-media', objectKey });
const rows = () => ({
  user: { id: 28, username: 'account28', name: 'Account 28' },
  profile: { user_id: 28, bio: 'hi', privacy_settings: { profileVisibility: 'public' },
    profile_picture: media(`users/28/pfp/${U1}.jpg`),
    banner_picture: media(`users/28/banner/1780855697284-${U1}.jpg`),
    background_image: media(`users/28/background/1780855697284-${U1}.jpg`) },
  friends: [{ friend_id: 30, username: 'account30', display_name: 'Account 30', profile_picture: media(`users/30/pfp/${U2}.jpg`), presence_status: 'active' }],
  presence: { userId: 28, status: 'active', customStatus: null, lastActiveAt: '2026-11-22T20:00:00.000Z' },
});

let current = rows();
const app = express();
app.get('/rora/main/profile/:userId', revalidatedJson, (_req, res) => res.json(buildAggregatedProfile({
  user: current.user, profile: current.profile, viewerRelation: 'self', viewerUserId: 28,
  counts: { verseCount: 3, subaccountCount: 3, contentCount: 7 }, friends: current.friends, presence: current.presence })));
const read = (tag) => request(app).get('/rora/main/profile/28').set(tag ? { 'If-None-Match': tag } : {});

test('two reads in a row give the same tag; the second, sent with it, is an empty 304', async () => {
  current = rows();
  const a = await read().expect(200);
  const b = await read().expect(200);
  expect(a.headers.etag).toMatch(/^"[A-Za-z0-9_-]{32}"$/);
  expect(b.headers.etag).toBe(a.headers.etag);
  expect(a.headers['cache-control']).toBe('private, no-cache');
  const c = await read(a.headers.etag).expect(304);
  expect(c.text).toBe('');
  console.log('L03 profile: read 1 and 2 same tag', a.headers.etag === b.headers.etag, '| read 3 with it ->', c.status);
});

for (const [label, column, pick] of [
  ['profile picture', 'profile_picture', (body) => body.core.profilePicture],
  ['banner', 'banner_picture', (body) => body.banner.bannerPicture],
  ['background', 'background_image', (body) => body.banner.backgroundImage],
]) {
  test(`a new ${label} is a new URL, and the very next read has a new tag and the new URL`, async () => {
    current = rows();
    const before = await read().expect(200);
    // An upload writes a new object under a new write-once name (tests/list02PfpVersionedUrl.test.mjs), so the
    // stored value is a new URL; nothing is overwritten in place.
    const folder = { profile_picture: 'pfp', banner_picture: 'banner', background_image: 'background' }[column];
    current = rows(); current.profile[column] = media(`users/28/${folder}/1780859999999-${U2}.jpg`);
    const after = await read(before.headers.etag).expect(200);                 // the old tag no longer matches
    expect(pick(after.body)).not.toBe(pick(before.body));
    expect(pick(after.body)).toBe(current.profile[column]);
    expect(after.headers.etag).not.toBe(before.headers.etag);
    await read(after.headers.etag).expect(304);
    console.log(`L03 profile: new ${label} -> new URL, new tag, old tag answered 200`);
  });
}

test('a friend\'s new picture changes the tag too (the friends list carries it)', async () => {
  current = rows();
  const before = await read().expect(200);
  current = rows(); current.friends[0].profile_picture = media(`users/30/pfp/${U1}.jpg`);
  const after = await read(before.headers.etag).expect(200);
  expect(after.headers.etag).not.toBe(before.headers.etag);
});

test('the drift: presence states are the only fields that move with no edit (5 / 30 / 60 min after a heartbeat)', async () => {
  current = rows();
  const base = (await read().expect(200)).headers.etag;
  current = rows(); current.presence.status = 'idle';                       // the profile's owner went idle
  const ownerIdle = (await read().expect(200)).headers.etag;
  current = rows(); current.friends[0].presence_status = 'offline';           // a listed friend went offline
  const friendOffline = (await read().expect(200)).headers.etag;
  expect(new Set([base, ownerIdle, friendOffline]).size).toBe(3);
  current = rows();
  expect((await read().expect(200)).headers.etag).toBe(base);                 // back to the same states: same tag
});
