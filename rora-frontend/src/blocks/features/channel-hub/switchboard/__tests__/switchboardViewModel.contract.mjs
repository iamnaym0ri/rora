#!/usr/bin/env node
// R3A — Switchboard presentation contract (pure, no React/DOM/network).
//
// Proves: control-truth normalization, no client authority inference, typed
// intents that satisfy the locked R1A validator, honest tombstone detection,
// divergent adapter shape mapping, and that the harness scene→props mapper never
// leaks authority fields or throws across the whole R1B catalog.

import assert from "node:assert/strict";

import { validateHubActionIntent } from "../../contracts/adapterContracts.js";
import { buildSceneCatalog } from "../../contracts/fixtures/switchboardScenes.js";
import { buildPeopleBackend, buildPresenceBackend, buildCommandBackend } from "../../contracts/fixtures/adapterFixtures.js";
import { createIdSpace } from "../../contracts/fixtures/fixtureFactory.js";
import {
  normalizeControl,
  controlIsActive,
  controlIsHidden,
  makeIntent,
  INTENT,
  latestIsTombstone,
  messageIsTombstone,
  channelIsReadable,
  channelIsLocked,
  formatCount,
  formatActivityTime,
  presenceActiveCount,
  NETWORK_STATE,
  httpErrorPresentation,
} from "../switchboardViewModel.js";
import {
  adaptPeopleBackendToFrontend,
  adaptPresenceBackendToFrontend,
  adaptCommandBackendToFrontend,
} from "../switchboardPresentationAdapter.js";
import { sceneToShellProps, buildHarnessScenes } from "../__harness__/harnessScenes.js";

let pass = 0;
let fail = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    fail += 1;
    failures.push(name);
    console.error(`  ✗ ${name}\n      ${error?.stack || error}`);
  }
}

// Banned authority keys (mirrors R1A adapterContracts BANNED_AUTHORITY_KEYS,
// which is module-private). If any normalizes to one of these, authority leaked.
const BANNED = new Set([
  "canread", "canwrite", "canmanage", "permissions", "capabilities", "grants",
  "runtimeflags", "policydetails", "rawurl", "storagepath", "servicerole",
  "token", "secret", "writepolicy", "postingmode",
]);
function assertNoBannedKeys(value, path = "props") {
  if (value == null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertNoBannedKeys(v, `${path}[${i}]`));
    return;
  }
  for (const [k, v] of Object.entries(value)) {
    const norm = k.toLowerCase().replace(/[^a-z0-9]/g, "");
    assert.ok(!BANNED.has(norm), `authority key "${k}" leaked at ${path}`);
    assertNoBannedKeys(v, `${path}.${k}`);
  }
}

console.log("Switchboard R3A — presentation contract");

// ── Control truth ──────────────────────────────────────────────────────────
test("normalizeControl maps backend 'unavailable' → 'honestly_unavailable'", () => {
  const c = normalizeControl({ truth: "unavailable", reason: "x" });
  assert.equal(c.truth, "honestly_unavailable");
  assert.equal(c.isActive, false);
});
test("real/retry are the only active truths; others never active", () => {
  assert.equal(controlIsActive("real"), true);
  assert.equal(controlIsActive("retry"), true);
  for (const t of ["permission_hidden", "honestly_unavailable", "unavailable", "deferred", "error"]) {
    assert.equal(controlIsActive(t), false, t);
  }
});
test("permission_hidden control is hidden and inactive", () => {
  assert.equal(controlIsHidden("permission_hidden"), true);
  const c = normalizeControl({ truth: "permission_hidden" });
  assert.equal(c.isHidden, true);
  assert.equal(c.action, null);
});
test("deferred control is reference-only (never a live control)", () => {
  const c = normalizeControl({ truth: "deferred", reason: "R7" });
  assert.equal(c.isReferenceOnly, true);
  assert.equal(c.isActive, false);
});
test("an inactive descriptor never carries an executable action", () => {
  const c = normalizeControl({ truth: "unavailable", action: { intent: "send_message", target: {} }, reason: "no" });
  assert.equal(c.action, null);
});

// ── No authority inference ───────────────────────────────────────────────────
test("no view-model function reads role/actor to grant capability", () => {
  // A control's activeness depends ONLY on its own truth, never on any label.
  assert.equal(controlIsActive("real"), true);
  // A 'member'/'owner' string cannot become an active control.
  assert.equal(controlIsActive("owner"), false);
  assert.equal(controlIsActive("member"), false);
});

// ── Typed intents satisfy the locked R1A validator ──────────────────────────
test("makeIntent(open_channel) validates against R1A", () => {
  const a = makeIntent(INTENT.OPEN_CHANNEL, { verseId: 41, roomId: 5001, channelId: 9001 });
  assert.equal(validateHubActionIntent(a).ok, true);
});
test("makeIntent(open_profile) validates and is subaccount-scoped", () => {
  const a = makeIntent(INTENT.OPEN_PROFILE, { verseId: 41, subaccountId: 7001 });
  assert.equal(validateHubActionIntent(a).ok, true);
  assert.equal(a.target.channelId, undefined);
});
test("makeIntent(open_resource) validates and is resource-scoped", () => {
  const a = makeIntent(INTENT.OPEN_RESOURCE, { verseId: 41, resourceId: 3001 });
  assert.equal(validateHubActionIntent(a).ok, true);
});
test("makeIntent(open_command) validates (verse only)", () => {
  const a = makeIntent(INTENT.OPEN_COMMAND, { verseId: 41 });
  assert.equal(validateHubActionIntent(a).ok, true);
});

// ── Tombstone / readability ─────────────────────────────────────────────────
test("a latest/message with no author is a content-free tombstone", () => {
  assert.equal(latestIsTombstone({ messageId: "m", createdAt: "t" }), true);
  assert.equal(latestIsTombstone({ author: { displayName: "x" } }), false);
  assert.equal(messageIsTombstone({ id: "m", createdAt: "t" }), true);
});
test("readable vs locked channel classification", () => {
  assert.equal(channelIsReadable({ access: "readable" }), true);
  assert.equal(channelIsLocked({ access: "locked" }), true);
  assert.equal(channelIsReadable({ access: "locked" }), false);
});

// ── Formatting (pure, deterministic) ────────────────────────────────────────
test("formatCount compacts large values", () => {
  assert.equal(formatCount(240), "240");
  assert.equal(formatCount(1240), "1.2k");
  assert.equal(formatCount(12400), "12k");
  assert.equal(formatCount(-5), "0");
});
test("formatActivityTime is deterministic with/without nowMs", () => {
  const iso = "2026-01-03T12:00:00.000Z";
  assert.equal(typeof formatActivityTime(iso), "string");
  const rel = formatActivityTime(iso, Date.parse("2026-01-03T14:00:00.000Z"));
  assert.equal(rel, "2h");
});
test("presenceActiveCount clamps to a non-negative integer", () => {
  assert.equal(presenceActiveCount({ activeCount: 5 }), 5);
  assert.equal(presenceActiveCount({ activeCount: 0 }), 0);
  assert.equal(presenceActiveCount(null), 0);
});
test("httpErrorPresentation covers R2 typed errors incl. 503 default", () => {
  assert.equal(httpErrorPresentation(503).tone, "unavailable");
  assert.equal(httpErrorPresentation(403).tone, "denied");
  assert.equal(httpErrorPresentation(999).tone, "unavailable");
});

// ── Divergent adapter shape mapping (R3 obligation preview) ──────────────────
const ctx = { sceneId: "T", verseId: 40999, ids: createIdSpace(40999) };
test("adaptPeopleBackendToFrontend keeps membership distinct from presence", () => {
  const be = buildPeopleBackend(ctx, { memberCount: 6, activeCount: 3, activeMiniCount: 3 });
  const fe = adaptPeopleBackendToFrontend(be);
  assert.equal(fe.members.length, 6);
  const activeIds = new Set((be.activePresence.members || []).map((m) => m.subaccountId));
  for (const m of fe.members) {
    const shouldBeActive = activeIds.has(m.subaccountId);
    assert.equal(m.presenceState === "active", shouldBeActive, `member ${m.subaccountId} presence mismatch`);
    assert.ok(["owner", "moderator", "member"].includes(m.role));
    assert.ok(["active", "inactive"].includes(m.membershipState));
  }
});
test("adaptPresenceBackendToFrontend lifts activeCount to top level", () => {
  const be = buildPresenceBackend(ctx, { activeCount: 7, miniCount: 4 });
  const fe = adaptPresenceBackendToFrontend(be);
  assert.equal(fe.activeCount, 7);
  assert.equal(fe.verseId, 40999);
});
test("adaptCommandBackendToFrontend yields one valid typed intent", () => {
  const be = buildCommandBackend(ctx, { commandCount: 4 });
  const fe = adaptCommandBackendToFrontend(be);
  assert.equal(fe.action.intent, "open_command");
  assert.equal(validateHubActionIntent(fe.action).ok, true);
});

// ── Harness scene → props safety across the whole catalog ───────────────────
const catalog = buildSceneCatalog();
test("sceneToShellProps never throws and never leaks authority keys", () => {
  for (const scene of catalog) {
    if (scene.reference) continue;
    const props = sceneToShellProps(scene);
    assert.ok(props.domain.verseId > 0, `${scene.id} verseId`);
    assertNoBannedKeys(props, `props(${scene.id})`);
  }
});
test("every populated scene's selection is floor or an exact channel target", () => {
  for (const scene of catalog) {
    if (scene.reference) continue;
    const props = sceneToShellProps(scene);
    const sel = props.selection;
    assert.ok(sel.view === "floor" || sel.view === "channel", `${scene.id}`);
    if (sel.view === "channel") {
      assert.ok(Number.isInteger(sel.channelId) && sel.channelId > 0, `${scene.id} channelId`);
    }
  }
});
test("network state is always a known NETWORK_STATE value", () => {
  const known = new Set(Object.values(NETWORK_STATE));
  for (const scene of catalog) {
    if (scene.reference) continue;
    const props = sceneToShellProps(scene);
    assert.ok(known.has(props.network.state), `${scene.id} → ${props.network.state}`);
  }
});
test("posting-disabled scene produces no active send control", () => {
  const scene = catalog.find((s) => s.id === "SB-POLICY-POSTING-DISABLED-READONLY");
  const props = sceneToShellProps(scene);
  assert.ok(props.composerState);
  assert.equal(props.composerState.composer.sendControl.available, false);
  assert.ok(props.composerState.composer.postingLabel);
});
test("failed-send scene marks NOT SENT and retains the draft body", () => {
  const scene = catalog.find((s) => s.id === "SB-NET-FAILED-SEND");
  const props = sceneToShellProps(scene);
  assert.equal(props.composerState.composer.failure.delivery, "not_sent");
  assert.ok(props.composerState.composer.draftText.length > 0);
});
test("private-outsider scene keeps a content-free locked node and no leaked content", () => {
  const scene = catalog.find((s) => s.id === "SB-POLICY-PRIVATE-OUTSIDER");
  const props = sceneToShellProps(scene);
  let lockedFound = false;
  for (const room of props.wall.rooms) {
    for (const ch of room.channels) {
      if (ch.access === "locked") {
        lockedFound = true;
        assert.deepEqual(Object.keys(ch).sort(), ["access", "id", "roomId"].sort());
      }
    }
  }
  assert.equal(lockedFound, true);
});
test("buildHarnessScenes yields catalog + synthetic error scenes; references have null props", () => {
  const rows = buildHarnessScenes();
  assert.ok(rows.length >= catalog.length);
  const ref = rows.find((r) => r.reference);
  assert.equal(ref.props, null);
  const s503 = rows.find((r) => r.id === "HARNESS-503-UNAVAILABLE");
  assert.equal(s503.props.network.httpError.status, 503);
  assert.equal(s503.props.wall, null);
});
test("no scene supplies recipe-owned Command/Exit chrome (global launcher owns it)", () => {
  for (const scene of catalog) {
    if (scene.reference) continue;
    const props = sceneToShellProps(scene);
    assert.equal("commandControl" in props, false);
    assert.equal("exitControl" in props, false);
  }
});
test("contextual task cues still carry a valid open_command intent", () => {
  const withSetup = catalog
    .filter((scene) => !scene.reference)
    .map((scene) => sceneToShellProps(scene))
    .filter((props) => props.ownerSetupControl);
  assert.ok(withSetup.length > 0, "at least one scene exercises the owner setup cue");
  for (const props of withSetup) {
    assert.equal(props.ownerSetupControl.truth, "real");
    assert.equal(props.ownerSetupControl.action.intent, "open_command");
    assert.equal(validateHubActionIntent(props.ownerSetupControl.action).ok, true);
  }
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) {
  console.error(`FAILURES: ${failures.join(", ")}`);
  process.exit(1);
}
