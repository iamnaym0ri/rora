import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  verseChatMessageDeleteSchema,
  verseChatMessageEditSchema,
  verseDmMessageDeleteSchema,
  verseDmMessageEditSchema,
} from "../verseArch/schemas/verseMessageMutationSchema.js";
import { mapChatRuntimeToStage } from "../../rora-frontend/src/blocks/features/channel-hub/runtime/stageAdapter.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (relative) => fs.readFileSync(path.join(repoRoot, relative), "utf8");
let passed = 0;
const failures = [];

function check(name, run) {
  try {
    run();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failures.push(`${name}: ${error?.stack || error}`);
    process.stderr.write(`  ✗ ${name}\n`);
  }
}

const verseController = read("backend-logic/verseArch/verseController.js");
const verseService = read("backend-logic/verseArch/verseService.js");
const verseModel = read("backend-logic/verseArch/verseModel.js");
const readerRoutes = read("backend-logic/verseArch/recipes/readerRoutes.js");
const readerService = read("backend-logic/verseArch/recipes/readerRuntimeService.js");
const showcaseRoutes = read("backend-logic/verseArch/recipes/showcaseRoutes.js");
const showcaseService = read("backend-logic/verseArch/recipes/showcaseRuntimeService.js");
const chatBlock = read("rora-frontend/src/blocks/features/chatBlock.jsx");
const phoneMessages = read("rora-frontend/src/verses/aestheticPhone/AestheticPhoneMessages.jsx");
const switchboardList = read("rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardMessageList.jsx");
const readerRuntime = read("rora-frontend/src/blocks/features/reader/useReaderRuntime.js");
const showcaseRuntime = read("rora-frontend/src/blocks/features/showcase/useShowcaseRuntime.js");

check("message mutation schemas close their request bodies and preserve recipe bounds", () => {
  const dm = { verseType: "reader", verseId: 41, threadId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
  assert.equal(verseDmMessageDeleteSchema.safeParse(dm).success, true);
  assert.equal(verseDmMessageEditSchema.safeParse({ ...dm, content: "edited" }).success, true);
  assert.equal(verseDmMessageEditSchema.safeParse({ ...dm, content: "x".repeat(5001) }).success, false);
  assert.equal(verseDmMessageDeleteSchema.safeParse({ ...dm, actorSubaccountId: 7 }).success, false);

  const chat = { verseType: "channel_hub", verseId: 41, room_id: 5, channel_id: 9 };
  assert.equal(verseChatMessageDeleteSchema.safeParse(chat).success, true);
  assert.equal(verseChatMessageEditSchema.safeParse({ ...chat, content: "edited" }).success, true);
  assert.equal(verseChatMessageEditSchema.safeParse({ ...chat, content: "x".repeat(2001) }).success, false);
  assert.equal(verseChatMessageEditSchema.safeParse({ ...chat, content: "edited", senderSubAccId: 99 }).success, false);
});

check("shared message routes authenticate, rate-limit and use typed validation", () => {
  for (const marker of [
    'router.patch("/dm/messages/:messageId"',
    'router.delete("/dm/messages/:messageId"',
    'router.patch("/chat/messages/:messageId"',
    'router.delete("/chat/messages/:messageId"',
  ]) assert.ok(verseController.includes(marker), marker);
  assert.match(verseController, /rateLimit\("vdm-mutate", 60, 30\)/);
  assert.match(verseController, /rateLimit\("vchat-mutate", 60, 30\)/);
  assert.match(verseController, /validate\(verseDmMessageEditSchema\)/);
  assert.match(verseController, /validate\(verseChatMessageDeleteSchema\)/);
});

check("message mutations prove membership/lane plus exact sender and use atomic RPCs", () => {
  const dm = verseService.slice(verseService.indexOf("async function mutateDmMessage"), verseService.indexOf("export async function markDmThreadRead"));
  assert.match(dm, /isSubAccMemberOfThread/);
  assert.match(dm, /existing\.sender_subaccount_id/);
  assert.match(dm, /mutateOwnedDmMessage/);
  const chat = verseService.slice(verseService.indexOf("async function resolveOwnedChatMutationTarget"), verseService.indexOf("export async function heartbeatChatPresence"));
  assert.match(chat, /resolveAuthorizedPresenceLane/);
  assert.match(chat, /existing\.sender_subaccount_id/);
  assert.match(chat, /mutateOwnedVerseChatMessage/);
  assert.match(verseModel, /mutate_owned_dm_message_v1/);
  assert.match(verseModel, /mutate_owned_verse_chat_message_v1/);
  assert.match(verseService, /CONTENT_CHANGE\.UPDATED/);
  assert.match(verseService, /CONTENT_CHANGE\.REMOVED/);
});

check("every live message renderer exposes sender-owned edit/delete and an appended edit mark", () => {
  for (const source of [chatBlock, phoneMessages, switchboardList]) {
    assert.match(source, /editMessage|saveMessageEdit|saveEdit/);
    assert.match(source, /deleteMessage|removeMessage|confirmDelete/);
    assert.match(source, /\(edited\)/);
    assert.match(source, /<MessageRow/);
    assert.match(source, /canDelete=/);
    assert.match(source, /onConfirmDelete=/);
  }
  const row = read("rora-frontend/src/components/threadActions/MessageRow.jsx");
  const actions = read("rora-frontend/src/components/threadActions/ThreadMessageActions.jsx");
  assert.match(row, /<ThreadMessageActions \{\.\.\.actionProps\}/);
  assert.match(actions, /canDelete \?/);
  assert.match(actions, /onConfirmDelete/);
  assert.match(actions, /Trash2/);
  assert.match(chatBlock, /!m\.attachments\?\.length/);
  assert.match(phoneMessages, /!m\.attachments\?\.length/);
  assert.match(switchboardList, /m\.safeText && !m\.attachment/);
});

check("Channel Hub projection carries edit state and exact actor ownership", () => {
  const createdAt = "2026-08-26T10:00:00.000Z";
  const editedAt = "2026-08-26T10:01:00.000Z";
  const stage = mapChatRuntimeToStage({
    sourceKey: "41:5:9",
    status: "ready",
    messages: [{
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      content: "edited",
      createdAt,
      editedAt,
      senderSubAccId: 77,
      displayName: "Rora",
    }],
  }, { verseId: 41, roomId: 5, channelId: 9, actorSubaccountId: 77 });
  assert.equal(stage.messages[0].editedAt, editedAt);
  assert.equal(stage.messages[0].isOwn, true);
});

check("Reader permanent delete is owner-only, CAS-bound, cleaned and confirmed in its own UI", () => {
  assert.match(readerRoutes, /router\.delete\("\/:id\/reader\/works\/:workId"/);
  const source = readerService.slice(readerService.indexOf("export async function deleteReaderWork"));
  assert.match(source, /requireOwner: true/);
  assert.match(source, /existing\.updated_at/);
  assert.match(source, /\.eq\("updated_at", expected\)/);
  assert.match(source, /saved_content/);
  assert.match(source, /verse_chat_presence/);
  assert.match(source, /reader\.work_deleted/);
  assert.match(readerRuntime, /Delete permanently/);
  assert.match(readerRuntime, /expectedUpdatedAt: work\.updatedAt/);
});

check("Showcase permanent delete is owner-only, CAS-bound, releases media and is confirmed in its own UI", () => {
  assert.match(showcaseRoutes, /router\.delete\("\/:id\/showcase\/works\/:workId"/);
  const source = showcaseService.slice(showcaseService.indexOf("export async function deleteShowcaseWork"), showcaseService.indexOf("\/\/ ── Share"));
  assert.match(source, /requireOwner: true/);
  assert.match(source, /existing\.updated_at/);
  assert.match(source, /\.eq\("updated_at", expected\)/);
  assert.match(source, /bindWorkImage\(context, null, coverResourceId\)/);
  assert.match(source, /showcase\.work_deleted/);
  assert.match(showcaseRuntime, /expectedUpdatedAt: work\.updatedAt/);
  assert.match(showcaseRuntime, /deleteWork/);
});

process.stdout.write(`Recipe content CRUD contract — ${passed}/${passed + failures.length} passed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
