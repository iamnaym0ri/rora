import { Router } from "express";
import { authenticateObserver, describeObserverContract } from "../controlPlaneArch/observerContract.js";
import { resolveCapability } from "../controlPlaneArch/authority.js";
import { makeObservation } from "../controlPlaneArch/observation.js";
import { makeRecommendation, assertRecommendationCannotExecute } from "../controlPlaneArch/recommendation.js";
import { coerceScope, scopes, serializeScope } from "../controlPlaneArch/scope.js";
import { rateLimitKeyed } from "../shared/rateLimit.js";
import { logger } from "../shared/logger.js";
import { observerConfig } from "./config.js";
import { fingerprint } from "./fingerprint.js";
import { observerModel } from "./model.js";
import { observerService } from "./observerService.js";
import { redactOperationalData } from "./redaction.js";

const router = Router();

function bearer(req) {
  const header = String(req.get("authorization") || "");
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1] || "";
}

function authenticate(req, _res, next) {
  try {
    req.controlPlaneObserver = authenticateObserver(bearer(req));
    return next();
  } catch (error) {
    return next(error);
  }
}

async function rateLimit(req, res, next) {
  const result = await rateLimitKeyed({ key: `resident-observer:${req.ip || "unknown"}`, windowSec: 60, limit: 30 });
  if (!result.allowed) return res.status(429).json({ code: "observer_rate_limited", error: "Observer request rate exceeded." });
  return next();
}

function assertCapability(actor, capabilityId, scope) {
  const decision = resolveCapability({ actor, capabilityId, scope });
  if (!decision.allowed) {
    throw Object.assign(new Error(`Observer capability denied: ${decision.reason}`), { code: "observer_capability_denied", status: 403, detail: decision });
  }
}

function respondError(res, error) {
  const status = error.status || 500;
  if (status >= 500) logger.error({ err: error, context: "observerRouter" }, "Resident observer request failed");
  return res.status(status).json({ code: error.code || "observer_request_failed", error: status >= 500 ? "Resident observer request failed." : error.message, detail: error.detail || null });
}

router.use(authenticate, rateLimit);

router.get("/contract", (req, res) => res.json({ actor: req.controlPlaneObserver, contract: describeObserverContract() }));

router.get("/status", async (_req, res) => {
  try {
    return res.json(await observerService.runtimeStatus());
  } catch (error) {
    return respondError(res, error);
  }
});

router.post("/sweeps", async (req, res) => {
  try {
    assertCapability(req.controlPlaneObserver, "platform.observation.publish", scopes.platform());
    const outcome = await observerService.runSweep({ actor: req.controlPlaneObserver, sweepId: req.body?.sweepId || null });
    return res.status(outcome.idempotentReplay ? 200 : 202).json(outcome);
  } catch (error) {
    return respondError(res, error);
  }
});

router.post("/observations", async (req, res) => {
  try {
    const normalized = makeObservation(req.body || {});
    assertCapability(req.controlPlaneObserver, "platform.observation.publish", scopes.system(normalized.systemId));
    const config = observerConfig();
    const evidenceHash = fingerprint({ systemId: normalized.systemId, sourceId: normalized.sourceId, kind: normalized.kind, value: normalized.value, healthImplication: normalized.healthImplication, detail: normalized.detail });
    const idempotencyKey = String(req.get("idempotency-key") || "").trim();
    const rows = await observerModel.recordObservations([{
      observation: { ...normalized, value: redactOperationalData(normalized.value), detail: redactOperationalData(normalized.detail) },
      observerId: req.controlPlaneObserver.id,
      sweepId: null,
      evidenceHash,
      dedupeKey: idempotencyKey ? fingerprint({ observer: req.controlPlaneObserver.id, idempotencyKey }) : fingerprint({ evidenceHash, observedAt: normalized.observedAt }),
      retainUntil: new Date(Date.now() + config.observationRetentionDays * 86_400_000).toISOString(),
    }]);
    return res.status(202).json({ observation: rows[0] });
  } catch (error) {
    return respondError(res, error);
  }
});

router.post("/recommendations", async (req, res) => {
  try {
    const scope = coerceScope(req.body?.scope || "platform");
    assertCapability(req.controlPlaneObserver, "platform.recommendation.submit", scope);
    const recommendation = makeRecommendation({
      actor: req.controlPlaneObserver,
      recommendedOperationId: req.body?.recommendedOperationId || null,
      scope,
      rationale: req.body?.rationale,
      confidence: req.body?.confidence,
      evidenceRefs: req.body?.evidenceRefs,
      analysisTier: req.body?.analysisTier || null,
    });
    if (assertRecommendationCannotExecute(recommendation).length) {
      throw Object.assign(new Error("Recommendation carried execution authority"), { code: "recommendation_execution_wire", status: 400 });
    }
    const row = await observerModel.createRecommendation({
      fingerprint: fingerprint({ actor: req.controlPlaneObserver.id, scope: serializeScope(scope), operationId: recommendation.recommendedOperationId, rationale: recommendation.rationale }),
      anomaly_id: null,
      analysis_id: null,
      recommended_operation_id: recommendation.recommendedOperationId,
      operation_risk: recommendation.operationRisk,
      operation_requirements: recommendation.operationRequirements,
      scope_ref: recommendation.scopeRef,
      rationale: recommendation.rationale,
      confidence: recommendation.confidence,
      evidence_refs: recommendation.evidenceRefs,
      analysis_tier: recommendation.analysisTier,
      recommended_by: recommendation.recommendedBy,
      recommended_at: recommendation.recommendedAt,
      status: recommendation.status,
      approved_by: null,
      resolved_at: null,
      resolution_reason: null,
      executable: false,
      authorizes: null,
    });
    return res.status(202).json({ recommendation: row });
  } catch (error) {
    return respondError(res, error);
  }
});

export default router;
