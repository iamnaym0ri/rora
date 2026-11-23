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
  // The thread list keeps its rule (a ring reads it; the timed poll takes a copy checked in the last minute).
  assert.match(island, /const freshMs = timedPoll \? 60000 : 0;/);
  const settings = read("../settings/hooks/useMainSettings.js");
  assert.match(settings, /async function sendSectionPatch\(sectionKey, patch\) \{\n\s*try \{\n\s*return await sendSectionPatchRequest\(sectionKey, patch\);\n\s*\} finally \{\n\s*resourceCache\.invalidate\("main\.settings"\);/);
});

test("2d: unread-count and unread-summary count different things, so both stay (and keep their floors)", () => {
  // unread-count: the notification inbox ({ activity, messages, count }); unread-summary: DMs and Look Into
  // ({ direct, lookInto, total, messageCount }). A read elsewhere rings neither, so the timers stay.
  assert.match(read("../inbox/inboxApi.js"), /GET {2}\/rora\/main\/inbox\/v2\/unread-count {13}\{ account, activity, messages, count \}/);
  assert.match(read("../inbox/useMainInbox.js"), /const BADGE_POLL_MS = 60000;/);
  assert.match(read("../messages/useMessagesUnread.js"), /const timer = setInterval\(refresh, 90000\);/);
});
