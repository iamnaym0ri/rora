/**
 * Phase 4 contract tests — the Verse drawbridge and the bounded operations.
 *
 * Plain node, imperative asserts, same harness as the Phase 2 contracts. Pure:
 * nothing here touches a database, which is the point — the whole
 * authorization path was built synchronous so that every expiry, revocation,
 * wrong-Verse and wrong-capability case can be driven with no I/O and therefore
 * cannot pass for an environmental reason.
 *
 * The sections in priority order:
 *
 *   MOAT + DRAWBRIDGE   §72's eleven cases, proven by exhaustion over the real
 *                       registry rather than as eleven hand-written asserts
 *   SUPPORT CONTRACT    liveness, bounds, capability closure, read-only posture
 *   RECONCILIATION      §75, including "historical unknown may remain unknown"
 *   OPERATION CATALOG   the registry invariants Phase 4 adds
 *   OBSERVER + RECOMMENDATION   unchanged, re-proven over the bigger registry
 */

import { isPrivPortalApiPath } from "../moderationArch/privilege/privPortalRouteAllowlist.js";
import { getAvailableActions } from "../moderationArch/privilege/privilegePolicyGate.js";

import {
  ACTOR_KIND,
  AVAILABILITY_REASON,
  GRANT_SOURCE,
  LIFECYCLE_STATE,
  EFFECT_STATE,
  RISK_LEVEL,
  delegateActor,
  getCapability,
  getOperation,
  humanBehind,
  listCapabilities,
  listOperations,
  makeActor,
  migrationBacklog,
  observerReadOnlyProof,
  resolveCapability,
  scopes,
  toAuditActor,
  verseMoatRegression,
} from "../controlPlaneArch/index.js";
import {
  operationCoverageBySystem,
  ownerGrantOperations,
} from "../controlPlaneArch/operationRegistry.js";
import { verseDrawbridgeRegression } from "../controlPlaneArch/authority.js";
import {
  RECONCILIATION_OUTCOME,
  RECONCILIATION_OUTCOMES,
  decideReconciliation,
  buildReconciliationRecord,
  reconciliationOptionsFor,
} from "../controlPlaneArch/reconciliation.js";
import {
  GRANT_DURATION,
  GRANT_STATE,
  SUPPORT_CAPABILITY,
  SUPPORT_CAPABILITY_IDS,
  SUPPORT_CAPABILITY_TEXT,
  SUPPORT_POSTURES,
  deriveGrantState,
  isGrantLive,
  normalizeCapabilities,
  normalizeDurationSeconds,
  normalizePurpose,
  toDelegation,
} from "../verseSupportArch/supportContract.js";
import {
  PAUSABLE_SCHEDULER_IDS,
  SCHEDULER_DESCRIPTOR,
} from "../roraArch/contracts/schedulerPause.js";

const results = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}
function check(name, fn) {
  try { fn(); results.push({ name, status: "PASS" }); passed++; }
  catch (error) { results.push({ name, status: "FAIL", error: error.message }); failed++; }
}
function expectThrow(fn, code) {
  try { fn(); } catch (error) {
    if (code && error.code !== code) throw new Error(`Expected ${code}, got ${error.code} (${error.message})`);
    return error;
  }
  throw new Error(`Expected a throw${code ? ` with code ${code}` : ""}`);
}

const VERSE = "701";
const OTHER_VERSE = "702";
const OPERATOR = "op-1";

function human(tier = "root", id = OPERATOR) {
  return makeActor({ kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id, tier, sessionId: "sess-1", label: "operator" });
}

function grantRow(overrides = {}) {
  const now = Date.now();
  return {
    id: 55,
    verse_id: VERSE,
    delegate_account_id: OPERATOR,
    granted_by_user_id: 28,
    purpose: "investigating a reported layout fault",
    posture: "read_only",
    status: "granted",
    effective_at: new Date(now - 60_000).toISOString(),
    expires_at: new Date(now + 3_600_000).toISOString(),
    revoked_at: null,
    ...overrides,
  };
}

function liveDelegation(capabilities = [SUPPORT_CAPABILITY.SUPPORT_READ], overrides = {}) {
  return toDelegation(grantRow(overrides), capabilities);
}

// ═══════════════════════════════════════════════════════════════════════
// THE MOAT AND THE DRAWBRIDGE — §72
// ═══════════════════════════════════════════════════════════════════════

check("§72 — the eleven drawbridge cases, proven over the real registry", () => {
  const failures = verseDrawbridgeRegression({ verseId: VERSE, otherVerseId: OTHER_VERSE, accountId: OPERATOR });
  assert(failures.length === 0, `drawbridge failures: ${JSON.stringify(failures, null, 1)}`);
});

check("no human tier reaches verse-internal, with OR without a grant in the request", () => {
  // The `withDelegation` half is Phase 4's addition: a live grant existing
  // somewhere must not make a PRIVILEGED_ACCOUNT actor owner-internal-capable.
  // Only a DELEGATE actor may use one.
  const breaches = verseMoatRegression();
  assert(breaches.length === 0, `moat breach: ${JSON.stringify(breaches)}`);
});

check("a delegate holds the owner grant and NOT the human tier", () => {
  const delegation = liveDelegation();
  const delegate = delegateActor({ humanActor: human("root"), delegation });
  assert(delegate.kind === ACTOR_KIND.VERSE_OWNER_DELEGATE, "authority origin is the kind");
  assert(delegate.tier === null, "a delegate carries no tier");
  assert(delegate.id === OPERATOR, "and the human's account id, so it stays attributable");
  assert(delegate.onBehalfOf.tier === "root", "with the human preserved intact");

  // The consequence: a Root operator acting as a delegate cannot reach a
  // PLATFORM capability, because at this point their tier does not exist.
  const platform = resolveCapability({
    actor: delegate, capabilityId: "platform.emergency.manage", scope: scopes.platform(), delegation,
  });
  assert(!platform.allowed, "a delegate must not reach a platform capability");
  assert(platform.reason === AVAILABILITY_REASON.ACTOR_KIND_NOT_PERMITTED, `got ${platform.reason}`);
});

check("a grant cannot be attached to an operator it was not issued to", () => {
  expectThrow(
    () => delegateActor({ humanActor: human("root", "someone-else"), delegation: liveDelegation() }),
    "delegate_grant_mismatch",
  );
  expectThrow(
    () => delegateActor({ humanActor: makeActor({ kind: ACTOR_KIND.OBSERVER, id: "obs" }), delegation: liveDelegation() }),
    "delegate_requires_human",
  );
});

check("a delegate stays the audit actor — the operator is never erased", () => {
  const delegate = delegateActor({ humanActor: human("admin"), delegation: liveDelegation() });
  const projected = toAuditActor(delegate);
  // NOT projected onto `system` as the observer is. §30/§66: the human did it.
  assert(projected.audit.actorKind === "privileged_account", "the durable actor is the human");
  assert(projected.audit.actorAccountId === OPERATOR, "with their account id");
  assert(projected.audit.actorTier === "admin", "and their tier");
  assert(projected.controlPlaneActor.authoritySource === "verse_owner_grant",
    "while the sidecar names the grant as the authority, not the tier");
  assert(projected.controlPlaneActor.grantId === "55", "and which grant");
  assert(humanBehind(delegate).id === OPERATOR, "humanBehind resolves the operator");
});

check("§54 — every deny case, one capability at a time", () => {
  const delegate = delegateActor({ humanActor: human("root"), delegation: liveDelegation() });
  const internal = scopes.verseInternal(VERSE);
  const cap = "verse.internal.support_read";

  const cases = [
    ["expired grant", liveDelegation([SUPPORT_CAPABILITY.SUPPORT_READ], {
      expires_at: new Date(Date.now() - 1000).toISOString(),
    })],
    ["revoked grant", liveDelegation([SUPPORT_CAPABILITY.SUPPORT_READ], {
      status: "revoked", revoked_at: new Date().toISOString(),
    })],
    ["not yet effective", liveDelegation([SUPPORT_CAPABILITY.SUPPORT_READ], {
      effective_at: new Date(Date.now() + 600_000).toISOString(),
    })],
    ["grant for another operator", liveDelegation([SUPPORT_CAPABILITY.SUPPORT_READ], {
      delegate_account_id: "different-operator",
    })],
    ["no grant at all", null],
  ];
  for (const [label, delegation] of cases) {
    const decision = resolveCapability({ actor: delegate, capabilityId: cap, scope: internal, delegation });
    assert(!decision.allowed, `${label} must be denied`);
  }

  // Wrong capability: a live grant naming a DIFFERENT read.
  const otherOnly = liveDelegation([SUPPORT_CAPABILITY.RESOURCE_READ]);
  const wrongCap = resolveCapability({ actor: delegate, capabilityId: cap, scope: internal, delegation: otherOnly });
  assert(!wrongCap.allowed, "a grant is a set, not a door");
  assert(wrongCap.detail?.delegationState === "capability_not_granted", `got ${JSON.stringify(wrongCap.detail)}`);

  // Wrong Verse.
  const wrongVerse = resolveCapability({
    actor: { ...delegate, verseId: OTHER_VERSE }, capabilityId: cap,
    scope: scopes.verseInternal(OTHER_VERSE), delegation: liveDelegation(),
  });
  assert(!wrongVerse.allowed, "a grant on one Verse does not reach another");
  assert(wrongVerse.detail?.delegationState === "grant_is_for_a_different_verse", `got ${JSON.stringify(wrongVerse.detail)}`);
});

check("§54 — the allow case, and only for the granted capability", () => {
  const delegation = liveDelegation([SUPPORT_CAPABILITY.SUPPORT_READ, SUPPORT_CAPABILITY.CONFIG_READ]);
  const delegate = delegateActor({ humanActor: human("mod"), delegation });
  const internal = scopes.verseInternal(VERSE);

  for (const granted of [SUPPORT_CAPABILITY.SUPPORT_READ, SUPPORT_CAPABILITY.CONFIG_READ]) {
    const decision = resolveCapability({ actor: delegate, capabilityId: granted, scope: internal, delegation });
    assert(decision.allowed, `${granted} was granted and must be allowed`);
    assert(decision.detail.grantId === "55", "and the decision records which grant authorised it");
  }
  for (const notGranted of [SUPPORT_CAPABILITY.RESOURCE_READ, SUPPORT_CAPABILITY.BINDING_READ]) {
    const decision = resolveCapability({ actor: delegate, capabilityId: notGranted, scope: internal, delegation });
    assert(!decision.allowed, `${notGranted} was not granted and must be denied`);
  }
});

check("SERVICE ROLE ALONE IS NOT AN AUTHORITY PATH", () => {
  // §72's last case and §56's rule. There is no actor kind that means "the
  // backend"; a system identity reaches the platform plane and nothing else.
  const system = makeActor({ kind: ACTOR_KIND.SYSTEM, id: "backend" });
  for (const capability of listCapabilities()) {
    const decision = resolveCapability({
      actor: system, capabilityId: capability.capabilityId, scope: scopes.verseInternal(VERSE),
      delegation: liveDelegation(SUPPORT_CAPABILITY_IDS),
    });
    assert(!decision.allowed, `a system actor reached ${capability.capabilityId}`);
  }
});

// ═══════════════════════════════════════════════════════════════════════
// THE SUPPORT CONTRACT — §19–§26, §53
// ═══════════════════════════════════════════════════════════════════════

check("grant liveness is derived from the clock, never stored", () => {
  const now = Date.now();
  assert(deriveGrantState(grantRow()) === GRANT_STATE.ACTIVE);
  assert(deriveGrantState(grantRow({ expires_at: new Date(now - 1).toISOString() })) === GRANT_STATE.EXPIRED);
  assert(deriveGrantState(grantRow({ effective_at: new Date(now + 60_000).toISOString() })) === GRANT_STATE.NOT_YET_EFFECTIVE);
  assert(deriveGrantState(grantRow({ status: "revoked", revoked_at: new Date().toISOString() })) === GRANT_STATE.REVOKED);
  // Revocation is checked BEFORE expiry, so a revoked grant reads as revoked
  // forever rather than becoming "expired" once its window passes.
  const revokedAndExpired = grantRow({
    status: "revoked", revoked_at: new Date(now - 7200_000).toISOString(), expires_at: new Date(now - 1).toISOString(),
  });
  assert(deriveGrantState(revokedAndExpired) === GRANT_STATE.REVOKED, "the owner took it back, and history should say so");
  assert(!isGrantLive(grantRow({ expires_at: new Date(now - 1).toISOString() })));
});

check("§26 — Root cannot extend an owner grant, because nothing can", () => {
  // There is no function anywhere that lengthens a grant. The contract exposes
  // create, derive and project; extension is not in the vocabulary at all.
  const contractExports = Object.keys({
    GRANT_DURATION, GRANT_STATE, SUPPORT_CAPABILITY, deriveGrantState, isGrantLive,
    normalizeCapabilities, normalizeDurationSeconds, normalizePurpose, toDelegation,
  });
  for (const name of contractExports) {
    assert(!/extend|renew|prolong/i.test(name), `the support contract exposes ${name}`);
  }
  // And an expired grant is dead regardless of who holds it.
  const expired = liveDelegation(SUPPORT_CAPABILITY_IDS, { expires_at: new Date(Date.now() - 1).toISOString() });
  for (const tier of ["mod", "admin", "root"]) {
    const delegate = delegateActor({ humanActor: human(tier), delegation: expired });
    const decision = resolveCapability({
      actor: delegate, capabilityId: "verse.internal.support_read",
      scope: scopes.verseInternal(VERSE), delegation: expired,
    });
    assert(!decision.allowed, `${tier} used an expired grant`);
  }
});

check("§25 — read-only is structural, not a flag that could be flipped", () => {
  assert(SUPPORT_POSTURES.length === 1 && SUPPORT_POSTURES[0] === "read_only",
    "there is exactly one posture, and it is read-only");
  for (const id of SUPPORT_CAPABILITY_IDS) {
    assert(/_read$/.test(id), `${id} is not a read capability`);
    assert(SUPPORT_CAPABILITY_TEXT[id]?.label, `${id} has no owner-facing wording`);
    assert(SUPPORT_CAPABILITY_TEXT[id]?.detail, `${id} has no owner-facing detail`);
  }
  // And no registered capability satisfiable by an owner grant is a mutation.
  for (const capability of listCapabilities()) {
    if (!capability.grantSources.has(GRANT_SOURCE.VERSE_OWNER_GRANT)) continue;
    assert(/_read$/.test(capability.capabilityId), `${capability.capabilityId} is grantable and is not a read`);
  }
});

check("§53 — durations are bounded, and out-of-bounds is refused not clamped", () => {
  assert(normalizeDurationSeconds(3600) === 3600);
  assert(normalizeDurationSeconds(7 * 86400) === 604800);
  expectThrow(() => normalizeDurationSeconds(60), "support_duration_out_of_bounds");
  expectThrow(() => normalizeDurationSeconds(30 * 86400), "support_duration_out_of_bounds");
  expectThrow(() => normalizeDurationSeconds("forever"), "support_duration_invalid");
  assert(GRANT_DURATION.PRESETS.some((p) => p.exceptional), "the longest preset is marked exceptional");
});

check("a grant must name real capabilities and a real purpose", () => {
  assert(normalizeCapabilities([SUPPORT_CAPABILITY.CONFIG_READ, SUPPORT_CAPABILITY.CONFIG_READ]).length === 1,
    "duplicates collapse");
  expectThrow(() => normalizeCapabilities([]), "support_capability_required");
  expectThrow(() => normalizeCapabilities(["platform.emergency.manage"]), "support_capability_unknown");
  expectThrow(() => normalizePurpose("hm"), "support_purpose_required");
  assert(normalizePurpose("  investigating a reported layout fault  ").length > 12, "a real purpose survives");
});

// ═══════════════════════════════════════════════════════════════════════
// RECONCILIATION — §38–§40, §75
// ═══════════════════════════════════════════════════════════════════════

const openRun = (overrides = {}) => ({
  id: 19, lifecycle_state: LIFECYCLE_STATE.FAILED_AFTER_EFFECT, effect_state: EFFECT_STATE.EFFECT_POSSIBLE, ...overrides,
});

check("§75 — a completed run cannot be randomly reconciled", () => {
  const error = expectThrow(() => decideReconciliation({
    run: openRun({ lifecycle_state: LIFECYCLE_STATE.COMPLETED, effect_state: EFFECT_STATE.EFFECT_APPLIED }),
    outcome: RECONCILIATION_OUTCOME.EFFECT_CONFIRMED_ABSENT,
    finding: "I decided it did not happen after all.",
  }), "run_not_reconcilable");
  assert(error.status === 409);
  assert(reconciliationOptionsFor({ lifecycle_state: LIFECYCLE_STATE.COMPLETED }).reconcilable === false);
});

check("§75 — failed_before_effect is not treated as effect applied", () => {
  expectThrow(() => decideReconciliation({
    run: openRun({ lifecycle_state: LIFECYCLE_STATE.FAILED_BEFORE_EFFECT, effect_state: EFFECT_STATE.NO_EFFECT }),
    outcome: RECONCILIATION_OUTCOME.EFFECT_CONFIRMED_APPLIED,
    finding: "read the durable state back and it is in place",
  }), "run_not_reconcilable");
});

check("§75 — a claim of knowledge requires evidence", () => {
  expectThrow(() => decideReconciliation({
    run: openRun(), outcome: RECONCILIATION_OUTCOME.EFFECT_CONFIRMED_APPLIED, finding: "yes",
  }), "reconciliation_finding_required");
  // `still_unknown` may be short — an operator who could not tell has little
  // to write, and demanding a paragraph would push them toward a false claim.
  const unknown = decideReconciliation({
    run: openRun(), outcome: RECONCILIATION_OUTCOME.STILL_UNKNOWN, finding: "checked the emergency state; unreadable",
  });
  assert(unknown.terminal === false, "still_unknown leaves the run open");
  assert(unknown.lifecycleState === LIFECYCLE_STATE.RECONCILIATION_REQUIRED);
});

check("§40 — three of six outcomes leave the run open, and that is the design", () => {
  const open = [];
  const terminal = [];
  for (const outcome of RECONCILIATION_OUTCOMES) {
    const decision = decideReconciliation({
      run: openRun(), outcome,
      finding: "re-read the durable state and compared it with the intended effect",
    });
    (decision.terminal ? terminal : open).push(outcome);
    // Every produced pair must satisfy the run-state invariants.
    assert(decision.lifecycleState && decision.effectState, `${outcome} produced no state`);
  }
  assert(open.length === 3 && terminal.length === 3, `open=${open.join(",")} terminal=${terminal.join(",")}`);
  assert(open.includes(RECONCILIATION_OUTCOME.STILL_UNKNOWN), "uncertainty stays uncertain");
});

check("a reconciliation cannot claim a run did nothing when its history says otherwise", () => {
  // `effect_confirmed_absent` produces `effect_reverted`, NOT `no_effect`:
  // `assertConsistent` refuses reconciled+no_effect for a run that arrived from
  // failed_after_effect, and the finding is what records what was established.
  const decision = decideReconciliation({
    run: openRun(), outcome: RECONCILIATION_OUTCOME.EFFECT_CONFIRMED_ABSENT,
    finding: "read the emergency state back; it is normal, so the lockdown never took",
  });
  assert(decision.effectState !== EFFECT_STATE.NO_EFFECT, "the durable trace of the attempt stays honest");
  assert(decision.lifecycleState === LIFECYCLE_STATE.RECONCILED);
});

check("the reconciliation record names the human who made it", () => {
  const decision = decideReconciliation({
    run: openRun(), outcome: RECONCILIATION_OUTCOME.EFFECT_REVERTED,
    finding: "deactivated the emergency state manually and confirmed reads resumed",
  });
  const record = buildReconciliationRecord({ decision, actor: human("admin"), correlationId: "cp_abc" });
  assert(record.reconciledBy.accountId === OPERATOR && record.reconciledBy.tier === "admin",
    "§66: never collapse the identities");
  assert(record.status === "resolved");
  assert(record.correlationId === "cp_abc", "and links back into the evidence chain");
});

// ═══════════════════════════════════════════════════════════════════════
// THE OPERATION CATALOG — §7, §47, §63
// ═══════════════════════════════════════════════════════════════════════

check("§7 — the migration backlog shrank and every survivor says why", () => {
  const backlog = migrationBacklog();
  assert(backlog.length <= 2, `expected at most 2 declared operations, found ${backlog.length}`);
  for (const entry of backlog) {
    assert(entry.blockedBy, `${entry.operationId} does not say what blocks it`);
    assert(entry.note && entry.note.length > 80, `${entry.operationId}'s reason is too thin to be a reason`);
  }
  const engine = listOperations().filter((op) => op.migrationStatus === "engine");
  assert(engine.length >= 20, `expected the engine to run most operations, found ${engine.length}`);
});

check("every verse-internal operation is structurally grant-gated", () => {
  const ownerOps = ownerGrantOperations();
  assert(ownerOps.length === 4, `expected four owner-granted reads, found ${ownerOps.length}`);
  for (const operation of ownerOps) {
    const capability = getCapability(operation.capability);
    assert(capability.minTier === null, `${operation.operationId} has a tier floor`);
    assert(capability.grantSources.has(GRANT_SOURCE.VERSE_OWNER_GRANT), `${operation.operationId} does not need a grant`);
    assert(operation.scopeType === "verse-internal", `${operation.operationId} is not owner-internal`);
    assert(operation.risk === RISK_LEVEL.SENSITIVE_READ, `${operation.operationId} must be a sensitive read`);
    assert(operation.adapter, `${operation.operationId} must have an adapter or it cannot be granted`);
  }
});

check("no operation above a routine mutation is generically invokable", () => {
  for (const operation of listOperations()) {
    if (operation.genericInvocation !== "allowed") continue;
    assert([RISK_LEVEL.READ_ONLY, RISK_LEVEL.SENSITIVE_READ, RISK_LEVEL.ROUTINE_MUTATION].includes(operation.risk),
      `${operation.operationId} is ${operation.risk} and generically invokable`);
  }
});

check("§47 — every system can answer whether Admin can operate it", () => {
  const coverage = operationCoverageBySystem();
  assert(coverage.length >= 10, `expected operations across many systems, found ${coverage.length}`);
  const operable = coverage.filter((entry) => entry.engine > 0);
  assert(operable.length >= 8, `expected at least eight operable systems, found ${operable.length}`);
});

check("ANTI-DRIFT — every Phase 4 action exists in the Phase 1 policy gate", () => {
  const rootActions = new Set(getAvailableActions("root"));
  for (const capability of listCapabilities()) {
    for (const action of capability.actions) {
      assert(rootActions.has(action), `capability ${capability.capabilityId} names unknown action "${action}"`);
    }
  }
  for (const operation of listOperations()) {
    if (!operation.action) continue;
    assert(rootActions.has(operation.action), `operation ${operation.operationId} names unknown action "${operation.action}"`);
  }
});

check("REGISTRY AS TRUTH — every Phase 4 route is admitted by the edge allowlist", () => {
  for (const path of [
    "/control-plane/coverage", "/control-plane/verses", "/control-plane/verses/237",
    "/control-plane/verses/237/support", "/control-plane/verse-support",
    "/control-plane/verse-support/requests", "/control-plane/verse-support/read/verse.support.config_read",
    "/control-plane/runs/19", "/control-plane/runs/19/reconcile",
    "/control-plane/operations/ops.embed_jobs.retry_failed",
  ]) {
    assert(isPrivPortalApiPath(path), `allowlist refuses ${path}`);
  }
  for (const path of ["/control-plane/verse-support/read", "/control-plane/runs/19/delete", "/control-plane/verses/abc"]) {
    assert(!isPrivPortalApiPath(path), `allowlist admits ${path}`);
  }
  for (const operation of listOperations()) {
    if (!operation.httpPath) continue;
    const concrete = operation.httpPath.replace(/:[A-Za-z]+/g, "123");
    assert(isPrivPortalApiPath(concrete), `${operation.operationId} declares an unroutable path ${operation.httpPath}`);
  }
});

check("a pausable scheduler is one something actually reads", () => {
  // Four as of the closure phase. The number is asserted rather than the
  // membership so that adding a fifth is a deliberate edit here — which is the
  // point: a pause key is a promise that something reads it, and the reader
  // must arrive in the same change as the key.
  assert(PAUSABLE_SCHEDULER_IDS.length === 4, "the pause vocabulary is closed");
  for (const id of PAUSABLE_SCHEDULER_IDS) {
    const descriptor = SCHEDULER_DESCRIPTOR[id];
    assert(descriptor?.module, `${id} does not name the module that consults it`);
    assert(descriptor?.effect, `${id} does not say what pausing it does`);
    assert(descriptor?.systemId, `${id} is not bound to a registered system`);
  }
});

// ═══════════════════════════════════════════════════════════════════════
// UNCHANGED BOUNDARIES — §43, §44, §73
// ═══════════════════════════════════════════════════════════════════════

check("§73 — the observer still executes nothing, over the BIGGER registry", () => {
  const violations = observerReadOnlyProof();
  assert(violations.length === 0, `observer can invoke: ${JSON.stringify(violations)}`);
  // And the proof genuinely covers the new operations rather than an old list.
  assert(listOperations().length >= 26, "the proof must run over the full Phase 4 registry");
});

check("§43 — no mutating capability admits the observer", () => {
  for (const capability of listCapabilities()) {
    if (!capability.allowedActorKinds.has(ACTOR_KIND.OBSERVER)) continue;
    assert(/\.(read|inspect)$|observation\.publish|recommendation\.submit/.test(capability.capabilityId),
      `${capability.capabilityId} admits the observer and is not a read`);
  }
});

check("§44 — an automation actor with no policy still reaches nothing", () => {
  // Phase 5 implemented the automation actor, so this assertion changed meaning
  // rather than becoming obsolete: it now proves that the POLICY is what grants
  // authority, not the actor kind. An automation actor carrying no policy holds
  // `automation_policy` as its only grant source and no granted scope at all,
  // so it is refused everywhere — including, deliberately, while a live owner
  // grant is present in the same request.
  const automation = makeActor({ kind: ACTOR_KIND.AUTOMATION, id: "runner" });
  for (const capability of listCapabilities()) {
    for (const scope of [scopes.platform(), scopes.verseInternal(VERSE), scopes.system("worker.embed")]) {
      const decision = resolveCapability({
        actor: automation, capabilityId: capability.capabilityId, scope,
        delegation: liveDelegation(SUPPORT_CAPABILITY_IDS),
      });
      assert(!decision.allowed, `automation reached ${capability.capabilityId}`);
    }
  }
});

check("§74 — a recommendation is still not a credential", () => {
  // A recommendation names an operation. The engine's execute signature has no
  // recommendation parameter, so there is no wire — asserted here by reading
  // the registry rather than by trusting the absence.
  const recommendable = listOperations().map((op) => op.operationId);
  assert(recommendable.includes("ops.embed_jobs.retry_failed"),
    "the new operations are nameable by a recommendation");
  const op = getOperation("ops.embed_jobs.retry_failed");
  assert(!("recommendationId" in op) && !("approvedRecommendation" in op),
    "an operation definition carries no recommendation field");
});

// ─── Report ─────────────────────────────────────────────────────────

console.log("\n=== Phase 4 — Verse Drawbridge & Bounded Operations ===\n");
for (const result of results) {
  console.log(`  [${result.status === "PASS" ? "+" : "X"}] ${result.name}${result.error ? ` - ${result.error}` : ""}`);
}
console.log(`\n  ${passed} passed, ${failed} failed, ${passed + failed} total\n`);
process.exit(failed > 0 ? 1 : 0);
