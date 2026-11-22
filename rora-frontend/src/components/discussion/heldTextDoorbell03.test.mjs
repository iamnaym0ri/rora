import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSharedDoorbell } from "../../main/lib/doorbellPoll.js";
import { heldTextReadOptions, listenHeldText } from "./heldTextReadOptions.js";

// Refinement list 03 part 3 (owner): Verse held-text lists read on start, on a ring, on resync and on foreground; their
// reread is a 60 s fallback while the held.text doorbell is live and stays at the old 30 s while it is not.

const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const doorbellSource = source("../../main/lib/heldTextDoorbell.js");
const LIVE_MS = Number(/HELD_TEXT_FALLBACK_MS = (\d[\d_]*)/.exec(doorbellSource)[1].replace(/_/g, ""));
const OLD_MS = Number(/HELD_TEXT_POLL_MS = (\d[\d_]*)/.exec(doorbellSource)[1].replace(/_/g, ""));

const SURFACES = [
  { name: "chatBlock (Verse rooms and DMs)", path: "../../blocks/features/chatBlock.jsx", list: "heldMessages" },
  { name: "comment controller (discussions)", path: "./useCommentController.js", list: "heldText" },
  { name: "Aesthetic messages", path: "../../verses/aestheticPhone/AestheticPhoneMessages.jsx", list: "heldMessages" },
  { name: "Reader profile", path: "../../blocks/features/reader/useReaderProfileReview.js", list: "review" },
  { name: "Verse settings review", path: "../../verses/useVerseSettingsReview.js", list: "review" },
];

// A Verse held list for ten minutes, second by second: useHeldText's first read, the doorbell's rings and resyncs
// (listenHeldText), and useBackgroundRefresh's timer, restarted whenever the interval option changes (its effect deps).
function run({ live, refuseAt = null, ringAt = null, minutes = 10 }) {
  let handlers = null;
  let open = true;
  const bell = createSharedDoorbell({ connected: () => open, subscribe: (h) => { handlers = h; return { unsubscribe() {} }; } });
  const reads = [];
  let t = 0;
  const list = { refresh: () => { reads.push({ t, why: "ring" }); } };
  const ref = { current: list };
  const unlisten = listenHeldText(bell, ref);
  reads.push({ t: 0, why: "start" });
  let interval = heldTextReadOptions(bell, { liveMs: LIVE_MS, pollMs: OLD_MS }).interval;
  let next = interval;
  const intervals = [];
  for (t = 1; t <= minutes * 60; t += 1) {
    if (live && t === 1) handlers.onResync({});
    if (ringAt === t) handlers.onChanged({ heldId: "h1", state: "released" });
    if (refuseAt === t) handlers.onStatus("CHANNEL_ERROR");
    const now = heldTextReadOptions(bell, { liveMs: LIVE_MS, pollMs: OLD_MS }).interval;
    if (now !== interval) { interval = now; next = t * 1000 + interval; }
    intervals.push(interval);
    if (t * 1000 >= next) { reads.push({ t, why: "fallback" }); next += interval; }
  }
  unlisten();
  const fallbackGaps = reads.filter((r) => r.why === "fallback").map((r, i, all) => (i ? r.t - all[i - 1].t : null)).filter((gap) => gap != null);
  return { reads, fallbackGaps, intervals };
}

test("android's constants: the fallback is 60 s while live, the old rate 30 s", () => {
  assert.equal(LIVE_MS, 60_000);
  assert.equal(OLD_MS, 30_000);
  assert.match(source("../../platform/useHeldText.js"), /useBackgroundRefresh\(refresh, enabled && Boolean\(scope\), interval\)/);
});

for (const surface of SURFACES) {
  test(`${surface.name}: 60 s fallback while the held.text doorbell is live, the old 30 s while not`, () => {
    const text = source(surface.path);
    // The surface is wired to the doorbell: the hook, its read option into useHeldText, its list back for the rings.
    assert.match(text, /import useHeldTextDoorbell from ["'][./]+(?:components\/discussion\/)?useHeldTextDoorbell\.js["'];/);
    assert.match(text, /const heldDoorbell = useHeldTextDoorbell\(/);
    assert.match(text, new RegExp(`const ${surface.list} = useHeldText\\([\\s\\S]*?heldDoorbell\\.read\\);`));
    assert.match(text, new RegExp(`heldDoorbell\\.ref\\.current = ${surface.list};`));

    const quiet = run({ live: false });
    assert.deepEqual([...new Set(quiet.fallbackGaps)], [30], "no stream: every 30 s, as before");
    assert.equal(quiet.reads.length, 1 + 20, "start + 20 in ten minutes");

    const live = run({ live: true });
    assert.deepEqual([...new Set(live.fallbackGaps)], [60], "live: every 60 s");
    assert.ok(live.reads.some((r) => r.why === "ring" && r.t === 1), "the resync reads at once");
    assert.equal(live.reads.length, 1 + 1 + 9, "start + resync + 9 fallbacks in ten minutes");

    const rung = run({ live: true, ringAt: 200 });
    assert.ok(rung.reads.some((r) => r.why === "ring" && r.t === 200), "a ring reads at once");

    const refused = run({ live: true, refuseAt: 300 });
    const after = refused.reads.filter((r) => r.why === "fallback" && r.t > 300).map((r) => r.t);
    assert.deepEqual(after.slice(1).map((t, i) => t - after[i]), Array(after.length - 1).fill(30), "the API refuses the topic: back to 30 s");
    assert.equal(refused.intervals[299], OLD_MS);
  });
}

test("the stream going down is not live: the old rate", () => {
  let open = true;
  let handlers = null;
  const bell = createSharedDoorbell({ connected: () => open, subscribe: (h) => { handlers = h; return { unsubscribe() {} }; } });
  const unlisten = listenHeldText(bell, { current: { refresh() {} } });
  handlers.onResync({});
  assert.equal(heldTextReadOptions(bell, { liveMs: LIVE_MS, pollMs: OLD_MS }).interval, LIVE_MS);
  open = false;
  assert.equal(heldTextReadOptions(bell, { liveMs: LIVE_MS, pollMs: OLD_MS }).interval, OLD_MS);
  unlisten();
  assert.equal(heldTextReadOptions(null, { liveMs: LIVE_MS, pollMs: OLD_MS }).interval, OLD_MS, "no doorbell: old rate");
});
