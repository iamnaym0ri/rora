#!/usr/bin/env node

// Phase 4A-R4B §9.4 — canonical committed-attachment surfacing in the stage
// adapter. Proves the stage projects ONLY a sanctioned committed descriptor
// (UUID id + available access), maps it to a safe display shape, and never
// leaks a URL/object key/hash/stageId or a legacy media URL.

import assert from "node:assert/strict";
import { mapChatRuntimeToStage } from "../stageAdapter.js";

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed += 1; } catch (error) { failures.push(`${name}: ${error?.stack || error}`); }
}

const MSG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ATT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const STAGE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function runtime(messages) {
  return { sourceKey: "5:6:7", status: "ready", messages };
}
const scope = { verseId: 5, roomId: 6, channelId: 7 };

test("a committed descriptor with UUID id + available access is surfaced safely", () => {
  const stage = mapChatRuntimeToStage(runtime([{
    id: MSG, content: "see file", createdAt: new Date().toISOString(), senderSubAccId: 3, displayName: "Ann",
    attachments: [{ id: ATT, stageId: STAGE, name: "report.pdf", mediaClass: "document", mimeType: "application/pdf", sizeBytes: 12345, url: null, access: { available: true } }],
  }]), scope);
  const msg = stage.messages[0];
  assert.ok(msg.attachment, "attachment surfaced");
  assert.equal(msg.attachment.attachmentId, ATT);
  assert.equal(msg.attachment.name, "report.pdf");
  assert.equal(msg.attachment.mediaClass, "document");
  const serialized = JSON.stringify(msg.attachment);
  assert.equal(serialized.includes(STAGE), false, "stageId never leaks");
  assert.equal(serialized.includes("access"), false, "access flag not re-exposed");
});

test("an attachment without available access is NOT surfaced", () => {
  const stage = mapChatRuntimeToStage(runtime([{
    id: MSG, content: "x", createdAt: new Date().toISOString(), senderSubAccId: 3, displayName: "Ann",
    attachments: [{ id: ATT, name: "report.pdf", mediaClass: "document", mimeType: "application/pdf", sizeBytes: 10, access: { available: false } }],
  }]), scope);
  assert.equal(stage.messages[0].attachment, undefined);
});

test("a legacy media attachment (no UUID id, only a url) is NOT surfaced", () => {
  const stage = mapChatRuntimeToStage(runtime([{
    id: MSG, content: "x", createdAt: new Date().toISOString(), senderSubAccId: 3, displayName: "Ann",
    attachments: [{ name: "photo.jpg", type: "image/jpeg", url: "https://legacy.example/private/photo.jpg" }],
  }]), scope);
  const stageMsg = stage.messages[0];
  assert.equal(stageMsg.attachment, undefined);
  assert.equal(JSON.stringify(stageMsg).includes("legacy.example"), false, "legacy URL never enters the stage");
});

test("a historical HTTPS profile picture reaches the stage as a bounded avatar descriptor", () => {
  const stage = mapChatRuntimeToStage(runtime([{
    id: MSG,
    content: "hello",
    createdAt: new Date().toISOString(),
    senderSubAccId: 3,
    displayName: "Ann",
    pfp: "https://media.example.invalid/avatar.png",
  }]), scope);
  assert.deepEqual(Object.keys(stage.messages[0].author.avatar).sort(), ["mediaRef", "rendition", "src"]);
  assert.match(stage.messages[0].author.avatar.mediaRef, /^[0-9a-f]{16}$/);
  assert.equal(stage.messages[0].author.avatar.rendition, "avatar.sq");
  assert.equal(stage.messages[0].author.avatar.src, "https://media.example.invalid/avatar.png");
});

test("a managed profile picture becomes only the authenticated rendition gate", () => {
  const resourceId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const stage = mapChatRuntimeToStage(runtime([{
    id: MSG,
    content: "hello",
    createdAt: new Date().toISOString(),
    senderSubAccId: 3,
    displayName: "Ann",
    pfp: {
      resourceId,
      renditionKey: "avatar.sq",
      focalPoint: { x: 0.25, y: 0.75 },
      storagePath: "must/not/leak",
    },
  }]), scope);
  assert.deepEqual(stage.messages[0].author.avatar, {
    resourceId,
    renditionKey: "avatar.sq",
    src: `/verses/5/resources/${resourceId}/renditions/avatar.sq`,
    focalPoint: { x: 0.25, y: 0.75 },
  });
  assert.equal(JSON.stringify(stage).includes("storagePath"), false);
});

test("unsafe or capability-shaped historical profile URLs remain initials", () => {
  for (const pfp of [
    "http://media.example.invalid/avatar.png",
    "https://user:secret@media.example.invalid/avatar.png",
    "https://media.example.invalid/avatar.png?token=secret",
    "//media.example.invalid/avatar.png",
    "javascript:alert(1)",
  ]) {
    const stage = mapChatRuntimeToStage(runtime([{
      id: MSG,
      content: "hello",
      createdAt: new Date().toISOString(),
      senderSubAccId: 3,
      displayName: "Ann",
      pfp,
    }]), scope);
    assert.equal(stage.messages[0].author.avatar, undefined, pfp);
    assert.equal(JSON.stringify(stage).includes("secret"), false, pfp);
  }
});

test("edited state and exact actor ownership survive the stage projection", () => {
  const editedAt = "2026-08-26T10:01:00.000Z";
  const stage = mapChatRuntimeToStage(runtime([{
    id: MSG,
    content: "edited copy",
    createdAt: "2026-08-26T10:00:00.000Z",
    editedAt,
    senderSubAccId: 3,
    displayName: "Ann",
  }]), { ...scope, actorSubaccountId: 3 });
  assert.equal(stage.messages[0].editedAt, editedAt);
  assert.equal(stage.messages[0].isOwn, true);
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
