import test from 'node:test';
import assert from 'node:assert/strict';
import { PostCountsStore, postEngagementFields } from '../verses/postCountsStore.js';

// 2.2.17 item 3: one engagement state per post, newest server value wins,
// optimistic changes show at once and retract on failure.
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const view = (store, id = '41') => store.snapshot(id) || {};
const likeAck = (liked, like_count) => ({ data: { payload: { liked, like_count } } });

test('a fresher server value replaces the feed baseline (no "liked but 0" on reopen)', () => {
  const store = new PostCountsStore(async () => ({}));
  const stop = store.watch('41', () => {}, undefined, { likeCount: 0, likedByMe: false });
  assert.deepEqual(view(store), { likeCount: 0, likedByMe: false });
  const focusRead = store.stamp();
  store.observe('41', { likeCount: 1, likedByMe: true, commentCount: 2 }, focusRead);
  assert.deepEqual(view(store), { likeCount: 1, commentCount: 2, likedByMe: true });
  stop();
  // Reopen: the feed's stale props are only a placeholder and lose to the stamped value.
  store.watch('41', () => {}, undefined, { likeCount: 0, likedByMe: false });
  assert.equal(view(store).likeCount, 1);
  assert.equal(view(store).likedByMe, true);
});

test('a response that started earlier never overwrites a newer value', () => {
  const store = new PostCountsStore(async () => ({}));
  store.watch('41', () => {});
  const early = store.stamp(), late = store.stamp();
  store.observe('41', { likeCount: 5 }, late);
  store.observe('41', { likeCount: 3 }, early);
  assert.equal(view(store).likeCount, 5);
});

test('unstamped baselines are dropped when nobody shows the post; stamped values stay', () => {
  const store = new PostCountsStore(async () => ({}));
  const stop = store.watch('41', () => {}, undefined, { commentCount: 4 });
  store.observe('41', { likeCount: 2 }, store.stamp());
  stop();
  const next = store.watch('41', () => {}, undefined, { commentCount: 9 });
  assert.equal(view(store).commentCount, 9);
  assert.equal(view(store).likeCount, 2);
  next();
});

test('an added comment counts at once and retracts when the write fails', () => {
  const store = new PostCountsStore(async () => ({}));
  let renders = 0;
  store.watch('41', () => { renders++; }, undefined, { commentCount: 3 });
  const failed = store.begin('41', 'commentCount', 1);
  assert.equal(view(store).commentCount, 4);
  store.finish(failed);
  assert.equal(view(store).commentCount, 3);
  const held = store.begin('41', 'commentCount', 1);
  store.finish(held, { held: true });
  assert.equal(view(store).commentCount, 3, 'a held comment adds nothing');
  const sent = store.begin('41', 'commentCount', 1);
  store.finish(sent, { comment: { id: 9 } });
  assert.equal(view(store).commentCount, 4);
  assert.ok(renders >= 6);
});

test('two comments in flight: the first answer keeps the second still pending', () => {
  const store = new PostCountsStore(async () => ({}));
  store.watch('41', () => {}, undefined, { commentCount: 0 });
  const a = store.begin('41', 'commentCount', 1), b = store.begin('41', 'commentCount', 1);
  assert.equal(view(store).commentCount, 2);
  store.finish(a, {});
  assert.equal(view(store).commentCount, 2);
  store.finish(b);
  assert.equal(view(store).commentCount, 1);
});

test('like updates at once, is confirmed by the server, and retracts on failure', async () => {
  const store = new PostCountsStore(async () => ({}));
  store.watch('41', () => {}, undefined, { likeCount: 7, likedByMe: false });
  const first = deferred();
  const done = store.toggleLike('41', () => first.promise);
  assert.deepEqual(view(store), { likeCount: 8, likedByMe: true });
  first.resolve(likeAck(true, 8));
  assert.deepEqual(await done, { ok: true, liked: true });
  assert.deepEqual(view(store), { likeCount: 8, likedByMe: true });

  const second = deferred();
  const failing = store.toggleLike('41', () => second.promise);
  assert.deepEqual(view(store), { likeCount: 7, likedByMe: false });
  second.reject(new Error('offline'));
  const outcome = await failing;
  assert.equal(outcome.ok, false);
  assert.deepEqual(view(store), { likeCount: 8, likedByMe: true });
});

test('rapid taps send one request at a time and end where the person left it', async () => {
  const store = new PostCountsStore(async () => ({}));
  store.watch('41', () => {}, undefined, { likeCount: 0, likedByMe: false });
  let server = false, count = 0, calls = 0;
  const gates = [];
  const send = () => { calls++; const gate = deferred(); gates.push(gate); return gate.promise.then(() => { server = !server; count += server ? 1 : -1; return likeAck(server, count); }); };
  const done = store.toggleLike('41', send); // like
  store.toggleLike('41', send); // unlike while the first is in flight
  assert.deepEqual(view(store), { likeCount: 0, likedByMe: false });
  assert.equal(calls, 1);
  gates[0].resolve();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls, 2, 'the server says liked, the person wants unliked: one more toggle');
  gates[1].resolve();
  assert.deepEqual(await done, { ok: true, liked: false });
  assert.deepEqual(view(store), { likeCount: 0, likedByMe: false });
});

test('double-tap like on a liked post sends nothing', async () => {
  const store = new PostCountsStore(async () => ({}));
  store.watch('41', () => {}, undefined, { likeCount: 3, likedByMe: true });
  let calls = 0;
  const outcome = await store.toggleLike('41', async () => { calls++; return likeAck(false, 2); }, { want: true });
  assert.equal(calls, 0);
  assert.deepEqual(outcome, { ok: true, liked: true });
});

test('a wrong "not liked" placeholder corrects itself against the toggle endpoint', async () => {
  const store = new PostCountsStore(async () => ({}));
  store.watch('41', () => {}, undefined, { likeCount: 5, likedByMe: false });
  let server = true, count = 5; // the server already has this like
  const outcome = await store.toggleLike('41', async () => { server = !server; count += server ? 1 : -1; return likeAck(server, count); });
  assert.deepEqual(outcome, { ok: true, liked: true });
  assert.deepEqual(view(store), { likeCount: 5, likedByMe: true });
});

test('a counts read never overwrites a like or comment still in flight', async () => {
  const counts = (likeCount, commentCount) => ({ postId: '41', likeCount, commentCount, shareCount: 0, measuredAt: '2026-11-12T10:00:00Z' });
  let answer;
  const store = new PostCountsStore(async () => ({ data: { items: [{ postId: '41', counts: answer }] } }));
  store.watch('41', () => {}, () => true, { likeCount: 1, likedByMe: false, commentCount: 0 });
  const gate = deferred();
  const done = store.toggleLike('41', () => gate.promise);
  const comment = store.begin('41', 'commentCount', 1);
  answer = counts(1, 0);
  await store.read(10000);
  assert.deepEqual(view(store), { likeCount: 2, commentCount: 1, shareCount: 0, likedByMe: true });
  gate.resolve(likeAck(true, 2)); await done;
  store.finish(comment, {});
  answer = counts(2, 1);
  await store.read(20000);
  assert.deepEqual(view(store), { likeCount: 2, commentCount: 1, shareCount: 0, likedByMe: true });
});

test('a read that started before a like settled cannot undo it', async () => {
  const read = deferred();
  const store = new PostCountsStore(() => read.promise);
  store.watch('41', () => {}, () => true, { likeCount: 1, likedByMe: false });
  const reading = store.read(10000); // starts before the like
  await store.toggleLike('41', async () => likeAck(true, 2));
  read.resolve({ data: { items: [{ postId: '41', counts: { postId: '41', likeCount: 1, commentCount: 0, shareCount: 0, measuredAt: '2026-11-12T10:00:00Z' } }] } });
  await reading;
  assert.equal(view(store).likeCount, 2);
});

test('an older mutation answer arriving last does not replace a newer one', () => {
  const store = new PostCountsStore(async () => ({}));
  store.watch('41', () => {}, undefined, { likeCount: 1 });
  const older = store.begin('41', 'likeCount'), newer = store.begin('41', 'likeCount');
  store.finish(newer, { payload: { like_count: 3 } });
  store.finish(older, { payload: { like_count: 2 } });
  assert.equal(view(store).likeCount, 3);
});

test('non-canonical IDs are ignored and the snapshot object is stable', () => {
  const store = new PostCountsStore(async () => ({}));
  assert.equal(store.observe('seed:9', { likeCount: 1 }, store.stamp()), false);
  store.watch('41', () => {}, undefined, { likeCount: 1 });
  const before = store.snapshot('41');
  store.observe('41', { likeCount: 1 }, store.stamp());
  assert.equal(store.snapshot('41'), before);
});

test('postEngagementFields keeps absent values absent', () => {
  assert.deepEqual(postEngagementFields({ like_count: 3, liked_by_me: true }), { likeCount: 3, likedByMe: true });
  assert.deepEqual(postEngagementFields({ caption: 'x' }), {});
  assert.deepEqual(postEngagementFields({ likeCount: -1, comment_count: '4' }), { commentCount: 4 });
});
