/**
 * HELD MEDIA — the person's queue for media admissions (contract §3.4, M10.1).
 *
 * The moderation queue lists `moderation_subject_state` rows. A held MESSAGE has
 * one (the insert-hold trigger writes it), but a SLOT admission — a profile or
 * persona picture/banner, a board cover, a Verse visual, a Resource, a group
 * avatar — deliberately does not: the live field keeps its released value and
 * nothing about the account is "held". So without this list a slot waiting for
 * a person was never in front of one, and a human decision was impossible in
 * practice.
 *
 * This lists `media_admissions` directly, for every subject type:
 *   · `awaiting_review` — a person decides it (stage "human");
 *   · `checking` older than HELD_CHECKING_AFTER_MS — the automated check is
 *     overdue (stage "automated", `longRunning`); a person may still decide it.
 * Oldest first: the longest wait is at the top.
 *
 * A decision goes through `media_safety_human_decision_v1` (decideHeldAdmission)
 * with the reviewer's live privileged session, after the same subject-aware
 * guard every other lowering decision uses (moderationDecisionGuard): an open
 * child-safety case blocks a clear for every tier, and a restricted code — on
 * the subject OR on the admission itself (its hold reason, its screening
 * codes) — needs a safety operator, whose decision is audited fail-closed
 * before it is made. The admission's own codes matter because a slot subject
 * has no state row for the database's restricted check to read.
 *
 * Nothing here returns an object key, a staged URL or the pending value.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import {
  ADMISSION_SUBJECT_TYPES,
  PRIVILEGE_TIERS,
  SLOT_ADMISSION_SUBJECT_TYPES,
  hasRestrictedChildSafetyCode,
  isTierAtLeast,
  reasonCodeList,
} from "../shared/contracts.js";
import { decideHeldAdmission, HUMAN_DECISIONS } from "./humanAdmissionDecision.js";
import {
  ModerationDecisionGuardError,
  assertMayDecideSubject,
  validateHumanReasonCodes,
} from "../privilege/moderationDecisionGuard.js";

/** A `checking` admission older than this is listed as an overdue automated check. */
export const HELD_CHECKING_AFTER_MS = 15 * 60 * 1000;
export const HELD_MEDIA_VIEWS = Object.freeze(["open", "awaiting_review", "checking"]);
export const HELD_MEDIA_SUBJECT_TYPES = ADMISSION_SUBJECT_TYPES;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REVISION = /^[0-9a-f]{64}$/;
const COLUMNS = [
  "id", "subject_type", "subject_id", "revision", "owner_user_id", "state", "origin", "hold_reason", "human_decision",
  "required_capabilities", "objects", "pending_target", "admitted_at", "decided_at", "released_at",
  "suitability_codes:assessment->suitability->reasonCodes",
].join(", ");

/** Which capability each decision needs (all moderator-tier today). */
export const DECISION_CAPABILITY = Object.freeze({
  [HUMAN_DECISIONS.CLEAR]: "clear_content",
  [HUMAN_DECISIONS.HOLD]: "soft_hide_content",
  [HUMAN_DECISIONS.REFUSE]: "remove_content",
});
// The guard's action vocabulary: a clear lowers; hold and refuse do not.
const GUARD_ACTION = Object.freeze({ clear: "clear", hold: "soft_hide", refuse: "remove" });

const unavailable = (cause) => {
  logger.error({ err: cause, context: "heldMediaService" }, "Held media could not be read");
  return Object.assign(new Error("Held media could not be read. Try again."), { status: 503, code: "held_media_unavailable" });
};

async function read(query) {
  const { data, error, count } = await query;
  if (error) throw unavailable(error);
  return { data, count };
}

/** The codes an admission carries itself (hold reason + screening codes). */
export function admissionCodesOf(row) {
  return [...new Set([...(row?.hold_reason ? [String(row.hold_reason)] : []), ...reasonCodeList(row?.suitability_codes)])];
}

function targetOf(row) {
  const t = row?.pending_target;
  if (!t || typeof t !== "object") return null;
  const field = typeof t.column === "string" ? t.column : Array.isArray(t.path) ? t.path.join(".") : null;
  return { table: typeof t.table === "string" ? t.table : null, field };
}

function classesOf(row) {
  // CS-1 (PS-SAFE-API-906): scanned part images (partOf) are screening inputs, not the uploaded files.
  const objects = (Array.isArray(row?.objects) ? row.objects : []).filter((o) => o?.partOf == null);
  return { count: objects.length, classes: [...new Set(objects.map((o) => String(o?.class || "unknown")))] };
}

const subjectKey = (type, id) => `${type}\u0000${id}`;

/** Subject context for a page of admissions: state rows and open child-safety cases. */
async function subjectContext(rows, { db }) {
  const ids = [...new Set(rows.map((r) => String(r.subject_id)))];
  if (!ids.length) return { states: new Map(), cases: new Map(), owners: new Map(), key: subjectKey };
  const ownerIds = [...new Set(rows.map((r) => Number(r.owner_user_id)).filter((n) => Number.isSafeInteger(n) && n > 0))];
  const [states, cases, owners] = await Promise.all([
    read(db.from("moderation_subject_state")
      .select("subject_type, subject_id, reason_codes, decision_state, visibility_state, assigned_to")
      .in("subject_id", ids)),
    read(db.from("child_safety_cases").select("subject_type, subject_id, state").in("subject_id", ids)),
    // Usernames are a convenience; a failed read leaves them out.
    ownerIds.length
      ? db.from("rora").select("id, username").in("id", ownerIds).then(({ data }) => data || [], () => [])
      : Promise.resolve([]),
  ]);
  const key = subjectKey;
  const stateMap = new Map((states.data || []).map((s) => [key(s.subject_type, String(s.subject_id)), s]));
  const caseMap = new Map();
  for (const c of cases.data || []) {
    if (["resolved", "closed_no_escalation"].includes(String(c.state))) continue;
    const k = key(c.subject_type, String(c.subject_id));
    caseMap.set(k, (caseMap.get(k) || 0) + 1);
  }
  return {
    states: stateMap,
    cases: caseMap,
    owners: new Map((owners || []).map((o) => [Number(o.id), o.username || null])),
    key,
  };
}

/** One admission, as the portal sees it. */
export function projectHeldItem(row, { state = null, openCases = 0, username = null, now = Date.now() } = {}) {
  const subjectCodes = reasonCodeList(state?.reason_codes);
  const admissionCodes = admissionCodesOf(row);
  const reasonCodes = [...new Set([...admissionCodes, ...subjectCodes])];
  const admittedAt = row.admitted_at || null;
  const waitingMs = admittedAt ? Math.max(0, now - Date.parse(admittedAt)) : null;
  const decision = row.human_decision && typeof row.human_decision === "object" ? row.human_decision : null;
  return {
    admissionId: row.id,
    revision: row.revision,
    subjectType: row.subject_type,
    subjectId: String(row.subject_id),
    slot: SLOT_ADMISSION_SUBJECT_TYPES.includes(row.subject_type),
    owner: { userId: row.owner_user_id == null ? null : Number(row.owner_user_id), username },
    state: row.state,
    stage: row.state === "checking" ? "automated" : "human",
    longRunning: row.state === "checking" && waitingMs != null && waitingMs >= HELD_CHECKING_AFTER_MS,
    holdReason: row.hold_reason || null,
    reasonCodes,
    restricted: hasRestrictedChildSafetyCode(reasonCodes) || openCases > 0,
    openChildSafetyCase: openCases > 0,
    admittedAt,
    decidedAt: row.decided_at || null,
    waitingSeconds: waitingMs == null ? null : Math.floor(waitingMs / 1000),
    origin: row.origin || null,
    requiredCapabilities: Array.isArray(row.required_capabilities) ? row.required_capabilities : [],
    objects: classesOf(row),
    target: targetOf(row),
    lastDecision: decision ? { decision: decision.decision || null, tier: decision.tier || null, at: decision.at || null } : null,
    inQueue: Boolean(state),
  };
}

/**
 * The held-media list. `view`: open (awaiting_review + overdue checking),
 * awaiting_review, or checking (overdue only).
 */
export async function listHeldMedia({ view = "open", subjectType = null, limit = 50, offset = 0, now = Date.now, db = supabase } = {}) {
  const at = now();
  const cutoff = new Date(at - HELD_CHECKING_AFTER_MS).toISOString();
  let query = db.from("media_admissions").select(COLUMNS, { count: "exact" });
  if (view === "awaiting_review") query = query.eq("state", "awaiting_review");
  else if (view === "checking") query = query.eq("state", "checking").lt("admitted_at", cutoff);
  else query = query.or(`state.eq.awaiting_review,and(state.eq.checking,admitted_at.lt."${cutoff}")`);
  if (subjectType) query = query.eq("subject_type", subjectType);
  query = query.order("admitted_at", { ascending: true }).order("id", { ascending: true }).range(offset, offset + limit - 1);
  const { data, count } = await read(query);
  const rows = data || [];
  const ctx = await subjectContext(rows, { db });
  const items = rows.map((row) => {
    const k = ctx.key(row.subject_type, String(row.subject_id));
    return projectHeldItem(row, {
      state: ctx.states.get(k) || null,
      openCases: ctx.cases.get(k) || 0,
      username: ctx.owners.get(Number(row.owner_user_id)) || null,
      now: at,
    });
  });
  return { items, total: typeof count === "number" ? count : null, checkingThresholdSeconds: HELD_CHECKING_AFTER_MS / 1000 };
}

/** The raw admission row (any state), or null. */
export async function readHeldAdmission(admissionId, { db = supabase } = {}) {
  if (!UUID.test(String(admissionId || ""))) return null;
  const { data } = await read(db.from("media_admissions").select(COLUMNS).eq("id", String(admissionId)).maybeSingle());
  return data || null;
}

/** One admission with its subject context, projected; null when not found. */
export async function getHeldMedia(admissionId, { now = Date.now, db = supabase } = {}) {
  const row = await readHeldAdmission(admissionId, { db });
  if (!row) return null;
  const ctx = await subjectContext([row], { db });
  const k = ctx.key(row.subject_type, String(row.subject_id));
  return {
    row,
    item: projectHeldItem(row, {
      state: ctx.states.get(k) || null,
      openCases: ctx.cases.get(k) || 0,
      username: ctx.owners.get(Number(row.owner_user_id)) || null,
      now: now(),
    }),
  };
}

const refusal = (code, status, message) => new ModerationDecisionGuardError(code, status, message || code);

/**
 * A person's decision on one admission. Throws a typed error (`status`,
 * `code`); never writes state itself. `recordRestrictedIntent` is the router's
 * fail-closed audit, called before a restricted clear.
 */
export async function decideHeldMedia({
  actor, sessionId, admissionId, decision, revision, reasonCodes, note = "", ipAddress = null,
  recordRestrictedIntent = async () => {}, decide = decideHeldAdmission, db = supabase,
} = {}) {
  if (!Object.values(HUMAN_DECISIONS).includes(decision)) throw refusal("invalid_review_action", 400, "Choose clear, hold or refuse.");
  if (!UUID.test(String(admissionId || ""))) throw refusal("admission_not_found", 404, "Held media not found.");
  if (!REVISION.test(String(revision || ""))) {
    throw refusal("revision_required", 400, "The reviewed revision is required. Reload the item and decide again.");
  }
  if (String(note || "").length > 2000) throw refusal("review_note_too_long", 400, "The note is longer than 2000 characters.");
  const codes = validateHumanReasonCodes(reasonCodes);

  const row = await readHeldAdmission(admissionId, { db });
  if (!row) throw refusal("admission_not_found", 404, "Held media not found.");
  // The database checks this too; refusing here keeps a stale screen from
  // reaching the restricted-intent audit.
  if (row.revision !== revision) {
    throw refusal("review_conflict", 409, "This item changed since you opened it. Reload and review the current version.");
  }

  const ctx = await subjectContext([row], { db });
  const state = ctx.states.get(ctx.key(row.subject_type, String(row.subject_id))) || null;
  const guardState = { ...(state || {}), reason_codes: [...new Set([...admissionCodesOf(row), ...reasonCodeList(state?.reason_codes)])] };
  const guard = await assertMayDecideSubject({
    actor, action: GUARD_ACTION[decision], subjectType: row.subject_type, subjectId: String(row.subject_id), state: guardState, db,
  });
  const restrictedClear = decision === HUMAN_DECISIONS.CLEAR && guard.restricted;
  if (restrictedClear) {
    // Only a safety operator reaches here (the guard refused anyone else).
    await recordRestrictedIntent({ subjectType: row.subject_type, subjectId: String(row.subject_id), admissionId: row.id });
  }
  const result = await decide({
    marker: { admissionId: row.id, revision },
    decision,
    actor,
    sessionId,
    reasonCodes: codes,
    note,
    restricted: restrictedClear && isTierAtLeast(actor?.tier, PRIVILEGE_TIERS.ADMIN),
    ipAddress,
    db,
  });
  return {
    ...result,
    admissionId: row.id,
    subjectType: row.subject_type,
    subjectId: String(row.subject_id),
    decision,
    restricted: guard.restricted,
  };
}
