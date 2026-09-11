// RORA CONTROL PLANE — Phase 2, §31. The API.
//
// Mounted at `/control-plane` from `privilegeRouter.js`, which means the parent
// router has already run the concealed-path check, the production route
// allowlist, CSRF and `privilegeSessionMiddleware`. Nothing here is publicly
// reachable, and nothing here trusts the browser: §31's "browser route guards
// remain UX only" is why every handler re-derives authority from the session
// rather than from anything the client sent.
//
// ─── WHY THE REGISTRY READS ARE NOT REGISTERED OPERATIONS ───────────────────
//
// `platform.control_plane.read` is a capability, and the three GET handlers
// below check it — but there is no `platform.control_plane.describe` operation
// in the registry. Registering one would make `operationRegistry` import a
// projection module that imports `operationRegistry`, and breaking that cycle
// with a lazy import would be paying for a circular dependency to describe a
// circular dependency. The control plane describing ITSELF is not a domain
// command; it is the catalog being read.
//
// ─── AND WHY THE GENERIC EXECUTE ENDPOINT IS NARROW ─────────────────────────
//
// It dispatches over a CLOSED registry and the engine enforces everything an
// operation declares — but `viaGenericEndpoint: true` makes the engine refuse
// any operation whose `genericInvocation` is not `allowed`, which the registry
// forbids for anything above `routine_mutation`. So this endpoint can run a
// readiness inspection and a stale-lock reap. It cannot run a lockdown, and it
// could not be made to by a request.

import { Router } from "express";
import { assertCan } from "../privilegePolicyGate.js";
import * as opsRunLedger from "../opsRunLedgerService.js";
import { describePage, parseEnum, parseIdentifier, parseInstant, parsePage } from "../privQueryContract.js";
import { PRIV_TOPIC, buildRunTopic } from "../privStreamContract.js";
import { notifyPrivilegedChange } from "../privStreamRouter.js";
import { logger } from "../../../shared/logger.js";

import { actorFromPrivilegedRequest, delegateActor } from "../../../controlPlaneArch/actor.js";
import { getOperation } from "../../../controlPlaneArch/operationRegistry.js";
import { loadDelegation, supportModel } from "../../../verseSupportArch/supportService.js";
import { capabilitiesFor, resolveCapability } from "../../../controlPlaneArch/authority.js";
import { listCapabilities, projectCapability } from "../../../controlPlaneArch/capabilityRegistry.js";
import { describeIntelligenceContract } from "../../../controlPlaneArch/intelligence.js";
import { describeObserverContract, observerReadOnlyProof } from "../../../controlPlaneArch/observerContract.js";
import {
  COLLECTION_MECHANISM,
  HEALTH_STATE,
  HEALTH_TEXT,
  OBSERVATION_KIND,
} from "../../../controlPlaneArch/observation.js";
import {
  discoverOperations,
  executeOperation,
  operationAvailability,
  previewOperation,
} from "../../../controlPlaneArch/operationEngine.js";
import * as operationProjection from "../../../controlPlaneArch/operationRegistry.js";
import { migrationBacklog, operationCoverageBySystem, ownerGrantOperations } from "../../../controlPlaneArch/operationRegistry.js";
import { RISK_POLICY } from "../../../controlPlaneArch/risk.js";
import { EFFECT_STATE, LIFECYCLE_STATE } from "../../../controlPlaneArch/runState.js";
import { scopes } from "../../../controlPlaneArch/scope.js";
import {
  dependencyClosure,
  dependentClosure,
  getSystem,
  listObservationSources,
  listSystems,
  projectSystem,
} from "../../../controlPlaneArch/systemRegistry.js";
import { observerModel } from "../../../observerArch/model.js";
import { createIntelligenceReadModel } from "../../../intelligenceArch/adminReadModel.mjs";
import { incidentService } from "../../../incidentArch/incidentService.js";
import { policyModel } from "../../../automationArch/policyModel.js";
import { policyService } from "../../../automationArch/policyService.js";
import { containmentService } from "../../../verseSupportArch/verseContainmentService.js";
import { describeContainment } from "../../../verseSupportArch/verseContainmentGate.js";
import { describeAutomationContract } from "../../../controlPlaneArch/automationContract.js";
import { observerService } from "../../../observerArch/observerService.js";
import { reviewRecommendation } from "../../../observerArch/recommendationService.js";

const router = Router();

function respondError(res, err) {
  const status = err.status || 500;
  if (status >= 500) {
    logger.error({ err, context: "controlPlaneRouter" }, "control-plane request failed");
  }
  return res.status(status).json({
    error: err.message,
    code: err.code || null,
    detail: err.detail || null,
    // Even a failure carries its evidence trail, so an operator can quote a
    // correlation id when reporting that a control failed.
    evidence: err.evidence || null,
  });
}

/** Every read on this router is gated by the same registry-read action. */
function assertRegistryRead(req) {
  assertCan(req.privilegedActor, "view_control_plane", {
    ipAddress: req.ip,
    sessionId: req.privilegedSession?.id,
  });
  return actorFromPrivilegedRequest(req);
}

/**
 * PHASE 5 — a second gate on a direct read.
 *
 * `assertRegistryRead` proves the operator may see the control plane at all.
 * That is not the same question as whether they may see THIS. Automation policy
 * is admin's, incidents are mod's, and containment history is admin's; a `mod`
 * holding `view_control_plane` must not reach the policy store merely because
 * the handler forgot to ask. Reads served directly therefore ask the capability
 * registry the same question `executeOperation` would have asked.
 */
function assertCapability(actor, capabilityId, scope = scopes.platform()) {
  const decision = resolveCapability({ actor, capabilityId, scope });
  if (!decision.allowed) {
    throw Object.assign(new Error(decision.availability.text), {
      status: 403, code: decision.reason, detail: decision.detail,
    });
  }
  return decision;
}

// ─── Overview ───────────────────────────────────────────────────────

router.get("/overview", (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    const operations = discoverOperations(actor);
    return res.json({
      actor: { kind: actor.kind, tier: actor.tier, id: actor.id },
      counts: {
        systems: listSystems().length,
        capabilities: listCapabilities().length,
        operations: operations.length,
        engineMigratedOperations: operations.filter((op) => op.migrationStatus === "engine").length,
        declaredOperations: operations.filter((op) => op.migrationStatus === "declared").length,
        observationSources: listObservationSources().length,
        implementedObservationSources: listObservationSources({ onlyImplemented: true }).length,
      },
      // The remaining migration work, served as data rather than described in a
      // report nobody re-reads.
      migrationBacklog: migrationBacklog(),
    });
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── Systems and the dependency graph ───────────────────────────────

router.get("/systems", (req, res) => {
  try {
    assertRegistryRead(req);
    return res.json({ systems: listSystems().map(projectSystem) });
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/systems/:systemId", async (req, res) => {
  try {
    assertRegistryRead(req);
    const system = getSystem(req.params.systemId);
    const [healthSnapshot, anomalies, recommendations] = await Promise.all([
      observerService.health(),
      observerModel.listAnomalies({ systemId: system.systemId, limit: 25 }),
      observerModel.listRecommendations({ systemScope: system.systemId, limit: 25 }),
    ]);
    return res.json({
      system: projectSystem(system),
      dependencyClosure: dependencyClosure(system.systemId).map((s) => s.systemId),
      dependentClosure: dependentClosure(system.systemId).map((s) => s.systemId),
      capabilities: listCapabilities()
        .filter((capability) => capability.system === system.systemId)
        .map(projectCapability),
      health: healthSnapshot.systems.find((entry) => entry.system.systemId === system.systemId)?.health || null,
      recentObservations: healthSnapshot.systems.find((entry) => entry.system.systemId === system.systemId)?.observations || [],
      recentAnomalies: anomalies,
      recentRecommendations: recommendations,
    });
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── Intelligence Core economics ───────────────────────────────────
//
// Reads only. The canonical truth is the raw ledger; these shape bounded
// responses and preserve the three-state discipline — `ok`, `unavailable` and
// `not_applicable` are different answers and none of them is zero.
//
// Gated by `view_intelligence_economics` (admin tier, root inherits) rather
// than by `view_control_plane`, so the audit record distinguishes "read the
// control plane" from "read what Rora spends".
//
// Mutations are NOT here. Routing, model policy, pricing and provider
// enablement are root-only and ride the executeOperation / typed-approval
// ladder, as the file's own rule at the foot of this section requires: reads
// are served directly, writes always go through a durable run.

const intelligenceReadModel = createIntelligenceReadModel();

function assertIntelligenceRead(req) {
  assertCan(req.privilegedActor, "view_intelligence_economics", {
    ipAddress: req.ip,
    sessionId: req.privilegedSession?.id,
  });
  return actorFromPrivilegedRequest(req);
}

function boundedHours(value, fallback, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(1, Math.round(parsed)));
}

router.get("/intelligence/economics", async (req, res) => {
  try {
    assertIntelligenceRead(req);
    return res.json(await intelligenceReadModel.economics({
      hours: boundedHours(req.query.hours, 24, 720),
    }));
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/intelligence/reliability", async (req, res) => {
  try {
    assertIntelligenceRead(req);
    return res.json(await intelligenceReadModel.reliability({
      hours: boundedHours(req.query.hours, 24, 720),
    }));
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/intelligence/routing", async (req, res) => {
  try {
    assertIntelligenceRead(req);
    return res.json(await intelligenceReadModel.routing());
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/intelligence/health", async (req, res) => {
  try {
    assertIntelligenceRead(req);
    return res.json(await intelligenceReadModel.health({
      hours: boundedHours(req.query.hours, 24, 720),
    }));
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/intelligence/accounting-gaps", async (req, res) => {
  try {
    assertIntelligenceRead(req);
    return res.json(await intelligenceReadModel.accountingGaps({
      hours: boundedHours(req.query.hours, 168, 8760),
    }));
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── Phase 3 observability ─────────────────────────────────────────

router.get("/health", async (req, res) => {
  try {
    assertRegistryRead(req);
    return res.json(await observerService.health());
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/observations", async (req, res) => {
  try {
    assertRegistryRead(req);
    if (req.query.systemId) getSystem(String(req.query.systemId));
    const observations = await observerModel.listObservations({
      systemId: req.query.systemId || null,
      sourceId: req.query.sourceId || null,
      before: req.query.before || null,
      limit: req.query.limit || 200,
    });
    return res.json({ observations });
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/observer", async (req, res) => {
  try {
    assertRegistryRead(req);
    const [runtime, runs, openOperationRuns] = await Promise.all([
      observerService.runtimeStatus(),
      observerModel.listRuns({ limit: req.query.limit || 50 }),
      opsRunLedger.openRuns({ limit: 50 }),
    ]);
    return res.json({
      contract: describeObserverContract(),
      runtime,
      runs,
      readOnlyProof: observerReadOnlyProof(),
      historicalOperationUncertainty: openOperationRuns,
    });
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/anomalies", async (req, res) => {
  try {
    assertRegistryRead(req);
    if (req.query.systemId) getSystem(String(req.query.systemId));
    return res.json({ anomalies: await observerModel.listAnomalies({ systemId: req.query.systemId || null, status: req.query.status || null, limit: req.query.limit || 100 }) });
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/anomalies/:anomalyId", async (req, res) => {
  try {
    assertRegistryRead(req);
    const anomalies = await observerModel.listAnomalies({ limit: 500 });
    const anomaly = anomalies.find((entry) => entry.id === req.params.anomalyId);
    if (!anomaly) throw Object.assign(new Error("Anomaly not found"), { code: "anomaly_not_found", status: 404 });
    const [analyses, recommendations, observations] = await Promise.all([
      observerModel.listAnalyses({ anomalyId: anomaly.id, limit: 50 }),
      observerModel.listRecommendations({ systemScope: anomaly.system_id, limit: 50 }),
      observerModel.listObservations({ systemId: anomaly.system_id, limit: 100 }),
    ]);
    return res.json({ anomaly, analyses, recommendations: recommendations.filter((entry) => entry.anomaly_id === anomaly.id), observations });
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/analyses", async (req, res) => {
  try {
    assertRegistryRead(req);
    return res.json({ analyses: await observerModel.listAnalyses({ anomalyId: req.query.anomalyId || null, limit: req.query.limit || 100 }) });
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/reports", async (req, res) => {
  try {
    assertRegistryRead(req);
    return res.json({ reports: await observerModel.listReports({ limit: req.query.limit || 100 }) });
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/recommendations", async (req, res) => {
  try {
    assertRegistryRead(req);
    return res.json({ recommendations: await observerModel.listRecommendations({ status: req.query.status || null, limit: req.query.limit || 100 }) });
  } catch (err) {
    return respondError(res, err);
  }
});

router.post("/recommendations/:recommendationId/review", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_observer_recommendations", {
      ipAddress: req.ip,
      sessionId: req.privilegedSession?.id,
    });
    const actor = actorFromPrivilegedRequest(req);
    const row = await observerModel.getRecommendation(req.params.recommendationId);
    if (!row) throw Object.assign(new Error("Recommendation not found"), { code: "recommendation_not_found", status: 404 });
    const scope = row.scope_ref;
    const decision = resolveCapability({ actor, capabilityId: "platform.recommendation.review", scope });
    if (!decision.allowed) throw Object.assign(new Error(`Recommendation review denied: ${decision.reason}`), { code: "recommendation_review_denied", status: 403 });
    const recommendation = await reviewRecommendation({
      model: observerModel,
      row,
      action: req.body?.action,
      approver: actor,
      reason: req.body?.reason || null,
    });
    return res.json({ recommendation, executed: false, authorizes: null });
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── Capabilities ───────────────────────────────────────────────────

router.get("/capabilities", (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    const decisions = new Map(capabilitiesFor(actor).map((entry) => [entry.capabilityId, entry]));
    return res.json({
      capabilities: listCapabilities().map((capability) => ({
        ...projectCapability(capability),
        // The actor's OWN decision, computed server-side. The browser renders
        // it; it does not derive it.
        decision: decisions.get(capability.capabilityId) || null,
      })),
    });
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── Operations ─────────────────────────────────────────────────────

router.get("/operations", (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    return res.json({ operations: discoverOperations(actor), riskPolicy: RISK_POLICY });
  } catch (err) {
    return respondError(res, err);
  }
});

router.post("/operations/:operationId/preview", async (req, res) => {
  try {
    const actor = actorFromPrivilegedRequest(req);
    const preview = await previewOperation({
      operationId: req.params.operationId,
      actor,
      legacyActor: req.privilegedActor,
      params: req.body?.params || {},
      ipAddress: req.ip,
    });
    return res.json(preview);
  } catch (err) {
    return respondError(res, err);
  }
});

router.post("/operations/:operationId/execute", async (req, res) => {
  try {
    const actor = actorFromPrivilegedRequest(req);
    const outcome = await executeOperation({
      operationId: req.params.operationId,
      actor,
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: req.body?.params || {},
      reason: req.body?.reason ?? null,
      typedAck: req.body?.typedAck ?? null,
      intentToken: req.body?.intentToken || req.get("x-execution-intent") || null,
      intent: req.body?.intent || null,
      previewPayload: req.body?.previewPayload,
      ipAddress: req.ip,
      // The gate. Anything above routine_mutation is refused here, whatever the
      // caller asks for.
      viaGenericEndpoint: true,
    });
    // A run that landed open is NOT a 200. An operator whose console says "OK"
    // after a reconciliation-required outcome has been told the wrong thing.
    //
    // R6 — and it is not only THIS operator's problem: a run that needs
    // attention must appear for every connected operator, not only the one who
    // happened to start it.
    if (outcome.runId) notifyPrivilegedChange(buildRunTopic(outcome.runId) || PRIV_TOPIC.RUN, { change: "executed" });
    notifyPrivilegedChange(PRIV_TOPIC.OPEN_RUNS, { change: "run_completed" });
    return res.status(outcome.ok ? 200 : 409).json(outcome);
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── Runs ───────────────────────────────────────────────────────────

// R5 — RUN HISTORY AS A SEARCHABLE RECORD.
//
// This accepted `limit` and nothing else, so "what has this operation done",
// "what did this operator run" and "what happened during that incident" could
// not be asked at all, and there was no second page.
//
// `open` is returned on every response regardless of the filters: runs needing
// reconciliation are WORK, not history, and a filtered view must not be able
// to hide them from the operator who came here to find them.
const RUN_LIFECYCLE_VOCABULARY = Object.freeze(Object.values(LIFECYCLE_STATE));
const RUN_EFFECT_VOCABULARY = Object.freeze(Object.values(EFFECT_STATE));

router.get("/runs", async (req, res) => {
  try {
    assertRegistryRead(req);
    const { limit, offset } = parsePage(req.query);

    const filters = {
      operationId: parseIdentifier(req.query.operationId),
      commandKey: parseIdentifier(req.query.commandKey),
      actorAccountId: parseIdentifier(req.query.actorAccountId),
      // The ledger's own scope key: `incident:412`, `verse-envelope:88`,
      // `system:moderation.queue`. An equality, not a free-text search.
      scopeRef: parseIdentifier(req.query.scopeRef, { maxLength: 200 }),
      correlationId: parseIdentifier(req.query.correlationId),
      lifecycleState: parseEnum(req.query.lifecycleState, RUN_LIFECYCLE_VOCABULARY),
      effectState: parseEnum(req.query.effectState, RUN_EFFECT_VOCABULARY),
      since: parseInstant(req.query.since),
      until: parseInstant(req.query.until),
    };

    const [listing, open] = await Promise.all([
      opsRunLedger.recentRuns({ ...filters, limit, offset }),
      opsRunLedger.openRuns({ limit: 50 }),
    ]);

    return res.json({
      recent: listing.runs,
      open,
      page: describePage({ items: listing.runs, total: listing.total, limit, offset }),
      facets: {
        lifecycleStates: RUN_LIFECYCLE_VOCABULARY,
        effectStates: RUN_EFFECT_VOCABULARY,
        // Only operations this actor may read are offered. Discoverability is
        // separate from executability: an operation they may inspect but not
        // run still belongs in the filter, one they may not discover does not.
        operations: discoverOperations(actorFromPrivilegedRequest(req))
          .filter((operation) => operation.availability?.state !== "unauthorized")
          .map((operation) => ({ operationId: operation.operationId, displayName: operation.displayName }))
          .sort((left, right) => left.operationId.localeCompare(right.operationId)),
      },
      appliedFilters: filters,
    });
  } catch (err) {
    return respondError(res, err);
  }
});

/** Exact run lookup. "Run 8843" either exists or does not. */
router.get("/runs/lookup/:runId", async (req, res) => {
  try {
    assertRegistryRead(req);
    const run = await opsRunLedger.getRunById(req.params.runId);
    if (!run) {
      return res.status(404).json({
        error: "No run with that id.",
        code: "run_not_found",
        // Said explicitly: an empty list would read as "no runs match", which
        // is a different claim from "that run does not exist".
        detail: "This is an exact id lookup, not a filtered search.",
      });
    }
    const chain = run.correlation_id
      ? await opsRunLedger.runsByCorrelation(run.correlation_id, { limit: 100 })
      : [run];
    return res.json({ run, correlationChain: chain });
  } catch (err) {
    return respondError(res, err);
  }
});

/** Every run produced by one authorised act. */
router.get("/runs/correlation/:correlationId", async (req, res) => {
  try {
    assertRegistryRead(req);
    const correlationId = parseIdentifier(req.params.correlationId);
    if (!correlationId) {
      return res.status(400).json({ error: "Malformed correlation id.", code: "correlation_id_invalid" });
    }
    const runs = await opsRunLedger.runsByCorrelation(correlationId, { limit: 100 });
    return res.json({ correlationId, runs, count: runs.length });
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── The Phase 3 handoff contract, served as data ───────────────────
//
// §36 requires the contract be written down. Serving it from the running system
// as well means Phase 3 can diff its implementation against what this
// deployment actually declares, rather than against a document that may have
// moved on.

router.get("/contracts", (req, res) => {
  try {
    assertRegistryRead(req);
    return res.json({
      observation: {
        mechanisms: Object.values(COLLECTION_MECHANISM),
        kinds: Object.values(OBSERVATION_KIND),
        healthStates: Object.values(HEALTH_STATE),
        healthText: HEALTH_TEXT,
        declaredSources: listObservationSources(),
        rule: "An observation may only name a registered system and a source that system declares.",
      },
      observer: describeObserverContract(),
      intelligence: describeIntelligenceContract(),
      recommendation: {
        rule: "A recommendation carries no authority. There is no function that converts one into an execution intent.",
        approvalRequiresHuman: true,
        recommenderMayNotApproveOwn: true,
      },
      verseBoundary: {
        rule: "verse-envelope:<id> does not imply verse-internal:<id>.",
        platformTiersReaching: resolveCapability({
          actor: actorFromPrivilegedRequest(req),
          capabilityId: "verse.internal.support_read",
          scope: scopes.verseInternal("contract-probe"),
        }),
      },
    });
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── PHASE 4 ─────────────────────────────────────────────────────────
//
// The delegation seam. Every route that might touch a `verse-internal`
// operation resolves the grant HERE, once, from the database, and hands the
// result to the engine. Two things follow from doing it at the edge:
//
//   · `resolveCapability` stays synchronous and pure, so the whole drawbridge
//     is testable with no database at all;
//   · the grant is re-read on EVERY request, so expiry and revocation take
//     effect immediately (§26, §27) with no cache to invalidate.
async function resolveDelegationFor(req, operationId, params) {
  let operation;
  try {
    operation = getOperation(operationId);
  } catch {
    return { actor: actorFromPrivilegedRequest(req), delegation: null };
  }
  const human = actorFromPrivilegedRequest(req);
  if (!operation.requiresOwnerGrant) return { actor: human, delegation: null };

  const verseId = params?.verseId;
  if (verseId == null) {
    throw Object.assign(new Error("This operation needs the Verse it applies to."), {
      status: 400, code: "verse_id_required",
    });
  }
  const { delegation } = await loadDelegation({ verseId, delegateAccountId: human.id });
  if (!delegation?.active) {
    // No delegate actor is constructed at all. The engine then refuses with
    // `owner_grant_required` and records the attempt in the owner's history.
    return { actor: human, delegation };
  }
  return { actor: delegateActor({ humanActor: human, delegation }), delegation };
}

// ─── Operations surface (§49) ───────────────────────────────────────

router.get("/operations/:operationId", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    const operation = getOperation(req.params.operationId);
    // A parameterised operation cannot resolve a grant without its target, so
    // detail is answered for the actor as they stand; execute re-answers it.
    return res.json({
      operation: { ...projectOperationDetail(operation) },
      availability: operationAvailability(operation, actor),
      riskPolicy: RISK_POLICY[operation.risk],
      recentRuns: (await opsRunLedger.recentRuns({
        commandKey: operation.action || operation.operationId, limit: 20,
      })).runs,
    });
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/coverage", (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    const coverage = operationCoverageBySystem();
    const bySystem = new Map(coverage.map((entry) => [entry.systemId, entry]));
    // §47 — for every system, can Admin observe it, and can Admin operate it?
    return res.json({
      systems: listSystems().map((system) => {
        const entry = bySystem.get(system.systemId) || { operations: [], engine: 0, declared: 0, byRisk: {} };
        return {
          systemId: system.systemId,
          displayName: system.displayName,
          domain: system.domain,
          authorityBoundary: system.authorityBoundary,
          controllability: system.controllability,
          observationSources: system.observationSources.length,
          implementedSources: system.observationSources.filter((src) => src.status === "implemented").length,
          operations: entry.operations,
          operable: entry.engine > 0,
          engineOperations: entry.engine,
          declaredOperations: entry.declared,
          byRisk: entry.byRisk,
        };
      }),
      ownerGrantOperations: ownerGrantOperations().map((op) => op.operationId),
      actorTier: actor.tier,
    });
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── Runs and reconciliation (§37–§40) ──────────────────────────────

router.get("/runs/:runId", async (req, res) => {
  try {
    assertRegistryRead(req);
    const preview = await previewReconcileRunRoute(req.params.runId);
    return res.json(preview);
  } catch (err) {
    return respondError(res, err);
  }
});

async function previewReconcileRunRoute(runId) {
  const { previewReconcileRun } = await import("../../../controlPlaneArch/adapters/platformOpsAdapter.js");
  return previewReconcileRun({ runId });
}

router.post("/runs/:runId/reconcile", async (req, res) => {
  try {
    const outcome = await executeOperation({
      operationId: "platform.runs.reconcile",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: { runId: req.params.runId, outcome: req.body?.outcome, finding: req.body?.finding },
      reason: req.body?.finding,
      intentToken: req.body?.intentToken || req.get("x-execution-intent") || null,
      intent: {
        action: "reconcile_ops_run",
        targetType: "platform",
        targetId: `ops_run:${req.params.runId}`,
        scope: { runId: String(req.params.runId), outcome: req.body?.outcome },
      },
      ipAddress: req.ip,
    });
    // R6 — two topics, because two things changed. The run an operator is
    // WATCHING has moved, and the count of runs needing an operator may have.
    // Emitted whatever the outcome: a reconciliation that left the run open is
    // exactly the case the watcher of that run must see.
    notifyPrivilegedChange(buildRunTopic(req.params.runId) || PRIV_TOPIC.RUN, { change: "reconciled" });
    notifyPrivilegedChange(PRIV_TOPIC.OPEN_RUNS, { change: "reconciled" });
    return res.status(outcome.ok ? 200 : 409).json(outcome);
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── Verse platform envelope + inventory (§16, §17, §50) ────────────

router.get("/verses", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    const outcome = await executeOperation({
      operationId: "platform.verse.inventory",
      actor,
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: { limit: req.query.limit, afterVerseId: req.query.after, status: req.query.status, q: req.query.q },
      ipAddress: req.ip,
    });
    return res.json(outcome.result);
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/verses/:verseId", async (req, res) => {
  try {
    const actor = actorFromPrivilegedRequest(req);
    const outcome = await executeOperation({
      operationId: "platform.verse.envelope_inspect",
      actor,
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: { verseId: req.params.verseId },
      // A purpose is required: this is a `sensitive_read` because it looks at
      // one identified Verse rather than at the platform.
      reason: req.query.purpose || req.get("x-inspection-purpose") || null,
      ipAddress: req.ip,
    });
    return res.json(outcome.result);
  } catch (err) {
    return respondError(res, err);
  }
});

// ─── The drawbridge, from the operator's side (§21, §52) ────────────

router.get("/verse-support", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    const outcome = await executeOperation({
      operationId: "platform.verse_support.inspect_mine",
      actor,
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      ipAddress: req.ip,
    });
    return res.json(outcome.result);
  } catch (err) {
    return respondError(res, err);
  }
});

router.post("/verse-support/requests", async (req, res) => {
  try {
    const outcome = await executeOperation({
      operationId: "platform.verse_support.request",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: {
        verseId: req.body?.verseId,
        capabilities: req.body?.capabilities,
        purpose: req.body?.purpose,
        durationSeconds: req.body?.durationSeconds,
      },
      ipAddress: req.ip,
    });
    return res.status(outcome.ok ? 200 : 409).json(outcome.result);
  } catch (err) {
    return respondError(res, err);
  }
});

/**
 * A delegated read. The ONLY route in the portal that crosses the moat.
 *
 * It carries no special powers of its own: it resolves the grant, builds the
 * delegate actor and calls the same `executeOperation` every other operation
 * uses. If the grant is absent, expired, revoked, for another Verse or for
 * another capability, the engine refuses and the owner's history records the
 * attempt.
 */
router.post("/verse-support/read/:operationId", async (req, res) => {
  try {
    const params = { verseId: req.body?.verseId, limit: req.body?.limit };
    const { actor, delegation } = await resolveDelegationFor(req, req.params.operationId, params);
    const outcome = await executeOperation({
      operationId: req.params.operationId,
      actor,
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params,
      reason: req.body?.purpose,
      delegation,
      ipAddress: req.ip,
      viaGenericEndpoint: true,
    });
    return res.json({
      ...outcome.result,
      _controlPlane: {
        operationId: outcome.operationId,
        correlationId: outcome.evidence.correlationId,
        grantId: delegation?.grantId ?? null,
        grantExpiresAt: delegation?.expiresAt ?? null,
      },
    });
  } catch (err) {
    return respondError(res, err);
  }
});

/** What an operator may see about a Verse's grants. Never the owner's history. */
router.get("/verses/:verseId/support", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    const [grants, requests] = await Promise.all([
      supportModel.listGrantsForVerse(req.params.verseId, { limit: 50 }),
      supportModel.listRequestsForVerse(req.params.verseId, { limit: 50 }),
    ]);
    return res.json({
      verseId: String(req.params.verseId),
      grants: grants.map((g) => ({
        grantId: String(g.id), status: g.status, purpose: g.purpose, capabilities: g.capabilities,
        effectiveAt: g.effective_at, expiresAt: g.expires_at, revokedAt: g.revoked_at,
        // Whether it is THIS operator's grant. Other operators' grants are
        // listed but not attributed by account id.
        isMine: String(g.delegate_account_id) === String(actor.id),
      })),
      requests: requests.map((r) => ({
        requestId: String(r.id), status: r.status, purpose: r.purpose, capabilities: r.capabilities,
        createdAt: r.created_at, expiresAt: r.request_expires_at,
        isMine: String(r.requested_by_account_id) === String(actor.id),
      })),
    });
  } catch (err) {
    return respondError(res, err);
  }
});

// ═══ PHASE 5 — INCIDENTS ════════════════════════════════════════════
//
// Reads are served directly rather than through the generic execute endpoint,
// exactly as the Phase 2 and Phase 3 registry reads are: they carry no effect,
// they are already gated by the same capability the registered read operation
// declares, and routing a list through a durable-run lifecycle would produce a
// run row per page load.
//
// Every WRITE goes through `executeOperation`. There is no incident mutation in
// this file that reaches `incidentService` directly.

router.get("/incidents", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    assertCapability(actor, "platform.incidents.read");
    const filters = {
      state: req.query.state || null,
      open: req.query.open === undefined ? null : req.query.open !== "false",
      severity: req.query.severity || null,
      systemId: req.query.systemId || null,
      limit: req.query.limit,
    };
    return res.json(await incidentService.list(filters));
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/incidents/:incidentId", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    assertCapability(actor, "platform.incidents.read");
    return res.json(await incidentService.detail(req.params.incidentId));
  } catch (err) {
    return respondError(res, err);
  }
});

// ═══ PHASE 5 — AUTOMATION POLICY ════════════════════════════════════

router.get("/automation", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    assertCapability(actor, "platform.automation.author");
    const [runtime, policies, counts, decisions] = await Promise.all([
      policyModel.readRuntimeState(),
      policyModel.listPolicies({ limit: 200 }),
      policyModel.counts(),
      policyModel.listDecisions({ limit: 50 }),
    ]);
    return res.json({
      // §77 — the surface must answer "what is automation permitted to do", not
      // only "what did it do". The contract IS the answer to the first question
      // and it is served alongside the policies rather than left to a doc.
      contract: describeAutomationContract(),
      runtime,
      policies,
      counts,
      decisions,
    });
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/automation/policies/:policyId", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    assertCapability(actor, "platform.automation.author");
    const [policy, decisions] = await Promise.all([
      policyModel.getPolicy(req.params.policyId),
      policyModel.listDecisions({ policyId: req.params.policyId, limit: 100 }),
    ]);
    if (!policy) return res.status(404).json({ error: "No such automation policy.", code: "policy_unknown" });
    return res.json({ policy, decisions });
  } catch (err) {
    return respondError(res, err);
  }
});

router.get("/automation/decisions", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    assertCapability(actor, "platform.automation.author");
    return res.json({
      decisions: await policyModel.listDecisions({
        policyId: req.query.policyId || null,
        incidentId: req.query.incidentId || null,
        limit: req.query.limit,
      }),
    });
  } catch (err) {
    return respondError(res, err);
  }
});

/**
 * §78 — simulate. A POST because it does real work against live evidence, and a
 * READ because it changes nothing: the runner is called with `simulate: true`,
 * which returns its decision before the operation engine is ever reached.
 */
router.post("/automation/policies/:policyId/simulate", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    assertCapability(actor, "platform.automation.author");
    return res.json(await policyService.simulate({ policyId: req.params.policyId }));
  } catch (err) {
    return respondError(res, err);
  }
});

/**
 * Arming a policy. A DEDICATED route, because `arm_automation` is in
 * `EXECUTION_INTENT_REQUIRED` and `platform.automation.arm_policy` declares
 * `genericInvocation: denied` — the generic endpoint could not run it, and
 * should not be able to.
 */
router.post("/automation/policies/:policyId/arm", async (req, res) => {
  try {
    const outcome = await executeOperation({
      operationId: "platform.automation.arm_policy",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: { policyId: req.params.policyId, reason: req.body?.reason ?? null },
      reason: req.body?.reason ?? null,
      intentToken: req.body?.intentToken || req.get("x-execution-intent") || null,
      intent: req.body?.intent || null,
      previewPayload: req.body?.previewPayload,
      ipAddress: req.ip,
    });
    return res.status(outcome.ok ? 200 : 409).json(outcome);
  } catch (err) {
    return respondError(res, err);
  }
});

/** Disabling. No intent, no step-up — see the operation's own note on why. */
router.post("/automation/policies/:policyId/halt", async (req, res) => {
  try {
    const outcome = await executeOperation({
      operationId: "platform.automation.halt_policy",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: { policyId: req.params.policyId, reason: req.body?.reason ?? null },
      ipAddress: req.ip,
    });
    // R6 — a halted policy changes the automation posture an operator is
    // watching. Notification failure never fails the mutation that succeeded.
    if (outcome.ok) notifyPrivilegedChange(PRIV_TOPIC.AUTOMATION, { change: "policy_halted" });
    return res.status(outcome.ok ? 200 : 409).json(outcome);
  } catch (err) {
    return respondError(res, err);
  }
});

router.post("/automation/pause", async (req, res) => {
  try {
    const outcome = await executeOperation({
      operationId: "platform.automation.pause",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: { reason: req.body?.reason ?? null },
      reason: req.body?.reason ?? null,
      ipAddress: req.ip,
    });
    if (outcome.ok) notifyPrivilegedChange(PRIV_TOPIC.AUTOMATION, { change: "paused" });
    return res.status(outcome.ok ? 200 : 409).json(outcome);
  } catch (err) {
    return respondError(res, err);
  }
});

router.post("/automation/resume", async (req, res) => {
  try {
    const outcome = await executeOperation({
      operationId: "platform.automation.resume",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: { reason: req.body?.reason ?? null },
      reason: req.body?.reason ?? null,
      intentToken: req.body?.intentToken || req.get("x-execution-intent") || null,
      intent: req.body?.intent || null,
      previewPayload: req.body?.previewPayload,
      ipAddress: req.ip,
    });
    if (outcome.ok) notifyPrivilegedChange(PRIV_TOPIC.AUTOMATION, { change: "resumed" });
    return res.status(outcome.ok ? 200 : 409).json(outcome);
  } catch (err) {
    return respondError(res, err);
  }
});

// ═══ PHASE 5 — VERSE PLATFORM CONTAINMENT ═══════════════════════════

router.get("/verses/:verseId/containment", async (req, res) => {
  try {
    const actor = assertRegistryRead(req);
    assertCapability(actor, "platform.verse.containment", scopes.verseEnvelope(String(req.params.verseId)));
    return res.json({
      contract: describeContainment(),
      history: await containmentService.history(req.params.verseId, { limit: 100 }),
    });
  } catch (err) {
    return respondError(res, err);
  }
});

function containmentRoute(operationId) {
  return async function handle(req, res) {
    try {
      const outcome = await executeOperation({
        operationId,
        actor: actorFromPrivilegedRequest(req),
        legacyActor: req.privilegedActor,
        session: req.privilegedSession,
        params: {
          verseId: req.params.verseId,
          reason: req.body?.reason ?? null,
          incidentId: req.body?.incidentId ?? null,
        },
        reason: req.body?.reason ?? null,
        typedAck: req.body?.typedAck ?? null,
        intentToken: req.body?.intentToken || req.get("x-execution-intent") || null,
        intent: req.body?.intent || null,
        previewPayload: req.body?.previewPayload,
        ipAddress: req.ip,
      });
      return res.status(outcome.ok ? 200 : 409).json(outcome);
    } catch (err) {
      return respondError(res, err);
    }
  };
}

router.post("/verses/:verseId/containment/restrict", containmentRoute("platform.verse.restrict"));
router.post("/verses/:verseId/containment/quarantine", containmentRoute("platform.verse.quarantine"));
router.post("/verses/:verseId/containment/release", containmentRoute("platform.verse.release"));

function projectOperationDetail(operation) {
  const { projectOperation } = operationProjection;
  return projectOperation(operation);
}

export default router;
