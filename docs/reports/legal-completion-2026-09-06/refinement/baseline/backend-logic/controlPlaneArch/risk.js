// RORA CONTROL PLANE — Phase 2, Core D. THE RISK MODEL.
//
// Phase 1 shipped a placeholder and said so out loud
// (`privilegeSafetyGuard.js`):
//
//     export const CRITICAL_PRIVILEGED_ACTIONS = EXECUTION_INTENT_REQUIRED;
//
// One set doing two jobs. "Which actions need an action-bound intent?" and
// "which actions are critical?" happened to have the same answer for the
// seventeen actions that existed, and the brief is explicit that renaming that
// set is not a risk model (§9).
//
// The defect the placeholder hides is not that the answer is wrong today. It is
// that RISK IS AN INPUT and the set is an OUTPUT. With one set, adding a
// dangerous action means remembering to add it in the right place; with a risk
// level, the operation declares what KIND of thing it is and the policy below
// derives every requirement from that — intent, preview, acknowledgement,
// durable run, verification, reconciliation, audit durability, and whether an
// autonomous actor may EVER be eligible to run it.
//
// ─── RISK CHANGES BEHAVIOUR, OR IT IS DECORATION ────────────────────────────
//
// §9: "Risk classification must affect behavior." Every field in RISK_POLICY is
// read by `operationEngine.js`. Nothing here is a label. A contract test drives
// the engine at each level and asserts the lifecycle actually differed.
//
// ─── COMPATIBILITY WITH PHASE 1, PROVEN NOT ASSUMED ─────────────────────────
//
// The seventeen actions in `EXECUTION_INTENT_REQUIRED` must remain
// intent-bound. Rather than trusting that the risk levels assigned in the
// operation registry happen to land right, `assertRiskCoversLegacyIntentSet()`
// below is called by a contract test: every legacy action must map to an
// operation whose risk requires an intent, and no operation may claim a legacy
// action at a risk level that would relax it. Phase 1's guarantee becomes a
// derived consequence of the new model instead of a parallel one.

/**
 * Six levels, ordered. The order is meaningful: `atLeast` uses it, and the
 * generic-invocation gate in the operation registry uses it to refuse anything
 * above `ROUTINE_MUTATION` a dedicated route has not been written for.
 */
export const RISK_LEVEL = Object.freeze({
  /** Inspection of platform-operational state. No mutation, nothing private. */
  READ_ONLY: "read_only",
  /**
   * A read that discloses user-private data or the inside of a Verse envelope.
   * Not a mutation, and still not free: purpose and durable audit are required.
   */
  SENSITIVE_READ: "sensitive_read",
  /** Bounded, reversible, idempotent maintenance. The `dryRun`-then-execute shape. */
  ROUTINE_MUTATION: "routine_mutation",
  /**
   * CLOSURE PHASE — a bounded, reversible, time-limited action against ONE
   * identified subject, performed at volume as ordinary moderation work.
   *
   * ─── WHY A SEVENTH LEVEL RATHER THAN REUSING ONE OF THE SIX ────────────────
   *
   * Phase 4 declared `platform.users.restrict` and refused to migrate it,
   * because `sensitive_mutation` demands a bound execution intent and a
   * moderator performing twenty restrictions in a shift cannot complete twenty
   * password+TOTP step-ups. That was the right refusal: migrating it would have
   * smuggled a workflow decision into a refactor.
   *
   * The closure pass had to make that decision, and the honest finding is that
   * neither existing level describes the action. Measured blast radius:
   *
   *     ONE user · time-bounded (1h–365d) · reversible by an existing
   *     `lift_own_ban` / `lift_any_ban` operation · no data loss ·
   *     no platform-wide effect · already performed at moderation volume
   *
   * That is more than `routine_mutation` — it reaches a person, and the
   * evidence requirements should reflect that — and less than
   * `sensitive_mutation`, whose step-up exists for actions an operator performs
   * a handful of times a year.
   *
   * So this level is STRICTER than `routine_mutation` on four axes (a reason is
   * required, verification is required, an inconclusive verification opens a
   * reconciliation, and the audit is durable-or-refuse) and differs from
   * `sensitive_mutation` on exactly two: no step-up and no execution intent.
   *
   * It is NEVER automatable. A bounded action against a person is not something
   * software decides, whatever its blast radius.
   *
   * Only actions matching the whole shape above may use it. Reaching for it to
   * avoid a step-up on something that genuinely deserves one is the failure
   * mode this comment exists to make obvious in review.
   */
  MODERATED_SUBJECT_MUTATION: "moderated_subject_mutation",
  /** A meaningful, attributable change to one subject — a person, an account, one record. */
  SENSITIVE_MUTATION: "sensitive_mutation",
  /** Many subjects at once, an external side effect, or a change that cannot be walked back. */
  HIGH_BLAST: "high_blast",
  /** Changes who may do what, or the platform's own availability. Break-glass. */
  SECURITY_CRITICAL: "security_critical",
});

const RISK_ORDER = Object.freeze([
  RISK_LEVEL.READ_ONLY,
  RISK_LEVEL.SENSITIVE_READ,
  RISK_LEVEL.ROUTINE_MUTATION,
  RISK_LEVEL.MODERATED_SUBJECT_MUTATION,
  RISK_LEVEL.SENSITIVE_MUTATION,
  RISK_LEVEL.HIGH_BLAST,
  RISK_LEVEL.SECURITY_CRITICAL,
]);

export function riskRank(level) {
  const index = RISK_ORDER.indexOf(level);
  if (index < 0) throw Object.assign(new Error(`Unknown risk level: ${level}`), { code: "risk_level_unknown", status: 400 });
  return index;
}

export function riskAtLeast(level, floor) {
  return riskRank(level) >= riskRank(floor);
}

/** How much proof a verification must produce before a run may claim `completed`. */
export const VERIFICATION_REQUIREMENT = Object.freeze({
  /** No verification declared. `completed` rests on the adapter returning. */
  NONE: "none",
  /** Verify if the operation declares a verifier; a missing verifier is acceptable. */
  PREFERRED: "preferred",
  /** The operation MUST declare a verifier, and an inconclusive result blocks `completed`. */
  REQUIRED: "required",
});

/**
 * The policy each level implies. Read by the engine; never by a route directly.
 *
 * `reconcileOnUncertainty` reads precisely: "when a verifier returns
 * INCONCLUSIVE, does the run stay open?" It does NOT govern adapter failures —
 * those land in `failed_after_effect`, which is already an open state whatever
 * this flag says.
 *
 * `automationEligibleEver` is a Phase 5 gate expressed at the level rather than
 * per operation on purpose (§41: "make future automation opt-in at the
 * operation definition level" — the OPERATION opts in, and this is the ceiling
 * it may opt in under). `false` here means no operation at this level may ever
 * be autonomously executed, whatever a later phase decides about the rest.
 */
export const RISK_POLICY = Object.freeze({
  [RISK_LEVEL.READ_ONLY]: Object.freeze({
    requiresStepUp: false,
    requiresExecutionIntent: false,
    previewBinding: "none",
    requiresTypedAck: false,
    requiresReason: false,
    requiresDurableRun: false,
    verification: VERIFICATION_REQUIREMENT.NONE,
    reconcileOnUncertainty: false,
    auditDurability: "best_effort",
    automationEligibleEver: true,
  }),
  [RISK_LEVEL.SENSITIVE_READ]: Object.freeze({
    requiresStepUp: false,
    requiresExecutionIntent: false,
    previewBinding: "none",
    requiresTypedAck: false,
    // §16: a sensitive read costs a stated purpose. Reads are authority too.
    requiresReason: true,
    requiresDurableRun: false,
    verification: VERIFICATION_REQUIREMENT.NONE,
    reconcileOnUncertainty: false,
    auditDurability: "required",
    automationEligibleEver: false,
  }),
  [RISK_LEVEL.ROUTINE_MUTATION]: Object.freeze({
    requiresStepUp: false,
    requiresExecutionIntent: false,
    previewBinding: "optional",
    requiresTypedAck: false,
    requiresReason: false,
    requiresDurableRun: true,
    verification: VERIFICATION_REQUIREMENT.PREFERRED,
    // FALSE, and the reason is the reap.
    //
    // `reconcileOnUncertainty` governs one specific case: a verifier that came
    // back INCONCLUSIVE. For a routine cleanup, inconclusive is the ordinary
    // answer — jobs go stale on a clock, so a residual count after a reap
    // proves nothing went wrong. Opening a reconciliation for that would fill
    // the operator's open-runs list with noise, and a list that is always full
    // is a list nobody reads. The inconclusive verification is still RECORDED
    // on the run; it just does not hold the run open.
    reconcileOnUncertainty: false,
    auditDurability: "best_effort",
    automationEligibleEver: true,
  }),
  [RISK_LEVEL.MODERATED_SUBJECT_MUTATION]: Object.freeze({
    // The two that differ from `sensitive_mutation`, and the whole reason the
    // level exists. Everything else below is at or above `sensitive_mutation`.
    requiresStepUp: false,
    requiresExecutionIntent: false,

    previewBinding: "optional",
    requiresTypedAck: false,
    // A restriction without a stated reason is a restriction nobody can review.
    requiresReason: true,
    requiresDurableRun: true,
    // REQUIRED, not preferred. "The write returned" is not "the person is
    // actually restricted" — the enforcement lives in main-user auth, and the
    // verifier reads it back from there.
    verification: VERIFICATION_REQUIREMENT.REQUIRED,
    // An inconclusive verification means we do not know whether a person is
    // locked out. That holds the run open for a human, unlike a routine reap
    // where inconclusive is the ordinary answer.
    reconcileOnUncertainty: true,
    auditDurability: "required",
    // Never. A bounded action against a person is not software's to take.
    automationEligibleEver: false,
  }),
  [RISK_LEVEL.SENSITIVE_MUTATION]: Object.freeze({
    requiresStepUp: true,
    requiresExecutionIntent: true,
    previewBinding: "optional",
    requiresTypedAck: false,
    requiresReason: true,
    requiresDurableRun: true,
    verification: VERIFICATION_REQUIREMENT.PREFERRED,
    reconcileOnUncertainty: true,
    auditDurability: "required",
    automationEligibleEver: false,
  }),
  [RISK_LEVEL.HIGH_BLAST]: Object.freeze({
    requiresStepUp: true,
    requiresExecutionIntent: true,
    // A blast an operator did not preview is a blast they did not consent to.
    previewBinding: "required",
    requiresTypedAck: true,
    requiresReason: true,
    requiresDurableRun: true,
    verification: VERIFICATION_REQUIREMENT.PREFERRED,
    reconcileOnUncertainty: true,
    auditDurability: "required",
    automationEligibleEver: false,
  }),
  [RISK_LEVEL.SECURITY_CRITICAL]: Object.freeze({
    requiresStepUp: true,
    requiresExecutionIntent: true,
    previewBinding: "optional",
    requiresTypedAck: true,
    requiresReason: true,
    requiresDurableRun: true,
    // The single strongest requirement in the file: a security-critical effect
    // may not be reported successful on the word of the call that made it.
    verification: VERIFICATION_REQUIREMENT.REQUIRED,
    reconcileOnUncertainty: true,
    auditDurability: "required",
    automationEligibleEver: false,
  }),
});

export function riskPolicy(level) {
  const policy = RISK_POLICY[level];
  if (!policy) throw Object.assign(new Error(`Unknown risk level: ${level}`), { code: "risk_level_unknown", status: 400 });
  return policy;
}

/** A read at any level must never acquire a mutation's approval requirements. */
export function isReadRisk(level) {
  return level === RISK_LEVEL.READ_ONLY || level === RISK_LEVEL.SENSITIVE_READ;
}

/**
 * Phase 1 compatibility, checked rather than asserted.
 *
 * ─── WHY READS ARE EXCLUDED FROM THE BLOCKING CHECK ─────────────────────────
 *
 * `EXECUTION_INTENT_REQUIRED` is a set of ACTION KEYS, and an action key in
 * Phase 1 is coarser than an operation: `platform_kill_switch` gates the four
 * emergency MUTATIONS *and* the emergency STATE READ. Requiring an execution
 * intent to look at the emergency state would be a new restriction invented by
 * this phase — and worse, it would break the recovery chain, because reading
 * the state is the first thing a Root operator does during a lockdown.
 *
 * So the rule is per-operation, not per-action:
 *
 *   every MUTATING operation claiming a legacy intent-bound action must
 *   require an intent;
 *   a READ operation sharing that action key is reported as a NOTE, so the
 *   shared key stays visible rather than silently unexamined.
 *
 * This is a refinement the first run of the contract test forced: the coarse
 * version flagged `platform.emergency.inspect`, which was the checker being
 * wrong rather than the registry.
 *
 * @param {Set<string>} legacyIntentActions  privilegeSafetyGuard.EXECUTION_INTENT_REQUIRED
 * @param {Array<{operationId:string, action:string, risk:string}>} operations
 * @returns {{ok:boolean, problems:string[], blocking:string[]}}
 */
export function assertRiskCoversLegacyIntentSet(legacyIntentActions, operations) {
  const problems = [];

  for (const op of operations) {
    if (!op.action) continue;
    const legacy = legacyIntentActions.has(op.action);
    const requiresIntent = riskPolicy(op.risk).requiresExecutionIntent;

    if (legacy && !requiresIntent) {
      if (isReadRisk(op.risk)) {
        problems.push(
          `NOTE ${op.operationId}: reads the state gated by intent-bound action "${op.action}". A read is not a relaxation of the mutation's binding.`,
        );
      } else {
        problems.push(
          `${op.operationId} claims Phase 1 intent-bound action "${op.action}" at risk ${op.risk}, which does not require an intent.`,
        );
      }
    }

    if (!legacy && requiresIntent) {
      // Not a defect — a NEW action may legitimately be intent-bound before the
      // legacy set knows about it. Reported so the two sets are kept in step
      // deliberately rather than drifting silently.
      problems.push(
        `NOTE ${op.operationId}: action "${op.action}" requires an intent by risk ${op.risk} but is absent from EXECUTION_INTENT_REQUIRED.`,
      );
    }
  }

  const blocking = problems.filter((line) => !line.startsWith("NOTE "));
  return { ok: blocking.length === 0, problems, blocking };
}
