import { describeHubAttachment as describeAttachment, sameHubAttachmentSource as sameAttachmentSource, isProviderGifAttachment, providerGifAttachment } from '../../../../../main/messages/lib/hubProviderGif.js';
import { attachmentRules } from "../../../../../main/messages/lib/attachmentTypes.js";
import { unusableFileCode, unusableFileMessage } from '../../../../../platform/mediaRefusal.js';
import { isHubTerminalState } from './hubTerminalRecovery.js';
import { CHANNEL_HUB_STAGE_SLOTS } from "../../../../../main/messages/lib/channelHubAttachmentRelease.js";
import { heldTextDisposition, HELD_TEXT_COPY, HELD_TEXT_UNKNOWN_COPY } from '../../../../../platform/heldText.js';
import {
  HUB_MAX_ATTACHMENTS,
  HUB_SEND_RECEIPT_STATUS,
  createHubSendAction,
  parseHubAttachmentStageReceipt,
} from "../../contracts/sendRetryContract.js";
import {
  composerScopeKey,
  createScopedDraftMemory,
  normalizeComposerScope,
} from "./scopedDraftMemory.js";

export const RELIABLE_SEND_PHASE = Object.freeze({
  IDLE: "idle",
  SUBMITTING: "submitting",
  ACCEPTED_CREATED: "accepted_created",
  ACCEPTED_REPLAYED: "accepted_replayed",
  RECONCILING: "reconciling",
  SETTLED: "settled",
  FAILED_RETRYABLE: "failed_retryable",
  FAILED_TERMINAL: "failed_terminal",
  CANCELLED: "cancelled",
  OFFLINE_BLOCKED: "offline_blocked",
  REVIEW_PENDING: "review_pending",
});

export const ATTACHMENT_STAGE_PHASE = Object.freeze({
  SELECTED: "selected",
  VALIDATING: "validating",
  STAGING: "staging",
  VERIFYING: "verifying",
  READY: "ready",
  RETRYABLE_FAILURE: "retryable_failure",
  TERMINAL_REJECTION: "terminal_rejection",
  ABANDONED_CLEANUP_PENDING: "abandoned_cleanup_pending",
  FINALIZING: "finalizing",
  COMMITTED: "committed",
  REPLAYED: "replayed",
});

const ACTIVE_PHASES = new Set([
  RELIABLE_SEND_PHASE.SUBMITTING,
  RELIABLE_SEND_PHASE.ACCEPTED_CREATED,
  RELIABLE_SEND_PHASE.ACCEPTED_REPLAYED,
  RELIABLE_SEND_PHASE.RECONCILING,
  RELIABLE_SEND_PHASE.FAILED_RETRYABLE,
  RELIABLE_SEND_PHASE.FAILED_TERMINAL,
  RELIABLE_SEND_PHASE.OFFLINE_BLOCKED,
  RELIABLE_SEND_PHASE.REVIEW_PENDING,
]);
const MAX_ACTION_SCOPES = 8;
const MAX_CANONICAL_IDS = 200;
const MAX_ATTACHMENT_BYTES = attachmentRules("channelHub").maxBytes;
const ALLOWED_ATTACHMENT_TYPES = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf", "text/plain",
]);

function uuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    .test(String(value || ""));
}

function freezeAction(action) {
  Object.freeze(action.target);
  action.attachments.forEach(Object.freeze);
  Object.freeze(action.attachments);
  return Object.freeze(action);
}

function safeFailureReason(category) {
  const reasons = {
    retry_limit: "Retry limit reached. The original message remains here; check the channel before starting another message.",
    storage_unavailable: "This device cannot save this message safely. Your draft is still here.",
    offline_before_dispatch: "Offline — this message was not sent.",
    offline_after_dispatch: "Connection changed after dispatch; delivery is uncertain. Retry safely after reconnecting.",
    network_ambiguous: "Delivery was not confirmed. Check delivery before deciding whether to send a new message.",
    cancelled_ambiguous: "The local request stopped; the canonical channel remains final.",
    scope_changed_ambiguous: "The target changed while sending. Return here to retry safely.",
    rate_limited: "Sending is temporarily rate limited.",
    temporary_unavailable: "Messaging is temporarily unavailable.",
    receipt_invalid: "The server result could not be verified. Retry safely.",
    unauthenticated: "Your session must be restored before sending.",
    csrf_rejected: "The request could not be verified.",
    access_denied: "You cannot post to this channel.",
    target_unavailable: "This channel is no longer available.",
    committed_unavailable: "This message is no longer available.",
    idempotency_conflict: "This send identity conflicts with its original message.",
    attachment_unavailable: "The staged attachment is no longer available.",
    invalid_action: "This message is not valid for sending.",
    invalid_or_rejected: "The message was rejected and was not sent.",
    content_refused: "This message can't be sent",
    text_screening_unavailable: "This can't be sent right now. Try again.",
    review_unsent: "This message wasn't sent. Your text is kept here.",
    review_unavailable: "Couldn't check this message. Your saved text is kept; try checking again.",
    cancelled_local: "Sending was cancelled locally.",
  };
  return reasons[category] || "The message was not sent.";
}

function safeAttachmentFailureReason(category) {
  if (unusableFileCode(category)) return unusableFileMessage(category);
  const reasons = {
    attachment_network_ambiguous: "Upload confirmation was interrupted. Retry safely with the same staging identity.",
    attachment_storage_unavailable: "Private attachment storage is temporarily unavailable.",
    attachment_rate_limited: "Attachment staging is temporarily rate limited.",
    attachment_action_conflict: "This staging identity conflicts with a different file.",
    attachment_receipt_invalid: "The server's verification receipt could not be confirmed.",
    attachment_rejected: "The attachment was rejected by server verification.",
    attachment_cancelled: "Attachment staging was cancelled locally.",
    target_unavailable: "This channel is no longer available.",
    access_denied: "You cannot attach files in this channel.",
    unauthenticated: "Your session must be restored before staging an attachment.",
  };
  return reasons[category] || "The attachment could not be staged.";
}

// A picked image's own pixels, for the composer to show while it stages and
// until it is sent or removed. Local only: never sent and never stored.
function localPreviewUrl(file, mimeType) {
  if (isProviderGifAttachment(file)) return file.gif.previewUrl || file.gif.url;
  if (!mimeType.startsWith("image/") || typeof Blob === "undefined" || !(file instanceof Blob)) return null;
  try {
    return typeof URL?.createObjectURL === "function" ? URL.createObjectURL(file) : null;
  } catch {
    return null;
  }
}

function releasePreview(record) {
  if (!record?.previewUrl) return;
  if (record.previewUrl.startsWith('blob:')) { try { URL.revokeObjectURL(record.previewUrl); } catch { /* already released */ } }
  record.previewUrl = null;
}

function validateLocalAttachment(file) {
  if (isProviderGifAttachment(file)) {
    providerGifAttachment(file.gif);
    return { name: 'GIF', mimeType: 'image/gif', sizeBytes: null };
  }
  if (!file || typeof file.name !== "string" || typeof file.type !== "string") {
    const error = new Error("One attachment is required");
    error.code = "attachment_invalid";
    throw error;
  }
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
    const error = new Error(file.size > MAX_ATTACHMENT_BYTES ? `Attachment exceeds ${MAX_ATTACHMENT_BYTES.toLocaleString("en-US")} bytes` : "Attachment is empty");
    error.code = file.size > MAX_ATTACHMENT_BYTES ? "attachment_too_large" : "attachment_empty";
    throw error;
  }
  const mimeType = String(file.type).trim().toLowerCase();
  if (!ALLOWED_ATTACHMENT_TYPES.has(mimeType)) {
    const error = new Error("Unsupported attachment type");
    error.code = "attachment_type_unsupported";
    throw error;
  }
  return { name: file.name.slice(0, 255), mimeType, sizeBytes: file.size };
}

function cloneReceipt(receipt) {
  if (!receipt) return null;
  const cloned = { ...receipt, target: { ...receipt.target } };
  if (Array.isArray(receipt.attachments)) cloned.attachments = receipt.attachments.map((item) => ({ ...item }));
  return cloned;
}

export function createReliableSendController({
  transport,
  uuidGenerator = () => globalThis.crypto.randomUUID(),
  createAbortController = () => new AbortController(),
  draftMemory = createScopedDraftMemory(),
  clock = () => Date.now(),
  actionStore = null,
  stageStore = null,
  attemptTimeoutMs = 30000,
  // Attachments one message carries: the release, or a test's own (never
  // above the server's five).
  attachmentLimit = HUB_MAX_ATTACHMENTS,
} = {}) {
  if (!transport || typeof transport.send !== "function") {
    throw new TypeError("Reliable send controller requires a transport");
  }

  const maxAttachments = Math.max(1, Math.min(5, Math.trunc(Number(attachmentLimit)) || 1));
  // Stage slots per send identity: 0 alone while one is released; never
  // reused within one send, since a removed file's stage stays until cleanup.
  const maxSlot = maxAttachments > 1 ? CHANNEL_HUB_STAGE_SLOTS - 1 : 0;
  const listeners = new Set();
  const actions = new Map();
  // Per scope, the draft's attachments: one send identity, its next free
  // stage slot, and the files in the order they were picked.
  const stagedAttachments = new Map();
  const canonicalIds = new Map();
  const reviews = new Map();
  let reviewFlight = null;
  let discardFlight = null;
  let scope = null;
  let scopeKey = null;
  let online = true;
  let writeAvailable = false;
  let disposed = false;

  function keepReviews(key, value) {
    reviews.delete(key);
    reviews.set(key, value);
    while (reviews.size > MAX_ACTION_SCOPES) reviews.delete(reviews.keys().next().value);
  }

  function actionForCurrentScope() {
    return scopeKey ? actions.get(scopeKey) || null : null;
  }

  function attachmentSetForCurrentScope() {
    return scopeKey ? stagedAttachments.get(scopeKey) || null : null;
  }

  function attachmentsForCurrentScope() {
    return attachmentSetForCurrentScope()?.items || [];
  }

  function attachmentIsLive(key, record) {
    return stagedAttachments.get(key)?.items.includes(record) === true;
  }

  function abandonAttachmentSet(set) {
    for (const record of set?.items || []) abandonAttachment(record);
  }

  function persistStages(key) {
    if (!stageStore) return true;
    const set = stagedAttachments.get(key);
    if (!set || !set.items.length) { stageStore.remove(key); return true; }
    if (set.items.some(item => [ATTACHMENT_STAGE_PHASE.COMMITTED, ATTACHMENT_STAGE_PHASE.REPLAYED].includes(item.phase))) { stageStore.remove(key); return true; }
    return stageStore.save(key, { v: 1, actionKey: set.actionKey, nextSlot: set.nextSlot,
      items: set.items.map(({ id, actionKey, ordinal, metadata, source, receipt, failure }) => ({ id, actionKey, ordinal, metadata, source, receipt, failure })) });
  }

  function touchAttachment(key, set) {
    stagedAttachments.delete(key);
    stagedAttachments.set(key, set);
    while (stagedAttachments.size > MAX_ACTION_SCOPES) {
      const oldest = stagedAttachments.keys().next().value;
      abandonAttachmentSet(stagedAttachments.get(oldest));
      stagedAttachments.delete(oldest);
    }
  }

  function touchAction(key, record) {
    actions.delete(key);
    actions.set(key, record);
    while (actions.size > MAX_ACTION_SCOPES) {
      const oldest = actions.keys().next().value;
      const stale = actions.get(oldest);
      stale?.abortController?.abort();
      actions.delete(oldest);
      canonicalIds.delete(oldest);
      for (const attachment of stagedAttachments.get(oldest)?.items || []) {
        attachment.abortController?.abort();
        attachment.file = null;
        releasePreview(attachment);
      }
      stagedAttachments.delete(oldest);
    }
  }

  function currentDraft() {
    return scope ? draftMemory.load(scope) : { text: "", replyToMessageId: null, attachments: [], revision: 0 };
  }

  function canStartNew(record) {
    return !record || [RELIABLE_SEND_PHASE.SETTLED, RELIABLE_SEND_PHASE.CANCELLED].includes(record.phase);
  }

  function viewModel() {
    const draft = currentDraft();
    const record = actionForCurrentScope();
    const review = reviews.get(scopeKey) || { items: [], error: '' };
    const reviewBusy = reviewFlight?.key === scopeKey || discardFlight === scopeKey;
    const attachmentRecords = attachmentsForCurrentScope();
    const retryWaitMs = record?.failure?.retryAt == null
      ? 0
      : Math.max(0, record.failure.retryAt - clock());
    const attachmentReady = attachmentRecords.length > 0
      && attachmentRecords.every((item) => item.phase === ATTACHMENT_STAGE_PHASE.READY);
    const attachmentBlocking = attachmentRecords.some((item) => ![
      ATTACHMENT_STAGE_PHASE.READY,
      ATTACHMENT_STAGE_PHASE.COMMITTED,
      ATTACHMENT_STAGE_PHASE.REPLAYED,
    ].includes(item.phase));
    const attachmentBusy = attachmentRecords.some((item) => [
      ATTACHMENT_STAGE_PHASE.SELECTED,
      ATTACHMENT_STAGE_PHASE.VALIDATING,
      ATTACHMENT_STAGE_PHASE.STAGING,
      ATTACHMENT_STAGE_PHASE.VERIFYING,
      ATTACHMENT_STAGE_PHASE.FINALIZING,
    ].includes(item.phase));
    const attachmentActionLocked = !canStartNew(record);
    // One attachment is replaced by the next pick; more fill up to the limit.
    const attachmentsFull = maxAttachments > 1
      && attachmentRecords.length >= maxAttachments
      && !attachmentRecords.some((item) => [ATTACHMENT_STAGE_PHASE.COMMITTED, ATTACHMENT_STAGE_PHASE.REPLAYED].includes(item.phase));
    const validDraft = draft.text.length <= 2000
      && (!!draft.text.trim() || attachmentReady)
      && !attachmentBlocking;
    const canSubmit = !!scope && writeAvailable && online && validDraft && canStartNew(record) && !reviewBusy;
    const canRetry = !!record
      && [RELIABLE_SEND_PHASE.FAILED_RETRYABLE, RELIABLE_SEND_PHASE.OFFLINE_BLOCKED].includes(record.phase)
      && online
      && !reviewBusy
      && retryWaitMs === 0;
    const pending = record && [
      RELIABLE_SEND_PHASE.SUBMITTING,
      RELIABLE_SEND_PHASE.ACCEPTED_CREATED,
      RELIABLE_SEND_PHASE.ACCEPTED_REPLAYED,
      RELIABLE_SEND_PHASE.RECONCILING,
    ].includes(record.phase)
      ? {
          text: record.request.body,
          replyToMessageId: record.request.replyToMessageId,
          delivery: record.receipt ? "sent_reconciling" : "dispatch_unconfirmed",
        }
      : null;
    const failure = record?.failure
      ? {
          category: record.failure.category,
          retryable: record.failure.retryable,
          ambiguous: record.failure.ambiguous,
          retryAfterMs: retryWaitMs || null,
          delivery: record.failure.category === 'committed_unavailable' ? 'sent_unavailable' : record.failure.ambiguous ? "unknown" : "not_sent",
          reason: record.failure.ambiguous ? HELD_TEXT_UNKNOWN_COPY : safeFailureReason(record.failure.category),
          guidelines: record.failure.category === 'content_refused',
        }
      : null;

    return Object.freeze({
      version: 1,
      phase: record?.phase || RELIABLE_SEND_PHASE.IDLE,
      scope: scope ? { verseId: scope.verseId, roomId: scope.roomId, channelId: scope.channelId } : null,
      draft: {
        text: draft.text,
        storageNotice: draft.storageNotice || null,
        replyToMessageId: draft.replyToMessageId,
        attachments: attachmentRecords.map((attachmentRecord) => ({
          id: attachmentRecord.id,
          phase: attachmentRecord.phase,
          name: attachmentRecord.metadata.name,
          mimeType: attachmentRecord.metadata.mimeType,
          sizeBytes: attachmentRecord.metadata.sizeBytes,
          previewUrl: attachmentRecord.previewUrl || null,
          progress: attachmentRecord.progress,
          stageId: attachmentRecord.receipt?.stageId || null,
          expiresAt: attachmentRecord.receipt?.expiresAt || null,
          failure: attachmentRecord.failure ? {
            category: attachmentRecord.failure.category,
            retryable: attachmentRecord.failure.retryable,
            reason: safeAttachmentFailureReason(attachmentRecord.failure.category),
          } : null,
        })),
      },
      attachmentLimit: maxAttachments,
      canSubmit,
      offline: !online,
      sendControl: writeAvailable
        ? { truth: canSubmit ? "real" : "honestly_unavailable", event: "send", reason: canSubmit ? null : "A valid draft and settled prior action are required." }
        : { truth: "honestly_unavailable", event: null, reason: "Posting is unavailable for this channel." },
      retryControl: canRetry
        ? { truth: "real", event: "retry", reason: null, checkOnly: record.dispatched === true }
        : { truth: "honestly_unavailable", event: null, reason: "No retryable send is ready." },
      attachControl: typeof transport.stageAttachment === "function" && writeAvailable
        ? {
            truth: online && !attachmentBusy && !attachmentActionLocked && !attachmentsFull ? "real" : "honestly_unavailable",
            event: online && !attachmentBusy && !attachmentActionLocked && !attachmentsFull ? "attach" : null,
            reason: online
              ? (attachmentBusy || attachmentActionLocked ? "The current attachment action must settle first."
                : attachmentsFull ? `Up to ${maxAttachments} attachments per message.` : null)
              : "Reconnect before selecting an attachment.",
          }
        : {
            truth: "honestly_unavailable",
            event: null,
            reason: "Private attachment staging is unavailable for this channel.",
          },
      pendingMessage: pending,
      receipt: cloneReceipt(record?.receipt),
      acceptedStatus: record?.receipt?.status || null,
      failure,
      review: {
        items: review.items.map(item => ({ heldId: item.heldId, text: item.text, unconfirmed: item.deliveryUnconfirmed === true })),
        busy: reviewBusy, error: review.error,
        notice: review.notice || '',
        available: !!scope && online && typeof transport.listReviews === 'function',
      },
      savedMessage: record && !record.receipt && record.phase !== RELIABLE_SEND_PHASE.SETTLED ? {
        heldId: record.held?.heldId || null,
        text: record.failure?.category === 'committed_unavailable' ? '' : record.request.body,
        waiting: record.phase === RELIABLE_SEND_PHASE.REVIEW_PENDING,
        message: record.held?.state === 'held' && !record.held.deliveryUnconfirmed ? HELD_TEXT_COPY : HELD_TEXT_UNKNOWN_COPY,
        canCheck: online && !reviewBusy && record.failure?.category !== 'committed_unavailable' && record.phase !== RELIABLE_SEND_PHASE.SUBMITTING && typeof transport.readReview === 'function',
        canWithdraw: online && !reviewBusy && record.held?.state === 'held' && !record.held.deliveryUnconfirmed,
        canRevise: !reviewBusy && record.phase === RELIABLE_SEND_PHASE.FAILED_TERMINAL && record.failure?.category !== 'committed_unavailable' && record.failure?.ambiguous === false && !draft.text,
        canDismiss: !reviewBusy && !discardFlight && record.phase === RELIABLE_SEND_PHASE.FAILED_TERMINAL
          && record.failure?.ambiguous === false && isHubTerminalState(record.failure.category),
        canDiscardUnknown: !reviewBusy && record.dispatched && !record.held && !record.receipt
          && record.failure?.ambiguous === true && [RELIABLE_SEND_PHASE.FAILED_RETRYABLE, RELIABLE_SEND_PHASE.FAILED_TERMINAL, RELIABLE_SEND_PHASE.OFFLINE_BLOCKED].includes(record.phase),
        hasAttachments: record.request.attachments.length > 0,
      } : null,
      attemptCount: record?.attemptCount || 0,
    });
  }

  function persistAction(key, record) {
    if (!actionStore) return true;
    if (record.phase === RELIABLE_SEND_PHASE.SETTLED) { actionStore.remove(key); return true; }
    const { request, phase, receipt, failure, attemptCount, dispatched, createdAt, held } = record;
    return actionStore.save(key, { v: 1, request, phase, receipt, failure, attemptCount, dispatched, createdAt, held });
  }
  function publish() {
    if (disposed) return;
    for (const [key, record] of actions) persistAction(key, record);
    for (const key of stagedAttachments.keys()) persistStages(key);
    const value = viewModel();
    for (const listener of listeners) listener(value);
  }

  function markDepartedRequest(record) {
    if (!record || record.phase !== RELIABLE_SEND_PHASE.SUBMITTING) return;
    record.generation += 1;
    record.abortController?.abort();
    record.abortController = null;
    record.phase = RELIABLE_SEND_PHASE.FAILED_RETRYABLE;
    record.failure = {
      category: "scope_changed_ambiguous",
      retryable: true,
      ambiguous: true,
      retryAt: null,
    };
  }

  function abandonAttachment(record) {
    if (!record) return;
    record.generation += 1;
    record.abortController?.abort();
    record.abortController = null;
    record.file = null;
    releasePreview(record);
    if (![ATTACHMENT_STAGE_PHASE.COMMITTED, ATTACHMENT_STAGE_PHASE.REPLAYED].includes(record.phase)) {
      record.phase = ATTACHMENT_STAGE_PHASE.ABANDONED_CLEANUP_PENDING;
    }
  }

  function clearAllState() {
    reviewFlight?.abort.abort();
    reviewFlight = null;
    reviews.clear();
    for (const record of actions.values()) record.abortController?.abort();
    for (const set of stagedAttachments.values()) abandonAttachmentSet(set);
    actions.clear();
    stagedAttachments.clear();
    canonicalIds.clear();
    draftMemory.clearAll();
  }

  function applyReview(record, item) {
    record.held = item;
    const outcome = heldTextDisposition(item);
    if (outcome === 'sent') {
      // The decision proves delivery even after the ordinary receipt expires.
      // Never fabricate a stage row or resend to obtain a message id.
      record.phase = RELIABLE_SEND_PHASE.SETTLED;
      record.failure = null;
    } else if (outcome === 'unsent') {
      record.phase = RELIABLE_SEND_PHASE.FAILED_TERMINAL;
      record.failure = { category: item.state === 'cancelled' ? 'review_unsent' : 'content_refused', retryable: false, ambiguous: false };
    } else {
      record.phase = RELIABLE_SEND_PHASE.REVIEW_PENDING;
      record.failure = null;
    }
  }

  // All recovery begins with exact namespace + operation reads. An explicit
  // missing held record permits a bounded SAME-payload retry only for the
  // ordinary receipted sender. It never clears a known hold or proves delivery.
  async function checkReview({ retry = false, withdraw = false } = {}) {
    if (!scope || !online || reviewFlight || discardFlight) return null;
    if (!retry && typeof transport.readReview !== 'function' && typeof transport.listReviews !== 'function') return null;
    const key = scopeKey, record = actionForCurrentScope(), target = { ...scope };
    if (record?.failure?.category === 'committed_unavailable') return null;
    if (!record && typeof transport.listReviews !== 'function') return null;
    if (record?.phase === RELIABLE_SEND_PHASE.SUBMITTING) return null;
    const run = { key, abort: createAbortController() };
    reviewFlight = run;
    const current = () => !disposed && reviewFlight === run && scopeKey === key && (!record || actions.get(key) === record);
    const previous = reviews.get(key) || { items: [], error: '' };
    publish();
    let timer;
    try {
      const work = async () => {
        if (record && !record.receipt && !withdraw && typeof transport.readReceipt === 'function') {
          const outcome = await transport.readReceipt(record.request, { signal: run.abort.signal });
          if (!current()) return;
          if (outcome.state === 'committed_unavailable') {
            record.held = null;
            record.phase = RELIABLE_SEND_PHASE.FAILED_TERMINAL;
            record.failure = { category: 'committed_unavailable', retryable: false, ambiguous: false };
            publish(); return;
          }
          if (outcome.state === 'committed') {
            record.receipt = outcome.receipt; record.held = null; record.failure = null;
            record.phase = RELIABLE_SEND_PHASE.RECONCILING;
            publish(); return;
          }
          if (outcome.state === 'unknown' || outcome.state === 'not_received') throw Error('Delivery is not confirmed.');
          // Held decisions still use the scoped review/withdraw contract.
          // No receipt state authorizes replay of a dispatched action.
        }
        if (record && !record.receipt && typeof transport.readReview === 'function') {
          const item = withdraw
            ? await transport.withdrawReview(record.request, record.held, { signal: run.abort.signal })
            : await transport.readReview(record.request, { signal: run.abort.signal });
          if (!current()) return;
          if (item) {
            if (record.held?.heldId && record.held.heldId !== item.heldId) throw Error('Review identity changed.');
            applyReview(record, item);
            if (heldTextDisposition(item) === 'sent') keepReviews(key, { ...previous, notice: 'Your message was sent.' });
          }
          else if (record.held) throw Error('A known review is unavailable.');
          else throw Error('Delivery is not confirmed.');
          publish();
        } else if (retry) {
          // No recovery API means there is no status-first retry.
          throw Error('Review status is unavailable.');
        }
        if (typeof transport.listReviews === 'function') {
          const items = await transport.listReviews(target, { signal: run.abort.signal });
          if (!current()) return;
          keepReviews(key, { items, error: '', notice: reviews.get(key)?.notice || '' });
        }
      };
      await Promise.race([work(), new Promise((_, reject) => {
        timer = setTimeout(() => { run.abort.abort(); reject(Error('Review read interrupted.')); }, attemptTimeoutMs);
        timer.unref?.();
      })]);
    } catch (error) {
      if (current()) keepReviews(key, { ...(reviews.get(key) || previous),
        ...([401, 403].includes(error?.response?.status) ? { items: [] } : {}), error: safeFailureReason('review_unavailable') });
    } finally {
      clearTimeout(timer);
      if (reviewFlight === run) { reviewFlight = null; publish(); }
    }
    return null;
  }

  async function dispatch(record, key) {
    if (!writeAvailable || record.attemptCount >= 6 || clock() - record.createdAt > 86400000) {
      record.phase = RELIABLE_SEND_PHASE.FAILED_TERMINAL;
      record.failure = { category: writeAvailable ? 'retry_limit' : 'access_denied', retryable: false, ambiguous: record.dispatched };
      publish(); return null;
    }
    if (!online) {
      record.phase = RELIABLE_SEND_PHASE.OFFLINE_BLOCKED;
      record.failure = {
        category: record.dispatched ? "offline_after_dispatch" : "offline_before_dispatch",
        retryable: true,
        ambiguous: record.dispatched,
        retryAt: null,
      };
      publish();
      return null;
    }

    record.phase = RELIABLE_SEND_PHASE.SUBMITTING;
    record.failure = null;
    record.attemptCount += 1;
    record.generation += 1;
    const generation = record.generation;
    const abortController = createAbortController();
    record.abortController = abortController;
    record.dispatched = true;
    if (!persistAction(key, record)) {
      record.phase = RELIABLE_SEND_PHASE.FAILED_RETRYABLE;
      record.failure = { category: 'storage_unavailable', retryable: true, ambiguous: record.attemptCount > 1 };
      publish(); return null;
    }
    publish();

    try {
      let timer;
      const interrupted = () => Object.assign(new Error('Send interrupted'), { category: 'network_ambiguous', retryable: true, ambiguous: true });
      let onAbort;
      const timeout = new Promise((_, reject) => { onAbort = () => reject(interrupted()); abortController.signal.addEventListener('abort', onAbort, { once: true }); timer = setTimeout(() => { abortController.abort(); reject(interrupted()); }, attemptTimeoutMs); timer.unref?.(); });
      let receipt;
      try {
        if (actionStore?.flush && !await actionStore.flush()) throw Object.assign(Error('Saved submission unavailable.'), { retryable: true });
        if (disposed || record.generation !== generation || actions.get(key) !== record || abortController.signal.aborted) return null;
        receipt = await Promise.race([transport.send(record.request, { signal: abortController.signal }), timeout]); }
      finally { clearTimeout(timer); abortController.signal.removeEventListener("abort", onAbort); }
      if (disposed || record.generation !== generation || actions.get(key) !== record) return null;
      record.abortController = null;
      if (receipt?.held) {
        applyReview(record, receipt.held);
        const previous = reviews.get(key) || { items: [], error: '' };
        keepReviews(key, { items: [receipt.held, ...previous.items.filter(item => item.heldId !== receipt.held.heldId)], error: '' });
        publish();
        return null;
      }
      record.receipt = receipt;
      const committedStages = new Set((receipt.attachments || []).map((item) => item.stageId));
      for (const attachment of stagedAttachments.get(key)?.items || []) {
        if (!attachment.receipt?.stageId || !committedStages.has(attachment.receipt.stageId)) continue;
        attachment.phase = receipt.status === HUB_SEND_RECEIPT_STATUS.DUPLICATE
          ? ATTACHMENT_STAGE_PHASE.REPLAYED
          : ATTACHMENT_STAGE_PHASE.COMMITTED;
        // Sent: the message shows the picture now, not the composer.
        releasePreview(attachment);
      }
      record.phase = receipt.status === HUB_SEND_RECEIPT_STATUS.DUPLICATE
        ? RELIABLE_SEND_PHASE.ACCEPTED_REPLAYED
        : RELIABLE_SEND_PHASE.ACCEPTED_CREATED;
      publish();

      const seen = canonicalIds.get(key);
      if (seen?.has(receipt.messageId)) {
        record.phase = RELIABLE_SEND_PHASE.SETTLED;
      } else {
        record.phase = RELIABLE_SEND_PHASE.RECONCILING;
      }
      publish();
      return cloneReceipt(receipt);
    } catch (error) {
      if (disposed || record.generation !== generation || actions.get(key) !== record) return null;
      record.abortController = null;
      const retryable = error?.retryable === true;
      record.phase = retryable
        ? RELIABLE_SEND_PHASE.FAILED_RETRYABLE
        : RELIABLE_SEND_PHASE.FAILED_TERMINAL;
      record.failure = {
        category: String(error?.category || "invalid_or_rejected"),
        retryable,
        // A refusal of a later HTTP attempt cannot disprove the first write.
        // Only the exact .6 status read may retire that uncertainty.
        ambiguous: error?.category !== 'committed_unavailable' && (error?.ambiguous === true || record.attemptCount > 1),
        retryAt: Number.isFinite(error?.retryAfterMs)
          ? clock() + Math.max(0, error.retryAfterMs)
          : null,
      };
      publish();
      return null;
    }
  }

  async function dispatchAttachment(record, key) {
    if (!online || !record.file) return null;
    record.phase = ATTACHMENT_STAGE_PHASE.STAGING;
    record.failure = null;
    record.progress = 0;
    record.generation += 1;
    const generation = record.generation;
    const abortController = createAbortController();
    record.abortController = abortController;
    publish();
    try {
      if (stageStore) {
        record.source ||= await describeAttachment(record.file);
        if (!persistStages(key) || !await stageStore.flush()) throw Object.assign(Error('Attachment could not be saved.'), { category: 'storage_unavailable', retryable: true });
        if (disposed || record.generation !== generation || !attachmentIsLive(key, record)) return null;
      }
      const stageReceipt = await transport.stageAttachment({
        actionKey: record.actionKey,
        target: { verseId: scope.verseId, roomId: scope.roomId, channelId: scope.channelId },
        ordinal: record.ordinal,
        file: record.file,
      }, {
        signal: abortController.signal,
        onProgress(progress) {
          if (record.generation !== generation || !attachmentIsLive(key, record)) return;
          record.progress = progress;
          if (progress != null && progress >= 0.99) record.phase = ATTACHMENT_STAGE_PHASE.VERIFYING;
          publish();
        },
      });
      if (disposed || record.generation !== generation || !attachmentIsLive(key, record)) return null;
      record.abortController = null;
      record.receipt = stageReceipt;
      if (stageStore && (!persistStages(key) || !await stageStore.flush())) throw Object.assign(Error('Attachment receipt could not be saved.'), { category: 'storage_unavailable', retryable: true });
      record.file = null;
      record.progress = 1;
      record.phase = ATTACHMENT_STAGE_PHASE.READY;
      publish();
      return { ...stageReceipt, target: { ...stageReceipt.target }, attachment: { ...stageReceipt.attachment } };
    } catch (error) {
      if (disposed || record.generation !== generation || !attachmentIsLive(key, record)) return null;
      record.abortController = null;
      const retryable = error?.retryable === true;
      record.phase = retryable
        ? ATTACHMENT_STAGE_PHASE.RETRYABLE_FAILURE
        : ATTACHMENT_STAGE_PHASE.TERMINAL_REJECTION;
      record.failure = { category: String(error?.category || "attachment_rejected"), retryable };
      if (!retryable) record.file = null;
      publish();
      return null;
    }
  }

  return Object.freeze({
    bindScope(nextScope, { isOnline = online, canWrite = false } = {}) {
      const normalized = normalizeComposerScope(nextScope);
      const nextKey = composerScopeKey(normalized);
      if (scopeKey !== nextKey) { reviewFlight?.abort.abort(); reviewFlight = null; }
      const identityChanged = !normalized
        || !scope
        || normalized.accountId !== scope.accountId
        || normalized.verseId !== scope.verseId;
      if (scopeKey && scopeKey !== nextKey) markDepartedRequest(actions.get(scopeKey));
      if (scopeKey && scopeKey !== nextKey) abandonAttachmentSet(stagedAttachments.get(scopeKey));
      if (identityChanged && scope) clearAllState();
      if (!normalized) clearAllState();
      scope = normalized;
      scopeKey = nextKey;
      if (scopeKey && !actions.has(scopeKey)) {
        const saved = actionStore?.load(scopeKey);
        if (saved?.v === 1 && saved.request?.target?.channelId === normalized.channelId
          && saved.request?.target?.verseId === normalized.verseId && saved.request?.target?.roomId === normalized.roomId) {
          touchAction(scopeKey, { ...saved, generation: 0, abortController: null,
            phase: saved.receipt ? RELIABLE_SEND_PHASE.RECONCILING
              : saved.phase === RELIABLE_SEND_PHASE.FAILED_TERMINAL && saved.failure?.ambiguous === false ? saved.phase
                : saved.held ? RELIABLE_SEND_PHASE.REVIEW_PENDING : RELIABLE_SEND_PHASE.FAILED_RETRYABLE,
            failure: saved.receipt ? null : saved.phase === RELIABLE_SEND_PHASE.FAILED_TERMINAL && saved.failure?.ambiguous === false ? saved.failure
              : saved.held ? null
              : { category: 'network_ambiguous', retryable: true, ambiguous: saved.dispatched, retryAt: null } });
        }
      }
      if (scopeKey && !stagedAttachments.has(scopeKey) && !actions.has(scopeKey)) {
        const saved = stageStore?.load(scopeKey);
        if (saved?.v === 1 && uuid(saved.actionKey) && Array.isArray(saved.items) && saved.items.length <= maxAttachments
          && Number.isInteger(saved.nextSlot) && saved.nextSlot <= maxSlot + 1) {
          const items = saved.items.filter(item => item.actionKey === saved.actionKey && Number.isInteger(item.ordinal) && item.ordinal >= 0 && item.ordinal < saved.nextSlot);
          if (items.length === saved.items.length && new Set(items.map(item => item.ordinal)).size === items.length) {
            touchAttachment(scopeKey, { ...saved, items: items.map(item => {
              let receipt = null;
              try { receipt = parseHubAttachmentStageReceipt(item.receipt, { actionKey: saved.actionKey, verseId: scope.verseId, roomId: scope.roomId, channelId: scope.channelId, ordinal: item.ordinal }); } catch { /* source identity stays for reselection */ }
              if (receipt && Date.parse(receipt.expiresAt) <= clock()) receipt = null;
              return { ...item, receipt, file: null, previewUrl: null, generation: 0, abortController: null,
                phase: receipt ? ATTACHMENT_STAGE_PHASE.READY : ATTACHMENT_STAGE_PHASE.RETRYABLE_FAILURE,
                failure: receipt ? null : { category: 'attachment_reselect', retryable: true }, progress: receipt ? 1 : 0 };
            }) });
          }
        }
      }
      online = isOnline === true;
      writeAvailable = canWrite === true;
      publish();
      return viewModel();
    },
    setDraftText(text) {
      if (!scope) return viewModel();
      const record = actionForCurrentScope();
      if (record && [RELIABLE_SEND_PHASE.SETTLED, RELIABLE_SEND_PHASE.CANCELLED].includes(record.phase)) {
        actions.delete(scopeKey);
        const sent = attachmentsForCurrentScope();
        if (sent.some((attachment) => [ATTACHMENT_STAGE_PHASE.COMMITTED, ATTACHMENT_STAGE_PHASE.REPLAYED].includes(attachment.phase))) {
          sent.forEach(releasePreview);
          stagedAttachments.delete(scopeKey);
        }
      }
      const current = currentDraft();
      draftMemory.save(scope, { ...current, text: String(text ?? "") });
      publish();
      return viewModel();
    },
    setReplyTarget(messageId) {
      if (!scope) return viewModel();
      if (messageId != null && !uuid(messageId)) {
        const error = new Error("Reply target is invalid");
        error.code = "reply_target_invalid";
        throw error;
      }
      const current = currentDraft();
      draftMemory.save(scope, { ...current, replyToMessageId: messageId || null });
      publish();
      return viewModel();
    },
    async selectAttachments(attachments) {
      const files = Array.from(attachments || []);
      if (files.length === 0) return viewModel();
      // With one allowed, a pick replaces the draft's attachment; with more,
      // it adds to them under the same send identity, each in its own slot.
      const selectedScopeKey = scopeKey;
      const current = attachmentSetForCurrentScope();
      if (stageStore && current?.items.some(item => !item.receipt && !item.file && item.source)) {
        for (const file of files) {
          const source = await describeAttachment(file);
          if (disposed || selectedScopeKey !== scopeKey || current !== attachmentSetForCurrentScope()) return null;
          const record = current.items.find(item => !item.receipt && !item.file && sameAttachmentSource(item.source, source));
          if (!record) throw Error('Reselect the original attachments or remove them first.');
          record.file = file;
          await dispatchAttachment(record, scopeKey);
        }
        return viewModel();
      }
      const adds = maxAttachments > 1 && current?.items.length > 0
        && !current.items.some((item) => [ATTACHMENT_STAGE_PHASE.COMMITTED, ATTACHMENT_STAGE_PHASE.REPLAYED].includes(item.phase));
      if (files.length + (adds ? current.items.length : 0) > maxAttachments
        || (adds && current.nextSlot + files.length > maxSlot + 1)) {
        const error = new Error(maxAttachments === 1 ? "Only one attachment may be staged" : `Up to ${maxAttachments} attachments may be staged`);
        error.code = "attachment_count_invalid";
        throw error;
      }
      if (!scope || !writeAvailable || typeof transport.stageAttachment !== "function") {
        const error = new Error("Private attachment staging is unavailable");
        error.code = "attachment_unavailable";
        throw error;
      }
      if (!canStartNew(actionForCurrentScope())) {
        const error = new Error("The current send action must settle before replacing its attachment");
        error.code = "attachment_action_locked";
        throw error;
      }
      const metadata = files.map(validateLocalAttachment);
      let set = current;
      if (!adds) {
        if (current) abandonAttachmentSet(current);
        const actionKey = uuidGenerator();
        if (!uuid(actionKey)) throw new TypeError("UUID generator returned an invalid action identity");
        set = { actionKey, nextSlot: 0, items: [] };
      }
      const records = files.map((file, index) => {
        const ordinal = set.nextSlot;
        set.nextSlot += 1;
        return {
          id: `${set.actionKey}:${ordinal}`,
          actionKey: set.actionKey,
          ordinal,
          metadata: metadata[index],
          file,
          previewUrl: localPreviewUrl(file, metadata[index].mimeType),
          phase: ATTACHMENT_STAGE_PHASE.SELECTED,
          receipt: null,
          failure: null,
          progress: 0,
          generation: 0,
          abortController: null,
        };
      });
      set.items.push(...records);
      touchAttachment(scopeKey, set);
      publish();
      // One upload at a time, in the order they were picked.
      const receipts = [];
      for (const record of records) receipts.push(await dispatchAttachment(record, scopeKey));
      return records.length === 1 ? receipts[0] : receipts;
    },
    async retryAttachment(id = null) {
      const record = attachmentsForCurrentScope().find((item) => (id == null || item.id === id)
        && item.phase === ATTACHMENT_STAGE_PHASE.RETRYABLE_FAILURE && item.file);
      if (!record) return null;
      return dispatchAttachment(record, scopeKey);
    },
    // One attachment by its id, or all of them.
    removeAttachment(id = null) {
      if (!canStartNew(actionForCurrentScope())) {
        const error = new Error("The current send action must settle before removing its attachment");
        error.code = "attachment_action_locked";
        throw error;
      }
      const set = attachmentSetForCurrentScope();
      if (set) {
        const removing = set.items.filter((item) => id == null || item.id === id);
        removing.forEach(abandonAttachment);
        set.items = set.items.filter((item) => !removing.includes(item));
        if (set.items.length === 0) stagedAttachments.delete(scopeKey);
      }
      publish();
      return viewModel();
    },
    async send() {
      if (!scope || reviewFlight || discardFlight) return null;
      const existing = actionForCurrentScope();
      if (existing && ACTIVE_PHASES.has(existing.phase)) return null;
      if (!writeAvailable) return null;
      const draft = currentDraft();
      const body = draft.text.trim();
      const staged = attachmentsForCurrentScope();
      const ready = staged.length > 0 && staged.every((item) => item.phase === ATTACHMENT_STAGE_PHASE.READY);
      if (!body && !ready) return null;
      if (body.length > 2000) return null;
      if (staged.length > 0 && !ready) return null;
      if (reviews.has(scopeKey)) keepReviews(scopeKey, { ...reviews.get(scopeKey), notice: '' });
      const actionKey = (staged.length > 0 ? attachmentSetForCurrentScope().actionKey : null) || uuidGenerator();
      if (!uuid(actionKey)) throw new TypeError("UUID generator returned an invalid action identity");
      const request = freezeAction(createHubSendAction({
        actionKey,
        verseId: scope.verseId,
        roomId: scope.roomId,
        channelId: scope.channelId,
        body,
        replyToMessageId: draft.replyToMessageId,
        attachments: staged.map((attachment) => ({
          clientAttachmentId: attachment.receipt.stageId,
          name: attachment.receipt.attachment.name,
          mediaType: attachment.receipt.attachment.mimeType,
        })),
        maxAttachments,
      }));
      const record = {
        request,
        createdAt: clock(),
        phase: RELIABLE_SEND_PHASE.IDLE,
        receipt: null,
        failure: null,
        attemptCount: 0,
        generation: 0,
        abortController: null,
        dispatched: false,
      };
      if (!persistAction(scopeKey, record)) {
        record.phase = RELIABLE_SEND_PHASE.FAILED_RETRYABLE;
        record.failure = { category: 'storage_unavailable', retryable: true, ambiguous: false };
        touchAction(scopeKey, record); publish(); return null;
      }
      touchAction(scopeKey, record);
      for (const attachment of staged) attachment.phase = ATTACHMENT_STAGE_PHASE.FINALIZING;
      draftMemory.save(scope, { text: "", replyToMessageId: null, attachments: [] });
      return dispatch(record, scopeKey);
    },
    async retry() {
      if (discardFlight) return null;
      const record = actionForCurrentScope();
      if (!record || ![
        RELIABLE_SEND_PHASE.FAILED_RETRYABLE,
        RELIABLE_SEND_PHASE.OFFLINE_BLOCKED,
      ].includes(record.phase)) return null;
      if (!online) {
        record.phase = RELIABLE_SEND_PHASE.OFFLINE_BLOCKED;
        publish();
        return null;
      }
      if (record.failure?.retryAt != null && record.failure.retryAt > clock()) {
        publish();
        return null;
      }
      // A request saved before any dispatch has nothing to recover yet.
      if (!record.dispatched) return dispatch(record, scopeKey);
      return checkReview({ retry: true });
    },
    checkReview() { return checkReview(); },
    async restoreDraft({ text, replyToMessageId }) {
      if (!scope || reviewFlight || discardFlight || !canStartNew(actionForCurrentScope())) return false;
      if (attachmentsForCurrentScope().some(item => ![ATTACHMENT_STAGE_PHASE.COMMITTED, ATTACHMENT_STAGE_PHASE.REPLAYED].includes(item.phase))) {
        throw Error('Keep or remove your newer attachments before restoring this message.');
      }
      if (currentDraft().text && currentDraft().text !== text) throw Error('Keep or clear your newer draft before restoring this message.');
      const key = scopeKey;
      this.setDraftText(text); // Also retires a prior settled composer's attachment previews.
      draftMemory.save(scope, { text, replyToMessageId, attachments: [] });
      const saved = !currentDraft().storageNotice && (!actionStore?.flush || await actionStore.flush());
      publish(); return saved && scopeKey === key && !disposed;
    },
    async dismissTerminal() {
      if (!viewModel().savedMessage?.canDismiss) return false;
      const key = scopeKey, target = { ...scope }, record = actionForCurrentScope();
      const current = () => !disposed && scopeKey === key && actions.get(key) === record;
      discardFlight = key; publish();
      try {
        const unavailable = record.failure.category === 'committed_unavailable';
        if (!unavailable) {
          const draft = currentDraft();
          if (draft.text && draft.text !== record.request.body) throw Error('Keep or clear your newer draft before restoring this message.');
          draftMemory.save(target, { text: record.request.body, replyToMessageId: record.request.replyToMessageId, attachments: [] });
          if (currentDraft().storageNotice || (actionStore?.flush && !await actionStore.flush()) || !current()) return false;
        }
        if (stageStore?.removeAndFlush && !await stageStore.removeAndFlush(key)) return false;
        if (actionStore?.removeAndFlush && !await actionStore.removeAndFlush(key)) return false;
        if (!current()) return false;
        actionStore?.remove(key); stageStore?.remove(key);
        record.generation += 1; actions.delete(key);
        abandonAttachmentSet(attachmentSetForCurrentScope()); stagedAttachments.delete(key);
        keepReviews(key, { ...(reviews.get(key) || { items: [], error: '' }), notice: unavailable
          ? 'This message is no longer available.' : 'Text restored to draft. Pick attachments again before sending.' });
        return true;
      } catch (error) {
        if (current()) keepReviews(key, { ...(reviews.get(key) || { items: [] }), error: error.message });
        return false;
      } finally { discardFlight = null; publish(); }
    },
    async discardUnknown() {
      if (!online || discardFlight || !viewModel().savedMessage?.canDiscardUnknown) return false;
      const key = scopeKey, target = { ...scope }, record = actionForCurrentScope();
      const current = () => !disposed && scopeKey === key && actions.get(key) === record;
      discardFlight = key; publish();
      try {
        const outcome = await transport.readReceipt(record.request);
        if (!current()) return false;
        if (outcome.state === 'committed') {
          record.receipt = outcome.receipt; record.failure = null;
          record.phase = RELIABLE_SEND_PHASE.RECONCILING;
          return false;
        }
        if (outcome.state === 'committed_unavailable') {
          record.phase = RELIABLE_SEND_PHASE.FAILED_TERMINAL;
          record.failure = { category: 'committed_unavailable', retryable: false, ambiguous: false };
          return false;
        }
        if (outcome.state !== 'unknown') return false;
        const draft = currentDraft();
        if (draft.text && draft.text !== record.request.body) throw Error('Keep or clear your newer draft before restoring this message.');
        draftMemory.save(target, { text: record.request.body, replyToMessageId: record.request.replyToMessageId, attachments: [] });
        if (currentDraft().storageNotice || (actionStore?.flush && !await actionStore.flush()) || !current()) return false;
        // This is a user-authorized local discard, never a server cancellation.
        // Retire the action and its stage identities before another Send is possible.
        if (stageStore?.removeAndFlush && !await stageStore.removeAndFlush(key)) return false;
        if (actionStore?.removeAndFlush && !await actionStore.removeAndFlush(key)) return false;
        if (!current()) return false;
        actionStore?.remove(key); stageStore?.remove(key);
        record.generation += 1;
        actions.delete(key);
        abandonAttachmentSet(attachmentSetForCurrentScope()); stagedAttachments.delete(key);
        keepReviews(key, { ...(reviews.get(key) || { items: [], error: '' }), notice: 'Text restored to draft. Pick attachments again. The earlier message may still appear.' });
        return true;
      } catch (error) {
        if (current()) keepReviews(key, { ...(reviews.get(key) || { items: [] }), error: error.message });
        return false;
      } finally { discardFlight = null; publish(); }
    },
    withdrawReview() {
      if (!viewModel().savedMessage?.canWithdraw) return null;
      return checkReview({ withdraw: true });
    },
    revise() {
      if (!scope || !viewModel().savedMessage?.canRevise) return viewModel();
      const record = actionForCurrentScope();
      // Copy before retiring the operation. Never overwrite a newer draft.
      draftMemory.save(scope, { text: record.request.body, replyToMessageId: record.request.replyToMessageId, attachments: [] });
      if (currentDraft().storageNotice) { publish(); return viewModel(); }
      actionStore?.remove(scopeKey);
      actions.delete(scopeKey);
      abandonAttachmentSet(attachmentSetForCurrentScope());
      stagedAttachments.delete(scopeKey);
      publish();
      return viewModel();
    },
    cancel() {
      const record = actionForCurrentScope();
      if (!record || record.phase !== RELIABLE_SEND_PHASE.SUBMITTING) return viewModel();
      record.generation += 1;
      record.abortController?.abort();
      record.abortController = null;
      record.phase = record.dispatched ? RELIABLE_SEND_PHASE.FAILED_RETRYABLE : RELIABLE_SEND_PHASE.CANCELLED;
      record.failure = {
        category: record.dispatched ? "cancelled_ambiguous" : "cancelled_local",
        retryable: record.dispatched,
        ambiguous: record.dispatched,
        retryAt: null,
      };
      publish();
      return viewModel();
    },
    abandon() {
      const record = actionForCurrentScope();
      if (reviewFlight || record?.phase === RELIABLE_SEND_PHASE.REVIEW_PENDING || record?.phase === RELIABLE_SEND_PHASE.SUBMITTING) return viewModel();
      if (record?.dispatched && record?.failure?.ambiguous) return viewModel();
      if (scopeKey) actionStore?.remove(scopeKey);
      record?.abortController?.abort();
      if (scopeKey) actions.delete(scopeKey);
      abandonAttachmentSet(attachmentSetForCurrentScope());
      if (scopeKey) stagedAttachments.delete(scopeKey);
      publish();
      return viewModel();
    },
    observeCanonicalStage({ verseId, roomId, channelId, messageIds = [] } = {}) {
      if (
        !scope
        || Number(verseId) !== scope.verseId
        || Number(roomId) !== scope.roomId
        || Number(channelId) !== scope.channelId
      ) return viewModel();
      const ids = new Set(messageIds.filter(uuid).slice(-MAX_CANONICAL_IDS));
      canonicalIds.set(scopeKey, ids);
      const record = actionForCurrentScope();
      if (
        record?.receipt
        && ids.has(record.receipt.messageId)
        && [
          RELIABLE_SEND_PHASE.ACCEPTED_CREATED,
          RELIABLE_SEND_PHASE.ACCEPTED_REPLAYED,
          RELIABLE_SEND_PHASE.RECONCILING,
        ].includes(record.phase)
      ) {
        record.phase = RELIABLE_SEND_PHASE.SETTLED;
        publish();
      }
      return viewModel();
    },
    setOnline(value) {
      online = value === true;
      const record = actionForCurrentScope();
      for (const attachment of online ? [] : attachmentsForCurrentScope()) {
        if (![ATTACHMENT_STAGE_PHASE.STAGING, ATTACHMENT_STAGE_PHASE.VERIFYING].includes(attachment.phase)) continue;
        attachment.generation += 1;
        attachment.abortController?.abort();
        attachment.abortController = null;
        attachment.phase = ATTACHMENT_STAGE_PHASE.RETRYABLE_FAILURE;
        attachment.failure = { category: "attachment_network_ambiguous", retryable: true };
      }
      if (!online && record?.phase === RELIABLE_SEND_PHASE.SUBMITTING) {
        record.generation += 1;
        record.abortController?.abort();
        record.abortController = null;
        record.phase = RELIABLE_SEND_PHASE.OFFLINE_BLOCKED;
        record.failure = {
          category: "offline_after_dispatch",
          retryable: true,
          ambiguous: true,
          retryAt: null,
        };
      }
      publish();
      return viewModel();
    },
    setWriteAvailable(value) {
      writeAvailable = value === true;
      if (!writeAvailable) abandonAttachmentSet(attachmentSetForCurrentScope());
      publish();
      return viewModel();
    },
    refreshTime() {
      publish();
      return viewModel();
    },
    subscribe(listener) {
      if (typeof listener !== "function") throw new TypeError("Listener must be a function");
      listeners.add(listener);
      listener(viewModel());
      return () => listeners.delete(listener);
    },
    getViewModel: viewModel,
    dispose() {
      disposed = true;
      clearAllState();
      scope = null;
      scopeKey = null;
      listeners.clear();
    },
  });
}
