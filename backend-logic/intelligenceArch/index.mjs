// Rora Intelligence Core — the public entry point.
//
// Consumers import THIS and nothing deeper. `intelligenceIsolation.mjs`
// enforces that, because the value of a boundary is exactly the discipline of
// not reaching around it: the previous architecture's provider seam was also
// "the one interface", and it leaked anyway — through `userContent`, which let
// one caller hand Anthropic wire objects straight through.
//
// Phase 1 establishes the contracts and registries. `invoke()` arrives with the
// Anthropic adapter in Phase 2; nothing in the runtime calls this module yet.

export {
  WORKLOAD, CALL_ROLE, routeKey, allRouteKeys, rolesFor, isValidWorkloadRole,
} from "./contract/workloads.mjs";
export { PART, textPart, imageUrlPart, normalizeContent } from "./contract/content.mjs";
export { INTELLIGENCE_ERROR, IntelligenceError, isRetryableClass } from "./contract/errors.mjs";
export {
  USAGE_DIMENSION, ADDITIVE_DIMENSIONS, USAGE_COMPLETENESS, normalizeUsage, emptyUsage,
} from "./contract/usage.mjs";
export { OUTCOME, FINISH, BILLING_STATE, mustNotValueAsZero } from "./contract/result.mjs";
export { REASONING, normalizeInvocation } from "./contract/invocation.mjs";
export { listProviders, providerIds, isProviderConfigured } from "./registry/providers.mjs";
export { capabilitiesForModel, isRegisteredModel, CAPABILITY_REVISION } from "./registry/models.mjs";
