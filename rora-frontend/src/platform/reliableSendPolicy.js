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
 * clearable, and only then may a later try be a new submission.
 */
export const SEND_RETRY_DELAYS_MS = [1500, 3000, 6000, 12000, 20000];
// The send route's limiter counts 30 messages a minute and sends no Retry-After.
export const RATE_LIMIT_RETRY_MS = 20000;
export const RATE_LIMIT_RETRIES = 2;

const REFUSED_STATUSES = new Set([400, 403, 404, 409, 410, 413, 422]);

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

// Typed transient answers (media-safety contract §4.1): the server took
// nothing and says when to come back. Bounded so one answer cannot park a
// message for long.
const RETRY_AFTER_MIN_MS = 1000;
const RETRY_AFTER_MAX_MS = 60000;
function retryAfterMs(error, fallback) {
  const raw = error?.response?.headers?.["retry-after"] ?? error?.response?.headers?.["Retry-After"];
  const seconds = Number(raw);
  if (!Number.isFinite(seconds) || seconds <= 0) return fallback;
  return Math.min(RETRY_AFTER_MAX_MS, Math.max(RETRY_AFTER_MIN_MS, seconds * 1000));
}

export function sendFailureDecision(error, attempt) {
  const status = Number(error?.response?.status || 0);
  const code = String(error?.code || error?.response?.data?.code || "").trim();
  const serverCode = String(error?.response?.data?.code || "").trim().toLowerCase();
  if (error?.response?.data?.committed === true) return { action: "committed" };
  if (serverCode === "operation_cancelled") return { action: "stop", outcome: "cancelled", reason: REASONS.operation_cancelled };
  // Media sending is paused (rollback mode refuse_new): nothing was taken, text still works.
  if (serverCode === "media_uploads_paused") {
    return { action: "stop", outcome: "refused", reason: "Sending photos and videos is paused for now. Text still works." };
  }
  if (status === 503 && (serverCode === "media_upload_transient" || serverCode === "temporarily_unavailable")) {
    return attempt < SEND_RETRY_DELAYS_MS.length
      ? { action: "retry", delayMs: retryAfterMs(error, SEND_RETRY_DELAYS_MS[attempt]) }
      : { action: "stop", outcome: "unknown", reason: null };
  }
  if (code === "account_changed") return { action: "abandon" };
  if (code === "operation_pending") return { action: "slot-taken" };
  if (code === "attachment_reselect") return { action: "stop", outcome: "unknown", reason: "Attach the same files again to send this." };
  if (code === "operation_limit") return { action: "stop", outcome: "unknown", reason: null };
  // Nothing of it is held any more: a new try is a new submission.
  if (code === "operation_format") return { action: "stop", outcome: "refused", reason: null };
  if (code === "operation_storage_unavailable") return { action: "stop", outcome: "refused", reason: error?.message || "This phone couldn’t save the message to send it." };
  if (status === 401) return { action: "stop", outcome: "auth", reason: "Sign in again to send this." };
  if (status === 429) {
    return attempt < RATE_LIMIT_RETRIES
      ? { action: "retry", delayMs: RATE_LIMIT_RETRY_MS }
      : { action: "stop", outcome: "rate", reason: "Too many messages at once. Wait a moment." };
  }
  if (REFUSED_STATUSES.has(status)) {
    return {
      action: "stop",
      outcome: "refused",
      reason: REASONS[serverCode] || error?.response?.data?.message || error?.response?.data?.error || "This message couldn’t be sent.",
    };
  }
  return attempt < SEND_RETRY_DELAYS_MS.length
    ? { action: "retry", delayMs: SEND_RETRY_DELAYS_MS[attempt] }
    : { action: "stop", outcome: "unknown", reason: null };
}

/** The row's words once the queue has stopped. */
export function stoppedSendLabel(outcome, reason) {
  if (outcome === "cancelled") return reason || "Removed before it was sent.";
  if (outcome === "unknown") return reason ? `Not confirmed · ${reason} Tap to retry` : "Not confirmed · Tap to retry";
  return reason ? `Not sent · ${reason} Tap to try again` : "Not sent · Tap to try again";
}
