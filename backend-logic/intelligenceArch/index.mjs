// Rora Intelligence Core — the public entry point.
//
// Consumers import THIS and nothing deeper. `intelligenceIsolation.mjs`
// enforces that, because the value of a boundary is exactly the discipline of
// not reaching around it: the previous architecture's provider seam was also
// "the one interface", and it leaked anyway — through `userContent`, which let
// one caller hand Anthropic wire objects straight through.
//
// `invoke()` is the single entry point: it validates, routes, refuses before
// spend, executes with a bounded deadline and Core-owned retry, and records
// every physical attempt — all in one boundary.

export { invoke, resetRoutingCache } from "./invoke.mjs";
// Consumers that own a logical operation open its run here. Exported from the
// entry point rather than reached for directly, so the boundary the isolation
// suite enforces stays intact.
export { createLedger } from "./accounting/ledger.mjs";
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
// Release 2.2.19g: a caller may observe the Core's retries of its own calls (Verse assembly's progress).
export { withInvocationObserver } from "./contract/observer.mjs";
export { listProviders, providerIds, isProviderConfigured } from "./registry/providers.mjs";
export { resolveRoute, validateRevision, isWorkloadProviderConfigured, ROUTING_SOURCE }
  from "./policy/routingPolicy.mjs";
export { capabilitiesForModel, isRegisteredModel, CAPABILITY_REVISION } from "./registry/models.mjs";
