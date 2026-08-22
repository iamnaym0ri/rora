// THE THREE-STATE VALUE RULE — Command Panel V2, Phase 0.
//
// Authored here, where H15 is repaired. Every later phase inherits it.
//
// THE DEFECT IT REPLACES. `verseAnalyticsService` computed the reason a read
// failed and then threw it away:
//
//     return { available: true, value: 0, error: "read_failed" };
//
// `available: true` was the lie. The UI reads `available` and ignores `error`,
// so a database outage rendered as a confident `0` — indistinguishable from a
// real quiet week, and capable of driving an owner to a wrong decision about
// their own Verse. The reason was already there; only the flag was wrong.
//
// THE RULE
//
//     { state: "ok",             value: <number> }
//     { state: "unavailable",    reason: "read_failed" | "dependency_down" | ... }
//     { state: "not_applicable", reason: "recipe_declares_no_such_entity" }
//
// A `value` field is legal ONLY in `ok`. That is the enforceable form of "never
// collapse a failure into a zero" — not a convention, a shape. `readValue`
// below refuses to return a number for any other state, so a renderer cannot
// accidentally display one.
//
// WHY `not_applicable` IS SEPARATE FROM `unavailable`. "This Verse has no
// channels because Reader has no channels" and "the channel count could not be
// read" are different facts with different remedies. Collapsing them tells an
// owner to retry something that will never work, or hides a real outage behind
// a shrug. This distinction is the reason the enum has three members and not
// two.
//
// RECONCILIATION WITH `verseCapabilityGate.js` — reported, not assumed.
//
// The program map (M-07, M-08) asks whether this can reuse the existing dotted
// three-state vocabulary in `roraArch/contracts/verseCapabilityGate.js`
// (`full` | `partial` | `unavailable`). It cannot, and the reason is worth
// recording rather than re-deriving later:
//
//   - `verseCapabilityGate` answers "is this data path WIRED for this verse
//     type?" It is a static declaration, keyed by capability, written by hand,
//     and it is the same answer on every request.
//   - This rule answers "did this PARTICULAR read succeed just now?" It is a
//     runtime outcome, keyed by metric, computed per request, and it can differ
//     between two calls a second apart.
//
// `partial` has no meaning for one scalar; `not_applicable` has no meaning for a
// static wiring declaration. They are two axes, not two spellings of one axis —
// a capability can be declared `full` and still produce `unavailable` on a
// request where the database is down, which is exactly the case the panel must
// render honestly.
//
// What IS shared is the token `unavailable`, and it is spelled and meant the
// same way in both. Anything further — a single vocabulary that expresses
// wiring and outcome together — is Phase 1's capability reconciliation, where
// the role and capability vocabularies are unified anyway. Doing it here would
// mean inventing the unified model in a defect-repair phase and forcing Phase 1
// to live with it.

export const VALUE_STATE = Object.freeze({
  OK: "ok",
  UNAVAILABLE: "unavailable",
  NOT_APPLICABLE: "not_applicable",
});

export const VALUE_REASON = Object.freeze({
  READ_FAILED: "read_failed",
  DEPENDENCY_DOWN: "dependency_down",
  BACKEND_MISSING: "backend_missing",
  NOT_COMPUTED: "not_computed",
  NO_SUCH_ENTITY: "recipe_declares_no_such_entity",
});

/** A value that was read successfully. */
export function okValue(value) {
  const n = Number(value);
  return { state: VALUE_STATE.OK, value: Number.isFinite(n) ? n : 0 };
}

/** A value that exists in principle but could not be read right now. */
export function unavailableValue(reason = VALUE_REASON.READ_FAILED) {
  return { state: VALUE_STATE.UNAVAILABLE, reason: String(reason) };
}

/** A value that does not exist for this Verse at all. */
export function notApplicableValue(reason = VALUE_REASON.NO_SUCH_ENTITY) {
  return { state: VALUE_STATE.NOT_APPLICABLE, reason: String(reason) };
}

/**
 * Read a number out of an envelope, or `null`.
 *
 * The only sanctioned way to get a number out. Returning `null` rather than `0`
 * for the non-ok states is the whole point: a caller that wants to render must
 * decide what to draw for "we don't know", and `null` forces that decision
 * where `0` silently made it.
 */
export function readValue(envelope) {
  return envelope?.state === VALUE_STATE.OK ? Number(envelope.value) : null;
}

/**
 * Wrap a three-state envelope in the legacy `{ available, value, ... }` shape
 * that existing readers still consume, WITHOUT reintroducing the defect.
 *
 * `available` now tells the truth — false whenever the value is not `ok` — so
 * every reader that only knows the old shape (the Insights section, the stats
 * sheet, `controlOverviewService`'s telemetry block) becomes honest without
 * being rewritten. New readers get `state` and `reason` alongside.
 *
 * `value: 0` is still present so nothing that indexes it crashes, but it is
 * accompanied by `available: false`, which every existing reader checks first.
 */
export function toLegacyEnvelope(envelope) {
  if (envelope?.state === VALUE_STATE.OK) {
    return { available: true, value: Number(envelope.value), state: VALUE_STATE.OK };
  }
  return {
    available: false,
    value: 0,
    state: envelope?.state || VALUE_STATE.UNAVAILABLE,
    reason: envelope?.reason || VALUE_REASON.READ_FAILED,
  };
}
