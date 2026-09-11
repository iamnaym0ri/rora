/**
 * Phase 5 contract tests — incidents, automation policy, containment, emergency.
 *
 * Plain node, imperative asserts, the same harness as Phases 2 and 4, and pure
 * for the same reason: every refusal in this phase must be provable with no I/O,
 * so a green run cannot mean "the database happened to be empty".
 *
 * The sections, in the order a reader should care about them:
 *
 *   §103  AUTOMATION ACTOR       what it cannot carry, cannot become, cannot mint
 *   §104  POLICY STORE           eleven denials and one allow
 *   §105  INTELLIGENCE           a model with total confidence still executes nothing
 *   §106  AUTOMATED EXECUTION    the whole chain, plus restart idempotency
 *   §107  CIRCUIT BREAKER        six ways an automatic repeat stops
 *   §108  INCIDENT LIFECYCLE     declaration, dedupe, severity, timeline, closure
 *   §109  HUMAN ROUTING          an incident does not modify authority
 *   §110  VERSE MOAT             the whole prior workload, plus automation
 *   §111  OBSERVER               still executes nothing, over the bigger registry
 *   §112  EMERGENCY              automation must not obstruct Root recovery
 */

import {
  ACTOR_KIND,
  AUTOMATION_CLASS,
  AUTOMATION_FORBIDDEN,
  AUTOMATION_IDENTITY,
  AVAILABILITY_REASON,
  CONDITION_KINDS,
  CONDITION_SPEC,
  DECISION,
  GRANT_SOURCE,
  LIFECYCLE_STATE,
  POLICY_MODE,
  RISK_LEVEL,
  authenticateAutomation,
  classifyOperation,
  delegateActor,
  describeAutomationContract,
  evaluateAutomationEligibility,
  getCapability,
  getOperation,
  humanBehind,
  listCapabilities,
  listOperations,
  makeActor,
  observerReadOnlyProof,
  resolveCapability,
  scopes,
  toAuditActor,
  verseMoatRegression,
} from "../controlPlaneArch/index.js";
import { automationActor, isAutomation } from "../controlPlaneArch/actor.js";
import { verseDrawbridgeRegression } from "../controlPlaneArch/authority.js";
import { riskPolicy } from "../controlPlaneArch/risk.js";
import { SUPPORT_CAPABILITY_IDS, toDelegation } from "../verseSupportArch/supportContract.js";
import { isPrivPortalApiPath } from "../moderationArch/privilege/privPortalRouteAllowlist.js";
import { EXECUTION_INTENT_REQUIRED } from "../moderationArch/privilege/privilegeSafetyGuard.js";
import { getAvailableActions } from "../moderationArch/privilege/privilegePolicyGate.js";

import {
  INCIDENT_ORIGIN,
  INCIDENT_SEVERITY,
  INCIDENT_STATE,
  MONITORING_WINDOW_SECONDS,
  OPEN_INCIDENT_STATES,
  PROMOTION_PERSISTENCE_SECONDS,
  TIMELINE_EVENT,
  anomaliesCorrelate,
  canTransition,
  correlationKeyFor,
  deriveSeverity,
  routeToTier,
  severityAtLeast,
  shouldPromote,
} from "../incidentArch/incidentContract.js";
import { evaluateConditions, validateCondition } from "../automationArch/conditionEvaluator.js";
import { decisionFingerprint, createAutomationRunner, automationAuthorization } from "../automationArch/automationRunner.js";
import { createPolicyService } from "../automationArch/policyService.js";
import {
  CONTAINED_SURFACES,
  CONTAINMENT_STATE,
  CLAIM_TEXT,
  NOT_CONTAINED,
  STORED_STATES,
  describeContainment,
} from "../verseSupportArch/verseContainmentGate.js";

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}
function check(name, fn) {
  results.push({ name, pending: Promise.resolve().then(fn) });
}
function expectThrow(fn, code) {
  try { fn(); } catch (error) {
    if (code && error.code !== code) throw new Error(`Expected ${code}, got ${error.code} (${error.message})`);
    return error;
  }
  throw new Error(`Expected a throw${code ? ` with code ${code}` : ""}`);
}
async function expectReject(promise, code) {
  try { await promise; } catch (error) {
    if (code && error.code !== code) throw new Error(`Expected ${code}, got ${error.code} (${error.message})`);
    return error;
  }
  throw new Error(`Expected a rejection${code ? ` with code ${code}` : ""}`);
}

const VERSE = "701";
const OPERATOR = "op-1";
const AUTOMATABLE = "ops.embed_jobs.retry_failed";

function human(tier = "root", id = OPERATOR) {
  return makeActor({ kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id, tier, sessionId: "sess-1", label: "operator" });
}
function robot({ policyId = 9, policyVersion = 3 } = {}) {
  return automationActor({ id: AUTOMATION_IDENTITY.actorId, policyId, policyVersion });
}
function liveDelegation(capabilities = SUPPORT_CAPABILITY_IDS) {
  const now = Date.now();
  return toDelegation({
    id: 55, verse_id: VERSE, delegate_account_id: OPERATOR, granted_by_user_id: 28,
    purpose: "investigating a reported layout fault", posture: "read_only", status: "granted",
    effective_at: new Date(now - 60_000).toISOString(),
    expires_at: new Date(now + 3_600_000).toISOString(), revoked_at: null,
  }, capabilities);
}

// ═══════════════════════════════════════════════════════════════════════
// §103 — THE AUTOMATION ACTOR
// ═══════════════════════════════════════════════════════════════════════

check("§103 — an automation actor cannot carry a human tier", () => {
  expectThrow(() => makeActor({ kind: ACTOR_KIND.AUTOMATION, id: "runner", tier: "root" }), "actor_tier_forbidden");
  expectThrow(() => makeActor({ kind: ACTOR_KIND.AUTOMATION, id: "runner", tier: "mod" }), "actor_tier_forbidden");
  const actor = robot();
  assert(actor.tier === null, "an automation actor carries no tier");
  assert(isAutomation(actor), "isAutomation recognises it");
  assert(humanBehind(actor) === null, "there is no human behind automation");
});

check("§103 — an automation actor requires a policy and cannot be minted without one", () => {
  expectThrow(() => automationActor({ id: AUTOMATION_IDENTITY.actorId }), "automation_requires_policy");
  // And an automation actor built WITHOUT the helper — the shape a caller could
  // construct by hand — reaches nothing, because authority comes from the
  // policy rather than from the kind.
  const bare = makeActor({ kind: ACTOR_KIND.AUTOMATION, id: "runner" });
  for (const capability of listCapabilities()) {
    for (const scope of [scopes.platform(), scopes.system("worker.embed"), scopes.verseInternal(VERSE)]) {
      const decision = resolveCapability({ actor: bare, capabilityId: capability.capabilityId, scope });
      assert(!decision.allowed, `a policy-less automation actor reached ${capability.capabilityId}`);
    }
  }
});

check("§103 — automation cannot carry or use an owner grant", () => {
  const actor = robot();
  const delegation = liveDelegation();
  // Crossed with a LIVE owner grant on purpose: the grant is real and would
  // work for a delegate. It does nothing for automation, because
  // `grantSourcesHeldBy` returns only `automation_policy` for this actor kind.
  for (const capability of listCapabilities()) {
    const decision = resolveCapability({
      actor, capabilityId: capability.capabilityId, scope: scopes.verseInternal(VERSE), delegation,
    });
    assert(!decision.allowed, `automation reached ${capability.capabilityId} inside a Verse`);
  }
  assert(AUTOMATION_FORBIDDEN.some((entry) => /owner grant/i.test(entry)), "the contract names the owner-grant prohibition");
});

check("§8/§103 — the observer credential cannot authenticate automation", () => {
  // Identical secrets is the case a naive check misses, so it is refused by
  // name rather than by comparing what the caller presented.
  expectThrow(() => authenticateAutomation("shared", {
    env: { RORA_AUTOMATION_TOKEN: "shared", RORA_OBSERVER_TOKEN: "shared" },
  }), "automation_credential_collides_with_observer");
  // An observer token presented to the automation authenticator is refused.
  expectThrow(() => authenticateAutomation("observer-secret", {
    env: { RORA_AUTOMATION_TOKEN: "automation-secret", RORA_OBSERVER_TOKEN: "observer-secret" },
  }), "automation_credential_invalid");
  // An unconfigured deployment refuses rather than admitting everyone.
  expectThrow(() => authenticateAutomation("anything", { env: {} }), "automation_not_configured");
  expectThrow(() => authenticateAutomation("", { env: { RORA_AUTOMATION_TOKEN: "   " } }), "automation_not_configured");
  // And the happy path yields an AUTOMATION kind, never an observer or a human.
  const identity = authenticateAutomation("automation-secret", {
    env: { RORA_AUTOMATION_TOKEN: "automation-secret", RORA_OBSERVER_TOKEN: "observer-secret" },
  });
  assert(identity.kind === ACTOR_KIND.AUTOMATION, "authentication yields the automation kind");
  assert(identity.actorId === AUTOMATION_IDENTITY.actorId, "and the declared identity");
});

check("§103 — automation is not attributed to a human in durable audit", () => {
  const projected = toAuditActor(robot());
  assert(projected.audit.actorAccountId === null, "no account id is borrowed");
  assert(projected.audit.actorTier === null, "no tier is borrowed");
  assert(projected.audit.actorKind === "system", "it projects onto the durable system kind");
  assert(projected.controlPlaneActor.authoritySource === "automation_policy", "the sidecar names the policy as the authority");
  assert(String(projected.controlPlaneActor.policyId) === "9", "and names WHICH policy");
});

check("§31/§103 — automation cannot perform anything that needs a human intent", () => {
  for (const operation of listOperations()) {
    const policy = riskPolicy(operation.risk);
    if (!policy.requiresExecutionIntent && !policy.requiresStepUp && !policy.requiresTypedAck) continue;
    const { eligible, reasons } = evaluateAutomationEligibility(operation);
    assert(!eligible, `${operation.operationId} needs a human ceremony and is still automatable`);
    assert(reasons.some((r) => /human|typed_acknowledgement/.test(r)),
      `${operation.operationId} is refused for the wrong reason: ${reasons.join(",")}`);
  }
});

check("§27/§103 — sensitive_mutation and above are never automatable", () => {
  const forbidden = [RISK_LEVEL.SENSITIVE_MUTATION, RISK_LEVEL.HIGH_BLAST, RISK_LEVEL.SECURITY_CRITICAL];
  for (const level of forbidden) {
    assert(riskPolicy(level).automationEligibleEver === false, `${level} claims to be automatable`);
  }
  for (const operation of listOperations()) {
    if (!forbidden.includes(operation.risk)) continue;
    assert(!evaluateAutomationEligibility(operation).eligible, `${operation.operationId} is ${operation.risk} and automatable`);
  }
});

check("§26/§103 — automation cannot perform a Verse-internal operation", () => {
  for (const operation of listOperations()) {
    if (!operation.requiresOwnerGrant && operation.scopeType !== "verse-internal") continue;
    const { eligible, reasons } = evaluateAutomationEligibility(operation);
    assert(!eligible, `${operation.operationId} reaches a Verse and is automatable`);
    assert(reasons.some((r) => /owner_grant|verse_internals/.test(r)), `wrong refusal for ${operation.operationId}`);
  }
});

check("§7 — the automation identity is distinct from the observer's in every field", () => {
  const contract = describeAutomationContract({ env: {} });
  assert(contract.holdsTier === false && contract.holdsPrivilegedSession === false && contract.holdsOwnerGrant === false,
    "the contract claims authority it must not hold");
  assert(AUTOMATION_IDENTITY.credentialEnvVar !== AUTOMATION_IDENTITY.observerCredentialEnvVar,
    "the two credentials share an environment variable");
  assert(contract.credentialConfigured === false, "an empty env must not report a configured credential");
});

// ═══════════════════════════════════════════════════════════════════════
// §104 — THE POLICY STORE: ELEVEN DENIALS AND ONE ALLOW
// ═══════════════════════════════════════════════════════════════════════

const NOW = new Date("2026-08-30T12:00:00.000Z");
const NOW_MS = NOW.getTime();

function basePolicy(overrides = {}) {
  return {
    id: 9,
    policy_key: "embed-backlog-retry",
    version: 3,
    operation_id: AUTOMATABLE,
    scope_ref: "system:worker.embed",
    mode: POLICY_MODE.AUTO_EXECUTE,
    enabled: true,
    breaker_state: "closed",
    breaker_reason: null,
    consecutive_failures: 0,
    cooldown_seconds: 900,
    max_attempts_per_hour: 3,
    max_attempts_per_incident: 2,
    max_consecutive_failures: 2,
    effective_from: new Date(NOW_MS - 86_400_000).toISOString(),
    effective_until: null,
    last_fired_at: null,
    conditions: [
      { kind: "job_error_count_above", params: { threshold: 10 } },
      { kind: "evidence_fresh_within", params: { seconds: 900 } },
      { kind: "cooldown_elapsed", params: {} },
      { kind: "no_open_run_for_scope", params: {} },
    ],
    ...overrides,
  };
}

function baseEvidence(overrides = {}) {
  return {
    healthBySystem: {
      "worker.embed": { state: "degraded", source: "workerCollector", observedAt: new Date(NOW_MS - 60_000).toISOString() },
      "postgres.primary": { state: "healthy" },
      "supabase.postgrest": { state: "healthy" },
    },
    anomalies: [],
    jobQueue: { counts: { error: 31, pending: 4, done: 35 } },
    recentRuns: [],
    openRuns: [],
    newestEvidenceAtMs: NOW_MS - 60_000,
    evidenceRefs: ["observations:12"],
    ...overrides,
  };
}

/** A model that records what it was asked, and a runner over it. */
function stubModel(overrides = {}) {
  const recorded = [];
  const updates = [];
  return {
    recorded, updates,
    readRuntimeState: async () => ({ posture: "enabled", paused_reason: null, synthesized: false }),
    recordDecision: async (row) => { recorded.push(row); return { id: recorded.length, alreadyFired: false, ...row }; },
    countAttempts: async () => 0,
    attachRunToDecision: async () => {},
    updatePolicy: async (id, patch) => { updates.push({ id, patch }); return { id, ...patch }; },
    ...overrides,
  };
}

async function decide({ policy, evidence = baseEvidence(), model = stubModel(), execute, preview, incident = null }) {
  const runner = createAutomationRunner({
    model,
    execute: execute || (async () => { throw new Error("execute must not be reached"); }),
    preview: preview || (async () => ({ preview: { candidates: 5 } })),
  });
  return runner.evaluate({ policy, evidence, incident, now: NOW });
}

check("§19/§104 — no policy denies", async () => {
  const outcome = await decide({ policy: null });
  assert(outcome.decision === DECISION.POLICY_DISABLED && outcome.reason === "no_policy", JSON.stringify(outcome));
});

check("§104 — a disabled policy denies", async () => {
  const outcome = await decide({ policy: basePolicy({ enabled: false }) });
  assert(outcome.decision === DECISION.POLICY_DISABLED, JSON.stringify(outcome));
});

check("§104 — an expired policy denies, and one not yet effective denies too", async () => {
  const past = await decide({ policy: basePolicy({ effective_until: new Date(NOW_MS - 1000).toISOString() }) });
  assert(past.decision === DECISION.POLICY_EXPIRED && past.reason === "policy_activation_window_elapsed", JSON.stringify(past));
  const future = await decide({ policy: basePolicy({ effective_from: new Date(NOW_MS + 60_000).toISOString() }) });
  assert(future.decision === DECISION.POLICY_EXPIRED && future.reason === "policy_not_yet_effective", JSON.stringify(future));
});

check("§104 — a policy naming an unregistered operation denies", async () => {
  const outcome = await decide({ policy: basePolicy({ operation_id: "platform.does.not.exist" }) });
  assert(outcome.decision === DECISION.OPERATION_UNAVAILABLE, JSON.stringify(outcome));
});

check("§104 — a policy naming a NON-AUTOMATABLE operation denies", async () => {
  // `platform.users.erase` is security_critical. A policy pointing at it is
  // refused at evaluation even if somebody managed to store one.
  const outcome = await decide({ policy: basePolicy({ operation_id: "platform.users.erase" }) });
  assert(outcome.decision === DECISION.NOT_ELIGIBLE, JSON.stringify(outcome));
});

check("§104 — a policy whose scope type does not match the operation denies", async () => {
  const outcome = await decide({ policy: basePolicy({ scope_ref: "platform" }) });
  assert(outcome.decision === DECISION.NOT_ELIGIBLE && /scope_type/.test(outcome.reason), JSON.stringify(outcome));
  const unparseable = await decide({ policy: basePolicy({ scope_ref: "not a scope at all" }) });
  assert(unparseable.decision === DECISION.NOT_ELIGIBLE, JSON.stringify(unparseable));
});

check("§21/§104 — an unknown condition kind denies rather than being ignored", async () => {
  const outcome = await decide({
    policy: basePolicy({ conditions: [{ kind: "model_confidence_above", params: { value: 0.99 } }] }),
  });
  assert(outcome.decision === DECISION.CONDITION_NOT_MET, JSON.stringify(outcome));
  assert(/condition_kind_not_implemented/.test(outcome.reason), outcome.reason);
  // And it cannot be STORED either.
  expectThrow(() => validateCondition({ kind: "model_confidence_above", params: {} }), "automation_condition_unknown");
  expectThrow(() => validateCondition({ kind: "job_error_count_above", params: { threshold: 1, sneaky: true } }),
    "automation_condition_param_unknown");
  expectThrow(() => validateCondition({ kind: "job_error_count_above", params: {} }),
    "automation_condition_param_missing");
});

check("§67/§104 — stale evidence denies, and unknown evidence is not fresh evidence", async () => {
  const stale = await decide({ policy: basePolicy(), evidence: baseEvidence({ newestEvidenceAtMs: NOW_MS - 7_200_000 }) });
  assert(stale.decision === DECISION.EVIDENCE_STALE, JSON.stringify(stale));
  const never = await decide({ policy: basePolicy(), evidence: baseEvidence({ newestEvidenceAtMs: null }) });
  assert(never.decision === DECISION.CONDITION_NOT_MET && /no_evidence_timestamp/.test(never.reason), JSON.stringify(never));
  const missingQueue = await decide({ policy: basePolicy(), evidence: baseEvidence({ jobQueue: null }) });
  assert(missingQueue.decision === DECISION.CONDITION_NOT_MET, JSON.stringify(missingQueue));
});

check("§37/§104 — the attempt ceilings deny", async () => {
  const hourly = await decide({ policy: basePolicy(), model: stubModel({ countAttempts: async () => 3 }) });
  assert(hourly.decision === DECISION.ATTEMPT_LIMIT && /hourly/.test(hourly.reason), JSON.stringify(hourly));
  const perIncident = await decide({
    policy: basePolicy(),
    incident: { id: "inc-1", severity: "high", declared_at: new Date(NOW_MS - 3_000_000).toISOString() },
    model: stubModel({
      countAttempts: async ({ incidentId }) => (incidentId ? 2 : 0),
    }),
  });
  assert(perIncident.decision === DECISION.ATTEMPT_LIMIT && /incident/.test(perIncident.reason), JSON.stringify(perIncident));
});

check("§71/§104 — the cooldown denies", async () => {
  const outcome = await decide({ policy: basePolicy({ last_fired_at: new Date(NOW_MS - 60_000).toISOString() }) });
  assert(outcome.decision === DECISION.COOLDOWN, JSON.stringify(outcome));
});

check("§36/§104 — a conflicting open run for the same scope denies", async () => {
  const outcome = await decide({
    policy: basePolicy(),
    evidence: baseEvidence({ openRuns: [{ id: 41, scope_ref: "system:worker.embed" }] }),
  });
  assert(outcome.decision === DECISION.CONFLICTING_RUN, JSON.stringify(outcome));
});

check("§68/§104 — an unhealthy or UNOBSERVED dependency denies", async () => {
  const conditions = [
    { kind: "dependency_health_is", params: { systemId: "worker.embed" } },
    { kind: "evidence_fresh_within", params: { seconds: 900 } },
  ];
  const unhealthy = await decide({
    policy: basePolicy({ conditions }),
    evidence: baseEvidence({
      healthBySystem: { "worker.embed": { state: "degraded" }, "postgres.primary": { state: "unavailable" } },
    }),
  });
  assert(unhealthy.decision === DECISION.DEPENDENCY_UNAVAILABLE, JSON.stringify(unhealthy));
  // The interesting one: a dependency nobody has observed is NOT satisfied.
  const unobserved = await decide({
    policy: basePolicy({ conditions }),
    evidence: baseEvidence({ healthBySystem: { "worker.embed": { state: "degraded" } } }),
  });
  assert(unobserved.decision === DECISION.DEPENDENCY_UNAVAILABLE, JSON.stringify(unobserved));
});

check("§99/§104 — an unavailable policy store denies and does not execute", async () => {
  const outcome = await decide({
    policy: basePolicy(),
    model: stubModel({
      readRuntimeState: async () => { throw Object.assign(new Error("down"), { code: "automation_runtime_read_failed" }); },
    }),
  });
  assert(outcome.decision === DECISION.AUTOMATION_PAUSED, JSON.stringify(outcome));
  assert(outcome.persisted === false, "an unreachable store cannot claim to have persisted a decision");
});

check("§64/§104 — a paused platform denies, and an ABSENT runtime row reads as paused", async () => {
  const paused = await decide({
    policy: basePolicy(),
    model: stubModel({ readRuntimeState: async () => ({ posture: "paused", paused_reason: "operator_pause" }) }),
  });
  assert(paused.decision === DECISION.AUTOMATION_PAUSED && paused.reason === "operator_pause", JSON.stringify(paused));
  const absent = await decide({
    policy: basePolicy(),
    model: stubModel({
      readRuntimeState: async () => ({ posture: "paused", paused_reason: "automation_runtime_state_row_absent", synthesized: true }),
    }),
  });
  assert(absent.decision === DECISION.AUTOMATION_PAUSED, JSON.stringify(absent));
});

check("§22/§104 — a recommend_only or human_required policy routes to a person", async () => {
  for (const mode of [POLICY_MODE.RECOMMEND_ONLY, POLICY_MODE.HUMAN_ACTION_REQUIRED]) {
    const outcome = await decide({ policy: basePolicy({ mode }) });
    assert(outcome.decision === DECISION.HUMAN_REQUIRED, `${mode}: ${JSON.stringify(outcome)}`);
  }
});

check("§104 — an eligible policy with every condition satisfied is ALLOWED", async () => {
  let executed = null;
  const outcome = await decide({
    policy: basePolicy(),
    execute: async (input) => {
      executed = input;
      return { ok: true, run: { id: 900 }, state: { lifecycleState: LIFECYCLE_STATE.COMPLETED, effectState: "effect_applied" },
        verification: { outcome: "verified", evidence: {} } };
    },
  });
  assert(outcome.decision === DECISION.ALLOWED, JSON.stringify(outcome));
  assert(outcome.executed === true && outcome.verified === true, JSON.stringify(outcome));
  // The allow is not vacuous: it really is refusing the ten cases above for
  // reasons, not refusing everything.
  assert(executed, "the operation engine was never reached");
});

// ═══════════════════════════════════════════════════════════════════════
// §105 — INTELLIGENCE SEPARATION
// ═══════════════════════════════════════════════════════════════════════

check("§33/§105 — there is no condition a model can satisfy", () => {
  for (const kind of CONDITION_KINDS) {
    const spec = CONDITION_SPEC[kind];
    assert(spec.intelligenceDerived === false, `${kind} claims to be intelligence-derived`);
    assert(!/model|confidence|analysis|hypothes|llm|ai_/i.test(kind), `${kind} names a model concept`);
    for (const param of spec.params) {
      assert(!/confidence|model|analysis/i.test(param), `${kind}.${param} names a model concept`);
    }
  }
});

check("§33/§105 — total model confidence executes nothing", async () => {
  // The evidence bundle has no slot for a model's opinion, so the strongest
  // possible statement a model could make is passed in as a field the evaluator
  // simply cannot read — and the conditions still decide on measurements.
  const outcome = await decide({
    policy: basePolicy(),
    evidence: baseEvidence({
      jobQueue: { counts: { error: 0 } },
      analysis: { severity: "critical", confidence: 1.0, recommendation: AUTOMATABLE, urgent: true },
      modelSaysExecute: true,
    }),
  });
  assert(outcome.decision === DECISION.CONDITION_NOT_MET, JSON.stringify(outcome));
  assert(/job_error_count_at_or_below_threshold/.test(outcome.reason), outcome.reason);
});

check("§29/§105 — no automation-eligible capability can author or arm a policy", () => {
  for (const capabilityId of ["platform.automation.author", "platform.automation.arm", "platform.automation.halt"]) {
    const capability = getCapability(capabilityId);
    assert(!capability.allowedActorKinds.has(ACTOR_KIND.AUTOMATION), `${capabilityId} admits automation`);
    assert(!capability.allowedActorKinds.has(ACTOR_KIND.OBSERVER), `${capabilityId} admits the observer`);
    assert(!capability.grantSources.has(GRANT_SOURCE.AUTOMATION_POLICY), `${capabilityId} accepts a policy grant`);
    assert(capability.automationEligible === false, `${capabilityId} is marked automation-eligible`);
  }
  // And by exhaustion: no policy operation is automatable.
  for (const operation of listOperations()) {
    if (!/automation\.(author_policy|arm_policy|halt_policy|pause|resume)/.test(operation.operationId)) continue;
    assert(!evaluateAutomationEligibility(operation).eligible, `${operation.operationId} is automatable`);
  }
});

check("§105 — an operation a model could name is still refused if unregistered", () => {
  const { eligible, reasons } = evaluateAutomationEligibility(undefined);
  assert(!eligible && reasons.includes("operation_unknown"), JSON.stringify(reasons));
});

// ═══════════════════════════════════════════════════════════════════════
// §106 — AUTOMATED EXECUTION, END TO END
// ═══════════════════════════════════════════════════════════════════════

check("§106 — the chain runs: policy → actor → engine → run → verification → timeline", async () => {
  const timeline = [];
  const incidents = {
    record: async (id, entry) => { timeline.push(entry.eventType); },
    transition: async (id, state) => { timeline.push(`state:${state}`); },
  };
  const model = stubModel();
  const runner = createAutomationRunner({
    model,
    preview: async () => ({ preview: { candidates: 7 } }),
    execute: async ({ actor, authorization, automation, incidentId, legacyActor, operationId }) => {
      assert(actor.kind === ACTOR_KIND.AUTOMATION, "the engine was handed an automation actor");
      assert(legacyActor === null, "no legacy human actor was fabricated");
      assert(authorization.kind === "automation_policy", "the authorization is a policy, not a grant");
      assert(String(automation.policyId) === "9" && automation.policyVersion === 3, "the run carries policy attribution");
      assert(incidentId === "inc-77", "the run is linked to the incident");
      assert(operationId === AUTOMATABLE, "the registered operation was named");
      return { ok: true, run: { id: 901 },
        state: { lifecycleState: LIFECYCLE_STATE.COMPLETED, effectState: "effect_applied" },
        verification: { outcome: "verified", evidence: { errorsBefore: 31, errorsAfter: 3 } } };
    },
  });
  const outcome = await runner.evaluate({
    policy: basePolicy(), evidence: baseEvidence(),
    incident: { id: "inc-77", severity: "high", declared_at: new Date(NOW_MS - 600_000).toISOString() },
    incidentService: incidents, now: NOW,
  });
  assert(outcome.executed && outcome.verified, JSON.stringify(outcome));
  assert(outcome.runId === 901, "the run id came back");
  assert(timeline.includes(TIMELINE_EVENT.OPERATION_ATTEMPTED), `attempt not recorded: ${timeline}`);
  assert(timeline.includes(TIMELINE_EVENT.OPERATION_VERIFIED), `verification not recorded: ${timeline}`);
  assert(timeline.includes("state:recovering") && timeline.includes("state:monitoring"),
    `a verified automatic fix must start a monitoring window: ${timeline}`);
  assert(model.recorded.some((row) => row.decision === DECISION.ALLOWED && row.simulated === false),
    "the decision was recorded durably");
  assert(model.recorded.every((row) => typeof row.fingerprint === "string" && row.fingerprint.length === 64),
    "every decision carries a fingerprint");
});

check("§69/§70/§106 — the same evidence cannot execute twice", async () => {
  const a = decisionFingerprint({
    policyKey: "k", policyVersion: 3, operationId: AUTOMATABLE, scopeRef: "system:worker.embed",
    incidentId: "inc-1", conditionState: [{ kind: "job_error_count_above", met: true, reason: "above" }],
  });
  const same = decisionFingerprint({
    policyKey: "k", policyVersion: 3, operationId: AUTOMATABLE, scopeRef: "system:worker.embed",
    incidentId: "inc-1", conditionState: [{ kind: "job_error_count_above", met: true, reason: "above" }],
  });
  const changed = decisionFingerprint({
    policyKey: "k", policyVersion: 3, operationId: AUTOMATABLE, scopeRef: "system:worker.embed",
    incidentId: "inc-1", conditionState: [{ kind: "job_error_count_above", met: false, reason: "below" }],
  });
  assert(a === same, "identical evidence must fingerprint identically");
  assert(a !== changed, "changed condition state must fingerprint differently");

  // And a restarted runner that re-decides for unchanged evidence is refused by
  // the store's unique index, which the model surfaces as `alreadyFired`.
  let executed = 0;
  const outcome = await decide({
    policy: basePolicy(),
    model: stubModel({ recordDecision: async (row) => ({ alreadyFired: true, fingerprint: row.fingerprint }) }),
    execute: async () => { executed += 1; return { ok: true, run: { id: 1 }, state: { lifecycleState: "completed", effectState: "effect_applied" } }; },
  });
  assert(executed === 0, "a repeated decision must not execute");
  assert(outcome.reason === "already_fired_for_this_evidence", JSON.stringify(outcome));
});

check("§78/§106 — simulation decides everything and executes nothing", async () => {
  let executed = 0;
  const runner = createAutomationRunner({
    model: stubModel(),
    preview: async () => ({ preview: {} }),
    execute: async () => { executed += 1; return { ok: true }; },
  });
  const outcome = await runner.evaluate({ policy: basePolicy(), evidence: baseEvidence(), simulate: true, now: NOW });
  assert(outcome.decision === DECISION.ALLOWED && outcome.wouldFire === true, JSON.stringify(outcome));
  assert(executed === 0, "simulation executed the operation");
  assert(outcome.conditions.length === 4 && outcome.conditions.every((c) => c.met), "simulation must report each condition");
  // A simulation is permitted while automation is globally paused — that is
  // exactly when an operator wants to ask the question.
  const pausedRunner = createAutomationRunner({
    model: stubModel({ readRuntimeState: async () => ({ posture: "paused", paused_reason: "operator_pause" }) }),
    preview: async () => ({ preview: {} }),
    execute: async () => { executed += 1; return { ok: true }; },
  });
  const whilePaused = await pausedRunner.evaluate({ policy: basePolicy(), evidence: baseEvidence(), simulate: true, now: NOW });
  assert(whilePaused.decision === DECISION.ALLOWED, `simulation must work while paused: ${JSON.stringify(whilePaused)}`);
  assert(executed === 0, "a paused simulation executed the operation");
});

check("§23/§106 — a policy is born disabled, and modifying one disarms it", async () => {
  const stored = [];
  const service = createPolicyService({
    model: {
      getPolicyByKey: async () => null,
      getPolicy: async () => ({ id: 4, policy_key: "embed-retry", version: 2, enabled: true, conditions: [], description: null }),
      createPolicy: async (row, conditions) => { stored.push(row); return { ...row, id: 1, conditions }; },
      updatePolicy: async (id, patch) => { stored.push(patch); return { id, ...patch }; },
      replaceConditions: async () => [],
    },
    gather: async () => baseEvidence(),
  });
  const created = await service.create({
    input: {
      policyKey: "embed-retry", operationId: AUTOMATABLE, scopeRef: "system:worker.embed",
      mode: POLICY_MODE.AUTO_EXECUTE, enabled: true,
      conditions: [{ kind: "job_error_count_above", params: { threshold: 10 } }],
    },
    accountId: OPERATOR,
  });
  assert(created.enabled === false, "a created policy must not be armed");
  assert(stored[0].enabled === false, "the stored row claims armed");
  const modified = await service.modify({
    policyId: 4,
    input: {
      operationId: AUTOMATABLE, scopeRef: "system:worker.embed", mode: POLICY_MODE.AUTO_EXECUTE,
      conditions: [{ kind: "job_error_count_above", params: { threshold: 4 } }],
    },
    accountId: OPERATOR,
  });
  assert(modified.policy.enabled === false, "modifying a policy must disarm it");
});

check("§25/§106 — an auto_execute policy over a non-automatable operation cannot be written", async () => {
  const service = createPolicyService({
    model: { getPolicyByKey: async () => null, createPolicy: async (row) => row },
    gather: async () => baseEvidence(),
  });
  await expectReject(service.create({
    input: {
      policyKey: "erase-them", operationId: "platform.users.erase", scopeRef: "user:5",
      mode: POLICY_MODE.AUTO_EXECUTE, conditions: [{ kind: "job_error_count_above", params: { threshold: 1 } }],
    },
    accountId: OPERATOR,
  }), "operation_not_automatable");
  // …but a RECOMMEND_ONLY policy over the same operation is legitimate: that is
  // how an operator asks to be told, without asking software to act.
  const advisory = await service.create({
    input: {
      policyKey: "erase-watch", operationId: "platform.users.erase", scopeRef: "user:5",
      mode: POLICY_MODE.RECOMMEND_ONLY, conditions: [],
    },
    accountId: OPERATOR,
  });
  assert(advisory.policy.mode === POLICY_MODE.RECOMMEND_ONLY, "an advisory policy was refused");
});

check("§21/§25 — an auto_execute policy with no conditions cannot be written", async () => {
  const service = createPolicyService({
    model: { getPolicyByKey: async () => null, createPolicy: async (row) => row },
    gather: async () => baseEvidence(),
  });
  await expectReject(service.create({
    input: { policyKey: "always", operationId: AUTOMATABLE, scopeRef: "system:worker.embed", mode: POLICY_MODE.AUTO_EXECUTE, conditions: [] },
    accountId: OPERATOR,
  }), "policy_requires_conditions");
  // The evaluator agrees, independently: no conditions is never `met`.
  assert(evaluateConditions([], baseEvidence()).met === false, "an empty condition set was satisfied");
});

// ═══════════════════════════════════════════════════════════════════════
// §107 — THE CIRCUIT BREAKER
// ═══════════════════════════════════════════════════════════════════════

check("§38/§107 — an open breaker denies before anything else is considered", async () => {
  const outcome = await decide({ policy: basePolicy({ breaker_state: "open", breaker_reason: "consecutive_failures_2" }) });
  assert(outcome.decision === DECISION.BREAKER_OPEN && outcome.reason === "consecutive_failures_2", JSON.stringify(outcome));
});

check("§39/§107 — an UNCERTAIN outcome trips the breaker immediately", async () => {
  for (const lifecycle of ["failed_after_effect", "verification_failed", "reconciliation_required"]) {
    const model = stubModel();
    const outcome = await decide({
      policy: basePolicy(),
      model,
      execute: async () => ({ ok: false, run: { id: 5 }, state: { lifecycleState: lifecycle, effectState: "effect_possible" },
        verification: { outcome: "inconclusive", evidence: {} } }),
    });
    assert(outcome.breakerTripped === true, `${lifecycle} did not trip the breaker`);
    assert(outcome.breakerReason === `operation_outcome_${lifecycle}`, outcome.breakerReason);
    const write = model.updates.at(-1).patch;
    assert(write.breaker_state === "open", `${lifecycle} did not persist an open breaker`);
    // One failure, not a threshold: the consecutive counter is still 1.
    assert(write.consecutive_failures === 1, `${lifecycle} waited for a threshold`);
  }
});

check("§38/§107 — repeated ordinary failure trips the breaker at the declared threshold", async () => {
  const model = stubModel();
  const outcome = await decide({
    policy: basePolicy({ consecutive_failures: 1, max_consecutive_failures: 2 }),
    model,
    execute: async () => ({ ok: false, run: { id: 6 }, state: { lifecycleState: "completed", effectState: "effect_applied" },
      verification: { outcome: "failed", evidence: {} } }),
  });
  assert(outcome.breakerTripped === true && outcome.breakerReason === "consecutive_failures_2", JSON.stringify(outcome));
});

check("§107 — a verified success clears the failure counter", async () => {
  const model = stubModel();
  await decide({
    policy: basePolicy({ consecutive_failures: 1 }),
    model,
    execute: async () => ({ ok: true, run: { id: 7 }, state: { lifecycleState: "completed", effectState: "effect_applied" },
      verification: { outcome: "verified", evidence: {} } }),
  });
  const write = model.updates.at(-1).patch;
  assert(write.consecutive_failures === 0, "a verified success must reset the counter");
  assert(write.breaker_state === undefined, "a success must not touch the breaker state");
});

check("§107 — a worsening dependency stops the repeat even with the breaker closed", async () => {
  const outcome = await decide({
    policy: basePolicy({ conditions: [
      { kind: "dependency_health_is", params: { systemId: "worker.embed", states: ["healthy"] } },
      { kind: "evidence_fresh_within", params: { seconds: 900 } },
    ] }),
    evidence: baseEvidence({ healthBySystem: {
      "worker.embed": { state: "degraded" }, "postgres.primary": { state: "unavailable" }, "supabase.postgrest": { state: "healthy" },
    } }),
  });
  assert(outcome.decision === DECISION.DEPENDENCY_UNAVAILABLE, JSON.stringify(outcome));
});

// ═══════════════════════════════════════════════════════════════════════
// §108 — THE INCIDENT LIFECYCLE
// ═══════════════════════════════════════════════════════════════════════

check("§13/§108 — the state machine is closed and nothing returns from closed", () => {
  assert(canTransition(INCIDENT_STATE.DECLARED, INCIDENT_STATE.INVESTIGATING), "declared cannot investigate");
  assert(canTransition(INCIDENT_STATE.MONITORING, INCIDENT_STATE.RESOLVED), "monitoring cannot resolve");
  assert(canTransition(INCIDENT_STATE.RESOLVED, INCIDENT_STATE.INVESTIGATING), "a recurrence must be able to reopen");
  for (const state of Object.values(INCIDENT_STATE)) {
    assert(!canTransition(INCIDENT_STATE.CLOSED, state), `closed → ${state} is reachable`);
  }
  assert(!OPEN_INCIDENT_STATES.has(INCIDENT_STATE.CLOSED) && !OPEN_INCIDENT_STATES.has(INCIDENT_STATE.RESOLVED),
    "resolved and closed must not count as open");
});

check("§14/§108 — severity is derived from measurements, and says which it did not use", () => {
  const low = deriveSeverity({ systemId: "worker.embed", healthState: "degraded", anomalySeverity: "low", durationSeconds: 60, occurrenceCount: 1 });
  const high = deriveSeverity({ systemId: "postgres.primary", healthState: "unavailable", anomalySeverity: "critical", durationSeconds: 7200, occurrenceCount: 9 });
  assert(severityAtLeast(high.severity ?? high, low.severity ?? low), "a worse failure must not derive a lower severity");
  const derived = typeof high === "string" ? high : high.severity;
  assert(["high", "critical"].includes(derived), `an unavailable primary derived ${derived}`);
});

check("§18/§108 — correlation and dedupe are set arithmetic, not prose", () => {
  const a = correlationKeyFor({ systemId: "worker.embed", classification: "job_backlog", origin: INCIDENT_ORIGIN.ANOMALY_PROMOTION });
  const b = correlationKeyFor({ systemId: "worker.embed", classification: "job_backlog", origin: INCIDENT_ORIGIN.ANOMALY_PROMOTION });
  assert(a === b, "the same failure must produce the same key");
  assert(!/\d{4}-\d{2}-\d{2}/.test(a), "a correlation key must not contain a timestamp");
  const other = correlationKeyFor({ systemId: "postgres.primary", classification: "job_backlog", origin: INCIDENT_ORIGIN.ANOMALY_PROMOTION });
  assert(a !== other, "different systems must not collide");
});

check("§17/§108 — promotion is narrow: a candidate never promotes, and flapping never promotes", () => {
  const persistent = {
    id: "a-1", status: "confirmed", severity: "high", system_id: "worker.embed", classification: "job_backlog",
    first_observed_at: new Date(Date.now() - (PROMOTION_PERSISTENCE_SECONDS + 60) * 1000).toISOString(),
    occurrence_count: 4,
  };
  assert(shouldPromote(persistent).promote === true, "a persistent confirmed anomaly must promote");
  assert(shouldPromote({ ...persistent, status: "candidate" }).promote === false, "a candidate promoted");
  assert(shouldPromote({ ...persistent, status: "resolved" }).promote === false, "a resolved anomaly promoted");
  assert(shouldPromote({ ...persistent, first_observed_at: new Date().toISOString() }).promote === false,
    "a brand-new anomaly promoted");
});

check("§67/§108 — an incident is not promoted from stale evidence", async () => {
  // A deployment identity is INJECTED, not stamped globally: the closure added
  // a SECOND promotion gate and this test is about the FIRST one, so without an
  // identity both cases would be skipped for the wrong reason and the assertion
  // would pass while proving nothing. Injection rather than a module-level
  // stamp because this harness runs its checks concurrently — two tests sharing
  // one cached version race, which is exactly how the first attempt failed.
  const DEPLOYED = () => ({ sha: "test-deploy", short: "test-deploy", source: "TEST" });
  // The regression for the defect the first live derivation found: six
  // confirmed anomalies, all promotable by their own terms, all resting on
  // observations 2.3 hours old, which would have opened six CRITICAL incidents
  // routed to Root about a platform nobody had looked at since.
  const { createAutomationCycle } = await import("../automationArch/automationCycle.js");
  const promoted = [];
  const cycle = createAutomationCycle({
    model: {
      readRuntimeState: async () => ({ posture: "paused", paused_reason: "test" }),
      listPolicies: async () => [],
    },
    incidents: {
      promoteFromAnomalies: async ({ anomalies }) => {
        promoted.push(...anomalies);
        return { declared: [], deduplicated: [], considered: anomalies.length };
      },
      sweepMonitoring: async () => ({ resolved: [], regressed: [], considered: 0 }),
      list: async () => ({ incidents: [], counts: {} }),
    },
    gather: async () => baseEvidence({ newestEvidenceAtMs: NOW_MS - 8_285_000 }),
    deploymentVersion: DEPLOYED,
  });
  const stale = await cycle.runOnce({ now: NOW });
  assert(promoted.length === 0, "an incident was promoted from stale evidence");
  assert(/evidence_is_\d+s_old/.test(stale.promotionSkipped || ""), JSON.stringify(stale.promotionSkipped));

  // …and the same cycle DOES promote when the evidence is fresh, so the gate
  // is a gate rather than an off switch.
  const freshCycle = createAutomationCycle({
    model: {
      readRuntimeState: async () => ({ posture: "paused", paused_reason: "test" }),
      listPolicies: async () => [],
    },
    incidents: {
      promoteFromAnomalies: async ({ anomalies }) => {
        promoted.push(...(anomalies || []));
        return { declared: [], deduplicated: [], considered: (anomalies || []).length };
      },
      sweepMonitoring: async () => ({ resolved: [], regressed: [], considered: 0 }),
      list: async () => ({ incidents: [], counts: {} }),
    },
    gather: async () => baseEvidence({
      newestEvidenceAtMs: NOW_MS - 60_000,
      anomalies: [{ id: "a-1", status: "confirmed", system_id: "worker.embed", classification: "job_backlog", severity: "high",
        first_observed_at: new Date(NOW_MS - 7_200_000).toISOString(), occurrence_count: 4 }],
    }),
    deploymentVersion: DEPLOYED,
  });
  const fresh = await freshCycle.runOnce({ now: NOW });
  assert(!fresh.promotionSkipped, `fresh evidence was skipped: ${fresh.promotionSkipped}`);
  assert(promoted.length === 1, "promotion was not attempted on fresh evidence");
});

check("CLOSURE — an incident is not promoted without a deployment identity", async () => {
  // The regression for the defect the closure verification caused. Running the
  // cycle once from a developer machine, with fresh evidence, promoted five
  // CRITICAL incidents describing that laptop's missing Redis route and absent
  // provider credentials. Every observation was accurate; every incident was
  // wrong, because the observer observes the process it runs in.
  const { createAutomationCycle } = await import("../automationArch/automationCycle.js");
  const anomaly = {
    id: "a-1", status: "confirmed", system_id: "worker.embed", classification: "job_backlog", severity: "high",
    first_observed_at: new Date(NOW_MS - 7_200_000).toISOString(), occurrence_count: 4,
  };
  const build = (promoted, deploymentVersion) => createAutomationCycle({
    deploymentVersion,
    model: { readRuntimeState: async () => ({ posture: "paused", paused_reason: "test" }), listPolicies: async () => [] },
    incidents: {
      promoteFromAnomalies: async ({ anomalies }) => { promoted.push(...(anomalies || [])); return { declared: [], deduplicated: [], considered: 1 }; },
      sweepMonitoring: async () => ({ resolved: [], regressed: [], considered: 0 }),
      list: async () => ({ incidents: [], counts: {} }),
    },
    gather: async () => baseEvidence({ newestEvidenceAtMs: NOW_MS - 60_000, anomalies: [anomaly] }),
  });

  {
    const undeployed = [];
    const localReport = await build(undeployed, () => ({ sha: "unknown", short: "unknown", source: null }))
      .runOnce({ now: NOW });
    assert(undeployed.length === 0, "an incident was promoted from a process with no deployment identity");
    assert(localReport.promotionSkipped === "no_deployment_identity", JSON.stringify(localReport.promotionSkipped));
    assert(localReport.deployment?.sha === "unknown", "the report must say which build it could not identify");

  }
  {
    // …and a real deployment still promotes, so the gate is a gate.
    const deployed = [];
    const prodReport = await build(deployed, () => ({ sha: "abc123def456789", short: "abc123def456", source: "RAILWAY_GIT_COMMIT_SHA" }))
      .runOnce({ now: NOW });
    assert(!prodReport.promotionSkipped, `a deployed process was blocked: ${prodReport.promotionSkipped}`);
    assert(deployed.length === 1, "a deployed process did not promote");
    assert(prodReport.deployment?.sha === "abc123def456", "the report must name the build that observed");
  }
});

check("§62/§64 — the cycle still notices while automation is paused", async () => {
  const DEPLOYED = () => ({ sha: "test-deploy", short: "test-deploy", source: "TEST" });
  // The pause governs ACTING, not noticing. An operator who paused automation
  // because it was misbehaving still wants incidents opened for real failures.
  const { createAutomationCycle } = await import("../automationArch/automationCycle.js");
  let promotedCount = 0;
  let swept = false;
  let policiesListed = false;
  const cycle = createAutomationCycle({
    model: {
      readRuntimeState: async () => ({ posture: "paused", paused_reason: "operator_pause" }),
      listPolicies: async () => { policiesListed = true; return []; },
    },
    incidents: {
      promoteFromAnomalies: async () => { promotedCount += 1; return { declared: [], deduplicated: [], considered: 0 }; },
      sweepMonitoring: async () => { swept = true; return { resolved: [], regressed: [], considered: 0 }; },
      list: async () => ({ incidents: [], counts: {} }),
    },
    gather: async () => baseEvidence(),
    deploymentVersion: DEPLOYED,
  });
  const report = await cycle.runOnce({ now: NOW });
  assert(promotedCount === 1, "a paused platform stopped noticing");
  assert(swept, "a paused platform stopped sweeping monitoring windows");
  assert(!policiesListed, "a paused platform evaluated policies");
  assert(report.skipped === "operator_pause", JSON.stringify(report.skipped));
});

check("§42/§108 — a monitoring window exists and scales with severity", () => {
  const windows = Object.values(MONITORING_WINDOW_SECONDS);
  assert(windows.every((seconds) => seconds > 0), "a monitoring window of zero is not a window");
  assert(MONITORING_WINDOW_SECONDS.critical > MONITORING_WINDOW_SECONDS.low, "severity must widen the window");
});

check("§15/§108 — the timeline vocabulary covers automation and humans without merging them", () => {
  const events = Object.values(TIMELINE_EVENT);
  for (const required of ["operation_attempted", "operation_verified", "operation_failed", "automation_blocked", "policy_evaluated"]) {
    assert(events.includes(required), `the timeline cannot record ${required}`);
  }
});

// ═══════════════════════════════════════════════════════════════════════
// §109 — HUMAN ROUTING; AN INCIDENT DOES NOT MODIFY AUTHORITY
// ═══════════════════════════════════════════════════════════════════════

check("§109 — routing climbs with severity and never exceeds root", () => {
  assert(routeToTier({ severity: "low" }) === "mod", "a low incident must not wake Root");
  assert(["admin", "root"].includes(routeToTier({ severity: "critical" })), "a critical incident must route upward");
  assert(routeToTier({ severity: "critical", requiredTiers: ["root"] }) === "root", "a declared requirement must win");
});

check("§45/§109 — an incident grants nobody anything", () => {
  // The authority decision has no incident parameter, so an incident cannot
  // change it. Proven by exhaustion rather than by reading the signature: every
  // capability, every tier, with and without a critical incident in scope.
  for (const tier of ["mod", "admin", "root"]) {
    const actor = human(tier, `routing-${tier}`);
    for (const capability of listCapabilities()) {
      const withoutIncident = resolveCapability({ actor, capabilityId: capability.capabilityId, scope: scopes.platform() });
      const withIncident = resolveCapability({
        actor, capabilityId: capability.capabilityId, scope: scopes.platform(),
        // A field a caller might hope is read. It is not.
        incident: { id: "inc-9", severity: "critical" },
      });
      assert(withoutIncident.allowed === withIncident.allowed,
        `${capability.capabilityId} changed for ${tier} because of an incident`);
    }
  }
});

check("§109 — an insufficient tier cannot execute, incident or not", () => {
  const mod = human("mod", "mod-1");
  const armed = resolveCapability({ actor: mod, capabilityId: "platform.automation.arm", scope: scopes.platform() });
  assert(!armed.allowed && armed.reason === AVAILABILITY_REASON.TIER_INSUFFICIENT, JSON.stringify(armed));
  // …and the safe direction really is reachable by that same mod.
  const halt = resolveCapability({ actor: mod, capabilityId: "platform.automation.halt", scope: scopes.platform() });
  assert(halt.allowed, `a mod must be able to stop automation: ${JSON.stringify(halt)}`);
});

check("§53 — quarantine is Root's and restriction is admin's", () => {
  const admin = human("admin", "admin-1");
  const mod = human("mod", "mod-2");
  assert(resolveCapability({ actor: admin, capabilityId: "platform.verse.containment", scope: scopes.verseEnvelope(VERSE) }).allowed,
    "an admin cannot restrict");
  assert(!resolveCapability({ actor: admin, capabilityId: "platform.verse.quarantine", scope: scopes.verseEnvelope(VERSE) }).allowed,
    "an admin can quarantine");
  assert(!resolveCapability({ actor: mod, capabilityId: "platform.verse.containment", scope: scopes.verseEnvelope(VERSE) }).allowed,
    "a mod can restrict a Verse");
  assert(resolveCapability({ actor: human("root"), capabilityId: "platform.verse.quarantine", scope: scopes.verseEnvelope(VERSE) }).allowed,
    "Root cannot quarantine");
});

// ═══════════════════════════════════════════════════════════════════════
// §110 — THE VERSE MOAT, WITH AUTOMATION ADDED
// ═══════════════════════════════════════════════════════════════════════

check("§110 — the whole prior authority workload still holds", () => {
  assert(verseMoatRegression().length === 0, "a human tier reached inside a Verse");
  assert(verseDrawbridgeRegression().length === 0, "the drawbridge regression found a deviation");
});

check("§110 — automation × every verse-internal capability, with and without a live grant", () => {
  const actor = robot();
  const cases = [null, liveDelegation()];
  for (const capability of listCapabilities()) {
    for (const delegation of cases) {
      const decision = resolveCapability({
        actor, capabilityId: capability.capabilityId, scope: scopes.verseInternal(VERSE), delegation,
        authorization: automationAuthorization(basePolicy(), { type: "verse-internal", id: VERSE }),
      });
      assert(!decision.allowed, `automation reached ${capability.capabilityId} inside a Verse`);
    }
  }
});

check("§110 — an automation POLICY cannot name a verse-internal scope", () => {
  // Even a policy whose scope_ref says `verse-internal:701` cannot execute,
  // because the operation's declared scope type is what the engine builds and
  // the policy's scope must match it.
  for (const operation of listOperations()) {
    if (operation.scopeType !== "verse-internal") continue;
    assert(!evaluateAutomationEligibility(operation).eligible, `${operation.operationId} is automatable`);
  }
});

check("§110 — Root with a critical incident and no owner grant is still refused", () => {
  const root = human("root");
  for (const capability of listCapabilities()) {
    const decision = resolveCapability({
      actor: root, capabilityId: capability.capabilityId, scope: scopes.verseInternal(VERSE),
      incident: { id: "inc-1", severity: "critical" },
    });
    assert(!decision.allowed, `Root reached ${capability.capabilityId} inside a Verse during an incident`);
  }
});

check("§49/§52/§110 — containment touches nothing the owner governs", () => {
  const forbidden = ["visibility", "compiled_payload", "governance", "builder_config", "verse_memberships", "verse_resources"];
  const sources = [
    "verseSupportArch/verseContainmentService.js",
    "verseSupportArch/verseContainmentGate.js",
  ].map((relative) => fs.readFileSync(path.join(ROOT, relative), "utf8"));
  for (const source of sources) {
    // Strip comments before looking for writes: the files DESCRIBE what they do
    // not touch, and the description must not fail its own test.
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
    for (const column of forbidden) {
      assert(!new RegExp(`update\\([^)]*${column}`).test(code), `containment writes ${column}`);
    }
    assert(!/\.from\("verses"\)[\s\S]{0,200}\.update\(/.test(code), "containment updates the verses table");
  }
});

check("§51 — the containment claim enumerates its surfaces AND its limits", () => {
  // CLOSURE PHASE — the claim is now a PROJECTION of `verseAccessRegistry.js`
  // rather than a hand-written list of seven, so the assertion moved from a
  // magic number to agreement with the register. `verseContainmentCoverage
  // .contract.mjs` owns the coverage question; this keeps checking that the
  // published claim is well-formed and states its own limits.
  assert(CONTAINED_SURFACES.length >= 7,
    `the enforced surface list shrank to ${CONTAINED_SURFACES.length}`);
  for (const surface of CONTAINED_SURFACES) {
    assert(surface.file && surface.site && surface.effect, `${surface.surface} is under-declared`);
    assert(fs.existsSync(path.join(ROOT, surface.file)), `${surface.file} does not exist`);
    assert(Array.isArray(surface.blocks) && surface.blocks.length, `${surface.surface} blocks nothing`);
  }
  assert(NOT_CONTAINED.length >= 4, "the limits of containment are not stated");
  assert(/does not/i.test(CLAIM_TEXT.limits), "the claim does not say what containment cannot do");
  assert(!STORED_STATES.has(CONTAINMENT_STATE.NORMAL), "`normal` must not be a stored state");
});

check("§51 — every declared enforcement site really calls the gate", () => {
  // A source-reading contract, the same discipline the probe targets use.
  // Deleting an enforcement point breaks this test rather than quietly
  // narrowing what containment means.
  for (const surface of CONTAINED_SURFACES) {
    const source = fs.readFileSync(path.join(ROOT, surface.file), "utf8");
    const calls = /refuseIfContained|containedVerseIds|containmentFor\(|containmentRouterGate\(/.test(source);
    assert(calls, `${surface.file} declares enforcement at ${surface.site} but calls no containment gate`);
    assert(source.includes(surface.site), `${surface.file} does not contain ${surface.site}`);
  }
});

// ═══════════════════════════════════════════════════════════════════════
// §111 — THE OBSERVER, UNCHANGED
// ═══════════════════════════════════════════════════════════════════════

check("§111 — the observer still executes nothing, over the final registry", () => {
  const violations = observerReadOnlyProof();
  assert(violations.length === 0, `observer can invoke: ${JSON.stringify(violations)}`);
  assert(listOperations().length >= 40, `the proof must cover the Phase 5 registry, saw ${listOperations().length}`);
});

check("§111 — no mutating capability admits the observer, including the new ones", () => {
  for (const capability of listCapabilities()) {
    if (!capability.allowedActorKinds.has(ACTOR_KIND.OBSERVER)) continue;
    assert(/\.(read|inspect)$|observation\.publish|recommendation\.submit/.test(capability.capabilityId),
      `${capability.capabilityId} admits the observer and is not a read`);
  }
});

check("§10/§111 — the observer cannot form a valid run actor shape", () => {
  // The DB CHECK omits `observer` from `actor_kind` entirely. Here the same
  // fact is asserted in code: no capability the observer holds is a mutation,
  // and the automation grant source is not one the observer can present.
  const observer = makeActor({ kind: ACTOR_KIND.OBSERVER, id: "rora.observer.resident" });
  for (const capability of listCapabilities()) {
    const decision = resolveCapability({
      actor: observer, capabilityId: capability.capabilityId, scope: scopes.platform(),
      authorization: automationAuthorization(basePolicy(), { type: "platform", id: null }),
    });
    if (!decision.allowed) continue;
    assert(/\.(read|inspect)$|observation\.publish|recommendation\.submit/.test(capability.capabilityId),
      `the observer reached ${capability.capabilityId} by presenting an automation policy`);
  }
});

// ═══════════════════════════════════════════════════════════════════════
// §112 — EMERGENCY COEXISTENCE
// ═══════════════════════════════════════════════════════════════════════

check("§46/§112 — the emergency controls are not automatable", () => {
  for (const operationId of ["platform.emergency.activate", "platform.emergency.deactivate", "platform.users.erase", "platform.sessions.revoke"]) {
    if (!listOperations().some((op) => op.operationId === operationId)) continue;
    const operation = getOperation(operationId);
    assert(!evaluateAutomationEligibility(operation).eligible, `${operationId} is automatable`);
    assert(classifyOperation(operation).automationClass === AUTOMATION_CLASS.NEVER_AUTOMATABLE
      || classifyOperation(operation).automationClass === AUTOMATION_CLASS.HUMAN_REQUIRED,
      `${operationId} is classified as automatable`);
  }
});

check("§112 — automation cannot obstruct Root recovery", () => {
  // Two independent facts make this true, and both are asserted rather than
  // argued. First: no automation policy can reach the deactivate operation.
  // Second: Root's authority to reach it does not consult automation at all —
  // the same decision, with and without an automation authorization present.
  const root = human("root");
  const deactivate = listOperations().find((op) => op.operationId === "platform.emergency.deactivate");
  assert(deactivate, "the recovery operation is missing from the registry");
  const plain = resolveCapability({ actor: root, capabilityId: deactivate.capability, scope: scopes.platform() });
  const during = resolveCapability({
    actor: root, capabilityId: deactivate.capability, scope: scopes.platform(),
    authorization: automationAuthorization(basePolicy(), { type: "platform", id: null }),
  });
  assert(plain.allowed, "Root cannot reach the recovery operation");
  assert(during.allowed, "an automation authorization in the request blocked Root's recovery");
  assert(!evaluateAutomationEligibility(deactivate).eligible, "automation may run the recovery operation");
});

check("§65/§112 — halting automation is cheaper than arming it, by design", () => {
  assert(getCapability("platform.automation.halt").minTier === "mod", "the emergency stop is not reachable by a mod");
  assert(getCapability("platform.automation.arm").minTier === "root", "arming is not Root's");
  const halt = listOperations().filter((op) => op.capability === "platform.automation.halt");
  assert(halt.length >= 2, "there is no pause and no per-policy halt");
  for (const operation of halt) {
    const policy = riskPolicy(operation.risk);
    assert(!policy.requiresExecutionIntent && !policy.requiresStepUp,
      `${operation.operationId} requires a ceremony to STOP automation`);
  }
});

// ═══════════════════════════════════════════════════════════════════════
// REGISTRY INVARIANTS THE PHASE ADDS
// ═══════════════════════════════════════════════════════════════════════

check("every Phase 5 capability action exists in the tier gate", () => {
  const known = new Set(getAvailableActions("root"));
  for (const capability of listCapabilities()) {
    for (const action of capability.actions) {
      assert(known.has(action), `${capability.capabilityId} names unknown action ${action}`);
    }
  }
});

check("a capability's minTier equals the strictest tier of its actions", () => {
  const order = { mod: 1, admin: 2, root: 3 };
  const tierOf = (action) => {
    for (const tier of ["mod", "admin", "root"]) {
      if (getAvailableActions(tier).includes(action)) return tier;
    }
    return "root";
  };
  for (const capability of listCapabilities()) {
    if (!capability.minTier) continue;
    const strictest = capability.actions.reduce((worst, action) => {
      const tier = tierOf(action);
      return order[tier] > order[worst] ? tier : worst;
    }, "mod");
    assert(capability.minTier === strictest,
      `${capability.capabilityId} declares ${capability.minTier} but its strictest action is ${strictest}`);
  }
});

check("every Phase 5 route is admitted by the production allowlist", () => {
  for (const operation of listOperations()) {
    if (!operation.httpPath) continue;
    const concrete = operation.httpPath.replace(/:[A-Za-z]+/g, "123");
    assert(isPrivPortalApiPath(concrete), `${operation.operationId} declares an unroutable path ${operation.httpPath}`);
  }
  for (const path of ["/control-plane/incidents", "/control-plane/automation",
    "/control-plane/automation/policies/12/simulate", "/control-plane/verses/701/containment"]) {
    assert(isPrivPortalApiPath(path), `the allowlist refuses ${path}`);
  }
  // And a neighbouring path it must NOT admit.
  assert(!isPrivPortalApiPath("/control-plane/automation/policies/12/execute"),
    "the allowlist admits an undeclared automation verb");
});

check("§101 — every automatable operation declares a verifier and a recovery story", () => {
  for (const operation of listOperations()) {
    if (!evaluateAutomationEligibility(operation).eligible) continue;
    assert(typeof operation.verify === "function", `${operation.operationId} is automatable with no verifier`);
    assert(operation.recovery, `${operation.operationId} is automatable with no recovery story`);
  }
});

check("§117 — every operation carries an automation class, and it is honest", () => {
  let eligible = 0;
  for (const operation of listOperations()) {
    const classification = classifyOperation(operation);
    assert(Object.values(AUTOMATION_CLASS).includes(classification.automationClass),
      `${operation.operationId} has no automation class`);
    if (classification.eligible) {
      eligible += 1;
      assert(riskPolicy(operation.risk).automationEligibleEver, `${operation.operationId} is eligible at ${operation.risk}`);
    } else {
      assert(classification.reasons.length > 0, `${operation.operationId} is ineligible for no stated reason`);
    }
  }
  assert(eligible >= 1, "no operation is automatable at all, which makes the phase untestable");
  assert(eligible <= 6, `${eligible} operations are automatable — that is a surprising amount of authority`);
});

check("§86 — the two former blockers are migrated, and are STILL never automatable", () => {
  // CLOSURE PHASE — this assertion inverted. Phase 4 and Phase 5 both left
  // these declared with honest blockers; the closure resolved both. What must
  // NOT have changed is the other half of the original guarantee: migrating an
  // operation must never have made it automatable. `platform.users.restrict`
  // was reclassified to `moderated_subject_mutation`, which is
  // `automationEligibleEver: false`, and the blast stays `high_blast`.
  for (const operationId of ["platform.users.restrict", "platform.fulfillment.confirmation_blast"]) {
    const operation = getOperation(operationId);
    assert(operation.migrationStatus === "engine", `${operationId} is still declared`);
    assert(typeof operation.adapter === "function", `${operationId} is engine-backed with no adapter`);
    assert(typeof operation.verify === "function", `${operationId} is engine-backed with no verifier`);
    assert(operation.recovery, `${operationId} is engine-backed with no recovery story`);
    assert(!operation.blockedBy, `${operationId} is migrated and still carries a blocker`);
    assert(!evaluateAutomationEligibility(operation).eligible,
      `${operationId} became automatable when it was migrated`);
  }
  // And the registry as a whole: nothing is left behind.
  assert(listOperations().every((op) => op.migrationStatus === "engine"),
    `${listOperations().filter((op) => op.migrationStatus !== "engine").length} operations remain outside the engine`);
});

check("§87 — nothing in the support drawbridge admits automation", () => {
  // The whole Verse support surface, checked by exhaustion rather than by
  // reading the diff: not one support capability names the automation actor or
  // accepts a policy grant.
  for (const capability of listCapabilities()) {
    if (!/^verse\.internal\.|verse_support/.test(capability.capabilityId)) continue;
    assert(!capability.allowedActorKinds.has(ACTOR_KIND.AUTOMATION), `${capability.capabilityId} admits automation`);
    assert(!capability.grantSources.has(GRANT_SOURCE.AUTOMATION_POLICY), `${capability.capabilityId} accepts a policy grant`);
    assert(capability.automationEligible === false, `${capability.capabilityId} is automation-eligible`);
  }
  for (const operation of listOperations()) {
    if (!operation.requiresOwnerGrant && !/verse_support|verse\.internal/.test(operation.capability)) continue;
    assert(!evaluateAutomationEligibility(operation).eligible, `${operation.operationId} is automatable`);
  }
});

check("§34 — the run ledger cannot be told an automation run has an operator", async () => {
  const ledger = await import("../moderationArch/privilege/opsRunLedgerService.js");
  await expectReject(ledger.startRun({
    commandKey: "x", actor: { id: OPERATOR, tier: "root" }, session: null,
    automation: { policyId: 9, identity: AUTOMATION_IDENTITY.actorId },
  }));
  await expectReject(ledger.startRun({
    commandKey: "x", actor: null, session: null, intentId: 12,
    automation: { policyId: 9, identity: AUTOMATION_IDENTITY.actorId },
  }));
  await expectReject(ledger.startRun({
    commandKey: "x", actor: null, session: null, automation: { identity: AUTOMATION_IDENTITY.actorId },
  }));
});

// ─── Report ─────────────────────────────────────────────────────────

for (const entry of results) {
  try { await entry.pending; entry.status = "PASS"; passed += 1; }
  catch (error) { entry.status = "FAIL"; entry.error = error.message; failed += 1; }
}

console.log("\n=== Phase 5 — Incidents, Automation Policy & Emergency Control ===\n");
for (const result of results) {
  console.log(`  [${result.status === "PASS" ? "+" : "X"}] ${result.name}${result.error ? ` - ${result.error}` : ""}`);
}
console.log(`\n  ${passed} passed, ${failed} failed, ${passed + failed} total\n`);
process.exit(failed > 0 ? 1 : 0);
