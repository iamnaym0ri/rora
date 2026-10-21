// Reader work create: one durable operation per key (VERSE-B6 C6-OP.1, SR6-01..03).
//
// A Reader work used to be published through `create_verse_post`, a plain
// INSERT with no retry coordinate, so a lost response retried could publish
// twice. Set 2 added a read-before-insert replay; the iMac review (SR6-01)
// showed a retry arriving while the original request is still running can pass
// that read and commit a second work.
//
// The durable boundary is now the one B5 built for Main posts on the SAME
// table: a keyed create is written with `client_operation_id` and
// `client_request_hash`, and the live `record_client_operation` trigger writes
// its receipt in the same transaction under the receipts primary key
// (user_id, kind 'main_post', operation_id). Two requests carrying one key
// cannot both commit; the second fails on that key and reads the committed row
// back. No migration: the trigger, the receipts table and the operation helper
// are existing B5 infrastructure (`roraArch/reliability/operationIdentity.js`).
//
// Recovery is status-first and runs before any admission check that only a NEW
// create needs (SR6-03), and it reports the CURRENT publication truth (SR6-02):
//   · committed and readable      → 200 { replayed: true } plus the current
//                                   review state, or `review.status:"unknown"`
//                                   when the moderation state can't be read;
//   · committed, no longer readable (removed/quarantined/gone)
//                                 → 410 READER_CREATE_COMMITTED_UNAVAILABLE;
//   · same key, different request → 409 READER_IDEMPOTENCY_MISMATCH;
//   · key older than the receipt retention → 410 READER_CREATE_KEY_EXPIRED;
//   · anything ambiguous (a read or write that failed without an answer)
//                                 → 503 READER_CREATE_STATE_UNKNOWN, retryable:
//                                   resend the same key and request.

import { requestOperation, readOperationResult } from "../../roraArch/reliability/operationIdentity.js";
import { filterRecipePublicationRows, getRecipePublicationReview } from "./recipePublicationRead.js";
import { mediaErrorResponse, typedUploadRefusal } from "../../shared/mediaErrors.js";

export const READER_CREATE_OPERATION_KIND = "main_post";

// VERSE-B6 E-CREATE-RECOVERY-01: the trusted signal that THIS backend honours
// create idempotency keys (C6-OP.1 Reader, SC-OP Showcase), projected on both
// runtime reads. The deployed pre-B6 API has no such field and ignores the key,
// so a client that does not read exactly `true` here never resends a create;
// it recovers read-only. Defined beside the replay itself so the flag cannot
// outlive the behaviour it promises.
export const CREATE_OPERATION_SIGNAL = Object.freeze({ keyedCreateReplay: true });

/**
 * The B5 operation for a keyed Reader create. The key arrives as the standard
 * `Idempotency-Key` header or, for the set-2 contract, `meta.idempotencyKey`;
 * both are accepted and must agree. The fingerprint is B5's keyed digest of the
 * request: the parsed `meta` and other fields (canonical, key order ignored),
 * params, and every uploaded file's name, type, size and sha256.
 * @returns {{ ok: true, operation: object|null } | { ok: false, code: string }}
 */
export async function readerCreateOperation(req, meta, userId) {
  const header = req?.get?.("Idempotency-Key") || req?.headers?.["idempotency-key"] || "";
  const alias = meta && typeof meta === "object" && meta.idempotencyKey != null ? String(meta.idempotencyKey) : "";
  if (!header && !alias) return { ok: true, operation: null };
  if (header && alias && header.trim().toLowerCase() !== alias.trim().toLowerCase()) {
    return { ok: false, code: "READER_IDEMPOTENCY_KEY_INVALID" };
  }
  try {
    const operation = await requestOperation({
      headers: { "idempotency-key": (header || alias).trim() },
      // The PARSED `meta`: B5's fingerprint canonicalizes objects (sorted
      // keys), so a client that re-serializes the same draft matches; the raw
      // multipart string would make key order or spacing a false conflict.
      body: { ...(req?.body || {}), meta: meta && typeof meta === "object" ? meta : req?.body?.meta },
      params: req?.params || {},
      files: req?.files || [],
    }, userId, READER_CREATE_OPERATION_KIND);
    return { ok: true, operation };
  } catch (err) {
    if (err?.code === "invalid_operation_identity") return { ok: false, code: "READER_IDEMPOTENCY_KEY_INVALID" };
    throw err;
  }
}

const MISMATCH = Object.freeze({
  status: 409,
  body: { ok: false, code: "READER_IDEMPOTENCY_MISMATCH", error: "This retry key was already used for a different work." },
});
const EXPIRED = Object.freeze({
  status: 410,
  body: { ok: false, code: "READER_CREATE_KEY_EXPIRED", error: "This retry key has expired." },
});
const committedUnavailable = (postId = null) => ({
  status: 410,
  body: { ok: false, committed: true, ...(postId == null ? {} : { postId }), code: "READER_CREATE_COMMITTED_UNAVAILABLE",
    error: "This work was published but is no longer available." },
});
const STATE_UNKNOWN = Object.freeze({
  status: 503,
  body: { ok: false, code: "READER_CREATE_STATE_UNKNOWN", retryable: true,
    error: "We couldn't confirm whether this work was published. Retry with the same key to find out." },
});

/**
 * Any failure of a KEYED create, as a typed outcome. The B5 operation errors
 * keep their meaning; anything else is "unknown": the client resends the SAME
 * key and identical request, which the receipt boundary makes safe (recovery
 * answers if it committed; otherwise it is created once).
 */
export function readerCreateErrorOutcome(err) {
  if (err?.code === "idempotency_conflict") return MISMATCH;
  if (err?.code === "operation_expired") return EXPIRED;
  if (err?.code === "operation_committed_unavailable") return committedUnavailable();
  return STATE_UNKNOWN;
}

/**
 * VERSE-B6 SR6-06: the failure of a keyed create, with the upload layer's own
 * answers kept. A typed media refusal is NOT "unknown, resend": invalid bytes
 * (400), an expired upload stage (410) or this key's upload slot holding other
 * bytes (409) can't be repaired by resending the same key. Status first, so a
 * racing original that committed under this key answers instead (its replay,
 * or 409 if this request's content differs). Only when no work is committed
 * under the key does the typed media answer go back, with what the receipt
 * check found. The server never mints a key; a replacement submission is the
 * client's (and the person's) decision, after it has reconciled.
 */
export async function readerCreateFailureOutcome(err, operation, { verseId, userId }) {
  if (["idempotency_conflict", "operation_expired", "operation_committed_unavailable"].includes(err?.code)) {
    return readerCreateErrorOutcome(err);
  }
  // The upload layer's typed answers, and the byte inspector's refusals
  // (SR6-06: a mislabeled image reaches here as AttachmentInspectionError).
  const typed = typedUploadRefusal(err);
  if (!typed) return STATE_UNKNOWN;
  const mapped = mediaErrorResponse(typed, { afterReceiptBeforeInsert: true });
  if (typed.status >= 500) {
    // A transient upload answer: resending the same key is right, as before.
    return { status: mapped.status, headers: mapped.headers, body: { ok: false, ...mapped.body, retryable: true } };
  }
  const committed = await recoverReaderCreate(operation, { verseId, userId });
  if (committed) return committed;
  return {
    status: mapped.status,
    headers: mapped.headers,
    body: {
      ok: false,
      ...mapped.body,
      retryable: false,
      // definite refusals (bad or oversized bytes) can never commit under this
      // key; a slot conflict or expiry means nothing had committed when checked.
      operation: mapped.body.operation || { state: "not_found" },
    },
  };
}

/**
 * What a committed Reader create answers NOW. `row` is the committed work
 * (from the receipt, or from the losing side of a concurrent insert).
 */
export async function readerCreateCommittedOutcome(row, { verseId, userId }) {
  if (Number(row?.user_id) !== Number(userId) || String(row?.verse_id) !== String(verseId)
      || !row?.metadata || typeof row.metadata.reader !== "object") {
    return MISMATCH;
  }
  const [readable] = await filterRecipePublicationRows([row], userId);
  if (!readable) return committedUnavailable(row.id);
  let review = null;
  try {
    // A successful read with no pending review means published (or approved
    // since): the original hold in the stored metadata is history, not truth.
    review = await getRecipePublicationReview(row.id);
  } catch {
    // Unknown is not success: the client must not show "Published".
    review = { status: "unknown", reason: "publication_state_unavailable" };
  }
  return { status: 200, row, review };
}

/**
 * Status-first recovery for a keyed Reader create. Null when the operation has
 * never committed (a new create may proceed).
 */
export async function recoverReaderCreate(operation, { verseId, userId }) {
  if (!operation) return null;
  try {
    const row = await readOperationResult(operation);
    if (!row) return null;
    return await readerCreateCommittedOutcome(row, { verseId, userId });
  } catch (err) {
    // Includes a receipt that can't be read: never proceed to a new create on
    // an unknown answer (it would be refused by the receipt key anyway).
    return readerCreateErrorOutcome(err);
  }
}
