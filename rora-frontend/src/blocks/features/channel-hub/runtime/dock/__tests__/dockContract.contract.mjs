#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  DockContractError,
  parseDockProjection,
} from "../dockContract.js";

const UUID = "00000000-0000-4000-8000-000000000001";
const AT = "2026-07-23T18:00:00.000Z";

function payload() {
  return {
    version: 1,
    kind: "dock",
    verseId: 41,
    roomId: 501,
    channelId: 601,
    generatedAt: AT,
    channel: {
      name: "questions",
      kind: "talk",
      topic: "Ask and answer.",
      readPolicy: "members",
      postingState: "enabled",
    },
    unreadCount: 4,
    presence: {
      activeCount: 1,
      members: [{ subaccountId: 7001, displayName: "Member" }],
      expiresAt: "2026-07-23T18:01:00.000Z",
    },
    activity: [{
      messageId: UUID,
      createdAt: AT,
      state: "visible",
      safeText: "Bounded message.",
      author: { subaccountId: 7001, displayName: "Member" },
      attachments: [{
        id: "00000000-0000-4000-8000-000000000002",
        name: "notes.pdf",
        mediaClass: "document",
        mimeType: "application/pdf",
        sizeBytes: 42_000,
        access: { available: true },
      }],
    }, {
      messageId: "00000000-0000-4000-8000-000000000003",
      createdAt: "2026-07-23T17:59:00.000Z",
      state: "removed",
    }],
  };
}

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}: ${error?.stack || error}`);
  }
}

test("strict parser clones one safe bounded projection", () => {
  const input = payload();
  const parsed = parseDockProjection(input, {
    verseId: 41,
    roomId: 501,
    channelId: 601,
  });
  assert.deepEqual(parsed, input);
  assert.notEqual(parsed, input);
  assert.notEqual(parsed.activity[0], input.activity[0]);
});

test("scope mismatch and unknown fields fail closed", () => {
  for (const input of [
    { ...payload(), verseId: 42 },
    { ...payload(), storagePath: "private/object" },
    { ...payload(), activity: [{ ...payload().activity[0], rawUserId: 9 }] },
    { ...payload(), channel: { ...payload().channel, permissions: ["read"] } },
  ]) {
    assert.throws(
      () => parseDockProjection(input, { verseId: 41, roomId: 501, channelId: 601 }),
      DockContractError,
    );
  }
});

test("removed rows are structurally content-free", () => {
  const input = payload();
  input.activity = [{
    messageId: UUID,
    createdAt: AT,
    state: "removed",
    safeText: "secret",
  }];
  assert.throws(() => parseDockProjection(input), DockContractError);
});

test("activity, attachments, member minis, text, and counts remain bounded", () => {
  const tooManyRows = payload();
  tooManyRows.activity = Array.from({ length: 17 }, () => payload().activity[0]);
  const tooManyAttachments = payload();
  tooManyAttachments.activity[0].attachments = Array.from(
    { length: 5 },
    () => payload().activity[0].attachments[0],
  );
  const tooManyMembers = payload();
  tooManyMembers.presence.members = Array.from(
    { length: 13 },
    () => ({ subaccountId: 7001, displayName: "Member" }),
  );
  for (const input of [tooManyRows, tooManyAttachments, tooManyMembers]) {
    assert.throws(() => parseDockProjection(input), DockContractError);
  }
});

test("attachment access is metadata-only and must be available", () => {
  const input = payload();
  input.activity[0].attachments[0].access.available = false;
  assert.throws(() => parseDockProjection(input), DockContractError);
  const leak = payload();
  leak.activity[0].attachments[0].url = "https://private.invalid";
  assert.throws(() => parseDockProjection(leak), DockContractError);
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
