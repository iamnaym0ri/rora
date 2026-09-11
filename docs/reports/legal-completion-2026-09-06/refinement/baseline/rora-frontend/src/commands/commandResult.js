// Command Panel V2 — Phase 0. THE EXECUTION RESULT CONTRACT.
//
// Before this module, running a command produced nothing. `runCommand` closed
// the overlay and called `emitIntent` with a string; the return type was
// effectively `void`. Success, silent no-op, backend rejection, partial write
// and a dispatch into an unmounted runtime all began with the identical
// user-visible event — the overlay disappeared.
//
// Every command execution now resolves to exactly one of six states. The state
// is what the panel reports, what a test asserts, and what Phase 8's terminal
// will render. It is deliberately a plain serializable object with no React and
// no DOM: `verseNav` builds it, the panel consumes it, a contract test reads it.
//
// The `accepted` state is the one that keeps this honest. Opening a composer is
// not `completed` — the work has not happened yet. Without `accepted` every
// navigation and composer-opening row would have to lie (`completed`) or have
// no truthful state at all. Be strict about its boundary: `accepted` means a
// surface the user can SEE is now responsible for the outcome. It is not a
// synonym for "dispatched and hoped for". A window event with no proven
// listener is `unavailable`, not `accepted`.

export const COMMAND_RESULT_STATE = Object.freeze({
  /** The intended effect happened. */
  COMPLETED: "completed",
  /** Some of the effect happened and some did not. Carries both lists. */
  PARTIALLY_APPLIED: "partially_applied",
  /** Nothing happened; there is a reason. */
  FAILED: "failed",
  /** The handler could not run — target not mounted, region absent, route
   *  missing, dependency down. Deliberately distinct from `failed`: nothing
   *  was attempted, so nothing can be half-done. */
  UNAVAILABLE: "unavailable",
  /** The user declined, at confirmation or in the destination. */
  CANCELLED: "cancelled",
  /** Handed off to a visible surface that now owns completion. */
  ACCEPTED: "accepted",
});

const ALL_STATES = new Set(Object.values(COMMAND_RESULT_STATE));

/** States that must carry a machine-readable reason. */
const REASON_REQUIRED = new Set([
  COMMAND_RESULT_STATE.FAILED,
  COMMAND_RESULT_STATE.UNAVAILABLE,
  COMMAND_RESULT_STATE.PARTIALLY_APPLIED,
]);

// Machine-readable reasons. The user-facing `message` may be reworded freely;
// the `reason` is the stable token a test and a telemetry sink match on.
export const COMMAND_REASON = Object.freeze({
  // unavailable
  RUNTIME_NOT_MOUNTED: "runtime_not_mounted",
  REGION_ABSENT: "region_absent",
  ROUTE_ABSENT: "route_absent",
  TARGET_ABSENT: "target_absent",
  SURFACE_ABSENT: "surface_absent",
  DEPENDENCY_DOWN: "dependency_down",
  NOT_SUPPORTED_FOR_RECIPE: "not_supported_for_recipe",
  PANEL_DISABLED: "panel_disabled",
  // failed
  UNKNOWN_INTENT: "unknown_intent",
  UNKNOWN_COMMAND: "unknown_command",
  AMBIGUOUS_COMMAND: "ambiguous_command",
  NOT_PANEL_EXECUTABLE: "not_panel_executable",
  PERMISSION_DENIED: "permission_denied",
  INVALID_PAYLOAD: "invalid_payload",
  ARGUMENT_REQUIRED: "argument_required",
  ARGUMENT_NOT_FOUND: "argument_not_found",
  ARGUMENT_AMBIGUOUS: "argument_ambiguous",
  ARGUMENT_NOT_SUPPORTED: "argument_not_supported",
  BACKEND_REJECTED: "backend_rejected",
  HANDLER_THREW: "handler_threw",
  // cancelled
  USER_DECLINED: "user_declined",
  // partially_applied
  PARTIAL_WRITE: "partial_write",
});

// Where focus must land once the result is reported. Every command ends at one
// of these; there is no "wherever it happens to be".
export const COMMAND_FOCUS = Object.freeze({
  /** The destination took focus itself and owns it (sheet, overlay, composer). */
  DESTINATION: "destination",
  /** Return focus to the exact element that ran the command. */
  RESTORE: "restore",
});

let correlationCounter = 0;

/** A correlation id for one execution. Stable enough to match a report to a
 *  run in a log or a test; not a security token. */
export function mintCorrelationId() {
  correlationCounter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `cmd-${Date.now().toString(36)}-${correlationCounter.toString(36)}-${rand}`;
}

function str(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function list(value) {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => str(entry) || String(entry ?? "")).filter(Boolean);
}

/**
 * Build a typed result. Prefer the named constructors below — this is the one
 * place that decides what a well-formed result looks like.
 *
 * @param {object} input
 * @param {string} input.state          one of COMMAND_RESULT_STATE
 * @param {string} [input.reason]       machine-readable; REQUIRED for failed / unavailable / partially_applied
 * @param {string} [input.message]      user-facing; REQUIRED for the same three
 * @param {string[]} [input.applied]    partially_applied: what succeeded
 * @param {string[]} [input.notApplied] partially_applied: what did not
 * @param {boolean} [input.ownsOverlay] the handler replaced the overlay itself,
 *                                      so the panel must NOT close over it
 * @param {boolean} [input.surfaced]    the handler ALREADY showed this outcome
 *                                      to the user, so the reporter must not
 *                                      show a second notice saying the same
 *                                      thing. Set it on arms that are also
 *                                      reached from recipe UI, which has no
 *                                      result contract and relies on the arm's
 *                                      own toast — removing those toasts to
 *                                      satisfy the panel would have made every
 *                                      non-panel caller silent instead.
 * @param {string} [input.focus]        one of COMMAND_FOCUS
 */
export function commandResult({
  state,
  reason = null,
  message = null,
  applied = null,
  notApplied = null,
  ownsOverlay = false,
  surfaced = false,
  focus = COMMAND_FOCUS.RESTORE,
} = {}) {
  const resolvedState = ALL_STATES.has(state) ? state : COMMAND_RESULT_STATE.FAILED;
  const resolvedReason = str(reason)
    || (resolvedState === COMMAND_RESULT_STATE.FAILED && !ALL_STATES.has(state)
      ? COMMAND_REASON.HANDLER_THREW
      : null);

  const out = {
    state: resolvedState,
    reason: resolvedReason,
    message: str(message),
    ownsOverlay: ownsOverlay === true,
    surfaced: surfaced === true,
    focus: focus === COMMAND_FOCUS.DESTINATION ? COMMAND_FOCUS.DESTINATION : COMMAND_FOCUS.RESTORE,
  };
  if (resolvedState === COMMAND_RESULT_STATE.PARTIALLY_APPLIED) {
    out.applied = list(applied);
    out.notApplied = list(notApplied);
  }
  return out;
}

// ── Named constructors ──────────────────────────────────────────────────────
// A handler writes `return completed()`, not an object literal, so a typo in a
// state string cannot reach the panel.

export const completed = (opts = {}) =>
  commandResult({ ...opts, state: COMMAND_RESULT_STATE.COMPLETED });

/** The user can now see the surface that owns the rest of the work. */
export const accepted = (opts = {}) =>
  commandResult({ focus: COMMAND_FOCUS.DESTINATION, ...opts, state: COMMAND_RESULT_STATE.ACCEPTED });

export const cancelled = (opts = {}) =>
  commandResult({
    reason: COMMAND_REASON.USER_DECLINED,
    ...opts,
    state: COMMAND_RESULT_STATE.CANCELLED,
  });

export const failed = (reason, message, opts = {}) =>
  commandResult({ ...opts, state: COMMAND_RESULT_STATE.FAILED, reason, message });

export const unavailable = (reason, message, opts = {}) =>
  commandResult({ ...opts, state: COMMAND_RESULT_STATE.UNAVAILABLE, reason, message });

export const partiallyApplied = ({ applied, notApplied, reason, message, ...opts } = {}) =>
  commandResult({
    ...opts,
    state: COMMAND_RESULT_STATE.PARTIALLY_APPLIED,
    reason: reason || COMMAND_REASON.PARTIAL_WRITE,
    message,
    applied,
    notApplied,
  });

// ── Boundary coercion ───────────────────────────────────────────────────────

export function isCommandResult(value) {
  return !!value && typeof value === "object" && ALL_STATES.has(value.state);
}

/**
 * Coerce whatever a handler returned into a well-formed result and stamp it
 * with the execution's identity.
 *
 * A handler that returns `undefined` is the pre-Phase-0 shape. It is NOT
 * silently promoted to `completed` — that would rebuild the exact lie this
 * contract exists to remove. It becomes `failed / handler_threw` with a message
 * naming the intent, so an unconverted arm is loud rather than invisible.
 */
export function normalizeCommandResult(raw, { commandId, intent, correlationId }) {
  const base = isCommandResult(raw)
    ? raw
    : commandResult({
        state: COMMAND_RESULT_STATE.FAILED,
        reason: COMMAND_REASON.HANDLER_THREW,
        message: "That command didn't report what it did. Nothing was confirmed.",
      });

  const resolved = {
    ...base,
    commandId: str(commandId),
    intent: str(intent),
    correlationId: str(correlationId) || mintCorrelationId(),
  };

  // A reason-bearing state with no reason is a contract violation, not a
  // rendering problem. Fill it rather than emit a half-typed result.
  if (REASON_REQUIRED.has(resolved.state) && !resolved.reason) {
    resolved.reason = COMMAND_REASON.HANDLER_THREW;
  }
  if (REASON_REQUIRED.has(resolved.state) && !resolved.message) {
    resolved.message = "That command didn't finish. No change was confirmed.";
  }
  return resolved;
}

/** True when the outcome is one the user must be told about explicitly. */
export function resultNeedsAttention(result) {
  return result?.state === COMMAND_RESULT_STATE.FAILED
    || result?.state === COMMAND_RESULT_STATE.UNAVAILABLE
    || result?.state === COMMAND_RESULT_STATE.PARTIALLY_APPLIED;
}
