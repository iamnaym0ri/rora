import { heldTextDisposition } from './heldText.js';
import { unusableFileError, unusableFileMessage, isUnusableFileMessage } from './mediaRefusal.js';
import { textScreeningOutcome } from './textScreeningOutcome.js';
import { definiteMediaRemoval, MEDIA_REMOVED_MESSAGE } from '../main/messages/lib/admissionState.js';
/**
 * What the DM send queue does after one failed attempt (MessagesSection; owner,
 * 8B: a message shows at once, greyed, and turns normal when the server has it).
 *
 * The journal (reliableActions.js) gives every message one operation ID, and
 * the server answers a repeated ID with the result it already committed, so a
 * retry under that ID can never post a message twice. This decides whether to
 * try again and what the row may truthfully say when the queue stops:
 *
 *  - "refused": the server answered the request itself with a refusal (a
 *    block, a closed conversation, an attachment it cannot take). Never
 *    retried automatically. The row says "Not sent" and why.
 *  - "unknown": no answer at all (offline, a timeout, a dropped connection) or
 *    the server could not say (5xx, 408, outcome unavailable). Retried in the
 *    background under the same ID; when the retries run out the row says the
 *    message is not confirmed, never that it was not sent, because the server
 *    may have it. Stopping waiting is not a rollback.
 *  - "rate": 429. The server took nothing; the next try waits longer.
 *  - "auth": 401. Retrying cannot help until the person signs in again.
 *
 * Whether a later try is the same operation or a new one is the journal's
 * call, not this one's: only a refusal of the very first POST leaves it
 * clearable, and only then may a later try be a new submission. Every status
 * the journal releases is a refusal here (413 too: it was saved as an unknown
 * outcome and posted again by itself after a reload, A16 6 Oct). 409 and 410
 * are refusals the journal keeps (see DEFINITE_REFUSALS): the row says "Not
 * sent" and the queue never posts them again by itself; a tap retries them
 * under the same operation, and deleting the row drops it.
 */
import { DEFINITE_REFUSALS } from "./reliableActions.js";

export const SEND_RETRY_DELAYS_MS = [1500, 3000, 6000, 12000, 20000];
// The send route's limiter counts 30 messages a minute and sends no Retry-After.
export const RATE_LIMIT_RETRY_MS = 20000;
export const RATE_LIMIT_RETRIES = 2;

export const REFUSED_STATUSES = new Set([...DEFINITE_REFUSALS, 409, 410]);

const REASONS = {
  invalid_gif: "That GIF couldn’t be sent. Try another.",
  unsupported_media_type: "This file type can’t be sent.",
  invalid_media_bytes: "This file couldn’t be read. Try another.",
  external_media_unverified: "That link can’t be attached. Attach the file instead.",
  media_upload_key_conflict: "Pick the file again to send it.",
  media_upload_expired: "Pick the file again to send it.",
  operation_cancelled: "This message was removed before it was sent.",
  too_many_files: "Up to 3 attachments can go in one message.",
  file_too_large: "An attachment is over the 12 MB limit.",
  idempotency_conflict: "This message changed after it was first sent.",
  operation_expired: "This message waited too long to be sent.",
};
// A proxy in front of the API answers these without a JSON body.
const STATUS_REASONS = {
  413: "This message is too large to send.",
  415: "This attachment type can’t be sent.",
};

// Typed transient answers advise when to try again. They cannot disprove a
// prior commit; the journal checks status before another POST. Bounded so one
// answer cannot park a message for long.
const RETRY_AFTER_MIN_MS = 1000;
const RETRY_AFTER_MAX_MS = 60000;
function retryAfterMs(error, fallback) {
  const raw = error?.response?.headers?.["retry-after"] ?? error?.response?.headers?.["Retry-After"];
  const seconds = Number(raw);
  if (!Number.isFinite(seconds) || seconds <= 0) return fallback;
  return Math.min(RETRY_AFTER_MAX_MS, Math.max(RETRY_AFTER_MIN_MS, seconds * 1000));
}

// C-8.1b distinguishes the complete multipart body from an individual file.
// Keep legacy per-file copy and unrelated errors on their existing paths.
export function uploadRequestFailureReason(error) {
  if (unusableFileError(error)) return unusableFileMessage(error.response.data.code);
  const { status, data } = error?.response || {};
  if (status === 400 && data?.code === "file_too_large" && data?.reason === "request_body_too_large") {
    return "This message is too large to send.";
  }
  if (status === 503 && data?.code === "media_upload_transient") {
    if (data.reason === "upload_capacity") return "Uploads are busy. Check the conversation before trying again.";
    if (data.reason === "upload_request_timeout") return "The upload could not be confirmed. Check the conversation before trying again.";
  }
  return null;
}

export function sendFailureDecision(error, attempt, { operationState } = {}) {
  const status = Number(error?.response?.status || 0);
  const code = String(error?.code || error?.response?.data?.code || "").trim();
  const serverCode = String(error?.response?.data?.code || "").trim().toLowerCase();
  const disposition = heldTextDisposition(error?.response?.data);
  if (disposition === 'sent') return { action: "committed" };
  if (disposition === 'unsent' || code === 'operation_decided') return { action: 'stop', outcome: 'refused',
    reason: "This message can't be sent. Your saved text is kept.", retry: false };
  if (serverCode === 'held_text_outcome_unknown' || code === 'held_text_outcome_unknown' || error?.response?.data?.reason === 'operation_committed') {
    return { action: 'stop', outcome: 'unknown', reason: 'Delivery could not be confirmed. Check the conversation before sending again.', retry: false };
  }
  const screening = textScreeningOutcome(error);
  if (screening) return { action: 'stop', outcome: operationState === 'unknown' ? 'unknown' : 'refused', reason: screening.message };
  if (serverCode === "operation_cancelled") return { action: "stop", outcome: "cancelled", reason: REASONS.operation_cancelled };
  // Media sending is paused (rollback mode refuse_new): nothing was taken, text still works.
  if (serverCode === "media_uploads_paused") {
    return { action: "stop", outcome: "refused", reason: "Sending photos and videos is paused for now. Text still works." };
  }
  if (status === 503 && (serverCode === "media_upload_transient" || serverCode === "temporarily_unavailable")) {
    return attempt < SEND_RETRY_DELAYS_MS.length
      ? { action: "retry", delayMs: retryAfterMs(error, SEND_RETRY_DELAYS_MS[attempt]) }
      : { action: "stop", outcome: "unknown", reason: uploadRequestFailureReason(error) };
  }
  if (code === "account_changed") return { action: "abandon" };
  if (definiteMediaRemoval(error)) return { action: 'stop', outcome: 'refused',
    reason: MEDIA_REMOVED_MESSAGE, retry: false, mediaRemoved: true };
  if (code === "operation_pending") return { action: "slot-taken" };
  if (code === "attachment_reselect") return { action: "stop", outcome: "unknown", reason: "Attach the same files again to send this." };
  if (code === "attachment_release_pending") return { action: "stop", outcome: "unknown", reason: error.message };
  if (code === "operation_limit") return { action: "stop", outcome: "unknown", reason: null };
  // The journal no longer holds the operation this try resumed: another run
  // of it (one Messages left mid-send) settled or released it, and that run
  // shows what happened, the server's copy or its "Not sent" row. This one
  // has nothing true to say; it never stands for a new submission.
  if (code === "operation_format") return { action: "gone" };
  if (code === "operation_storage_unavailable") return { action: "stop", outcome: "refused", reason: error?.message || "This phone couldn’t save the message to send it." };
  if (status === 401) return { action: "stop", outcome: "auth", reason: "Sign in again to send this." };
  if (status === 429) {
    return attempt < RATE_LIMIT_RETRIES
      ? { action: "retry", delayMs: RATE_LIMIT_RETRY_MS }
      : { action: "stop", outcome: "rate", reason: "Too many messages at once. Wait a moment." };
  }
  if (status === 400 && serverCode === "file_too_large" && error?.response?.data?.reason === "request_body_too_large") {
    // A resumed queue may restart its attempt counter. The durable journal,
    // not that counter, knows whether an earlier POST could have committed.
    const definite = error?.response?.data?.definite === true && error?.response?.data?.operation?.state === "not_committed";
    const unknown = operationState === "unknown" || (operationState == null && attempt > 0 && !definite);
    return { action: "stop", outcome: unknown ? "unknown" : "refused", reason: uploadRequestFailureReason(error) };
  }
  if (unusableFileError(error)) return { action: 'stop', outcome: 'refused', reason: unusableFileMessage(serverCode), retry: false };
  if (REFUSED_STATUSES.has(status)) {
    return {
      action: "stop",
      outcome: "refused",
      reason: REASONS[serverCode] || error?.response?.data?.message || error?.response?.data?.error || STATUS_REASONS[status] || "This message couldn’t be sent.",
    };
  }
  return attempt < SEND_RETRY_DELAYS_MS.length
    ? { action: "retry", delayMs: SEND_RETRY_DELAYS_MS[attempt] }
    : { action: "stop", outcome: "unknown", reason: null };
}

/**
 * The row's words once the queue has stopped. A server's reason may come
 * without a full stop ("File too large"): it gets one before the tap. Without
 * `retry` (its files are gone after a restart) the row offers no tap. One the
 * server cancelled (removed from a phone) is never sent: no tap either.
 */
export function stoppedSendLabel(outcome, reason, { retry = true } = {}) {
  if (outcome === "cancelled") return reason || "Removed before it was sent.";
  const words = [];
  if (reason) words.push(String(reason).trim().replace(/([^.!?…])$/u, "$1."));
  if (retry && !isUnusableFileMessage(reason)) words.push(outcome === "unknown" ? "Tap to retry" : "Tap to try again");
  const head = outcome === "unknown" ? "Not confirmed" : "Not sent";
  return words.length ? `${head} · ${words.join(" ")}` : head;
}
