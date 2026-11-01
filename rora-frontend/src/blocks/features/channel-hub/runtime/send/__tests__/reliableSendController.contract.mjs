#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  RELIABLE_SEND_PHASE,
  createReliableSendController,
} from "../reliableSendController.js";
import {
  ReliableSendTransportError,
  __test as transportTest,
  createReliableSendTransport,
} from "../reliableSendTransport.js";
import { createScopedDraftMemory } from "../scopedDraftMemory.js";

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}: ${error?.stack || error}`);
  }
}

const ACTION_A = "11111111-1111-4111-8111-111111111111";
const ACTION_B = "22222222-2222-4222-8222-222222222222";
const MESSAGE = "33333333-3333-4333-8333-333333333333";
const REPLY = "44444444-4444-4444-8444-444444444444";
const SCOPE_A = { accountId: 5, verseId: 41, roomId: 7, channelId: 9 };
const SCOPE_B = { accountId: 5, verseId: 41, roomId: 7, channelId: 10 };

function receipt(action, { replayed = false } = {}) {
  return {
    version: 1,
    actionKey: action.actionKey,
    status: replayed ? "duplicate" : "created",
    messageId: MESSAGE,
    createdAt: "2026-07-22T12:00:00.000Z",
    replayed,
    retryable: false,
    target: { ...action.target },
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function harness({ send, uuids = [ACTION_A, ACTION_B], clock } = {}) {
  const calls = [];
  const phases = [];
  const uuidQueue = [...uuids];
  const controller = createReliableSendController({
    transport: {
      // Empty held status does not prove an ordinary send is absent (receipt .3).
      async readReview() { return null; },
      async send(action, options) {
        calls.push({ action, options });
        if (send) return send(action, options, calls.length);
        return receipt(action);
      },
    },
    uuidGenerator: () => uuidQueue.shift(),
    ...(clock ? { clock } : {}),
  });
  controller.subscribe((value) => phases.push(value.phase));
  controller.bindScope(SCOPE_A, { isOnline: true, canWrite: true });
  return { controller, calls, phases };
}

await test("drafts are memory-only and isolated by exact room/channel scope", () => {
  const { controller } = harness();
  controller.setDraftText("channel A draft");
  controller.bindScope(SCOPE_B, { isOnline: true, canWrite: true });
  assert.equal(controller.getViewModel().draft.text, "");
  controller.setDraftText("channel B draft");
  controller.bindScope(SCOPE_A, { isOnline: true, canWrite: true });
  assert.equal(controller.getViewModel().draft.text, "channel A draft");
  assert.equal(JSON.stringify(controller.getViewModel()).includes("channel B draft"), false);
});

await test("account or Verse changes clear inaccessible drafts and actions", async () => {
  const { controller } = harness();
  controller.setDraftText("private draft");
  controller.bindScope({ ...SCOPE_A, accountId: 6 }, { isOnline: true, canWrite: true });
  assert.equal(controller.getViewModel().draft.text, "");
  controller.setDraftText("other account");
  controller.bindScope({ ...SCOPE_A, accountId: 6, verseId: 42 }, { isOnline: true, canWrite: true });
  assert.equal(controller.getViewModel().draft.text, "");
});

await test("one deliberate action generates one UUID and double-submit is suppressed", async () => {
  const gate = deferred();
  const { controller, calls } = harness({ send: () => gate.promise });
  controller.setDraftText("once");
  const first = controller.send();
  const second = await controller.send();
  assert.equal(second, null);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action.actionKey, ACTION_A);
  gate.resolve(receipt(calls[0].action));
  await first;
});

await test("the in-flight payload is frozen while subsequent typing becomes a new draft", async () => {
  const gate = deferred();
  const { controller, calls } = harness({ send: () => gate.promise });
  controller.setDraftText("original");
  controller.setReplyTarget(REPLY);
  const pending = controller.send();
  controller.setDraftText("next draft");
  assert.equal(calls[0].action.body, "original");
  assert.equal(calls[0].action.replyToMessageId, REPLY);
  assert.equal(Object.isFrozen(calls[0].action), true);
  assert.equal(controller.getViewModel().draft.text, "next draft");
  gate.resolve(receipt(calls[0].action));
  await pending;
});

await test("ambiguous failure keeps its frozen action when status cannot prove a receipt", async () => {
  const { controller, calls } = harness({
    send: async (action, _options, attempt) => {
      if (attempt === 1) throw new ReliableSendTransportError("network_ambiguous", { retryable: true, ambiguous: true });
      return receipt(action, { replayed: true });
    },
  });
  controller.setDraftText("retry me");
  await controller.send();
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.FAILED_RETRYABLE);
  await controller.retry();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action.actionKey, ACTION_A);
  assert.equal(controller.getViewModel().savedMessage.text, 'retry me');
  assert.equal(controller.getViewModel().savedMessage.canRevise, false);
});

await test("Retry-After gates recovery checks; elapsed delay never proves permission to resend", async () => {
  let now = 1_000;
  const { controller, calls } = harness({
    clock: () => now,
    send: async (action, _options, attempt) => {
      if (attempt === 1) {
        throw new ReliableSendTransportError("rate_limited", {
          retryable: true,
          ambiguous: false,
          retryAfterMs: 2_000,
        });
      }
      return receipt(action, { replayed: true });
    },
  });
  controller.setDraftText("wait and retry");
  await controller.send();
  assert.equal(controller.getViewModel().retryControl.truth, "honestly_unavailable");
  assert.equal(controller.getViewModel().failure.retryAfterMs, 2_000);
  assert.equal(controller.getViewModel().failure.delivery, "not_sent");
  assert.equal(await controller.retry(), null);
  assert.equal(calls.length, 1);
  now = 3_000;
  controller.refreshTime();
  assert.equal(controller.getViewModel().retryControl.truth, "real");
  await controller.retry();
  assert.equal(calls.length, 1);
  assert.equal(controller.getViewModel().savedMessage.text, 'wait and retry');
});

await test("created receipts pass through accepted-created then reconcile against canonical stage", async () => {
  const { controller, phases } = harness();
  controller.setDraftText("created");
  await controller.send();
  assert.ok(phases.includes(RELIABLE_SEND_PHASE.ACCEPTED_CREATED));
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.RECONCILING);
  controller.observeCanonicalStage({ ...SCOPE_A, messageIds: [MESSAGE] });
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.SETTLED);
  assert.equal(controller.getViewModel().pendingMessage, null);
});

await test("canonical message arrival before the HTTP receipt still settles exactly once", async () => {
  const gate = deferred();
  const { controller, calls } = harness({ send: () => gate.promise });
  controller.setDraftText("race");
  const pending = controller.send();
  controller.observeCanonicalStage({ ...SCOPE_A, messageIds: [MESSAGE] });
  gate.resolve(receipt(calls[0].action));
  await pending;
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.SETTLED);
});

await test("canonical message arrival during accepted-receipt publication settles exactly once", async () => {
  const { controller } = harness();
  const unsubscribe = controller.subscribe((value) => {
    if (value.phase === RELIABLE_SEND_PHASE.ACCEPTED_CREATED) {
      controller.observeCanonicalStage({ ...SCOPE_A, messageIds: [MESSAGE] });
    }
  });
  controller.setDraftText("receipt publication race");
  await controller.send();
  unsubscribe();
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.SETTLED);
});

await test("replayed success is distinct and reconciles normally", async () => {
  const { controller, phases } = harness({ send: async (action) => receipt(action, { replayed: true }) });
  controller.setDraftText("lost response retry");
  await controller.send();
  assert.ok(phases.includes(RELIABLE_SEND_PHASE.ACCEPTED_REPLAYED));
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.RECONCILING);
});

await test("terminal idempotency conflict never regenerates an action key", async () => {
  const { controller, calls } = harness({
    send: async () => { throw new ReliableSendTransportError("idempotency_conflict", { status: 409 }); },
  });
  controller.setDraftText("conflict");
  await controller.send();
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.FAILED_TERMINAL);
  assert.equal(controller.getViewModel().failure.category, "idempotency_conflict");
  assert.equal(await controller.retry(), null);
  assert.equal(calls.length, 1);
});

await test("a terminal action must be explicitly abandoned before an edited new action", async () => {
  const { controller, calls } = harness({
    send: async (action, _options, attempt) => {
      if (attempt === 1) throw new ReliableSendTransportError("access_denied", { status: 403 });
      return receipt(action);
    },
  });
  controller.setDraftText("denied action");
  await controller.send();
  controller.setDraftText("edited new action");
  assert.equal(await controller.send(), null);
  controller.abandon();
  await controller.send();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].action.actionKey, ACTION_A);
  assert.equal(calls[1].action.actionKey, ACTION_B);
});

await test("known-offline send is truthful, makes no request, and waits for explicit Retry", async () => {
  const { controller, calls } = harness();
  controller.setOnline(false);
  controller.setDraftText("offline");
  await controller.send();
  assert.equal(calls.length, 0);
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.OFFLINE_BLOCKED);
  assert.equal(controller.getViewModel().failure.ambiguous, false);
  controller.setOnline(true);
  assert.equal(calls.length, 0);
  await controller.retry();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action.actionKey, ACTION_A);
});

await test("going offline after dispatch aborts locally and preserves an ambiguous same-key retry", async () => {
  const gate = deferred();
  const { controller, calls } = harness({ send: () => gate.promise });
  controller.setDraftText("dispatch then offline");
  void controller.send();
  const signal = calls[0].options.signal;
  controller.setOnline(false);
  assert.equal(signal.aborted, true);
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.OFFLINE_BLOCKED);
  assert.equal(controller.getViewModel().failure.ambiguous, true);
});

await test("target switch aborts in-flight transport and keeps retry state only in its old scope", async () => {
  const gate = deferred();
  const { controller, calls } = harness({ send: () => gate.promise });
  controller.setDraftText("target A");
  void controller.send();
  controller.bindScope(SCOPE_B, { isOnline: true, canWrite: true });
  assert.equal(calls[0].options.signal.aborted, true);
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.IDLE);
  controller.bindScope(SCOPE_A, { isOnline: true, canWrite: true });
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.FAILED_RETRYABLE);
  assert.equal(controller.getViewModel().failure.category, "scope_changed_ambiguous");
});

await test("local cancellation never pretends server rollback or resurrects stale completion", async () => {
  const gate = deferred();
  const { controller, calls } = harness({ send: () => gate.promise });
  controller.setDraftText("cancel");
  const pending = controller.send();
  controller.cancel();
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.FAILED_RETRYABLE);
  assert.equal(controller.getViewModel().failure.ambiguous, true);
  controller.abandon();
  controller.setDraftText("a separate new draft");
  assert.equal(controller.getViewModel().canSubmit, false, "uncertain cancellation cannot mint a replacement identity");
  gate.resolve(receipt(calls[0].action));
  await pending;
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.FAILED_RETRYABLE);
  assert.equal(controller.getViewModel().receipt, null);
});

await test("canonical reconciliation ignores another target", async () => {
  const { controller } = harness();
  controller.setDraftText("exact target");
  await controller.send();
  controller.observeCanonicalStage({ verseId: 41, roomId: 7, channelId: 10, messageIds: [MESSAGE] });
  assert.equal(controller.getViewModel().phase, RELIABLE_SEND_PHASE.RECONCILING);
});

await test("a transport without the R4A2 staging capability remains honestly unavailable", async () => {
  const { controller } = harness();
  await assert.rejects(controller.selectAttachments([{ name: "unsafe.png" }]), (error) => error.code === "attachment_unavailable");
  assert.deepEqual(controller.getViewModel().draft.attachments, []);
  assert.equal(controller.getViewModel().attachControl.truth, "honestly_unavailable");
});

await test("draft memory is bounded and evicts the oldest exact scope", () => {
  const memory = createScopedDraftMemory({ maxScopes: 2 });
  memory.save(SCOPE_A, { text: "a" });
  memory.save(SCOPE_B, { text: "b" });
  memory.save({ ...SCOPE_B, channelId: 11 }, { text: "c" });
  assert.equal(memory.size(), 2);
  assert.equal(memory.load(SCOPE_A).text, "");
  assert.throws(() => memory.save(SCOPE_A, { text: "x".repeat(2001) }), (error) => error.code === "draft_too_long");
});

await test("view model exposes one pending overlay, not a second message history", async () => {
  const gate = deferred();
  const { controller } = harness({ send: () => gate.promise });
  controller.setDraftText("one overlay");
  void controller.send();
  const vm = controller.getViewModel();
  assert.equal(vm.pendingMessage.text, "one overlay");
  assert.equal(vm.pendingMessage.delivery, "dispatch_unconfirmed");
  assert.equal("messages" in vm, false);
  assert.equal("history" in vm, false);
  assert.equal("request" in vm, false);
});

await test("transport posts the exact action to the scoped endpoint and validates the receipt", async () => {
  const posts = [];
  const transport = createReliableSendTransport({
    client: {
      async post(path, action, options) {
        posts.push({ path, action, options });
        return { status: 200, data: receipt(action) };
      },
    },
  });
  const action = {
    version: 1,
    actionKey: ACTION_A,
    target: { verseId: 41, roomId: 7, channelId: 9 },
    body: "hello",
    replyToMessageId: null,
    attachments: [],
  };
  const result = await transport.send(action, { signal: { test: true } });
  assert.equal(posts[0].path, "/verses/41/channel-hub/messages/send");
  assert.equal(posts[0].action, action);
  assert.equal(result.messageId, MESSAGE);
});

await test("malformed success is retryable because the server may already have committed", async () => {
  const transport = createReliableSendTransport({
    client: { async post() { return { status: 200, data: { ok: true } }; } },
  });
  await assert.rejects(transport.send({
    version: 1,
    actionKey: ACTION_A,
    target: { verseId: 41, roomId: 7, channelId: 9 },
    body: "hello",
    replyToMessageId: null,
    attachments: [],
  }), (error) => error.category === "receipt_invalid" && error.retryable && error.ambiguous);
});

await test("429 Retry-After parsing is bounded and classification is content-free", () => {
  assert.equal(transportTest.retryAfterMs("120"), 60_000);
  const classified = transportTest.classifyFailure({
    response: { status: 429, headers: { "retry-after": "2" }, data: { secret: "not forwarded" } },
  });
  assert.equal(classified.category, "rate_limited");
  assert.equal(classified.ambiguous, false);
  assert.equal(classified.retryAfterMs, 2000);
  assert.equal(JSON.stringify(classified).includes("secret"), false);
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
