// RORA CONTROL PLANE — Phase 5. THE AUTOMATION CONTRACT.
//
// What the Automation Actor IS, what may EVER be automated, and the closed
// vocabulary a policy may speak. Pure: no database, no clock, no registry
// mutation — so every safety rule below is testable with no I/O.
//
// ═══════════════════════════════════════════════════════════════════════════
// THE SEPARATION THIS FILE EXISTS TO ENFORCE (§4, §5, §6)
// ═══════════════════════════════════════════════════════════════════════════
//
//     INTELLIGENCE     "what probably happened, and what might we do?"
//     POLICY           "is software permitted to do that?"
//     OPERATION ENGINE "perform this exact registered action."
//
// Phase 3 built the first. Phase 4 built the third. This file builds the
// second, and its entire job is to make the three impossible to collapse.
//
// The collapse the brief names most sharply is the tempting one:
//
//     FAST      → little authority
//     REASONING → more authority
//     CRITICAL  → Root
//
// No such relationship may exist, and none does: an intelligence tier is a
// parameter to a model call, and there is no function anywhere that takes a
// tier and returns authority. The Automation Actor is not the model. It is a
// separate identity, with a separate credential, that may execute only what a
// human previously wrote down in a policy — and only when a deterministic
// evaluator says every condition holds.
//
// ═══════════════════════════════════════════════════════════════════════════
// AND THE ONE-LINE VERSION OF THE WHOLE PHASE
// ═══════════════════════════════════════════════════════════════════════════
//
//     Automation may act without a human ONLY where humans have previously
//     defined the exact class of action, scope, evidence, conditions, limits
//     and recovery behaviour under which acting is acceptable.
//
// Everything outside those boundaries goes upward to a person.

import { ACTOR_KIND } from "./actor.js";
import { GRANT_SOURCE, getCapability, hasCapability } from "./capabilityRegistry.js";
import { RISK_LEVEL, riskPolicy } from "./risk.js";
import { SCOPE_TYPE } from "./scope.js";

// ─── Identity (§7) ──────────────────────────────────────────────────

/**
 * The Automation Actor's stable identity.
 *
 * Deliberately shaped exactly like `OBSERVER_IDENTITY` and deliberately NOT
 * the same values. §8: a compromised observer credential must not grant
 * mutation authority, so the two are separate secrets and separate ids, and
 * `authenticateAutomation` below refuses the observer's token by construction.
 */
export const AUTOMATION_IDENTITY = Object.freeze({
  actorId: "rora.automation.resident",
  displayName: "Resident automation runner",
  credentialEnvVar: "RORA_AUTOMATION_TOKEN",
  /** Named here only so the refusal below can be explicit about what it refuses. */
  observerCredentialEnvVar: "RORA_OBSERVER_TOKEN",
});

/** The four verbs automation holds. It does not decide, diagnose or approve. */
export const AUTOMATION_VERBS = Object.freeze(["evaluate", "execute", "verify", "escalate"]);

/** What automation must never acquire, in this phase or by accident in a later one. */
export const AUTOMATION_FORBIDDEN = Object.freeze([
  "hold a human tier",
  "hold a privileged session",
  "hold or use a Verse owner grant",
  "issue or consume an execution intent",
  "approve a recommendation",
  "create, modify or enable an automation policy",
  "perform a sensitive_mutation, high_blast or security_critical operation",
]);

export class AutomationContractError extends Error {
  constructor(code, message, status = 403) {
    super(message);
    this.name = "AutomationContractError";
    this.code = code;
    this.status = status;
  }
}

/**
 * Authenticate the automation runner from a presented secret.
 *
 * THREE refusals, and the middle one is the interesting one:
 *
 *   1. unconfigured deployment → refuse. A missing secret never means
 *      "no auth required".
 *   2. THE AUTOMATION SECRET EQUALS THE OBSERVER SECRET → refuse BOTH.
 *      §8 asks for a proof that an observer credential cannot authenticate
 *      automation. Comparing the presented token against the observer's would
 *      only catch the case where somebody sends the wrong one; setting both
 *      env vars to the same value would silently defeat it. So the equality
 *      itself is the error, and the deployment is treated as misconfigured
 *      rather than as a place where one credential does two jobs.
 *   3. wrong secret → refuse, with the same message as a missing one.
 *
 * Returns a bare descriptor rather than an actor: `makeActor` owns actor
 * construction, and this module must not become a second place that can mint
 * one.
 */
export function authenticateAutomation(presentedToken, { env = process.env } = {}) {
  const expected = env?.[AUTOMATION_IDENTITY.credentialEnvVar];
  const observerSecret = env?.[AUTOMATION_IDENTITY.observerCredentialEnvVar];

  if (!expected || typeof expected !== "string" || !expected.trim()) {
    throw new AutomationContractError("automation_not_configured",
      "No automation credential is configured on this deployment.");
  }
  if (observerSecret && String(observerSecret) === String(expected)) {
    throw new AutomationContractError("automation_credential_collides_with_observer",
      "The automation and observer credentials are identical. One credential may not hold two authorities.");
  }
  if (!presentedToken || String(presentedToken) !== String(expected)) {
    throw new AutomationContractError("automation_credential_invalid", "Automation credential rejected.");
  }
  return Object.freeze({ actorId: AUTOMATION_IDENTITY.actorId, kind: ACTOR_KIND.AUTOMATION });
}

// ─── Policy modes (§22) ─────────────────────────────────────────────

export const POLICY_MODE = Object.freeze({
  /** Rora may produce guidance. Nothing is routed, nothing executes. */
  RECOMMEND_ONLY: "recommend_only",
  /** Rora surfaces the operation and routes it to an authorized person. */
  HUMAN_ACTION_REQUIRED: "human_action_required",
  /** The Automation Actor may execute the exact registered operation. */
  AUTO_EXECUTE: "auto_execute",
});

export const POLICY_MODE_TEXT = Object.freeze({
  [POLICY_MODE.RECOMMEND_ONLY]: "Produces guidance only. Nothing is routed and nothing runs.",
  [POLICY_MODE.HUMAN_ACTION_REQUIRED]: "Routes the operation to the authorized tier. A person still performs it through the normal lifecycle.",
  [POLICY_MODE.AUTO_EXECUTE]: "The automation runner may perform this exact operation when every condition holds.",
});

// ─── The closed condition vocabulary (§21) ──────────────────────────
//
// Ten kinds, each backed by evidence that actually exists. The DB CHECK on
// `automation_policy_conditions.condition_kind` holds the same ten, so a
// condition the evaluator does not implement cannot be stored — which is what
// makes "no policy language" a property rather than a promise.
//
// `requiresEvidence` names what must be FRESH for the condition to be usable
// (§67). `intelligenceDerived` is false for all ten, and that is the point of
// §33: a model's confidence is not a safety predicate.

export const CONDITION_KIND = Object.freeze({
  ANOMALY_CONFIRMED: "anomaly_confirmed",
  SYSTEM_HEALTH_IS: "system_health_is",
  SYSTEM_HEALTH_FOR_DURATION: "system_health_for_duration",
  DEPENDENCY_HEALTH_IS: "dependency_health_is",
  JOB_ERROR_COUNT_ABOVE: "job_error_count_above",
  OPERATION_NOT_RUN_WITHIN: "operation_not_run_within",
  INCIDENT_SEVERITY_AT_LEAST: "incident_severity_at_least",
  COOLDOWN_ELAPSED: "cooldown_elapsed",
  NO_OPEN_RUN_FOR_SCOPE: "no_open_run_for_scope",
  EVIDENCE_FRESH_WITHIN: "evidence_fresh_within",
});

export const CONDITION_SPEC = Object.freeze({
  [CONDITION_KIND.ANOMALY_CONFIRMED]: {
    label: "A confirmed anomaly exists",
    params: ["systemId", "classification", "severityAtLeast"],
    required: [],
    requiresEvidence: ["anomalies"],
    intelligenceDerived: false,
    detail: "An anomaly episode reached confirmed status — two consecutive bad sweeps, not one.",
  },
  [CONDITION_KIND.SYSTEM_HEALTH_IS]: {
    label: "A system's health is one of these states",
    params: ["systemId", "states"],
    required: ["systemId", "states"],
    requiresEvidence: ["health"],
    intelligenceDerived: false,
    detail: "The six-state health fold for that system currently reads one of the named states.",
  },
  [CONDITION_KIND.SYSTEM_HEALTH_FOR_DURATION]: {
    label: "A system has held a state for at least N seconds",
    params: ["systemId", "states", "seconds"],
    required: ["systemId", "states", "seconds"],
    requiresEvidence: ["health", "anomalies"],
    intelligenceDerived: false,
    detail: "Guards against acting on a single bad sample. Uses the anomaly episode's first-observed time.",
  },
  [CONDITION_KIND.DEPENDENCY_HEALTH_IS]: {
    label: "The target's registered dependencies are healthy enough",
    params: ["systemId", "states", "mode"],
    required: ["systemId", "states"],
    requiresEvidence: ["health"],
    intelligenceDerived: false,
    detail: "§68. Retrying jobs while the database is down is pointless or harmful. Uses the registered dependency graph, never a guess.",
  },
  [CONDITION_KIND.JOB_ERROR_COUNT_ABOVE]: {
    label: "The job queue has more than N failures",
    params: ["threshold"],
    required: ["threshold"],
    requiresEvidence: ["jobQueue"],
    intelligenceDerived: false,
    detail: "Reads the durable job queue directly, not a model's impression of it.",
  },
  [CONDITION_KIND.OPERATION_NOT_RUN_WITHIN]: {
    label: "This operation has not run in the last N seconds",
    params: ["seconds"],
    required: ["seconds"],
    requiresEvidence: ["runs"],
    intelligenceDerived: false,
    detail: "Independent of cooldown: cooldown is per policy, this is per operation and catches a human having just done it.",
  },
  [CONDITION_KIND.INCIDENT_SEVERITY_AT_LEAST]: {
    label: "The incident is at least this severe",
    params: ["severity"],
    required: ["severity"],
    requiresEvidence: ["incident"],
    intelligenceDerived: false,
    detail: "Severity is derived deterministically from evidence; a model may refine wording, never the value.",
  },
  [CONDITION_KIND.COOLDOWN_ELAPSED]: {
    label: "The policy's cooldown has elapsed",
    params: [],
    required: [],
    requiresEvidence: ["policy"],
    intelligenceDerived: false,
    detail: "Durable and per policy. A restart does not erase it.",
  },
  [CONDITION_KIND.NO_OPEN_RUN_FOR_SCOPE]: {
    label: "No run is already open for this scope",
    params: [],
    required: [],
    requiresEvidence: ["runs"],
    intelligenceDerived: false,
    detail: "§69. Concurrency safety: two automatic operations must not act on one scope at once.",
  },
  [CONDITION_KIND.EVIDENCE_FRESH_WITHIN]: {
    label: "The evidence is no older than N seconds",
    params: ["seconds"],
    required: ["seconds"],
    requiresEvidence: ["health"],
    intelligenceDerived: false,
    detail: "§67. Automation must not act on stale observations.",
  },
});

export const CONDITION_KINDS = Object.freeze(Object.keys(CONDITION_SPEC));

/** Every automation decision the evaluator may reach. Mirrors the DB CHECK. */
export const DECISION = Object.freeze({
  ALLOWED: "allowed",
  DENIED: "denied",
  COOLDOWN: "cooldown",
  ATTEMPT_LIMIT: "attempt_limit",
  POLICY_DISABLED: "policy_disabled",
  POLICY_EXPIRED: "policy_expired",
  CONDITION_NOT_MET: "condition_not_met",
  DEPENDENCY_UNAVAILABLE: "dependency_unavailable",
  OPERATION_UNAVAILABLE: "operation_unavailable",
  HUMAN_REQUIRED: "human_required",
  BREAKER_OPEN: "breaker_open",
  AUTOMATION_PAUSED: "automation_paused",
  EVIDENCE_STALE: "evidence_stale",
  CONFLICTING_RUN: "conflicting_run",
  NOT_ELIGIBLE: "not_eligible",
});

/** Only one decision authorizes anything. Stated as a function so nothing infers it. */
export function decisionAuthorizes(decision) {
  return decision === DECISION.ALLOWED;
}

// ─── The eligibility gate (§25, §26, §27, §31, §40, §41) ────────────

/**
 * May this operation EVER be automated?
 *
 * Nine checks, and a policy cannot be created or enabled against an operation
 * that fails any of them. This is the gate that keeps §27 true without anyone
 * having to remember it: the sensitive/high-blast/security-critical levels set
 * `automationEligibleEver: false` in the Phase 2 risk model, so they fail here
 * automatically and would keep failing even if someone added a policy row by
 * hand — the runner re-checks before every execution.
 *
 * Returns `{ eligible, reasons }` rather than throwing, so the Admin surface
 * can render WHY an operation is not automatable next to the operation itself.
 */
export function evaluateAutomationEligibility(operation) {
  const reasons = [];
  if (!operation) return { eligible: false, reasons: ["operation_unknown"] };

  if (operation.migrationStatus !== "engine") reasons.push("operation_not_engine_backed");
  if (!operation.adapter) reasons.push("operation_has_no_adapter");

  const policy = riskPolicy(operation.risk);
  if (!policy.automationEligibleEver) reasons.push(`risk_${operation.risk}_is_never_automatable`);
  // §31 — no machine execution intents, no robot step-up, no robot typed ack.
  if (policy.requiresExecutionIntent) reasons.push("operation_requires_a_human_execution_intent");
  if (policy.requiresStepUp) reasons.push("operation_requires_human_step_up");
  if (policy.requiresTypedAck) reasons.push("operation_requires_a_typed_acknowledgement");
  // §26 — absolute. Support access is human-to-human delegated authority.
  if (operation.requiresOwnerGrant) reasons.push("operation_requires_a_verse_owner_grant");
  if (operation.scopeType === SCOPE_TYPE.VERSE_INTERNAL) reasons.push("operation_reaches_verse_internals");
  // §40 — no verifier, no automation.
  if (typeof operation.verify !== "function") reasons.push("operation_has_no_verifier");
  // §41 — an operation nobody can recover from is not one to run unattended.
  if (!operation.recovery) reasons.push("operation_declares_no_recovery_story");

  if (hasCapability(operation.capability)) {
    const capability = getCapability(operation.capability);
    if (!capability.automationEligible) reasons.push("capability_forbids_automation");
    if (!capability.allowedActorKinds.has(ACTOR_KIND.AUTOMATION)) reasons.push("capability_does_not_admit_the_automation_actor");
    if (!capability.grantSources.has(GRANT_SOURCE.AUTOMATION_POLICY)) reasons.push("capability_does_not_accept_an_automation_policy_grant");
  } else {
    reasons.push("capability_unknown");
  }

  return { eligible: reasons.length === 0, reasons };
}

/**
 * §117 — the final classification every operation carries.
 *
 * Five values, no implicit state. `AUTO_POLICY_ENABLED` is the only one that
 * depends on the database; the other four are properties of the code, which is
 * why an operator reading the map can trust it without a live query.
 */
export const AUTOMATION_CLASS = Object.freeze({
  NEVER_AUTOMATABLE: "never_automatable",
  RECOMMEND_ONLY: "recommend_only",
  HUMAN_REQUIRED: "human_required",
  POLICY_ELIGIBLE: "policy_eligible",
  AUTO_POLICY_ENABLED: "auto_policy_enabled",
});

export function classifyOperation(operation, { enabledAutoPolicies = [] } = {}) {
  const { eligible, reasons } = evaluateAutomationEligibility(operation);
  if (!eligible) {
    // An operation blocked ONLY because a human must approve it is a different
    // fact from one blocked because its risk forbids automation forever.
    const humanOnly = reasons.every((reason) => [
      "operation_requires_a_human_execution_intent",
      "operation_requires_human_step_up",
      "operation_requires_a_typed_acknowledgement",
    ].includes(reason));
    return {
      automationClass: humanOnly ? AUTOMATION_CLASS.HUMAN_REQUIRED : AUTOMATION_CLASS.NEVER_AUTOMATABLE,
      eligible: false,
      reasons,
    };
  }
  const armed = enabledAutoPolicies.some(
    (policy) => policy.operation_id === operation.operationId && policy.mode === POLICY_MODE.AUTO_EXECUTE && policy.enabled,
  );
  return {
    automationClass: armed ? AUTOMATION_CLASS.AUTO_POLICY_ENABLED : AUTOMATION_CLASS.POLICY_ELIGIBLE,
    eligible: true,
    reasons: [],
  };
}

/** The public description of what automation is, for the Admin surface and the report. */
export function describeAutomationContract({ env = process.env } = {}) {
  return {
    identity: { ...AUTOMATION_IDENTITY },
    actorKind: ACTOR_KIND.AUTOMATION,
    credentialConfigured: Boolean(String(env?.[AUTOMATION_IDENTITY.credentialEnvVar] || "").trim()),
    credentialDistinctFromObserver:
      !env?.[AUTOMATION_IDENTITY.credentialEnvVar]
      || env[AUTOMATION_IDENTITY.credentialEnvVar] !== env[AUTOMATION_IDENTITY.observerCredentialEnvVar],
    holdsTier: false,
    holdsPrivilegedSession: false,
    holdsOwnerGrant: false,
    verbs: [...AUTOMATION_VERBS],
    forbidden: [...AUTOMATION_FORBIDDEN],
    modes: Object.values(POLICY_MODE),
    conditionKinds: CONDITION_KINDS,
    conditionVocabularyIsClosed: true,
    enforcedBy: [
      "capabilityRegistry.allowedActorKinds — a capability must name the automation actor",
      "capabilityRegistry.grantSources — a capability must accept an automation_policy grant",
      "risk.automationEligibleEver — sensitive_mutation and above are never eligible",
      "automationContract.evaluateAutomationEligibility — nine checks, re-run before every execution",
      "privileged_ops_runs_actor_shape_check — an automation run may not carry an execution intent",
      "automation_runtime_state.posture — defaults to paused; an unestablished state is not enabled",
    ],
  };
}
