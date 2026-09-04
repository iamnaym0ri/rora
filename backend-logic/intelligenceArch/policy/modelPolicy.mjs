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

// Tiers are matched to what the CALL actually does, not applied uniformly.
//
// This is the intent the previous architecture wrote down and never achieved.
// modelProvider.mjs describes its own three calls as:
//
//   recipe    cross-recipe classification against a CLOSED MENU
//   structure layout/preset/tone/palette, ALSO a closed menu
//   framing   THE ONLY CALL THAT WRITES PROSE
//
// and its V2/E notes say the classification calls should run on a fast model
// while authorship stays on the deliberate one. That never happened, because
// every per-call override fell through to a single TRANSLATION_MODEL — so the
// cheapest, most mechanical call in the pipeline ran on the most expensive
// model available, on every generation, forever.
//
// Picking from a closed menu does not need a reasoning-heavy model. Writing a
// Verse's framing does. These keys say so.
const DEFAULT_POLICY_BY_ROUTE = Object.freeze({
  // Classification against a closed menu, and it can exit the run at one call.
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.RECIPE)]: MODEL_POLICY_KEY.FAST,
  // Also a closed menu, but it decides the Verse's whole shape and a bad pick
  // costs the owner a reroll — mid tier, not the cheapest.
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.STRUCTURE)]: MODEL_POLICY_KEY.BALANCED,
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.OVERRIDES)]: MODEL_POLICY_KEY.BALANCED,
  // The only call that writes prose a user will read. This one is worth it.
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
    // Anthropic has no registered mid model, so BALANCED and DEEP resolve to the
    // same id. That is recorded honestly rather than papered over with a third
    // name that would imply a distinction this provider does not offer here.
    [MODEL_POLICY_KEY.BALANCED]: "claude-opus-5",
    [MODEL_POLICY_KEY.DEEP]: "claude-opus-5",
  }),
  // Every id below was LIVE PROVEN on 2026-09-04 against all six of Rora's real
  // schemas, plus vision, store:false and reasoning effort. Pinned to dated
  // snapshots so a silent upstream reassignment cannot change what Rora runs.
  openai: Object.freeze({
    [MODEL_POLICY_KEY.FAST]: "gpt-5.4-nano-2026-03-17",
    [MODEL_POLICY_KEY.BALANCED]: "gpt-5.4-mini-2026-03-17",
    [MODEL_POLICY_KEY.DEEP]: "gpt-5.5-2026-04-23",
  }),
});

export const MODEL_POLICY_REVISION = "2026-09-04.2";

// What production runs TODAY, before any policy revision is activated.
//
// The task-matched tiers above are the intended destination, but applying them
// the moment the planner started routing through the Core would have silently
// moved translation.recipe from the authorship model to the fast one — a change
// to the call that decides which recipe a Verse becomes, made by a refactor
// nobody reviewed as a quality decision.
//
// So the bootstrap mirrors current behaviour exactly, and the task-matched tiers
// take effect when an operator ACTIVATES a revision. Phase 9's bake-off exists
// to produce the evidence for that decision; until then, cheaper is a proposal,
// not a default.
const BOOTSTRAP_POLICY_BY_ROUTE = Object.freeze({
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.RECIPE)]: MODEL_POLICY_KEY.DEEP,
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.STRUCTURE)]: MODEL_POLICY_KEY.DEEP,
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.OVERRIDES)]: MODEL_POLICY_KEY.DEEP,
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.FRAMING)]: MODEL_POLICY_KEY.DEEP,
  // Naming already ran on the fast model, so this is unchanged.
  [routeKey(WORKLOAD.AESTHETIC_NAMING, CALL_ROLE.NAME)]: MODEL_POLICY_KEY.FAST,
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.FAST)]: MODEL_POLICY_KEY.FAST,
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.REASONING)]: MODEL_POLICY_KEY.BALANCED,
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.CRITICAL)]: MODEL_POLICY_KEY.DEEP,
});

export function policyKeyForRoute(workload, callRole, { bootstrap = false } = {}) {
  const table = bootstrap ? BOOTSTRAP_POLICY_BY_ROUTE : DEFAULT_POLICY_BY_ROUTE;
  return table[routeKey(workload, callRole)] ?? MODEL_POLICY_KEY.BALANCED;
}

/** @returns {{ model: string|null, policyKey: string, revision: string }} */
export function resolveModel({ provider, workload, callRole, policyKey = null, bootstrap = false }) {
  const key = policyKey || policyKeyForRoute(workload, callRole, { bootstrap });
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
    bootstrapRoutes: BOOTSTRAP_POLICY_BY_ROUTE,
    models: MODEL_BY_PROVIDER_POLICY,
  });
}
