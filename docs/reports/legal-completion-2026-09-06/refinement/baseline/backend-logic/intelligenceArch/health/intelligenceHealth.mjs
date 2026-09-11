// Intelligence Core — provider and route health.
//
// Replaces config-equals-health. Today `HEALTHY` means an API key string is
// non-empty and three model-name env vars are set, so a revoked key, an
// exhausted quota and a misspelled model all read healthy. Worse,
// telemetryCollector attaches `reachability: "updated_by_actual_analysis_calls"`
// while nothing anywhere folds call outcomes into health — a grep for that
// string returns exactly one hit, the string itself.
//
// Five INDEPENDENT states, because collapsing them is what produced false green:
//
//   configured        the provider's credential is present
//   routed            an effective route selects it for some workload/call role
//   reachable         a recent real attempt reached and authenticated
//   recently_healthy  recent attempts meet outcome expectations
//   capability_healthy recent attempts succeeded for the REQUIRED SHAPE
//
// Evidence is recent REAL call outcomes, never a paid synthetic probe. The repo
// already takes this position honestly elsewhere:
// providerCollector.js:35-36 says `not_probed_to_avoid_billable_request`.

import { listProviders, isProviderConfigured } from "../registry/providers.mjs";
import { resolveRoute } from "../policy/routingPolicy.mjs";
import { WORKLOAD, rolesFor, routeKey } from "../contract/workloads.mjs";
import { BILLING_STATE } from "../contract/result.mjs";

export const HEALTH = Object.freeze({
  HEALTHY: "healthy",
  DEGRADED: "degraded",
  UNAVAILABLE: "unavailable",
  IDLE: "idle",          // configured but not routed — NOT unhealthy
  UNKNOWN: "unknown",    // no recent evidence — NOT healthy
});

/**
 * @param {object[]} recentCalls rows from intelligence_calls, newest first
 */
export function foldIntelligenceHealth({ recentCalls = [], revision = null, env = process.env }) {
  // Which providers an effective route actually selects.
  const routes = [];
  for (const workload of Object.values(WORKLOAD)) {
    for (const callRole of rolesFor(workload)) {
      try {
        const r = resolveRoute({ workload, callRole, revision, env });
        routes.push({ ...r, workload, callRole });
      } catch { /* an illegal route cannot be current */ }
    }
  }
  const routedProviders = new Set(routes.map((r) => r.provider));

  const byRoute = new Map();
  for (const call of recentCalls) {
    const key = routeKey(call.workload, call.call_role);
    if (!byRoute.has(key)) byRoute.set(key, []);
    byRoute.get(key).push(call);
  }

  const providers = listProviders().map((p) => {
    const configured = isProviderConfigured(p.id, env);
    const routed = routedProviders.has(p.id);
    const calls = recentCalls.filter((c) => c.provider === p.id);
    // Reachability is a fact about a real attempt: anything that got an HTTP
    // status, or reported usage, reached the provider.
    const reached = calls.some((c) => c.http_status !== null
      || c.billing_state === BILLING_STATE.KNOWN_USAGE);
    let state;
    if (!configured) state = routed ? HEALTH.UNAVAILABLE : HEALTH.IDLE;
    else if (!routed) state = HEALTH.IDLE;         // installed, unused: not unhealthy
    else if (calls.length === 0) state = HEALTH.UNKNOWN;   // no evidence is not health
    else if (!reached) state = HEALTH.UNAVAILABLE;
    else {
      const failures = calls.filter((c) => c.outcome === "failed").length;
      state = failures / calls.length > 0.5 ? HEALTH.DEGRADED : HEALTH.HEALTHY;
    }
    return { providerId: p.id, label: p.label, configured, routed,
             reachable: reached, recentCalls: calls.length, state };
  });

  const workloadRoutes = routes.map((r) => {
    const calls = byRoute.get(routeKey(r.workload, r.callRole)) || [];
    const provider = providers.find((p) => p.providerId === r.provider);
    let state;
    if (!provider?.configured) state = HEALTH.UNAVAILABLE;
    else if (calls.length === 0) state = HEALTH.UNKNOWN;
    else {
      // Capability health is about the REQUIRED SHAPE, not about text working.
      // A naming route whose vision fails is unhealthy even if text succeeds.
      const shapeFailures = calls.filter((c) =>
        c.error_code === "schema_unsupported" || c.error_code === "capability_unsupported").length;
      if (shapeFailures > 0) state = HEALTH.DEGRADED;
      else state = calls.some((c) => c.outcome === "ok") ? HEALTH.HEALTHY : HEALTH.DEGRADED;
    }
    return { route: routeKey(r.workload, r.callRole), provider: r.provider, model: r.model,
             source: r.source, revision: r.revision, state, recentCalls: calls.length };
  });

  return Object.freeze({ providers, routes: workloadRoutes,
                         evidenceWindowCalls: recentCalls.length });
}
