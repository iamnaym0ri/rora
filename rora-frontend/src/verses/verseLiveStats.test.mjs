import test from "node:test";
import assert from "node:assert/strict";
import { createVerseStatsHub, liveStatsCounts, liveStatsPatch, storeCountFields, verseStatsEvent } from "./verseLiveStats.js";
import { createVerseContentCache } from "./verseContentCache.js";
import { createSessionBoundary } from "../platform/sessionBoundary.js";
import { leavesForMain } from "./verseExitTransition.js";

// Refinement list 02 (owner, 22 Nov 2026): live stats, the Verse content cache and the exit's destination rule.

function fakeTimers() {
  let next = 1;
  const queue = new Map();
  return {
    setTimer: (fn) => { const id = next++; queue.set(id, fn); return id; },
    clearTimer: (id) => queue.delete(id),
    flush: async () => {
      while (queue.size) {
        const [id, fn] = queue.entries().next().value;
        queue.delete(id);
        fn();
        await new Promise((resolve) => setImmediate(resolve));
      }
    },
    size: () => queue.size,
  };
}

function hubWith({ read = async () => ({ likeCount: 9 }) } = {}) {
  const timers = fakeTimers();
  const applied = [], reads = [], refreshed = [];
  let handlers = null, subscribed = 0, unsubscribed = 0;
  let clock = 0;
  const hub = createVerseStatsHub({
    subscribe: (verseId, next) => { subscribed += 1; handlers = next; return { unsubscribe: () => { unsubscribed += 1; } }; },
    apply: (postId, counts) => applied.push({ postId, counts }),
    read: async (postId) => { reads.push(postId); return read(postId); },
    refreshAll: (verseId) => refreshed.push(verseId),
    setTimer: timers.setTimer, clearTimer: timers.clearTimer, now: () => clock,
  });
  return { hub, timers, applied, reads, refreshed, emit: (data) => handlers.onChanged(data), resync: () => handlers.onResync({}),
    advance: (ms) => { clock += ms; }, counts: () => ({ subscribed, unsubscribed }) };
}

test("an event's absolute counts are read in the vocabularies every surface takes", () => {
  assert.deepEqual(liveStatsCounts({ likeCount: 4, commentCount: 2, viewCount: 10, measuredAt: "x" }), { likeCount: 4, commentCount: 2, viewCount: 10 });
  assert.deepEqual(liveStatsCounts({ stars: { count: 3 }, shares: 1 }), { likeCount: 3, shareCount: 1 });
  assert.equal(liveStatsCounts({ likeCount: -1, commentCount: 1.5 }), null);
  assert.equal(liveStatsCounts(null), null);
  assert.deepEqual(liveStatsPatch({ likeCount: 4, commentCount: 2 }), { exact: true, reactionCount: 4, commentCount: 2 });
  assert.deepEqual(storeCountFields({ likeCount: 4, viewCount: 9 }), { likeCount: 4 });
  assert.equal(verseStatsEvent({ verseId: 8, postId: "12" }, 7), null, "another Verse's event is not this one's");
  assert.equal(verseStatsEvent({ verseId: 7, postId: "x" }, 7), null);
  assert.deepEqual(verseStatsEvent({ verseId: 7, postId: 12, surface: "showcase", counts: { likeCount: 1 } }, 7),
    { verseId: "7", postId: "12", surface: "showcase", counts: { likeCount: 1 } });
});

test("counts are applied in place, with no read; consumers share one subscription", () => {
  const { hub, applied, reads, emit, counts } = hubWith();
  const heard = [];
  const leaveShell = hub.attach(7, {});
  const leaveHost = hub.attach("7", { onPost: (event) => heard.push(event.postId) });
  assert.equal(counts().subscribed, 1);
  emit({ verseId: 7, postId: "12", counts: { likeCount: 5, commentCount: 1 } });
  assert.deepEqual(applied, [{ postId: "12", counts: { likeCount: 5, commentCount: 1 } }]);
  assert.deepEqual(reads, []);
  assert.deepEqual(heard, ["12"]);
  leaveShell();
  assert.equal(counts().unsubscribed, 0);
  leaveHost();
  assert.equal(counts().unsubscribed, 1, "the last consumer closes the subscription");
});

test("an event without counts reads that one post once, coalesced", async () => {
  const { hub, timers, applied, reads, emit } = hubWith();
  hub.attach(7, {});
  emit({ verseId: 7, postId: "12" });
  emit({ verseId: 7, postId: "12" });
  emit({ verseId: 7, postId: "12" });
  await timers.flush();
  assert.deepEqual(reads, ["12"], "a burst is exactly one read");
  assert.deepEqual(applied, [{ postId: "12", counts: { likeCount: 9 } }]);
});

test("an event while its post's read runs asks for exactly one more read", async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const { hub, timers, reads, emit } = hubWith({ read: async () => { await gate; return { likeCount: 1 }; } });
  hub.attach(7, {});
  emit({ verseId: 7, postId: "12" });
  const first = timers.flush();
  await new Promise((resolve) => setImmediate(resolve));
  emit({ verseId: 7, postId: "12" });
  emit({ verseId: 7, postId: "12" });
  release();
  await first;
  await new Promise((resolve) => setImmediate(resolve));
  await timers.flush();
  assert.deepEqual(reads, ["12", "12"]);
});

test("the first resync confirms; a reconnect or a resume re-reads what is shown once", async () => {
  const { hub, refreshed, resync, advance } = hubWith();
  let shown = 0;
  hub.attach(7, { refreshShown: () => { shown += 1; } });
  resync();
  assert.equal(shown, 0, "the subscription's own confirmation is not a reconnect");
  advance(10_000);
  resync();
  assert.equal(shown, 1);
  assert.deepEqual(refreshed, ["7"]);
  assert.equal(hub.resume(), 0, "a resume right after a reconnect is the same re-read");
  advance(6_000);
  assert.equal(hub.resume(), 1);
  assert.equal(shown, 2);
});

test("the content cache is per account and is dropped on logout or an account switch", () => {
  const boundary = createSessionBoundary();
  const cache = createVerseContentCache(boundary, { limit: 2 });
  cache.write("recipe", "showcase:7", { works: [1] });
  assert.equal(cache.read("recipe", "showcase:7"), undefined, "no account, no cache");
  boundary.reset(28, { reason: "session_start" });
  cache.write("recipe", "showcase:7", { works: [1] });
  assert.deepEqual(cache.read("recipe", "showcase:7"), { works: [1] });
  cache.write("recipe", "a", 1);
  cache.write("recipe", "b", 2);
  assert.equal(cache.read("recipe", "showcase:7"), undefined, "bounded: the least recently used goes");
  boundary.reset(30, { reason: "account_change" });
  assert.equal(cache.read("recipe", "b"), undefined);
  assert.equal(cache.size("recipe"), 0);
  cache.write("recipe", "b", 3);
  boundary.reset(null, { reason: "logout" });
  assert.equal(cache.size("recipe"), 0);
});

test("the exit plays only when a Verse is left for Main", () => {
  for (const path of ["/main/verses", "/main/feed", "/app", "/profile/x", "/main/messages"]) assert.equal(leavesForMain(path), true, path);
  for (const path of ["/verse/night-owls/feed", "/login", "/", "/tos"]) assert.equal(leavesForMain(path), false, path);
});
