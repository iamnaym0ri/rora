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

const router = Router();

router.post("/reap-embed-jobs", async (req, res) => {
  try {
    const action = "run_ops_reap_embed_jobs";
    assertCan(req.privilegedActor, action);
    const dryRun = req.body?.dryRun !== false;
    const scope = {
      staleMinutes: req.body?.staleMinutes,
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
      const result = await portalOpsService.reapStaleEmbedJobs(scope);

      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: dryRun ? "ops_reap_embed_jobs_preview" : "ops_reap_embed_jobs_executed",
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
