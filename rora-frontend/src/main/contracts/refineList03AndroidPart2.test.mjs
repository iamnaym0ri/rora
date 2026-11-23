// Refinement list 03 part 2, android: polls become doorbells (calls, held
// text), unread polls fall back to 60 s, and reads carry their ETags.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDoorbellPoll, createSharedDoorbell, DOORBELL_FALLBACK_MS } from "../lib/doorbellPoll.js";
import { createResourceCache, readThrough } from "../../platform/resourceCache.js";
import { createSessionBoundary } from "../../platform/sessionBoundary.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

function clock() {
  let t = 0;
  const timers = [];
  return {
    now: () => t,
    setTimer: (fn, ms) => { const id = { fn, at: t + ms }; timers.push(id); return id; },
    clearTimer: (id) => { const i = timers.indexOf(id); if (i >= 0) timers.splice(i, 1); },
    async advance(ms) {
      const end = t + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const next = timers[0];
        if (!next || next.at > end) break;
        timers.shift();
        t = next.at;
        next.fn();
        await Promise.resolve(); await Promise.resolve();
      }
      t = end;
    },
  };
}

test("calls: a ring never waits for the poll; the poll is the fallback (60 s while the doorbell can ring, the old rate while not)", async () => {
  const c = clock();
  let reads = 0;
  let handlers = null;
  let open = true;
  const poll = createDoorbellPoll({ read: async () => { reads += 1; }, fastMs: 5000, now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer,
    connected: () => open, visible: () => true, target: null, subscribe: (h) => { handlers = h; return { unsubscribe() { handlers = null; } }; } });
  poll.start();
  await Promise.resolve();
  assert.equal(reads, 1, "one read on start");
  // Not confirmed yet (a server without the topic, or before its answer): the old 5 s rate.
  await c.advance(15000);
  assert.equal(reads, 4);
  // The topic confirmed (the subscription's resync): one read, then at most every 60 s.
  handlers.onResync({ reason: "subscribed" });
  await Promise.resolve();
  assert.equal(reads, 5);
  await c.advance(59000);
  assert.equal(reads, 5, "nothing while the doorbell can ring");
  await c.advance(6000);
  assert.equal(reads, 6, "the 60 s fallback");
  // A ring reads at once.
  handlers.onChanged({ callId: "1", threadId: "2", state: "ringing" });
  await Promise.resolve();
  assert.equal(reads, 7);
  // The stream down: the old rate again until the reconnect's resync.
  open = false;
  await c.advance(10000);
  assert.equal(reads, 9);
  open = true;
  handlers.onResync({ reason: "connected" });
  await Promise.resolve();
  assert.equal(reads, 10);
  // A server that refuses the topic: the old rate.
  handlers.onStatus("CHANNEL_ERROR");
  await c.advance(10000);
  assert.equal(reads, 12);
  // The API deployed with the topic: the reconnect's resync accepts it again.
  handlers.onResync({ reason: "connected" });
  await Promise.resolve();
  assert.equal(reads, 13);
  await c.advance(30000);
  assert.equal(reads, 13, "live again after the reconnect");
  handlers.onStatus("CHANNEL_ERROR");
  await c.advance(10000);
  assert.equal(reads, 15);
  poll.stop();
  assert.equal(handlers, null, "stop unsubscribes");
  await c.advance(60000);
  assert.equal(reads, 15, "stopped: no more reads");
  assert.equal(DOORBELL_FALLBACK_MS, 60000);
});

test("calls/active: only a ring for this conversation rereads it; reads never overlap", async () => {
  const c = clock();
  let reads = 0;
  let release = null;
  let handlers = null;
  const poll = createDoorbellPoll({ read: () => { reads += 1; return new Promise((r) => { release = r; }); }, fastMs: 30000,
    concerns: (data) => data?.threadId == null || data.threadId === "7", now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer,
    connected: () => true, visible: () => true, target: null, subscribe: (h) => { handlers = h; return { unsubscribe() {} }; } });
  poll.start();
  assert.equal(reads, 1);
  handlers.onChanged({ threadId: "9", state: "ringing" });
  handlers.onChanged({ threadId: "7", state: "ended" });
  handlers.onChanged({ threadId: "7", state: "ended" });
  assert.equal(reads, 1, "a read in flight: the rings wait for it");
  release(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  assert.equal(reads, 2, "one more read after it, not one per ring");
  poll.stop();
});

test("held text: one shared doorbell; live only while the server accepted the topic and the stream is open", () => {
  let subscribed = 0, unsubscribed = 0, handlers = null;
  let open = true;
  const bell = createSharedDoorbell({ connected: () => open, subscribe: (h) => { subscribed += 1; handlers = h; return { unsubscribe() { unsubscribed += 1; } }; } });
  const rings = [];
  const a = bell.listen((d) => rings.push(["a", d]));
  const b = bell.listen((d) => rings.push(["b", d]));
  assert.equal(subscribed, 1);
  assert.equal(bell.live(), false);
  let changes = 0;
  bell.subscribeLive(() => { changes += 1; });
  handlers.onStatus("SUBSCRIBED");
  assert.equal(bell.live(), true);
  assert.equal(changes, 1);
  open = false;
  assert.equal(bell.live(), false, "the stream down");
  open = true;
  handlers.onChanged({ heldId: "h1", state: "released" });
  assert.deepEqual(rings, [["a", { heldId: "h1", state: "released" }], ["b", { heldId: "h1", state: "released" }]]);
  handlers.onStatus("CHANNEL_ERROR");
  assert.equal(bell.live(), false, "refused: the 30 s poll stays");
  a(); b();
  assert.equal(unsubscribed, 1);
});

function memoryStorage() {
  const map = new Map();
  return { get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } };
}

test("threads, settings, Look Into: read with their ETag; a 304 answers from the kept copy", async () => {
  const cache = createResourceCache({ storage: memoryStorage(), boundary: createSessionBoundary() });
  const calls = [];
  let reply = { status: 200, data: { threads: [{ id: 2 }] }, headers: { etag: 'W/"t1"' } };
  const request = { get: async (url, config) => { calls.push(config); return reply; } };
  assert.deepEqual(await readThrough(request, "28", "messages.threads", "/rora/main/messages/threads", { cache }), { threads: [{ id: 2 }] });
  assert.equal(calls[0].headers, undefined, "nothing kept: no If-None-Match");
  // List 04 follow-up 1: the WebView cache revalidates (wire 304) and hands back its kept body with the same tag.
  reply = { status: 200, data: { threads: [{ id: 2 }] }, headers: { etag: 'W/"t1"' } };
  const again = await readThrough(request, "28", "messages.threads", "/rora/main/messages/threads", { cache });
  assert.equal(calls[1].headers, undefined, "no script validator (it would skip the preflight cache)");
  assert.deepEqual(again, { threads: [{ id: 2 }] });
  assert.equal(again, cache.data("28", "messages.threads"), "the kept object itself (no re-render)");
  // A server from before (no ETag): kept without one, the next read sends none.
  reply = { status: 200, data: { settings: { a: 1 } }, headers: {} };
  await readThrough(request, "28", "main.settings", "/rora/main/settings", { cache });
  await readThrough(request, "28", "main.settings", "/rora/main/settings", { cache });
  assert.equal(calls[3].headers, undefined);
  // A timed poll another reader just covered: no request.
  let t = 1000;
  const before = calls.length;
  cache.put("28", "messages.threads", { threads: [] }, { etag: 'W/"t2"' });
  await readThrough(request, "28", "messages.threads", "/rora/main/messages/threads", { cache, freshMs: 60000, now: () => Date.now() + 1 });
  assert.equal(calls.length, before, "checked under a minute ago");
  assert.ok(t);
});

test("wiring: the polls ask their doorbell; shared posts send their ETag; the open inbox falls back to 60 s", () => {
  const adapter = read("../lib/roraRealtimeAdapter.js");
  assert.match(adapter, /callsIncoming: \(\) => "calls\.incoming",/);
  assert.match(adapter, /heldText: \(\) => "held\.text",/);
  assert.match(adapter, /if \(payload\?\.event && payload\.event !== "calls\.incoming\.changed"\) return;/);
  assert.match(adapter, /export const realtimeOpen = \(\) => realtimeStatus\(\)\.status === "open";/);
  const island = read("../messages/notifications/IncomingCallIsland.jsx");
  // 2.2.19u follow-up: one shared calls.incoming doorbell (callsDoorbell.js) for the island and the controller.
  assert.match(island, /const poll = createDoorbellPoll\(\{ read, fastMs: POLL_MS, doorbell: callsDoorbell \}\);/);
  assert.doesNotMatch(island, /setTimeout\(read, POLL_MS\)/);
  assert.match(island, /readThrough\(axios, account, 'messages\.threads', '\/rora\/main\/messages\/threads'/);
  // The caller comes from the list already held first (a list read cost ~1.3 s on the A16).
  assert.match(island, /const kept = resourceCache\.data\(account, 'messages\.threads'\)\?\.threads \|\| conversationMemory\.threads\(account\) \|\| \[\];/);
  const controller = read("../messages/vc/hooks/useCallController.js");
  assert.match(controller, /concerns: \(data\) => data\?\.threadId == null \|\| String\(data\.threadId\) === String\(activeCallThreadId\),/);
  assert.match(controller, /createDoorbellPoll\(\{ read, fastMs: 30000, doorbell: callsDoorbell,/);
  const section = read("../messages/MessagesSection.jsx");
  assert.match(section, /const heldRead = \{ interval: heldTextDoorbell\.live\(\) \? HELD_TEXT_FALLBACK_MS : HELD_TEXT_POLL_MS \};/);
  assert.match(section, /useEffect\(\(\) => heldTextDoorbell\.listen\(\(\) => \{/);
  assert.match(section, /readThrough\(axios, viewerIdRef\.current, "messages\.threads", "\/rora\/main\/messages\/threads"\)/);
  assert.match(section, /readThrough\(axios, viewerIdRef\.current, "messages\.lookInto", "\/rora\/main\/messages\/look-into"\)/);
  assert.match(read("../../platform/useHeldText.js"), /useBackgroundRefresh\(refresh, enabled && Boolean\(scope\), interval\);/);
  const dmIsland = read("../messages/notifications/MainDmIsland.jsx");
  // List 04 item 2: 75 s (idleReaders.ISLAND_THREADS_FRESH_MS), so it no longer races the Messages screen's 60 s floor.
  assert.match(dmIsland, /const freshMs = timedPoll \? ISLAND_THREADS_FRESH_MS : 0;/);
  assert.match(dmIsland, /readThrough\(axios, String\(user\.id\), 'main\.settings', '\/rora\/main\/settings'/);
  assert.match(read("../messages/lib/sharedPostCache.js"), /cachedGet\(axios, sharedPostReadPath\(target\), \{ etag: shown\?\.etag \|\| null \}\)/);
  assert.match(read("../inbox/useMainInbox.js"), /if \(realtimeOpen\(\) && Date\.now\(\) - last < 60000\) return;/);
});
