/**
 * A PERSON'S DECISION ON AN ADMISSION-HELD SUBJECT (contract §3.4, M10.1).
 *
 * `media_safety_release_v1` is the only path from held to released, and the
 * database refuses any other write that would make a subject with an open
 * admission visible (SQLSTATE RMS01 `media_admission_release_required`). A
 * moderator's clear of a held message or other admitted subject therefore goes
 * through `media_safety_human_decision_v1` (DB migration 09), which records
 * the person's decision for the reviewed revision and, for a clear, releases
 * through `media_safety_release_v1` in the same transaction — so a human clear
 * has exactly the effects an automated release has (visible_at, push armed
 * once, one outbox row, the `cleared` event) and its privilege audit row is
 * written atomically with it.
 *
 * Database signature (migration 09):
 *
 *   media_safety_human_decision_v1(
 *     p_admission_id uuid, p_actor_account_id uuid, p_session_ref uuid,
 *     p_decision text,              -- 'clear' | 'hold' | 'refuse'
 *     p_revision text, p_reason_codes text[] = '{}', p_restricted boolean = false,
 *     p_ip_address text = NULL, p_note text = NULL
 *   ) RETURNS jsonb                 -- { outcome, admissionId, decision, auditId, ...release fields }
 *
 *   outcome: released | already_released | already_decided | held_for_review |
 *            refused | (a release refusal: owner_unavailable, superseded, ...)
 *   errors:  invalid_review_action, moderator_required, moderator_session_required,
 *            admission_not_found, review_conflict, restricted_review_required,
 *            restore_scope_forbidden, review_note_too_long
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

export const HUMAN_DECISION_RPC = "media_safety_human_decision_v1";
export const HUMAN_DECISIONS = Object.freeze({ CLEAR: "clear", HOLD: "hold", REFUSE: "refuse" });

const OPEN = new Set(["checking", "awaiting_review", "refused"]);
const RELEASED = new Set(["released", "already_released", "already_decided"]);

/**
 * The admission marker a held subject carries (`metadata.admission`, written by
 * the database with the hold), or null when the subject was not admitted under
 * a hold or the admission is already released.
 */
export function admissionMarkerOf(state) {
  const marker = state?.metadata?.admission;
  if (!marker || typeof marker !== "object" || !marker.admissionId) return null;
  if (state.visibility_state === "visible" && state.decision_state !== "pending_review") return null;
  if (marker.state && !OPEN.has(String(marker.state))) return null;
  return marker;
}

const KNOWN_REFUSALS = Object.freeze([
  ["restricted_review_required", 403],
  ["restore_scope_forbidden", 403],
  ["moderator_session_required", 401],
  ["moderator_required", 403],
  ["admission_not_found", 404],
  ["review_conflict", 409],
  ["invalid_review_action", 400],
  ["review_note_too_long", 400],
]);

/** Map a database refusal to a typed error. RMS01/RMS02 are the 04 guards. */
export function translateAdmissionError(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "");
  if (code === "PGRST202" || code === "42883" || /could not find the function/i.test(message)) {
    return Object.assign(new Error("The media decision path is not available on this database yet."),
      { status: 503, code: "admission_decision_unavailable" });
  }
  if (code === "RMS01" || message.includes("media_admission_release_required")) {
    return Object.assign(new Error("This item is held for media review; it is released only through the media decision path."),
      { status: 409, code: "media_admission_release_required" });
  }
  if (code === "RMS02" || message.includes("media_admission_write_forbidden")) {
    return Object.assign(new Error("Media admission records are written only by the database's decision paths."),
      { status: 409, code: "media_admission_write_forbidden" });
  }
  for (const [known, status] of KNOWN_REFUSALS) {
    if (message.includes(known)) return Object.assign(new Error(known), { status, code: known });
  }
  logger.error({ err: error, context: "humanAdmissionDecision" }, "Human media decision failed");
  return Object.assign(new Error("The decision could not be recorded. Try again."), { status: 503, code: "admission_decision_failed" });
}

/**
 * Record a person's decision on an admission-held subject. Throws a typed
 * error (`status`, `code`) on refusal or unavailability; never falls back to a
 * direct state write for a clear. `restricted` asks for the restricted review
 * path (admin/root only; the database re-checks the tier).
 */
export async function decideHeldAdmission({
  marker, decision, actor, sessionId, reasonCodes = [], note = "", restricted = false, ipAddress = null, db = supabase,
} = {}) {
  if (!marker?.admissionId) throw Object.assign(new Error("admission_not_found"), { status: 404, code: "admission_not_found" });
  if (!Object.values(HUMAN_DECISIONS).includes(decision)) throw new Error(`unknown human decision: ${decision}`);
  const { data, error } = await db.rpc(HUMAN_DECISION_RPC, {
    p_admission_id: marker.admissionId,
    p_actor_account_id: actor?.id || null,
    p_session_ref: sessionId || null,
    p_decision: decision,
    p_revision: marker.revision || null,
    p_reason_codes: Array.isArray(reasonCodes) ? reasonCodes : [],
    p_restricted: restricted === true,
    p_ip_address: ipAddress || null,
    p_note: note ? String(note).slice(0, 2000) : null,
  });
  if (error) throw translateAdmissionError(error);
  const result = (Array.isArray(data) ? data[0] : data) || {};
  const outcome = String(result.outcome || "");
  if (decision === HUMAN_DECISIONS.CLEAR && !RELEASED.has(outcome)) {
    // The person's clear is recorded, but the release refused (an owner
    // account that is unavailable, a newer released revision, ...).
    throw Object.assign(new Error("The decision was recorded, but the item could not be released."),
      { status: 409, code: "admission_not_released", details: { outcome } });
  }
  return {
    outcome,
    released: decision === HUMAN_DECISIONS.CLEAR && RELEASED.has(outcome),
    auditId: result.auditId || null,
    replayed: outcome === "already_decided" || outcome === "already_released",
    subjectState: null,
  };
}
