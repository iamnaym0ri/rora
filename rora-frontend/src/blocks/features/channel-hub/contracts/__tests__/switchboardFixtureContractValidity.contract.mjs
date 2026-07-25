#!/usr/bin/env node
// R1B — fixtures validate against the locked R1A frontend contracts.

import assert from "node:assert/strict";

import {
  HUB_ADAPTER_KIND,
  HUB_ACTION_INTENT,
  HUB_CONTROL_TRUTH,
  validateHubAdapterEnvelope,
  validateHubActionIntent,
  validateHubControlDescriptor,
} from "../adapterContracts.js";
import { validateHubFixtureDescriptor } from "../fixtureVocabulary.js";
import {
  validateHubSemanticState,
  resolveHubSemanticState,
  decideHubHistoryTransition,
  transitionHubTarget,
  createHubFloorState,
  HUB_VIEW,
} from "../semanticState.js";
import {
  validateHubSendAction,
  retryHubSendAction,
  discardHubSendAction,
  HUB_SEND_STATUS,
} from "../sendRetryContract.js";
import { buildSceneCatalog } from "../fixtures/switchboardScenes.js";
import { createIdSpace } from "../fixtures/fixtureFactory.js";
import { frontendIntent } from "../fixtures/adapterFixtures.js";

let pass = 0;
let fail = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    pass += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    fail += 1;
    failures.push(name);
    console.error(`  ✗ ${name}\n      ${error?.stack || error}`);
  }
}

const catalog = buildSceneCatalog();

function makeAuthorize(mode) {
  return async ({ verseId, roomId, channelId }) => {
    switch (mode) {
      case "grant_exact": return { authorized: true, verseId, roomId, channelId };
      case "deny_archived": return { authorized: false, reason: "archived_target" };
      case "deny_cross_verse": return { authorized: false, reason: "cross_verse_target" };
      case "deny_private": return { authorized: false, reason: "private_denied" };
      case "throw": throw new Error("resolver failure");
      default: return { authorized: false, reason: "target_unavailable" };
    }
  };
}

console.log("Channel Hub R1B — fixture contract validity");

await test("every scene descriptor is valid R1A fixture vocabulary", () => {
  for (const scene of catalog) {
    const result = validateHubFixtureDescriptor(scene.descriptor);
    assert.deepEqual(result, { ok: true, issues: [] }, scene.id);
    assert.equal(scene.descriptor.fixtureOnly, true, `${scene.id} FIXTURE_ONLY`);
  }
});

await test("dense scene declares the required minimum cardinalities", () => {
  const dense = catalog.filter((scene) => scene.descriptor.load === "dense");
  assert.ok(dense.length >= 1);
  for (const scene of dense) {
    assert.ok(scene.descriptor.scale.channels >= 30, scene.id);
    assert.ok(scene.descriptor.scale.messages >= 500, scene.id);
    assert.ok(scene.descriptor.scale.members >= 200, scene.id);
  }
});

await test("every frontend adapter fixture passes the R1A envelope validator", () => {
  for (const scene of catalog) {
    const a = scene.adapters;
    if (a.wall) assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, a.wall).ok, true, `${scene.id} wall`);
    if (a.stage) assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.STAGE, a.stage).ok, true, `${scene.id} stage`);
    if (a.peopleFrontend) assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.PEOPLE, a.peopleFrontend).ok, true, `${scene.id} peopleFE`);
    if (a.presenceFrontend) assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.PRESENCE, a.presenceFrontend).ok, true, `${scene.id} presenceFE`);
    if (a.material) assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.MATERIAL, a.material).ok, true, `${scene.id} material`);
    if (a.references) assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.REFERENCES, a.references).ok, true, `${scene.id} references`);
    if (a.commandFrontend) assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.COMMAND, a.commandFrontend).ok, true, `${scene.id} commandFE`);
  }
});

await test("dual-valid wall/stage/material/references also pass the frontend envelope", () => {
  // These carry the backend-schema shape yet remain frontend-envelope valid.
  const owner = catalog.find((scene) => scene.id === "SB-CORE-OWNER-NORMAL-1440");
  assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, owner.adapters.wall).ok, true);
  assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.STAGE, owner.adapters.stage).ok, true);
  assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.MATERIAL, owner.adapters.material).ok, true);
  assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.REFERENCES, owner.adapters.references).ok, true);
});

await test("every frontend control descriptor passes the R1A control validator", () => {
  for (const scene of catalog) {
    for (const group of ["frontend", "memberFrontend"]) {
      for (const { slot, control } of scene.controls?.[group] || []) {
        assert.equal(validateHubControlDescriptor(control).ok, true, `${scene.id}:${slot}`);
      }
    }
  }
});

await test("frontend intents for every scoped intent type validate", () => {
  const ctx = { sceneId: "intent", verseId: 48000, ids: createIdSpace(48000) };
  for (const intent of Object.values(HUB_ACTION_INTENT)) {
    const value = frontendIntent(ctx, 0, 0, intent);
    assert.equal(validateHubActionIntent(value).ok, true, intent);
  }
});

await test("send-action fixtures validate; retry reuses identity; discard is explicit", () => {
  const failedScene = catalog.find((scene) => scene.id === "SB-NET-FAILED-SEND");
  assert.ok(failedScene.send);
  assert.equal(validateHubSendAction(failedScene.send).ok, true);
  const retry = retryHubSendAction({ action: failedScene.send, status: HUB_SEND_STATUS.FAILED });
  assert.equal(retry.actionKey, failedScene.send.actionKey);
  assert.deepEqual(retry.target, failedScene.send.target);
  assert.equal(retry.replyToMessageId, failedScene.send.replyToMessageId);
  assert.deepEqual(retry.attachments, failedScene.send.attachments);
  const discarded = discardHubSendAction({ action: failedScene.send, status: HUB_SEND_STATUS.FAILED });
  assert.equal(discarded.status, HUB_SEND_STATUS.DISCARDED);
  assert.equal(discarded.actionKey, failedScene.send.actionKey);
});

await test("semantic navigation resolves with the documented precedence", async () => {
  for (const scene of catalog) {
    const probe = scene.semantic;
    if (!probe || probe.mode !== "resolve") continue;
    const state = await resolveHubSemanticState({
      verseId: probe.verseId,
      urlCandidate: probe.urlCandidate,
      resumePointer: probe.resumePointer,
      authorizeTarget: makeAuthorize(probe.authorize),
    });
    assert.equal(validateHubSemanticState(state).ok, true, `${scene.id} valid state`);
    assert.equal(state.view, probe.expect.view, `${scene.id} view`);
    assert.equal(state.entry.mode, probe.expect.entryMode, `${scene.id} entryMode`);
    assert.equal(state.entry.fallbackReason, probe.expect.fallbackReason, `${scene.id} fallbackReason`);
    assert.equal(state.dock.status, "inactive", `${scene.id} dock inactive`);
    assert.equal(state.dock.target, null, `${scene.id} dock target null`);
  }
});

await test("history-transition fixtures never trap Back and always allow global Exit", () => {
  for (const scene of catalog) {
    const probe = scene.semantic;
    if (!probe || probe.mode !== "history") continue;
    const decision = decideHubHistoryTransition({
      fromSearch: probe.fromSearch,
      toState: probe.toTarget,
      cause: probe.cause,
    });
    assert.equal(decision.trapBack, false, `${scene.id} trapBack`);
    assert.equal(decision.allowGlobalExit, true, `${scene.id} allowGlobalExit`);
    assert.equal(decision.method, probe.expect.method, `${scene.id} method`);
  }
});

await test("no active dock can be produced by any semantic path", () => {
  const floor = createHubFloorState({ verseId: 41 });
  assert.equal(validateHubSemanticState(floor).ok, true);
  const channel = transitionHubTarget(floor, { roomId: 7, channelId: 9 });
  assert.equal(channel.dock.status, "inactive");
  // Attempting an active dock fails validation.
  const active = { ...channel, dock: { status: "active", target: { roomId: 7, channelId: 9 } } };
  const result = validateHubSemanticState(active);
  assert.equal(result.ok, false);
  assert.ok(result.issues.includes("dock_must_be_inactive"));
});

await test("malformed authority-bearing, unbounded, and unknown fields are rejected", () => {
  const wall = catalog.find((scene) => scene.id === "SB-CORE-OWNER-NORMAL-1440").adapters.wall;
  const withAuthority = validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, { ...wall, permissions: { canRead: true } });
  assert.equal(withAuthority.ok, false);
  assert.ok(withAuthority.issues.some((i) => i.includes("authority_field_forbidden")));
  const unbounded = validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, { ...wall, note: "x".repeat(8193) });
  assert.equal(unbounded.ok, false);
  assert.ok(unbounded.issues.some((i) => i.includes("string_unbounded")));
  const wrongVersion = validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, { ...wall, version: 2 });
  assert.equal(wrongVersion.ok, false);
});

await test("presentation scene metadata is canonical for every eligible input", () => {
  // Backend proof binds this to the real resolver; here we assert the fixture
  // metadata is internally consistent with the canonical semantics.
  const expected = {
    "SB-PRES-NO-METADATA": "channel_hub_switchboard_v2",
    "SB-PRES-UNKNOWN-METADATA": "channel_hub_switchboard_v2",
    "SB-PRES-OBSOLETE-ENV": "channel_hub_switchboard_v2",
    "SB-PRES-CANONICAL": "channel_hub_switchboard_v2",
  };
  for (const [id, key] of Object.entries(expected)) {
    const scene = catalog.find((s) => s.id === id);
    assert.equal(scene.presentation.expectedKey, key, id);
  }
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`Failures: ${failures.join(", ")}`);
  process.exit(1);
}
