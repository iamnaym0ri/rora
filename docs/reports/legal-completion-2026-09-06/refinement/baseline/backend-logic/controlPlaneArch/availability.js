// RORA CONTROL PLANE — Phase 2, Core H. THE AVAILABILITY MODEL.
//
// Phase 1 fixed ONE instance of a control that lied: fifteen Support Services
// toggles looked mutable and changed nothing a runtime read. The repair was to
// disable them and say why. This file generalizes that repair so the next
// fifteen cannot be built the same way.
//
// ─── WHY A BOOLEAN IS THE BUG ───────────────────────────────────────────────
//
// `available: false` collapses six different situations that need six different
// operator responses:
//
//     the dependency is down          → wait, or fix the dependency
//     you are not permitted           → ask someone who is
//     it was never built              → stop waiting; it is not coming today
//     it cannot be built here         → stop asking; it is the wrong surface
//     the evidence is stale           → the answer you see may be old
//     nobody knows                    → do not act on this
//
// A UI given a boolean renders "unavailable" for all six and an operator guesses.
// The recon report's own finding — readiness failures becoming reassuring zeros
// — is the same defect in a different column. So availability here is a STATE
// plus a MACHINE-READABLE REASON, and there is no constructor that produces a
// state without one.
//
// ─── `unknown` IS NOT `available` AND IT IS NOT `unavailable` ───────────────
//
// §35: "Unknown is not healthy." An availability computation that throws must
// land on `unknown`, not on a safe-looking default in either direction. The
// engine treats `unknown` as blocking for anything above a read, and the panel
// renders it as its own thing.

export const AVAILABILITY_STATE = Object.freeze({
  /** Callable now by someone; whether by THIS actor is the `unauthorized` case below. */
  AVAILABLE: "available",
  /** Callable, but with reduced guarantees a caller should know about. */
  DEGRADED: "degraded",
  /** Implemented and permitted, but currently refusing — a transient condition. */
  UNAVAILABLE: "unavailable",
  /** A dependency this operation names is not answering. Never collapse this into `unavailable`. */
  DEPENDENCY_UNAVAILABLE: "dependency_unavailable",
  /** Implemented, but this actor's authority does not reach it. */
  UNAUTHORIZED: "unauthorized",
  /** Declared in the registry with no executable adapter behind it yet. */
  NOT_IMPLEMENTED: "not_implemented",
  /** Cannot exist on this surface at all — e.g. a runtime switch with no runtime consumer. */
  UNSUPPORTED: "unsupported",
  /** The last evidence for this answer is older than its freshness contract. */
  STALE: "stale",
  /** The availability computation itself failed. Deliberately not a default. */
  UNKNOWN: "unknown",
});

/**
 * The closed reason vocabulary.
 *
 * Closed on purpose, exactly as `CLAIM_TOKEN` is in the Verse health plane: a
 * reason assembled at runtime is a sentence nobody reviewed, and the Admin UI
 * would then have to parse prose to decide how to render.
 */
export const AVAILABILITY_REASON = Object.freeze({
  OK: "ok",
  ACTOR_KIND_NOT_PERMITTED: "actor_kind_not_permitted",
  TIER_INSUFFICIENT: "tier_insufficient",
  SCOPE_NOT_COVERED: "scope_not_covered",
  SCOPE_CROSSES_VERSE_MOAT: "scope_crosses_verse_moat",
  OWNER_GRANT_REQUIRED: "owner_grant_required",
  ADAPTER_MISSING: "adapter_missing",
  NO_RUNTIME_CONSUMER: "no_runtime_consumer",
  DEPENDENCY_SYSTEM_UNAVAILABLE: "dependency_system_unavailable",
  DEPENDENCY_NEVER_OBSERVED: "dependency_never_observed",
  EVIDENCE_STALE: "evidence_stale",
  EMERGENCY_STATE_BLOCKS: "emergency_state_blocks",
  RESERVED_FOR_LATER_PHASE: "reserved_for_later_phase",
  COMPUTATION_FAILED: "computation_failed",
  UNKNOWN_OPERATION: "unknown_operation",
  UNKNOWN_CAPABILITY: "unknown_capability",
});

/** Operator-facing text, chosen BY TOKEN. No sentence is assembled at runtime. */
export const AVAILABILITY_REASON_TEXT = Object.freeze({
  [AVAILABILITY_REASON.OK]: "This operation is callable.",
  [AVAILABILITY_REASON.ACTOR_KIND_NOT_PERMITTED]: "This kind of actor may never perform this operation.",
  [AVAILABILITY_REASON.TIER_INSUFFICIENT]: "Your tier is below the minimum this capability requires.",
  [AVAILABILITY_REASON.SCOPE_NOT_COVERED]: "Your authority does not cover the scope this operation targets.",
  [AVAILABILITY_REASON.SCOPE_CROSSES_VERSE_MOAT]: "This scope is owner-internal. No platform tier reaches it; a Verse owner must grant access.",
  [AVAILABILITY_REASON.OWNER_GRANT_REQUIRED]: "This capability is satisfied only by an explicit Verse-owner grant, which does not exist yet.",
  [AVAILABILITY_REASON.ADAPTER_MISSING]: "This operation is declared but has no executable implementation.",
  [AVAILABILITY_REASON.NO_RUNTIME_CONSUMER]: "Nothing reads this setting at runtime, so changing it would have no effect.",
  [AVAILABILITY_REASON.DEPENDENCY_SYSTEM_UNAVAILABLE]: "A system this operation depends on was last observed unavailable.",
  [AVAILABILITY_REASON.DEPENDENCY_NEVER_OBSERVED]: "A system this operation depends on has never been observed.",
  [AVAILABILITY_REASON.EVIDENCE_STALE]: "The evidence behind this answer is older than its freshness contract.",
  [AVAILABILITY_REASON.EMERGENCY_STATE_BLOCKS]: "The platform emergency state currently blocks this operation.",
  [AVAILABILITY_REASON.RESERVED_FOR_LATER_PHASE]: "Declared for a later phase; not reachable in this one.",
  [AVAILABILITY_REASON.COMPUTATION_FAILED]: "Availability could not be determined.",
  [AVAILABILITY_REASON.UNKNOWN_OPERATION]: "No such operation is registered.",
  [AVAILABILITY_REASON.UNKNOWN_CAPABILITY]: "No such capability is registered.",
});

const BLOCKING_STATES = Object.freeze(new Set([
  AVAILABILITY_STATE.UNAVAILABLE,
  AVAILABILITY_STATE.DEPENDENCY_UNAVAILABLE,
  AVAILABILITY_STATE.UNAUTHORIZED,
  AVAILABILITY_STATE.NOT_IMPLEMENTED,
  AVAILABILITY_STATE.UNSUPPORTED,
  AVAILABILITY_STATE.UNKNOWN,
]));

/**
 * Build an availability answer. `reason` is not optional — that is the point.
 *
 * `detail` carries structured, machine-readable specifics (which dependency,
 * which scope) so a surface can name the thing without parsing prose.
 */
export function availability(state, reason, detail = null) {
  if (!Object.values(AVAILABILITY_STATE).includes(state)) {
    throw Object.assign(new Error(`Unknown availability state: ${state}`), { code: "availability_state_unknown" });
  }
  if (!Object.values(AVAILABILITY_REASON).includes(reason)) {
    throw Object.assign(new Error(`Unknown availability reason: ${reason}`), { code: "availability_reason_unknown" });
  }
  return Object.freeze({
    state,
    reason,
    text: AVAILABILITY_REASON_TEXT[reason],
    detail: detail || null,
    blocking: BLOCKING_STATES.has(state),
  });
}

export const availableNow = () => availability(AVAILABILITY_STATE.AVAILABLE, AVAILABILITY_REASON.OK);

/**
 * Fold several availability answers into the one an operator should act on.
 *
 * Worst-first, and `unknown` outranks everything: if any input could not be
 * determined, the fold refuses to report a determinate answer built partly on a
 * guess. This is the same discipline as the Verse health plane withdrawing a
 * rule when coverage is unattested rather than evaluating it against gaps.
 */
const FOLD_PRECEDENCE = Object.freeze([
  AVAILABILITY_STATE.UNKNOWN,
  AVAILABILITY_STATE.UNSUPPORTED,
  AVAILABILITY_STATE.NOT_IMPLEMENTED,
  AVAILABILITY_STATE.UNAUTHORIZED,
  AVAILABILITY_STATE.DEPENDENCY_UNAVAILABLE,
  AVAILABILITY_STATE.UNAVAILABLE,
  AVAILABILITY_STATE.STALE,
  AVAILABILITY_STATE.DEGRADED,
  AVAILABILITY_STATE.AVAILABLE,
]);

export function foldAvailability(answers) {
  const list = (answers || []).filter(Boolean);
  if (!list.length) return availability(AVAILABILITY_STATE.UNKNOWN, AVAILABILITY_REASON.COMPUTATION_FAILED);
  for (const state of FOLD_PRECEDENCE) {
    const hit = list.find((answer) => answer.state === state);
    if (hit) return hit;
  }
  return availability(AVAILABILITY_STATE.UNKNOWN, AVAILABILITY_REASON.COMPUTATION_FAILED);
}
