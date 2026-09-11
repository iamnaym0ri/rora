/**
 * Control-Plane Core contract tests — Phase 2.
 *
 * Plain node, imperative asserts, same harness shape as `privilegeContract.mjs`.
 * Run with `node tests/controlPlaneCore.contract.mjs`.
 *
 * These prove the SEMANTICS every later phase depends on. Anything requiring a
 * database round trip lives in `controlPlaneLifecycle.test.mjs`; everything
 * here is pure and therefore cannot pass for an environmental reason.
 *
 * The four sections that matter most, and why:
 *
 *   VERSE MOAT       proven by exhaustion over the whole capability registry
 *                    at all three tiers, not by a spot check.
 *   ANTI-DRIFT       §22. The registry and the Phase 1 policy gate are two
 *                    representations of one truth; these tests are the contract
 *                    that keeps them in step.
 *   OBSERVER         proven by exhaustion over the whole operation registry.
 *   RUN STATE        the pairing invariants, including the one sentence the
 *                    whole two-axis model exists to make unwritable.
 */

import { isPrivPortalApiPath } from "../moderationArch/privilege/privPortalRouteAllowlist.js";
import { classifyEmergencyRequest } from "../moderationArch/emergencyMiddleware.js";
import { EXECUTION_INTENT_REQUIRED } from "../moderationArch/privilege/privilegeSafetyGuard.js";
import { canDo, getAvailableActions } from "../moderationArch/privilege/privilegePolicyGate.js";
import { PRIV_AUDIT_TARGETS, TIER_HIERARCHY } from "../moderationArch/shared/contracts.js";

import {
  ACTOR_KIND,
  ANALYSIS_SEVERITY,
  AVAILABILITY_REASON,
  AVAILABILITY_STATE,
  CONFIDENCE,
  EFFECT_STATE,
  GRANT_SOURCE,
  HEALTH_STATE,
  INTELLIGENCE_TIER,
  LIFECYCLE_STATE,
  MIGRATION_STATUS,
  OBSERVATION_KIND,
  RECOMMENDATION_STATUS,
  RISK_LEVEL,
  SCOPE_RELATION,
  SCOPE_TYPE,
  assertConsistent,
  assertNoExecutableDirective,
  assertRecommendationCannotExecute,
  assertTransition,
  authenticateObserver,
  availability,
  foldAvailability,
  canTransition,
  commonDependencies,
  correlateUnhealthy,
  dependenciesOf,
  dependencyClosure,
  dependentsOf,
  deriveHealth,
  describeIntelligenceContract,
  describeObserverContract,
  findCycles,
  getCapability,
  getOperation,
  getSystem,
  hasCapability,
  listCapabilities,
  listObservationSources,
  listOperations,
  listSystems,
  makeActor,
  makeObservation,
  makeRecommendation,
  makeScope,
  migrationBacklog,
  observerReadOnlyProof,
  operationAvailability,
  parseIntelligenceOutput,
  parseScope,
  relate,
  requiresAdditionalAuthority,
  resolveCapability,
  resolveIntelligenceTier,
  riskCompatibilityTriples,
  riskPolicy,
  scopeCovers,
  scopes,
  scopesEqual,
  serializeScope,
  toAuditActor,
  shouldEscalate,
  transitionRecommendation,
  verseBoundaryComparison,
  verseMoatRegression,
} from "../controlPlaneArch/index.js";
import { assertRiskCoversLegacyIntentSet } from "../controlPlaneArch/risk.js";

const results = [];
const compatibilityNotes = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}

function check(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
    passed++;
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.message });
    failed++;
  }
}

function expectThrow(fn, code) {
  try {
    fn();
  } catch (error) {
    if (code && error.code !== code) {
      throw new Error(`Expected code ${code}, got ${error.code} (${error.message})`);
    }
    return error;
  }
  throw new Error(`Expected a throw${code ? ` with code ${code}` : ""}`);
}

function humanActor(tier, id = `actor-${tier}`) {
  return makeActor({ kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id, tier, sessionId: "session-1" });
}

// ═══════════════════════════════════════════════════════════════════════
// SCOPE MODEL — Core C
// ═══════════════════════════════════════════════════════════════════════

check("scope canonical serialization round-trips", () => {
  const cases = [
    scopes.platform(),
    scopes.system("worker.embed"),
    scopes.user("217"),
    scopes.verseEnvelope("12"),
    scopes.verseInternal("12"),
    scopes.privilegedAccount("abc"),
  ];
  for (const scope of cases) {
    const wire = serializeScope(scope);
    assert(scopesEqual(parseScope(wire), scope), `round trip failed for ${wire}`);
  }
  assert(serializeScope(scopes.platform()) === "platform", "platform serializes bare");
  assert(serializeScope(scopes.verseInternal("12")) === "verse-internal:12", "verse-internal spelling");
});

check("scope construction refuses malformed input", () => {
  expectThrow(() => makeScope("not-a-type", "x"), "scope_type_unknown");
  expectThrow(() => makeScope(SCOPE_TYPE.PLATFORM, "everything"), "scope_platform_takes_no_id");
  expectThrow(() => makeScope(SCOPE_TYPE.USER), "scope_id_required");
  expectThrow(() => makeScope(SCOPE_TYPE.USER, "a:b"), "scope_id_invalid");
  expectThrow(() => parseScope(""), "scope_missing");
  expectThrow(() => parseScope("user:"), "scope_malformed");
});

check("platform contains every platform-plane scope", () => {
  const platform = scopes.platform();
  for (const scope of [scopes.system("postgres.primary"), scopes.user("1"), scopes.worker("w"),
    scopes.job("j"), scopes.provider("p"), scopes.recipe("r"), scopes.resource("res"),
    scopes.privilegedAccount("a"), scopes.privilegedSession("s"), scopes.verseEnvelope("12")]) {
    assert(relate(platform, scope) === SCOPE_RELATION.CONTAINS, `platform should contain ${serializeScope(scope)}`);
    assert(scopeCovers(platform, scope), `platform should cover ${serializeScope(scope)}`);
  }
});

check("THE MOAT — verse-envelope does not imply verse-internal", () => {
  const envelope = scopes.verseEnvelope("12");
  const internal = scopes.verseInternal("12");
  assert(relate(envelope, internal) === SCOPE_RELATION.CROSS_PLANE, "envelope→internal must be cross_plane");
  assert(relate(internal, envelope) === SCOPE_RELATION.CROSS_PLANE, "internal→envelope must be cross_plane");
  assert(!scopeCovers(envelope, internal), "envelope must not cover internal");
  assert(!scopeCovers(internal, envelope), "internal must not cover envelope");
});

check("THE MOAT — platform does not contain verse-internal", () => {
  assert(relate(scopes.platform(), scopes.verseInternal("12")) === SCOPE_RELATION.CROSS_PLANE,
    "platform→verse-internal must be cross_plane, never contains");
  assert(!scopeCovers(scopes.platform(), scopes.verseInternal("12")),
    "the platform scope must not cover an owner-internal scope");
});

check("different ids of one type are disjoint, not cross-plane", () => {
  assert(relate(scopes.verseInternal("12"), scopes.verseInternal("13")) === SCOPE_RELATION.DISJOINT,
    "two owner-internal scopes on the same plane are disjoint");
  assert(relate(scopes.user("1"), scopes.user("2")) === SCOPE_RELATION.DISJOINT, "two users are disjoint");
});

check("verse-internal declares the additional authority it needs", () => {
  const extra = requiresAdditionalAuthority(scopes.verseInternal("12"));
  assert(extra.required === true, "verse-internal requires additional authority");
  assert(extra.source === "verse_owner_grant", "the source is an owner grant");
  assert(extra.implementedPhase === null, "Phase 2 implements no grant");
  assert(extra.declaredForPhase === 4, "the hole is declared for Phase 4");
  assert(requiresAdditionalAuthority(scopes.verseEnvelope("12")).required === false,
    "the envelope needs no extra authority");
});

// ═══════════════════════════════════════════════════════════════════════
// SYSTEM REGISTRY — Core A + Core P
// ═══════════════════════════════════════════════════════════════════════

check("system ids are unique and stable", () => {
  const ids = listSystems().map((s) => s.systemId);
  assert(new Set(ids).size === ids.length, "duplicate system id");
  for (const id of ids) {
    assert(/^[a-z][a-z0-9_.]*$/.test(id), `system id is not a stable machine identity: ${id}`);
  }
});

check("the dependency graph is acyclic", () => {
  assert(findCycles().length === 0, `dependency cycle: ${JSON.stringify(findCycles())}`);
});

check("dependency queries resolve in both directions", () => {
  const deps = dependenciesOf("backend.api").map((s) => s.systemId);
  assert(deps.includes("postgres.primary"), "backend.api depends on postgres");
  const dependents = dependentsOf("postgres.primary").map((s) => s.systemId);
  assert(dependents.includes("backend.api"), "postgres has backend.api as a dependent");
  const closure = dependencyClosure("worker.platform_probe").map((s) => s.systemId);
  assert(closure.includes("postgres.primary") && closure.includes("supabase.storage"),
    "the probe's closure reaches both substrates it touches");
});

check("CORE P — a shared dependency is computable, not scraped", () => {
  const shared = commonDependencies(["identity.main_auth", "verse.resource_core"]).map((s) => s.systemId);
  assert(shared.includes("postgres.primary"), "auth and resource core share postgres");
  const none = commonDependencies(["provider.email", "provider.oauth"]);
  assert(none.length === 0, "two dependency-free providers share nothing");
});

check("an unknown system throws rather than reading as an empty one", () => {
  expectThrow(() => getSystem("nope.invented"), "system_unknown");
});

check("the major real systems are registered", () => {
  const required = [
    "postgres.primary", "supabase.postgrest", "supabase.storage", "supabase.realtime",
    "backend.api", "frontend.main", "frontend.admin",
    "admin.control_plane", "admin.execution_intent", "admin.ops_run_ledger", "admin.privilege_audit",
    "platform.emergency", "identity.main_auth", "moderation.platform",
    "verse.runtime", "verse.config_core", "verse.resource_core", "verse.service_outlet",
    "support.catalog",
    "worker.platform_heartbeat", "worker.platform_probe", "worker.variant_layer",
    "worker.moderation_review", "worker.interpretation", "worker.embed",
    "provider.email", "provider.intelligence", "deploy.environment",
  ];
  const ids = new Set(listSystems().map((s) => s.systemId));
  for (const id of required) assert(ids.has(id), `missing registered system: ${id}`);
});

check("observation sources distinguish built from declared", () => {
  // CLOSURE PHASE — this assertion inverted, for the same reason the migration
  // backlog one did.
  //
  // Phase 2 asserted `all > implemented`, because a registry claiming to have
  // built everything while three sources were stubs was the failure mode of the
  // day. The closure pass implemented all three, so the counts are now equal —
  // and equality has to be PROVEN rather than observed, or this test would pass
  // just as happily on a registry that had stopped tracking status at all.
  const all = listObservationSources();
  const implemented = listObservationSources({ onlyImplemented: true });
  for (const source of all) {
    assert(["implemented", "declared_for_phase_3"].includes(source.status), `bad source status ${source.status}`);
    assert(typeof source.evidence === "string" && source.evidence.length > 0, "every source names its evidence");
  }
  if (all.length === implemented.length) {
    // Every source claims to be implemented. Each must therefore name a real
    // file or a real table as its evidence — a status flipped without a
    // collector behind it is exactly the false inventory this test guards.
    for (const source of all) {
      assert(source.status === "implemented", `${source.sourceId} is counted as implemented and is ${source.status}`);
      assert(/\.(js|mjs|py)|platform_|->|<-|:/.test(source.evidence),
        `${source.sourceId} claims implementation with no traceable evidence: ${source.evidence}`);
    }
  } else {
    // A remaining gap must say which phase owns it.
    for (const source of all.filter((entry) => entry.status !== "implemented")) {
      assert(source.status === "declared_for_phase_3", `${source.sourceId} has an unexplained status`);
    }
  }
});

// ═══════════════════════════════════════════════════════════════════════
// CAPABILITY REGISTRY + AUTHORITY — Core B
// ═══════════════════════════════════════════════════════════════════════

check("tier inheritance works through the capability model", () => {
  const root = humanActor("root");
  const admin = humanActor("admin");
  const mod = humanActor("mod");
  const platform = scopes.platform();

  assert(resolveCapability({ actor: root, capabilityId: "platform.emergency.manage", scope: platform }).allowed,
    "root holds the emergency capability");
  assert(!resolveCapability({ actor: admin, capabilityId: "platform.emergency.manage", scope: platform }).allowed,
    "admin does not");
  assert(resolveCapability({ actor: admin, capabilityId: "platform.health.read", scope: platform }).allowed,
    "admin holds readiness");
  assert(resolveCapability({ actor: root, capabilityId: "platform.health.read", scope: platform }).allowed,
    "root inherits admin capabilities");
  assert(!resolveCapability({ actor: mod, capabilityId: "platform.health.read", scope: platform }).allowed,
    "mod does not hold readiness");
});

check("an unknown capability denies, and names why", () => {
  const decision = resolveCapability({ actor: humanActor("root"), capabilityId: "platform.invented", scope: scopes.platform() });
  assert(decision.allowed === false, "unknown capability must deny");
  assert(decision.reason === AVAILABILITY_REASON.UNKNOWN_CAPABILITY, "with the unknown-capability reason");
  assert(hasCapability("platform.invented") === false, "and it is genuinely unregistered");
});

check("actor kind is checked before tier", () => {
  const observer = makeActor({ kind: ACTOR_KIND.OBSERVER, id: "obs" });
  const decision = resolveCapability({ actor: observer, capabilityId: "platform.emergency.manage", scope: scopes.platform() });
  assert(!decision.allowed, "an observer may not manage emergency state");
  assert(decision.reason === AVAILABILITY_REASON.ACTOR_KIND_NOT_PERMITTED,
    `expected actor_kind_not_permitted, got ${decision.reason}`);
});

check("scope type is enforced per capability", () => {
  const decision = resolveCapability({
    actor: humanActor("root"),
    capabilityId: "platform.emergency.manage",
    scope: scopes.user("217"),
  });
  assert(!decision.allowed, "the emergency capability does not accept a user scope");
  assert(decision.reason === AVAILABILITY_REASON.SCOPE_NOT_COVERED, `got ${decision.reason}`);
});

check("SCENARIO F — no human tier reaches verse-internal, for ANY capability", () => {
  const breaches = verseMoatRegression();
  assert(breaches.length === 0,
    `moat breach: ${JSON.stringify(breaches)}`);
});

check("the envelope/internal split is visible for one real capability", () => {
  const comparison = verseBoundaryComparison({
    actor: humanActor("root"),
    capabilityId: "platform.moderation.inspect",
    verseId: "12",
  });
  assert(comparison.envelope.allowed === true, "root may inspect the platform envelope of a Verse");
  assert(comparison.internal.allowed === false, "root may not reach owner internals");
  assert(comparison.internal.reason === AVAILABILITY_REASON.SCOPE_NOT_COVERED
    || comparison.internal.reason === AVAILABILITY_REASON.SCOPE_CROSSES_VERSE_MOAT,
    `internal denial should name the boundary, got ${comparison.internal.reason}`);
});

check("SCENARIO G — the owner grant is implemented and STILL unsatisfiable by any tier", () => {
  // PHASE 4 UPDATED THIS TEST, and the update strengthens it.
  //
  // Phase 2 asserted `declaredForPhase === 4` — that the hole existed and was
  // labelled. Phase 4 filled it, so that assertion is now false and asserting
  // it would mean asserting the drawbridge was never built. What must NOT
  // change is the half that is actually about the moat: no human tier satisfies
  // an owner-grant capability, before or after the grant exists. That half is
  // asserted below exactly as it was, for every capability rather than one.
  const capability = getCapability("verse.internal.support_read");
  assert(capability.minTier === null, "no tier satisfies the support-read capability");
  assert(capability.grantSources.has(GRANT_SOURCE.VERSE_OWNER_GRANT), "it names the owner grant");
  assert(capability.implementedInPhase === 4, "and the phase that implemented it");

  const ownerGrantCapabilities = listCapabilities()
    .filter((entry) => entry.grantSources.has(GRANT_SOURCE.VERSE_OWNER_GRANT));
  assert(ownerGrantCapabilities.length >= 4, "the four declared support reads are registered");
  for (const entry of ownerGrantCapabilities) {
    assert(entry.minTier === null, `${entry.capabilityId} must have no tier floor`);
    for (const tier of ["mod", "admin", "root"]) {
      const decision = resolveCapability({
        actor: humanActor(tier),
        capabilityId: entry.capabilityId,
        scope: scopes.verseInternal("12"),
      });
      assert(!decision.allowed, `${tier} must not satisfy ${entry.capabilityId} without a grant`);
    }
  }
});

check("ANTI-DRIFT — every capability action exists in the Phase 1 policy gate", () => {
  const rootActions = new Set(getAvailableActions("root"));
  for (const capability of listCapabilities()) {
    for (const action of capability.actions) {
      assert(rootActions.has(action),
        `capability ${capability.capabilityId} names action "${action}" the policy gate does not know`);
    }
  }
});

check("ANTI-DRIFT — capability minTier equals the strictest tier of its actions", () => {
  for (const capability of listCapabilities()) {
    if (!capability.actions.length) {
      assert(capability.minTier === null,
        `capability ${capability.capabilityId} has no actions and must have no minTier`);
      continue;
    }
    // PHASE 4 — a capability with `minTier: null` that DOES name actions.
    //
    // The four owner-granted reads are the case. Their action exists in the
    // policy gate (so a route that forgets the capability still hits a
    // deny-by-default tier check) but their `minTier` is null because no tier
    // satisfies them at all. Comparing null to the action's tier would be
    // comparing two different questions. What must hold instead — and is
    // asserted here — is that such a capability is satisfiable ONLY by a grant
    // source no tier provides.
    if (capability.minTier === null) {
      const tierSatisfiable = capability.grantSources.has(GRANT_SOURCE.HUMAN_TIER);
      assert(!tierSatisfiable,
        `capability ${capability.capabilityId} has no tier floor but accepts human_tier — one of the two is wrong`);
      continue;
    }
    let strictest = "mod";
    for (const action of capability.actions) {
      for (const tier of ["mod", "admin", "root"]) {
        if (canDo({ tier }, action)) {
          // the lowest tier that can do it is its requirement
          if (TIER_HIERARCHY[tier] > TIER_HIERARCHY[strictest]) strictest = tier;
          break;
        }
      }
    }
    assert(capability.minTier === strictest,
      `capability ${capability.capabilityId} declares minTier ${capability.minTier}; its actions require ${strictest}`);
  }
});

// ═══════════════════════════════════════════════════════════════════════
// RISK MODEL — Core D
// ═══════════════════════════════════════════════════════════════════════

check("risk actually changes the required lifecycle", () => {
  const read = riskPolicy(RISK_LEVEL.READ_ONLY);
  const routine = riskPolicy(RISK_LEVEL.ROUTINE_MUTATION);
  const critical = riskPolicy(RISK_LEVEL.SECURITY_CRITICAL);

  assert(read.requiresExecutionIntent === false && read.requiresDurableRun === false,
    "a read must not acquire mutation machinery");
  assert(read.requiresTypedAck === false && read.requiresReason === false,
    "an ordinary read must not require destructive approval");
  assert(routine.requiresDurableRun === true && routine.requiresExecutionIntent === false,
    "a routine mutation gets a durable run but no intent");
  assert(critical.requiresExecutionIntent === true && critical.requiresTypedAck === true
    && critical.requiresReason === true && critical.requiresDurableRun === true
    && critical.verification === "required" && critical.auditDurability === "required",
    "a security-critical operation requires the full chain");
});

check("a sensitive read costs a purpose but not an intent", () => {
  const policy = riskPolicy(RISK_LEVEL.SENSITIVE_READ);
  assert(policy.requiresReason === true, "a sensitive read requires a stated purpose");
  assert(policy.auditDurability === "required", "and durable audit");
  assert(policy.requiresExecutionIntent === false, "but not an execution intent");
  assert(policy.requiresDurableRun === false, "and no durable run — nothing was changed");
});

check("automation eligibility is capped by risk, not by hope", () => {
  for (const level of [RISK_LEVEL.SENSITIVE_READ, RISK_LEVEL.SENSITIVE_MUTATION,
    RISK_LEVEL.HIGH_BLAST, RISK_LEVEL.SECURITY_CRITICAL]) {
    assert(riskPolicy(level).automationEligibleEver === false,
      `${level} must never be autonomously executable`);
  }
  assert(getCapability("platform.emergency.manage").automationEligible === false,
    "the kill switch is barred at the capability too, not only at the level");
});

check("PHASE 1 COMPATIBILITY — every intent-bound action stays intent-bound", () => {
  const outcome = assertRiskCoversLegacyIntentSet(EXECUTION_INTENT_REQUIRED, riskCompatibilityTriples());
  assert(outcome.ok, `risk model relaxes a Phase 1 guarantee:\n  ${outcome.blocking.join("\n  ")}`);
  // The NOTEs are surfaced rather than swallowed: they are the places where the
  // action vocabulary and the risk model are deliberately not one-to-one, and a
  // reviewer should see them every run rather than rediscover them.
  compatibilityNotes.push(...outcome.problems.filter((line) => line.startsWith("NOTE ")));
});

// ═══════════════════════════════════════════════════════════════════════
// OPERATION REGISTRY — Core E
// ═══════════════════════════════════════════════════════════════════════

check("operation ids are unique and every field resolves", () => {
  const ids = listOperations().map((o) => o.operationId);
  assert(new Set(ids).size === ids.length, "duplicate operation id");
  for (const operation of listOperations()) {
    getSystem(operation.system);
    const capability = getCapability(operation.capability);
    assert(capability.scopeTypes.has(operation.scopeType),
      `${operation.operationId} scope type is not accepted by its capability`);
    assert(Object.values(RISK_LEVEL).includes(operation.risk), `${operation.operationId} has an unknown risk`);
    riskPolicy(operation.risk);
    assert(Object.values(PRIV_AUDIT_TARGETS).includes(operation.auditTargetType),
      `${operation.operationId} audit target type would be refused by the live CHECK`);
  }
});

check("availability is truthful about what the engine does not run", () => {
  // CLOSURE PHASE — this assertion inverted, and the inversion is the point.
  //
  // Phase 2 asserted the backlog was NON-EMPTY, because a phase claiming to
  // have migrated everything while quietly leaving operations behind was the
  // failure mode of the day. The closure pass migrated the last two, so the
  // backlog is now empty — and an empty backlog must be proven EMPTY rather
  // than merely observed to be, or this test would pass just as happily on a
  // registry that had lost its `migrationStatus` field.
  const backlog = migrationBacklog();
  for (const entry of backlog) {
    const operation = getOperation(entry.operationId);
    assert(operation.migrationStatus === MIGRATION_STATUS.DECLARED, "backlog entries are declared, not engine");
    assert(operation.adapter === null, "a declared operation has no adapter");
    assert(typeof entry.note === "string" && entry.note.length > 0,
      `${entry.operationId} must say why it was left behind`);
    assert(operation.blockedBy, `${entry.operationId} is declared with no named blocker`);
  }
  if (backlog.length === 0) {
    // Emptiness, verified from the other direction: every registered operation
    // really is engine-backed and really has an adapter. A registry that had
    // simply stopped reporting its status would fail here.
    for (const operation of listOperations()) {
      assert(operation.migrationStatus === MIGRATION_STATUS.ENGINE,
        `${operation.operationId} is ${operation.migrationStatus} but absent from the backlog`);
      assert(typeof operation.adapter === "function",
        `${operation.operationId} claims to be engine-backed with no adapter`);
    }
  }
});

check("the NOT_IMPLEMENTED availability branch is still live code", () => {
  // The mechanism that made a declared operation truthful must not rot merely
  // because nothing is declared today. Driven with a synthetic operation, so a
  // future declared operation still gets the honest answer rather than a
  // generic denial.
  const synthetic = {
    ...getOperation("platform.readiness.inspect"),
    operationId: "synthetic.declared",
    migrationStatus: MIGRATION_STATUS.DECLARED,
    httpPath: "/somewhere/else",
    migrationNote: "a synthetic declared operation, used only by this test",
  };
  const root = makeActor({ kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id: "avail-1", tier: "root", sessionId: "s" });
  const answer = operationAvailability(synthetic, root);
  assert(answer.state === "not_implemented", `a declared operation answered ${answer.state}`);
  assert(answer.detail?.servedBy === "/somewhere/else", "the refusal must say where it IS served");
});

check("nothing above a routine mutation is generically invokable", () => {
  for (const operation of listOperations()) {
    if (operation.genericInvocation !== "allowed") continue;
    assert([RISK_LEVEL.READ_ONLY, RISK_LEVEL.SENSITIVE_READ, RISK_LEVEL.ROUTINE_MUTATION].includes(operation.risk),
      `${operation.operationId} is ${operation.risk} and generically invokable`);
  }
});

check("REGISTRY AS TRUTH (§22) — every declared route is admitted by the edge allowlist", () => {
  for (const operation of listOperations()) {
    if (!operation.httpPath) continue;
    // Registry paths carry express params; the allowlist sees a concrete path.
    const concrete = operation.httpPath.replace(/:[A-Za-z]+/g, "123");
    assert(isPrivPortalApiPath(concrete),
      `${operation.operationId} declares ${operation.httpPath}, which the production allowlist refuses`);
  }
});

check("EMERGENCY — control-plane routes are blocked by full lockdown, not treated as shell reads", () => {
  // A subtle consequence of adding these paths to the API allowlist, and the
  // reason it matters beyond reachability.
  //
  // `classifyEmergencyRequest` treats a portal GET that is NOT an API path as a
  // "shell or asset read" and lets it through during a full lockdown. Before the
  // allowlist knew about `/control-plane/*`, a GET there would have been
  // classified as a shell read and ADMITTED mid-lockdown. Registering the paths
  // closes that, and this test is what keeps it closed.
  const locked = { state: "full_lockdown", databaseAvailable: true, method: "GET" };
  assert(classifyEmergencyRequest({ ...locked, portalPath: "/control-plane/overview" }).allow === false,
    "the control-plane registry must not be readable during a full lockdown");
  assert(classifyEmergencyRequest({ ...locked, portalPath: "/control-plane/runs" }).allow === false,
    "nor the run history");
  assert(classifyEmergencyRequest({ ...locked, method: "POST", portalPath: "/control-plane/operations/x/execute" }).allow === false,
    "and certainly not the operation dispatcher");
  // The exact Root recovery chain is unchanged.
  assert(classifyEmergencyRequest({ ...locked, portalPath: "/emergency/state" }).allow === true,
    "reading the emergency state remains part of the recovery chain");
  assert(classifyEmergencyRequest({ ...locked, method: "POST", portalPath: "/emergency/deactivate" }).allow === true,
    "and so does deactivating it");
  // And the SPA shell still loads, so an operator can reach the recovery screen.
  assert(classifyEmergencyRequest({ ...locked, portalPath: "/control-plane" }).allow === true,
    "the client route (not an API path) still serves the shell");
});

check("REGISTRY AS TRUTH — the control-plane routes themselves are admitted", () => {
  for (const path of ["/control-plane/overview", "/control-plane/systems", "/control-plane/capabilities",
    "/control-plane/operations", "/control-plane/runs", "/control-plane/contracts",
    "/control-plane/systems/postgres.primary",
    "/control-plane/operations/ops.embed_jobs.reap_stale/preview",
    "/control-plane/operations/ops.embed_jobs.reap_stale/execute"]) {
    assert(isPrivPortalApiPath(path), `allowlist refuses ${path}`);
  }
  assert(!isPrivPortalApiPath("/control-plane/operations/x/delete"), "an unlisted verb must be refused");
  assert(!isPrivPortalApiPath("/control-plane"), "the bare prefix is not an API path");
});

// ═══════════════════════════════════════════════════════════════════════
// RUN STATE MACHINE — Core G
// ═══════════════════════════════════════════════════════════════════════

check("the state machine permits only the transitions it declares", () => {
  assert(canTransition(LIFECYCLE_STATE.STARTED, LIFECYCLE_STATE.EXECUTED));
  assert(canTransition(LIFECYCLE_STATE.EXECUTED, LIFECYCLE_STATE.COMPLETED));
  assert(canTransition(LIFECYCLE_STATE.EXECUTED, LIFECYCLE_STATE.RECONCILIATION_REQUIRED));
  assert(!canTransition(LIFECYCLE_STATE.COMPLETED, LIFECYCLE_STATE.RECONCILIATION_REQUIRED),
    "a completed run is terminal");
  assert(!canTransition(LIFECYCLE_STATE.FAILED_BEFORE_EFFECT, LIFECYCLE_STATE.EXECUTED),
    "a run that provably did nothing cannot later have executed");
  expectThrow(() => assertTransition(LIFECYCLE_STATE.COMPLETED, LIFECYCLE_STATE.STARTED), "run_transition_invalid");
});

check("THE RULE — 'failed' cannot erase whether the effect occurred", () => {
  expectThrow(
    () => assertConsistent(LIFECYCLE_STATE.FAILED_AFTER_EFFECT, EFFECT_STATE.NO_EFFECT),
    "run_after_effect_claims_no_effect",
  );
  expectThrow(
    () => assertConsistent(LIFECYCLE_STATE.RECONCILIATION_REQUIRED, EFFECT_STATE.NO_EFFECT),
    "run_after_effect_claims_no_effect",
  );
  assert(assertConsistent(LIFECYCLE_STATE.FAILED_AFTER_EFFECT, EFFECT_STATE.EFFECT_POSSIBLE),
    "the honest pair is legal");
});

check("a completed run may not be uncertain about what it did", () => {
  expectThrow(
    () => assertConsistent(LIFECYCLE_STATE.COMPLETED, EFFECT_STATE.EFFECT_POSSIBLE),
    "run_completed_with_uncertain_effect",
  );
  assert(assertConsistent(LIFECYCLE_STATE.COMPLETED, EFFECT_STATE.EFFECT_APPLIED));
  assert(assertConsistent(LIFECYCLE_STATE.COMPLETED, EFFECT_STATE.NO_EFFECT));
});

check("failed_before_effect and cancelled must claim nothing happened", () => {
  expectThrow(() => assertConsistent(LIFECYCLE_STATE.FAILED_BEFORE_EFFECT, EFFECT_STATE.EFFECT_APPLIED),
    "run_failed_before_effect_with_effect");
  expectThrow(() => assertConsistent(LIFECYCLE_STATE.CANCELLED, EFFECT_STATE.EFFECT_POSSIBLE),
    "run_cancelled_with_effect");
});

// ═══════════════════════════════════════════════════════════════════════
// ACTOR MODEL — Core I
// ═══════════════════════════════════════════════════════════════════════

check("only a human may carry a tier", () => {
  expectThrow(() => makeActor({ kind: ACTOR_KIND.OBSERVER, id: "obs", tier: "root" }), "actor_tier_forbidden");
  expectThrow(() => makeActor({ kind: ACTOR_KIND.SYSTEM, id: "sys", tier: "admin" }), "actor_tier_forbidden");
  expectThrow(() => makeActor({ kind: ACTOR_KIND.AUTOMATION, id: "auto", tier: "root" }), "actor_tier_forbidden");
  expectThrow(() => makeActor({ kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id: "a", tier: "superadmin" }), "actor_tier_required");
});

check("an unauthenticated actor has no identity at all", () => {
  const actor = makeActor({ kind: ACTOR_KIND.UNAUTHENTICATED });
  assert(actor.id === null && actor.tier === null && actor.sessionId === null);
  expectThrow(() => makeActor({ kind: ACTOR_KIND.UNAUTHENTICATED, id: "someone" }), "actor_id_forbidden");
});

check("non-human actors project onto the durable audit shape without lying", () => {
  const observer = makeActor({ kind: ACTOR_KIND.OBSERVER, id: "obs", label: "resident" });
  const projected = toAuditActor(observer);
  assert(projected.audit.actorKind === "system", "the durable CHECK admits three kinds; observer maps to system");
  assert(projected.audit.actorAccountId === null && projected.audit.actorTier === null,
    "and carries no privileged identity fields");
  assert(projected.controlPlaneActor.kind === ACTOR_KIND.OBSERVER,
    "while the precise kind survives in the sidecar");

  const human = makeActor({ kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id: "a", tier: "admin" });
  const humanProjection = toAuditActor(human);
  assert(humanProjection.audit.actorKind === "privileged_account" && humanProjection.controlPlaneActor === null,
    "a human needs no sidecar");
});

// ═══════════════════════════════════════════════════════════════════════
// OBSERVATION AND HEALTH — Core L
// ═══════════════════════════════════════════════════════════════════════

check("an observation may only name a registered system and a declared source", () => {
  expectThrow(() => makeObservation({
    systemId: "invented.system", sourceId: "x", mechanism: "probe",
    kind: OBSERVATION_KIND.REACHABILITY, observedAt: new Date(),
  }), "observation_system_unknown");

  expectThrow(() => makeObservation({
    systemId: "postgres.primary", sourceId: "made.up.source", mechanism: "probe",
    kind: OBSERVATION_KIND.REACHABILITY, observedAt: new Date(),
  }), "observation_source_undeclared");
});

check("a missing timestamp is not the epoch", () => {
  expectThrow(() => makeObservation({
    systemId: "postgres.primary", sourceId: "probe.database.primary", mechanism: "probe",
    kind: OBSERVATION_KIND.REACHABILITY, observedAt: null,
  }), "observation_timestamp_invalid");
});

check("UNKNOWN is not healthy, and never_observed is not unknown", () => {
  // A system with implemented sources that returned nothing: something that
  // should work did not.
  const unknown = deriveHealth({ systemId: "postgres.primary", observations: [] });
  assert(unknown.state === HEALTH_STATE.UNKNOWN, `expected unknown, got ${unknown.state}`);
  assert(unknown.reason === "declared_sources_returned_nothing", "and it says why");

  // CLOSURE PHASE — `frontend.main` used to be the never-observed witness,
  // because `frontend.error_stream` was a declared stub. The closure implemented
  // it, so the registry now has NO system without an implemented source and no
  // witness to point at.
  //
  // The distinction still matters and the branch must stay live, so it is
  // asserted universally instead of by example: across every registered system,
  // an empty observation set derives `never_observed` if and only if the system
  // has nothing built to look at it, and `unknown` otherwise. That holds
  // whatever the registry contains, including after the next phase adds a
  // system with no collector.
  let neverObservedSeen = 0;
  for (const system of listSystems()) {
    const implementedSources = system.observationSources.filter((source) => source.status === "implemented");
    const derived = deriveHealth({ systemId: system.systemId, observations: [] });
    if (implementedSources.length === 0) {
      neverObservedSeen += 1;
      assert(derived.state === HEALTH_STATE.NEVER_OBSERVED,
        `${system.systemId} has no implemented source and derived ${derived.state}`);
      assert(derived.reason === "no_collector_exists", `${system.systemId} does not say why`);
    } else {
      assert(derived.state === HEALTH_STATE.UNKNOWN,
        `${system.systemId} has ${implementedSources.length} implemented source(s) and derived ${derived.state}`);
    }
  }
  // Recorded, not asserted: zero is the closure's target and a future phase
  // adding an unobservable system is not a failure of THIS test.
  compatibilityNotes.push(
    `NOTE observation coverage: ${listSystems().length} systems, ${neverObservedSeen} with no implemented source.`,
  );
});

check("staleness is applied before value, so an old green cannot outvote a fresh red", () => {
  const now = new Date("2026-08-29T12:00:00.000Z");
  const stale = makeObservation({
    systemId: "postgres.primary", sourceId: "probe.database.primary", mechanism: "probe",
    kind: OBSERVATION_KIND.REACHABILITY, observedAt: new Date("2026-08-29T10:00:00.000Z"),
    healthImplication: HEALTH_STATE.HEALTHY, freshnessSeconds: 900,
  });
  const fresh = makeObservation({
    systemId: "postgres.primary", sourceId: "readiness.supabase_ping", mechanism: "poll",
    kind: OBSERVATION_KIND.REACHABILITY, observedAt: new Date("2026-08-29T11:59:00.000Z"),
    healthImplication: HEALTH_STATE.UNAVAILABLE, freshnessSeconds: 900,
  });
  const folded = deriveHealth({ systemId: "postgres.primary", observations: [stale, fresh], now });
  assert(folded.state === HEALTH_STATE.UNAVAILABLE, `expected unavailable, got ${folded.state}`);

  const onlyStale = deriveHealth({ systemId: "postgres.primary", observations: [stale], now });
  assert(onlyStale.state === HEALTH_STATE.STALE, "an out-of-window green is stale, not healthy");
});

check("health carries source, freshness and confidence", () => {
  const now = new Date("2026-08-29T12:00:00.000Z");
  const observation = makeObservation({
    systemId: "backend.api", sourceId: "heartbeat.platform", mechanism: "heartbeat",
    kind: OBSERVATION_KIND.LIVENESS, observedAt: new Date("2026-08-29T11:58:00.000Z"),
    healthImplication: HEALTH_STATE.HEALTHY, freshnessSeconds: 900,
  });
  const state = deriveHealth({ systemId: "backend.api", observations: [observation], now });
  assert(state.source === "heartbeat.platform", "health names its source");
  assert(state.observedAt === observation.observedAt, "and when it was measured");
  assert(state.confidence === CONFIDENCE.MEASURED, "and whether it was measured or derived");
});

check("correlation is set arithmetic, not a model call", () => {
  const unhealthy = [
    { systemId: "identity.main_auth", state: HEALTH_STATE.UNAVAILABLE },
    { systemId: "verse.resource_core", state: HEALTH_STATE.DEGRADED },
  ];
  const out = correlateUnhealthy(unhealthy, { commonDependencies });
  assert(out.correlated === true, "two failing systems sharing postgres correlate");
  assert(out.shared.includes("postgres.primary"), "and the shared dependency is named");

  const single = correlateUnhealthy([unhealthy[0]], { commonDependencies });
  assert(single.correlated === false && single.reason === "fewer_than_two_unhealthy_systems",
    "one failure is not a correlation");
});

// ═══════════════════════════════════════════════════════════════════════
// OBSERVER CONTRACT — Core M
// ═══════════════════════════════════════════════════════════════════════

check("SCENARIO D/E — the observer can execute nothing, proven by exhaustion", () => {
  const violations = observerReadOnlyProof();
  assert(violations.length === 0, `observer can invoke: ${JSON.stringify(violations)}`);
});

check("the observer identity is not a human root", () => {
  const contract = describeObserverContract();
  assert(contract.actorKind === ACTOR_KIND.OBSERVER, "it has its own actor kind");
  assert(contract.holdsTier === false && contract.holdsPrivilegedSession === false,
    "and neither a tier nor a privileged session");
  assert(contract.mayExecuteOperations === false && contract.mayIssueExecutionIntents === false
    && contract.mayApproveRecommendations === false, "and none of the three powers");
  assert(contract.enforcedBy.length >= 3, "read-only is enforced in more than one place");
  for (const verb of ["execute", "mutate", "restart", "delete", "isolate"]) {
    assert(contract.forbiddenVerbs.includes(verb), `${verb} must be named as forbidden`);
  }
});

check("the observer cannot authenticate on an unconfigured deployment", () => {
  expectThrow(() => authenticateObserver("anything", { env: {} }), "observer_not_configured");
  expectThrow(() => authenticateObserver("wrong", { env: { RORA_OBSERVER_TOKEN: "right" } }),
    "observer_credential_invalid");
  const actor = authenticateObserver("right", { env: { RORA_OBSERVER_TOKEN: "right" } });
  assert(actor.kind === ACTOR_KIND.OBSERVER && actor.tier === null,
    "a valid credential yields an observer with no tier");
});

// ═══════════════════════════════════════════════════════════════════════
// INTELLIGENCE — Core N
// ═══════════════════════════════════════════════════════════════════════

check("tiers are logical, and resolution is configuration-driven", () => {
  const unset = resolveIntelligenceTier(INTELLIGENCE_TIER.REASONING, { env: {} });
  assert(unset.configured === false && unset.model === null,
    "an unconfigured tier is unavailable, not silently substituted");
  assert(typeof unset.reason === "string" && unset.reason.includes("RORA_INTELLIGENCE_MODEL_REASONING"),
    "and it names the variable an operator must set");

  const set = resolveIntelligenceTier(INTELLIGENCE_TIER.FAST, {
    env: { RORA_INTELLIGENCE_MODEL_FAST: "some-model", RORA_INTELLIGENCE_PROVIDER: "someprovider" },
  });
  assert(set.configured === true && set.model === "some-model" && set.provider === "someprovider",
    "a configured tier resolves to whatever the environment names");
});

check("no model name appears in the control-plane source of truth", () => {
  const contract = describeIntelligenceContract({ env: {} });
  const serialized = JSON.stringify(contract);
  for (const name of ["claude-", "gpt-", "gemini-", "llama", "opus", "sonnet", "haiku"]) {
    assert(!serialized.includes(name), `the intelligence contract hardcodes the model name ${name}`);
  }
  assert(contract.tiers.join(",") === "fast,reasoning,critical", "the tiers are logical names");
});

check("deterministic questions never reach a model, whatever the severity", () => {
  for (const question of ["database_reachable", "container_health_state", "cpu_threshold_exceeded",
    "disk_free_bytes", "heartbeat_age_seconds", "http_status_code"]) {
    const decision = shouldEscalate({ severity: ANALYSIS_SEVERITY.CRITICAL, question });
    assert(decision.escalate === false, `${question} must not escalate`);
    assert(decision.reason === "question_is_deterministic");
  }
});

check("escalation climbs with severity and refuses an unknown one", () => {
  assert(shouldEscalate({ severity: ANALYSIS_SEVERITY.ORDINARY }).escalate === false, "ordinary state gets no AI");
  assert(shouldEscalate({ severity: ANALYSIS_SEVERITY.NOTEWORTHY }).tier === INTELLIGENCE_TIER.FAST);
  assert(shouldEscalate({ severity: ANALYSIS_SEVERITY.ANOMALOUS }).tier === INTELLIGENCE_TIER.REASONING);
  assert(shouldEscalate({ severity: ANALYSIS_SEVERITY.CRITICAL }).tier === INTELLIGENCE_TIER.CRITICAL);
  assert(shouldEscalate({ severity: "made_up" }).escalate === false, "an unknown severity escalates nowhere");
});

check("model output cannot carry an execution directive", () => {
  expectThrow(() => assertNoExecutableDirective({ intentToken: "x" }), "intelligence_output_executable");
  expectThrow(() => assertNoExecutableDirective({ sql: "DROP TABLE users" }), "intelligence_output_executable");
  expectThrow(() => assertNoExecutableDirective({ stepUpToken: "x" }), "intelligence_output_executable");
  expectThrow(() => assertNoExecutableDirective({ recommendedOperationId: "platform.invented" }),
    "intelligence_operation_unknown");
  assert(assertNoExecutableDirective({ recommendedOperationId: "ops.embed_jobs.reap_stale" }),
    "naming a registered operation is legible, not authorizing");
});

check("parsed intelligence output declares itself non-executable", () => {
  const parsed = parseIntelligenceOutput({
    summary: "Auth is degraded while Postgres is healthy.",
    classification: "dependency_anomaly",
    severity: ANALYSIS_SEVERITY.ANOMALOUS,
    confidence: 1.4,
    correlatedSystems: ["identity.main_auth"],
    evidenceRefs: ["cp_abc"],
    recommendedOperationId: "ops.embed_jobs.reap_stale",
  }, { tier: INTELLIGENCE_TIER.REASONING });
  assert(parsed.executable === false, "the parsed structure says so in a field");
  assert(parsed.confidence === 1, "confidence is clamped, not rejected");
  expectThrow(() => parseIntelligenceOutput({ severity: ANALYSIS_SEVERITY.ORDINARY }, { tier: "fast" }),
    "intelligence_output_incomplete");
});

// ═══════════════════════════════════════════════════════════════════════
// RECOMMENDATION — Core O
// ═══════════════════════════════════════════════════════════════════════

check("SCENARIO E — a recommendation authorizes nothing", () => {
  const observer = makeActor({ kind: ACTOR_KIND.OBSERVER, id: "obs" });
  const recommendation = makeRecommendation({
    actor: observer,
    recommendedOperationId: "platform.emergency.full_lockdown",
    scope: scopes.platform(),
    rationale: "Sustained write failures across every system.",
    confidence: 0.8,
    evidenceRefs: ["cp_1", "cp_2"],
  });
  assert(recommendation.status === RECOMMENDATION_STATUS.PROPOSED);
  assert(assertRecommendationCannotExecute(recommendation).length === 0,
    "a proposed recommendation holds no authorizing field");
  assert(recommendation.operationRisk === RISK_LEVEL.SECURITY_CRITICAL,
    "and it shows what acting on it would cost");
  assert(recommendation.operationRequirements.requiresExecutionIntent === true,
    "including that a human must still obtain an intent");
});

check("an approved recommendation STILL authorizes nothing", () => {
  const observer = makeActor({ kind: ACTOR_KIND.OBSERVER, id: "obs" });
  const proposed = makeRecommendation({
    actor: observer,
    recommendedOperationId: "ops.embed_jobs.reap_stale",
    scope: scopes.system("worker.embed"),
    rationale: "Locks are older than their lease.",
  });
  const approved = transitionRecommendation(proposed, RECOMMENDATION_STATUS.APPROVED, {
    approver: humanActor("root"),
  });
  assert(approved.status === RECOMMENDATION_STATUS.APPROVED);
  assert(assertRecommendationCannotExecute(approved).length === 0,
    "approval records a judgement, not a credential");
  assert(approved.executable === false && approved.authorizes === null);
});

check("a recommender cannot approve its own recommendation", () => {
  const observerAsHuman = humanActor("root", "same-identity");
  const proposed = makeRecommendation({
    actor: observerAsHuman,
    recommendedOperationId: "ops.embed_jobs.reap_stale",
    scope: scopes.system("worker.embed"),
    rationale: "Self-approval probe.",
  });
  expectThrow(() => transitionRecommendation(proposed, RECOMMENDATION_STATUS.APPROVED, {
    approver: observerAsHuman,
  }), "attribution_collapsed");
});

check("a recommendation must name a real operation and carry a reason", () => {
  const observer = makeActor({ kind: ACTOR_KIND.OBSERVER, id: "obs" });
  expectThrow(() => makeRecommendation({
    actor: observer, recommendedOperationId: "platform.invented",
    scope: scopes.platform(), rationale: "why",
  }), "recommendation_operation_unknown");
  expectThrow(() => makeRecommendation({
    actor: observer, scope: scopes.platform(), rationale: "  ",
  }), "recommendation_rationale_required");
});

check("only a human may approve, and dismissal needs a reason", () => {
  const observer = makeActor({ kind: ACTOR_KIND.OBSERVER, id: "obs" });
  const proposed = makeRecommendation({
    actor: observer, scope: scopes.platform(), rationale: "something",
  });
  expectThrow(() => transitionRecommendation(proposed, RECOMMENDATION_STATUS.APPROVED, {
    approver: makeActor({ kind: ACTOR_KIND.SYSTEM, id: "runner" }),
  }), "approver_must_be_human");
  expectThrow(() => transitionRecommendation(proposed, RECOMMENDATION_STATUS.DISMISSED, {}),
    "recommendation_dismissal_reason_required");
});

// ═══════════════════════════════════════════════════════════════════════
// AVAILABILITY — Core H
// ═══════════════════════════════════════════════════════════════════════

check("availability always carries a machine-readable reason", () => {
  const answer = availability(AVAILABILITY_STATE.DEPENDENCY_UNAVAILABLE, AVAILABILITY_REASON.DEPENDENCY_SYSTEM_UNAVAILABLE);
  assert(answer.reason === AVAILABILITY_REASON.DEPENDENCY_SYSTEM_UNAVAILABLE, "the reason is a token");
  assert(typeof answer.text === "string" && answer.text.length > 0, "with prose chosen by token");
  assert(answer.blocking === true, "and it blocks");
  expectThrow(() => availability("made_up", AVAILABILITY_REASON.OK), null);
  expectThrow(() => availability(AVAILABILITY_STATE.AVAILABLE, "made_up_reason"), null);

  const folded = foldAvailability([
    availability(AVAILABILITY_STATE.AVAILABLE, AVAILABILITY_REASON.OK),
    availability(AVAILABILITY_STATE.UNKNOWN, AVAILABILITY_REASON.COMPUTATION_FAILED),
  ]);
  assert(folded.state === AVAILABILITY_STATE.UNKNOWN,
    "unknown outranks available — a partly-guessed answer is not a determinate one");
});

check("dependency failure never becomes an ordinary false", () => {
  assert(AVAILABILITY_STATE.DEPENDENCY_UNAVAILABLE !== AVAILABILITY_STATE.UNAVAILABLE, "they are distinct states");
  const all = Object.values(AVAILABILITY_STATE);
  for (const named of ["not_implemented", "unsupported", "stale", "unknown", "unauthorized", "degraded"]) {
    assert(all.includes(named), `${named} must have its own name, not collapse into a boolean`);
  }
});

// ─── Report ─────────────────────────────────────────────────────────

console.log("\n=== Control-Plane Core Contract Tests (Phase 2) ===\n");
for (const result of results) {
  const icon = result.status === "PASS" ? "+" : "X";
  console.log(`  [${icon}] ${result.name}${result.error ? ` - ${result.error}` : ""}`);
}
if (compatibilityNotes.length) {
  console.log("\n  Phase 1 / Phase 2 vocabulary notes (not failures):");
  for (const note of compatibilityNotes) console.log(`    - ${note.replace(/^NOTE /, "")}`);
}
console.log(`\n  ${passed} passed, ${failed} failed, ${passed + failed} total\n`);

process.exit(failed > 0 ? 1 : 0);
