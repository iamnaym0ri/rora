#!/usr/bin/env node

// Phase 4A-R4B — adversarial matrix (§17), session + adapter level.
// The controller internals are proven by reliableSendController.contract.mjs;
// this suite proves the composer SESSION + presentation behave truthfully under
// the adversarial cases R4B owns. DOM-only cases (IME Enter, focus) are proven
// by the Playwright browser suite; leakage/access cases live in the access and
// stage-adapter suites; legacy isolation lives in the isolation suites.

import assert from "node:assert/strict";
import {
  RELIABLE_SEND_PHASE,
  ATTACHMENT_STAGE_PHASE,
  createReliableSendController,
} from "../reliableSendController.js";
import { createScopedDraftMemory } from "../scopedDraftMemory.js";
import { createComposerSession } from "../composerSession.js";

let passed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed += 1; } catch (error) { failures.push(`${name}: ${error?.stack || error}`); }
}
const tick = () => new Promise((r) => setTimeout(r, 0));

const KEY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MSG = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CH_A = { accountId: 9, verseId: 5, roomId: 6, channelId: 7 };
const CH_B = { accountId: 9, verseId: 5, roomId: 6, channelId: 8 };
const ACCT2 = { accountId: 10, verseId: 5, roomId: 6, channelId: 7 };

// A scriptable transport. `script` is an array consumed per send() call.
function makeTransport(script = [{ kind: "created" }]) {
  const calls = [];
  let i = 0;
  return {
    calls,
    // Ordinary receipted sends in this suite; held/recovery races have their own suite.
    async readReview() { return null; },
    async send(action) {
      calls.push(action);
      const step = script[Math.min(i, script.length - 1)]; i += 1;
      if (step.kind === "hang") return new Promise(() => {});
      if (step.kind === "fail") {
        const e = new Error(step.category || "rejected");
        e.category = step.category; e.retryable = !!step.retryable; e.ambiguous = !!step.ambiguous;
        if (step.retryAfterMs != null) e.retryAfterMs = step.retryAfterMs;
        throw e;
      }
      return {
        version: 1, actionKey: action.actionKey,
        status: step.kind === "duplicate" ? "duplicate" : "created",
        messageId: step.messageId || MSG, createdAt: new Date().toISOString(),
        replayed: step.kind === "duplicate", retryable: false, target: { ...action.target },
      };
    },
    async stageAttachment({ actionKey, target }) {
      return {
        version: 1, stageId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", actionKey,
        target: { ...target }, ordinal: 0,
        attachment: { name: "a.png", mediaClass: "image", mimeType: "image/png", sizeBytes: 2048 },
        status: "verified", expiresAt: new Date(Date.now() + 60000).toISOString(), replayed: false,
      };
    },
  };
}

function session(transport, { clock } = {}) {
  return createComposerSession({
    createController: (opts) => createReliableSendController({ ...opts, uuidGenerator: () => KEY, ...(clock ? { clock } : {}) }),
    transport,
    draftMemory: createScopedDraftMemory(),
    setIntervalImpl: () => 1,
    clearIntervalImpl: () => {},
  });
}

// 1 — double activation creates exactly one action
await test("double send while submitting creates one action", async () => {
  const t = makeTransport([{ kind: "hang" }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  s.changeDraft("hi");
  s.send(); s.send(); s.send();
  await tick();
  assert.equal(t.calls.length, 1);
  s.dispose();
});

// 3 — editing the draft after dispatch cannot mutate the frozen payload
await test("editing the draft after dispatch does not mutate the in-flight payload", async () => {
  const t = makeTransport([{ kind: "hang" }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  s.changeDraft("original");
  s.send();
  await tick();
  s.changeDraft("edited-after");
  assert.equal(t.calls[0].body, "original");
  assert.equal(s.getSnapshot().pending.text, "original");
  s.dispose();
});

// Receipt .3: a missing held record cannot prove the ordinary send was absent.
await test("recovery retains the frozen action without replay when the held namespace is empty", async () => {
  const t = makeTransport([{ kind: "fail", category: "network_ambiguous", retryable: true, ambiguous: true }, { kind: "duplicate" }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  s.changeDraft("hello");
  await s.send();
  assert.equal(s.getRawViewModel().phase, RELIABLE_SEND_PHASE.FAILED_RETRYABLE);
  assert.equal(s.getSnapshot().failure.delivery, "unknown");
  assert.equal(s.getSnapshot().retryControl.checkOnly, true);
  await s.retry();
  assert.equal(t.calls.length, 1);
  assert.equal(s.getSnapshot().savedMessage.text, 'hello');
  assert.equal(s.getRawViewModel().phase, RELIABLE_SEND_PHASE.FAILED_RETRYABLE);
  s.dispose();
});

// 5 — terminal idempotency conflict cannot silently create a new key
await test("a terminal conflict is terminal and offers no retry", async () => {
  const t = makeTransport([{ kind: "fail", category: "idempotency_conflict", retryable: false }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  s.changeDraft("hello");
  await s.send();
  assert.equal(s.getRawViewModel().phase, RELIABLE_SEND_PHASE.FAILED_TERMINAL);
  assert.equal(s.getSnapshot().retryControl.available, false);
  s.dispose();
});

// 7 — canonical id already present when the receipt lands → settles directly
await test("a canonical id seen before the receipt settles on arrival", async () => {
  const t = makeTransport([{ kind: "created", messageId: MSG }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  s.observeCanonicalStage({ ...CH_A, messages: [{ id: MSG }] });
  s.changeDraft("hello");
  await s.send();
  assert.equal(s.getRawViewModel().phase, RELIABLE_SEND_PHASE.SETTLED);
  s.dispose();
});

// 10 — canonical never arrives → stays reconciling, no fake settlement
await test("if the canonical message never arrives the send stays reconciling", async () => {
  const t = makeTransport([{ kind: "created", messageId: MSG }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  s.changeDraft("hello");
  await s.send();
  s.observeCanonicalStage({ ...CH_A, messages: [{ id: "ffffffff-ffff-4fff-8fff-ffffffffffff" }] });
  assert.equal(s.getRawViewModel().phase, RELIABLE_SEND_PHASE.RECONCILING);
  assert.ok(s.getSnapshot().pending, "still shows a truthful pending overlay");
  s.dispose();
});

// 12 — target change during send: the new target shows no foreign pending
await test("changing target during a send leaves the new target clean", async () => {
  const t = makeTransport([{ kind: "hang" }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  s.changeDraft("draft-A"); s.send(); await tick();
  s.update({ ...CH_B, online: true, canWrite: true });
  assert.equal(s.getSnapshot().pending, null);
  assert.equal(s.getSnapshot().draftText, "");
  s.dispose();
});

// 13 — account change during send clears all prior state
await test("changing account during a send clears prior pending state", async () => {
  const t = makeTransport([{ kind: "hang" }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  s.changeDraft("draft-A"); s.send(); await tick();
  s.update({ ...ACCT2, online: true, canWrite: true });
  assert.equal(s.getSnapshot().pending, null);
  assert.equal(s.getSnapshot().draftText, "");
  s.dispose();
});

// 14 + 16 — offline before dispatch is not-sent; reconnect does not auto-send
await test("offline before dispatch is not-sent and reconnect never auto-sends", async () => {
  const t = makeTransport([{ kind: "created" }]);
  const s = session(t);
  s.update({ ...CH_A, online: false, canWrite: true });
  s.changeDraft("hello");
  await s.send();
  assert.equal(s.getRawViewModel().phase, RELIABLE_SEND_PHASE.OFFLINE_BLOCKED);
  assert.equal(t.calls.length, 0, "nothing dispatched offline");
  s.update({ ...CH_A, online: true, canWrite: true }); // reconnect
  await tick();
  assert.equal(t.calls.length, 0, "reconnect did not auto-send");
  s.dispose();
});

// 15 — disconnect after dispatch is ambiguous, not failed or sent
await test("disconnect after dispatch is ambiguous", async () => {
  const t = makeTransport([{ kind: "hang" }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  s.changeDraft("hello"); s.send(); await tick();
  s.update({ ...CH_A, online: false, canWrite: true }); // same channel → propagates offline
  assert.equal(s.getRawViewModel().phase, RELIABLE_SEND_PHASE.OFFLINE_BLOCKED);
  assert.equal(s.getSnapshot().failure.delivery, "unknown");
  s.dispose();
});

// 17 — 429 deadline blocks an early retry
await test("a 429 deadline blocks an early retry", async () => {
  let now = 1000;
  const t = makeTransport([{ kind: "fail", category: "rate_limited", retryable: true, retryAfterMs: 5000 }]);
  const s = session(t, { clock: () => now });
  s.update({ ...CH_A, online: true, canWrite: true });
  s.changeDraft("hello");
  await s.send();
  assert.ok(s.getSnapshot().failure.retryAfterMs > 0);
  assert.equal(s.getSnapshot().retryControl.available, false, "retry blocked before deadline");
  await s.retry();
  assert.equal(t.calls.length, 1, "no dispatch before the deadline");
  now = 7000;
  s.getRawViewModel(); // clock advanced
  s.dispose();
});

// 18 — a malformed success receipt is treated as retryable-ambiguous
await test("a malformed success receipt is retryable-ambiguous, not a false Sent", async () => {
  const t = { calls: [], async send(a) { this.calls.push(a); const e = new Error("bad"); e.category = "receipt_invalid"; e.retryable = true; e.ambiguous = true; throw e; } };
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  s.changeDraft("hello");
  await s.send();
  assert.equal(s.getRawViewModel().phase, RELIABLE_SEND_PHASE.FAILED_RETRYABLE);
  assert.equal(s.getSnapshot().failure.delivery, "unknown");
  s.dispose();
});

// 21 + 23 — staging retry reuses identity; remove is forbidden during finalize
await test("attachment: staging retry reuses identity; remove is locked during an active send", async () => {
  let stageCalls = 0;
  const t = {
    calls: [],
    async send(a) { this.calls.push(a); return new Promise(() => {}); }, // hang during finalize
    async stageAttachment({ actionKey, target }) {
      stageCalls += 1;
      if (stageCalls === 1) { const e = new Error("s"); e.category = "attachment_storage_unavailable"; e.retryable = true; throw e; }
      return { version: 1, stageId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", actionKey, target: { ...target }, ordinal: 0, attachment: { name: "a.png", mediaClass: "image", mimeType: "image/png", sizeBytes: 2048 }, status: "verified", expiresAt: new Date(Date.now() + 60000).toISOString(), replayed: false };
    },
  };
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  await s.selectFiles([{ name: "a.png", type: "image/png", size: 2048 }]);
  assert.equal(s.getSnapshot().attachment.key, "failed_retryable");
  await s.retryAttachment();
  assert.equal(s.getSnapshot().attachment.key, "ready");
  s.send(); // finalizing (hangs — not awaited)
  await tick();
  assert.throws(() => s.removeAttachment(), (e) => e.code === "attachment_action_locked");
  s.dispose();
});

// 24 — attachment-only send is permitted once the stage is verified
await test("attachment-only send (no text) is permitted when the stage is ready", async () => {
  const t = makeTransport([{ kind: "created" }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  await s.selectFiles([{ name: "a.png", type: "image/png", size: 2048 }]);
  assert.equal(s.getSnapshot().attachment.key, "ready");
  assert.equal(s.getSnapshot().canSubmit, true, "attachment-only is submittable");
  await s.send();
  assert.equal(t.calls.length, 1);
  assert.equal(t.calls[0].attachments.length, 1);
  s.dispose();
});

// 22 — replacing a file before send abandons the first and stages the second
await test("replacing the file before send abandons the first selection", async () => {
  const t = makeTransport([{ kind: "created" }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  await s.selectFiles([{ name: "first.png", type: "image/png", size: 1024 }]);
  await s.selectFiles([{ name: "second.png", type: "image/png", size: 2048 }]);
  assert.equal(s.getSnapshot().attachment.name, "second.png");
  s.dispose();
});

// 19 — a locally-invalid attachment type is rejected before staging
await test("a locally invalid attachment type is rejected", async () => {
  const t = makeTransport([{ kind: "created" }]);
  const s = session(t);
  s.update({ ...CH_A, online: true, canWrite: true });
  await assert.rejects(() => s.selectFiles([{ name: "x.exe", type: "application/x-msdownload", size: 10 }]));
  assert.equal(s.getSnapshot().attachment, null);
  s.dispose();
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
