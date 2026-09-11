// RORA CONTROL PLANE — Phase 5. THE AUTOMATION POLICY ADAPTERS.
//
// §24: "policy creation and modification must be a privileged operation." These
// are the adapters that make it one — writing an automation policy goes through
// the same engine, the same tier gate, the same capability gate, the same
// durable run and the same audit row as pausing a scheduler does.
//
// There is a pleasing recursion in that, and it is deliberate: the mechanism
// that decides what software may do without a person is itself operated by the
// mechanism it governs, which means the decision to arm automation is as
// evidenced as anything automation later does.

import { policyService } from "../../automationArch/policyService.js";
import { policyModel } from "../../automationArch/policyModel.js";
import { humanBehind } from "../actor.js";

export async function inspectAutomation({ params = {} } = {}) {
  const [policies, runtime, counts] = await Promise.all([
    policyModel.listPolicies({ limit: params.limit }),
    policyModel.readRuntimeState(),
    policyModel.counts(),
  ]);
  return {
    runtime,
    policies,
    counts,
    decisions: params.includeDecisions === false ? [] : await policyModel.listDecisions({ limit: 50 }),
  };
}

export function inspectAutomationPolicy({ params = {} } = {}) {
  return Promise.all([
    policyModel.getPolicy(params.policyId),
    policyModel.listDecisions({ policyId: params.policyId, limit: 100 }),
  ]).then(([policy, decisions]) => ({ policy, decisions }));
}

/** §78 — evaluate against live evidence and execute nothing. A READ operation. */
export function simulateAutomationPolicy({ params = {} } = {}) {
  return policyService.simulate({ policyId: params.policyId });
}

export function previewAuthorPolicy(params = {}) {
  return policyService.preview(params.policy || params);
}

export async function executeAuthorPolicy({ actor, params = {}, ctx = {} }) {
  const human = humanBehind(actor);
  const input = params.policy || params;
  if (params.policyId) {
    const modified = await policyService.modify({
      policyId: params.policyId, input, accountId: human?.id ?? null, correlationId: ctx.correlationId || null,
    });
    return { policyId: modified.policy.id, policyKey: modified.policy.policy_key, enabled: false, mode: modified.policy.mode, action: "modified" };
  }
  const created = await policyService.create({
    input, accountId: human?.id ?? null, correlationId: ctx.correlationId || null,
  });
  return { policyId: created.policy.id, policyKey: created.policy.policy_key, enabled: false, mode: created.policy.mode, action: "created" };
}

/**
 * Verify by re-reading, and assert `enabled === false`.
 *
 * That second assertion is the interesting one: it is the verifier for §23. If
 * a future change ever made authoring arm a policy, this verification would
 * fail rather than a test somewhere noticing months later.
 */
export async function verifyAuthorPolicy({ result }) {
  const stored = await policyModel.getPolicy(result.policyId).catch(() => null);
  if (!stored) return { outcome: "failed", evidence: { reason: "policy_not_readable_after_write", policyId: result.policyId } };
  if (stored.enabled !== false) {
    return { outcome: "failed", evidence: { reason: "policy_was_armed_by_authoring", policyId: result.policyId } };
  }
  return { outcome: "verified", evidence: { policyId: result.policyId, enabled: false, version: stored.version, conditions: stored.conditions.length } };
}

export function previewArmPolicy(params = {}) {
  return policyModel.getPolicy(params.policyId).then((policy) => ({
    policyKey: policy?.policy_key ?? null,
    operationId: policy?.operation_id ?? null,
    scopeRef: policy?.scope_ref ?? null,
    mode: policy?.mode ?? null,
    conditions: policy?.conditions ?? [],
    breakerState: policy?.breaker_state ?? null,
    note: "Arming this policy permits the automation runner to perform the operation above, unattended, whenever every condition holds.",
  }));
}

export async function executeSetPolicyEnabled({ actor, params = {}, ctx = {} }) {
  const human = humanBehind(actor);
  const result = await policyService.setEnabled({
    policyId: params.policyId,
    enabled: params.enabled === true,
    accountId: human?.id ?? null,
    reason: params.reason || null,
    correlationId: ctx.correlationId || null,
  });
  return { policyId: params.policyId, enabled: result.policy.enabled, breakerReset: result.breakerReset ?? false };
}

export async function verifySetPolicyEnabled({ params, result }) {
  const stored = await policyModel.getPolicy(params.policyId).catch(() => null);
  if (!stored) return { outcome: "inconclusive", evidence: { reason: "policy_not_readable" } };
  return stored.enabled === result.enabled
    ? { outcome: "verified", evidence: { policyId: params.policyId, enabled: stored.enabled } }
    : { outcome: "failed", evidence: { expected: result.enabled, observed: stored.enabled } };
}

export function previewAutomationPosture(params = {}) {
  return policyModel.readRuntimeState().then((runtime) => ({
    current: runtime.posture,
    proposed: params.posture,
    note: params.posture === "paused"
      ? "Pausing stops every policy immediately and durably. Nothing is deleted; policies keep their arming and resume when automation does."
      : "Resuming permits every enabled auto-execute policy to act again.",
  }));
}

export async function executeSetAutomationPosture({ actor, params = {}, ctx = {} }) {
  const human = humanBehind(actor);
  const state = await policyService.setRuntimePosture({
    posture: String(params.posture || ""),
    reason: params.reason || null,
    accountId: human?.id ?? null,
    correlationId: ctx.correlationId || null,
  });
  return { posture: state.posture, reason: state.paused_reason ?? null, changedAt: state.changed_at };
}

/**
 * Verify the global posture by RE-READING the durable row.
 *
 * §63 wants a pause that "survives a restart" and "is not a local variable".
 * Re-reading the row is what proves that: the value being verified is the one a
 * freshly started process would load, not the one this process just set.
 */
export async function verifySetAutomationPosture({ params, result }) {
  const runtime = await policyModel.readRuntimeState().catch(() => null);
  if (!runtime) return { outcome: "inconclusive", evidence: { reason: "runtime_state_not_readable" } };
  if (runtime.synthesized) {
    return { outcome: "failed", evidence: { reason: "runtime_state_row_absent_after_write", observed: "paused_by_default" } };
  }
  return runtime.posture === result.posture
    ? { outcome: "verified", evidence: { posture: runtime.posture, durable: true, requested: params.posture } }
    : { outcome: "failed", evidence: { expected: result.posture, observed: runtime.posture } };
}
