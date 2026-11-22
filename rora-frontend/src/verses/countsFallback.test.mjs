import test from "node:test";
import assert from "node:assert/strict";
import { PostCountsStore } from "./postCountsStore.js";
import { createVerseStatsHub } from "./verseLiveStats.js";
import { COVERED_COUNTS_POLL_MS } from "./verseStatsCoverage.js";
import { createMemoryMediaBackend, createPersistentMediaCache } from "../platform/persistentMediaCache.js";
import { createSessionBoundary } from "../platform/sessionBoundary.js";
import { isProtectedMediaUrl } from "../platform/nativeMedia.js";

// Refinement list 03 part 2 (owner): /content/counts is a fallback while verse.stats covers the Verse shown.

function storeWith(covered) {
  const reads = [];
  const store = new PostCountsStore(async (url, { params }) => {
    reads.push(params.postIds);
    return { data: { items: params.postIds.split(",").map((postId) => ({ postId, counts: { postId, likeCount: 3, commentCount: 1, shareCount: 0 } })) } };
  }, () => true, covered);
  store.watch("901", () => {}, () => true, { likeCount: 1 });
  return { store, reads };
}

test("under live stats the 30 s timer reads at most every 120 s; subscribe, resync and resume still read", async () => {
  const { store, reads } = storeWith(() => true);
  let now = 1_000_000;
  await store.read(now, { reason: "subscribe" });
  assert.equal(reads.length, 1, "on subscribe");
  for (let tick = 1; tick <= 3; tick += 1) await store.read(now + tick * 30_000, { reason: "interval" });
  assert.equal(reads.length, 1, "30, 60 and 90 s timers are skipped");
  await store.read(now + COVERED_COUNTS_POLL_MS, { reason: "interval" });
  assert.equal(reads.length, 2, "the fallback at 120 s");
  now += COVERED_COUNTS_POLL_MS;
  await store.read(now + 10_000, { reason: "resync" });
  assert.equal(reads.length, 3, "a reconnect reads");
  await store.read(now + 20_000, { reason: "resume" });
  assert.equal(reads.length, 4, "a return to the front reads");
  await store.read(now + 21_000, { reason: "resume" });
  assert.equal(reads.length, 4, "never more than once in 5 s");
});

test("with no live stats covering the posts shown the 30 s poll stays", async () => {
  const { store, reads } = storeWith(() => false);
  for (let tick = 0; tick < 4; tick += 1) await store.read(1_000_000 + tick * 30_000, { reason: "interval" });
  assert.equal(reads.length, 4);
  const failing = storeWith(() => { throw new Error("no hub"); });
  await failing.store.read(1_000_000, { reason: "interval" });
  await failing.store.read(1_030_000, { reason: "interval" });
  assert.equal(failing.reads.length, 2, "an unknown coverage is no coverage");
});

function hubWith({ connected = () => true, subscribeOk = true } = {}) {
  let handlers = null;
  const confirmed = [], refreshed = [];
  const hub = createVerseStatsHub({
    subscribe: (verseId, next) => { handlers = next; if (!subscribeOk) next.onStatus?.("CLOSED"); return { ok: subscribeOk, unsubscribe: () => {} }; },
    apply: () => {}, read: async () => null,
    refreshAll: (verseId) => refreshed.push(verseId), onConfirm: (verseId) => confirmed.push(verseId), connected,
    setTimer: (fn) => fn, clearTimer: () => {}, now: () => 0,
  });
  return { hub, confirmed, refreshed, resync: () => handlers.onResync({}), status: (value) => handlers.onStatus(value) };
}

test("a Verse is covered once its subscription is confirmed, and no longer when it is refused, closed or offline", () => {
  let online = true;
  const { hub, confirmed, refreshed, resync, status } = hubWith({ connected: () => online });
  const detach = hub.attach(77, {});
  assert.equal(hub.covering(77), false, "not before the stream confirms it");
  resync();
  assert.deepEqual(confirmed, ["77"], "the counts are read once on subscribe");
  assert.deepEqual(refreshed, [], "the Verse itself is not re-read for its own confirmation");
  assert.equal(hub.covering(77), true);
  assert.equal(hub.covering(), true);
  assert.equal(hub.covering(78), false, "another Verse is not covered");
  online = false;
  assert.equal(hub.covering(77), false, "the stream is down: poll");
  online = true;
  status("CHANNEL_ERROR");
  assert.equal(hub.covering(77), false, "refused: poll");
  status("SUBSCRIBED");
  assert.equal(hub.covering(77), true);
  detach();
  assert.equal(hub.covering(), false, "left: nothing covered");
  const closed = hubWith({ subscribeOk: false });
  closed.hub.attach(77, {});
  assert.equal(closed.hub.covering(77), false);
});

test("a new Showcase cover is a new URL: the media store never shows the old picture for it", async () => {
  const path = "/verses/77/showcase/works/123/image?v=cover-a";
  assert.equal(isProtectedMediaUrl(path, "https://api.test"), true);
  const first = new URL(path, "https://api.test").href;
  const second = new URL("/verses/77/showcase/works/123/image?v=cover-b", "https://api.test").href;
  assert.notEqual(first, second);
  const boundary = createSessionBoundary();
  boundary.reset(28, { reason: "session_start" });
  const cache = createPersistentMediaCache({ backend: createMemoryMediaBackend(), boundary, persistDelayMs: 0 });
  assert.equal(await cache.put(first, new Blob([new Uint8Array(8)], { type: "image/jpeg" }), { cacheControl: "private, max-age=86400, immutable", type: "image/jpeg" }), true);
  assert.ok((await cache.get(first))?.blob, "the old cover is kept under its own URL");
  assert.equal(await cache.get(second), null, "the new cover is not found: it is fetched and shown");
});
