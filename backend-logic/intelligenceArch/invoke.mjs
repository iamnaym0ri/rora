import { assertLegalInputBoundary, assertLegalProviderBoundary } from "./contract/legalInputBoundary.mjs";
// Intelligence Core — the invocation boundary.
//
// Consumers call THIS. Everything a provider call needs to be safe, routed and
// accounted happens here, in one place, which is the whole point: the previous
// architecture spread these concerns across three consumers and lost most of
// them. Accounting in particular is driven from here rather than assembled by
// the caller — that is what structurally ends the Promise.all loss, because
// persistence no longer depends on a parent aggregate promise resolving.
//
// Order matters and is deliberate:
//
//   1. validate the invocation        — a bad shape costs nothing
//   2. resolve the route              — one authority, no consumer choice
//   3. capability + schema preflight  — REFUSE BEFORE SPEND
//   4. execute with a bounded deadline and Core-owned retry
//   5. record every physical attempt  — non-fatal, never blocks the result
//
// Step 3 is the one the old seam had nowhere to put. A naming call routed to a
// text-only model, or a schema carrying a keyword the provider rejects, used to
// be a paid failure; here it is a refusal that costs nothing.

import { randomUUID } from "node:crypto";
import { normalizeInvocation } from "./contract/invocation.mjs";
import { IntelligenceError, INTELLIGENCE_ERROR } from "./contract/errors.mjs";
import { resolveRoute } from "./policy/routingPolicy.mjs";
import { adapterFor } from "./adapters/index.mjs";
import { capabilitiesForModel, CAPABILITY_REVISION } from "./registry/models.mjs";
import { preflight, assertSchemaSupported, supportsReasoning } from "./registry/capabilities.mjs";
import { executeInvocation } from "./execute.mjs";
import { createLedger } from "./accounting/ledger.mjs";
import { createLedgerModel } from "./accounting/ledgerModel.mjs";

let sharedLedger = null;
function ledger() {
  if (!sharedLedger) sharedLedger = createLedger();
  return sharedLedger;
}

// The active routing revision, cached briefly. A read failure falls through to
// the environment bootstrap rather than failing the call: routing must survive
// a database blip, which is also why the emergency override is env-based.
let revisionCache = { at: 0, value: null };
const REVISION_TTL_MS = 30_000;

async function activeRevision({ model }) {
  if (Date.now() - revisionCache.at < REVISION_TTL_MS) return revisionCache.value;
  try {
    const value = await model.activeRoutingRevision();
    revisionCache = { at: Date.now(), value };
    return value;
  } catch {
    revisionCache = { at: Date.now(), value: null };
    return null;
  }
}

/**
 * One logical intelligence invocation.
 *
 * @returns {Promise<object>} the normalized result
 * @throws  {IntelligenceError}
 */
export async function invoke(input, { env = process.env, ledgerImpl = null, revision } = {}) {
  assertLegalInputBoundary(input);
  const invocation = normalizeInvocation(input);
  const { workload, callRole } = invocation;
  const acct = ledgerImpl || ledger();

  const rev = revision !== undefined ? revision : await activeRevision({ model: routingModel() });
  const route = invocation.routeOverride
    ? { ...resolveRoute({ workload, callRole, revision: rev, env }), ...invocation.routeOverride }
    : resolveRoute({ workload, callRole, revision: rev, env });

  assertLegalProviderBoundary(workload, route.provider);
  const adapter = await adapterFor(route.provider);
  if (!adapter) {
    throw new IntelligenceError(INTELLIGENCE_ERROR.UNCONFIGURED,
      `No adapter is installed for provider ${route.provider}.`);
  }
  if (!adapter.configured(env)) {
    throw new IntelligenceError(INTELLIGENCE_ERROR.UNCONFIGURED,
      `Provider ${route.provider} has no credential in this deployment.`);
  }
  if (!route.model) {
    throw new IntelligenceError(INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED,
      `Provider ${route.provider} has no model registered for policy "${route.policyKey}".`);
  }

  // ── preflight: refuse before spend ───────────────────────────────────────
  const capabilities = capabilitiesForModel(route.provider, route.model);
  const capabilityProblem = preflight(capabilities, {
    requiredCapabilities: invocation.requiredCapabilities,
    maxOutputTokens: invocation.maxOutputTokens,
  });
  if (capabilityProblem) {
    throw new IntelligenceError(INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED,
      `${route.provider}/${route.model}: ${capabilityProblem}`);
  }
  const bannedKeywords = assertSchemaSupported(capabilities, invocation.schema);
  if (bannedKeywords) {
    throw new IntelligenceError(INTELLIGENCE_ERROR.SCHEMA_UNSUPPORTED,
      `${route.provider}/${route.model} rejects schema keywords: ${bannedKeywords.join(", ")}`);
  }
  // A reasoning level a registered model is PROVEN to refuse is dropped rather
  // than sent — but only for a measured model, never for an unmeasured one.
  const effective = supportsReasoning(capabilities, invocation.reasoning)
    ? invocation
    : Object.freeze({ ...invocation, reasoning: null });

  const logicalInvocationId = input?.run?.logicalInvocationId || randomUUID();

  // A consumer that does not open a run still spends money, and the ledger's
  // recordAttempts() needs a parent. Before this, an invocation with no runId
  // was silently unaccounted — found by an end-to-end live call, not by a
  // mocked test, because every double supplied a run out of habit.
  //
  // So the Core opens one. Accounting must never depend on a consumer
  // remembering to; that dependency is the exact failure this plane exists to
  // end. An implicitly-opened run is marked, so a report can tell a consumer
  // that manages its own lifecycle from one that does not.
  let runId = input?.run?.runId || null;
  let implicitRun = false;
  if (!runId) {
    // Both counters open at zero. `physical_attempt_count >= logical_call_count`
    // is a live CHECK, so seeding a logical call before any attempt exists is
    // refused — correctly: a logical call that produced no attempt did not
    // happen. Both are set on completion, when the real numbers are known.
    runId = await acct.openRun({ workload, logical_call_count: 0, physical_attempt_count: 0 });
    implicitRun = Boolean(runId);
  }

  let outcome;
  try {
    outcome = await executeInvocation({
      adapter, invocation: effective, model: route.model,
      workload, callRole, logicalInvocationId, env,
      signal: invocation.signal, deadlineMs: invocation.timeoutMs,
    });
  } catch (error) {
    // A failed invocation still produced physical attempts, some of which may
    // have been billed. Recording them is the entire point.
    const attempts = decorate(error.attempts, route);
    await acct.recordAttempts({ runId, attempts });
    if (implicitRun) {
      await acct.completeRun(runId, { completed_at: new Date().toISOString(),
        outcome: "rejected", logical_call_count: 1,
        physical_attempt_count: attempts.length, routing_revision: route.revision });
    }
    throw error;
  }

  const attempts = decorate(outcome.attempts, route);
  await acct.recordAttempts({ runId, attempts });
  if (implicitRun) {
    await acct.completeRun(runId, { completed_at: new Date().toISOString(),
      outcome: "accepted", logical_call_count: 1,
      physical_attempt_count: attempts.length, routing_revision: route.revision });
  }
  return Object.freeze({
    ...outcome.result,
    run: { runId, logicalInvocationId },
    routing: { policyRevision: route.revision, source: route.source,
               modelPolicyRevision: route.modelPolicyRevision,
               capabilityRevision: CAPABILITY_REVISION },
  });
}

function decorate(attempts, route) {
  return (attempts || []).map((a) => ({
    ...a,
    routingRevision: route.revision,
    modelPolicyRevision: route.modelPolicyRevision,
  }));
}

// Lazily built so importing the Core does not require a database.
let _routingModel = null;
function routingModel() {
  if (!_routingModel) {
    const base = createLedgerModel();
    _routingModel = {
      ...base,
      async activeRoutingRevision() {
        const { supabase } = await import("../shared/db.js");
        const { data: rev } = await supabase.from("intelligence_routing_revisions")
          .select("id, revision_seq").eq("status", "active").maybeSingle();
        if (!rev) return null;
        const { data: rules } = await supabase.from("intelligence_routing_rules")
          .select("workload, call_role, provider_id, model_policy_key, enabled")
          .eq("revision_id", rev.id);
        return { ...rev, rules: rules || [] };
      },
    };
  }
  return _routingModel;
}

/** Test seam: drop the cached routing revision. */
export function resetRoutingCache() {
  revisionCache = { at: 0, value: null };
}
