// PRIVATE MEDIA ADMISSION — API side (IMPLEMENTATION-CONTRACTS §0, §1, §3.3, §4.3)
// ============================================================================
// A message (or profile slot) that carries media is written HELD, in the same
// transaction as its admission record, and is released only by the database's
// one release path after the required checks pass. The API's part:
//
//   1. pick the admission mode (RORA_MEDIA_ADMISSION_MODE) — there is no
//      publish-first mode, and an unknown value means `hold_all`;
//   2. refuse media outright when the mode is `refuse_new` or when the schema
//      cannot hold it (old or rolled-back database): fail CLOSED, text unaffected;
//   3. describe the staged objects (digest, MIME, class, size) and the required
//      capabilities in `meta.mediaAdmission` (or the `media_admission` column);
//   4. shape the owner's view of the admission state.
//
// Recipient effects (doorbell, unread signal, seat reopen, inbox, push) are not
// produced here at all; the release outbox drainer produces them after release.
import crypto from "node:crypto";
import { logger } from "./logger.js";
import { mediaError } from "./mediaErrors.js";
import {
  MEDIA_POLICY,
  UNSUPPORTED_SCREENING_CLASSES,
  requiredCapabilitiesFor,
} from "./mediaClasses.js";
import { columnAvailable, tableAvailable } from "./schemaCapabilities.js";
import { CHILD_SAFETY_RESTRICTED_CODES } from "../moderationArch/shared/contracts.js";

const isChildSafetyCode = (code) => CHILD_SAFETY_RESTRICTED_CODES.has(String(code ?? ""));

export const ADMISSION_MODES = Object.freeze({ ENFORCE: "enforce", HOLD_ALL: "hold_all", REFUSE_NEW: "refuse_new" });
const KNOWN_MODES = new Set(Object.values(ADMISSION_MODES));
let warnedMode = null;

/**
 * The active admission mode. Unset → `enforce`. Any value that is not one of the
 * three modes (a typo, "off", "publish_first") → `hold_all`: the safe fallback
 * that still admits media, for a human. Publish-first does not exist.
 */
export function admissionMode(env = process.env) {
  const raw = String(env.RORA_MEDIA_ADMISSION_MODE ?? "").trim().toLowerCase();
  if (!raw) return ADMISSION_MODES.ENFORCE;
  if (KNOWN_MODES.has(raw)) return raw;
  if (warnedMode !== raw) {
    warnedMode = raw;
    logger.warn({ context: "media.admission.mode" }, "Unrecognized RORA_MEDIA_ADMISSION_MODE; holding all new media for review");
  }
  return ADMISSION_MODES.HOLD_ALL;
}

/** The subject types this API admits (contract §3.1 subject_type values). */
export const ADMISSION_SUBJECTS = Object.freeze({
  MAIN_DM_MESSAGE: "main_dm_message",
  VERSE_DM_MESSAGE: "verse_dm_message",
  USER_PROFILE: "user_profile",
  MAIN_GROUP_AVATAR: "main_group_avatar",
});

// What each surface needs from the schema before media may be written there.
// `moderation_media_jobs.admission_id` exists only while migration 04 (the
// database-enforced hold) is applied — its rollback drops it — so a schema
// with the ledger (01) and delivery order (02) but without the hold trigger is
// refused too, instead of publishing and then withdrawing.
const HOLDS = ["column", "moderation_media_jobs", "admission_id"];
const SURFACE_REQUIREMENTS = Object.freeze({
  main_dm: [["column", "main_messages", "visible_at"], ["table", "media_admissions"], HOLDS],
  look_into: [["column", "dm_messages", "visible_at"], ["column", "dm_messages", "media_admission"], ["table", "media_admissions"], HOLDS],
  slot: [["table", "media_admissions"], HOLDS],
});

/**
 * Refuse media unless it can be admitted privately. Throws a typed 503
 * `media_uploads_paused` for `refuse_new`, for a schema without the admission
 * objects, and when the schema cannot be inspected. Returns the mode otherwise.
 */
export async function assertMediaAdmissionReady({ surface, env = process.env, db } = {}) {
  const mode = admissionMode(env);
  if (mode === ADMISSION_MODES.REFUSE_NEW) throw mediaError("media_uploads_paused", { reason: "admission_mode_refuse_new" });
  const requirements = SURFACE_REQUIREMENTS[surface];
  if (!requirements) throw mediaError("media_uploads_paused", { reason: "admission_surface_unknown" });
  try {
    for (const [kind, table, column] of requirements) {
      const ok = kind === "column"
        ? await columnAvailable(table, column, db ? { db } : undefined)
        : await tableAvailable(table, db ? { db, column: "id" } : { column: "id" });
      if (!ok) {
        logger.error({ context: "media.admission.schema", surface, missing: `${table}${column ? `.${column}` : ""}` },
          "Media admission schema is missing; refusing new media (text unaffected)");
        throw mediaError("media_uploads_paused", { reason: "admission_schema_unavailable" });
      }
    }
  } catch (error) {
    if (error?.code === "media_uploads_paused") throw error;
    throw mediaError("media_uploads_paused", { reason: "admission_schema_unverified", cause: error });
  }
  return mode;
}

/** sha256 over the ordered object digests and MIME types (text is never hashed in clear). */
export function admissionRevision(objects) {
  const material = JSON.stringify({ v: 1, policy: MEDIA_POLICY, media: (objects || []).map((o) => [o.sha256, o.mime]) });
  return crypto.createHash("sha256").update(material).digest("hex");
}

/**
 * The admission description the database reads in the insert transaction.
 * `objects` come from the staging path: {objectId, sha256, mime, class, bytes}.
 */
export function buildMediaAdmission({ objects, mode = ADMISSION_MODES.ENFORCE, submittedAt = new Date().toISOString() }) {
  // bucket/objectKey let the database match each object to its stage and the
  // worker fetch it (the shape media_safety_resolve_items_v1 produces).
  const list = (objects || []).map((o) => ({
    objectId: o.objectId ?? null,
    ...(o.bucket ? { bucket: String(o.bucket) } : {}),
    ...(o.objectKey ? { objectKey: String(o.objectKey) } : {}),
    sha256: String(o.sha256),
    mime: String(o.mime),
    class: String(o.class),
    bytes: Number(o.bytes),
    ...scanPartFields(o),
  }));
  if (!list.length) throw new Error("media admission needs at least one object");
  // CS-1 (PS-SAFE-API-906): a PDF/audio object whose every scanned part is listed is decided by its
  // parts (expandScanParts); it is not an unsupported class and needs nothing of its own.
  const screened = list.filter((o) => !coveredByScanParts(o, list));
  const required = [...new Set(screened.flatMap((o) => requiredCapabilitiesFor(o.class)))].sort();
  const unsupported = [...new Set(screened.map((o) => o.class).filter((c) => UNSUPPORTED_SCREENING_CLASSES.has(c)))].sort();
  // Unsupported classes are never auto-released: the whole submission waits for
  // a human (contract §1). `hold_all` does the same for every new item.
  const hold = unsupported.length
    ? { stage: "human", reason: "unsupported_media_class" }
    : mode === ADMISSION_MODES.HOLD_ALL ? { stage: "human", reason: "admission_mode_hold_all" } : null;
  return {
    v: 1,
    policy: MEDIA_POLICY,
    mode,
    revision: admissionRevision(list),
    requiredCapabilities: required,
    unsupportedClasses: unsupported,
    objects: list,
    hold,
    submittedAt,
  };
}

// ── CS-1 scan parts (PS-SAFE-API-906; migration PLATFORM_SWEEP 15) ─────────
// A part is named by partBucket/partKey, never objectKey: the stage cleaner keeps and the slot release
// publishes only what an admission names by objectId/objectKey, so a part stays a transient scan input.
const SCAN_PART_PARENTS = new Set(["pdf", "audio", "video"]);
function scanPartFields(o) {
  const out = {};
  if (o?.partOf != null) {
    Object.assign(out, { partBucket: String(o.partBucket ?? ""), partKey: String(o.partKey ?? ""), partOf: String(o.partOf),
      partKind: String(o.partKind ?? ""), partOrdinal: Number(o.partOrdinal) });
  }
  if (Number.isSafeInteger(o?.coveredByParts) && o.coveredByParts > 0) out.coveredByParts = o.coveredByParts;
  if (Number.isSafeInteger(o?.parts) && o.parts > 0) out.parts = o.parts;
  return out;
}

/** The worker's rule (media_assessment.covered_by_parts): every one of the n parts is listed. */
export function coveredByScanParts(o, list) {
  if (!["pdf", "audio"].includes(o?.class) || !Number.isSafeInteger(o.coveredByParts) || o.coveredByParts < 1) return false;
  const parts = new Set(list.filter((p) => p.partOf === o.sha256 && p.class === "image" && p.sha256 && p.partBucket && p.partKey)
    .map((p) => `${p.sha256}:${p.partOrdinal}`));
  return parts.size >= o.coveredByParts;
}

/**
 * Slot admissions are written by the API, not by the database's builder, so the API asks the
 * database for the same expansion (media_safety_expand_parts_v1). Only files that can carry parts
 * ask. Any failure returns the objects unchanged: the file is then held for a person, as before.
 */
export async function expandScanParts(objects, ownerUserId, { db } = {}) {
  const list = Array.isArray(objects) ? objects : [];
  if (!list.some((o) => SCAN_PART_PARENTS.has(String(o?.class)) && o?.bucket && o?.objectKey && /^[a-f0-9]{64}$/.test(String(o?.sha256 || "")))) return list;
  try {
    const client = db || (await import("./db.js")).supabase;
    const { data, error } = await client.rpc("media_safety_expand_parts_v1", { p_objects: list, p_owner: Number(ownerUserId) });
    if (error) throw error;
    const expanded = Array.isArray(data) ? data : null;
    // The database keeps the input objects first, in order, and appends parts.
    if (!expanded || expanded.length < list.length || list.some((o, i) => expanded[i]?.sha256 !== o.sha256)) throw new Error("unexpected expansion");
    return expanded;
  } catch (error) {
    logger.warn({ context: "media.admission.scanParts", code: /^[A-Za-z0-9_]{1,40}$/.test(String(error?.code || "")) ? error.code : "expand_failed" },
      "Scan parts not expanded; the file waits for a person");
    return list;
  }
}

/** Staged upload result → admission object. */
export function admissionObjectFromUpload(uploaded) {
  return {
    objectId: uploaded?.mediaId ?? null,
    bucket: uploaded?.bucket ?? null,
    objectKey: uploaded?.objectKey ?? null,
    sha256: uploaded?.sha256,
    mime: uploaded?.mime,
    class: uploaded?.mediaClass,
    bytes: uploaded?.bytes,
  };
}

const OWNER_STATES = Object.freeze({
  checking: "checking",
  awaiting_review: "awaiting_review",
  refused: "refused",
  released: "released",
  // PLATFORM-SWEEP 20 (CS-6 G2, contract cs6-send-2026-10-31.3): the checks could not be completed after the
  // automatic retries; the message was never delivered. The sender sees "Couldn't be sent", with no reason.
  failed: "failed",
});

/**
 * The owner's additive view of one `media_admissions` row (contract §4.3):
 * `{admission: {state, since, reasonCode?}, review: {stage}}`, or null.
 */
export function ownerAdmissionView(row) {
  if (!row || !OWNER_STATES[row.state]) return null;
  const state = OWNER_STATES[row.state];
  const human = Boolean(row.human_decision) || state === "awaiting_review";
  const since = state === "released" ? (row.released_at || row.decided_at || row.admitted_at)
    : state === "checking" ? row.admitted_at
      : (row.decided_at || row.admitted_at);
  const admission = { state, since: since || null };
  // MAIN-B5 C5-6.7: the owner is never told a child-safety reason.
  if (row.hold_reason && state !== "released" && state !== "failed" && !isChildSafetyCode(row.hold_reason)) admission.reasonCode = String(row.hold_reason);
  return { admission, review: { stage: human ? "human" : "automated" } };
}

/**
 * The view for a held message when the ledger row is not at hand: the
 * database's envelope (state, heldAt — written into the row by the hold
 * trigger) wins over what the API asked for (`hold`).
 */
export function initialOwnerAdmissionView(meta, since) {
  const envelopeState = OWNER_STATES[meta?.state] || null;
  const state = envelopeState || (meta?.hold ? "awaiting_review" : "checking");
  const reason = meta?.hold?.reason || null;
  return {
    admission: {
      state,
      since: meta?.heldAt || since || null,
      ...(state === "awaiting_review" && reason && !isChildSafetyCode(reason) ? { reasonCode: reason } : {}),
    },
    review: { stage: state === "checking" ? "automated" : "human" },
  };
}

/**
 * Merge the owner's admission view into an item's `_moderation` without
 * replacing fields the read filter already set (additive, C5-compatible).
 */
export function withOwnerAdmission(item, view, { held = false } = {}) {
  if (!item || !view) return item;
  const existing = item._moderation && typeof item._moderation === "object" ? item._moderation : null;
  const base = existing || (held ? {
    moderationState: "soft_hidden",
    reportable: false,
    viewerVisibility: "under_review_notice",
    removalReasonCode: null,
  } : {});
  return {
    ...item,
    _moderation: {
      ...base,
      admission: base.admission || view.admission,
      review: base.review || view.review,
    },
  };
}

/** A release read must belong to this exact persisted message admission. */
export function isReleasedMessageAdmission(row, { subjectType, subjectId, ownerId, envelope } = {}) {
  return Boolean(row && row.state === "released"
    && typeof row.released_at === "string" && Number.isFinite(Date.parse(row.released_at))
    && Number.isSafeInteger(Number(ownerId)) && Number(ownerId) > 0
    && Number(row.owner_user_id) === Number(ownerId)
    && row.subject_type === subjectType && subjectId != null && String(row.subject_id) === String(subjectId)
    && typeof row.id === "string" && row.id.length > 0 && row.id === envelope?.admissionId
    && typeof row.revision === "string" && row.revision.length > 0 && row.revision === envelope?.revision);
}

/** Admission/operation log line (S4). No user id, text, URL or object key. */
export function logAdmission({ surface, operationId = null, objects = [], outcome, held = null, ...diagnostics }) {
  const mimes = [...new Set((objects || []).map((o) => String(o?.mime || o?.mimetype || o?.type || "unknown").toLowerCase()))]
    .map((mime) => (/^[a-z]+\/[a-z0-9.+-]{1,60}$/.test(mime) ? mime : "unknown")).slice(0, 6);
  const bytes = (objects || []).reduce((sum, o) => sum + (Number(o?.bytes ?? o?.size) || 0), 0);
  const fields = {
    context: "media.admission",
    surface,
    op: operationId ? String(operationId).slice(0, 8) : null,
    files: (objects || []).length,
    bytes,
    mime: mimes,
    outcome: /^[a-z_]{1,60}$/.test(String(outcome || "")) ? outcome : "unknown",
    ...(held === null ? {} : { held }),
  };
  for (const [key, value] of Object.entries(diagnostics)) {
    if (["storageStatus", "storageStatusCode", "reason", "source"].includes(key) && value != null) fields[key] = value;
  }
  logger.info(fields, "Media admission");
}
