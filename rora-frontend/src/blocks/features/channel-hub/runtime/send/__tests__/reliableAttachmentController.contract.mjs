#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  ATTACHMENT_STAGE_PHASE,
  RELIABLE_SEND_PHASE,
  createReliableSendController,
} from "../reliableSendController.js";
import {
  ReliableSendTransportError,
  createReliableSendTransport,
} from "../reliableSendTransport.js";

let passed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed += 1; }
  catch (error) { failures.push(`${name}: ${error?.stack || error}`); }
}

const ACTION_A = "11111111-1111-4111-8111-111111111111";
const ACTION_B = "22222222-2222-4222-8222-222222222222";
const STAGE_A = "33333333-3333-4333-8333-333333333333";
const STAGE_B = "44444444-4444-4444-8444-444444444444";
const MESSAGE = "55555555-5555-4555-8555-555555555555";
const BINDING = "66666666-6666-4666-8666-666666666666";
const SCOPE = { accountId: 5, verseId: 41, roomId: 7, channelId: 9 };
const FILE = { name: "proof.png", type: "image/png", size: 8 };

function stageReceipt(input, { stageId = STAGE_A, replayed = false } = {}) {
  return {
    version: 1,
    stageId,
    actionKey: input.actionKey,
    target: { ...input.target },
    ordinal: 0,
    attachment: { name: "proof.png", mediaClass: "image", mimeType: "image/png", sizeBytes: 8 },
    status: "verified",
    expiresAt: "2026-07-23T12:00:00.000Z",
    replayed,
  };
}

function sendReceipt(action, { replayed = false } = {}) {
  return {
    version: 1,
    actionKey: action.actionKey,
    status: replayed ? "duplicate" : "created",
    messageId: MESSAGE,
    createdAt: "2026-07-22T12:00:00.000Z",
    replayed,
    retryable: false,
    target: { ...action.target },
    attachments: [{
      id: BINDING,
      stageId: action.attachments[0].clientAttachmentId,
      ordinal: 0,
      name: "proof.png",
      mediaClass: "image",
      mimeType: "image/png",
      sizeBytes: 8,
    }],
  };
}

function harness({ stage, send, uuids = [ACTION_A, ACTION_B] } = {}) {
  const stageCalls = [];
  const sendCalls = [];
  const queue = [...uuids];
  const controller = createReliableSendController({
    uuidGenerator: () => queue.shift(),
    transport: {
      async stageAttachment(input, options) {
        stageCalls.push({ input, options });
        if (stage) return stage(input, options, stageCalls.length);
        options.onProgress?.(0.5);
        options.onProgress?.(0.99);
        return stageReceipt(input);
      },
      async send(action, options) {
        sendCalls.push({ action, options });
        return send ? send(action, options, sendCalls.length) : sendReceipt(action);
      },
    },
  });
  controller.bindScope(SCOPE, { isOnline: true, canWrite: true });
  return { controller, stageCalls, sendCalls };
}

await test("selection creates the action identity before upload and exposes only safe verified metadata", async () => {
  const { controller, stageCalls } = harness();
  const receipt = await controller.selectAttachments([FILE]);
  assert.equal(stageCalls[0].input.actionKey, ACTION_A);
  assert.equal(receipt.stageId, STAGE_A);
  const attachment = controller.getViewModel().draft.attachments[0];
  assert.equal(attachment.phase, ATTACHMENT_STAGE_PHASE.READY);
  assert.equal(attachment.progress, 1);
  assert.equal(attachment.stageId, STAGE_A);
  assert.equal(JSON.stringify(attachment).includes("objectKey"), false);
});

await test("attachment-only send reuses the staging action and commits the verified stage atomically", async () => {
  const { controller, sendCalls } = harness();
  await controller.selectAttachments([FILE]);
  const receipt = await controller.send();
  assert.equal(sendCalls.length, 1);
  assert.equal(sendCalls[0].action.actionKey, ACTION_A);
  assert.equal(sendCalls[0].action.body, "");
  assert.equal(sendCalls[0].action.attachments[0].clientAttachmentId, STAGE_A);
  assert.equal(receipt.attachments[0].stageId, STAGE_A);
  assert.equal(controller.getViewModel().draft.attachments[0].phase, ATTACHMENT_STAGE_PHASE.COMMITTED);
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.RECONCILING);
});

await test("retryable staging failure retains one in-memory File and reuses the exact action identity", async () => {
  const { controller, stageCalls } = harness({
    stage: async (input, _options, attempt) => {
      if (attempt === 1) throw new ReliableSendTransportError("attachment_network_ambiguous", { retryable: true, ambiguous: true });
      return stageReceipt(input, { replayed: true });
    },
  });
  await controller.selectAttachments([FILE]);
  assert.equal(controller.getViewModel().draft.attachments[0].phase, ATTACHMENT_STAGE_PHASE.RETRYABLE_FAILURE);
  await controller.retryAttachment();
  assert.equal(stageCalls.length, 2);
  assert.equal(stageCalls[0].input.actionKey, stageCalls[1].input.actionKey);
  assert.equal(controller.getViewModel().draft.attachments[0].phase, ATTACHMENT_STAGE_PHASE.READY);
});

await test("replace abandons the prior object for expiry cleanup and gives the new file a new identity", async () => {
  let releaseFirst;
  const first = new Promise((resolve) => { releaseFirst = resolve; });
  const { controller, stageCalls } = harness({
    stage: async (input, _options, attempt) => {
      if (attempt === 1) return first;
      return stageReceipt(input, { stageId: STAGE_B });
    },
  });
  const pending = controller.selectAttachments([FILE]);
  await Promise.resolve();
  const replacement = { name: "replacement.png", type: "image/png", size: 8 };
  await controller.selectAttachments([replacement]);
  assert.equal(stageCalls[0].input.actionKey, ACTION_A);
  assert.equal(stageCalls[1].input.actionKey, ACTION_B);
  releaseFirst(stageReceipt(stageCalls[0].input));
  await pending;
  assert.equal(controller.getViewModel().draft.attachments[0].stageId, STAGE_B);
});

await test("remove, account change, and dispose abort local work without claiming remote rollback", async () => {
  let capturedSignal;
  const gate = new Promise(() => {});
  const { controller } = harness({
    stage: async (_input, options) => { capturedSignal = options.signal; return gate; },
  });
  void controller.selectAttachments([FILE]);
  await Promise.resolve();
  controller.removeAttachment();
  assert.equal(capturedSignal.aborted, true);
  assert.deepEqual(controller.getViewModel().draft.attachments, []);
  controller.bindScope({ ...SCOPE, accountId: 6 }, { isOnline: true, canWrite: true });
  assert.deepEqual(controller.getViewModel().draft.attachments, []);
  controller.dispose();
});

await test("client validation bounds one file, supported types, and 50,000,000 bytes before retaining bytes", async () => {
  const { controller } = harness();
  await assert.rejects(controller.selectAttachments([FILE, FILE]), (error) => error.code === "attachment_count_invalid");
  await assert.rejects(controller.selectAttachments([{ name: "bad.exe", type: "application/octet-stream", size: 4 }]), (error) => error.code === "attachment_type_unsupported");
  await controller.selectAttachments([{ name: "limit.png", type: "image/png", size: 50_000_000 }]);
  await assert.rejects(controller.selectAttachments([{ name: "huge.png", type: "image/png", size: 50_000_001 }]), (error) => error.code === "attachment_too_large");
});

await test("browser transport stages multipart and accepts the locked one-attachment send shape", async () => {
  const posts = [];
  class FakeFormData {
    constructor() { this.values = []; }
    append(...args) { this.values.push(args); }
  }
  const input = { actionKey: ACTION_A, target: { verseId: 41, roomId: 7, channelId: 9 }, ordinal: 0, file: FILE };
  const action = {
    version: 1, actionKey: ACTION_A, target: { ...input.target }, body: "", replyToMessageId: null,
    attachments: [{ clientAttachmentId: STAGE_A, name: "proof.png", mediaType: "image/png" }],
  };
  const transport = createReliableSendTransport({
    formDataFactory: () => new FakeFormData(),
    client: { async post(url, body, options) {
      posts.push({ url, body, options });
      if (url.endsWith("/attachments/stage")) return { status: 200, data: stageReceipt(input) };
      return { status: 200, data: sendReceipt(action) };
    } },
  });
  const staged = await transport.stageAttachment(input);
  const sent = await transport.send(action);
  assert.equal(posts[0].url, "/verses/41/channel-hub/attachments/stage");
  assert.equal(posts[0].body.values.find(([key]) => key === "attachment")[1], FILE);
  assert.equal(staged.stageId, STAGE_A);
  assert.equal(sent.attachments[0].id, BINDING);
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exitCode = 1;
}
