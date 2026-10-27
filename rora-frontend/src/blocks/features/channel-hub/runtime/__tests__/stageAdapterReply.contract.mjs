#!/usr/bin/env node

// Stage 2 (owner, 24 Oct): every Channel Hub message can be replied to, and a
// reply names what it answers. The stage carries the reply target from the
// shared chat runtime and names it from the message itself when it is in view.

import assert from "node:assert/strict";
import { mapChatRuntimeToStage } from "../stageAdapter.js";

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed += 1; } catch (error) { failures.push(`${name}: ${error?.stack || error}`); }
}

const PARENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHOTO = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const REPLY = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const GONE = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const ATT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const at = new Date("2026-10-24T10:00:00Z").toISOString();
const scope = { verseId: 5, roomId: 6, channelId: 7 };
const stageOf = (messages) => mapChatRuntimeToStage({ sourceKey: "5:6:7", status: "ready", messages }, scope);

test("a reply to a message in view is named by that message", () => {
  const stage = stageOf([
    { id: PARENT, content: "first words", createdAt: at, senderSubAccId: 3, displayName: "Ann" },
    { id: REPLY, content: "answer", createdAt: at, senderSubAccId: 4, displayName: "Bo", replyToId: PARENT, replyToName: "x", replyToSnippet: "y" },
  ]);
  assert.deepEqual(stage.messages[1].replyTo, { messageId: PARENT, name: "Ann", snippet: "first words" });
  assert.equal("replyTo" in stage.messages[0], false);
});

test("a reply to a picture says Photo", () => {
  const stage = stageOf([
    { id: PHOTO, content: "", createdAt: at, senderSubAccId: 3, displayName: "Ann",
      attachments: [{ id: ATT, name: "a.png", mimeType: "image/png", mediaClass: "image", sizeBytes: 9, access: { available: true } }] },
    { id: REPLY, content: "nice", createdAt: at, senderSubAccId: 4, displayName: "Bo", replyToId: PHOTO },
  ]);
  assert.deepEqual(stage.messages[1].replyTo, { messageId: PHOTO, name: "Ann", snippet: "Photo" });
});

test("a reply to a message out of view keeps the runtime's bounded names", () => {
  const stage = stageOf([
    { id: REPLY, content: "later", createdAt: at, senderSubAccId: 4, displayName: "Bo", replyToId: GONE, replyToName: "Message", replyToSnippet: "Reply" },
  ]);
  assert.deepEqual(stage.messages[0].replyTo, { messageId: GONE, name: "Message", snippet: "Reply" });
});

test("an invalid reply target is dropped", () => {
  const stage = stageOf([
    { id: REPLY, content: "x", createdAt: at, senderSubAccId: 4, displayName: "Bo", replyToId: "not an id" },
  ]);
  assert.equal("replyTo" in stage.messages[0], false);
});

if (failures.length) {
  console.error(failures.join("\n\n"));
  process.exit(1);
}
console.log(`Channel Hub stage replies — ${passed}/${passed} passed`);
