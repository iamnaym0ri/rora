// 2.2.19u follow-up, android (#2589): `calls/active` and `shared-post` reads
// while a conversation is open, counted over 10 idle minutes.
// - calls/active: the call controller and the incoming-call island now share
//   one calls.incoming doorbell (callsDoorbell.js). On its own subscription the
//   controller never heard the topic confirmed (the realtime client confirms a
//   topic to the handler that added it), so it polled every 30 s.
// - shared-post: the floor poll's gap read (every 60 s while realtime is live)
//   rereads a shared post only when it is due (5 min), not on every tick.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createDoorbellPoll, createSharedDoorbell } from "../lib/doorbellPoll.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const MIN = 60_000;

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
        await settle();
      }
      t = end;
    },
  };
}
const settle = async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); };

// The realtime client's shape (roraRealtimeClient.subscribeRealtime + the
// adapter's bridge): a topic's confirmation (the subscribe answer's resync) goes
// to the handlers on it when it is added; a handler added to a topic already
// confirmed hears nothing until an event or a reconnect.
function realtimeClient() {
  const topics = new Map();
  let open = true;
  return {
    connected: () => open,
    setOpen(value) { open = value; },
    subscribe(topic, handlers) {
      let set = topics.get(topic);
      const added = !set;
      if (!set) { set = new Set(); topics.set(topic, set); }
      set.add(handlers);
      if (added) queueMicrotask(() => { for (const h of set) { h.onStatus?.("SUBSCRIBED"); h.onResync?.({ reason: "subscribed" }); } });
      return { unsubscribe() { set.delete(handlers); if (set.size === 0) topics.delete(topic); } };
    },
    event(topic, data) { for (const h of topics.get(topic) || []) { h.onStatus?.("SUBSCRIBED"); h.onChanged?.(data); } },
    resync() { for (const set of topics.values()) for (const h of set) { h.onStatus?.("SUBSCRIBED"); h.onResync?.({ reason: "connected" }); } },
    handlers: (topic) => topics.get(topic)?.size || 0,
  };
}

function readers({ shared, client, c }) {
  const counts = { incoming: 0, active: 0 };
  const visible = () => true;
  const target = new EventTarget();
  const subscribe = (handlers) => client.subscribe("calls.incoming", handlers);
  const bell = shared ? createSharedDoorbell({ subscribe, connected: client.connected }) : null;
  const via = shared ? { doorbell: bell } : { subscribe, connected: client.connected };
  // IncomingCallIsland: GET /calls/incoming, 5 s without a doorbell.
  const island = createDoorbellPoll({ read: async () => { counts.incoming += 1; }, fastMs: 5000, ...via,
    now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, visible, target });
  // useCallController with conversation 7 open: GET /calls/active, 30 s without a doorbell.
  const controller = createDoorbellPoll({ read: async () => { counts.active += 1; }, fastMs: 30000, ...via,
    concerns: (data) => data?.threadId == null || String(data.threadId) === "7",
    now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, visible, target });
  return { counts, island, controller, target, bell };
}

test("calls/active: the bug as shipped in 2.2.19u: its own subscription is never confirmed, so it reads every 30 s", async () => {
  const c = clock();
  const client = realtimeClient();
  const { counts, island, controller } = readers({ shared: false, client, c });
  island.start();
  await settle();
  controller.start();
  await settle();
  const before = { ...counts };
  await c.advance(10 * MIN);
  assert.equal(counts.incoming - before.incoming, 10, "the island (first on the topic): 1/min");
  assert.equal(counts.active - before.active, 20, "the controller (second): every 30 s, as the iPhone measured (19 in 10 min)");
  assert.equal(controller.live(), false);
  island.stop(); controller.stop();
});

test("calls/active: on the shared calls doorbell it reads at most 1/min while live; the old 30 s without a stream", async () => {
  const c = clock();
  const client = realtimeClient();
  const { counts, island, controller } = readers({ shared: true, client, c });
  island.start();
  await settle();
  // The conversation opens later, on a topic already confirmed.
  await c.advance(2 * MIN);
  controller.start();
  await settle();
  assert.equal(client.handlers("calls.incoming"), 1, "one subscription for both readers");
  assert.equal(controller.live(), true, "live at once: the topic is confirmed and the stream open");
  assert.equal(counts.active, 1, "one read when the conversation opens");

  // 10 idle minutes: the 60 s fallback only.
  let before = { ...counts };
  await c.advance(10 * MIN);
  assert.equal(counts.active - before.active, 10, "calls/active: 10 in 10 min (was 20)");
  assert.equal(counts.incoming - before.incoming, 10, "calls/incoming: 10 in 10 min");

  // A ring for this conversation reads both at once; one for another conversation only the island.
  before = { ...counts };
  client.event("calls.incoming", { callId: "c1", threadId: "7", state: "ringing" });
  await settle();
  assert.deepEqual([counts.incoming - before.incoming, counts.active - before.active], [1, 1]);
  client.event("calls.incoming", { callId: "c2", threadId: "9", state: "ringing" });
  await settle();
  assert.deepEqual([counts.incoming - before.incoming, counts.active - before.active], [2, 1]);

  // A resync (reconnect) and the foreground read both.
  before = { ...counts };
  client.resync();
  await settle();
  assert.deepEqual([counts.incoming - before.incoming, counts.active - before.active], [1, 1]);

  // No stream: the old rates (island 5 s, controller 30 s), so nothing is missed.
  client.setOpen(false);
  before = { ...counts };
  await c.advance(10 * MIN);
  assert.equal(controller.live(), false);
  assert.equal(counts.active - before.active, 20, "calls/active: every 30 s without a stream");
  assert.equal(counts.incoming - before.incoming, 120, "calls/incoming: every 5 s without a stream");

  // Back: the reconnect's resync makes it live again.
  client.setOpen(true);
  client.resync();
  await settle();
  before = { ...counts };
  await c.advance(10 * MIN);
  assert.equal(counts.active - before.active, 10);

  // The conversation closes: the island keeps the one subscription; the last reader ends it.
  controller.stop();
  assert.equal(client.handlers("calls.incoming"), 1);
  island.stop();
  assert.equal(client.handlers("calls.incoming"), 0);
});

test("calls/active: back in the foreground reads once", async () => {
  const c = clock();
  const client = realtimeClient();
  const { counts, island, controller, target } = readers({ shared: true, client, c });
  island.start();
  controller.start();
  await settle();
  await c.advance(30_000);
  const before = { ...counts };
  target.dispatchEvent(new Event("visibilitychange"));
  await settle();
  assert.deepEqual([counts.incoming - before.incoming, counts.active - before.active], [1, 1]);
  island.stop(); controller.stop();
});

// sharedPostCache imports the app's axios (.jsx): a stand-in answers here,
// the way the API does (200 with an ETag, then 304 while unchanged).
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("/axios.jsx")) return { url: "rora-test:axios", shortCircuit: true };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url === "rora-test:axios") return { format: "module", source: "export default globalThis.__sharedPostAxios;", shortCircuit: true };
    return next(url, context);
  },
});

test("shared-post: the floor poll's gap reads reread a post once it is due (≥ 5 min), not every 60 s; a real gap still rereads", async () => {
  const reads = [];
  globalThis.__sharedPostAxios = {
    get: async (url, config) => {
      // List 04 follow-up 1: no script validator; the WebView cache revalidates and hands back its kept body (same tag).
      reads.push({ url, etag: config?.headers?.["If-None-Match"] || null });
      return { status: 200, data: { access: "member", packet: { content: { contentId: "501" } } }, headers: { etag: 'W/"p1"' } };
    },
  };
  const realNow = Date.now;
  let t = 1_700_000_000_000;
  Date.now = () => t;
  try {
    const { watchSharedPost, checkSharedPostsDue, markSharedPostsGap, sharedPostEntry, SHARED_POST_FRESH_MS } = await import("../messages/lib/sharedPostCache.js");
    assert.equal(SHARED_POST_FRESH_MS, 5 * MIN);
    const stop = watchSharedPost({ contentId: "501", threadId: "2", messageId: "900" });
    await settle();
    assert.equal(reads.length, 1, "read when shown");
    assert.equal(reads[0].url, "/rora/main/messages/threads/2/messages/900/shared-post");
    // 10 idle minutes with the conversation open: a floor gap read every ~63 s.
    for (let tick = 1; tick <= 10; tick += 1) {
      t += 63_000;
      checkSharedPostsDue();
      await settle();
    }
    assert.equal(reads.length, 3, "1 + 2 in 10 min (was 1 + 10): once every 5 min");
    assert.deepEqual(reads.map((r) => r.etag), [null, null, null], "no script validator: the WebView cache sends the tag");
    assert.equal(sharedPostEntry("501").status, "available");
    // A real gap (a resync, a resume, a doorbell while off screen): read at once.
    markSharedPostsGap();
    await settle();
    assert.equal(reads.length, 4);
    stop();
    t += 10 * MIN;
    checkSharedPostsDue();
    await settle();
    assert.equal(reads.length, 4, "off screen: never read");
  } finally {
    Date.now = realNow;
  }
});

test("wiring: both call readers on callsDoorbell; the floor poll's gap read checks only what is due", () => {
  const bell = read("../lib/callsDoorbell.js");
  assert.match(bell, /export const callsDoorbell = createSharedDoorbell\(\{ subscribe: \(handlers\) => subscribeToIncomingCalls\(handlers\), connected: realtimeOpen \}\);/);
  const island = read("../messages/notifications/IncomingCallIsland.jsx");
  const controller = read("../messages/vc/hooks/useCallController.js");
  for (const source of [island, controller]) {
    assert.match(source, /import \{ callsDoorbell \} from ['"]\.\.\/(\.\.\/)*lib\/callsDoorbell\.js['"];/);
    assert.match(source, /doorbell: callsDoorbell/);
    assert.doesNotMatch(source, /subscribeToIncomingCalls/, "no subscription of its own");
  }
  const section = read("../messages/MessagesSection.jsx");
  assert.match(section, /void gapReadOpenConversationRef\.current\?\.\(selectedThreadId, \{ floor: true \}\);/);
  assert.match(section, /if \(!floor\) gapPostsRef\.current = true;/);
  assert.match(section, /await loadThread\(threadId, \{ silent: true, gap: true, floorGap: !posts \}\);/);
  assert.match(section, /if \(gap\) \{ if \(floorGap\) checkSharedPostsDue\(\); else markSharedPostsGap\(\); \}/);
});
