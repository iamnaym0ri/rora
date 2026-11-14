/**
 * PRIVILEGED REVIEW OF A SUBJECT'S MEDIA — least privilege, audited, private.
 *
 * WHY IT EXISTS. The byte authority (`authorize_owned_media_v4`) refuses an
 * object to EVERYONE, its author included, while any post that publishes it is
 * held, quarantined, soft-hidden or removed, and while its Verse is
 * quarantined. That is right for the public gateway and it is not changed here.
 * It also meant a moderator deciding a held image had no way to see it: the
 * portal renders the gateway URL and gets 404 (Phase 8A §3H, round-3 §3.5.3).
 *
 * WHAT IT GRANTS, AND TO WHOM. One object at a time, to a privileged session,
 * only while the request is part of authorised review work on the subject that
 * publishes the object:
 *
 *   · the subject is an OPEN review item: its moderation state is in the queue
 *     (`pending_review` or `flagged`), or a user report on it is open
 *     (`open`, `under_review`, `escalated`), or an appeal on it is open and the
 *     actor may action that appeal (the appeal rule the portal already uses:
 *     admin and above any appeal, a mod only appeals on its own decision);
 *   · an open queue item assigned to somebody is that person's work alone;
 *   · the object is one the subject's own row references (resolved here from
 *     the database, never taken from the request), registered as Rora-owned,
 *     not erased and not being removed;
 *   · CHILD-SAFETY MATERIAL IS NEVER SERVED: a subject carrying any code in
 *     the restricted child-safety set (CHILD_SAFETY_RESTRICTED_CODES), a report
 *     with such a code, or a child-safety case that was not closed without
 *     escalation gets no bytes at any tier, matching the case view's rule
 *     ("object keys are included because an operator acts on them; bytes never
 *     are", childSafetyCaseService.getCase).
 *     ONE EXCEPTION (MAIN-B5 C5-6.7, owner decision 2026-10-18, option A):
 *     a ROOT session that explicitly asks (`?reveal=child_safety`, which the
 *     portal sends only after a deliberate reveal on a blurred placeholder)
 *     may see it while the work is open: an open CSAM report on the subject or
 *     an open child-safety case. Every such byte request is audited before it
 *     is served, with no dedupe window. No other tier, and no request without
 *     the explicit flag, is ever served.
 *
 * Nothing is issued: there is no token, signed URL or bearer capability. Every
 * request (each video Range request included) is re-decided against the
 * current state, before the upstream fetch and again before the first byte, so
 * the access ends the moment the item is decided, reassigned or closed — and
 * with the privileged session itself (mod: 2 h idle, 4 h at most).
 *
 * PROTECTED RESPONSES. Served only under the concealed portal path, behind the
 * privileged session cookie (SameSite=Strict, scoped to the portal path).
 * `private, no-store`, `Vary: Cookie, Origin, Range`, `Cross-Origin-Resource-
 * Policy: same-origin`, `Referrer-Policy: no-referrer`, inline only. The edge
 * bypasses everything on the API host except `/media/v1/o/*`
 * (infra/cloudflare/cache-rules.json), and this path is never that. The public
 * gateway and its cache are untouched.
 *
 * AUDIT AND RETENTION. The first request for an object in each privileged
 * session and 10-minute window writes a `subject_media_reviewed` row to
 * privilege_audit_log BEFORE any byte (fail closed: no row, no bytes). It holds
 * who (account, tier, session, coarsened network), what (subject type and id,
 * object index and kind, which review item allowed it, the subject's
 * moderation state) and when. No object key, URL, filename or content. The
 * existing `assign_audit_retention` trigger gives it the owner-approved
 * `security_accountability` rule: restricted, review at 14 days, expiry at 30.
 * Refusals after the tier gate are recorded best-effort as `permission_denied`.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { canDo } from "./privilegePolicyGate.js";
import * as auditService from "./privilegeAuditService.js";
import {
  ADMISSION_SUBJECT_TYPES, CHILD_SAFETY_RESTRICTED_CODES, PRIV_AUDIT_TARGETS, hasRestrictedChildSafetyCode, reasonCodeList,
} from "../shared/contracts.js";
import { objectsForPost, ownedMediaIdsForPost } from "../../mediaArch/mediaRestrictions.js";
import { resolveOwnMediaUrl, resolveTrustedStorageUrl } from "../../mediaArch/mediaReference.js";
import { CACHE_POLICY, MEDIA_ERROR, bucketEntryForName, isSafeObjectKey } from "../../mediaArch/mediaContract.js";
import { StorageStreamError, sendMediaFailure, streamStorageObject } from "../../mediaArch/storageObjectStream.js";
import { isMediaObjectWithheld } from "../../mediaArch/withheldObjects.js";

export const REVIEW_ACTION = "review_subject_media";
export const REVIEW_AUDIT_ACTION = "subject_media_reviewed";
export const OPEN_QUEUE_DECISIONS = Object.freeze(["pending_review", "flagged"]);
export const OPEN_REPORT_STATUSES = Object.freeze(["open", "under_review", "escalated"]);
export const OPEN_APPEAL_STATUSES = Object.freeze(["open", "under_review", "escalated"]);
export const AUDIT_WINDOW_MS = 10 * 60 * 1000;
export const MAX_REVIEW_OBJECTS = 32;
// One restricted set for byte withholding, clear guards, queue filters and the
// worker (contract §2): `csam`, `csam_match`, `csam_uncertain`, the legacy
// `csam_suspected_derived` and `child_safety_review_priority`. Matching only
// `csam` served the other four.
const isRestrictedCode = (code) => CHILD_SAFETY_RESTRICTED_CODES.has(String(code ?? ""));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC = /^[1-9][0-9]{0,18}$/;
// The id shape each subject table uses. Anything else names no subject.
// A pending slot can be its own subject, `<key>:<slot>` (media safety
// contract §3.4), where <slot> is the installed column or the last path
// element (`12:pfp`, `41:heroImageUrl`): a held picture is reviewed without
// holding the account.
const PROFILE_OR_SLOT = /^[1-9][0-9]{0,18}(?::[A-Za-z0-9_]{1,64})?$/;
const SLOT_ID = /^[1-9][0-9]{0,18}:[A-Za-z0-9_]{1,64}$/;
const SUBJECT_ID_SHAPE = Object.freeze({
  post: NUMERIC, comment: NUMERIC, main_dm_message: NUMERIC, user_profile: PROFILE_OR_SLOT, verse_profile: PROFILE_OR_SLOT,
  verse_dm_message: UUID, verse_chat_message: UUID, seed_asset: UUID,
  board_cover: UUID, verse_visual: SLOT_ID, verse_resource: UUID, main_group_avatar: NUMERIC,
  // Release 2.2.18a (migration 54): the Discord picture of a connector row, `<connector id>:avatarMedia`.
  connector_avatar: SLOT_ID,
});

export function isReviewSubject(subjectType, subjectId) {
  return ADMISSION_SUBJECT_TYPES.includes(subjectType) && Boolean(SUBJECT_ID_SHAPE[subjectType]?.test(String(subjectId ?? "")));
}

const deny = (reason) => ({ allowed: false, reason, basis: null, state: null });

async function rowsOf(query) {
  const { data, error } = await query;
  if (error) throw Object.assign(new Error("review_state_unavailable"), { code: "review_state_unavailable" });
  return data;
}

/**
 * May this privileged actor see this subject's media right now?
 * Throws only when the state cannot be read; callers treat that as a refusal.
 */
export const CHILD_SAFETY_REVEAL_TIER = "root";

// ─── Quarantined nudity: blurred by default, root-only audited reveal ───────
// Owner B1 (29 Oct): media the classifier quarantined for nudity is shown
// BLURRED to every reviewer; only the root account can reveal the original,
// and every reveal is recorded (required audit, no dedupe window) before a
// byte. A blurred preview exists only for images; a video stays withheld until
// root reveals it. Child-safety codes never reach this point (withheld above).
export const NUDITY_CODES = Object.freeze(new Set(["adult_policy_violation"]));
export const NUDITY_REVEAL_TIER = "root";
export const NUDITY_REVEAL_AUDIT_ACTION = "quarantined_media_revealed";
export const NUDITY_REVEAL_QUERY = "nudity";
const BLUR_MAX_INPUT_BYTES = 25 * 1024 * 1024;

export function hasNudityCode(codes) {
  return reasonCodeList(codes).some((code) => NUDITY_CODES.has(String(code)));
}

/** `none` (ordinary review), `blurred`, `reveal` (root, audited) or `denied` (a non-root reveal request). */
export function nudityServingMode({ codes, actor, query }) {
  if (!hasNudityCode(codes)) return "none";
  if (query?.reveal !== NUDITY_REVEAL_QUERY) return "blurred";
  return actor?.tier === NUDITY_REVEAL_TIER ? "reveal" : "denied";
}

export async function downloadForBlur({ bucket, objectKey }, { db = supabase } = {}) {
  const { data, error } = await db.storage.from(bucket).download(objectKey);
  if (error || !data) throw Object.assign(new Error("blur_source_unavailable"), { code: "blur_source_unavailable" });
  if (Number(data.size) > BLUR_MAX_INPUT_BYTES) throw Object.assign(new Error("blur_source_too_large"), { code: "blur_source_too_large" });
  return Buffer.from(await data.arrayBuffer());
}

/** Down to 32 px and back up: unrecognisable, but enough to see what kind of image it is. */
export async function renderBlurred(buffer) {
  const sharp = (await import("sharp")).default;
  const small = await sharp(buffer, { limitInputPixels: 40_000_000 }).rotate()
    .resize(32, 32, { fit: "inside" }).blur(1.2).toBuffer();
  return sharp(small).resize(480, 480, { fit: "inside", kernel: "cubic" }).blur(6).jpeg({ quality: 60 }).toBuffer();
}

// The L1 object fence (review R2, PS-SAFE-API-724): true when the object is withheld OR the fence cannot answer.
async function withheldOrUnknown(object, isWithheld) {
  try { return (await isWithheld({ bucket: object.bucket, objectKey: object.objectKey })) === true; }
  catch { return true; }
}

async function sendBlurred(res, object, { download, render, stillServable, isWithheld = isMediaObjectWithheld }) {
  if (object.kind !== "image") return refuse(res);
  // A withheld object is never downloaded, rendered or returned, for any reviewer; an unknown answer refuses.
  if (await withheldOrUnknown(object, isWithheld)) return refuse(res);
  const blurred = await render(await download(object));
  // The download and render are asynchronous: decide again (authority, the
  // serving mode, the object, and the fence: a withhold can land meanwhile) before the first byte.
  if (!(await stillServable()) || await withheldOrUnknown(object, isWithheld)) return refuse(res);
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Content-Type", "image/jpeg");
  res.status(200);
  return res.end(blurred);
}

function revealAudit(req, actor, { subjectType, subjectId, basis, index, kind, admissionId = null }) {
  return auditService.recordAuditEventRequired({
    actorAccountId: actor.id, actorTier: actor.tier, actionType: NUDITY_REVEAL_AUDIT_ACTION,
    targetType: PRIV_AUDIT_TARGETS.CONTENT, targetId: `${subjectType}:${subjectId}`,
    payload: { subjectType, basis, objectIndex: index, kind, reveal: NUDITY_REVEAL_QUERY, ...(admissionId ? { admissionId } : {}) },
    ipAddress: req.ip, sessionId: req.privilegedSession?.id || null,
  });
}
const CLOSED_CASE_STATES = new Set(["resolved", "closed_no_escalation"]);

export async function decideSubjectMediaReview({ actor, subjectType, subjectId, childSafetyReveal = false }, { db = supabase } = {}) {
  if (!actor?.id || !canDo(actor, REVIEW_ACTION)) return deny("not_permitted");
  if (!isReviewSubject(subjectType, subjectId)) return deny("unknown_subject");
  const id = String(subjectId);
  const [state, reports, appeals, cases] = await Promise.all([
    rowsOf(db.from("moderation_subject_state")
      .select("decision_state, visibility_state, reason_codes, assigned_to, actioned_by")
      .eq("subject_type", subjectType).eq("subject_id", id).maybeSingle()),
    rowsOf(db.from("content_reports").select("status, reason_code").eq("subject_type", subjectType).eq("subject_id", id).limit(500)),
    rowsOf(db.from("appeal_submissions").select("status").eq("subject_type", subjectType).eq("subject_id", id).limit(100)),
    rowsOf(db.from("child_safety_cases").select("state").eq("subject_type", subjectType).eq("subject_id", id).limit(20)),
  ]);

  if (hasRestrictedChildSafetyCode(state?.reason_codes)
    || (reports || []).some((r) => isRestrictedCode(r.reason_code))
    || (cases || []).some((c) => c.state !== "closed_no_escalation")) {
    // Owner B1 (29 Oct): reveal is NEVER available for anything carrying a
    // child-safety code, at any tier (this replaces the earlier root reveal).
    // The case workflow records referrals without anyone viewing the bytes.
    void childSafetyReveal;
    return deny("child_safety_bytes_withheld");
  }
  if (state && OPEN_QUEUE_DECISIONS.includes(state.decision_state)) {
    if (state.assigned_to && state.assigned_to !== actor.id) return deny("assigned_elsewhere");
    return { allowed: true, reason: null, basis: "queue", state };
  }
  if ((reports || []).some((r) => OPEN_REPORT_STATUSES.includes(r.status))) {
    return { allowed: true, reason: null, basis: "report", state: state || null };
  }
  if ((appeals || []).some((a) => OPEN_APPEAL_STATUSES.includes(a.status))) {
    const mayAction = canDo(actor, "action_appeal") || (canDo(actor, "action_appeal_own") && state?.actioned_by === actor.id);
    return mayAction ? { allowed: true, reason: null, basis: "appeal", state: state || null } : deny("appeal_not_yours");
  }
  return deny("no_open_review");
}

// ─── Which objects a subject publishes ─────────────────────────────────────

// Only the media-bearing columns: a byte request never needs (and never opens)
// a message body.
const SUBJECT_MEDIA = Object.freeze({
  post: { table: "rora_posts", key: "id", columns: "id, media, metadata" },
  main_dm_message: { table: "main_messages", key: "id", columns: "id, attachments, meta" },
  verse_dm_message: { table: "dm_messages", key: "id", columns: "id, media_url, media_type, attachments, media_storage_bucket, media_storage_object_key" },
  verse_chat_message: { table: "verse_chat_messages", key: "id", columns: "id, media_url, media_type, media_storage_bucket, media_storage_object_key" },
  user_profile: { table: "user_profiles", key: "user_id", columns: "user_id, profile_picture, banner_picture, background_image" },
  verse_profile: { table: "verse_sub_accounts", key: "id", columns: "id, profiledata" },
  seed_asset: { table: "verse_seed_assets", key: "id", columns: "id, image_url, thumb_url, storage_object_key" },
});

const KEY_FIELDS = ["storagePath", "storageObjectKey", "storage_object_key", "objectKey", "object_key"];
const BUCKET_FIELDS = ["storageBucket", "storage_bucket", "bucket"];
const URL_FIELDS = ["url", "src", "mediaUrl", "media_url"];
const TYPE_FIELDS = ["type", "kind", "mimeType", "mime_type", "media_type"];
const OWNED_PATH = /\/media\/owned\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[?]|$)/i;
const firstString = (value, fields) => fields.map((f) => value?.[f]).find((v) => typeof v === "string" && v.trim())?.trim() || null;
const defaultBucket = () => process.env.SUPABASE_MEDIA_BUCKET || "rora-media";

function list(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object" && Array.isArray(value.visualMedia)) return value.visualMedia;
  return value ? [value] : [];
}

/** References a non-post subject row makes, in display order. */
function entriesFor(subjectType, row) {
  switch (subjectType) {
    case "main_dm_message": return [...list(row.attachments), ...list(row.meta?.attachments)];
    case "verse_dm_message":
    case "verse_chat_message": return [
      ...(row.media_storage_object_key ? [{ objectKey: row.media_storage_object_key, bucket: row.media_storage_bucket, type: row.media_type }] : []),
      ...(row.media_url ? [{ url: row.media_url, type: row.media_type }] : []),
      ...list(row.attachments),
    ];
    case "user_profile": return [row.profile_picture, row.banner_picture, row.background_image].filter(Boolean);
    case "verse_profile": return [row.profiledata?.pfp, row.profiledata?.profilePicture, row.profiledata?.avatarUrl, row.profiledata?.banner]
      .filter((value) => typeof value === "string" && value);
    case "seed_asset": return [
      ...(row.storage_object_key ? [{ objectKey: row.storage_object_key }] : []),
      ...[row.image_url, row.thumb_url].filter(Boolean),
    ];
    default: return [];
  }
}

function kindOf(objectKey, declared) {
  const type = String(declared || "").toLowerCase();
  if (type.startsWith("video")) return "video";
  if (type.startsWith("audio")) return "audio";
  if (type.startsWith("image")) return "image";
  const key = String(objectKey || "").toLowerCase();
  if (/\.(mp4|m4v|mov|webm|mkv|avi)$/.test(key)) return "video";
  if (/\.(mp3|m4a|aac|wav|ogg|flac)$/.test(key)) return "audio";
  return "image";
}

function referencesOf(subjectType, row) {
  const found = [];
  const ownedIds = new Set();
  const add = (bucket, objectKey, declared) => found.push({ bucket, objectKey, declared: declared || null });
  if (subjectType === "post") {
    const types = new Map((row?.metadata?.storageObjects || []).map((o) => [`${o?.bucket}\u0000${o?.objectKey || o?.object_key}`, o?.type]));
    for (const { bucket, objectKey } of objectsForPost(row)) add(bucket, objectKey, types.get(`${bucket}\u0000${objectKey}`));
    for (const id of ownedMediaIdsForPost(row)) ownedIds.add(id);
    return { found, ownedIds };
  }
  for (const entry of entriesFor(subjectType, row)) {
    const value = typeof entry === "string" ? { url: entry } : entry;
    if (!value || typeof value !== "object") continue;
    const declared = firstString(value, TYPE_FIELDS);
    const key = firstString(value, KEY_FIELDS);
    if (key) add(firstString(value, BUCKET_FIELDS) || defaultBucket(), key, declared);
    const url = firstString(value, URL_FIELDS);
    if (!url) continue;
    const owned = OWNED_PATH.exec(url);
    if (owned) { ownedIds.add(owned[1].toLowerCase()); continue; }
    const resolved = resolveOwnMediaUrl(url) || resolveTrustedStorageUrl(url);
    if (resolved) add(resolved.bucket, resolved.objectKey, declared);
  }
  return { found, ownedIds };
}

/**
 * The objects a subject publishes that review may serve, in display order.
 * Returns `{ items: [{ index, bucket, objectKey, kind }], withheld }`; keys never
 * leave the server.
 */
export async function subjectReviewObjects(subjectType, subjectId, { db = supabase } = {}) {
  const spec = SUBJECT_MEDIA[subjectType];
  if (!spec || !isReviewSubject(subjectType, subjectId)) return { items: [], withheld: 0 };
  let found;
  let ownedIds;
  if (SLOT_ID.test(String(subjectId))) {
    // A pending slot's objects are named by its open admission, not by the
    // live row (which keeps the last released picture until release).
    const admission = await rowsOf(db.from("media_admissions").select("objects")
      .eq("subject_type", subjectType).eq("subject_id", String(subjectId))
      .in("state", ["checking", "awaiting_review"]).order("admitted_at", { ascending: false }).limit(1).maybeSingle());
    if (!admission) return { items: [], withheld: 0 };
    found = [];
    ownedIds = new Set((Array.isArray(admission.objects) ? admission.objects : [])
      .map((o) => String(o?.objectId || "").toLowerCase()).filter((id) => UUID.test(id)));
  } else {
    const row = await rowsOf(db.from(spec.table).select(spec.columns).eq(spec.key, String(subjectId)).maybeSingle());
    if (!row) return { items: [], withheld: 0 };
    ({ found, ownedIds } = referencesOf(subjectType, row));
  }

  // `/media/owned/<id>` names an object by id; recover its key from the registry.
  found.push(...await ownedObjectRefs(ownedIds, { db }));
  return liveReviewObjects(found, { db });
}

/**
 * The servable subset of `found`, in order: a known bucket, a safe key, and
 * registered, live, not erased, not being removed — the same preconditions the
 * byte authority applies before any audience rule. `unregistered` (a Resource's
 * stored file, which is not an owned-media object) skips only the registry
 * check; erasure and fences still apply.
 */
async function liveReviewObjects(found, { db, unregistered = [] } = {}) {
  const unique = [];
  const seen = new Set();
  for (const ref of found) {
    const k = `${ref.bucket}\u0000${ref.objectKey}`;
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push(ref);
  }
  const candidates = unique.filter((r) => bucketEntryForName(r.bucket) && isSafeObjectKey(r.objectKey)).slice(0, MAX_REVIEW_OBJECTS);
  if (!candidates.length) return { items: [], withheld: unique.length };

  const keys = [...new Set(candidates.map((r) => r.objectKey))];
  const [registered, erased, fenced] = await Promise.all([
    rowsOf(db.from("owned_media_objects").select("bucket, object_key, deleted_at").in("object_key", keys)),
    rowsOf(db.from("media_erasure_ledger").select("bucket, object_key").in("object_key", keys)),
    rowsOf(db.from("media_storage_fences").select("bucket, object_key, state").in("object_key", keys)),
  ]);
  const has = (rows, r, extra = () => true) => (rows || []).some((x) => x.bucket === r.bucket && x.object_key === r.objectKey && extra(x));
  const exempt = (r) => unregistered.some((u) => u.bucket === r.bucket && u.objectKey === r.objectKey);
  const items = [];
  for (const r of candidates) {
    const live = (exempt(r) || has(registered, r, (x) => x.deleted_at == null)) && !has(erased, r) && !has(fenced, r, (x) => x.state !== "live");
    if (live) items.push({ index: items.length, bucket: r.bucket, objectKey: r.objectKey, kind: kindOf(r.objectKey, r.declared) });
  }
  return { items, withheld: unique.length - items.length };
}

/** Registry rows for owned-media ids, as review references (kind from `declared`). */
async function ownedObjectRefs(ownedIds, { db, declared = new Map() } = {}) {
  if (!ownedIds.size) return [];
  const owned = await rowsOf(db.from("owned_media_objects").select("id, bucket, object_key").in("id", [...ownedIds]));
  const byId = new Map((owned || []).map((o) => [String(o.id).toLowerCase(), o]));
  // In the caller's order, not the registry's.
  return [...ownedIds].map((id) => byId.get(id)).filter(Boolean)
    .map((o) => ({ bucket: o.bucket, objectKey: o.object_key, declared: declared.get(String(o.id).toLowerCase()) || null }));
}

export function reviewMediaPath(subjectType, subjectId, index) {
  return `/queue/item/${encodeURIComponent(subjectType)}/${encodeURIComponent(String(subjectId))}/media/${index}`;
}

/**
 * The portal's view of review access for a subject. Never throws; never
 * carries an object key.
 */
export async function describeSubjectMediaReview({ actor, subjectType, subjectId, childSafetyReveal = false }, { db = supabase } = {}) {
  try {
    const decision = await decideSubjectMediaReview({ actor, subjectType, subjectId, childSafetyReveal }, { db });
    if (!decision.allowed) return { available: false, reason: decision.reason, basis: null, items: [], withheld: 0 };
    const { items, withheld } = await subjectReviewObjects(subjectType, subjectId, { db });
    const blurred = hasNudityCode(decision.state?.reason_codes);
    return {
      available: true, reason: null, basis: decision.basis, withheld,
      ...(blurred ? { blurred: true, revealTier: NUDITY_REVEAL_TIER, canReveal: actor?.tier === NUDITY_REVEAL_TIER } : {}),
      items: items.map(({ index, kind }) => ({ index, kind, path: reviewMediaPath(subjectType, subjectId, index) })),
    };
  } catch (error) {
    logger.warn({ code: error?.code || "review_unavailable", subjectType, context: "subjectMediaReview" }, "Media review state unavailable");
    return { available: false, reason: "review_unavailable", basis: null, items: [], withheld: 0 };
  }
}

// ─── The byte route ─────────────────────────────────────────────────────────

// One durable row per (privileged session, subject, object) per window. A
// request that arrives while that row is still being written waits for the same
// write, so a failed write refuses every request that depended on it.
const audited = new Map();
async function ensureAudited(key, at, write) {
  if (audited.size > 5000) for (const [k, entry] of audited) if (entry.until <= at && !entry.pending) audited.delete(k);
  const entry = audited.get(key);
  if (entry && entry.until > at) {
    if (entry.pending) await entry.pending;
    return false;
  }
  const pending = write();
  audited.set(key, { until: at + AUDIT_WINDOW_MS, pending });
  try {
    await pending;
    audited.set(key, { until: at + AUDIT_WINDOW_MS, pending: null });
    return true;
  } catch (error) {
    audited.delete(key);
    throw error;
  }
}
/** Test seam: forget the dedupe window. */
export function resetReviewAuditWindow() { audited.clear(); }

function refuse(res) {
  return sendMediaFailure(res, new StorageStreamError(MEDIA_ERROR.NOT_FOUND));
}

function recordRefusal(req, subjectType, subjectId, reason) {
  auditService.recordAuditEvent({
    actorAccountId: req.privilegedActor.id,
    actorTier: req.privilegedActor.tier,
    actionType: "permission_denied",
    targetType: PRIV_AUDIT_TARGETS.CONTENT,
    targetId: `${subjectType}:${subjectId}`,
    payload: { action: REVIEW_ACTION, reason },
    ipAddress: req.ip,
    sessionId: req.privilegedSession?.id || null,
  }).catch(() => {});
}

/**
 * GET|HEAD …/queue/item/:subjectType/:subjectId/media/:index
 * The router has already applied the tier gate (`assertCan`).
 */
export async function serveSubjectMediaForReview(req, res, { db = supabase, stream = streamStorageObject, now = Date.now,
  download = (object) => downloadForBlur(object, { db }), render = renderBlurred, isWithheld = isMediaObjectWithheld } = {}) {
  const { subjectType, subjectId } = req.params;
  const index = /^[0-9]{1,2}$/.test(String(req.params.index)) ? Number(req.params.index) : -1;
  const actor = req.privilegedActor;
  const childSafetyReveal = req.query?.reveal === "child_safety";
  try {
    if (index < 0 || !isReviewSubject(subjectType, subjectId)) return refuse(res);
    const decision = await decideSubjectMediaReview({ actor, subjectType, subjectId, childSafetyReveal }, { db });
    if (!decision.allowed) {
      recordRefusal(req, subjectType, subjectId, decision.reason);
      return refuse(res);
    }
    const { items } = await subjectReviewObjects(subjectType, subjectId, { db });
    const object = items[index];
    if (!object) return refuse(res);

    const nudity = nudityServingMode({ codes: decision.state?.reason_codes, actor, query: req.query });
    if (nudity === "denied") {
      recordRefusal(req, subjectType, subjectId, "nudity_reveal_root_only");
      return refuse(res);
    }
    if (nudity === "reveal") {
      await revealAudit(req, actor, { subjectType, subjectId, basis: decision.basis, index, kind: object.kind });
    }

    // Fail closed: a review nobody can account for is not served. A
    // child-safety reveal is audited on every request (no dedupe window).
    const childSafetyBasis = String(decision.basis || "").startsWith("child_safety_");
    const auditKey = `${req.privilegedSession?.id}\u0000${subjectType}\u0000${subjectId}\u0000${index}`;
    const writeAudit = () => auditService.recordAuditEventRequired({
      actorAccountId: actor.id,
      actorTier: actor.tier,
      actionType: REVIEW_AUDIT_ACTION,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: `${subjectType}:${subjectId}`,
      payload: {
        subjectType, basis: decision.basis, objectIndex: index, kind: object.kind,
        decisionState: decision.state?.decision_state || null, visibilityState: decision.state?.visibility_state || null,
        auditWindowSeconds: childSafetyBasis ? 0 : AUDIT_WINDOW_MS / 1000,
        ...(childSafetyBasis ? { childSafetyReveal: true } : {}),
      },
      ipAddress: req.ip,
      sessionId: req.privilegedSession?.id || null,
    });
    if (childSafetyBasis) await writeAudit();
    else await ensureAudited(auditKey, now(), writeAudit);

    // Decided again once the bytes are ready and before the first byte or
    // validator: a decision, reassignment, closure, child-safety case, a new
    // classification that changes the serving mode (an ordinary item gaining
    // a nudity code, or losing it) or a different object stops it. A changed
    // mode is refused, never served under the earlier mode or reveal audit.
    const stillServable = async () => {
      const again = await decideSubjectMediaReview({ actor, subjectType, subjectId, childSafetyReveal }, { db });
      if (!again.allowed) return false;
      if (nudityServingMode({ codes: again.state?.reason_codes, actor, query: req.query }) !== nudity) return false;
      const current = await subjectReviewObjects(subjectType, subjectId, { db });
      const same = current.items[index];
      return Boolean(same && same.bucket === object.bucket && same.objectKey === object.objectKey);
    };
    if (nudity === "blurred") return await sendBlurred(res, object, { download, render, stillServable, isWithheld });

    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    await stream({
      req, res, bucket: object.bucket, objectKey: object.objectKey,
      cacheControl: CACHE_POLICY.PRIVATE,
      corp: "same-origin",
      beforeResponse: stillServable,
    });
  } catch (error) {
    if (!(error instanceof StorageStreamError)) {
      logger.warn({ code: error?.code || "review_media_failed", context: "subjectMediaReview" }, "Review media refused");
      if (!res.headersSent && error?.code === "privilege_audit_unavailable") {
        return sendMediaFailure(res, new StorageStreamError(MEDIA_ERROR.UPSTREAM_UNAVAILABLE));
      }
      return refuse(res);
    }
    return sendMediaFailure(res, error);
  }
}

// ─── Admission-held media (slots, and anything a media admission holds) ─────
//
// A slot admission (a profile or persona picture, board cover, Verse visual,
// Resource, group avatar) has no queue row and its object is not in the live
// row until release, and one subject (an account) can hold several slots at
// once. So the held-media queue reviews BY ADMISSION: the objects are exactly
// the ones the admission names, and every rule above still applies — the tier
// gate, child-safety withholding (the admission's own codes included), an
// assignment on the subject, registry/erasure/fence preconditions, the
// fail-closed audit before any byte, and a fresh decision before the first byte.

export const OPEN_ADMISSION_STATES = Object.freeze(["checking", "awaiting_review"]);
export const ADMISSION_REVIEW_COLUMNS =
  "id, subject_type, subject_id, revision, state, hold_reason, objects, suitability_codes:assessment->suitability->reasonCodes";

/** The codes an admission carries itself: its hold reason and the screening's codes. */
export function admissionReasonCodes(admission) {
  const suitability = reasonCodeList(admission?.suitability_codes);
  return [...new Set([...(admission?.hold_reason ? [String(admission.hold_reason)] : []), ...suitability])];
}

export async function readAdmissionForReview(admissionId, { db = supabase } = {}) {
  if (!UUID.test(String(admissionId || ""))) return null;
  return rowsOf(db.from("media_admissions").select(ADMISSION_REVIEW_COLUMNS).eq("id", String(admissionId)).maybeSingle());
}

/** May this actor see this admission's held objects right now? */
export async function decideAdmissionMediaReview({ actor, admission }, { db = supabase } = {}) {
  if (!actor?.id || !canDo(actor, REVIEW_ACTION)) return deny("not_permitted");
  if (!admission || !OPEN_ADMISSION_STATES.includes(admission.state)) return deny("no_open_review");
  if (!isReviewSubject(admission.subject_type, admission.subject_id)) return deny("unknown_subject");
  const subjectType = admission.subject_type;
  const id = String(admission.subject_id);
  const [state, reports, cases] = await Promise.all([
    rowsOf(db.from("moderation_subject_state")
      .select("decision_state, visibility_state, reason_codes, assigned_to, actioned_by")
      .eq("subject_type", subjectType).eq("subject_id", id).maybeSingle()),
    rowsOf(db.from("content_reports").select("status, reason_code").eq("subject_type", subjectType).eq("subject_id", id).limit(500)),
    rowsOf(db.from("child_safety_cases").select("state").eq("subject_type", subjectType).eq("subject_id", id).limit(20)),
  ]);
  if (hasRestrictedChildSafetyCode([...admissionReasonCodes(admission), ...reasonCodeList(state?.reason_codes)])
    || (reports || []).some((r) => isRestrictedCode(r.reason_code))
    || (cases || []).some((c) => c.state !== "closed_no_escalation")) {
    return deny("child_safety_bytes_withheld");
  }
  if (state?.assigned_to && OPEN_QUEUE_DECISIONS.includes(state.decision_state) && state.assigned_to !== actor.id) {
    return deny("assigned_elsewhere");
  }
  return { allowed: true, reason: null, basis: "admission", state: state || null };
}

/** The objects an admission names, servable ones only, in its order. */
export async function admissionReviewObjects(admission, { db = supabase } = {}) {
  const objects = Array.isArray(admission?.objects) ? admission.objects : [];
  const ownedIds = new Set();
  const declared = new Map();
  const named = [];
  for (const object of objects) {
    const id = String(object?.objectId || "").toLowerCase();
    if (UUID.test(id)) {
      ownedIds.add(id);
      declared.set(id, object?.mime || null);
    } else if (typeof object?.bucket === "string" && typeof object?.objectKey === "string") {
      named.push({ bucket: object.bucket, objectKey: object.objectKey, declared: object?.mime || null });
    }
  }
  const found = await ownedObjectRefs(ownedIds, { db, declared });
  // An object named only by location is accepted where the subject's own row
  // stores it: a Resource's file (Resources are not owned-media objects). The
  // location is checked against the database row, never taken from the ledger alone.
  let unregistered = [];
  if (named.length && admission.subject_type === "verse_resource" && UUID.test(String(admission.subject_id))) {
    const row = await rowsOf(db.from("verse_resources").select("id, storage_bucket, storage_object_key")
      .eq("id", String(admission.subject_id)).maybeSingle());
    unregistered = named.filter((n) => row && n.bucket === row.storage_bucket && n.objectKey === row.storage_object_key);
    found.push(...unregistered);
  }
  const { items } = await liveReviewObjects(found, { db, unregistered });
  return { items, withheld: Math.max(0, objects.length - items.length) };
}

export function admissionMediaPath(admissionId, index) {
  return `/held-media/${encodeURIComponent(String(admissionId))}/media/${index}`;
}

/** The portal's view of review access for an admission. Never throws; never carries a key. */
export async function describeAdmissionMediaReview({ actor, admission }, { db = supabase } = {}) {
  try {
    const decision = await decideAdmissionMediaReview({ actor, admission }, { db });
    if (!decision.allowed) return { available: false, reason: decision.reason, basis: null, items: [], withheld: 0 };
    const { items, withheld } = await admissionReviewObjects(admission, { db });
    const blurred = hasNudityCode([...admissionReasonCodes(admission), ...reasonCodeList(decision.state?.reason_codes)]);
    return {
      available: true, reason: null, basis: decision.basis, withheld,
      ...(blurred ? { blurred: true, revealTier: NUDITY_REVEAL_TIER, canReveal: actor?.tier === NUDITY_REVEAL_TIER } : {}),
      items: items.map(({ index, kind }) => ({ index, kind, path: admissionMediaPath(admission.id, index) })),
    };
  } catch (error) {
    logger.warn({ code: error?.code || "review_unavailable", context: "subjectMediaReview.admission" }, "Admission media review state unavailable");
    return { available: false, reason: "review_unavailable", basis: null, items: [], withheld: 0 };
  }
}

/**
 * GET|HEAD …/held-media/:admissionId/media/:index
 * The router has already applied the tier gate (`assertCan`).
 */
export async function serveAdmissionMediaForReview(req, res, { db = supabase, stream = streamStorageObject, now = Date.now,
  download = (object) => downloadForBlur(object, { db }), render = renderBlurred, isWithheld = isMediaObjectWithheld } = {}) {
  const index = /^[0-9]{1,2}$/.test(String(req.params.index)) ? Number(req.params.index) : -1;
  const actor = req.privilegedActor;
  try {
    if (index < 0) return refuse(res);
    const admission = await readAdmissionForReview(req.params.admissionId, { db });
    if (!admission) return refuse(res);
    const { subject_type: subjectType, subject_id: subjectId } = admission;
    const decision = await decideAdmissionMediaReview({ actor, admission }, { db });
    if (!decision.allowed) {
      recordRefusal(req, subjectType, subjectId, decision.reason);
      return refuse(res);
    }
    const { items } = await admissionReviewObjects(admission, { db });
    const object = items[index];
    if (!object) return refuse(res);

    const nudity = nudityServingMode({ codes: [...admissionReasonCodes(admission), ...reasonCodeList(decision.state?.reason_codes)], actor, query: req.query });
    if (nudity === "denied") {
      recordRefusal(req, subjectType, subjectId, "nudity_reveal_root_only");
      return refuse(res);
    }
    if (nudity === "reveal") {
      await revealAudit(req, actor, { subjectType, subjectId, basis: decision.basis, index, kind: object.kind, admissionId: admission.id });
    }

    const auditKey = `${req.privilegedSession?.id}\u0000admission\u0000${admission.id}\u0000${index}`;
    await ensureAudited(auditKey, now(), () => auditService.recordAuditEventRequired({
      actorAccountId: actor.id,
      actorTier: actor.tier,
      actionType: REVIEW_AUDIT_ACTION,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: `${subjectType}:${subjectId}`,
      payload: {
        subjectType, basis: decision.basis, admissionId: admission.id, admissionState: admission.state,
        objectIndex: index, kind: object.kind, auditWindowSeconds: AUDIT_WINDOW_MS / 1000,
      },
      ipAddress: req.ip,
      sessionId: req.privilegedSession?.id || null,
    }));
    // The same final check as the subject path, plus the admission's
    // revision; the mode is recomputed from the CURRENT admission's codes.
    const stillServable = async () => {
      const current = await readAdmissionForReview(admission.id, { db });
      const again = await decideAdmissionMediaReview({ actor, admission: current }, { db });
      if (!again.allowed || current.revision !== admission.revision) return false;
      const mode = nudityServingMode({ codes: [...admissionReasonCodes(current), ...reasonCodeList(again.state?.reason_codes)], actor, query: req.query });
      if (mode !== nudity) return false;
      const same = (await admissionReviewObjects(current, { db })).items[index];
      return Boolean(same && same.bucket === object.bucket && same.objectKey === object.objectKey);
    };
    if (nudity === "blurred") return await sendBlurred(res, object, { download, render, stillServable, isWithheld });

    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    await stream({
      req, res, bucket: object.bucket, objectKey: object.objectKey,
      cacheControl: CACHE_POLICY.PRIVATE,
      corp: "same-origin",
      beforeResponse: stillServable,
    });
  } catch (error) {
    if (!(error instanceof StorageStreamError)) {
      logger.warn({ code: error?.code || "review_media_failed", context: "subjectMediaReview.admission" }, "Admission review media refused");
      if (!res.headersSent && error?.code === "privilege_audit_unavailable") {
        return sendMediaFailure(res, new StorageStreamError(MEDIA_ERROR.UPSTREAM_UNAVAILABLE));
      }
      return refuse(res);
    }
    return sendMediaFailure(res, error);
  }
}
