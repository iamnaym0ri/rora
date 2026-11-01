import test from 'node:test';
import assert from 'node:assert/strict';
import { readLinkedMainPost, linkedMainPostError } from './readLinkedMainPost.js';

const row = { id: 42, postType: 'post', author: { userId: 880 }, caption: 'Typed caption',
  textContent: null, counters: { likeCount: 7, commentCount: 2 }, media: [{ url: '/fixture.png', kind: 'image' }],
  publication: { status: 'published' }, unavailable: false };
const page = extra => ({ profileUserId: 880, items: [row], hasMore: false, nextCursor: null, restricted: false, ...extra });
const read = get => readLinkedMainPost({ get, profileUserId: 880, postId: 42 });

test('MainContentRow maps caption/counters/media; only typed authorized posts endpoint', async () => {
  const result = await read(async (url, config) => {
    assert.equal(url, '/rora/main/profile/880/posts'); assert.deepEqual(config.params, { limit: 24 });
    assert.ok(config.timeout > 0 && config.timeout <= 18000);
    return { data: page() };
  });
  assert.equal(result.text, 'Typed caption'); assert.equal(result.likeCount, 7); assert.equal(result.commentCount, 2);
  assert.equal(result.media, row.media);
});
test('empty authorized scan page advances with before, never contentBefore', async () => {
  let calls = 0;
  const result = await read(async (_url, { params }) => {
    calls++;
    if (calls === 1) return { data: page({ items: [], hasMore: true, nextCursor: '2026-10-17T00:00:00Z|80' }) };
    assert.equal(params.before, '2026-10-17T00:00:00Z|80'); assert.equal(params.contentBefore, undefined);
    return { data: page() };
  });
  assert.equal(calls, 2); assert.equal(result.id, 42);
});
for (const [label, data] of [
  ['Verse library collision', { content: { contentModel: 'profile_verse_library_v1', items: [{ id: 42 }] } }],
  ['wrong profile', page({ profileUserId: 881 })], ['wrong author', page({ items: [{ ...row, author: { userId: 881 } }] })],
  ['restricted', page({ restricted: true })], ['missing', page({ items: [] })],
  ['withheld', page({ items: [{ ...row, unavailable: true, publication: { status: 'in_review' } }] })],
]) test(`${label} cannot satisfy the post link`, async () => assert.rejects(read(async () => ({ data }))));
for (const status of [401, 403, 404, 503]) test(`HTTP ${status} is an error, never fallback to aggregate/saved content`, async () => {
  const error = { response: { status } }; let calls = 0;
  await assert.rejects(read(async () => { calls++; throw error; }), actual => actual === error);
  assert.equal(calls, 1); assert.match(linkedMainPostError(error), status === 503 ? /Try again/ : /no longer available/);
});
test('repeated cursor and eight-page budget terminate', async () => {
  let calls = 0;
  await assert.rejects(read(async () => { calls++; return { data: page({ items: [], hasMore: true, nextCursor: 'same' }) }; }), /did not advance/);
  assert.equal(calls, 2); calls = 0;
  await assert.rejects(read(async () => ({ data: page({ items: [], hasMore: true, nextCursor: `cursor-${++calls}` }) })), /page limit/);
  assert.equal(calls, 8);
});
test('account/route cancellation discards a response received after abort', async () => {
  const controller = new AbortController();
  await assert.rejects(readLinkedMainPost({ profileUserId: 880, postId: 42, signal: controller.signal,
    get: async () => { controller.abort(); return { data: page() }; } }), { name: 'AbortError' });
});

for (const isOwnProfile of [true, false, undefined]) test(`held Main link is author-only: ${isOwnProfile}`, async () => {
  const data = page({ isOwnProfile, items: [{ ...row, publication: { status: 'in_review' }, review: { status: 'in_review', stage: 'human' } }] });
  if (isOwnProfile === true) assert.equal((await read(async () => ({ data }))).id, 42);
  else await assert.rejects(read(async () => ({ data })));
});
