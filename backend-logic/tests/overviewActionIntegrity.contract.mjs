#!/usr/bin/env node
// Overview action integrity — instance identity, visible feedback, and handoff.
//
// Pure structural contract. The production identity audit/backfill scripts are
// separate read-first probes because this test must never mutate a database.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const read = (path) => readFileSync(resolve(ROOT, path), "utf8");

let passed = 0;
const failures = [];
function check(label, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push(`${label} — ${error.message}`);
  }
}

check("default and pin writes carry the exact Verse instance id", () => {
  const overview = read("rora-frontend/src/main/sections/OverviewSection.jsx");
  assert.match(overview, /subaccounts\/default[\s\S]*?verseId,/);
  assert.match(overview, /subaccounts\/pin[\s\S]*?verseId,[\s\S]*?pinned: key === "pin"/);
  assert.ok(overview.includes("defaultVerseId"));
  assert.ok(overview.includes("pinnedVerseIds"));
});

check("priority-changing actions refresh the shared shell context", () => {
  const overview = read("rora-frontend/src/main/sections/OverviewSection.jsx");
  assert.ok(overview.includes("refreshPriority = true"));
  assert.ok(overview.includes("await refreshVersePriorityContext()"));
  assert.ok(overview.includes("Pinned in Overview and Quick Access."));
});

check("Quick Access renders pinned Verse rows, not template-key aliases", () => {
  const shell = read("rora-frontend/src/main/MainShell.jsx");
  assert.ok(shell.includes("joinedRows.filter((row) => row?.isPinned)"));
  assert.ok(shell.includes("row?.verseId || key"));
  assert.ok(shell.includes("row?.isDefault === true"));
});

check("Overview invite opens the runtime's existing owner-authorized share flow", () => {
  const overview = read("rora-frontend/src/main/sections/OverviewSection.jsx");
  const nav = read("rora-frontend/src/verseNav.jsx");
  assert.match(overview, /overviewIntent: "invite"/);
  assert.match(nav, /overviewIntent !== "invite"[\s\S]*?!subAccnt/,
    "handoff must wait until the actor subaccount is loaded");
  assert.match(nav, /type: "SHARE_VERSE_INVITE"/);
  assert.match(nav, /delete nextState\.overviewIntent/,
    "one-shot state must be consumed before minting another invite");
});

check("mute is written to the exact Verse subaccount settings document", () => {
  const service = read("backend-logic/roraArch/services/verseMembershipPayloadService.js");
  assert.match(service, /from\("verse_sub_accounts"\)[\s\S]*?\.eq\("id", subaccountId\)[\s\S]*?\.eq\("user_id", userId\)[\s\S]*?\.eq\("verse_id", verseId\)/);
  assert.match(service, /notifications: \{ \.\.\.notifications, muted: muted === true \}/);
  assert.ok(!service.includes('.update({ metadata:'));
});

check("notification enforcement accepts the model's direct subaccount shape", () => {
  const preference = read("backend-logic/roraArch/contracts/verseNotificationPreference.js");
  assert.ok(preference.includes("result?.subaccount || result?.subAccount || result || null"));
});

check("the mounted shared Aesthetic profile writer has full comment CRUD", () => {
  const shared = read("rora-frontend/src/blocks/features/grunge/aestheticProfileSharedView.jsx");
  const tablet = read("rora-frontend/src/blocks/features/grunge/aestheticTabletViewerBlock.jsx");
  const expanded = read("rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx");
  assert.match(shared, /axios\.patch\([\s\S]*?\/comments\/\$\{encodeURIComponent\(commentId\)\}/);
  assert.match(shared, /axios\.delete\([\s\S]*?\/comments\/\$\{encodeURIComponent\(comment\.id\)\}/);
  assert.ok(shared.includes("(edited)"));
  assert.ok(tablet.includes("viewerSubAccId={userSubAccount?.id}"));
  assert.ok(expanded.includes("viewerSubAccId={userSubAccount?.id}"));
});

if (failures.length) {
  for (const failure of failures) process.stderr.write(`✗ ${failure}\n`);
  process.stderr.write(`\nOverview action integrity contract — ${passed} passed, ${failures.length} FAILED\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Overview action integrity contract — ${passed}/${passed} passed\n`);
}
