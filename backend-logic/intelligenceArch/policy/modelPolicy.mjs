// Intelligence Core — logical model policy.
//
// Two shapes had to reconcile. Translation named models directly per call kind
// (TRANSLATION_MODEL_RECIPE and friends); the Observer named logical tiers
// (fast / reasoning / critical) and resolved them through its own env family.
// The tier argument is the better one and `controlPlaneArch/intelligence.js`
// already makes it: code that names a model inherits every quirk of that model,
// code that names a TIER inherits none.
//
// So routing resolves a PROVIDER, model policy resolves a logical key to an
// exact versioned model id, and the exact id is snapshotted onto every attempt.
// A policy change never rewrites what a past call actually used.
//
// THE INHERITANCE TRAP THIS CLOSES: in the old seam, TRANSLATION_MODEL sat
// ABOVE the per-call naming default, so an operator setting it for translation
// silently promoted aesthetic naming from Haiku to that model — the cheapest
// call in the system running on the most expensive model, triggered by a
// variable set for an unrelated reason. Model policy here is explicit per
// workload and DOES NOT INHERIT across workloads.

import { WORKLOAD, CALL_ROLE, routeKey } from "../contract/workloads.mjs";

export const MODEL_POLICY_KEY = Object.freeze({
  FAST: "fast",
  BALANCED: "balanced",
  DEEP: "deep",
});

// Checked-in defaults, chosen to reproduce the models each route runs on today.
const DEFAULT_POLICY_BY_ROUTE = Object.freeze({
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.RECIPE)]: MODEL_POLICY_KEY.DEEP,
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.STRUCTURE)]: MODEL_POLICY_KEY.DEEP,
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.OVERRIDES)]: MODEL_POLICY_KEY.DEEP,
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.FRAMING)]: MODEL_POLICY_KEY.DEEP,
  [routeKey(WORKLOAD.AESTHETIC_NAMING, CALL_ROLE.NAME)]: MODEL_POLICY_KEY.FAST,
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.FAST)]: MODEL_POLICY_KEY.FAST,
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.REASONING)]: MODEL_POLICY_KEY.BALANCED,
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.CRITICAL)]: MODEL_POLICY_KEY.DEEP,
});

// Logical key -> exact model, per provider.
//
// Anthropic's entries are the models this platform actually runs today, taken
// from the seam's own defaults. OpenAI's are deliberately EMPTY: choosing a
// target model from memory is exactly what the governing brief forbids, and an
// unproven id here would be enforced by capability preflight as though it were
// a fact. They are filled by the operator at rollout, with live proof.
const MODEL_BY_PROVIDER_POLICY = Object.freeze({
  anthropic: Object.freeze({
    [MODEL_POLICY_KEY.FAST]: "claude-haiku-4-5-20251001",
    [MODEL_POLICY_KEY.BALANCED]: "claude-opus-5",
    [MODEL_POLICY_KEY.DEEP]: "claude-opus-5",
  }),
  openai: Object.freeze({}),      // OPERATOR VERIFY + LIVE PROOF REQUIRED
});

export const MODEL_POLICY_REVISION = "2026-09-04.1";

export function policyKeyForRoute(workload, callRole) {
  return DEFAULT_POLICY_BY_ROUTE[routeKey(workload, callRole)] ?? MODEL_POLICY_KEY.BALANCED;
}

/** @returns {{ model: string|null, policyKey: string, revision: string }} */
export function resolveModel({ provider, workload, callRole, policyKey = null }) {
  const key = policyKey || policyKeyForRoute(workload, callRole);
  const table = MODEL_BY_PROVIDER_POLICY[provider] || {};
  return {
    model: table[key] ?? null,
    policyKey: key,
    revision: MODEL_POLICY_REVISION,
  };
}

export function describeModelPolicy() {
  return Object.freeze({
    revision: MODEL_POLICY_REVISION,
    routes: DEFAULT_POLICY_BY_ROUTE,
    models: MODEL_BY_PROVIDER_POLICY,
  });
}
