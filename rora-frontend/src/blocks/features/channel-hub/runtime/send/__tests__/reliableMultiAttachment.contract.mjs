#!/usr/bin/env node
// Up to five attachments in one Channel Hub message (owner, 24 Oct; contract
// docs/reports/verse-batch6/stage2/contract-channel-hub-multi-attachment.md).
// The controller is driven at a limit of five through its own option; the
// released limit (one, until the server takes five) still guards the action
// builder that the transport uses.

import assert from "node:assert/strict";
import {
  ATTACHMENT_STAGE_PHASE,
  createReliableSendController,
} from "../reliableSendController.js";
import {
  HUB_MAX_ATTACHMENTS,
  HUB_MAX_STAGE_ORDINAL,
  createHubSendAction,
  validateHubReliableSendReceipt,
} from "../../../contracts/sendRetryContract.js";

let passed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed += 1; }
  catch (error) { failures.push(`${name}: ${error?.stack || error}`); }
}

const SCOPE = { accountId: 5, verseId: 41, roomId: 7, channelId: 9 };
const MESSAGE = "55555555-5555-4555-8555-555555555555";
const file = (name, type = "image/png") => ({ name, type, size: 8 });

function harness({ limit = 5 } = {}) {
  const stageCalls = [];
  const sendCalls = [];
  const controller = createReliableSendController({
    attachmentLimit: limit,
    uuidGenerator: () => globalThis.crypto.randomUUID(),
    transport: {
      async stageAttachment(input) {
        stageCalls.push(input);
        return {
          version: 1,
          stageId: globalThis.crypto.randomUUID(),
          actionKey: input.actionKey,
          target: { ...input.target },
          ordinal: input.ordinal,
          attachment: { name: input.file.name, mediaClass: "image", mimeType: input.file.type, sizeBytes: 8 },
          status: "verified",
          expiresAt: "2026-12-01T00:00:00.000Z",
          replayed: false,
        };
      },
      async send(action) {
        sendCalls.push(action);
        return {
          version: 1, actionKey: action.actionKey, status: "created", messageId: MESSAGE,
          createdAt: "2026-10-24T00:00:00.000Z", replayed: false, retryable: false, target: { ...action.target },
          attachments: action.attachments.map((item, ordinal) => ({
            id: globalThis.crypto.randomUUID(), stageId: item.clientAttachmentId, ordinal,
            name: item.name, mediaClass: "image", mimeType: item.mediaType, sizeBytes: 8,
          })),
        };
      },
    },
  });
  controller.bindScope(SCOPE, { isOnline: true, canWrite: true });
  return { controller, stageCalls, sendCalls };
}

await test("the release holds one attachment per message until the server takes five", () => {
  assert.equal(HUB_MAX_ATTACHMENTS, 1);
  assert.equal(HUB_MAX_STAGE_ORDINAL, 0);
  const base = { actionKey: globalThis.crypto.randomUUID(), verseId: 41, roomId: 7, channelId: 9, body: "" };
  const two = [globalThis.crypto.randomUUID(), globalThis.crypto.randomUUID()].map((id) => ({ clientAttachmentId: id, name: "a.png", mediaType: "image/png" }));
  assert.throws(() => createHubSendAction({ ...base, attachments: two }), { code: "send_action_invalid" });
  assert.equal(createHubSendAction({ ...base, attachments: two, maxAttachments: 5 }).attachments.length, 2);
  assert.throws(() => createHubSendAction({ ...base, attachments: [two[0], two[0]], maxAttachments: 5 }), { code: "send_action_invalid" });
});

await test("several picks share one send identity, each in its own slot, staged in order", async () => {
  const { controller, stageCalls } = harness();
  await controller.selectAttachments([file("a.png"), file("b.png"), file("c.png")]);
  assert.deepEqual(stageCalls.map((call) => call.ordinal), [0, 1, 2]);
  assert.equal(new Set(stageCalls.map((call) => call.actionKey)).size, 1);
  const shown = controller.getViewModel().draft.attachments;
  assert.deepEqual(shown.map((item) => item.name), ["a.png", "b.png", "c.png"]);
  assert.ok(shown.every((item) => item.phase === ATTACHMENT_STAGE_PHASE.READY && item.id));
  assert.equal(controller.getViewModel().attachmentLimit, 5);
  assert.equal(controller.getViewModel().canSubmit, true);
});

await test("a later pick adds to the draft and never reuses a removed file's slot", async () => {
  const { controller, stageCalls } = harness();
  await controller.selectAttachments([file("a.png"), file("b.png")]);
  const second = controller.getViewModel().draft.attachments[1];
  controller.removeAttachment(second.id);
  assert.deepEqual(controller.getViewModel().draft.attachments.map((item) => item.name), ["a.png"]);
  await controller.selectAttachments([file("c.png")]);
  assert.deepEqual(stageCalls.map((call) => call.ordinal), [0, 1, 2]);
  assert.equal(new Set(stageCalls.map((call) => call.actionKey)).size, 1);
  assert.deepEqual(controller.getViewModel().draft.attachments.map((item) => item.name), ["a.png", "c.png"]);
});

await test("no more than five, and the picker says so once full", async () => {
  const { controller } = harness();
  await controller.selectAttachments([file("1.png"), file("2.png"), file("3.png"), file("4.png")]);
  await assert.rejects(controller.selectAttachments([file("5.png"), file("6.png")]), { code: "attachment_count_invalid" });
  await controller.selectAttachments([file("5.png")]);
  const vm = controller.getViewModel();
  assert.equal(vm.draft.attachments.length, 5);
  assert.equal(vm.attachControl.truth, "honestly_unavailable");
  assert.equal(vm.attachControl.reason, "Up to 5 attachments per message.");
});

await test("one message carries every attachment in order and marks each sent", async () => {
  const { controller, sendCalls } = harness();
  await controller.selectAttachments([file("a.png"), file("b.png")]);
  controller.setDraftText("two pictures");
  const staged = controller.getViewModel().draft.attachments.map((item) => item.stageId);
  const receipt = await controller.send();
  assert.equal(sendCalls.length, 1);
  assert.deepEqual(sendCalls[0].attachments.map((item) => item.clientAttachmentId), staged);
  assert.equal(sendCalls[0].actionKey, receipt.actionKey);
  assert.ok(controller.getViewModel().draft.attachments.every((item) => item.phase === ATTACHMENT_STAGE_PHASE.COMMITTED));
  assert.equal(validateHubReliableSendReceipt({ ...receipt, attachments: receipt.attachments.slice(0, 1) }).ok, true);
  assert.equal(validateHubReliableSendReceipt(receipt).ok, false, "two in one receipt stay invalid until released");
});

await test("after a send, the next pick starts a new message", async () => {
  const { controller, stageCalls } = harness();
  await controller.selectAttachments([file("a.png")]);
  await controller.send();
  controller.observeCanonicalStage({ verseId: 41, roomId: 7, channelId: 9, messageIds: [MESSAGE] });
  await controller.selectAttachments([file("b.png")]);
  assert.notEqual(stageCalls[0].actionKey, stageCalls[1].actionKey);
  assert.deepEqual(stageCalls.map((call) => call.ordinal), [0, 0]);
  assert.deepEqual(controller.getViewModel().draft.attachments.map((item) => item.name), ["b.png"]);
});

await test("a sent picture leaves the composer: its local preview is released at commit", async () => {
  const { controller } = harness({ limit: 1 });
  await controller.selectAttachments([new File([new Uint8Array(8)], "a.png", { type: "image/png" })]);
  const picked = controller.getViewModel().draft.attachments[0];
  assert.match(picked.previewUrl, /^blob:/);
  await controller.send();
  const sent = controller.getViewModel().draft.attachments[0];
  assert.equal(sent.phase, ATTACHMENT_STAGE_PHASE.COMMITTED);
  assert.equal(sent.previewUrl, null);
});

await test("with one allowed, a new pick still replaces the draft's attachment", async () => {
  const { controller, stageCalls } = harness({ limit: 1 });
  await controller.selectAttachments([file("a.png")]);
  await controller.selectAttachments([file("b.png")]);
  assert.notEqual(stageCalls[0].actionKey, stageCalls[1].actionKey);
  assert.deepEqual(stageCalls.map((call) => call.ordinal), [0, 0]);
  assert.deepEqual(controller.getViewModel().draft.attachments.map((item) => item.name), ["b.png"]);
  await assert.rejects(controller.selectAttachments([file("c.png"), file("d.png")]), { code: "attachment_count_invalid" });
});

if (failures.length) {
  console.error(failures.join("\n\n"));
  process.exit(1);
}
console.log(`Channel Hub multi-attachment controller — ${passed}/${passed} passed`);
