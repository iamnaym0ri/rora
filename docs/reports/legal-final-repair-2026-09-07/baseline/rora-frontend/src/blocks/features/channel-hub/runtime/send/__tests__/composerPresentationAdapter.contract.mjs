#!/usr/bin/env node

// Phase 4A-R4B suite A — pure composer presentation adapter.
// Proves the exact mapping from the frozen R4A controller view model into
// composer props, honest delivery/attachment language, safe canonical
// attachment display, and NO leakage of URLs/keys/hashes/internal IDs.

import assert from "node:assert/strict";
import {
  RELIABLE_SEND_PHASE,
  ATTACHMENT_STAGE_PHASE,
  createReliableSendController,
} from "../reliableSendController.js";
import { createScopedDraftMemory } from "../scopedDraftMemory.js";
import {
  DELIVERY_KEY,
  ATTACHMENT_DISPLAY_KEY,
  describeDelivery,
  describeAttachmentDraft,
  mapCommittedAttachment,
  mapComposerViewModel,
  mediaClassLabel,
  formatAttachmentBytes,
} from "../composerPresentationAdapter.js";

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

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";

function vm(overrides = {}) {
  return {
    version: 1,
    phase: RELIABLE_SEND_PHASE.IDLE,
    scope: { verseId: 5, roomId: 6, channelId: 7 },
    draft: { text: "", replyToMessageId: null, attachments: [] },
    canSubmit: false,
    offline: false,
    sendControl: { truth: "honestly_unavailable", event: null, reason: "Posting is unavailable for this channel." },
    retryControl: { truth: "honestly_unavailable", event: null, reason: "No retryable send is ready." },
    attachControl: { truth: "honestly_unavailable", event: null, reason: "Private attachment staging is unavailable for this channel." },
    pendingMessage: null,
    receipt: null,
    acceptedStatus: null,
    failure: null,
    attemptCount: 0,
    ...overrides,
  };
}

// --- formatters ------------------------------------------------------------

await test("formatAttachmentBytes is bounded and human", () => {
  assert.equal(formatAttachmentBytes(0), "");
  assert.equal(formatAttachmentBytes(512), "512 B");
  assert.equal(formatAttachmentBytes(2048), "2 KB");
  assert.equal(formatAttachmentBytes(1536), "1.5 KB");
  assert.equal(formatAttachmentBytes(5 * 1024 * 1024), "5 MB");
});

await test("mediaClassLabel prefers server class then infers from mime", () => {
  assert.equal(mediaClassLabel({ mediaClass: "image" }), "Image");
  assert.equal(mediaClassLabel({ mediaClass: "document" }), "Document");
  assert.equal(mediaClassLabel({ mimeType: "image/png" }), "Image");
  assert.equal(mediaClassLabel({ mimeType: "application/pdf" }), "PDF");
  assert.equal(mediaClassLabel({ mimeType: "text/plain" }), "Text file");
  assert.equal(mediaClassLabel({ mimeType: "application/octet-stream" }), "File");
});

// --- delivery truth --------------------------------------------------------

await test("describeDelivery distinguishes created / replayed / reconciling and keeps them pending", () => {
  const created = describeDelivery(vm({ phase: RELIABLE_SEND_PHASE.ACCEPTED_CREATED }));
  const replayed = describeDelivery(vm({ phase: RELIABLE_SEND_PHASE.ACCEPTED_REPLAYED }));
  const reconciling = describeDelivery(vm({ phase: RELIABLE_SEND_PHASE.RECONCILING }));
  assert.equal(created.key, DELIVERY_KEY.ACCEPTED_CREATED);
  assert.equal(replayed.key, DELIVERY_KEY.ACCEPTED_REPLAYED);
  assert.equal(reconciling.key, DELIVERY_KEY.RECONCILING);
  for (const d of [created, replayed, reconciling]) assert.equal(d.pending, true);
  // replayed must read as success, not a duplicate warning
  assert.match(replayed.label, /already sent/i);
});

await test("describeDelivery settled removes pending and is not a live announcement", () => {
  const settled = describeDelivery(vm({ phase: RELIABLE_SEND_PHASE.SETTLED }));
  assert.equal(settled.key, DELIVERY_KEY.SETTLED);
  assert.equal(settled.pending, false);
  assert.equal(settled.live, "off");
});

await test("describeDelivery separates known-not-sent from ambiguous-unknown", () => {
  const notSent = describeDelivery(vm({
    phase: RELIABLE_SEND_PHASE.FAILED_RETRYABLE,
    failure: { category: "temporary_unavailable", retryable: true, ambiguous: false, delivery: "not_sent", reason: "x" },
  }));
  const unknown = describeDelivery(vm({
    phase: RELIABLE_SEND_PHASE.FAILED_RETRYABLE,
    failure: { category: "network_ambiguous", retryable: true, ambiguous: true, delivery: "unknown", reason: "x" },
  }));
  assert.equal(notSent.key, DELIVERY_KEY.NOT_SENT);
  assert.equal(unknown.key, DELIVERY_KEY.UNKNOWN);
  assert.notEqual(notSent.tone, unknown.tone);
  // failures are actionable → assertive, but not pending overlays
  assert.equal(unknown.live, "assertive");
  assert.equal(notSent.pending, false);
});

await test("describeDelivery terminal failure never masquerades as pending", () => {
  const terminal = describeDelivery(vm({
    phase: RELIABLE_SEND_PHASE.FAILED_TERMINAL,
    failure: { category: "access_denied", retryable: false, ambiguous: false, delivery: "not_sent", reason: "x" },
  }));
  assert.equal(terminal.pending, false);
  assert.equal(terminal.key, DELIVERY_KEY.NOT_SENT);
});

await test("describeDelivery offline-before-dispatch is not-sent, offline-after is uncertain", () => {
  const before = describeDelivery(vm({
    phase: RELIABLE_SEND_PHASE.OFFLINE_BLOCKED,
    failure: { category: "offline_before_dispatch", retryable: true, ambiguous: false, delivery: "not_sent", reason: "x" },
  }));
  const after = describeDelivery(vm({
    phase: RELIABLE_SEND_PHASE.OFFLINE_BLOCKED,
    failure: { category: "offline_after_dispatch", retryable: true, ambiguous: true, delivery: "unknown", reason: "x" },
  }));
  assert.equal(before.key, DELIVERY_KEY.OFFLINE);
  assert.equal(after.key, DELIVERY_KEY.UNKNOWN);
});

await test("describeDelivery reports Retrying on a second submitting attempt", () => {
  const retrying = describeDelivery(vm({ phase: RELIABLE_SEND_PHASE.SUBMITTING, attemptCount: 2 }));
  assert.equal(retrying.key, DELIVERY_KEY.RETRYING);
  assert.equal(retrying.pending, true);
});

await test("live-region politeness matrix: progress polite, actionable failure assertive, quiet otherwise (§11)", () => {
  assert.equal(describeDelivery(vm({ phase: RELIABLE_SEND_PHASE.SUBMITTING })).live, "polite");
  assert.equal(describeDelivery(vm({ phase: RELIABLE_SEND_PHASE.RECONCILING })).live, "polite");
  assert.equal(describeDelivery(vm({ phase: RELIABLE_SEND_PHASE.SETTLED })).live, "off");
  assert.equal(describeDelivery(vm({ phase: RELIABLE_SEND_PHASE.IDLE })).live, "off");
  assert.equal(describeDelivery(vm({
    phase: RELIABLE_SEND_PHASE.FAILED_TERMINAL,
    failure: { category: "access_denied", retryable: false, ambiguous: false, delivery: "not_sent", reason: "x" },
  })).live, "assertive");
});

// --- attachment lifecycle --------------------------------------------------

await test("describeAttachmentDraft shows real bounded percent only when progress is real", () => {
  const withProgress = describeAttachmentDraft({ phase: ATTACHMENT_STAGE_PHASE.STAGING, name: "a.png", mimeType: "image/png", sizeBytes: 2048, progress: 0.5 });
  const indeterminate = describeAttachmentDraft({ phase: ATTACHMENT_STAGE_PHASE.STAGING, name: "a.png", mimeType: "image/png", sizeBytes: 2048, progress: 0 });
  assert.equal(withProgress.progressPercent, 50);
  assert.equal(withProgress.indeterminate, false);
  assert.equal(indeterminate.progressPercent, null);
  assert.equal(indeterminate.indeterminate, true);
});

await test("describeAttachmentDraft covers verifying/ready/failure/finalizing/committed", () => {
  const verifying = describeAttachmentDraft({ phase: ATTACHMENT_STAGE_PHASE.VERIFYING, name: "a", mimeType: "application/pdf", sizeBytes: 10 });
  const ready = describeAttachmentDraft({ phase: ATTACHMENT_STAGE_PHASE.READY, name: "a", mimeType: "application/pdf", sizeBytes: 10 });
  const retry = describeAttachmentDraft({ phase: ATTACHMENT_STAGE_PHASE.RETRYABLE_FAILURE, name: "a", mimeType: "application/pdf", sizeBytes: 10, failure: { category: "attachment_storage_unavailable", retryable: true, reason: "Storage unavailable." } });
  const terminal = describeAttachmentDraft({ phase: ATTACHMENT_STAGE_PHASE.TERMINAL_REJECTION, name: "a", mimeType: "application/pdf", sizeBytes: 10, failure: { category: "attachment_rejected", retryable: false, reason: "Rejected." } });
  const finalizing = describeAttachmentDraft({ phase: ATTACHMENT_STAGE_PHASE.FINALIZING, name: "a", mimeType: "application/pdf", sizeBytes: 10 });
  const committed = describeAttachmentDraft({ phase: ATTACHMENT_STAGE_PHASE.COMMITTED, name: "a", mimeType: "application/pdf", sizeBytes: 10 });
  assert.equal(verifying.key, ATTACHMENT_DISPLAY_KEY.VERIFYING);
  assert.equal(ready.key, ATTACHMENT_DISPLAY_KEY.READY);
  assert.equal(ready.canRemove, true);
  assert.equal(retry.key, ATTACHMENT_DISPLAY_KEY.FAILED_RETRYABLE);
  assert.equal(retry.failureReason, "Storage unavailable.");
  assert.equal(terminal.key, ATTACHMENT_DISPLAY_KEY.FAILED_TERMINAL);
  assert.equal(finalizing.canRemove, false);
  assert.equal(committed.key, ATTACHMENT_DISPLAY_KEY.COMMITTED);
  assert.equal(committed.canRemove, false);
});

await test("describeAttachmentDraft returns null with no attachment", () => {
  assert.equal(describeAttachmentDraft(null), null);
});

// --- committed (canonical) attachment display ------------------------------

await test("mapCommittedAttachment yields safe display and drops secrets", () => {
  const mapped = mapCommittedAttachment({
    id: UUID_A, stageId: UUID_B, ordinal: 0, name: "receipt.pdf", mediaClass: "document", mimeType: "application/pdf", sizeBytes: 12345,
  });
  assert.equal(mapped.attachmentId, UUID_A);
  assert.equal(mapped.name, "receipt.pdf");
  assert.equal(mapped.mediaClass, "document");
  assert.equal(mapped.sizeLabel, "12 KB");
  const serialized = JSON.stringify(mapped);
  assert.equal(serialized.includes(UUID_B), false, "stageId must not appear");
  assert.equal(serialized.includes("ordinal"), false, "ordinal must not appear");
});

await test("mapCommittedAttachment rejects missing id or name", () => {
  assert.equal(mapCommittedAttachment({ name: "x" }), null);
  assert.equal(mapCommittedAttachment({ id: UUID_A }), null);
  assert.equal(mapCommittedAttachment(null), null);
});

// --- control mapping -------------------------------------------------------

await test("mapComposerViewModel maps real controls to available events and hides otherwise", () => {
  const props = mapComposerViewModel(vm({
    canSubmit: true,
    sendControl: { truth: "real", event: "send", reason: null },
    attachControl: { truth: "real", event: "attach", reason: null },
    retryControl: { truth: "honestly_unavailable", event: null, reason: "No retryable send is ready." },
  }));
  assert.equal(props.sendControl.available, true);
  assert.equal(props.sendControl.event, "send");
  assert.equal(props.attachControl.available, true);
  assert.equal(props.attachControl.event, "attach");
  assert.equal(props.retryControl.available, false);
  assert.equal(props.retryControl.event, null);
});

await test("mapComposerViewModel distinguishes posting-closed from offline and transient", () => {
  // Fundamentally closed channel: writeAvailable false (event null).
  const disabled = mapComposerViewModel(vm({
    sendControl: { truth: "honestly_unavailable", event: null, reason: "Posting is unavailable for this channel." },
  }));
  assert.equal(disabled.writable, false);
  assert.equal(disabled.postingClosed, true);
  assert.equal(disabled.postingLabel, "Posting is unavailable for this channel.");

  // Writable channel but offline: writeAvailable true (event "send"). The
  // offline banner owns the message; posting is NOT reported as closed.
  const offline = mapComposerViewModel(vm({
    offline: true,
    sendControl: { truth: "honestly_unavailable", event: "send", reason: "A valid draft and settled prior action are required." },
  }));
  assert.equal(offline.writable, true);
  assert.equal(offline.postingClosed, false);
  assert.equal(offline.postingLabel, null);

  // Writable channel, empty draft (transient): writable, no scary banner.
  const transient = mapComposerViewModel(vm({
    sendControl: { truth: "honestly_unavailable", event: "send", reason: "A valid draft and settled prior action are required." },
  }));
  assert.equal(transient.writable, true);
  assert.equal(transient.postingClosed, false);
  assert.equal(transient.postingLabel, null);
});

await test("mapComposerViewModel emits pending only for pending phases", () => {
  const submitting = mapComposerViewModel(vm({
    phase: RELIABLE_SEND_PHASE.SUBMITTING,
    pendingMessage: { text: "hello", replyToMessageId: null, delivery: "dispatch_unconfirmed" },
  }));
  assert.ok(submitting.pending);
  assert.equal(submitting.pending.text, "hello");
  const failed = mapComposerViewModel(vm({
    phase: RELIABLE_SEND_PHASE.FAILED_RETRYABLE,
    pendingMessage: { text: "hello", replyToMessageId: null, delivery: "dispatch_unconfirmed" },
    failure: { category: "network_ambiguous", retryable: true, ambiguous: true, delivery: "unknown", reason: "Delivery is uncertain." },
  }));
  assert.equal(failed.pending, null, "a failed action is not a pending overlay");
  assert.equal(failed.failure.delivery, "unknown");
});

// --- integration with a genuine controller view model + leakage guard ------

await test("adapter consumes a genuine controller VM without leaking secrets", async () => {
  const stageReceipt = {
    version: 1, stageId: UUID_B, actionKey: UUID_A,
    target: { verseId: 5, roomId: 6, channelId: 7 }, ordinal: 0,
    attachment: { name: "secret.png", mediaClass: "image", mimeType: "image/png", sizeBytes: 4096 },
    status: "verified", expiresAt: new Date(Date.now() + 60000).toISOString(), replayed: false,
  };
  const controller = createReliableSendController({
    transport: {
      async send() { throw new Error("not used"); },
      async stageAttachment() { return stageReceipt; },
    },
    uuidGenerator: () => UUID_A,
    draftMemory: createScopedDraftMemory(),
  });
  controller.bindScope({ accountId: 9, verseId: 5, roomId: 6, channelId: 7 }, { isOnline: true, canWrite: true });
  const file = { name: "secret.png", type: "image/png", size: 4096 };
  await controller.selectAttachments([file]);
  const props = mapComposerViewModel(controller.getViewModel());
  assert.ok(props.attachment);
  assert.equal(props.attachment.key, ATTACHMENT_DISPLAY_KEY.READY);
  assert.equal(props.attachment.name, "secret.png");
  const serialized = JSON.stringify(props);
  assert.equal(serialized.includes(UUID_B), false, "stageId must never reach presentation");
  assert.equal(serialized.includes("expiresAt"), false, "expiry must not reach presentation");
  controller.dispose();
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
