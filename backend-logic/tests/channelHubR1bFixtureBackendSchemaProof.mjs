#!/usr/bin/env node
// Variant Layer Phase 4A-R1B — backend schema + presentation-resolver proof.
//
// Validates the R1B (frontend-authored) deterministic fixtures against the REAL
// R1A backend Zod schemas and the REAL presentation resolver. Both packages are
// ESM, so this backend test imports the frontend fixture modules directly. No
// production data, service, or network is used.

import assert from "node:assert/strict";

import {
  buildSceneCatalog,
} from "../../rora-frontend/src/blocks/features/channel-hub/contracts/fixtures/switchboardScenes.js";
import { createIdSpace } from "../../rora-frontend/src/blocks/features/channel-hub/contracts/fixtures/fixtureFactory.js";
import {
  buildPeopleBackend,
  buildPresenceBackend,
  buildCommandBackend,
  buildSendAction,
  buildSendReceipt,
  BACKEND_CONTROL_TRUTH,
  BACKEND_ACTION_INTENT,
  CONTROL_TRUTH_LAYER_MAP,
  ACTION_INTENT_LAYER_MAP,
} from "../../rora-frontend/src/blocks/features/channel-hub/contracts/fixtures/adapterFixtures.js";

import {
  SWITCHBOARD_CONTROL_TRUTH,
  SWITCHBOARD_ACTION_INTENT,
  switchboardWallSummarySchema,
  switchboardStageAdapterSchema,
  switchboardPeopleAdapterSchema,
  switchboardPresenceAdapterSchema,
  switchboardMaterialAdapterSchema,
  switchboardReferencesAdapterSchema,
  switchboardCommandAdapterSchema,
  parseSwitchboardAdapter,
} from "../verseArch/channelHub/contracts/switchboardAdapterSchemas.js";
import {
  channelHubSendIdempotencyRequestSchema,
  channelHubSendIdempotencyReceiptSchema,
} from "../verseArch/channelHub/contracts/sendIdempotencySchemas.js";
import {
  resolveChannelHubPresentation,
  CHANNEL_HUB_PRESENTATION,
  CHANNEL_HUB_PERSISTED_PRESENTATION,
} from "../verseArch/channelHub/presentationSelection.js";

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

const catalog = buildSceneCatalog();
const ctx = { sceneId: "R1B-PROOF", verseId: 49999, ids: createIdSpace(49999) };

console.log("Channel Hub R1B — backend schema and presentation-resolver proof");

test("mirrored backend enums match the real R1A Zod enums (no drift)", () => {
  assert.deepEqual(
    Object.values(BACKEND_CONTROL_TRUTH).sort(),
    Object.values(SWITCHBOARD_CONTROL_TRUTH).sort()
  );
  assert.deepEqual(
    Object.values(BACKEND_ACTION_INTENT).sort(),
    Object.values(SWITCHBOARD_ACTION_INTENT).sort()
  );
});

test("layer maps only target real backend truth/intent values", () => {
  for (const be of Object.values(CONTROL_TRUTH_LAYER_MAP)) {
    assert.ok(Object.values(SWITCHBOARD_CONTROL_TRUTH).includes(be), `truth ${be}`);
  }
  for (const be of Object.values(ACTION_INTENT_LAYER_MAP)) {
    assert.ok(Object.values(SWITCHBOARD_ACTION_INTENT).includes(be), `intent ${be}`);
  }
});

test("dual-valid wall/stage/material/references fixtures parse via their Zod schema", () => {
  for (const scene of catalog) {
    const a = scene.adapters;
    if (a.wall) switchboardWallSummarySchema.parse(a.wall);
    if (a.stage) switchboardStageAdapterSchema.parse(a.stage);
    if (a.material) switchboardMaterialAdapterSchema.parse(a.material);
    if (a.references) switchboardReferencesAdapterSchema.parse(a.references);
  }
});

test("dual-valid fixtures parse via the discriminated adapter union", () => {
  for (const scene of catalog) {
    for (const key of ["wall", "stage", "material", "references", "peopleBackend", "presenceBackend", "commandBackend"]) {
      if (scene.adapters[key]) parseSwitchboardAdapter(scene.adapters[key]);
    }
  }
});

test("backend-shaped people/presence/command fixtures parse via Zod", () => {
  switchboardPeopleAdapterSchema.parse(buildPeopleBackend(ctx, { memberCount: 8, activeCount: 3, activeMiniCount: 3 }));
  switchboardPresenceAdapterSchema.parse(buildPresenceBackend(ctx, { activeCount: 5, miniCount: 5 }));
  switchboardCommandAdapterSchema.parse(buildCommandBackend(ctx, { commandCount: 4 }));
  // From the catalog too.
  for (const scene of catalog) {
    if (scene.adapters.peopleBackend) switchboardPeopleAdapterSchema.parse(scene.adapters.peopleBackend);
    if (scene.adapters.presenceBackend) switchboardPresenceAdapterSchema.parse(scene.adapters.presenceBackend);
    if (scene.adapters.commandBackend) switchboardCommandAdapterSchema.parse(scene.adapters.commandBackend);
  }
});

test("send request fixture parses via the backend idempotency request schema", () => {
  const send = buildSendAction(ctx, { roomIndex: 0, channelIndex: 0, body: "Synthetic body", reply: true, attach: true });
  channelHubSendIdempotencyRequestSchema.parse(send);
  const failedScene = catalog.find((s) => s.id === "SB-NET-FAILED-SEND");
  channelHubSendIdempotencyRequestSchema.parse(failedScene.send);
});

test("send receipts parse and honor created/duplicate/failed invariants", () => {
  const created = buildSendReceipt(ctx, { status: "succeeded" });
  const duplicate = buildSendReceipt(ctx, { status: "duplicate" });
  const failed = buildSendReceipt(ctx, { status: "failed" });
  channelHubSendIdempotencyReceiptSchema.parse(created);
  channelHubSendIdempotencyReceiptSchema.parse(duplicate);
  channelHubSendIdempotencyReceiptSchema.parse(failed);
  assert.equal(created.status, "created");
  assert.ok(created.messageId && !created.retryable);
  assert.equal(failed.messageId, null);
  assert.equal(failed.retryable, true);
});

test("malformed adapters are rejected by strict Zod (authority key, unbounded, wrong version)", () => {
  const wall = catalog.find((s) => s.id === "SB-CORE-OWNER-NORMAL-1440").adapters.wall;
  assert.throws(() => switchboardWallSummarySchema.parse({ ...wall, permissions: { canRead: true } }));
  assert.throws(() => switchboardWallSummarySchema.parse({ ...wall, generatedAt: "not-a-timestamp" }));
  assert.throws(() => switchboardWallSummarySchema.parse({ ...wall, version: 2 }));
});

test("a leaky locked placeholder is rejected by strict Zod", () => {
  const scene = catalog.find((s) => s.id === "SB-POLICY-PRIVATE-OUTSIDER");
  const wall = JSON.parse(JSON.stringify(scene.adapters.wall));
  const node = wall.rooms.flatMap((r) => r.channels).find((c) => c.access === "locked");
  node.name = "leaked";
  assert.throws(() => switchboardWallSummarySchema.parse(wall));
});

test("presentation axis resolves to the exact key via the REAL resolver", () => {
  const instance = (persisted) => ({
    status: "active",
    recipe_key: "channel_hub",
    runtime_flags: persisted ? { presentation: { channel_hub: persisted } } : {},
  });
  const cases = [
    ["legacy_off", resolveChannelHubPresentation({ instance: instance(null), switchboardEnabled: false }), CHANNEL_HUB_PRESENTATION.LEGACY],
    ["switchboard_on", resolveChannelHubPresentation({ instance: instance(CHANNEL_HUB_PERSISTED_PRESENTATION.SWITCHBOARD_V2), switchboardEnabled: true }), CHANNEL_HUB_PRESENTATION.SWITCHBOARD_V2],
    ["unknown_value", resolveChannelHubPresentation({ instance: instance("bogus"), switchboardEnabled: true }), CHANNEL_HUB_PRESENTATION.LEGACY],
    ["global_kill", resolveChannelHubPresentation({ instance: instance(CHANNEL_HUB_PERSISTED_PRESENTATION.SWITCHBOARD_V2), switchboardEnabled: false }), CHANNEL_HUB_PRESENTATION.LEGACY],
  ];
  for (const [name, got, want] of cases) assert.equal(got, want, `${name}: ${got} != ${want}`);
  // Non-Channel-Hub / inactive lanes resolve to null (unchanged behavior).
  assert.equal(resolveChannelHubPresentation({ instance: { status: "active", recipe_key: "reader" }, switchboardEnabled: true }), null);
  assert.equal(resolveChannelHubPresentation({ instance: { status: "archived", recipe_key: "channel_hub" }, switchboardEnabled: true }), null);
});

test("presentation scene metadata matches the real resolver output", () => {
  const instance = (persisted) => ({
    status: "active",
    recipe_key: "channel_hub",
    runtime_flags: persisted ? { presentation: { channel_hub: persisted } } : {},
  });
  const axisToInstance = {
    legacy_off: { instance: instance(null), switchboardEnabled: false },
    switchboard_on: { instance: instance(CHANNEL_HUB_PERSISTED_PRESENTATION.SWITCHBOARD_V2), switchboardEnabled: true },
    unknown_value: { instance: instance("bogus"), switchboardEnabled: true },
    global_kill: { instance: instance(CHANNEL_HUB_PERSISTED_PRESENTATION.SWITCHBOARD_V2), switchboardEnabled: false },
  };
  for (const scene of catalog) {
    if (!scene.presentation) continue;
    const args = axisToInstance[scene.presentation.axis];
    assert.equal(resolveChannelHubPresentation(args), scene.presentation.expectedKey, scene.id);
  }
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`Failures: ${failures.join(", ")}`);
  process.exit(1);
}
