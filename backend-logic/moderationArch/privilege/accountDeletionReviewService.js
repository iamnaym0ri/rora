import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { supabase } from "../../shared/db.js";
import { openCleanupSubjectAddress } from "../../roraArch/services/accountCleanupService.js";
import { assessCopyInventory, ASSESSMENT_VERSION } from "../../roraArch/services/accountCopyInventoryService.js";
import { OUTCOMES, composeReason, verifiedRetentionDays } from "../../scripts/recordAccountCopyReview.mjs";

/**
 * THE ROOT-ONLY DELETION REVIEW (PS-DEL-API-008; supersedes SR-PURGE-COPYREVIEW-01).
 *
 * A purge stops at two reviews nothing in the product could record: the
 * staff-record review (assert_admin_erasure_ready_v1) and the copy-review
 * attestation (account_copy_reviews). Both were CLI-only with the database
 * owner's credentials, so no account was ever purged. The owner decided (29 Oct)
 * that the portal records them, for the root account only.
 *
 * Nothing here decides for the reviewer or weakens a gate:
 *   - the task is opened by open_account_deletion_review_v1 (05), bound to the
 *     request's own subject and to an active root account;
 *   - every record decision goes through the existing writer
 *     apply_admin_record_review_v1 (hash compare-and-set, request membership);
 *   - the attestation goes through record_account_copy_review_v1, with the
 *     outcome the reviewer chose and a reason in their own words whenever the
 *     automated inventory is not clean;
 *   - the purge itself still runs claim → prerequisites → purge, unchanged.
 *
 * The review status (account_deletion_review_status_v1) mirrors the purge's
 * staff-record gate per candidate, so the reviewer sees what the gate will say.
 */

export const DELETION_REVIEW_LIMITS = Object.freeze({ maxReviewsPerSubmit: 500, batchSize: 50 });
export const DELETION_REVIEW_DECISIONS = Object.freeze({ REMOVE: "remove", RETAIN_CLEARED: "retain_cleared" });

// Purposes for a NEW control, by record kind (admin_record_controls.purpose).
const KIND_PURPOSE = Object.freeze({ note: "safety_case", audit: "security_accountability", audience: "product_measurement" });
const DAY_MS = 24 * 60 * 60 * 1000;
const FALLBACK_REVIEW_DAYS = 30;
const AUDIENCE_SNAPSHOT_DAYS = 366;
const HASH = /^[a-f0-9]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The standing policy: hashed as these exact bytes, so an attestation names the
// text it was made against. Validated with the CLI's rules (no outcome in it).
const POLICY_BYTES = readFileSync(new URL("../../roraArch/contracts/accountCopyReviewPolicy.v1.json", import.meta.url));
export const COPY_REVIEW_POLICY_SHA256 = createHash("sha256").update(POLICY_BYTES).digest("hex");
export const COPY_REVIEW_POLICY = Object.freeze(JSON.parse(POLICY_BYTES.toString("utf8")));
for (const key of ["outcome", "requestId"]) {
  if (COPY_REVIEW_POLICY[key] !== undefined) throw new Error(`copy review policy may not supply ${key}`);
}
for (const key of ["storesCovered", "ownershipBasis", "backupRestoreControl", "thirdPartyCopies", "evidenceReference"]) {
  if (!COPY_REVIEW_POLICY[key]) throw new Error(`copy review policy incomplete: ${key}`);
}

function fail(status, code, message, extra = {}) {
  return Object.assign(new Error(message), { status, code, ...extra });
}

// Database refusals carry their reason in the message; map the known ones.
const DB_ERRORS = [
  [/legal_task_not_authorized|task_actor_not_authorized/, 403, "deletion_review_not_authorized", "This review task is not yours, has expired, or your account cannot hold it"],
  [/deletion_request_not_found/, 404, "deletion_request_not_found", "Deletion request not found"],
  [/deletion_request_not_open|deletion_request_has_no_subject/, 409, "deletion_request_not_open", "This deletion request is no longer open"],
  [/admin_record_changed|record_outside_request/, 409, "deletion_review_record_changed", "A record changed or is no longer part of this request; reload the review"],
  [/active_hold_requires_review/, 409, "deletion_review_hold_active", "A record is under a hold; holds are reviewed with the restricted records tool"],
  [/deletion_review|batch_1_to_100|erasure_assessment_required|invalid_review_action/, 400, "deletion_review_invalid", "The review was refused as malformed"],
  [/copy_review_/, 400, "copy_review_invalid", "The copy review was refused"],
];
function mapDbError(error, fallbackCode) {
  const message = String(error?.message || "");
  for (const [pattern, status, code, text] of DB_ERRORS) {
    if (pattern.test(message)) return fail(status, code, text, { dbReason: message.match(pattern)[0] });
  }
  return fail(503, fallbackCode, "The deletion review is unavailable");
}

export function parseRequestId(raw) {
  const text = String(raw ?? "");
  if (!/^[0-9]{1,12}$/.test(text)) return null;
  const id = Number(text);
  return id > 0 ? id : null;
}
export function parseTaskId(raw) {
  const text = String(raw ?? "").toLowerCase();
  return UUID.test(text) ? text : null;
}

/**
 * The exact text the intent's `reviewsSha256` is taken over. The portal builds
 * the same string (rora-admin-portal/src/lib/deletionReview.js), so the step-up
 * binds the decisions the reviewer saw, not just "some decisions".
 */
export function reviewsDigestInput(reviews) {
  return reviews
    .map((r) => [r.kind, r.key, r.hash, r.decision].join("\t"))
    .sort()
    .join("\n");
}
export function reviewsDigest(reviews) {
  return createHash("sha256").update(reviewsDigestInput(reviews)).digest("hex");
}
export function reasonDigest(reason) {
  return createHash("sha256").update(String(reason ?? "").trim()).digest("hex");
}

export async function listDeletionRequests({ db = supabase, now = Date.now() } = {}) {
  const { data, error } = await db.from("account_deletion_requests")
    .select("id,status,cleanup_user_id,requested_at,purge_after,attempts,last_error_code,lease_until,forced,requested_from")
    .in("status", ["pending", "purging"])
    .order("purge_after", { ascending: true })
    .limit(200);
  if (error) throw fail(503, "deletion_requests_unavailable", "Deletion requests are unavailable");
  const requests = data || [];
  let reviews = [];
  if (requests.length) {
    const result = await db.from("account_copy_reviews")
      .select("request_id,outcome,next_review_at,inventory_complete,copy_actions_complete")
      .in("request_id", requests.map((r) => r.id));
    if (result.error) throw fail(503, "deletion_requests_unavailable", "Deletion requests are unavailable");
    reviews = result.data || [];
  }
  return requests.map((r) => {
    const review = reviews.find((x) => Number(x.request_id) === Number(r.id));
    return {
      requestId: Number(r.id),
      userId: r.cleanup_user_id == null ? null : String(r.cleanup_user_id),
      status: r.status,
      requestedAt: r.requested_at,
      purgeAfter: r.purge_after,
      due: Date.parse(r.purge_after) <= now,
      attempts: Number(r.attempts || 0),
      lastErrorCode: r.last_error_code || null,
      leaseActive: Number.isFinite(Date.parse(r.lease_until)) && Date.parse(r.lease_until) > now,
      forced: Boolean(r.forced),
      requestedFrom: r.requested_from || null,
      copyReview: review ? {
        outcome: review.outcome || null,
        nextReviewAt: review.next_review_at,
        current: Boolean(review.inventory_complete && review.copy_actions_complete && Date.parse(review.next_review_at) > now),
      } : null,
    };
  });
}

export async function openDeletionReview({ actor, requestId, db = supabase }) {
  const { data, error } = await db.rpc("open_account_deletion_review_v1", { p_actor: actor.id, p_request: requestId });
  if (error) throw mapDbError(error, "deletion_review_unavailable");
  return { taskId: data.taskId, expiresAt: data.expiresAt, reused: Boolean(data.reused) };
}

async function requestSubject(requestId, db) {
  const { data, error } = await db.from("account_deletion_requests").select("id,cleanup_user_id,status")
    .eq("id", requestId).maybeSingle();
  if (error) throw fail(503, "deletion_review_unavailable", "The deletion review is unavailable");
  if (!data) throw fail(404, "deletion_request_not_found", "Deletion request not found");
  if (data.cleanup_user_id == null) throw fail(409, "deletion_request_not_open", "This deletion request is no longer open");
  return Number(data.cleanup_user_id);
}

// The candidate list matches notes and audit rows by address too. A sealed
// account keeps no readable address, so it is opened here (as the cleanup
// worker does), passed to the database for matching, and never returned.
async function readStatus({ actor, requestId, taskId, db }) {
  const subject = await requestSubject(requestId, db);
  let email;
  try { email = await openCleanupSubjectAddress(subject, db); }
  catch (error) { throw fail(503, error.code || "subject_address_unavailable", "The account's address could not be opened for the review"); }
  const { data, error } = await db.rpc("account_deletion_review_status_v1",
    { p_task: taskId, p_actor: actor.id, p_request: requestId, p_email: email ?? null });
  if (error) throw mapDbError(error, "deletion_review_unavailable");
  return { subject, email: email ?? null, status: data };
}

// What the reviewer needs to decide, minus what they do not: staff session
// and network identifiers are dropped from audit rows.
function presentRecord(item) {
  const record = item.record && typeof item.record === "object" ? { ...item.record } : null;
  if (record && item.kind === "audit") { delete record.ip_address; delete record.session_id; }
  return { kind: item.kind, key: item.key, hash: item.hash, verdict: item.verdict, control: item.control || null, record };
}

async function assess({ requestId, subject, status, db }) {
  const assessment = await assessCopyInventory({ id: requestId, cleanup_user_id: subject, claim_token: null },
    { db, legacyMediaCount: Number.isInteger(status.legacyMediaCount) ? status.legacyMediaCount : null });
  // The digest covers what was found, not when it was looked at.
  const basis = { version: assessment.version, requestId, clean: assessment.clean, blockingReason: assessment.blockingReason,
    categories: Object.fromEntries(Object.entries(assessment.categories).map(([name, c]) => [name, { state: c.state, count: c.count }])) };
  const sha256 = createHash("sha256").update(JSON.stringify(basis)).digest("hex");
  return { assessment, sha256, evidenceReference: `portal:account-deletion-review:${requestId}:${ASSESSMENT_VERSION}:${sha256}` };
}

export async function getDeletionReview({ actor, requestId, taskId, db = supabase }) {
  const { subject, status } = await readStatus({ actor, requestId, taskId, db });
  const { assessment, sha256, evidenceReference } = await assess({ requestId, subject, status, db });
  return {
    request: status.request,
    copyReview: status.copyReview,
    ready: Boolean(status.ready),
    records: { total: status.records.total, pending: status.records.pending, items: (status.records.items || []).map(presentRecord) },
    inventory: { ...assessment, sha256, evidenceReference },
    policy: { sha256: COPY_REVIEW_POLICY_SHA256, text: COPY_REVIEW_POLICY, composedReason: composeReason(COPY_REVIEW_POLICY),
      verifiedRetentionDays: verifiedRetentionDays(COPY_REVIEW_POLICY) },
  };
}

function validateReviews(reviews) {
  if (!Array.isArray(reviews) || reviews.length < 1 || reviews.length > DELETION_REVIEW_LIMITS.maxReviewsPerSubmit) {
    throw fail(400, "deletion_review_invalid", `Submit between 1 and ${DELETION_REVIEW_LIMITS.maxReviewsPerSubmit} record decisions`);
  }
  const seen = new Set();
  const decisions = Object.values(DELETION_REVIEW_DECISIONS);
  return reviews.map((r) => {
    const review = { kind: String(r?.kind || ""), key: String(r?.key || ""), hash: String(r?.hash || ""), decision: String(r?.decision || "") };
    if (!KIND_PURPOSE[review.kind] || !review.key || review.key.length > 128 || !HASH.test(review.hash) || !decisions.includes(review.decision)) {
      throw fail(400, "deletion_review_invalid", "A record decision is malformed");
    }
    const id = `${review.kind}:${review.key}`;
    if (seen.has(id)) throw fail(400, "deletion_review_invalid", "A record appears twice");
    seen.add(id);
    return review;
  });
}

async function retentionRules(db) {
  const { data, error } = await db.from("admin_retention_rules").select("purpose,enabled,retention_days,review_days");
  if (error) throw fail(503, "deletion_review_unavailable", "Retention rules are unavailable");
  return Object.fromEntries((data || []).filter((r) => r.enabled).map((r) => [r.purpose, r]));
}

/**
 * The control a decision writes. A record whose existing review is still
 * current keeps its purpose and dates (a deletion review neither shortens nor
 * extends a retention decision somebody already made). Otherwise the purpose
 * follows the record kind and the dates follow that purpose's enabled
 * retention rule; with no enabled rule, a short review window. Audience days
 * never expire before the audience snapshot itself would.
 */
export function controlFor({ item, decision, taskId, rules, now = Date.now() }) {
  const existing = item.control;
  const current = existing && Date.parse(existing.reviewDueAt) > now && Date.parse(existing.expiresAt) >= Date.parse(existing.reviewDueAt);
  const purpose = current ? existing.purpose : KIND_PURPOSE[item.kind];
  let reviewDue;
  let expires;
  if (current) {
    reviewDue = Date.parse(existing.reviewDueAt);
    expires = Date.parse(existing.expiresAt);
  } else {
    const rule = rules[purpose];
    reviewDue = now + (rule ? Number(rule.review_days) : FALLBACK_REVIEW_DAYS) * DAY_MS;
    expires = now + (rule ? Number(rule.retention_days) : FALLBACK_REVIEW_DAYS) * DAY_MS;
    if (item.kind === "audience" && Number.isFinite(Date.parse(item.key))) {
      expires = Math.max(expires, Date.parse(item.key) + AUDIENCE_SNAPSHOT_DAYS * DAY_MS);
    }
    expires = Math.max(expires, reviewDue);
  }
  const control = {
    purpose,
    assessment_reference: `portal account deletion review (root), task ${taskId}`,
    review_due_at: new Date(reviewDue).toISOString(),
    expires_at: new Date(expires).toISOString(),
  };
  if (decision === DELETION_REVIEW_DECISIONS.RETAIN_CLEARED) {
    control.erasure_cleared = "true";
    control.erasure_review_reference = `portal account deletion review (root), task ${taskId}: retained, cleared for this erasure`;
  }
  return control;
}

export async function applyDeletionReviews({ actor, requestId, taskId, reviews, db = supabase, now = Date.now() }) {
  const decisions = validateReviews(reviews);
  const { email, status } = await readStatus({ actor, requestId, taskId, db });
  const byId = new Map((status.records.items || []).map((i) => [`${i.kind}:${i.key}`, i]));
  for (const review of decisions) {
    const item = byId.get(`${review.kind}:${review.key}`);
    if (!item || item.hash !== review.hash) {
      throw fail(409, "deletion_review_record_changed", "A record changed or is no longer part of this request; reload the review");
    }
  }
  const rules = await retentionRules(db);
  let applied = 0;
  for (let start = 0; start < decisions.length; start += DELETION_REVIEW_LIMITS.batchSize) {
    const batch = decisions.slice(start, start + DELETION_REVIEW_LIMITS.batchSize).map((review) => ({
      kind: review.kind, key: review.key, hash: review.hash,
      action: review.decision === DELETION_REVIEW_DECISIONS.REMOVE ? "remove" : "retain",
      control: controlFor({ item: byId.get(`${review.kind}:${review.key}`), decision: review.decision, taskId, rules, now }),
    }));
    const { data, error } = await db.rpc("apply_account_deletion_reviews_v1",
      { p_task: taskId, p_actor: actor.id, p_request: requestId, p_email: email, p_reviews: batch });
    if (error) {
      // Earlier batches are committed (each is its own transaction). Say so.
      const mapped = mapDbError(error, "deletion_review_unavailable");
      mapped.applied = applied;
      throw mapped;
    }
    applied += Number(data?.applied || 0);
  }
  return { applied };
}

export async function recordDeletionCopyReview({ actor, requestId, taskId, outcome, reason, nextReviewAt, db = supabase, now = Date.now() }) {
  if (outcome !== OUTCOMES.CLEARED && outcome !== OUTCOMES.OUTSTANDING) {
    throw fail(400, "copy_review_outcome_required", "Choose copies cleared or copies outstanding");
  }
  const { subject, status } = await readStatus({ actor, requestId, taskId, db });
  const { assessment, evidenceReference } = await assess({ requestId, subject, status, db });
  let text = String(reason ?? "").trim();
  if (text.length > 2000) throw fail(400, "copy_review_reason_too_long", "The reason is limited to 2,000 characters");
  if (!text) {
    if (outcome === OUTCOMES.OUTSTANDING) throw fail(400, "copy_review_reason_required", "Say what is outstanding, in your own words");
    if (!assessment.clean) {
      throw fail(400, "copy_review_reason_required", `The automated inventory is not clean (${assessment.blockingReason}); state your reason in your own words`);
    }
    text = composeReason(COPY_REVIEW_POLICY);
  }
  let next = nextReviewAt ? Date.parse(nextReviewAt) : NaN;
  if (!nextReviewAt) {
    const days = verifiedRetentionDays(COPY_REVIEW_POLICY);
    if (days === null) throw fail(400, "copy_review_next_review_at_required", "No verified backup retention window: name the next review date");
    next = Date.parse(status.request.purgeAfter) + (days + 7) * DAY_MS;
  }
  if (!Number.isFinite(next) || next <= now + 60 * 60 * 1000 || next > now + 400 * DAY_MS) {
    throw fail(400, "copy_review_next_review_at_invalid", "The next review date must be at least an hour and at most 400 days ahead");
  }
  const decision = { outcome, reason: text, evidenceReference, nextReviewAt: new Date(next).toISOString(),
    exceptions: [], policySha256: COPY_REVIEW_POLICY_SHA256 };
  const { data, error } = await db.rpc("record_account_copy_review_v1",
    { p_task: taskId, p_actor: actor.id, p_request_id: requestId, p_decision: decision });
  if (error) throw mapDbError(error, "copy_review_unavailable");
  return { ...data, evidenceReference, policySha256: COPY_REVIEW_POLICY_SHA256 };
}
