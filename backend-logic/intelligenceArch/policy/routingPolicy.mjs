// Intelligence Core — THE routing authority.
//
// Exactly one module in this platform answers "which provider serves this
// workload and call role", and `tests/intelligenceIsolation.mjs` asserts that
// exactly one module exports `resolveRoute`.
//
// This is the amendment's single-authority requirement made structural.
// `controlPlaneArch/intelligence.js` keeps the Observer DOMAIN contract — its
// tiers, its analysis schema, its parser, its escalation gates, its
// non-execution guarantee — and loses the ability to choose a vendor. Observer
// maps severity to a logical tier, and that tier arrives here as a call role.
//
// SHAPE. The recon proposed automationArch/policyService as the versioned-policy
// precedent; verification rejected it for the property that matters — it arms
// and disarms ONE row and its `version` is a monotonic counter, so there are no
// prior revisions and no rollback. The activate/rollback shape here comes from
// moderation_policy_versions instead, whose own DDL was never checked in.
//
// PRECEDENCE: workload.callRole -> workload.* -> environment bootstrap.

import { isValidWorkloadRole, routeKey } from "../contract/workloads.mjs";
import { IntelligenceError, INTELLIGENCE_ERROR } from "../contract/errors.mjs";
import { isProviderConfigured } from "../registry/providers.mjs";
import { resolveModel } from "./modelPolicy.mjs";

export const ROUTING_SOURCE = Object.freeze({
  POLICY: "policy",
  BOOTSTRAP: "bootstrap",
});

// The environment bootstrap. Used when no active revision exists, and as the
// emergency override — deliberately independent of the database, because a
// rollback that requires the database to be healthy is not a rollback.
//
// RORA_INTELLIGENCE_ROUTE_OVERRIDE forces every workload to one provider.
// RORA_INTELLIGENCE_PROVIDER is the legacy Observer variable, still honoured as
// bootstrap for that workload only, and removed in Phase 12.
function bootstrapProvider({ workload, env }) {
  const override = String(env.RORA_INTELLIGENCE_ROUTE_OVERRIDE || "").trim();
  if (override) return override;
  const perWorkload = String(env[`RORA_INTELLIGENCE_PROVIDER_${workload.toUpperCase()}`] || "").trim();
  if (perWorkload) return perWorkload;
  if (workload === "observability") {
    const legacy = String(env.RORA_INTELLIGENCE_PROVIDER || "").trim();
    if (legacy) return legacy;
  }
  // Anthropic is the effective default until a revision says otherwise. That is
  // the state this phase ships in: policy exists, Anthropic remains current.
  return "anthropic";
}

/**
 * The single authority. Resolves a route to an exact provider and model.
 *
 * @returns {{ provider, model, source, revision, policyKey, modelPolicyRevision }}
 */
export function resolveRoute({ workload, callRole, revision = null, env = process.env }) {
  if (!isValidWorkloadRole(workload, callRole)) {
    throw new IntelligenceError(
      INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED,
      `No intelligence route exists for ${String(workload)}.${String(callRole)}`,
    );
  }

  let provider = null;
  let source = ROUTING_SOURCE.BOOTSTRAP;
  let revisionId = null;
  let rulePolicyKey = null;

  if (revision?.rules?.length) {
    const exact = revision.rules.find(
      (r) => r.workload === workload && r.call_role === callRole && r.enabled);
    const wildcard = revision.rules.find(
      (r) => r.workload === workload && r.call_role === null && r.enabled);
    const rule = exact || wildcard;
    if (rule) {
      provider = rule.provider_id;
      source = ROUTING_SOURCE.POLICY;
      revisionId = revision.revision_seq ?? revision.id ?? null;
      // A rule's model_policy_key is the whole reason the column exists: it is
      // how an operator moves ONE route to a different tier without touching
      // the checked-in defaults. It was being stored and then ignored, so every
      // rule silently resolved to the route's default tier.
      rulePolicyKey = rule.model_policy_key || null;
    }
  }
  if (!provider) provider = bootstrapProvider({ workload, env });

  // A bootstrap route uses the bootstrap model policy — today's behaviour. Only
  // an ACTIVATED revision moves a route onto the task-matched tiers.
  const { model, policyKey, revision: modelPolicyRevision } =
    resolveModel({ provider, workload, callRole, policyKey: rulePolicyKey,
                   bootstrap: source === ROUTING_SOURCE.BOOTSTRAP, env });

  return Object.freeze({
    routeKey: routeKey(workload, callRole),
    provider, model, source,
    revision: revisionId ? String(revisionId) : ROUTING_SOURCE.BOOTSTRAP,
    policyKey, modelPolicyRevision,
  });
}

/**
 * Is the provider this workload currently routes to configured?
 *
 * Consumers use this for their cheap early-exit guard. It exists so a consumer
 * never has to name a vendor to ask whether it can proceed — the aesthetic
 * naming service used to call `isModelProviderConfigured()`, which asked "does
 * Anthropic have a key" on behalf of all three workloads, and would have been
 * the wrong question the moment two providers were in play.
 *
 * Answers from the bootstrap rather than the active revision: this runs before
 * any work, and trading a free guard for a database round trip is a bad deal.
 * A mis-answer costs one refused invocation, which the Core reports as
 * `unconfigured` without spending anything.
 */
export function isWorkloadProviderConfigured(workload, { env = process.env } = {}) {
  try {
    return isProviderConfigured(bootstrapProvider({ workload, env }), env);
  } catch {
    return false;
  }
}

/**
 * Validate a revision BEFORE it can become active.
 *
 * A revision that would route aesthetic naming to a model without vision, or to
 * a provider with no configured credential, must not be activatable at all —
 * refusing at activation is cheaper than refusing at every call, and far
 * cheaper than discovering it in production.
 */
export function validateRevision({ rules = [], env = process.env, requireConfigured = true }) {
  const problems = [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (rule.call_role !== null && !isValidWorkloadRole(rule.workload, rule.call_role)) {
      problems.push(`${rule.workload}.${rule.call_role}: not a legal route`);
      continue;
    }
    if (requireConfigured && !isProviderConfigured(rule.provider_id, env)) {
      problems.push(`${rule.workload}.${rule.call_role ?? "*"}: provider ${rule.provider_id} has no credential`);
    }
    const { model } = resolveModel({
      provider: rule.provider_id, workload: rule.workload,
      callRole: rule.call_role ?? "framing", policyKey: rule.model_policy_key });
    if (!model) {
      problems.push(`${rule.workload}.${rule.call_role ?? "*"}: ${rule.provider_id} has no model for policy "${rule.model_policy_key}"`);
    }
  }
  return problems;
}
