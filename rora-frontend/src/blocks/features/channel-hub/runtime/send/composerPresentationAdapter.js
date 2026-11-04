// Channel Hub Switchboard — composer presentation adapter (Phase 4A-R4B).
//
// PURE + ISOLATED. No React, no network, no Date.now, no Math.random, no
// storage. Maps the frozen R4A reliable-send controller view model into the
// presentation-neutral props the accepted Switchboard composer renders, and
// maps a committed attachment descriptor into a safe canonical display shape.
//
// Authority law (inherited): this module decides nothing about permission. It
// only translates controller truth into human language. It NEVER surfaces a
// signed URL, bucket, object key, hash, stage/action/message ID, request body,
// token, or raw error into presentation data. Internal terms (idempotency,
// receipt, fingerprint, stage UUID) never appear in composer copy.

import {
  RELIABLE_SEND_PHASE,
  ATTACHMENT_STAGE_PHASE,
} from "./reliableSendController.js";

// ---------------------------------------------------------------------------
// Small pure formatters.
// ---------------------------------------------------------------------------

export function formatAttachmentBytes(sizeBytes) {
  const n = Number(sizeBytes);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0).replace(/\.0$/, "")} KB`;
  return `${(n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0).replace(/\.0$/, "")} MB`;
}

// Media class for a committed descriptor (server truth) or a draft mime type.
// Display only — never an authority signal.
export function mediaClassLabel({ mediaClass, mimeType } = {}) {
  if (mediaClass === "image") return "Image";
  if (mediaClass === "document") return "Document";
  const type = String(mimeType || "").toLowerCase();
  if (type.startsWith("image/")) return "Image";
  if (type === "application/pdf") return "PDF";
  if (type === "text/plain") return "Text file";
  return "File";
}

function derivedMediaClass({ mediaClass, mimeType } = {}) {
  if (mediaClass === "image" || mediaClass === "document") return mediaClass;
  return String(mimeType || "").toLowerCase().startsWith("image/") ? "image" : "document";
}

// ---------------------------------------------------------------------------
// Delivery truth → one honest, non-technical presentation. `tone` is a
// non-color status token (a11y §11): distinctions never rely on color alone.
// ---------------------------------------------------------------------------

export const DELIVERY_KEY = Object.freeze({
  IDLE: "idle",
  SUBMITTING: "submitting",
  ACCEPTED_CREATED: "accepted_created",
  ACCEPTED_REPLAYED: "accepted_replayed",
  RECONCILING: "reconciling",
  SETTLED: "settled",
  NOT_SENT: "not_sent",
  UNKNOWN: "unknown",
  RETRYING: "retrying",
  OFFLINE: "offline",
  CANCELLED: "cancelled",
});

// A pending overlay is shown ONLY for these phases; settlement removes it.
const PENDING_PHASES = new Set([
  RELIABLE_SEND_PHASE.SUBMITTING,
  RELIABLE_SEND_PHASE.ACCEPTED_CREATED,
  RELIABLE_SEND_PHASE.ACCEPTED_REPLAYED,
  RELIABLE_SEND_PHASE.RECONCILING,
]);

export function describeDelivery(viewModel) {
  const phase = viewModel?.phase || RELIABLE_SEND_PHASE.IDLE;
  const failure = viewModel?.failure || null;
  const retrying = phase === RELIABLE_SEND_PHASE.SUBMITTING && (viewModel?.attemptCount || 0) > 1;

  switch (phase) {
    case RELIABLE_SEND_PHASE.SUBMITTING:
      return retrying
        ? { key: DELIVERY_KEY.RETRYING, tone: "progress", label: "Retrying…", live: "polite", pending: true }
        : { key: DELIVERY_KEY.SUBMITTING, tone: "progress", label: "Sending…", live: "polite", pending: true };
    case RELIABLE_SEND_PHASE.ACCEPTED_CREATED:
      return { key: DELIVERY_KEY.ACCEPTED_CREATED, tone: "progress", label: "Sent — placing in the conversation…", live: "polite", pending: true };
    case RELIABLE_SEND_PHASE.ACCEPTED_REPLAYED:
      return { key: DELIVERY_KEY.ACCEPTED_REPLAYED, tone: "progress", label: "Already sent — placing in the conversation…", live: "polite", pending: true };
    case RELIABLE_SEND_PHASE.RECONCILING:
      return { key: DELIVERY_KEY.RECONCILING, tone: "progress", label: "Sent — appearing in the conversation…", live: "polite", pending: true };
    case RELIABLE_SEND_PHASE.SETTLED:
      return { key: DELIVERY_KEY.SETTLED, tone: "settled", label: "Sent", live: "off", pending: false };
    case RELIABLE_SEND_PHASE.CANCELLED:
      return { key: DELIVERY_KEY.CANCELLED, tone: "neutral", label: "Sending stopped", live: "off", pending: false };
    case RELIABLE_SEND_PHASE.REVIEW_PENDING:
      return { key: 'review_pending', tone: 'warning', label: 'Waiting for review status', live: 'polite', pending: false };
    case RELIABLE_SEND_PHASE.OFFLINE_BLOCKED:
      return failure?.ambiguous
        ? { key: DELIVERY_KEY.UNKNOWN, tone: "warning", label: "Delivery uncertain — you can retry safely", live: "assertive", pending: false }
        : { key: DELIVERY_KEY.OFFLINE, tone: "warning", label: "Offline — not sent", live: "assertive", pending: false };
    case RELIABLE_SEND_PHASE.FAILED_RETRYABLE:
      return failure?.ambiguous
        ? { key: DELIVERY_KEY.UNKNOWN, tone: "warning", label: "Delivery uncertain — you can retry safely", live: "assertive", pending: false }
        : { key: DELIVERY_KEY.NOT_SENT, tone: "error", label: "Not sent", live: "assertive", pending: false };
    case RELIABLE_SEND_PHASE.FAILED_TERMINAL:
      if (failure?.category === 'committed_unavailable') return { key: 'sent_unavailable', tone: 'neutral', label: 'This message is no longer available.', live: 'polite', pending: false };
      return failure?.ambiguous
        ? { key: DELIVERY_KEY.UNKNOWN, tone: 'warning', label: 'Delivery uncertain — check status', live: 'assertive', pending: false }
        : { key: DELIVERY_KEY.NOT_SENT, tone: "error", label: "Not sent", live: "assertive", pending: false };
    default:
      return { key: DELIVERY_KEY.IDLE, tone: "neutral", label: "", live: "off", pending: false };
  }
}

// ---------------------------------------------------------------------------
// Attachment draft (staging lifecycle) → chip presentation.
// ---------------------------------------------------------------------------

export const ATTACHMENT_DISPLAY_KEY = Object.freeze({
  SELECTED: "selected",
  UPLOADING: "uploading",
  VERIFYING: "verifying",
  READY: "ready",
  FAILED_RETRYABLE: "failed_retryable",
  FAILED_TERMINAL: "failed_terminal",
  ABANDONED: "abandoned",
  FINALIZING: "finalizing",
  COMMITTED: "committed",
});

// Real bounded progress only when the transport reported it; otherwise
// indeterminate. Never fabricate a percentage (§9.2).
export function describeAttachmentDraft(attachment) {
  if (!attachment) return null;
  const phase = attachment.phase;
  const hasProgress = typeof attachment.progress === "number" && attachment.progress > 0 && attachment.progress < 1;
  const base = {
    id: typeof attachment.id === "string" ? attachment.id : null,
    name: String(attachment.name || "attachment"),
    mediaClass: derivedMediaClass(attachment),
    mediaLabel: mediaClassLabel(attachment),
    sizeLabel: formatAttachmentBytes(attachment.sizeBytes),
    // A picked image's local object URL only (blob:), for its preview.
    previewUrl: typeof attachment.previewUrl === "string" && attachment.previewUrl.startsWith("blob:") ? attachment.previewUrl : null,
    // never surface stageId/expiresAt/hash/object key to presentation
  };
  switch (phase) {
    case ATTACHMENT_STAGE_PHASE.SELECTED:
    case ATTACHMENT_STAGE_PHASE.VALIDATING:
      return { ...base, key: ATTACHMENT_DISPLAY_KEY.SELECTED, statusLabel: "Preparing…", indeterminate: true, progressPercent: null, canRemove: true, busy: true, failureReason: null };
    case ATTACHMENT_STAGE_PHASE.STAGING:
      return {
        ...base,
        key: ATTACHMENT_DISPLAY_KEY.UPLOADING,
        statusLabel: hasProgress ? `Uploading ${Math.round(attachment.progress * 100)}%` : "Uploading…",
        indeterminate: !hasProgress,
        progressPercent: hasProgress ? Math.round(attachment.progress * 100) : null,
        canRemove: true,
        busy: true,
        failureReason: null,
      };
    case ATTACHMENT_STAGE_PHASE.VERIFYING:
      return { ...base, key: ATTACHMENT_DISPLAY_KEY.VERIFYING, statusLabel: "Verifying…", indeterminate: true, progressPercent: null, canRemove: true, busy: true, failureReason: null };
    case ATTACHMENT_STAGE_PHASE.READY:
      return { ...base, key: ATTACHMENT_DISPLAY_KEY.READY, statusLabel: "Ready to send", indeterminate: false, progressPercent: null, canRemove: true, busy: false, failureReason: null };
    case ATTACHMENT_STAGE_PHASE.RETRYABLE_FAILURE:
      return { ...base, key: ATTACHMENT_DISPLAY_KEY.FAILED_RETRYABLE, statusLabel: "Upload failed", indeterminate: false, progressPercent: null, canRemove: true, busy: false, failureReason: attachment.failure?.reason || "The attachment could not be staged." };
    case ATTACHMENT_STAGE_PHASE.TERMINAL_REJECTION:
      return { ...base, key: ATTACHMENT_DISPLAY_KEY.FAILED_TERMINAL, statusLabel: "Attachment rejected", indeterminate: false, progressPercent: null, canRemove: true, busy: false, failureReason: attachment.failure?.reason || "The attachment was rejected." };
    case ATTACHMENT_STAGE_PHASE.ABANDONED_CLEANUP_PENDING:
      return { ...base, key: ATTACHMENT_DISPLAY_KEY.ABANDONED, statusLabel: "Removed", indeterminate: false, progressPercent: null, canRemove: false, busy: false, failureReason: null };
    case ATTACHMENT_STAGE_PHASE.FINALIZING:
      return { ...base, key: ATTACHMENT_DISPLAY_KEY.FINALIZING, statusLabel: "Sending…", indeterminate: true, progressPercent: null, canRemove: false, busy: true, failureReason: null };
    case ATTACHMENT_STAGE_PHASE.COMMITTED:
    case ATTACHMENT_STAGE_PHASE.REPLAYED:
      return { ...base, key: ATTACHMENT_DISPLAY_KEY.COMMITTED, statusLabel: "Sent", indeterminate: false, progressPercent: null, canRemove: false, busy: false, failureReason: null };
    default:
      return { ...base, key: ATTACHMENT_DISPLAY_KEY.SELECTED, statusLabel: "", indeterminate: true, progressPercent: null, canRemove: true, busy: false, failureReason: null };
  }
}

// ---------------------------------------------------------------------------
// Control descriptors. The controller emits {truth, event, reason}. The
// composer needs a presentation-neutral {available, reason, event} where
// `event` names the controller method the component must call. `available`
// is true ONLY for controller truth === "real".
// ---------------------------------------------------------------------------

function mapControl(control) {
  const truth = control?.truth === "real" ? "real" : "honestly_unavailable";
  return {
    available: truth === "real",
    event: truth === "real" ? (control?.event || null) : null,
    reason: typeof control?.reason === "string" ? control.reason : null,
    checkOnly: control?.checkOnly === true,
  };
}

// ---------------------------------------------------------------------------
// Committed (canonical) attachment descriptor → safe display. Input is the
// server receipt attachment shape {id, stageId, ordinal, name, mediaClass,
// mimeType, sizeBytes} OR a canonical stage-message attachment of the same
// safe shape. Output NEVER includes stageId/ordinal/url/key/hash.
// ---------------------------------------------------------------------------

export function mapCommittedAttachment(descriptor) {
  if (!descriptor || typeof descriptor !== "object") return null;
  const attachmentId = typeof descriptor.id === "string" ? descriptor.id : (typeof descriptor.attachmentId === "string" ? descriptor.attachmentId : null);
  const name = typeof descriptor.name === "string" && descriptor.name ? descriptor.name.slice(0, 255) : null;
  if (!attachmentId || !name) return null;
  return {
    attachmentId,
    name,
    mediaClass: derivedMediaClass(descriptor),
    mediaLabel: mediaClassLabel(descriptor),
    mimeType: typeof descriptor.mimeType === "string" ? descriptor.mimeType.slice(0, 128) : "",
    sizeLabel: formatAttachmentBytes(descriptor.sizeBytes),
  };
}

// ---------------------------------------------------------------------------
// The composer props object — the single presentation-neutral projection the
// controlled SwitchboardComposerFrame consumes. Events are named; the hook/
// component maps each name to the matching controller method.
// ---------------------------------------------------------------------------

export function mapComposerViewModel(viewModel) {
  const vm = viewModel || {};
  // Writability = the channel fundamentally allows this actor to post (server
  // `postingState === "enabled"`). The controller signals it through the send
  // control's `event` ("send" whenever writeAvailable, regardless of whether a
  // valid draft is ready). This must NOT be conflated with the transient
  // "can't send right now" (empty draft / prior action still reconciling): the
  // textarea stays editable when writable even while Send is unavailable.
  const rawSend = vm.sendControl || {};
  const writable = rawSend.event === "send" || rawSend.truth === "real";
  const postingClosed = !writable && vm.offline !== true;
  const delivery = describeDelivery(vm);
  const attachments = (Array.isArray(vm.draft?.attachments) ? vm.draft.attachments : []).map(describeAttachmentDraft).filter(Boolean);
  const attachment = attachments[0] || null;
  const failure = vm.failure
    ? {
        reason: vm.failure.reason || "The message was not sent.",
        retryable: vm.failure.retryable === true,
        ambiguous: vm.failure.ambiguous === true,
        retryAfterMs: Number.isFinite(vm.failure.retryAfterMs) ? vm.failure.retryAfterMs : null,
        delivery: vm.failure.delivery === "unknown" ? "unknown" : "not_sent",
        guidelines: vm.failure.guidelines === true,
      }
    : null;
  const pending = vm.pendingMessage && delivery.pending
    ? {
        text: typeof vm.pendingMessage.text === "string" ? vm.pendingMessage.text : "",
        deliveryKey: delivery.key,
        deliveryLabel: delivery.label,
        tone: delivery.tone,
        confirmed: Boolean(vm.receipt),
        attachments,
      }
    : null;

  return Object.freeze({
    version: 1,
    storageNotice: typeof vm.draft?.storageNotice === "string" ? vm.draft.storageNotice : null,
    draftText: typeof vm.draft?.text === "string" ? vm.draft.text : "",
    replyToMessageId: vm.draft?.replyToMessageId || null,
    canSubmit: vm.canSubmit === true,
    writable,
    offline: vm.offline === true,
    sendControl: mapControl(vm.sendControl),
    retryControl: mapControl(vm.retryControl),
    attachControl: mapControl(vm.attachControl),
    attachment,
    attachments,
    attachmentLimit: Number.isSafeInteger(vm.attachmentLimit) && vm.attachmentLimit > 0 ? vm.attachmentLimit : 1,
    pending,
    failure,
    savedMessage: vm.savedMessage || null,
    review: vm.review || null,
    delivery,
    postingClosed,
    postingLabel: postingClosed ? (typeof rawSend.reason === "string" ? rawSend.reason : null) : null,
  });
}

export const __test = Object.freeze({ mapControl, derivedMediaClass, PENDING_PHASES });
