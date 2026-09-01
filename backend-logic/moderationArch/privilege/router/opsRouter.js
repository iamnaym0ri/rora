/**
 * Ops Router — curated maintenance commands (admin tier).
 *
 * Mounted at `/ops` from privilegeRouter.js. The parent router has
 * already run csrfCheck + privilegeSessionMiddleware, so req.privilegedActor
 * and req.privilegedSession are populated before any handler here runs.
 *
 * Keep commands here:
 *   - dry-run by default (caller must explicitly set dryRun: false to execute)
 *   - audit-logged on both preview and execute
 *   - tier-gated through assertCan against a run_ops_* action
 *   - bounded inside the service layer (portalOpsService caps inputs)
 *
 * Do not hook raw scripts into routes here. Every command must go through
 * a service function with a fixed parameter schema.
 */

import { Router } from "express";
import { assertCan } from "../privilegePolicyGate.js";
import * as auditService from "../privilegeAuditService.js";
import * as opsRunLedger from "../opsRunLedgerService.js";
import * as portalOpsService from "../../../roraArch/services/portalOpsService.js";
import { logger } from "../../../shared/logger.js";
import { actorFromPrivilegedRequest } from "../../../controlPlaneArch/actor.js";
import { executeOperation, previewOperation } from "../../../controlPlaneArch/operationEngine.js";

const router = Router();

// PHASE 2 §23 — the representative ORDINARY MUTATION migration.
//
// The dry run and the execution are now two different lifecycle stages instead
// of one endpoint with a boolean:
//
//   dryRun: true   → PREVIEW. No durable run, no effect, no audit of an effect
//                    that did not happen. It returns a `previewFingerprint`,
//                    which is what a HIGH_BLAST operation would later bind an
//                    intent to.
//   dryRun: false  → the full lifecycle: durable run before effect, adapter,
//                    verification by re-reading the same window, and a
//                    completion that records what the verifier found.
//
// The response keeps its Phase 1 shape — the service result spread at the top
// level plus `runId` — so `ReadinessScreen`'s ops controls are unaffected.
router.post("/reap-embed-jobs", async (req, res) => {
  try {
    const dryRun = req.body?.dryRun !== false;
    const actor = actorFromPrivilegedRequest(req);
    const params = { staleMinutes: req.body?.staleMinutes };

    if (dryRun) {
      const preview = await previewOperation({
        operationId: "ops.embed_jobs.reap_stale",
        actor,
        legacyActor: req.privilegedActor,
        params,
        ipAddress: req.ip,
      });
      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: "ops_reap_embed_jobs_preview",
        payload: { ...preview.preview, previewFingerprint: preview.previewFingerprint },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
        operationId: preview.operationId,
        scopeRef: preview.scopeRef,
      }).catch((err) => logger.error({ err, context: "portalOps" }, "Audit event write failed"));
      return res.json({ ...preview.preview, runId: null, previewFingerprint: preview.previewFingerprint });
    }

    const outcome = await executeOperation({
      operationId: "ops.embed_jobs.reap_stale",
      actor,
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params,
      ipAddress: req.ip,
    });
    return res.status(outcome.ok ? 200 : 409).json({
      ...outcome.result,
      runId: outcome.run?.id ?? null,
      _controlPlane: {
        operationId: outcome.operationId,
        correlationId: outcome.evidence.correlationId,
        verification: outcome.verification,
        state: outcome.state,
      },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/cleanup-auth-onboarding", async (req, res) => {
  try {
    const action = "run_ops_cleanup_auth_onboarding";
    assertCan(req.privilegedActor, action);
    const dryRun = req.body?.dryRun !== false;
    const scope = {
      daysCodes: req.body?.daysCodes,
      dryRun,
    };
    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      dryRun,
      ipAddress: req.ip,
    });

    try {
      const result = await portalOpsService.cleanupAuthOnboarding(scope);

      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: dryRun ? "ops_cleanup_auth_preview" : "ops_cleanup_auth_executed",
        payload: { ...result, runId: run.id },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "portalOps" }, "Audit event write failed"));

      await opsRunLedger.completeRun(run.id, result);
      return res.json({ ...result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

export default router;
