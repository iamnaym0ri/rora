// Release 2.2.19k (owner, 19 Nov): the Joined feed never shows a bundle from the same Verse back to back; two other
// Verses come between ("reader, aesthetic, showcase, reader") unless variety runs out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJoinedVerseBundles, keptJoinedVerseBundles } from '../main/feed/joinedVerseBundles.js';

let clock = Date.UTC(2026, 10, 19, 12);
function post(verseId, recipeKey, kind = 'verse_post') {
  clock -= 60_000;
  return {
    packetId: `${verseId}-${kind}-${clock}`,
    verse: { verseId, recipeKey },
    content: { contentKind: kind },
    meta: { createdAt: new Date(clock).toISOString() },
  };
}
const many = (verseId, recipeKey, count, kind) => Array.from({ length: count }, () => post(verseId, recipeKey, kind));
const verses = bundles => bundles.map(bundle => bundle.verse.verseId);
const recipes = bundles => bundles.map(bundle => bundle.presentation.recipeKey);

// The rule, checked on any output: a repeat within two places is allowed only when variety has run out, i.e. the
// bundles from that point on come from at most two Verses (one, for a back-to-back repeat).
function assertVarietyRule(bundles) {
  const ids = verses(bundles);
  for (let i = 1; i < ids.length; i += 1) {
    const rest = new Set(ids.slice(i));
    if (ids[i] === ids[i - 1]) assert.equal(rest.size, 1, `back to back at ${i} while ${[...rest]} remain: ${ids}`);
    if (i >= 2 && ids[i] === ids[i - 2]) assert.ok(rest.size <= 2, `one between at ${i} while ${[...rest]} remain: ${ids}`);
  }
}

test("the owner's example: reader, aesthetic, showcase, reader", () => {
  const packets = [...many(1, 'aesthetic', 12), ...many(2, 'reader', 12), ...many(3, 'showcase_wall', 12)];
  const bundles = buildJoinedVerseBundles(packets, { preferredVerseId: 2 });
  assert.deepEqual(recipes(bundles).slice(0, 6), ['reader', 'aesthetic', 'showcase_wall', 'reader', 'aesthetic', 'showcase_wall']);
  assertVarietyRule(bundles);
});

test('two Verses of one recipe still alternate Verses, and recipes cycle when they can', () => {
  const packets = [...many(10, 'reader', 8), ...many(11, 'reader', 8), ...many(12, 'aesthetic', 8)];
  const bundles = buildJoinedVerseBundles(packets, {});
  assertVarietyRule(bundles);
  assert.notEqual(verses(bundles)[0], verses(bundles)[1]);
});

test('with only two Verses left it alternates, never back to back, then the last one collapses', () => {
  const bundles = buildJoinedVerseBundles([...many(1, 'aesthetic', 16), ...many(2, 'reader', 8)], { preferredVerseId: 1 });
  assert.deepEqual(verses(bundles), [1, 2, 1, 2, 1]);
  assert.equal(bundles.at(-1).isRemainder, true);
  assertVarietyRule(bundles);
});

test('two content groups of one Verse are never side by side while other Verses have posts', () => {
  const packets = [...many(1, 'aesthetic', 6, 'verse_post'), ...many(1, 'aesthetic', 6, 'board'), ...many(2, 'reader', 6), ...many(3, 'showcase_wall', 6)];
  const bundles = buildJoinedVerseBundles(packets, { preferredVerseId: 1 });
  assertVarietyRule(bundles);
});

test('every post appears exactly once', () => {
  const packets = [...many(1, 'aesthetic', 9), ...many(2, 'reader', 5), ...many(3, 'showcase_wall', 2), ...many(4, 'reader', 7)];
  for (const seed of [null, 5, 99, 2 ** 31 - 1]) {
    const ids = buildJoinedVerseBundles(packets, { seed, seedWindow: 30 }).flatMap(bundle => bundle.packets.map(packet => packet.packetId)).sort();
    assert.deepEqual(ids, packets.map(packet => packet.packetId).sort());
  }
});

test('the rule holds on random feeds, with and without a seed', () => {
  let state = 7;
  const random = () => ((state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const recipesPool = ['aesthetic', 'reader', 'showcase_wall', 'channel_hub'];
  for (let round = 0; round < 300; round += 1) {
    const packets = [];
    const count = 1 + Math.floor(random() * 6);
    for (let v = 1; v <= count; v += 1) {
      const recipe = recipesPool[Math.floor(random() * recipesPool.length)];
      packets.push(...many(v, recipe, 1 + Math.floor(random() * 14), random() < 0.2 ? 'board' : 'verse_post'));
    }
    const seed = random() < 0.5 ? null : 1 + Math.floor(random() * 1e6);
    assertVarietyRule(buildJoinedVerseBundles(packets, { seed, seedWindow: 30 }));
  }
});

test('loading more keeps every bundle already on screen exactly, and new bundles respect the last two', () => {
  const page1 = [...many(1, 'aesthetic', 4), ...many(2, 'reader', 4), ...many(3, 'showcase_wall', 4)];
  const first = buildJoinedVerseBundles(page1, { preferredVerseId: 1 });
  const page2 = [...many(1, 'aesthetic', 8), ...many(2, 'reader', 2), ...many(4, 'reader', 4)];
  const keep = keptJoinedVerseBundles(first);
  const second = buildJoinedVerseBundles([...page1, ...page2], { preferredVerseId: 1, keep });
  assert.deepEqual(second.slice(0, first.length).map(b => [b.bundleId, b.packets.map(p => p.packetId)]), first.map(b => [b.bundleId, b.packets.map(p => p.packetId)]));
  assertVarietyRule(second);
  const ids = second.flatMap(bundle => bundle.packets.map(packet => packet.packetId)).sort();
  assert.deepEqual(ids, [...page1, ...page2].map(packet => packet.packetId).sort());
});

test('a kept post that has gone is dropped, and fresh packet objects are used', () => {
  const page = [...many(1, 'aesthetic', 4), ...many(2, 'reader', 4)];
  const keep = keptJoinedVerseBundles(buildJoinedVerseBundles(page, {}));
  const updated = page.slice(1).map(packet => ({ ...packet, updated: true }));
  const bundles = buildJoinedVerseBundles(updated, { keep });
  assert.equal(bundles[0].packets.length, 3);
  assert.ok(bundles.every(bundle => bundle.packets.every(packet => packet.updated === true)));
});
