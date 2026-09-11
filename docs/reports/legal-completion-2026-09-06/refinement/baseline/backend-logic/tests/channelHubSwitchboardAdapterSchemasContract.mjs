#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  SWITCHBOARD_ACTION_INTENT,
  SWITCHBOARD_ADAPTER_KIND,
  SWITCHBOARD_CONTROL_TRUTH,
  parseSwitchboardAdapter,
  switchboardActionIntentSchema,
  switchboardCommandAdapterSchema,
  switchboardControlSchema,
  switchboardLockedChannelSummarySchema,
  switchboardMaterialAdapterSchema,
  switchboardPeopleAdapterSchema,
  switchboardPresenceAdapterSchema,
  switchboardReferencesAdapterSchema,
  switchboardStageAdapterSchema,
  switchboardWallSummarySchema,
} from "../verseArch/channelHub/contracts/switchboardAdapterSchemas.js";
import {
  CHANNEL_HUB_SEND_RECEIPT_STATUS,
  channelHubSendIdempotencyReceiptSchema,
  channelHubSendIdempotencyRequestSchema,
} from "../verseArch/channelHub/contracts/sendIdempotencySchemas.js";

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

const timestamp = "2026-07-21T00:00:00.000Z";
const openChannelIntent = {
  type: SWITCHBOARD_ACTION_INTENT.OPEN_CHANNEL,
  target: { verseId: 41, roomId: 7, channelId: 9 },
};

const wall = {
  version: 1,
  kind: SWITCHBOARD_ADAPTER_KIND.WALL,
  verseId: 41,
  generatedAt: timestamp,
  cursor: null,
  nextCursor: null,
  rooms: [{
    id: 7,
    name: "Commons",
    channels: [{
      access: "readable",
      id: 9,
      roomId: 7,
      slug: "general",
      name: "General",
      kind: "text",
      readPolicy: "members",
      postingState: "enabled",
      latest: {
        messageId: "11111111-1111-4111-8111-111111111111",
        createdAt: timestamp,
        safeText: "Hello",
        author: { subaccountId: 12, displayName: "Rora" },
      },
      unreadCount: 2,
      presence: {
        activeCount: 1,
        members: [{ subaccountId: 12, displayName: "Rora" }],
        expiresAt: "2026-07-21T00:01:00.000Z",
      },
      mediaPreview: {
        kind: "image",
        resourceId: "22222222-2222-4222-8222-222222222222",
        safePreviewUrl: "https://example.test/signed-preview",
        mediaType: "image/png",
      },
      activityAt: timestamp,
    }],
  }],
};

console.log("Channel Hub Switchboard R2 adapter schema contract");

await test("wall summary accepts bounded R0 identity/latest/unread/presence/media/freshness", () => {
  assert.deepEqual(parseSwitchboardAdapter(wall), wall);
});

await test("readable wall lanes may omit inaccessible or absent optional projections", () => {
  const sparse = structuredClone(wall);
  const channel = sparse.rooms[0].channels[0];
  delete channel.topic;
  delete channel.latest;
  delete channel.unreadCount;
  delete channel.presence;
  delete channel.mediaPreview;
  delete channel.activityAt;
  assert.equal(switchboardWallSummarySchema.safeParse(sparse).success, true);
});

await test("locked placeholder is content-free and strict", () => {
  assert.equal(switchboardLockedChannelSummarySchema.safeParse({
    access: "locked",
    id: 9,
    roomId: 7,
  }).success, true);
  for (const leak of [
    { name: "private" },
    { topic: "secret" },
    { latest: { safeText: "secret" } },
    { presence: { activeCount: 1 } },
    { mediaPreview: { kind: "image" } },
    { unreadCount: 4 },
  ]) {
    assert.equal(switchboardLockedChannelSummarySchema.safeParse({
      access: "locked",
      id: 9,
      roomId: 7,
      ...leak,
    }).success, false);
  }
});

await test("wall summary rejects authority-bearing, raw URL, and arbitrary fields", () => {
  const authority = structuredClone(wall);
  authority.rooms[0].channels[0].permissions = { canRead: true };
  assert.equal(switchboardWallSummarySchema.safeParse(authority).success, false);
  const raw = structuredClone(wall);
  raw.rooms[0].channels[0].mediaPreview.rawUrl = "s3://private-bucket/key";
  assert.equal(switchboardWallSummarySchema.safeParse(raw).success, false);
});

await test("wall cardinality, safe text, member minis, cursors, and URLs are bounded", () => {
  assert.equal(switchboardWallSummarySchema.safeParse({ ...wall, rooms: Array(51).fill(wall.rooms[0]) }).success, false);
  const text = structuredClone(wall);
  text.rooms[0].channels[0].latest.safeText = "x".repeat(501);
  assert.equal(switchboardWallSummarySchema.safeParse(text).success, false);
  const members = structuredClone(wall);
  members.rooms[0].channels[0].presence.members = Array(13).fill({ subaccountId: 12, displayName: "Rora" });
  assert.equal(switchboardWallSummarySchema.safeParse(members).success, false);
  assert.equal(switchboardWallSummarySchema.safeParse({ ...wall, nextCursor: "x".repeat(1025) }).success, false);
  const url = structuredClone(wall);
  url.rooms[0].channels[0].mediaPreview.safePreviewUrl = "file:///private/file";
  assert.equal(switchboardWallSummarySchema.safeParse(url).success, false);
});

await test("stage schema binds messages and actions to exact positive lane IDs", () => {
  const stage = {
    version: 1,
    kind: SWITCHBOARD_ADAPTER_KIND.STAGE,
    verseId: 41,
    roomId: 7,
    channelId: 9,
    messages: [],
    controls: [{
      id: "open-channel",
      label: "Open channel",
      truth: SWITCHBOARD_CONTROL_TRUTH.REAL,
      reason: undefined,
      action: openChannelIntent,
    }],
  };
  assert.equal(switchboardStageAdapterSchema.safeParse(stage).success, true);
  assert.equal(switchboardStageAdapterSchema.safeParse({ ...stage, channelId: -1 }).success, false);
});

await test("PEOPLE keeps membership distinct from active presence", () => {
  const people = {
    version: 1,
    kind: SWITCHBOARD_ADAPTER_KIND.PEOPLE,
    verseId: 41,
    membership: {
      count: 2,
      members: [{ subaccountId: 12, displayName: "Rora", role: "member" }],
    },
    activePresence: {
      activeCount: 1,
      members: [{ subaccountId: 12, displayName: "Rora" }],
      expiresAt: "2026-07-21T00:01:00.000Z",
    },
  };
  assert.equal(switchboardPeopleAdapterSchema.safeParse(people).success, true);
  assert.equal(switchboardPeopleAdapterSchema.safeParse({
    ...people,
    activePresence: { members: people.membership.members },
  }).success, false);
});

await test("presence schema identifies the existing authorized chat_active source", () => {
  const presence = {
    version: 1,
    kind: SWITCHBOARD_ADAPTER_KIND.PRESENCE,
    verseId: 41,
    roomId: 7,
    channelId: 9,
    source: "chat_active",
    presence: { activeCount: 0, members: [], expiresAt: "2026-07-21T00:01:00.000Z" },
  };
  assert.equal(switchboardPresenceAdapterSchema.safeParse(presence).success, true);
  assert.equal(switchboardPresenceAdapterSchema.safeParse({ ...presence, source: "membership_guess" }).success, false);
});

await test("MATERIAL and REFER accept bounded safe projections without grants", () => {
  const material = {
    version: 1,
    kind: SWITCHBOARD_ADAPTER_KIND.MATERIAL,
    verseId: 41,
    roomId: 7,
    channelId: 9,
    resources: [{
      resourceId: "22222222-2222-4222-8222-222222222222",
      kind: "image",
      title: "Reference",
      safePreviewUrl: "https://example.test/signed-preview",
    }],
  };
  const references = {
    version: 1,
    kind: SWITCHBOARD_ADAPTER_KIND.REFERENCES,
    verseId: 41,
    roomId: 7,
    channelId: 9,
    references: [{
      id: "33333333-3333-4333-8333-333333333333",
      kind: "resource",
      label: "Pinned reference",
      target: { verseId: 41, roomId: 7, channelId: 9, entityId: "22222222-2222-4222-8222-222222222222" },
    }],
  };
  assert.equal(switchboardMaterialAdapterSchema.safeParse(material).success, true);
  assert.equal(switchboardReferencesAdapterSchema.safeParse(references).success, true);
  assert.equal(switchboardMaterialAdapterSchema.safeParse({ ...material, grants: ["owner"] }).success, false);
  assert.equal(switchboardReferencesAdapterSchema.safeParse({ ...references, capabilities: { pin: true } }).success, false);
});

await test("Command is a typed deep-link intent to the universal provider", () => {
  const command = {
    version: 1,
    kind: SWITCHBOARD_ADAPTER_KIND.COMMAND,
    verseId: 41,
    provider: "universal_command",
    commands: [{
      id: "resources:open-library",
      label: "Open Resources",
      intent: {
        type: SWITCHBOARD_ACTION_INTENT.OPEN_COMMAND,
        target: { verseId: 41 },
        commandId: "resources:open-library",
      },
    }],
  };
  assert.equal(switchboardCommandAdapterSchema.safeParse(command).success, true);
  assert.equal(switchboardCommandAdapterSchema.safeParse({ ...command, provider: "switchboard_shell" }).success, false);
});

await test("deferred/hidden/unavailable controls cannot carry effects", () => {
  const real = {
    id: "open-channel",
    label: "Open channel",
    truth: SWITCHBOARD_CONTROL_TRUTH.REAL,
    action: openChannelIntent,
  };
  assert.equal(switchboardControlSchema.safeParse(real).success, true);
  for (const truth of [
    SWITCHBOARD_CONTROL_TRUTH.PERMISSION_HIDDEN,
    SWITCHBOARD_CONTROL_TRUTH.UNAVAILABLE,
    SWITCHBOARD_CONTROL_TRUTH.DEFERRED,
    SWITCHBOARD_CONTROL_TRUTH.ERROR,
  ]) {
    assert.equal(switchboardControlSchema.safeParse({
      ...real,
      truth,
      reason: "Not an authoritative effect",
    }).success, false);
  }
  assert.equal(switchboardControlSchema.safeParse({
    id: "future-control",
    label: "Future control",
    truth: SWITCHBOARD_CONTROL_TRUTH.DEFERRED,
    reason: "Reserved for R5",
    action: null,
  }).success, true);
});

await test("typed action intents cannot embed permission/capability payloads", () => {
  assert.equal(switchboardActionIntentSchema.safeParse(openChannelIntent).success, true);
  assert.equal(switchboardActionIntentSchema.safeParse({
    ...openChannelIntent,
    permissions: { canWrite: true },
  }).success, false);
  assert.equal(switchboardActionIntentSchema.safeParse({
    type: SWITCHBOARD_ACTION_INTENT.OPEN_CHANNEL,
    target: { verseId: 41 },
  }).success, false);
});

await test("R4 server reservation validates stable action identity and exact-channel scope", () => {
  const request = {
    version: 1,
    actionKey: "11111111-1111-4111-8111-111111111111",
    target: { verseId: 41, roomId: 7, channelId: 9 },
    body: "hello",
    replyToMessageId: "22222222-2222-4222-8222-222222222222",
    attachments: [],
  };
  assert.equal(channelHubSendIdempotencyRequestSchema.safeParse(request).success, true);
  assert.equal(channelHubSendIdempotencyRequestSchema.safeParse({
    ...request,
    actionKey: "retry-1",
  }).success, false);
  assert.equal(channelHubSendIdempotencyRequestSchema.safeParse({
    ...request,
    target: { ...request.target, channelId: 0 },
  }).success, false);
  assert.equal(channelHubSendIdempotencyRequestSchema.safeParse({
    ...request,
    permissions: { canWrite: true },
  }).success, false);
});

await test("R4 receipt distinguishes created, duplicate-suppressed, and failed truth", () => {
  const base = {
    version: 1,
    actionKey: "11111111-1111-4111-8111-111111111111",
    messageId: "22222222-2222-4222-8222-222222222222",
    retryable: false,
  };
  assert.equal(channelHubSendIdempotencyReceiptSchema.safeParse({
    ...base,
    status: CHANNEL_HUB_SEND_RECEIPT_STATUS.CREATED,
  }).success, true);
  assert.equal(channelHubSendIdempotencyReceiptSchema.safeParse({
    ...base,
    status: CHANNEL_HUB_SEND_RECEIPT_STATUS.DUPLICATE,
  }).success, true);
  assert.equal(channelHubSendIdempotencyReceiptSchema.safeParse({
    ...base,
    status: CHANNEL_HUB_SEND_RECEIPT_STATUS.FAILED,
    messageId: null,
    retryable: true,
  }).success, true);
  assert.equal(channelHubSendIdempotencyReceiptSchema.safeParse({
    ...base,
    status: CHANNEL_HUB_SEND_RECEIPT_STATUS.DUPLICATE,
    messageId: null,
  }).success, false);
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`Failures: ${failures.join(", ")}`);
  process.exit(1);
}
