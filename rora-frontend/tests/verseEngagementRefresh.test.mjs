import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const source = process.env.CP_TEST_SOURCE_REF;
const { VerseEngagementStore } = source
  ? await import(`data:text/javascript;base64,${Buffer.from(execFileSync('git', ['show', `${source}:rora-frontend/src/main/engagement/verseEngagementStore.js`])).toString('base64')}`)
  : await import('../src/main/engagement/verseEngagementStore.js');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const item = (id = 7, stats = {}) => ({ verseId: id, stats: { likeCount: 3, commentCount: 5, shareCount: 2, viewerLiked: false, ...stats }, viewer: { canLike: true } });
const answer = (...items) => ({ data: { items } });
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { resolve, promise }; };

for (const likeCount of [0, 9, null]) test(`like ACK ${likeCount} updates before a held follow-up read; never guesses null`, async () => {
  const gate = deferred(); let reads = 0, posts = 0;
  const store = new VerseEngagementStore({ get: () => ++reads === 1 ? answer(item()) : gate.promise,
    post: async () => { posts++; return { data: { liked: true, likeCount } }; } });
  await store.read(['7']); const action = store.like(7); await tick(); const state = store.snapshot(7);
  gate.resolve(answer(item(7, { likeCount: 11, viewerLiked: true }))); await action;
  // 2.2.18 item 21: a tap moves the count at once (+1); an ACK without a count keeps that until the read.
  assert.equal(state.item.stats.likeCount, likeCount ?? 4); assert.equal(state.item.stats.viewerLiked, true); assert.equal(posts, 1);
});
test('a read started before a like cannot roll back its ACK, even while next read is held', async () => {
  const old = deferred(), fresh = deferred(); let reads = 0;
  const store = new VerseEngagementStore({ get: () => ++reads === 1 ? answer(item()) : reads === 2 ? old.promise : fresh.promise,
    post: async () => ({ data: { liked: true, likeCount: 12 } }) });
  await store.read(['7']); const read = store.read(['7']); await tick(); const action = store.like(7); await tick();
  old.resolve(answer(item(7, { likeCount: 1 }))); await read; await tick(); const state = store.snapshot(7);
  fresh.resolve(answer(item(7, { likeCount: 12, viewerLiked: true }))); await action;
  assert.equal(state.item.stats.likeCount, 12); assert.equal(state.item.stats.viewerLiked, true);
});
test('comment/share refresh retires an older read before scheduling the authoritative follow-up', async () => {
  const old = deferred(), fresh = deferred(); let reads = 0;
  const store = new VerseEngagementStore({ get: () => ++reads === 1 ? answer(item()) : reads === 2 ? old.promise : fresh.promise });
  await store.read(['7']); const read = store.read(['7']); await tick(); store.refresh(7);
  old.resolve(answer(item(7, { commentCount: 1 }))); await read; await tick(); const during = store.snapshot(7).item.stats.commentCount;
  fresh.resolve(answer(item(7, { commentCount: 6 }))); await store.reading;
  assert.equal(during, 5); assert.equal(store.snapshot(7).item.stats.commentCount, 6);
});
test('quiet network failure retains known totals and produces no new error', async () => {
  let fail = false; const store = new VerseEngagementStore({ get: async () => { if (fail) throw Error('503'); return answer(item()); } });
  await store.read(['7']); fail = true; await store.read(['7'], { quiet: true });
  assert.equal(store.snapshot(7).item.stats.commentCount, 5); assert.equal(store.snapshot(7).error, '');
});
test('failed post-ACK optional read keeps confirmed like without retrying or reporting the action failed', async () => {
  let reads = 0, posts = 0; const store = new VerseEngagementStore({ get: async () => { if (++reads > 1) throw Error('503'); return answer(item()); },
    post: async () => { posts++; return { data: { liked: true, likeCount: 4 } }; } });
  await store.read(['7']); assert.equal(await store.like(7), 'updated');
  assert.equal(store.snapshot(7).item.stats.likeCount, 4); assert.equal(store.snapshot(7).error, ''); assert.equal(posts, 1);
});
for (const status of [401, 403, 404]) test(`denial ${status} clears cached authority even in quiet refresh`, async () => {
  let fail = false; const store = new VerseEngagementStore({ get: async () => { if (fail) throw { response: { status } }; return answer(item()); } });
  await store.read(['7']); fail = true; await store.read(['7'], { quiet: true }); assert.equal(store.snapshot(7).item, null);
});
test('authorized omission clears cached authority', async () => {
  let absent = false; const store = new VerseEngagementStore({ get: () => answer(...(absent ? [] : [item()])) });
  await store.read(['7']); absent = true; await store.read(['7'], { quiet: true }); assert.equal(store.snapshot(7).item, null);
});
for (const value of [null, '0', -1, Number.MAX_SAFE_INTEGER + 1]) test(`invalid read count ${value} retains known total, not authority`, async () => {
  let next = item(); const store = new VerseEngagementStore({ get: () => answer(next) }); await store.read(['7']);
  next = { ...item(7, { likeCount: value, commentCount: 0 }), viewer: { canLike: false } }; await store.read(['7']);
  assert.equal(store.snapshot(7).item.stats.likeCount, 3); assert.equal(store.snapshot(7).item.stats.commentCount, 0); assert.equal(store.snapshot(7).item.viewer.canLike, false);
});
test('duplicate/malformed response does not replace known counts or fabricate disappearance', async () => {
  let rows = [item()]; const store = new VerseEngagementStore({ get: () => answer(...rows) }); await store.read(['7']);
  for (const next of [[item(7, { likeCount: 1 }), item(7, { likeCount: 2 })], [item(9)]]) {
    rows = next; await store.read(['7'], { quiet: true }); assert.equal(store.snapshot(7).item.stats.likeCount, 3);
  }
});
test('unmounted read cannot replace cached rows; next mount reads afresh', async () => {
  let next = answer(item()); const gate = deferred(); const store = new VerseEngagementStore({ get: () => next });
  const unsub = store.subscribe(7, () => {}); await tick(); next = gate.promise; store.refresh(7); await tick(); unsub();
  gate.resolve(answer(item(7, { likeCount: 99 }))); await store.reading; assert.equal(store.snapshot(7).item.stats.likeCount, 3);
  next = answer(item(7, { likeCount: 4 })); const stop = store.subscribe(7, () => {}); await tick(); await store.reading; assert.equal(store.snapshot(7).item.stats.likeCount, 4); stop();
});
test('unmounted like ACK cannot publish, refresh or produce an obsolete action error', async () => {
  const gate = deferred(); let reads = 0;
  const store = new VerseEngagementStore({ get: () => { reads++; return answer(item()); }, post: () => gate.promise });
  const stop = store.subscribe(7, () => {}); await tick(); const action = store.like(7); stop(); gate.resolve({ data: { liked: true, likeCount: 99 } }); await action;
  assert.equal(store.snapshot(7).item.stats.likeCount, 3); assert.equal(reads, 1); assert.equal(store.snapshot(7).busy, false);
});
test('uncertain action survives unmount; next like checks first and never sends again when it had landed', async () => {
  let posts = 0, liked = false; const store = new VerseEngagementStore({ get: () => answer(item(7, { viewerLiked: liked, likeCount: liked ? 4 : 3 })), post: async () => { posts++; liked = true; throw Error('lost ACK'); } });
  const stop = store.subscribe(7, () => {}); await tick(); await assert.rejects(store.like(7)); stop();
  const stop2 = store.subscribe(7, () => {}); await tick(); assert.equal(await store.like(7, { want: true }), 'checked'); assert.equal(posts, 1); stop2();
});
test('2.2.18 item 21: after a lost answer the next tap checks, then sends once when the like had not landed', async () => {
  let posts = 0, fail = true, liked = false; const store = new VerseEngagementStore({ get: () => answer(item(7, { viewerLiked: liked, likeCount: liked ? 4 : 3 })), post: async () => { posts++; if (fail) throw Error('lost ACK'); liked = true; return { data: { liked: true, likeCount: 4 } }; } });
  await store.read(['7']); await assert.rejects(store.like(7)); fail = false;
  assert.equal(await store.like(7), 'updated'); assert.equal(posts, 2); assert.equal(store.snapshot(7).item.stats.viewerLiked, true);
});
test('failed uncertainty check keeps uncertainty and never retries write', async () => {
  let failRead = false, posts = 0; const store = new VerseEngagementStore({ get: () => { if (failRead) throw Error('offline'); return answer(item()); }, post: () => { posts++; throw Error('lost'); } });
  await store.read(['7']); await assert.rejects(store.like(7)); failRead = true; await assert.rejects(store.like(7));
  assert(store.uncertain.has('7')); assert.equal(posts, 1); assert.equal(store.snapshot(7).item.stats.likeCount, 3);
});
test('quiet reads batch only visible subscriptions and drop a response hidden meanwhile', async () => {
  let visible = true, held = false; const gate = deferred(), batches = [];
  const store = new VerseEngagementStore({ get: (_, { params }) => { batches.push(params.ids); return held ? gate.promise : answer(...params.ids.split(',').map(id => item(Number(id)))); } });
  const a = store.subscribe(7, () => {}, () => visible), b = store.subscribe(8, () => {}, () => false); await tick(); batches.length = 0;
  held = true; store.refreshVisible(); await tick(); visible = false; gate.resolve(answer(item(7, { likeCount: 99 }))); await store.reading;
  assert.deepEqual(batches, ['7']); assert.equal(store.snapshot(7).item.stats.likeCount, 3); a(); b();
});
test('unsubscribe before queued initial read prevents HTTP; dispose aborts reads and cannot publish', async () => {
  let calls = 0, signal; const gate = deferred(); const store = new VerseEngagementStore({ get: (_, config) => { calls++; signal = config.signal; return gate.promise; } });
  const stop = store.subscribe(7, () => {}); stop(); await tick(); assert.equal(calls, 0);
  const reading = store.read(['8']); await tick(); store.dispose(); gate.resolve(answer(item(8))); await reading;
  assert.equal(signal.aborted, true); assert.equal(store.snapshot(8), null);
});
test('invalid Verse IDs never enter an HTTP batch', async () => {
  const calls = []; const store = new VerseEngagementStore({ get: (_, { params }) => { calls.push(params.ids); return answer(item(7)); } });
  await store.read(['07', 0, 'x', '1.5', '10000000000', '7', 7]); assert.deepEqual(calls, ['7']);
});

test('duplicate card background timers coalesce across separate tasks; explicit refresh still runs', async () => {
  let calls = 0; const store = new VerseEngagementStore({ get: () => { calls++; return answer(item()); } });
  const a = store.subscribe(7, () => {}), b = store.subscribe(7, () => {}); await tick(); calls = 0;
  store.refreshVisible(); await tick(); store.refreshVisible(); await tick();
  assert.equal(calls, 1); store.refresh(7); await tick(); assert.equal(calls, 2); a(); b();
});
test('a hidden document neither dispatches nor accepts a quiet response', async () => {
  const prior = globalThis.document; globalThis.document = { visibilityState: 'visible' };
  try {
    let held = false, calls = 0; const gate = deferred();
    const store = new VerseEngagementStore({ get: () => { calls++; return held ? gate.promise : answer(item()); } });
    const stop = store.subscribe(7, () => {}); await tick(); held = true;
    store.refreshVisible(); await tick(); globalThis.document.visibilityState = 'hidden';
    gate.resolve(answer(item(7, { likeCount: 99 }))); await store.reading; const before = calls;
    store.refreshVisible(); await tick(); assert.equal(calls, before); assert.equal(store.snapshot(7).item.stats.likeCount, 3); stop();
  } finally { if (prior === undefined) delete globalThis.document; else globalThis.document = prior; }
});

test('remount during an unresolved toggle cannot start a second toggle or an early uncertainty check', async () => {
  let posts = 0, liked = false; const gate = deferred();
  const store = new VerseEngagementStore({ get: () => answer(item(7, { viewerLiked: liked, likeCount: liked ? 4 : 3 })), post: () => { posts++; return gate.promise; } });
  const stop = store.subscribe(7, () => {}); await tick(); const action = store.like(7); stop();
  const stop2 = store.subscribe(7, () => {}); await tick(); const waiting = store.like(7); assert.equal(posts, 1);
  liked = true; gate.resolve({ data: { liked: true, likeCount: 4 } }); await action; await waiting; await tick(); await store.reading;
  assert.equal(store.snapshot(7).busy, false); assert.equal(store.snapshot(7).item.stats.likeCount, 4); assert.equal(posts, 1); stop2();
});

// Release 2.2.18 (owner item 21): Instagram's heart on Verse cards.
test('2.2.18 item 21: the heart and count change at once, before the server answers; the button is never busy', async () => {
  const gate = deferred(); const store = new VerseEngagementStore({ get: () => answer(item()), post: () => gate.promise });
  await store.read(['7']); const action = store.like(7);
  assert.equal(store.snapshot(7).item.stats.viewerLiked, true); assert.equal(store.snapshot(7).item.stats.likeCount, 4); assert.equal(store.snapshot(7).busy, false);
  assert.equal(store.snapshot(7).pop, 1);
  gate.resolve({ data: { liked: true, likeCount: 4 } }); assert.equal(await action, 'updated');
});
test('2.2.18 item 21: a refused like rolls the heart and count back to the server\'s last answer', async () => {
  const store = new VerseEngagementStore({ get: () => answer(item()), post: async () => { throw { response: { status: 429 } }; } });
  await store.read(['7']); const action = store.like(7); assert.equal(store.snapshot(7).item.stats.viewerLiked, true);
  await assert.rejects(action, /Tap again to check/);
  assert.equal(store.snapshot(7).item.stats.viewerLiked, false); assert.equal(store.snapshot(7).item.stats.likeCount, 3); assert.equal(store.uncertain.has('7'), false);
});
test('2.2.18 item 21: a double tap only ever likes; on a liked Verse it sends nothing and still pops the heart', async () => {
  let posts = 0; const store = new VerseEngagementStore({ get: () => answer(item(7, { viewerLiked: true, likeCount: 4 })), post: async () => { posts++; return { data: { liked: false, likeCount: 3 } }; } });
  await store.read(['7']); assert.equal(await store.like(7, { want: true }), 'unchanged'); assert.equal(await store.like(7, { want: true }), 'unchanged');
  assert.equal(posts, 0); assert.equal(store.snapshot(7).item.stats.viewerLiked, true); assert.equal(store.snapshot(7).pop, 2);
});
test('2.2.18 item 21: tapping back before the first answer sends the second toggle once, and the card ends as wanted', async () => {
  let posts = 0, liked = false; const gate = deferred();
  const store = new VerseEngagementStore({ get: () => answer(item(7, { viewerLiked: liked, likeCount: liked ? 4 : 3 })),
    post: async () => { posts++; if (posts === 1) await gate.promise; liked = !liked; return { data: { liked, likeCount: liked ? 4 : 3 } }; } });
  await store.read(['7']); const action = store.like(7); store.like(7); store.like(7);
  assert.equal(store.snapshot(7).item.stats.viewerLiked, true); gate.resolve(); await action;
  assert.equal(posts, 1); assert.equal(store.snapshot(7).item.stats.viewerLiked, true); assert.equal(store.snapshot(7).item.stats.likeCount, 4);
});
test('2.2.18 item 21: a read arriving mid-like never flips the heart back while the person is still liking', async () => {
  const gate = deferred(); let liked = false;
  const store = new VerseEngagementStore({ get: () => answer(item(7, { viewerLiked: liked, likeCount: liked ? 4 : 3 })), post: async () => { await gate.promise; liked = true; return { data: { liked: true, likeCount: 4 } }; } });
  await store.read(['7']); const action = store.like(7); await store.read(['7'], { quiet: true });
  assert.equal(store.snapshot(7).item.stats.viewerLiked, true); assert.equal(store.snapshot(7).item.stats.likeCount, 4);
  gate.resolve(); await action; assert.equal(store.snapshot(7).item.stats.viewerLiked, true);
});
