#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  HUB_ACTION_INTENT,
  HUB_ADAPTER_EXAMPLES,
  HUB_ADAPTER_KIND,
  HUB_CONTROL_TRUTH,
  validateHubAdapterEnvelope,
  validateHubControlDescriptor,
} from "../adapterContracts.js";
import {
  HUB_DENSE_FIXTURE_MINIMUMS,
  HUB_FIXTURE_VOCABULARY,
  HUB_MINIMAL_FIXTURE_EXAMPLES,
  validateHubFixtureDescriptor,
} from "../fixtureVocabulary.js";
import {
  HUB_SEND_STATUS,
  createHubSendAction,
  discardHubSendAction,
  retryHubSendAction,
  validateHubSendAction,
} from "../sendRetryContract.js";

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

console.log("Channel Hub fixture, adapter, and send reservation contracts");

await test("every required R1B fixture axis value is representable", () => {
  const defaults = {
    version: 1,
    fixtureOnly: true,
    load: "normal",
    content: "link",
    actor: "member",
    channel: "readable",
    network: "initial",
    navigation: "first",
    controlTruth: "real",
    responsive: "1440",
    presentation: "no_metadata",
    scale: { channels: 8, messages: 80, members: 24 },
  };
  for (const [axis, values] of Object.entries(HUB_FIXTURE_VOCABULARY)) {
    for (const value of values) {
      const descriptor = { ...defaults, [axis]: value };
      if (descriptor.load === "dense") descriptor.scale = { ...HUB_DENSE_FIXTURE_MINIMUMS };
      assert.deepEqual(validateHubFixtureDescriptor(descriptor), { ok: true, issues: [] }, `${axis}:${value}`);
    }
  }
});

await test("minimal fixture examples are deterministic and FIXTURE_ONLY", () => {
  for (const fixture of Object.values(HUB_MINIMAL_FIXTURE_EXAMPLES)) {
    assert.equal(fixture.fixtureOnly, true);
    assert.equal(validateHubFixtureDescriptor(fixture).ok, true);
  }
});

await test("dense fixtures enforce production-shaped minimum cardinalities", () => {
  const dense = { ...HUB_MINIMAL_FIXTURE_EXAMPLES.denseDeniedPhone };
  assert.equal(validateHubFixtureDescriptor({
    ...dense,
    scale: { ...dense.scale, messages: HUB_DENSE_FIXTURE_MINIMUMS.messages - 1 },
  }).ok, false);
});

const adapterBases = Object.freeze({
  [HUB_ADAPTER_KIND.WALL]: { ...HUB_ADAPTER_EXAMPLES.wall },
  [HUB_ADAPTER_KIND.STAGE]: {
    version: 1,
    verseId: 41,
    roomId: 7,
    channelId: 9,
    messages: [],
  },
  [HUB_ADAPTER_KIND.PEOPLE]: { ...HUB_ADAPTER_EXAMPLES.people },
  [HUB_ADAPTER_KIND.PRESENCE]: {
    version: 1,
    verseId: 41,
    activeCount: 0,
    members: [],
  },
  [HUB_ADAPTER_KIND.MATERIAL]: {
    version: 1,
    verseId: 41,
    resources: [],
  },
  [HUB_ADAPTER_KIND.REFERENCES]: {
    version: 1,
    verseId: 41,
    references: [],
  },
  [HUB_ADAPTER_KIND.COMMAND]: {
    version: 1,
    verseId: 41,
    action: {
      intent: HUB_ACTION_INTENT.OPEN_COMMAND,
      target: { verseId: 41 },
    },
  },
});

await test("all adapter kinds are importable without live service internals", () => {
  for (const [kind, adapter] of Object.entries(adapterBases)) {
    assert.equal(validateHubAdapterEnvelope(kind, adapter).ok, true, kind);
  }
});

await test("every adapter kind rejects authority-bearing fields", () => {
  for (const [kind, adapter] of Object.entries(adapterBases)) {
    const result = validateHubAdapterEnvelope(kind, {
      ...adapter,
      permissions: { canRead: true },
    });
    assert.equal(result.ok, false, kind);
    assert.ok(result.issues.some((issue) => issue.includes("authority_field_forbidden")), kind);
  }
  assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, {
    ...adapterBases.wall,
    can_read: true,
  }).ok, false);
});

await test("every adapter kind rejects unbounded data", () => {
  for (const [kind, adapter] of Object.entries(adapterBases)) {
    const result = validateHubAdapterEnvelope(kind, {
      ...adapter,
      safeLabel: "x".repeat(8193),
    });
    assert.equal(result.ok, false, kind);
    assert.ok(result.issues.some((issue) => issue.includes("string_unbounded")), kind);
  }
});

await test("fixture responsive/presentation labels are rejected as runtime authority", () => {
  const result = validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, {
    ...adapterBases.wall,
    fixtureOnly: true,
    responsive: "320",
    presentation: "canonical_metadata",
  });
  assert.equal(result.ok, false);
  assert.equal(result.issues.filter((issue) => issue.includes("authority_field_forbidden")).length, 3);
});

await test("inaccessible data may be omitted and locked placeholders remain content-free", () => {
  const locked = {
    ...adapterBases.wall,
    rooms: [{
      id: 7,
      channels: [{ visibility: "locked", id: 9, roomId: 7 }],
    }],
  };
  assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, locked).ok, true);
  const leaky = structuredClone(locked);
  leaky.rooms[0].channels[0].name = "private-channel";
  leaky.rooms[0].channels[0].latest = { text: "private-message" };
  const result = validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, leaky);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.includes("locked_content_forbidden")));
});

await test("non-actionable and deferred controls cannot carry enabled effects", () => {
  const action = { intent: HUB_ACTION_INTENT.OPEN_CHANNEL, target: { verseId: 41, roomId: 7, channelId: 9 } };
  assert.equal(validateHubControlDescriptor({
    truth: HUB_CONTROL_TRUTH.REAL,
    action,
  }).ok, true);
  assert.equal(validateHubControlDescriptor({
    truth: HUB_CONTROL_TRUTH.DEFERRED,
    reason: "Reserved for R5",
    action,
  }).ok, false);
  assert.equal(validateHubControlDescriptor({
    truth: HUB_CONTROL_TRUTH.HONESTLY_UNAVAILABLE,
    reason: "No authoritative backend contract",
    action: null,
  }).ok, true);
});

await test("send action reserves exact target and stable idempotency identity", () => {
  const action = createHubSendAction({
    actionKey: "11111111-1111-4111-8111-111111111111",
    verseId: 41,
    roomId: 7,
    channelId: 9,
    body: "hello",
    replyToMessageId: "22222222-2222-4222-8222-222222222222",
    attachments: [{
      clientAttachmentId: "33333333-3333-4333-8333-333333333333",
      name: "proof.png",
      mediaType: "image/png",
    }],
  });
  assert.equal(validateHubSendAction(action).ok, true);
  const retry = retryHubSendAction({ action, status: HUB_SEND_STATUS.FAILED });
  assert.equal(retry.actionKey, action.actionKey);
  assert.deepEqual(retry.target, action.target);
  assert.equal(retry.replyToMessageId, action.replyToMessageId);
  assert.deepEqual(retry.attachments, action.attachments);
  assert.notEqual(retry, action);
});

await test("retry cannot pretend success and discard is explicit local state", () => {
  const action = createHubSendAction({
    actionKey: "11111111-1111-4111-8111-111111111111",
    verseId: 41,
    roomId: 7,
    channelId: 9,
    body: "hello",
  });
  assert.throws(
    () => retryHubSendAction({ action, status: HUB_SEND_STATUS.SUCCEEDED }),
    (error) => error?.code === "send_retry_not_allowed"
  );
  assert.deepEqual(discardHubSendAction({ action, status: HUB_SEND_STATUS.FAILED }), {
    actionKey: action.actionKey,
    status: HUB_SEND_STATUS.DISCARDED,
  });
});

await test("send contract rejects non-UUID identity, target drift, empty sends, and attachment overflow", () => {
  const base = {
    version: 1,
    actionKey: "11111111-1111-4111-8111-111111111111",
    target: { verseId: 41, roomId: 7, channelId: 9 },
    body: "hello",
    replyToMessageId: null,
    attachments: [],
  };
  assert.equal(validateHubSendAction({ ...base, actionKey: "retry-1" }).ok, false);
  assert.equal(validateHubSendAction({ ...base, target: { ...base.target, channelId: "9" } }).ok, false);
  assert.equal(validateHubSendAction({ ...base, body: "" }).ok, false);
  assert.equal(validateHubSendAction({
    ...base,
    attachments: [
      { clientAttachmentId: base.actionKey, name: "a", mediaType: "image/png" },
      { clientAttachmentId: base.actionKey, name: "b", mediaType: "image/png" },
    ],
  }).ok, false);
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`Failures: ${failures.join(", ")}`);
  process.exit(1);
}
