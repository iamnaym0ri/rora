#!/usr/bin/env node

// Phase 4A-R4B suite B (core) — reliable composer session lifecycle.
// Proves the non-React binding core: exactly one controller construction /
// subscription / disposal, exact scope binding, one controller event per user
// event, controller-owned action identity, canonical-stage reconciliation,
// cross-scope isolation, and a bounded Retry-After countdown. No DOM.

import assert from "node:assert/strict";
import {
  RELIABLE_SEND_PHASE,
  createReliableSendController,
} from "../reliableSendController.js";
import { createScopedDraftMemory } from "../scopedDraftMemory.js";
import { createComposerSession } from "../composerSession.js";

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

const UUID_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MSG_UUID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CH_A = { accountId: 9, verseId: 5, roomId: 6, channelId: 7 };
const CH_B = { accountId: 9, verseId: 5, roomId: 6, channelId: 8 };

// A recording fake controller for structural assertions.
function makeFakeController() {
  const calls = [];
  let listener = null;
  const vm = { version: 1, phase: RELIABLE_SEND_PHASE.IDLE, draft: { text: "", attachments: [] }, sendControl: {}, failure: null };
  return {
    controller: {
      subscribe(fn) { listener = fn; fn(vm); calls.push(["subscribe"]); return () => { listener = null; calls.push(["unsubscribe"]); }; },
      getViewModel: () => vm,
      bindScope: (...a) => calls.push(["bindScope", ...a]),
      setOnline: (v) => calls.push(["setOnline", v]),
      setWriteAvailable: (v) => calls.push(["setWriteAvailable", v]),
      observeCanonicalStage: (a) => calls.push(["observeCanonicalStage", a]),
      setDraftText: (t) => calls.push(["setDraftText", t]),
      setReplyTarget: (t) => calls.push(["setReplyTarget", t]),
      send: () => { calls.push(["send"]); return Promise.resolve(null); },
      retry: () => { calls.push(["retry"]); return Promise.resolve(null); },
      cancel: () => calls.push(["cancel"]),
      abandon: () => calls.push(["abandon"]),
      selectAttachments: (f) => { calls.push(["selectAttachments", f?.length]); return Promise.resolve(null); },
      removeAttachment: () => calls.push(["removeAttachment"]),
      retryAttachment: () => { calls.push(["retryAttachment"]); return Promise.resolve(null); },
      refreshTime: () => calls.push(["refreshTime"]),
      dispose: () => calls.push(["dispose"]),
    },
    calls,
  };
}

// --- construction / lifecycle ---------------------------------------------

await test("constructs exactly one controller and subscribes once", () => {
  let built = 0;
  const { controller } = makeFakeController();
  const session = createComposerSession({ createController: () => { built += 1; return controller; } });
  assert.equal(built, 1);
  session.dispose();
});

await test("dispose unsubscribes and disposes the controller once", () => {
  const { controller, calls } = makeFakeController();
  const session = createComposerSession({ createController: () => controller });
  session.dispose();
  assert.ok(calls.some((c) => c[0] === "unsubscribe"));
  assert.equal(calls.filter((c) => c[0] === "dispose").length, 1);
  // idempotent
  session.dispose();
  assert.equal(calls.filter((c) => c[0] === "dispose").length, 1);
});

// --- scope binding ---------------------------------------------------------

await test("update binds a channel scope once; same scope propagates without rebinding", () => {
  const { controller, calls } = makeFakeController();
  const session = createComposerSession({ createController: () => controller });
  session.update({ ...CH_A, online: true, canWrite: true });
  session.update({ ...CH_A, online: false, canWrite: true });
  const binds = calls.filter((c) => c[0] === "bindScope");
  assert.equal(binds.length, 1, "one bindScope for one channel scope");
  assert.deepEqual(binds[0][1], { accountId: 9, verseId: 5, roomId: 6, channelId: 7 });
  assert.deepEqual(binds[0][2], { isOnline: true, canWrite: true });
  assert.ok(calls.some((c) => c[0] === "setOnline" && c[1] === false), "connectivity propagated without rebind");
  session.dispose();
});

await test("changing channel rebinds", () => {
  const { controller, calls } = makeFakeController();
  const session = createComposerSession({ createController: () => controller });
  session.update({ ...CH_A, online: true, canWrite: true });
  session.update({ ...CH_B, online: true, canWrite: true });
  assert.equal(calls.filter((c) => c[0] === "bindScope").length, 2);
  session.dispose();
});

await test("floor / incomplete scope never disturbs the controller", () => {
  const { controller, calls } = makeFakeController();
  const session = createComposerSession({ createController: () => controller });
  session.update({ accountId: 9, verseId: 5, roomId: null, channelId: null, online: true, canWrite: false });
  assert.equal(calls.filter((c) => ["bindScope", "setOnline", "setWriteAvailable"].includes(c[0])).length, 0);
  session.dispose();
});

// --- one event per user event ---------------------------------------------

await test("each typed event forwards to exactly one controller method", async () => {
  const { controller, calls } = makeFakeController();
  const session = createComposerSession({ createController: () => controller });
  session.changeDraft("hi");
  session.setReply(UUID_A);
  await session.send();
  await session.retry();
  session.cancel();
  session.abandon();
  await session.selectFiles([{}]);
  session.removeAttachment();
  await session.retryAttachment();
  for (const [name, count] of [
    ["setDraftText", 1], ["setReplyTarget", 1], ["send", 1], ["retry", 1],
    ["cancel", 1], ["abandon", 1], ["selectAttachments", 1], ["removeAttachment", 1], ["retryAttachment", 1],
  ]) {
    assert.equal(calls.filter((c) => c[0] === name).length, count, `${name} forwarded once`);
  }
  session.dispose();
});

await test("observeCanonicalStage forwards mapped message ids", () => {
  const { controller, calls } = makeFakeController();
  const session = createComposerSession({ createController: () => controller });
  session.observeCanonicalStage({ verseId: 5, roomId: 6, channelId: 7, messages: [{ id: MSG_UUID }, { id: 42 }] });
  const call = calls.find((c) => c[0] === "observeCanonicalStage");
  assert.deepEqual(call[1].messageIds, [MSG_UUID, 42]);
  session.dispose();
});

// --- controller-owned identity (real controller + fake transport) ---------

await test("action identity is generated by the controller, never the session", async () => {
  let sentAction = null;
  const session = createComposerSession({
    createController: (opts) => createReliableSendController({ ...opts, uuidGenerator: () => UUID_A }),
    transport: {
      async send(action) {
        sentAction = action;
        return { version: 1, actionKey: action.actionKey, status: "created", messageId: MSG_UUID, createdAt: new Date().toISOString(), replayed: false, retryable: false, target: { ...action.target } };
      },
    },
    draftMemory: createScopedDraftMemory(),
  });
  session.update({ ...CH_A, online: true, canWrite: true });
  session.changeDraft("hello");
  await session.send();
  assert.equal(sentAction.actionKey, UUID_A, "controller-owned action key");
  assert.equal(session.getRawViewModel().receipt?.messageId, MSG_UUID);
  session.dispose();
});

// --- reconciliation + cross-scope isolation --------------------------------

await test("a receipt settles when the canonical stage surfaces its message id", async () => {
  const session = createComposerSession({
    createController: (opts) => createReliableSendController({ ...opts, uuidGenerator: () => UUID_A }),
    transport: {
      async send(action) {
        return { version: 1, actionKey: action.actionKey, status: "created", messageId: MSG_UUID, createdAt: new Date().toISOString(), replayed: false, retryable: false, target: { ...action.target } };
      },
    },
    draftMemory: createScopedDraftMemory(),
  });
  session.update({ ...CH_A, online: true, canWrite: true });
  session.changeDraft("hello");
  await session.send();
  assert.equal(session.getRawViewModel().phase, RELIABLE_SEND_PHASE.RECONCILING);
  session.observeCanonicalStage({ verseId: 5, roomId: 6, channelId: 7, messages: [{ id: MSG_UUID }] });
  assert.equal(session.getRawViewModel().phase, RELIABLE_SEND_PHASE.SETTLED);
  assert.equal(session.getSnapshot().pending, null, "settled overlay removed");
  session.dispose();
});

await test("a pending action in one channel never appears in another channel snapshot", async () => {
  const session = createComposerSession({
    createController: (opts) => createReliableSendController({ ...opts, uuidGenerator: () => UUID_A }),
    transport: { async send() { await new Promise(() => {}); } }, // never resolves → stays submitting
    draftMemory: createScopedDraftMemory(),
  });
  session.update({ ...CH_A, online: true, canWrite: true });
  session.changeDraft("draft-A");
  session.send(); // in-flight, not awaited
  assert.ok(session.getSnapshot().pending, "A has a pending overlay");
  session.update({ ...CH_B, online: true, canWrite: true });
  assert.equal(session.getSnapshot().pending, null, "B shows no foreign pending");
  assert.equal(session.getSnapshot().draftText, "", "B shows its own empty draft");
  session.dispose();
});

// --- bounded Retry-After countdown ----------------------------------------

await test("countdown timer starts on Retry-After and stops when the wait elapses", async () => {
  let now = 1000;
  const timers = [];
  const cleared = [];
  const session = createComposerSession({
    createController: (opts) => createReliableSendController({ ...opts, uuidGenerator: () => UUID_A, clock: () => now }),
    transport: {
      async send() {
        const error = new Error("rate limited");
        error.retryable = true;
        error.category = "rate_limited";
        error.retryAfterMs = 5000;
        throw error;
      },
    },
    draftMemory: createScopedDraftMemory(),
    setIntervalImpl: (fn) => { timers.push(fn); return timers.length; },
    clearIntervalImpl: (id) => { cleared.push(id); },
  });
  session.update({ ...CH_A, online: true, canWrite: true });
  session.changeDraft("hello");
  await session.send();
  assert.equal(session.getSnapshot().failure.delivery, "not_sent");
  assert.ok(session.getSnapshot().failure.retryAfterMs > 0);
  assert.equal(timers.length, 1, "one countdown timer started");
  // Tick with the clock still inside the window → timer keeps running.
  timers[0]();
  assert.equal(cleared.length, 0);
  // Advance past the deadline and tick → the timer is cleared.
  now = 7000;
  timers[0]();
  assert.equal(cleared.length, 1, "timer cleared when the wait elapses");
  session.dispose();
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
