// Release 2.2.19 (owner item 11): a pull to refresh (a seed) shuffles the joined feed's bundles by the seed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJoinedVerseBundles } from '../../src/main/feed/joinedVerseBundles.js';

// Six Verses, two posts each, newest first as the server sends a cold page. Verse 1 is the default Verse.
const packets = [];
for (let round = 0; round < 2; round += 1) {
  for (let verse = 1; verse <= 6; verse += 1) {
    packets.push({ packetId: `${verse}-${round}`, verse: { verseId: verse, verseName: `V${verse}` }, meta: { createdAt: new Date(Date.UTC(2026, 10, 14, 12 - round, 60 - verse)).toISOString() } });
  }
}
const order = bundles => bundles.map(bundle => bundle.verse.verseId);
const options = { preferredVerseId: 1, seedWindow: 30 };

test('no seed keeps today\'s order: the default Verse first, then by newest post', () => {
  const today = order(buildJoinedVerseBundles(packets, { preferredVerseId: 1 }));
  assert.deepEqual(today, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(order(buildJoinedVerseBundles(packets, { ...options, seed: null })), today);
  assert.deepEqual(order(buildJoinedVerseBundles(packets, { ...options, seed: 0 })), today); // not a valid seed
});

test('two seeds give two bundle orders', () => {
  const orders = new Set([11, 12, 13, 14, 15, 16, 17, 18].map(seed => order(buildJoinedVerseBundles(packets, { ...options, seed })).join(',')));
  assert.ok(orders.size >= 4, `only ${orders.size} distinct orders`);
  assert.notDeepEqual(order(buildJoinedVerseBundles(packets, { ...options, seed: 11 })), order(buildJoinedVerseBundles(packets, { ...options, seed: 12 })));
});

test('one seed re-read gives the same order, whatever order the posts arrive in', () => {
  const first = order(buildJoinedVerseBundles(packets, { ...options, seed: 424242 }));
  assert.deepEqual(order(buildJoinedVerseBundles(packets, { ...options, seed: 424242 })), first);
  assert.deepEqual(order(buildJoinedVerseBundles([...packets].reverse(), { ...options, seed: 424242 })), first);
});

test('with a seed the default Verse is not pinned first', () => {
  const leaders = new Set(Array.from({ length: 40 }, (_, index) => order(buildJoinedVerseBundles(packets, { ...options, seed: index + 1 }))[0]));
  assert.ok(leaders.size > 1);
});

test('every post still appears exactly once, in bundles of at most four', () => {
  for (const seed of [3, 77, 2 ** 31 - 1]) {
    const bundles = buildJoinedVerseBundles(packets, { ...options, seed });
    const ids = bundles.flatMap(bundle => bundle.packets.map(packet => packet.packetId)).sort();
    assert.deepEqual(ids, packets.map(packet => packet.packetId).sort());
    assert.ok(bundles.every(bundle => bundle.packets.length <= 4));
  }
});

test('loading more never moves a bundle already shown: later Verses follow', () => {
  const firstPage = packets.slice(0, 6); // one post from each of six Verses
  const later = [{ packetId: '7-0', verse: { verseId: 7, verseName: 'V7' }, meta: { createdAt: '2026-11-01T00:00:00Z' } }];
  const before = order(buildJoinedVerseBundles(firstPage, { ...options, seedWindow: 6, seed: 99 }));
  const after = order(buildJoinedVerseBundles([...firstPage, ...later], { ...options, seedWindow: 6, seed: 99 }));
  assert.deepEqual(after.slice(0, before.length), before);
  assert.equal(after.at(-1), 7);
});
