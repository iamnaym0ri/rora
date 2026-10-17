import { attachmentRules } from "../../../../../main/messages/lib/attachmentTypes.js";
import {
  HUB_SEND_RECEIPT_STATUS,
  createHubSendAction,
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
    network_ambiguous: "Delivery is uncertain. Retry uses the same protected send identity.",
    cancelled_ambiguous: "The local request stopped; the canonical channel remains final.",
    scope_changed_ambiguous: "The target changed while sending. Return here to retry safely.",
    rate_limited: "Sending is temporarily rate limited.",
    temporary_unavailable: "Messaging is temporarily unavailable.",
    receipt_invalid: "The server result could not be verified. Retry safely.",
    unauthenticated: "Your session must be restored before sending.",
    csrf_rejected: "The request could not be verified.",
    access_denied: "You cannot post to this channel.",
    target_unavailable: "This channel is no longer available.",
    idempotency_conflict: "This send identity conflicts with its original message.",
    attachment_unavailable: "The staged attachment is no longer available.",
    invalid_action: "This message is not valid for sending.",
    invalid_or_rejected: "The message was rejected and was not sent.",
    cancelled_local: "Sending was cancelled locally.",
  };
  return reasons[category] || "The message was not sent.";
}

function safeAttachmentFailureReason(category) {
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

function validateLocalAttachment(file) {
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
  attemptTimeoutMs = 30000,
} = {}) {
  if (!transport || typeof transport.send !== "function") {
    throw new TypeError("Reliable send controller requires a transport");
  }

  const listeners = new Set();
  const actions = new Map();
  const stagedAttachments = new Map();
  const canonicalIds = new Map();
  let scope = null;
  let scopeKey = null;
  let online = true;
  let writeAvailable = false;
  let disposed = false;

  function actionForCurrentScope() {
    return scopeKey ? actions.get(scopeKey) || null : null;
  }

  function attachmentForCurrentScope() {
    return scopeKey ? stagedAttachments.get(scopeKey) || null : null;
  }

  function touchAttachment(key, record) {
    stagedAttachments.delete(key);
    stagedAttachments.set(key, record);
    while (stagedAttachments.size > MAX_ACTION_SCOPES) {
      const oldest = stagedAttachments.keys().next().value;
      const stale = stagedAttachments.get(oldest);
      abandonAttachment(stale);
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
      const attachment = stagedAttachments.get(oldest);
      attachment?.abortController?.abort();
      if (attachment) attachment.file = null;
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
    const attachmentRecord = attachmentForCurrentScope();
    const retryWaitMs = record?.failure?.retryAt == null
      ? 0
      : Math.max(0, record.failure.retryAt - clock());
    const attachmentReady = attachmentRecord?.phase === ATTACHMENT_STAGE_PHASE.READY;
    const attachmentBlocking = !!attachmentRecord && ![
      ATTACHMENT_STAGE_PHASE.READY,
      ATTACHMENT_STAGE_PHASE.COMMITTED,
      ATTACHMENT_STAGE_PHASE.REPLAYED,
    ].includes(attachmentRecord.phase);
    const attachmentBusy = !!attachmentRecord && [
      ATTACHMENT_STAGE_PHASE.SELECTED,
      ATTACHMENT_STAGE_PHASE.VALIDATING,
      ATTACHMENT_STAGE_PHASE.STAGING,
      ATTACHMENT_STAGE_PHASE.VERIFYING,
      ATTACHMENT_STAGE_PHASE.FINALIZING,
    ].includes(attachmentRecord.phase);
    const attachmentActionLocked = !canStartNew(record);
    const validDraft = draft.text.length <= 2000
      && (!!draft.text.trim() || attachmentReady)
      && !attachmentBlocking;
    const canSubmit = !!scope && writeAvailable && online && validDraft && canStartNew(record);
    const canRetry = !!record
      && [RELIABLE_SEND_PHASE.FAILED_RETRYABLE, RELIABLE_SEND_PHASE.OFFLINE_BLOCKED].includes(record.phase)
      && online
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
          delivery: record.failure.ambiguous ? "unknown" : "not_sent",
          reason: safeFailureReason(record.failure.category),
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
        attachments: attachmentRecord ? [{
          phase: attachmentRecord.phase,
          name: attachmentRecord.metadata.name,
          mimeType: attachmentRecord.metadata.mimeType,
          sizeBytes: attachmentRecord.metadata.sizeBytes,
          progress: attachmentRecord.progress,
          stageId: attachmentRecord.receipt?.stageId || null,
          expiresAt: attachmentRecord.receipt?.expiresAt || null,
          failure: attachmentRecord.failure ? {
            category: attachmentRecord.failure.category,
            retryable: attachmentRecord.failure.retryable,
            reason: safeAttachmentFailureReason(attachmentRecord.failure.category),
          } : null,
        }] : [],
      },
      canSubmit,
      offline: !online,
      sendControl: writeAvailable
        ? { truth: canSubmit ? "real" : "honestly_unavailable", event: "send", reason: canSubmit ? null : "A valid draft and settled prior action are required." }
        : { truth: "honestly_unavailable", event: null, reason: "Posting is unavailable for this channel." },
      retryControl: canRetry
        ? { truth: "real", event: "retry", reason: null }
        : { truth: "honestly_unavailable", event: null, reason: "No retryable send is ready." },
      attachControl: typeof transport.stageAttachment === "function" && writeAvailable
        ? {
            truth: online && !attachmentBusy && !attachmentActionLocked ? "real" : "honestly_unavailable",
            event: online && !attachmentBusy && !attachmentActionLocked ? "attach" : null,
            reason: online
              ? (attachmentBusy || attachmentActionLocked ? "The current attachment action must settle first." : null)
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
      attemptCount: record?.attemptCount || 0,
    });
  }

  function persistAction(key, record) {
    if (!actionStore) return true;
    if (record.phase === RELIABLE_SEND_PHASE.SETTLED) { actionStore.remove(key); return true; }
    const { request, phase, receipt, failure, attemptCount, dispatched, createdAt } = record;
    return actionStore.save(key, { v: 1, request, phase, receipt, failure, attemptCount, dispatched, createdAt });
  }
  function publish() {
    if (disposed) return;
    for (const [key, record] of actions) persistAction(key, record);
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
    if (![ATTACHMENT_STAGE_PHASE.COMMITTED, ATTACHMENT_STAGE_PHASE.REPLAYED].includes(record.phase)) {
      record.phase = ATTACHMENT_STAGE_PHASE.ABANDONED_CLEANUP_PENDING;
    }
  }

  function clearAllState() {
    for (const record of actions.values()) record.abortController?.abort();
    for (const record of stagedAttachments.values()) abandonAttachment(record);
    actions.clear();
    stagedAttachments.clear();
    canonicalIds.clear();
    draftMemory.clearAll();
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
      try { receipt = await Promise.race([transport.send(record.request, { signal: abortController.signal }), timeout]); }
      finally { clearTimeout(timer); abortController.signal.removeEventListener("abort", onAbort); }
      if (disposed || record.generation !== generation || actions.get(key) !== record) return null;
      record.abortController = null;
      record.receipt = receipt;
      const attachment = stagedAttachments.get(key);
      if (attachment && receipt.attachments?.[0]?.stageId === attachment.receipt?.stageId) {
        attachment.phase = receipt.status === HUB_SEND_RECEIPT_STATUS.DUPLICATE
          ? ATTACHMENT_STAGE_PHASE.REPLAYED
          : ATTACHMENT_STAGE_PHASE.COMMITTED;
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
        ambiguous: error?.ambiguous === true,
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
      const stageReceipt = await transport.stageAttachment({
        actionKey: record.actionKey,
        target: { verseId: scope.verseId, roomId: scope.roomId, channelId: scope.channelId },
        ordinal: 0,
        file: record.file,
      }, {
        signal: abortController.signal,
        onProgress(progress) {
          if (record.generation !== generation || stagedAttachments.get(key) !== record) return;
          record.progress = progress;
          if (progress != null && progress >= 0.99) record.phase = ATTACHMENT_STAGE_PHASE.VERIFYING;
          publish();
        },
      });
      if (disposed || record.generation !== generation || stagedAttachments.get(key) !== record) return null;
      record.abortController = null;
      record.receipt = stageReceipt;
      record.file = null;
      record.progress = 1;
      record.phase = ATTACHMENT_STAGE_PHASE.READY;
      publish();
      return { ...stageReceipt, target: { ...stageReceipt.target }, attachment: { ...stageReceipt.attachment } };
    } catch (error) {
      if (disposed || record.generation !== generation || stagedAttachments.get(key) !== record) return null;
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
      const identityChanged = !normalized
        || !scope
        || normalized.accountId !== scope.accountId
        || normalized.verseId !== scope.verseId;
      if (scopeKey && scopeKey !== nextKey) markDepartedRequest(actions.get(scopeKey));
      if (scopeKey && scopeKey !== nextKey) abandonAttachment(stagedAttachments.get(scopeKey));
      if (identityChanged && scope) clearAllState();
      if (!normalized) clearAllState();
      scope = normalized;
      scopeKey = nextKey;
      if (scopeKey && !actions.has(scopeKey)) {
        const saved = actionStore?.load(scopeKey);
        if (saved?.v === 1 && saved.request?.target?.channelId === normalized.channelId
          && saved.request?.target?.verseId === normalized.verseId && saved.request?.target?.roomId === normalized.roomId) {
          touchAction(scopeKey, { ...saved, generation: 0, abortController: null,
            phase: saved.receipt ? RELIABLE_SEND_PHASE.RECONCILING : RELIABLE_SEND_PHASE.FAILED_RETRYABLE,
            failure: saved.receipt ? null : { category: 'network_ambiguous', retryable: true, ambiguous: saved.dispatched, retryAt: null } });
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
        const attachment = attachmentForCurrentScope();
        if (attachment && [ATTACHMENT_STAGE_PHASE.COMMITTED, ATTACHMENT_STAGE_PHASE.REPLAYED].includes(attachment.phase)) {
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
      if (files.length !== 1) {
        const error = new Error("Only one attachment may be staged");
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
      const metadata = validateLocalAttachment(files[0]);
      const existing = attachmentForCurrentScope();
      if (existing) abandonAttachment(existing);
      const actionKey = uuidGenerator();
      if (!uuid(actionKey)) throw new TypeError("UUID generator returned an invalid action identity");
      const record = {
        actionKey,
        metadata,
        file: files[0],
        phase: ATTACHMENT_STAGE_PHASE.SELECTED,
        receipt: null,
        failure: null,
        progress: 0,
        generation: 0,
        abortController: null,
      };
      touchAttachment(scopeKey, record);
      publish();
      return dispatchAttachment(record, scopeKey);
    },
    async retryAttachment() {
      const record = attachmentForCurrentScope();
      if (!record || record.phase !== ATTACHMENT_STAGE_PHASE.RETRYABLE_FAILURE || !record.file) return null;
      return dispatchAttachment(record, scopeKey);
    },
    removeAttachment() {
      if (!canStartNew(actionForCurrentScope())) {
        const error = new Error("The current send action must settle before removing its attachment");
        error.code = "attachment_action_locked";
        throw error;
      }
      const record = attachmentForCurrentScope();
      if (record) abandonAttachment(record);
      if (scopeKey) stagedAttachments.delete(scopeKey);
      publish();
      return viewModel();
    },
    async send() {
      if (!scope) return null;
      const existing = actionForCurrentScope();
      if (existing && ACTIVE_PHASES.has(existing.phase)) return null;
      if (!writeAvailable) return null;
      const draft = currentDraft();
      const body = draft.text.trim();
      const attachment = attachmentForCurrentScope();
      if (!body && attachment?.phase !== ATTACHMENT_STAGE_PHASE.READY) return null;
      if (body.length > 2000) return null;
      if (attachment && attachment.phase !== ATTACHMENT_STAGE_PHASE.READY) return null;
      const actionKey = attachment?.actionKey || uuidGenerator();
      if (!uuid(actionKey)) throw new TypeError("UUID generator returned an invalid action identity");
      const request = freezeAction(createHubSendAction({
        actionKey,
        verseId: scope.verseId,
        roomId: scope.roomId,
        channelId: scope.channelId,
        body,
        replyToMessageId: draft.replyToMessageId,
        attachments: attachment ? [{
          clientAttachmentId: attachment.receipt.stageId,
          name: attachment.receipt.attachment.name,
          mediaType: attachment.receipt.attachment.mimeType,
        }] : [],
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
      if (attachment) attachment.phase = ATTACHMENT_STAGE_PHASE.FINALIZING;
      draftMemory.save(scope, { text: "", replyToMessageId: null, attachments: [] });
      return dispatch(record, scopeKey);
    },
    async retry() {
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
      return dispatch(record, scopeKey);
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
      if (record?.dispatched && record?.failure?.ambiguous) return viewModel();
      if (scopeKey) actionStore?.remove(scopeKey);
      record?.abortController?.abort();
      if (scopeKey) actions.delete(scopeKey);
      const attachment = attachmentForCurrentScope();
      if (attachment) abandonAttachment(attachment);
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
      const attachment = attachmentForCurrentScope();
      if (!online && attachment && [
        ATTACHMENT_STAGE_PHASE.STAGING,
        ATTACHMENT_STAGE_PHASE.VERIFYING,
      ].includes(attachment.phase)) {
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
      if (!writeAvailable) abandonAttachment(attachmentForCurrentScope());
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
