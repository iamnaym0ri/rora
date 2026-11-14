// Release 2.2.18 (owner item 22): a pull to refresh reshuffles the joined feed; pages keep that mix.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FEED_SEED_MAX, joinedFeedParams, newFeedSeed, validFeedSeed } from "../feed/feedShuffleSeed.js";

test("a seed is a positive 31-bit integer and a new one differs from the last", () => {
  assert.equal(newFeedSeed(() => 0), 1);
  assert.equal(newFeedSeed(() => 0.9999999999999), FEED_SEED_MAX);
  assert.ok(validFeedSeed(newFeedSeed()));
  assert.notEqual(newFeedSeed(() => 0, 1), 1);
  for (const bad of [0, -1, 1.5, FEED_SEED_MAX + 1, "7", null]) assert.equal(validFeedSeed(bad), false);
});

test("no seed on a cold open: the request is exactly as before", () => {
  assert.deepEqual(joinedFeedParams({ limit: 30 }), { limit: 30 });
  assert.deepEqual(joinedFeedParams({ limit: 30, before: "c1", seed: null }), { limit: 30, before: "c1" });
});

test("the seed rides with every page and with re-reads", () => {
  assert.deepEqual(joinedFeedParams({ limit: 30, seed: 42 }), { limit: 30, seed: 42 });
  assert.deepEqual(joinedFeedParams({ limit: 30, before: "c2", seed: 42 }), { limit: 30, before: "c2", seed: 42 });
});

test("FeedSection: a pull reshuffles; pages, recovery and packet re-reads keep the list's mix", () => {
  const source = readFileSync(new URL("../sections/FeedSection.jsx", import.meta.url), "utf8");
  assert.match(source, /const refreshFeedRead = useCallback\(\(\) => loadFeed\(\{ throwOnError: true, reshuffle: true \}\), \[loadFeed\]\);/);
  assert.match(source, /const seed = reshuffle && !append \? newFeedSeed\(Math\.random, feedSeedRef\.current\) : feedSeedRef\.current;/);
  assert.match(source, /params: joinedFeedParams\(\{ limit: FEED_LIMIT, before, seed \}\)/);
  assert.match(source, /if \(!current\(\)\) return;\n\s+feedSeedRef\.current = seed;/, "a new mix counts only once its page arrived");
  assert.match(source, /params: joinedFeedParams\(\{ limit: FEED_LIMIT, seed: feedSeedRef\.current \}\)/, "reconcilePacket reads the same mix");
  assert.equal((source.match(/"\/rora\/main\/feed\/joined-verses", \{ params: \{ limit/g) || []).length, 0, "no read left without the seed");
});
