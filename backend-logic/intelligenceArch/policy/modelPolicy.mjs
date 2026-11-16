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
    // BALANCED is a real tier again now that claude-sonnet-5 is registered. It
    // previously collapsed onto DEEP because no mid model was registered — and
    // that collapse is why the first draft of routing revision seq 1, which was
    // supposed to be a no-op rehearsal, would have moved five of eight routes
    // onto the authorship model. A tier table that cannot express what
    // production runs cannot express a no-op.
    // Release 2.2.19g (brief B2): the current Sonnet. Verse assembly's routing revision 3 puts its fine-tuning
    // and writing steps here. The other route on this tier (observability.reasoning) is refused by the legal
    // input boundary before any request, so nothing else moves.
    [MODEL_POLICY_KEY.BALANCED]: "claude-sonnet-5-5",
    // Release 2.2.19g: the deep tier is Claude Opus 5.5, the current Opus. Verse
    // setup's activated revision routes every translation call here.
    [MODEL_POLICY_KEY.DEEP]: "claude-opus-5-5",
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

export const MODEL_POLICY_REVISION = "2026-11-16.2";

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

// The LEGACY per-call model overrides, reproduced exactly.
//
// These are not decoration: production had them set, tuned to a Haiku/Sonnet
// mix, and the first version of this module ignored them — so the deployed
// build silently promoted every translation call to the authorship model. The
// bootstrap's whole job is "what production runs today", and today that is
// whatever these env vars say, not what the code defaults to.
//
// Precedence is the old seam's, unchanged:
//   per-call override -> TRANSLATION_MODEL -> per-call default -> DEFAULT_MODEL
//
// Note `overrides` deliberately shares STRUCTURE's variable, because the old
// seam had no separate call kind for it. Reproducing that faithfully matters
// more than tidiness while the bootstrap is the effective route.
const LEGACY_MODEL_ENV_BY_ROUTE = Object.freeze({
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.RECIPE)]: "TRANSLATION_MODEL_RECIPE",
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.STRUCTURE)]: "TRANSLATION_MODEL_STRUCTURE",
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.OVERRIDES)]: "TRANSLATION_MODEL_STRUCTURE",
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.FRAMING)]: "TRANSLATION_MODEL_FRAMING",
  [routeKey(WORKLOAD.AESTHETIC_NAMING, CALL_ROLE.NAME)]: "AESTHETIC_NAMING_MODEL",
  // The Observer's tier variables. These are the SAME class of override as the
  // translation ones and were missed the same way: resolveIntelligenceTier read
  // them, the old adapter passed the resolved model explicitly, and the first
  // version of this policy resolved tiers from its own table instead — which
  // would have run `reasoning` on the authorship model rather than the one the
  // operator chose.
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.FAST)]: "RORA_INTELLIGENCE_MODEL_FAST",
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.REASONING)]: "RORA_INTELLIGENCE_MODEL_REASONING",
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.CRITICAL)]: "RORA_INTELLIGENCE_MODEL_CRITICAL",
});

const LEGACY_CALL_DEFAULT = Object.freeze({
  [routeKey(WORKLOAD.AESTHETIC_NAMING, CALL_ROLE.NAME)]: "claude-haiku-4-5-20251001",
});

const LEGACY_DEFAULT_MODEL = "claude-opus-5";

/**
 * The model the OLD seam would have chosen for this route, from environment.
 *
 * Returns null when nothing in the legacy chain applies, so tier policy takes
 * over. Only consulted on the bootstrap path — an activated revision means an
 * operator has made a deliberate choice, and these variables are retired at
 * that point rather than silently outranking it.
 */
function legacyEnvModel(workload, callRole, env) {
  const key = routeKey(workload, callRole);
  const named = LEGACY_MODEL_ENV_BY_ROUTE[key];
  const override = named ? env?.[named] : null;
  if (typeof override === "string" && override.trim()) return override.trim();
  // TRANSLATION_MODEL was a TRANSLATION-wide setting. It never reached the
  // Observer, whose tiers resolved only from their own variables — so letting it
  // fall through here would invent an inheritance the old seam did not have.
  if (workload !== WORKLOAD.OBSERVABILITY) {
    const wide = env?.TRANSLATION_MODEL;
    if (typeof wide === "string" && wide.trim()) return wide.trim();
  }
  if (LEGACY_CALL_DEFAULT[key]) return LEGACY_CALL_DEFAULT[key];
  // Only translation fell through to the deployment-wide default in the old
  // seam; observability resolved from its own tier variables.
  if (workload === WORKLOAD.TRANSLATION) return LEGACY_DEFAULT_MODEL;
  return null;
}

export function policyKeyForRoute(workload, callRole, { bootstrap = false } = {}) {
  const table = bootstrap ? BOOTSTRAP_POLICY_BY_ROUTE : DEFAULT_POLICY_BY_ROUTE;
  return table[routeKey(workload, callRole)] ?? MODEL_POLICY_KEY.BALANCED;
}

/** @returns {{ model: string|null, policyKey: string, revision: string }} */
export function resolveModel({ provider, workload, callRole, policyKey = null,
                               bootstrap = false, env = process.env }) {
  const key = policyKey || policyKeyForRoute(workload, callRole, { bootstrap });
  const table = MODEL_BY_PROVIDER_POLICY[provider] || {};

  // On the BOOTSTRAP path the legacy environment overrides win, because they are
  // what production is actually running. Anthropic only: these variables named
  // Anthropic models and were never provider-neutral, so applying them to a
  // different vendor would produce a model id that provider does not have.
  if (bootstrap && !policyKey && provider === "anthropic") {
    const legacy = legacyEnvModel(workload, callRole, env);
    if (legacy) {
      return { model: legacy, policyKey: key, revision: MODEL_POLICY_REVISION, source: "legacy_env" };
    }
  }

  return {
    model: table[key] ?? null,
    policyKey: key,
    revision: MODEL_POLICY_REVISION,
    source: bootstrap ? "bootstrap_policy" : "policy",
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
