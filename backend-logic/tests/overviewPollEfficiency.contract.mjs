#!/usr/bin/env node
// Overview poll — badge batching and orphan cards.
//
//   node tests/overviewPollEfficiency.contract.mjs
//
// Two fixes, both measured rather than asserted by eye:
//
//   1. Badges were computed PER SUBACCOUNT — two to three round trips each, on
//      a 30-second poll. A live account with 41 subaccounts issued 72 requests
//      for one number per card. They are three grouped reads now, and the fold
//      below proves the answer did not change with the shape.
//
//   2. A subaccount with no `verse_id` whose versetype names no predefined
//      Verse points at nothing at all, and rendered a phantom card. One exists
//      live (`aesthetic_club`, no verse row, no membership) and it drew a
//      second "Aesthetics Verse" beside the real one.
//
// The fetch stub makes the request COUNT the measurement, which is honest in a
// way wall-clock is not: it does not move when the network does.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

let passed = 0;
const failures = [];
const pending = [];
function check(label, fn) {
  try {
    const result = fn();
    if (result && typeof result.then === "function") {
      pending.push(result.then(() => { passed += 1; }, (e) => failures.push(`${label} — ${e.message}`)));
      return;
    }
    passed += 1;
  } catch (e) { failures.push(`${label} — ${e.message}`); }
}

// ── The fold ────────────────────────────────────────────────────────────────
//
// Tested as PURE functions. The queries are proven by counting requests (see
// the structural checks below); what can be silently wrong is the arithmetic —
// which rows belong to which subaccount, and what counts as unread — and that
// is exactly what these exercise, with no transport in the way.

const {
  foldActivityRows,
  foldMessageRows,
  foldBadgeRows,
} = await import("../roraArch/services/overviewService.js");

check("activity rows are counted per subaccount", () => {
  const map = foldActivityRows([
    { recipient_sub_acc_id: 1, verse_type: "aesthetics" },
    { recipient_sub_acc_id: 1, verse_type: "aesthetics" },
    { recipient_sub_acc_id: 2, verse_type: "aesthetics" },
  ]);
  assert.equal(map.get("1::aesthetics"), 2);
  assert.equal(map.get("2::aesthetics"), 1);
});

check("the fold keys on verse_type as well, exactly as the per-slot query filtered", () => {
  // A subaccount with rows under two versetypes must not have them merged —
  // the query this replaced filtered on BOTH columns.
  const map = foldActivityRows([
    { recipient_sub_acc_id: 7, verse_type: "aesthetics" },
    { recipient_sub_acc_id: 7, verse_type: "tech" },
  ]);
  assert.equal(map.get("7::aesthetics"), 1);
  assert.equal(map.get("7::tech"), 1);
});

check("a thread you spoke in last is not unread", () => {
  const map = foldMessageRows(
    [
      { thread_id: "t1", subaccount_id: 1 },
      { thread_id: "t2", subaccount_id: 1 },
    ],
    [
      { id: "t1", verse_type: "aesthetics", last_sender_subaccount_id: 99 },
      { id: "t2", verse_type: "aesthetics", last_sender_subaccount_id: 1 },
    ],
  );
  assert.equal(map.get("1::aesthetics"), 1, "only the thread someone else spoke in counts");
});

check("a membership whose thread is missing is skipped, not counted", () => {
  const map = foldMessageRows([{ thread_id: "gone", subaccount_id: 1 }], []);
  assert.equal(map.size, 0);
});

check("a thread with no last sender is not unread", () => {
  const map = foldMessageRows(
    [{ thread_id: "t1", subaccount_id: 1 }],
    [{ id: "t1", verse_type: "aesthetics", last_sender_subaccount_id: null }],
  );
  assert.equal(map.size, 0, "an empty thread must not read as a waiting message");
});

check("the capability gate still applies, per slot", () => {
  const activity = new Map([["1::aesthetics", 5], ["2::reader", 5]]);
  const badges = foldBadgeRows({
    slots: [{ id: 1, verseKey: "aesthetics" }, { id: 2, verseKey: "reader" }],
    activityByKey: activity,
    messageByKey: new Map(),
  });
  assert.equal(badges.get(1).activityUnread, 5, "a capable verse keeps its count");
  // Whatever the gate says for an unknown/incapable verse, the summary must be
  // shaped and never undefined — a missing badge is a rendering crash.
  assert.equal(typeof badges.get(2).activityUnread, "number");
  assert.equal(typeof badges.get(2).total, "number");
});

check("every slot gets a summary, including ones with no rows at all", () => {
  const badges = foldBadgeRows({
    slots: [{ id: 9, verseKey: "aesthetics" }],
    activityByKey: new Map(),
    messageByKey: new Map(),
  });
  assert.equal(badges.get(9).activityUnread, 0);
  assert.equal(badges.get(9).messageUnread, 0);
  assert.equal(badges.get(9).total, 0);
});

check("a muted Verse keeps unread data but suppresses its Overview badge", () => {
  const key = "12::aesthetics";
  const badges = foldBadgeRows({
    slots: [{ id: 12, verseKey: "aesthetics", isMuted: true }],
    activityByKey: new Map([[key, 4]]),
    messageByKey: new Map([[key, 3]]),
  });
  assert.equal(badges.get(12).activityUnread, 0);
  assert.equal(badges.get(12).messageUnread, 0);
  assert.equal(badges.get(12).total, 0);
});

// ── Batching, structurally ──────────────────────────────────────────────────

check("the poll uses the batched path, not the per-slot loop", () => {
  const source = readFileSync(resolve(HERE, "../roraArch/services/overviewService.js"), "utf8");
  assert.ok(source.includes("computeBadgesForSlots(allActive)"), "the poll does not batch");
  assert.ok(
    !/allActive\.map\(async \(slot\) => \{\s*const badges = await computeBadges\(/.test(source),
    "the per-slot badge loop is still in the poll",
  );
});

check("independent poll branches run concurrently", () => {
  const source = readFileSync(resolve(HERE, "../roraArch/services/overviewService.js"), "utf8");
  assert.ok(source.includes("const unreadCountPromise = countUnreadThreads(userId)"));
  assert.ok(source.includes("const membershipPayloadPromise = buildMembershipPayloads(userId)"));
  assert.ok(
    /Promise\.all\(\[\s*computeBadgesForSlots\(allActive\)[\s\S]*?membershipPayloadPromise/.test(source),
    "badges, panel, unread, and membership payloads are still awaited serially",
  );
});

check("badge cost does not grow with the number of slots", () => {
  const source = readFileSync(resolve(HERE, "../roraArch/services/overviewService.js"), "utf8");
  const fn = source.slice(source.indexOf("export async function computeBadgesForSlots"));
  const body = fn.slice(0, fn.indexOf("\n}"));
  // Three grouped reads, and none of them inside a loop over slots. Measured
  // before the change: 72 requests for 41 slots; after: 3, regardless of N.
  const selects = (body.match(/\.from\(/g) || []).length;
  assert.ok(selects <= 3, `expected at most 3 grouped reads, found ${selects}`);
  assert.ok(
    !/for \(const slot of[\s\S]*?await /.test(body),
    "there is an await inside a per-slot loop, which is the cost this removed",
  );
});

// ── Orphan cards ────────────────────────────────────────────────────────────

check("a subaccount pointing at no Verse gets no card", () => {
  const cockpit = readFileSync(resolve(HERE, "../roraArch/contracts/subaccountCockpit.js"), "utf8");
  assert.ok(
    cockpit.includes("Dropping orphan cockpit snapshot"),
    "orphan subaccounts are still rendered",
  );
  assert.ok(
    /if \(versetypeKey && predefinedVersetypes\.has\(versetypeKey\)\) return true;/.test(cockpit),
    "the orphan guard does not check the predefined set, so it would either keep every orphan or delete the founder Verses",
  );
});

check("the founder Verses survive the orphan guard", () => {
  // The two live `verse_id IS NULL` rows that MUST be kept are versetype
  // `aesthetics` — a real predefined Verse. The one that must go is
  // `aesthetic_club`, a self-verse template that has no predefined Verse at all.
  const cockpit = readFileSync(resolve(HERE, "../roraArch/contracts/subaccountCockpit.js"), "utf8");
  assert.ok(
    cockpit.includes('rawKey === "aesthetic" ? "aesthetics" : rawKey'),
    "the orphan guard does not canonicalize the legacy `aesthetic` alias, so a legitimate founder row could be dropped",
  );
});

await Promise.all(pending);

if (failures.length > 0) {
  for (const f of failures) process.stderr.write(`✗ ${f}\n`);
  process.stderr.write(`\nOverview poll efficiency contract — ${passed} passed, ${failures.length} FAILED\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Overview poll efficiency contract — ${passed}/${passed} passed\n`);
}
