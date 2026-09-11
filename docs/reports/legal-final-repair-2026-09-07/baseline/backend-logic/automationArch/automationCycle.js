// RORA CONTROL PLANE — Phase 5. THE AUTOMATION CYCLE.
//
// ═══════════════════════════════════════════════════════════════════════════
// WHY THIS IS NOT PART OF THE OBSERVER SWEEP
// ═══════════════════════════════════════════════════════════════════════════
//
// The obvious place to promote incidents and evaluate policies is inside
// `observerService.runSweep` — the anomalies are right there, the health
// snapshot is right there, and it would be one fewer moving part.
//
// It would also quietly destroy §10.
//
// `observerReadOnlyProof()` asserts that the observer identity can reach no
// operation at all, and the whole Phase 3 argument rests on the observer being
// a thing that LOOKS. Putting execution in its sweep would make that proof a
// statement about a function signature rather than about the system: the
// observer would still hold no capability, but the process running as the
// observer would be performing operations. The separation §4–§6 asks for —
// intelligence, policy, execution — would survive in the type system and die in
// the deployment.
//
// So the cycle is its own pass, running as the AUTOMATION identity, reading the
// observer's output as evidence. The observer collects. This decides. The
// engine acts. Three actors, three credentials, one direction of flow.
//
// ═══════════════════════════════════════════════════════════════════════════
// FOUR STAGES, AND THE ORDER MATTERS
// ═══════════════════════════════════════════════════════════════════════════
//
//   1. PROMOTE      confirmed, persistent anomalies become incidents.
//   2. SWEEP        monitoring windows that have elapsed resolve or regress.
//   3. EVALUATE     enabled auto-execute policies see the evidence.
//   4. REPORT       what was decided, including every refusal.
//
// Promotion runs BEFORE evaluation because a policy can be conditioned on
// incident severity, and a policy that fires on `incident_severity_at_least`
// should see the incident this cycle's evidence justifies — not the one from
// twenty minutes ago. Sweeping runs before evaluation for the opposite reason:
// an incident whose recovery held should be out of `monitoring` before a policy
// looks at it, so automation is not deciding about a failure that is over.

import { logger } from "../shared/logger.js";
import { getDeployedVersion } from "../shared/deploymentVersion.js";
import { automationActor } from "../controlPlaneArch/actor.js";
import { AUTOMATION_IDENTITY, POLICY_MODE } from "../controlPlaneArch/automationContract.js";
import { incidentService } from "../incidentArch/incidentService.js";
import { INCIDENT_ORIGIN, PROMOTION_EVIDENCE_MAX_AGE_SECONDS } from "../incidentArch/incidentContract.js";
import { getOperation, hasOperation } from "../controlPlaneArch/operationRegistry.js";
import { policyModel } from "./policyModel.js";
import { gatherEvidence } from "./automationEvidence.js";
import { createAutomationRunner } from "./automationRunner.js";

export function createAutomationCycle({
  model = policyModel,
  incidents = incidentService,
  gather = gatherEvidence,
  runner = createAutomationRunner({ model }),
  // Injected so a test can drive both sides of the deployment-identity gate
  // without mutating a module-level cache that concurrent tests would race on.
  deploymentVersion = getDeployedVersion,
} = {}) {
  /**
   * Run one cycle. Never throws — a cycle that cannot complete must not take
   * down the process that scheduled it, and every failure it can suffer is
   * already a decision NOT to act.
   */
  async function runOnce({ now = new Date(), correlationId = null } = {}) {
    const startedAt = new Date(now).toISOString();
    const report = {
      startedAt, promoted: [], swept: null, decisions: [], skipped: null, errors: [],
    };

    // ── 0. The global posture, first and cheapest. ──────────────────
    let runtime;
    try {
      runtime = await model.readRuntimeState();
    } catch (error) {
      // §99 — an unreadable policy store is NO ACTION, and it is also no
      // promotion: an incident declared by a cycle that cannot then evaluate
      // any policy is a record nobody asked for.
      report.errors.push({ stage: "runtime", code: error.code || "policy_store_unavailable" });
      report.skipped = "policy_store_unavailable";
      return report;
    }

    // ── 1. Evidence. One read for the whole cycle. ──────────────────
    let evidence;
    try {
      evidence = await gather({ now });
    } catch (error) {
      report.errors.push({ stage: "evidence", code: error.code || "evidence_unavailable" });
      report.skipped = "evidence_unavailable";
      return report;
    }

    // ── 2. Promotion. Deterministic, non-destructive, and it runs even
    //       while automation is globally paused.
    //
    // The pause governs ACTING, not noticing. An operator who paused
    // automation because it was misbehaving still wants incidents opened for
    // failures the platform is having — arguably more than usual.
    const automation = automationActorForCycle();
    // …but it does NOT run on stale evidence. See
    // `PROMOTION_EVIDENCE_MAX_AGE_SECONDS` for why this gate exists and what a
    // live run found without it.
    const evidenceAgeSeconds = evidence.newestEvidenceAtMs === null
      ? null
      : Math.max(0, Math.round((new Date(now).getTime() - evidence.newestEvidenceAtMs) / 1000));
    report.evidenceAgeSeconds = evidenceAgeSeconds;
    if (evidenceAgeSeconds === null || evidenceAgeSeconds > PROMOTION_EVIDENCE_MAX_AGE_SECONDS) {
      report.promotionSkipped = evidenceAgeSeconds === null
        ? "no_observation_has_ever_been_recorded"
        : `evidence_is_${evidenceAgeSeconds}s_old`;
      logger.warn({
        evidenceAgeSeconds, maxAgeSeconds: PROMOTION_EVIDENCE_MAX_AGE_SECONDS, context: "automation",
      }, "incident promotion skipped: the observer's evidence is stale, so an incident would describe the past");
    }

    // ── THE SECOND PROMOTION GATE: WHOSE WORLD IS THIS EVIDENCE ABOUT? ──────
    //
    // ═══ THIS EXISTS BECAUSE THE CLOSURE PASS CAUSED THE DEFECT ═══
    //
    // Running the cycle once from a developer machine — with the observer now
    // sweeping correctly and its evidence five minutes fresh — promoted five
    // CRITICAL incidents into production:
    //
    //     redis.rate_limit degraded    (backend: memory_fallback)
    //     session.store.main degraded  (follows from the same)
    //     provider.email unavailable   (hasResendKey: false)
    //     provider.oauth unavailable   (not_configured)
    //     postgres.primary degraded
    //
    // Every observation was accurate. Every incident was wrong. The observer
    // observes THE PROCESS IT RUNS IN, and that process was a laptop with no
    // Redis route and no provider credentials — so the incidents described the
    // laptop and filed them against Rora.
    //
    // The stale-evidence gate could not catch this: the evidence was fresh. The
    // missing question is not "how old is this?" but "whose world is it about?"
    //
    // `getDeployedVersion()` answers it. It reads only variables the deploy
    // host injects (`RAILWAY_GIT_COMMIT_SHA` and friends) and returns `unknown`
    // on a local run BY DESIGN — its own header says never to claim a deployed
    // version from a local commit. So a cycle with no deployment identity does
    // not file incidents.
    //
    // It still sweeps, still evaluates policies, still records every decision:
    // a developer can exercise the whole path and see exactly what it would do.
    // It just does not write incidents claiming production is broken on the
    // strength of a laptop's network.
    //
    // FAIL-CLOSED, with a loud reason rather than silence — the skip is in the
    // report, in the Admin surface, and warned on every cycle — and with an
    // escape hatch for a deployment that genuinely injects no SHA. The
    // self-hosted cutover is the very next track, and a guard that silently
    // broke there would be worse than the defect it prevents.
    const deployment = deploymentVersion();
    report.deployment = { sha: deployment.short, source: deployment.source };
    const allowUndeployed = String(process.env.RORA_AUTOMATION_ALLOW_UNDEPLOYED || "").trim().toLowerCase() === "true";
    if (deployment.sha === "unknown" && !allowUndeployed && !report.promotionSkipped) {
      report.promotionSkipped = "no_deployment_identity";
      logger.warn({ context: "automation" },
        "incident promotion skipped: this process carries no deployment identity, so its observations describe "
        + "the machine it is running on rather than the deployment. Set a deploy SHA, or "
        + "RORA_AUTOMATION_ALLOW_UNDEPLOYED=true if this deployment injects none.");
    }
    try {
      if (report.promotionSkipped) throw new SkipPromotion();
      const promotion = await incidents.promoteFromAnomalies({
        anomalies: evidence.anomalies, actor: automation, now,
        // Every promoted incident says which build observed it. An incident
        // whose evidence came from an unrecognised environment is then
        // answerable rather than merely suspicious.
        correlationId: correlationId || `deploy:${deployment.short}`,
      });
      report.promoted = promotion.declared.map((incident) => ({
        incidentId: incident.id, severity: incident.severity, systemId: incident.primary_system_id,
      }));
      report.deduplicated = promotion.deduplicated.length;
    } catch (error) {
      if (!(error instanceof SkipPromotion)) {
        report.errors.push({ stage: "promotion", code: error.code || "promotion_failed", message: error.message });
      }
    }

    // ── 3. Monitoring sweep. Also non-destructive. ──────────────────
    try {
      report.swept = await incidents.sweepMonitoring({
        healthSnapshot: evidence.healthSnapshot, actor: automation, now,
      });
    } catch (error) {
      report.errors.push({ stage: "monitoring_sweep", code: error.code || "sweep_failed", message: error.message });
    }

    // ── 4. Policy evaluation. Only here does the posture stop us. ────
    if (runtime.posture !== "enabled") {
      report.skipped = runtime.paused_reason || "automation_globally_paused";
      report.completedAt = new Date().toISOString();
      return report;
    }

    let policies;
    try {
      policies = await model.listPolicies({ enabled: true, mode: POLICY_MODE.AUTO_EXECUTE });
    } catch (error) {
      report.errors.push({ stage: "policies", code: error.code || "policy_list_failed" });
      report.skipped = "policy_list_unavailable";
      report.completedAt = new Date().toISOString();
      return report;
    }

    for (const policy of policies) {
      // Sequential, deliberately. Two policies acting at once on a platform
      // that is already unwell is exactly the compounding failure §36's
      // conflicting-automation rule exists to prevent, and `no_open_run_for_scope`
      // can only see a run that has already been written.
      const incident = await incidentForPolicy(policy, report).catch(() => null);
      try {
        const decision = await runner.evaluate({
          policy, evidence, incident, incidentService: incidents, correlationId, now,
        });
        report.decisions.push(summarizeDecision(decision));
      } catch (error) {
        // A throw here is a bug, not a refusal, and it must not stop the other
        // policies from being evaluated.
        logger.error({ err: error, policyKey: policy.policy_key, context: "automation" }, "policy evaluation threw");
        report.errors.push({ stage: "evaluate", policyKey: policy.policy_key, code: error.code || "evaluation_threw" });
      }
    }

    report.completedAt = new Date().toISOString();
    return report;
  }

  /**
   * The open incident a policy should act under, if there is one.
   *
   * A policy is scoped to an operation and a scope, not to an incident, so the
   * link is made by SYSTEM: an open incident about the system the policy's
   * operation belongs to. Absent one, the policy still evaluates — a condition
   * set that does not mention incident severity is perfectly valid — and the
   * decision record simply carries no incident.
   */
  async function incidentForPolicy(policy, report) {
    try {
      const systemId = hasOperation(policy.operation_id) ? getOperation(policy.operation_id).system : null;
      if (!systemId) return null;
      const { incidents: rows } = await incidents.list({ open: true, limit: 50 });
      return rows.find((row) => (row.affected_systems || []).includes(systemId))
        || rows.find((row) => row.primary_system_id === systemId)
        || null;
    } catch (error) {
      report.errors.push({ stage: "incident_lookup", code: error.code || "incident_read_failed" });
      return null;
    }
  }

  return Object.freeze({ runOnce });
}

/** A private signal, not an error: promotion was skipped on purpose. */
class SkipPromotion extends Error {}

function automationActorForCycle() {
  // The cycle's own actor carries the SENTINEL policy id, not a real one: it is
  // used for timeline attribution during promotion and sweeping, which are not
  // policy-authorized actions. Anything that actually executes builds its own
  // actor from the policy that authorized it, inside the runner.
  return automationActor({
    id: AUTOMATION_IDENTITY.actorId,
    policyId: "cycle",
    label: "automation cycle (promotion and monitoring)",
  });
}

function summarizeDecision(decision) {
  return {
    policyKey: decision.policyKey,
    operationId: decision.operationId,
    decision: decision.decision,
    reason: decision.reason,
    executed: decision.executed === true,
    verified: decision.verified === true,
    runId: decision.runId ?? null,
    breakerTripped: decision.breakerTripped === true,
  };
}

export const automationCycle = createAutomationCycle();
export { INCIDENT_ORIGIN };
