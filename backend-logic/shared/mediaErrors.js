// TYPED MEDIA AND SEND ERRORS (media safety M02.3, IMPLEMENTATION-CONTRACTS §4.1)
// ============================================================================
// One vocabulary for every send surface (Main DM send/forward/edit, Look Into,
// group create/update, profile media). The rule the client depends on:
//
//   - a permanent refusal is a 4xx with a stable `code` and never a 500;
//   - a transient failure BEFORE the insert is a 503 with `Retry-After` that is
//     safe to retry under the same Idempotency-Key;
//   - a failure AFTER the insert could have committed is `outcome_unknown`, and
//     the client reconciles (GET /actions) before retrying.
//
// A refusal raised after the receipt check and before any insert additionally
// carries `definite: true` and `operation: {state: 'not_committed'}` (lead
// addendum, CLIENT-CONTRACT-C6 §1.1). Nothing raised before the receipt check
// or after a possible commit is marked definite.

export const MEDIA_ERROR_STATUS = Object.freeze({
  unsupported_media_type: 400,
  invalid_media_bytes: 400,
  file_too_large: 400,
  // CS-1 (PS-SAFE-API-906): a file over a scanning limit (pages, embedded
  // images, time or memory) is refused, never delivered unscanned.
  file_too_large_to_check: 400,
  too_many_files: 400,
  external_media_unverified: 400,
  media_upload_key_conflict: 409,
  operation_cancelled: 409,
  media_upload_expired: 410,
  media_upload_transient: 503,
  temporarily_unavailable: 503,
  outcome_unknown: 503,
  media_uploads_paused: 503,
});

const MESSAGES = Object.freeze({
  unsupported_media_type: "This file type can't be sent.",
  invalid_media_bytes: "This file could not be safely processed. Use a supported image or attachment.",
  file_too_large: "Attachment exceeds upload size limit.",
  file_too_large_to_check: "This file is too large to check.",
  too_many_files: "Too many attachments uploaded.",
  external_media_unverified: "This media link can't be sent. Pick it from Rora's GIF search or upload the file.",
  media_upload_key_conflict: "This upload key was already used. Start a new upload.",
  operation_cancelled: "This submission was cancelled.",
  media_upload_expired: "This upload expired. Pick the file again.",
  media_upload_transient: "The upload could not be completed right now. Please retry.",
  temporarily_unavailable: "Sending is temporarily unavailable. Please retry.",
  outcome_unknown: "We could not confirm whether this was sent. Check its status before retrying.",
  media_uploads_paused: "Sending photos and videos is paused for now. Text still works.",
});

/** Refusals that are permanent for this submission and safe to clear client-side. */
export const DEFINITE_REFUSALS = Object.freeze(new Set([
  "unsupported_media_type", "invalid_media_bytes", "file_too_large", "file_too_large_to_check", "too_many_files", "external_media_unverified",
]));

const TRANSIENT_RETRY_AFTER_SECONDS = 3;

export function mediaError(code, extra = {}) {
  if (!MEDIA_ERROR_STATUS[code]) throw new Error(`unknown media error code: ${code}`);
  return Object.assign(new Error(MESSAGES[code]), { code, status: MEDIA_ERROR_STATUS[code], mediaTyped: true, ...extra });
}

export function isTypedMediaError(error) {
  return Boolean(error && MEDIA_ERROR_STATUS[error.code] && error.status === MEDIA_ERROR_STATUS[error.code]);
}

/**
 * Normalize errors that predate this module into the typed vocabulary:
 * `uploadBytes` throws invalid_media_bytes (400) and image_processing_busy (503);
 * `mediaUpload` throws media_owner_unavailable when an account is hidden.
 */
export function toTypedMediaError(error) {
  if (!error || typeof error !== "object") return null;
  if (isTypedMediaError(error)) return error;
  switch (error.code) {
    case "invalid_media_bytes": return mediaError("invalid_media_bytes", { cause: error });
    case "unsupported_media_type": return mediaError("unsupported_media_type", { cause: error, ...(error.source ? { source: error.source } : {}) });
    case "image_processing_busy": return mediaError("media_upload_transient", { cause: error, reason: "image_processing_busy" });
    case "media_upload_incomplete": return mediaError("media_upload_transient", { cause: error });
    case "media_upload_key_conflict": return mediaError("media_upload_key_conflict", { cause: error });
    case "media_upload_expired": return mediaError("media_upload_expired", { cause: error });
    case "LIMIT_FILE_SIZE": return mediaError("file_too_large", { cause: error });
    case "LIMIT_FILE_COUNT": return mediaError("too_many_files", { cause: error });
    default: return null;
  }
}

// VERSE-B6 SR6-06: the byte inspector (`verseArch/channelHub/attachments/
// attachmentInspection.js`, run by `uploadBytes` before an image is decoded)
// throws `AttachmentInspectionError` (httpStatus 400) with its own codes. Every
// one is a permanent refusal of THESE bytes, so each maps onto the shared
// permanent vocabulary. Applied at the shared stage (`stagedMediaUpload.js`,
// approved Main change "owner Q10 21 Oct") and at the Reader create boundary;
// `toTypedMediaError` itself is unchanged.
const INSPECTION_REFUSALS = Object.freeze({
  CHANNEL_HUB_ATTACHMENT_CONTENT_MISMATCH: "invalid_media_bytes",
  CHANNEL_HUB_ATTACHMENT_EMPTY: "invalid_media_bytes",
  CHANNEL_HUB_ATTACHMENT_NAME_INVALID: "invalid_media_bytes",
  CHANNEL_HUB_ATTACHMENT_TYPE_UNSUPPORTED: "unsupported_media_type",
  CHANNEL_HUB_ATTACHMENT_TOO_LARGE: "file_too_large",
});

/**
 * An upload failure in the shared typed vocabulary, including the byte
 * inspector's refusals. Anything else (a dependency or transport error) stays
 * untyped: it is never turned into a definite refusal.
 */
export function typedUploadRefusal(error) {
  const typed = toTypedMediaError(error);
  if (typed) return typed;
  if (error?.name === "AttachmentInspectionError" && Number(error.httpStatus) === 400 && INSPECTION_REFUSALS[error.code]) {
    return mediaError(INSPECTION_REFUSALS[error.code], { cause: error, reason: "content_inspection" });
  }
  return null;
}

/**
 * The HTTP answer for a typed error. `definite` applies only when the caller
 * says the error was raised after the receipt check and before any insert.
 */
export function mediaErrorResponse(error, { afterReceiptBeforeInsert = false } = {}) {
  const typed = toTypedMediaError(error);
  if (!typed) return null;
  const body = { code: typed.code, message: MESSAGES[typed.code] };
  if (typed.source) body.source = typed.source;
  if (typed.reason && /^[a-z_]{1,60}$/.test(typed.reason)) body.reason = typed.reason;
  if (typed.code === "operation_cancelled") body.definite = true;
  else if (afterReceiptBeforeInsert && DEFINITE_REFUSALS.has(typed.code)) {
    body.definite = true;
    body.operation = { state: "not_committed" };
  }
  const headers = {};
  if (typed.code === "media_upload_transient" || typed.code === "temporarily_unavailable") {
    headers["Retry-After"] = String(typed.retryAfterSeconds || TRANSIENT_RETRY_AFTER_SECONDS);
  }
  return { status: typed.status, body, headers };
}

/** Send a typed answer on an Express response; returns false when not typed. */
export function sendMediaError(res, error, options) {
  const mapped = mediaErrorResponse(error, options);
  if (!mapped) return false;
  for (const [name, value] of Object.entries(mapped.headers)) res.set?.(name, value);
  res.status(mapped.status).json(mapped.body);
  return true;
}

// ─── Storage (supabase storage-api) ──────────────────────────────────────────
//
// storage-api answers HTTP 400 for every refusal and puts the semantic status
// in the body's `statusCode`; supabase-js keeps `status`, `statusCode` and
// `message` (StorageApiError) and drops the body's `error` field. Captured from
// supabase/storage-api:v1.60.4 (tests/fixtures/msgMediaSafety-storage-quicktime-proof.json):
//   415 "mime type video/quicktime is not supported"      → permanent MIME refusal
//   413 "The object exceeded the maximum allowed size"     → permanent size refusal
//   409 "The resource already exists"                      → key already holds an object
//   404 "Bucket not found", 403 "Invalid Compact JWS"      → configuration, retryable
// Network failures arrive as StorageUnknownError (no status) and are transient.

export function storageRefusal(error) {
  if (!error || typeof error !== "object") return { kind: "transient" };
  const statusCode = String(error.statusCode ?? "");
  const status = Number(error.status);
  const message = String(error.message || "");
  if (statusCode === "415" || /mime type .+ is not supported/i.test(message)) return { kind: "unsupported_media_type", statusCode: "415" };
  if (statusCode === "413" || /exceeded the maximum allowed size/i.test(message)) return { kind: "file_too_large", statusCode: "413" };
  if (statusCode === "409" || /already exists/i.test(message)) return { kind: "duplicate", statusCode: "409" };
  if (Number.isInteger(status) && status > 0) return { kind: "transient", statusCode: statusCode || String(status) };
  return { kind: "transient", statusCode: null };
}

/** Public-safe storage diagnostics for logs: numeric status and statusCode only. */
export function storageDiagnostics(error) {
  const status = Number(error?.status);
  const statusCode = /^\d{3}$/.test(String(error?.statusCode ?? "")) ? String(error.statusCode) : null;
  return { storageStatus: Number.isInteger(status) ? status : null, storageStatusCode: statusCode };
}

// ─── Database errors around the insert ───────────────────────────────────────

const SQLSTATE = /^[0-9A-Z]{5}$/;
// Connection, resource, operator-intervention and transaction-rollback classes:
// the server answered, so the statement did not commit; retrying is safe.
const RETRYABLE_SQLSTATE_CLASSES = new Set(["08", "40", "53", "55", "57", "58"]);
const RETRYABLE_POSTGREST = /^PGRST00[0-3]$/;

/**
 * Classify an error raised by the insert itself (or its operation follow-up).
 *   - `definite`: the database answered with an error, so nothing committed;
 *   - `unknown`: the request may have reached the database and committed.
 */
// The admission ledger's own refusals (MEDIA_SAFETY 04/08/10). They are
// definite (the statement was rejected) and never reach a client as a 500.
//   RMS10 operation_cancelled — a tombstone exists for this operation;
//   RMS01 media_admission_release_required, RMS02 media_admission_write_forbidden,
//   RMS03 automated_result_invalid — this API tried something only the
//   database's release/decision paths may do: fail closed for media.
export function admissionLedgerRefusal(error) {
  const code = String(error?.code || "");
  const text = String(error?.message || "");
  if (code === "RMS10" || /operation_cancelled/.test(text) || code === "operation_cancelled") return mediaError("operation_cancelled");
  if (/^RMS0[1-9]$/.test(code) || /media_admission_(release_required|write_forbidden)/.test(text)) {
    return mediaError("media_uploads_paused", { reason: code === "RMS01" ? "admission_release_required" : "admission_write_forbidden" });
  }
  return null;
}

export function classifyCommitError(error) {
  const ledger = admissionLedgerRefusal(error);
  if (ledger) return { outcome: "definite", typed: ledger };
  const code = String(error?.code || "");
  if (SQLSTATE.test(code)) {
    if (RETRYABLE_SQLSTATE_CLASSES.has(code.slice(0, 2))) return { outcome: "definite", typed: mediaError("temporarily_unavailable") };
    return { outcome: "definite", typed: null };
  }
  if (RETRYABLE_POSTGREST.test(code)) return { outcome: "definite", typed: mediaError("temporarily_unavailable") };
  if (/^PGRST/.test(code)) return { outcome: "definite", typed: null };
  return { outcome: "unknown", typed: mediaError("outcome_unknown") };
}

const NETWORK = /fetch failed|network|socket|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|timed? ?out|aborted|upstream/i;

/**
 * A failure of a read or RPC before any insert. Retryable (503) only when the
 * dependency answered "try again" (retryable SQLSTATE/PostgREST class) or never
 * answered (network). Anything else is unexpected and stays a 500 (contract
 * §4.1): a client reconciles it rather than retrying it forever.
 */
export function classifyPrecommitError(error) {
  const typed = toTypedMediaError(error) || admissionLedgerRefusal(error);
  if (typed) return typed;
  const code = String(error?.code || "");
  if (SQLSTATE.test(code)) return RETRYABLE_SQLSTATE_CLASSES.has(code.slice(0, 2)) ? mediaError("temporarily_unavailable") : null;
  if (/^PGRST/.test(code)) return RETRYABLE_POSTGREST.test(code) ? mediaError("temporarily_unavailable") : null;
  const text = `${error?.name || ""} ${error?.message || ""} ${error?.cause?.code || ""} ${error?.cause?.message || ""}`;
  return NETWORK.test(text) ? mediaError("temporarily_unavailable") : null;
}
