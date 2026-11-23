// Refinement list 04 (owner, 23 Nov: "the small leftovers"), android.
// Item 1 (the current account's inbox count) lives in accountSwitchShell.test.mjs and platform/accountSwitch2219n.test.mjs.
// Run: node --test src/main/contracts/refineList04Android.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CALL_HISTORY_ACTIVE_MS,
  CALL_HISTORY_FALLBACK_MS,
  FLOOR_LIST_REFRESH,
  LIST_FLOOR_MS,
  SETTINGS_REREAD_MS,
  callHistoryDelay,
  callHistoryRing,
  listRefreshNeeded,
  settingsFreshMs,
} from "../messages/lib/idleReaders.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

// ─── Item 2: idle readers ────────────────────────────────────────────────────────────────────────────────────────

test("2a: a list refresh asked for only by the open conversation's floor read is skipped while the list's own floor covers it", () => {
  assert.equal(LIST_FLOOR_MS, 60_000);
  assert.equal(listRefreshNeeded({ floorOnly: true, lastListReadAt: 91_000, now: 93_000 }), false, "the 91/93 s pair: one read");
  assert.equal(listRefreshNeeded({ floorOnly: true, lastListReadAt: 60_000, now: 65_000 }), false, "5 s apart is still a pair");
  assert.equal(listRefreshNeeded({ floorOnly: true, lastListReadAt: 91_000, now: 151_000 }), true, "the list's floor missed: read");
  assert.equal(listRefreshNeeded({ floorOnly: false, lastListReadAt: 92_900, now: 93_000 }), true, "a doorbell or a reread always reads");
  assert.equal(listRefreshNeeded(), true);
});

test("2a: ten idle minutes with the two 60 s floors drifting together make one list read a minute, not two", () => {
  // The list's floor poll (15 s ticks, skipped within 60 s of the last list read) and the open conversation's floor
  // read (4.5 s ticks, every 60 s) whose list refresh runs ~2 s later (the read, then 400 ms).
  const run = (policy) => {
    let lastList = -Infinity, lastGap = -Infinity, reads = 0;
    const pending = [];
    for (let t = 0; t <= 600_000; t += 500) {
      for (let i = pending.length - 1; i >= 0; i -= 1) {
        if (pending[i] > t) continue;
        pending.splice(i, 1);
        if (!policy || listRefreshNeeded({ floorOnly: true, lastListReadAt: lastList, now: t })) { lastList = t; reads += 1; }
      }
      if (t % 15_000 === 0 && t - lastList >= 60_000) { lastList = t; reads += 1; }
      if (t % 4_500 === 0 && t - lastGap >= 60_000) { lastGap = t; pending.push(t + 2_000); }
    }
    return reads;
  };
  const before = run(false), after = run(true);
  assert.equal(before, 12, "2.2.19w on the A16: 12 list reads in 10 min, two pairs");
  assert.equal(after, 11, "one a minute over [0, 600] s");
});

test("2a: MessagesSection marks the floor read's ask and checks it before reading the list", () => {
  const section = read("../messages/MessagesSection.jsx");
  assert.equal(FLOOR_LIST_REFRESH, "floor");
  assert.match(section, /const scheduleListRefresh = useCallback\(\(reason\) => \{\n\s*if \(reason !== FLOOR_LIST_REFRESH\) listRefreshMustRef\.current = true;/);
  assert.match(section, /if \(!listRefreshNeeded\(\{ floorOnly, lastListReadAt: lastListPollAtRef\.current, now: Date\.now\(\) \}\)\) return;\n\s*lastListPollAtRef\.current = Date\.now\(\);\n\s*refreshThreads\(\{ silent: true \}\);\n\s*loadLookInto\(\{ silent: true \}\);/);
  assert.match(section, /await loadThread\(threadId, \{ silent: true, gap: true, floorGap: !posts \}\);\n\s*scheduleListRefresh\(posts \? undefined : FLOOR_LIST_REFRESH\);/);
  // A doorbell's data (an object or null) is never the floor marker: it always reads.
  assert.match(section, /subscribeToMessageSignals\(\{ onSignal: scheduleListRefresh \}\)/);
  // The thread's own 60 s floor read stays: edits and deletes reach it through doorbells only.
  assert.match(section, /const REALTIME_FLOOR_POLL_MS = 60000;/);
});

test("2b: call history has no idle timer while the calls doorbell covers a Main conversation", () => {
  assert.equal(callHistoryDelay({ scope: "main", doorbellLive: true }), null);
  assert.equal(callHistoryDelay({ scope: "main", doorbellLive: false }), CALL_HISTORY_FALLBACK_MS, "a doorbell that cannot ring keeps 60 s");
  assert.equal(callHistoryDelay({ scope: "verse", doorbellLive: true }), CALL_HISTORY_FALLBACK_MS, "Verse calls are not on the topic");
  assert.equal(callHistoryDelay({ scope: "main", doorbellLive: true, active: true }), CALL_HISTORY_ACTIVE_MS, "a call in progress keeps 15 s");
  assert.equal(callHistoryDelay({ scope: "verse", pages: 2 }), 120_000);
  assert.equal(callHistoryRing(null, "2"), true, "a resync reads");
  assert.equal(callHistoryRing({ callId: "9", threadId: "2", state: "ended" }, 2), true);
  assert.equal(callHistoryRing({ callId: "9", threadId: "3", state: "ringing" }, 2), false, "another conversation's call");
  const history = read("../messages/vc/hooks/useCallHistory.js");
  assert.match(history, /import \{ callsDoorbell \} from '\.\.\/\.\.\/\.\.\/lib\/callsDoorbell\.js';/, "the one shared subscription");
  assert.match(history, /const delay = now \?\? callHistoryDelay\(\{ scope: query\.scope, doorbellLive: callsDoorbell\.live\(\), active, pages \}\);\n\s*timer = delay == null \? undefined : setTimeout\(read, delay\);/);
  assert.match(history, /callsDoorbell\.listen\(data => \{ if \(callHistoryRing\(data, query\.threadId\)\) ring\(\); \}\)/);
  assert.match(history, /const stopLive = callsDoorbell\.subscribeLive\(/, "the doorbell going down brings the timer back");
  assert.match(history, /unlisten\?\.\(\); stopLive\(\);/);
  // Resume and opening the conversation still read; a local call change still rereads (revision).
  assert.match(history, /document\.addEventListener\('visibilitychange', visibility\);/);
  assert.match(history, /\}, \[key, enabled, pages, revision, owned, account\]\);/);
});

test("2c: settings are read on open, on resume, after an own change and every 5 minutes", () => {
  assert.equal(SETTINGS_REREAD_MS, 300_000);
  assert.equal(settingsFreshMs({ due: true }), 0);
  assert.equal(settingsFreshMs({ due: false }), SETTINGS_REREAD_MS, "a ring or the 90 s poll takes the kept copy");
  const island = read("../messages/notifications/MainDmIsland.jsx");
  assert.match(island, /let timer = null, timedPoll = false, settingsDue = true;/, "the island's first read (opening)");
  assert.match(island, /const settingsMs = settingsFreshMs\(\{ due: settingsDue \}\);\n\s*timedPoll = false; settingsDue = false;/);
  assert.match(island, /'main\.settings', '\/rora\/main\/settings', \{ signal, timeout: 15000, freshMs: settingsMs \}\)/);
  assert.match(island, /if \(document\.visibilityState === 'visible'\) \{ settingsDue = true; void controller\.refresh\(\); \}/, "resume");
  assert.match(island, /const settingsPoll = setInterval\(\(\) => \{ timedPoll = true; settingsDue = true; void controller\.refresh\(\); \}, SETTINGS_REREAD_MS\);/);
  assert.match(island, /clearInterval\(poll\); clearInterval\(settingsPoll\);/);
  // The thread list: a ring reads it; the timed poll takes a copy checked in the last 75 s (2e).
  assert.match(island, /const freshMs = timedPoll \? ISLAND_THREADS_FRESH_MS : 0;/);
  const settings = read("../settings/hooks/useMainSettings.js");
  assert.match(settings, /async function sendSectionPatch\(sectionKey, patch\) \{\n\s*try \{\n\s*return await sendSectionPatchRequest\(sectionKey, patch\);\n\s*\} finally \{\n\s*resourceCache\.invalidate\("main\.settings"\);/);
});

test("2e: the DM island's timed list read no longer races the Messages screen's 60 s floor", async () => {
  const { ISLAND_THREADS_FRESH_MS } = await import("../messages/lib/idleReaders.js");
  const { createResourceCache, readThrough } = await import("../../platform/resourceCache.js");
  assert.equal(ISLAND_THREADS_FRESH_MS, 75_000);
  let t = 0, asked = 0;
  const request = { get: async () => { asked += 1; return { status: 200, data: { threads: [] }, headers: { etag: 'W/"1"' } }; } };
  const run = async (freshMs) => {
    const memory = new Map();
    const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k),
      get length() { return memory.size; }, key: (i) => [...memory.keys()][i] };
    const cache = createResourceCache({ storage, boundary: null, now: () => t });
    t = 0; asked = 0;
    await readThrough(request, "28", "messages.threads", "/rora/main/messages/threads", { cache, now: () => t });
    // The screen's next 60 s floor read is still in flight; the island's 90 s tick lands at 64 s on the copy from 0 s.
    t = 64_000;
    await readThrough(request, "28", "messages.threads", "/rora/main/messages/threads", { cache, now: () => t, freshMs });
    const at64 = asked;
    t = 90_001; // no screen reading: the island's own next tick
    await readThrough(request, "28", "messages.threads", "/rora/main/messages/threads", { cache, now: () => t, freshMs });
    return [at64, asked];
  };
  assert.deepEqual(await run(60_000), [2, 2], "at 60 s it read again a moment after the screen");
  assert.deepEqual(await run(ISLAND_THREADS_FRESH_MS), [1, 2], "at 75 s it takes the kept copy, and still reads on its own tick");
});

test("2d: unread-count and unread-summary count different things, so both stay (and keep their floors)", () => {
  // unread-count: the notification inbox ({ activity, messages, count }); unread-summary: DMs and Look Into
  // ({ direct, lookInto, total, messageCount }). A read elsewhere rings neither, so the timers stay.
  assert.match(read("../inbox/inboxApi.js"), /GET {2}\/rora\/main\/inbox\/v2\/unread-count {13}\{ account, activity, messages, count \}/);
  assert.match(read("../inbox/useMainInbox.js"), /const BADGE_POLL_MS = 60000;/);
  assert.match(read("../messages/useMessagesUnread.js"), /const timer = setInterval\(refresh, 90000\);/);
});

// ─── Item 3: Joined feed counts live ─────────────────────────────────────────────────────────────────────────────

function fakeFeed(cards, viewport = { width: 384, height: 832 }) {
  const rect = (top, height) => ({ top, bottom: top + height, left: 0, right: viewport.width });
  const nodes = cards.map(([post, verse, top, height = 400]) => ({
    dataset: { countPostId: post, ...(verse ? { countVerseId: verse } : {}) },
    getClientRects: () => [1], getBoundingClientRect: () => rect(top, height),
  }));
  return {
    viewport,
    root: {
      getClientRects: () => [1], closest: () => null, getBoundingClientRect: () => rect(0, 99999),
      querySelectorAll: () => nodes,
    },
  };
}

test("3: the Verses of the posts on screen, distinct, in order, at most 8; off-screen posts drop out", async () => {
  const { visibleCountPosts, visibleCountPostIds, liveStatsVerseIds, LIVE_STATS_MAX_VERSES } = await import("../feed/postCounts.js");
  const { root, viewport } = fakeFeed([["11", "5", -500], ["12", "5", 0], ["13", "6", 400], ["14", null, 600], ["15", "7", 900]]);
  assert.deepEqual(visibleCountPosts(root, viewport), [
    { postId: "12", verseId: "5" }, { postId: "13", verseId: "6" }, { postId: "14", verseId: null },
  ], "above and below the screen are not on it");
  assert.deepEqual(visibleCountPostIds(root, viewport), ["12", "13", "14"]);
  assert.deepEqual(liveStatsVerseIds(visibleCountPosts(root, viewport)), ["5", "6"]);
  assert.equal(LIVE_STATS_MAX_VERSES, 8);
  const many = Array.from({ length: 12 }, (_, i) => ({ postId: String(100 + i), verseId: String(1 + (i % 10)) }));
  assert.deepEqual(liveStatsVerseIds(many), ["1", "2", "3", "4", "5", "6", "7", "8"]);
  assert.deepEqual(liveStatsVerseIds([{ verseId: "0" }, { verseId: "x" }, { verseId: 9 }]), ["9"]);
});

test("3: a covered Verse's posts fall back to 60 s; uncovered (no stream, refused, past 8) stay 30 s", async () => {
  const { countReadDue, COUNTS_POLL_MS, LIVE_COUNTS_FALLBACK_MS } = await import("../feed/postCounts.js");
  assert.equal(COUNTS_POLL_MS, 30_000);
  assert.equal(LIVE_COUNTS_FALLBACK_MS, 60_000);
  const reads = (covered) => {
    let last = null, n = 0;
    for (let t = 30_000; t <= 600_000; t += 30_000) {
      const jitter = (t / 30_000) % 2 ? 40 : -40; // timers drift a little either way
      if (countReadDue({ covered, lastReadAt: last, now: t + jitter })) { last = t + jitter; n += 1; }
    }
    return n;
  };
  assert.equal(reads(false), 20, "30 s");
  assert.equal(reads(true), 10, "60 s");
});

test("3: the reader reads only what is due on a timed tick, and everything shown for any other reason", async () => {
  const { createVisibleCountsReader } = await import("../feed/postCounts.js");
  const asked = [];
  const reader = createVisibleCountsReader({
    get: async (url, { params }) => { asked.push(params.postIds); return { data: { items: [] } }; },
    visibleIds: () => ["12", "13", "14"], current: () => true, capture: () => null, apply: () => {},
    due: (ids, reason) => (reason === "interval" ? ids.filter((id) => id !== "12") : ids),
  });
  await reader.read("interval");
  await reader.read("resync");
  await reader.read();
  assert.deepEqual(asked, ["13,14", "12,13,14", "13,14"]);
});

test("3: one shared subscription per Verse: a second consumer hears the confirm; a refusal or no stream is not live", async () => {
  const { createVerseStatsHub } = await import("../../verses/verseLiveStats.js");
  const subs = [];
  let open = true;
  const hub = createVerseStatsHub({
    subscribe: (id, handlers) => { const sub = { id, handlers, closed: false, unsubscribe() { this.closed = true; } }; subs.push(sub); return sub; },
    apply: () => {}, read: async () => null, connected: () => open,
  });
  const feed = hub.attach("5", {});
  const openPost = hub.attach("5", {});
  assert.equal(subs.length, 1, "one subscription for both");
  assert.equal(hub.covering("5"), false, "not before the confirm");
  subs[0].handlers.onResync({});
  assert.equal(hub.covering("5"), true, "both consumers read the same confirm");
  open = false;
  assert.equal(hub.covering("5"), false, "no stream: 30 s");
  open = true;
  const other = hub.attach("6", {});
  subs[1].handlers.onStatus("CHANNEL_ERROR");
  assert.equal(hub.covering("6"), false, "a refused topic: 30 s for that Verse");
  assert.equal(hub.covering("5"), true);
  feed(); assert.equal(subs[0].closed, false, "the open post still holds it");
  openPost(); assert.equal(subs[0].closed, true, "the last to leave closes it");
  other();
});

test("3: the feed marks each card's Verse and the counts hook subscribes the ones on screen through the hub", () => {
  const feed = read("../sections/FeedSection.jsx");
  assert.match(feed, /data-count-post-id=\{packetCountPostId\(packet\) \|\| undefined\}\n\s*data-count-verse-id=\{packetStatsVerseId\(packet\) \|\| undefined\}/); // 2.2.19y: statsVerseId first
  const hook = read("../feed/useVisiblePostCounts.js");
  assert.match(hook, /import \{ verseStatsHub \} from '\.\.\/\.\.\/verses\/useVerseLiveStats\.js';/);
  assert.match(hook, /const wanted = liveStatsVerseIds\(visibleCountPosts\(rootRef\.current\)\);/);
  assert.match(hook, /for \(const \[id, detach\] of attached\) if \(!wanted\.includes\(id\)\) \{ detach\(\); attached\.delete\(id\); \}/);
  assert.match(hook, /attached\.set\(id, verseStatsHub\.attach\(id, \{ refreshShown \}\)\)/);
  assert.match(hook, /covered: Boolean\(liveStats && verse && verseStatsHub\.covering\(verse\)\)/);
  assert.match(hook, /useBackgroundRefresh\(event => reader\.current\?\.read\(event\?\.reason \|\| 'interval'\), enabled && Boolean\(accountId\), COUNTS_POLL_MS\);/);
  // Events reach the cards in place: the hub publishes to postStatsLink, which the feed already applies.
  assert.match(feed, /useEffect\(\(\) => subscribePostStats\(event => \{\n\s*if \(event\.source === "feed"/);
  assert.match(read("../../verses/useVerseLiveStats.js"), /publishPostStats\(String\(account\), postId, patch, \{ source: 'live' \}\);/);
});

// ─── Item 4: Android keeps a conversation's video on the device ──────────────────────────────────────────────────

const videoElement = ({ duration = 16.07, buffered = [[0, 0.5]], readyState = 4, ended = false } = {}) => ({
  duration, readyState, ended,
  buffered: { length: buffered.length, start: (i) => buffered[i][0], end: (i) => buffered[i][1] },
});

test("4: Android keeps a shown video with its metadata; iOS still waits for a full load", async () => {
  const { keepVideoNow } = await import("../../platform/nativeMedia.js");
  // What the A16 holds for a shown, unplayed DM video with preload="metadata": 0.2-1 s of 5-16 s.
  const shown = videoElement();
  assert.equal(keepVideoNow(shown, { android: false, onScreen: true }), false, "iOS: unchanged rule");
  assert.equal(keepVideoNow(shown, { android: true, onScreen: true }), true, "Android: kept once shown");
  assert.equal(keepVideoNow(shown, { android: true, onScreen: false }), false, "not while off screen");
  assert.equal(keepVideoNow(videoElement({ readyState: 0, duration: NaN, buffered: [] }), { android: true, onScreen: true }), false, "no metadata yet");
  const full = videoElement({ buffered: [[0, 16.07]] });
  assert.equal(keepVideoNow(full, { android: false }), true, "a full load keeps it everywhere");
  assert.equal(keepVideoNow(videoElement({ ended: true }), { android: false }), true);
});

test("4: shown videos are fetched one at a time, each kept once, under the same 20 MB and immutable rules", async () => {
  const { keepShownVideo, STORED_VIDEO_MAX_BYTES } = await import("../../platform/nativeMedia.js");
  assert.equal(STORED_VIDEO_MAX_BYTES, 20 * 1024 * 1024);
  const kept = new Map();
  const store = { get: async (url) => kept.get(url) || null, put: async (url, blob) => { kept.set(url, { blob }); return true; } };
  let open = 0, most = 0;
  const fetchImpl = async (url) => {
    open += 1; most = Math.max(most, open);
    await new Promise((r) => setTimeout(r, 5));
    open -= 1;
    const big = url.includes("big");
    return {
      ok: true, status: 200, body: { cancel: async () => {} },
      headers: { get: (name) => ({ "cache-control": "private, max-age=86400, immutable", "content-type": "video/quicktime", "content-length": big ? String(STORED_VIDEO_MAX_BYTES + 1) : "674398" })[name] },
      blob: async () => ({ size: 674398, type: "video/quicktime" }),
    };
  };
  const results = await Promise.all(["https://api.test/media/v1/o/a.t.mov", "https://api.test/media/v1/o/b.t.mov", "https://api.test/media/v1/o/big.t.mov"]
    .map((url) => keepShownVideo(url, { store, fetchImpl, connection: { type: "wifi", saveData: false } })));
  assert.deepEqual(results, [true, true, false], "over 20 MB keeps streaming");
  assert.equal(most, 1, "one at a time");
  assert.equal(kept.size, 2);
});

test("4: the store Android uses is the iOS one, and sign-out and account removal clear it", async () => {
  const { createMemoryMediaBackend, createPersistentMediaCache } = await import("../../platform/persistentMediaCache.js");
  const { createSessionBoundary } = await import("../../platform/sessionBoundary.js");
  const backend = createMemoryMediaBackend();
  const boundary = createSessionBoundary();
  boundary.reset(28, { reason: "session_start" });
  const cache = createPersistentMediaCache({ backend, boundary, persistDelayMs: 0 });
  const video = { size: 674398, type: "video/quicktime" };
  const cc = { cacheControl: "private, max-age=86400, immutable", type: "video/quicktime" };
  assert.equal(await cache.put("https://api.test/media/v1/o/a.t.mov", video, cc), true);
  boundary.reset(30, { reason: "account_change" });
  assert.equal(cache.usage("28").entries, 1, "a switch keeps each account's own");
  boundary.reset(28, { reason: "account_change" });
  boundary.reset(null, { reason: "logout" });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(cache.usage("28").entries, 0, "sign-out clears it");
  boundary.reset(30, { reason: "session_start" });
  assert.equal(await cache.put("https://api.test/media/v1/o/b.t.mov", video, cc), true);
  boundary.reset(null, { reason: "account_missing" });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(cache.usage("30").entries, 0, "account removal clears it");
  // One store for every native platform (no iOS-only gate), so the A16 has it too.
  const source = read("../../platform/persistentMediaCache.js");
  assert.match(source, /if \(isNativeTrial\(\) && typeof globalThis\.caches\?\.open === 'function'\) \{/);
  assert.doesNotMatch(source, /isNativeIOS|getPlatform/);
});

test("4: conversation videos opt in; iOS keeps its events and its full-load rule", () => {
  const video = read("../../components/media/ProtectedVideo.jsx");
  assert.match(video, /const keepShown = keepWhenShown && isNativeAndroidMedia\(\);/);
  assert.match(video, /const events = keepShown \? \["progress", "canplaythrough", "ended", "loadedmetadata"\] : \["progress", "canplaythrough", "ended"\];/);
  // Follow-up 3: which keep applies is videoKeepNow's (refineList04AndroidFollowups.test.mjs).
  assert.match(video, /const keep = videoKeepNow\(node, \{ android: keepShown, onScreen \}\);/);
  assert.match(video, /if \(keep === "full"\) \{ void storeVideoAfterFullLoad\(streamingSource\); return; \}/);
  assert.match(video, /void keepShownVideo\(streamingSource\)\.then\(\(kept\) => \{ if \(!kept && !keepsShownVideos\(\)\) asked = false; \}\);/);
  assert.match(video, /const seen = keepShown && typeof IntersectionObserver === "function"/);
  assert.match(read("../../platform/nativeMedia.js"), /export const isNativeAndroidMedia = \(\) => isNativeTrial\(\) && !isNativeIOS\(\);/);
  const swap = read("../messages/components/MessageMediaSwap.jsx");
  assert.equal((swap.match(/<ProtectedVideo [^>]*keepWhenShown/g) || []).length, 2, "the DM's received and sent videos");
  assert.match(read("../messages/MessagesSection.jsx"), /preload="metadata" aria-label=\{item\?\.name \|\| "video"\} keepWhenShown \/>/, "Look Into's");
});

// ─── Item 5: two press bugs (owner items 10 and 11) ──────────────────────────────────────────────────────────────

async function doubleTapHook(options) {
  const { sourceFunction } = await import("../../../tests/contracts/cpSourceHarness.mjs");
  const timers = [];
  const window = { setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout: (id) => { timers[id - 1] = null; } };
  const useDoubleTapAction = sourceFunction("utils/useDoubleTapAction.js", "useDoubleTapAction", {
    useCallback: (fn) => fn, useRef: (value) => ({ current: value }), useEffect: () => {},
    EMPTY_TAP: { time: 0, x: 0, y: 0 }, window,
  });
  return { tap: useDoubleTapAction(options), flush: () => { for (const fn of timers.splice(0)) fn?.(); } };
}
const at = (x, y) => ({ clientX: x, clientY: y });
const press = (tap, advance, ms, { x = 100, y = 100, toX = x, toY = y } = {}) => {
  tap.onTouchStart({ touches: [at(x, y)] });
  advance(ms);
  tap.onTouchEnd({ changedTouches: [at(toX, toY)], preventDefault() {} });
};
function clockFor(t) {
  let now = 2_000_000;
  t.mock.method(Date, "now", () => now);
  return (ms) => { now += ms; };
}

test("5a: a press held over 500 ms is not a tap, nor the click after it; a quicker press still is", async (t) => {
  const advance = clockFor(t);
  const { LONG_PRESS_MS } = await import("../../utils/useDoubleTapAction.js");
  assert.equal(LONG_PRESS_MS, 500);
  let singles = 0, doubles = 0;
  const { tap, flush } = await doubleTapHook({ onSingleTap: () => { singles += 1; }, onDoubleTap: () => { doubles += 1; } });
  press(tap, advance, 650); // the owner's long hold
  tap.onClick({ preventDefault() {} });
  flush();
  assert.equal(singles, 0, "a hold opens nothing");
  advance(1000);
  press(tap, advance, 450);
  flush();
  assert.equal(singles, 1, "a 450 ms press is still a tap");
  advance(1000);
  press(tap, advance, 80, { toX: 140 });
  flush();
  assert.equal(singles, 1, "a press that moves is not a tap");
  assert.equal(doubles, 0);
});

test("5a: a hold never makes half of a double tap", async (t) => {
  const advance = clockFor(t);
  let doubles = 0;
  const { tap } = await doubleTapHook({ maxDelay: 280, onDoubleTap: () => { doubles += 1; } });
  press(tap, advance, 60); advance(100); press(tap, advance, 700);
  assert.equal(doubles, 0, "tap then hold");
  advance(2000);
  press(tap, advance, 700); advance(100); press(tap, advance, 60);
  assert.equal(doubles, 0, "hold then tap");
  advance(2000);
  press(tap, advance, 60); advance(100); press(tap, advance, 60);
  assert.equal(doubles, 1, "a real double tap still works");
});

test("5a (2.2.19x smoke): after a hold, the tap's dblclick from the WebView is not a double tap; a mouse's still is", async (t) => {
  // A16, Showcase work picture, real input (adb motionevent): DOWN, pointercancel + contextmenu at 660 ms, UP at 863 ms;
  // the tap 46 ms later got click and dblclick, and that dblclick starred.
  const advance = clockFor(t);
  let doubles = 0;
  const { tap } = await doubleTapHook({ maxDelay: 250, onDoubleTap: () => { doubles += 1; } });
  press(tap, advance, 860); advance(46); press(tap, advance, 41);
  advance(6); tap.onDoubleClick({ preventDefault() {} });
  assert.equal(doubles, 0, "hold, tap, the WebView's dblclick: no star");
  advance(2000);
  press(tap, advance, 42); advance(50); press(tap, advance, 61);
  advance(5); tap.onDoubleClick({ preventDefault() {} });
  assert.equal(doubles, 1, "a real double tap: once (its dblclick is the same gesture)");
  advance(2000);
  tap.onDoubleClick({ preventDefault() {} });
  assert.equal(doubles, 2, "a dblclick with no touch before it (a mouse) still runs");
});

test("5b: on iOS the feed's pictures do not lift for drag and drop and have no callout, as Profile's", () => {
  const css = read("../main.css");
  assert.match(css, /@supports \(-webkit-touch-callout: none\) \{\n\s*\.main-packet-list img \{\n\s*-webkit-user-drag: none;\n\s*-webkit-touch-callout: none;\n\s*\}\n\}/);
  assert.match(css, /\.main-profile-content-panel img \{\n\s*-webkit-user-drag: none;/, "Profile already does this");
  assert.match(read("../sections/FeedSection.jsx"), /<div ref=\{packetListRef\} className="main-packet-list">/);
  // Rora's own long-press menus run in JavaScript: the hook adds no contextmenu handling and blocks no default.
  assert.doesNotMatch(read("../../utils/useDoubleTapAction.js"), /contextmenu|onContextMenu/);
});
