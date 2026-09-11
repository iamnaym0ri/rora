// SELF-VERSE REBUILD — PHASE 10B-A3 Task 5
// Owner: privilege portal (admin)
// Policy: Read/write surface for the Rora support catalog admin overlay.
//   Mounted at `/support-services` from privilegeRouter.js.
//   Parent has already run csrfCheck + privilegeSessionMiddleware.
//
//   Routes:
//     GET  /                — list every catalog service + admin overlay
//     GET  /:id             — single catalog entry + per-service overlay
//     PATCH /:id/policy     — flip platformEnabled or update admin note
//
//   Tier: every endpoint asserts admin tier through privilegePolicyGate.
//   Audit: every read is audited as a soft event; every patch is audited
//   with a before/after payload via privilegeAuditService.

import { Router } from "express";
import { assertCan } from "../privilegePolicyGate.js";
import * as auditService from "../privilegeAuditService.js";
import {
  buildAdminSupportSnapshot,
  getSupportServiceDefinition,
  getSupportPolicyRuntimeEffect,
} from "../../../verseArch/controlPlane/roraSupportCatalog.js";
import {
  loadSupportPolicy,
  getSupportServicePolicy,
  setSupportServicePolicy,
  getSupportPolicyStoreStatus,
} from "../../../verseArch/controlPlane/supportPolicyStore.js";
import { getSupportServiceCounts } from "../../../verseArch/controlPlane/supportCountsService.js";
import { logger } from "../../../shared/logger.js";

const router = Router();

router.get("/", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "view_support_services");
    const adminPolicy = await loadSupportPolicy();
    const snapshot = buildAdminSupportSnapshot({ adminPolicy });
    const counts = await getSupportServiceCounts();
    // Annotate each service with its honest verse-count slice.
    const servicesWithCounts = snapshot.services.map((s) => ({
      ...s,
      verseCounts: counts.counts[s.id] || { available: false, reason: "counts not available" },
    }));

    auditService
      .recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: "support_services_listed",
        payload: { count: snapshot.counts.total },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      })
      .catch((err) => logger.error({ err, context: "supportServices.list" }, "Audit event write failed"));

    return res.json({
      ok: true,
      ...snapshot,
      services: servicesWithCounts,
      policyStore: getSupportPolicyStoreStatus(),
      countsSummary: {
        available:        counts.available,
        totalVerses:      counts.totalVerses ?? null,
        totalSelfVerse:   counts.totalSelfVerse ?? null,
        totalPredefined:  counts.totalPredefined ?? null,
      },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ ok: false, error: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "view_support_services");
    const def = getSupportServiceDefinition(req.params.id);
    if (!def) {
      return res
        .status(404)
        .json({ ok: false, errorCode: "support.service.unknown", error: `Unknown support service '${req.params.id}'` });
    }
    const policy = await getSupportServicePolicy(req.params.id);
    const runtime = getSupportPolicyRuntimeEffect(req.params.id);
    const counts = await getSupportServiceCounts();
    const serviceCounts = counts.counts[req.params.id] || { available: false, reason: "counts not available" };
    return res.json({
      ok: true,
      service: { ...def, ...runtime },
      policy: { ...policy, runtimeApplied: runtime.runtimeControllable },
      policyStore: getSupportPolicyStoreStatus(),
      verseCounts: serviceCounts,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ ok: false, error: err.message });
  }
});

router.patch("/:id/policy", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "patch_support_service_policy");
    const def = getSupportServiceDefinition(req.params.id);
    if (!def) {
      return res
        .status(404)
        .json({ ok: false, errorCode: "support.service.unknown", error: `Unknown support service '${req.params.id}'` });
    }

    const runtime = getSupportPolicyRuntimeEffect(req.params.id);
    if (Object.prototype.hasOwnProperty.call(req.body || {}, "platformEnabled") && !runtime.runtimeControllable) {
      return res.status(409).json({
        ok: false,
        errorCode: "support.policy.no_runtime_consumer",
        error: runtime.runtimeMessage,
      });
    }

    const patch = {
      platformEnabled:
        typeof req.body?.platformEnabled === "boolean" ? req.body.platformEnabled : undefined,
      note: req.body?.note,
    };

    const result = await setSupportServicePolicy(req.params.id, patch, req.privilegedActor.id);
    if (!result.ok) {
      return res
        .status(400)
        .json({ ok: false, errorCode: result.errorCode, error: result.message });
    }

    auditService
      .recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: "support_service_policy_patched",
        payload: {
          serviceId: req.params.id,
          before: result.before,
          after: result.after,
        },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      })
      .catch((err) => logger.error({ err, context: "supportServices.patch" }, "Audit event write failed"));

    return res.json({
      ok: true,
      service: { ...def, ...runtime },
      policy: { ...result.after, runtimeApplied: runtime.runtimeControllable },
      policyStore: getSupportPolicyStoreStatus(),
    });
  } catch (err) {
    return res.status(err.status || 500).json({ ok: false, error: err.message });
  }
});

export default router;
