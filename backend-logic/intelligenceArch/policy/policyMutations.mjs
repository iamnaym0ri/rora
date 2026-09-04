// Intelligence Core — the high-blast mutations.
//
// Effects only. Authorization, typed approval, execution intent, the durable
// ops run and the audit entry all live in the router, exactly as they do for
// automation policy activation — this module is what runs once those gates have
// passed, and it is deliberately unable to grant itself permission.
//
// Every mutation here can change what Rora pays and what its users receive, so
// each one:
//   · validates BEFORE it commits, and refuses rather than half-applying;
//   · names the privileged account that performed it;
//   · leaves the previous revision readable as `superseded` rather than deleted.

import { supabase } from "../../shared/db.js";
import { validateRevision } from "./routingPolicy.mjs";
import { valueAttempt } from "../accounting/pricing.mjs";

const ROUTING_REVISIONS = "intelligence_routing_revisions";
const ROUTING_RULES = "intelligence_routing_rules";
const PRICING_REVISIONS = "intelligence_pricing_revisions";
const PRICING_RATES = "intelligence_pricing_rates";
const CALLS = "intelligence_calls";
const VALUATIONS = "intelligence_call_valuations";

export class IntelligenceMutationError extends Error {
  constructor(code, message, detail = null) {
    super(message);
    this.name = "IntelligenceMutationError";
    this.code = code;
    this.status = 400;
    this.detail = detail;
  }
}

async function revisionBySeq(db, table, seq) {
  const { data, error } = await db.from(table).select("*").eq("revision_seq", seq).maybeSingle();
  if (error) throw new IntelligenceMutationError("intelligence_revision_read_failed", error.message);
  return data || null;
}

/**
 * Preview an activation without performing it.
 *
 * The router shows this in the typed-confirmation panel, so an operator
 * approves a diff rather than a revision number. Arming a route is the
 * expensive direction; it should be the one you can see.
 */
export async function previewRoutingActivation({ seq, db = supabase, env = process.env }) {
  const revision = await revisionBySeq(db, ROUTING_REVISIONS, seq);
  if (!revision) throw new IntelligenceMutationError("intelligence_revision_unknown", `No routing revision ${seq}.`);
  if (revision.status === "active") {
    throw new IntelligenceMutationError("intelligence_revision_already_active", `Revision ${seq} is already active.`);
  }
  const { data: rules } = await db.from(ROUTING_RULES)
    .select("workload, call_role, provider_id, model_policy_key, enabled").eq("revision_id", revision.id);

  const problems = validateRevision({ rules: rules || [], env });
  const { resolveRoute } = await import("./routingPolicy.mjs");
  const { rolesFor, workloadIds } = await import("../contract/workloads.mjs");

  const current = await activeRoutingRevision({ db });
  const diff = [];
  for (const workload of workloadIds()) {
    for (const callRole of rolesFor(workload)) {
      const before = resolveRoute({ workload, callRole, revision: current, env });
      const after = resolveRoute({ workload, callRole, revision: { revision_seq: seq, rules: rules || [] }, env });
      diff.push({
        route: `${workload}.${callRole}`,
        before: `${before.provider}/${before.model}`,
        after: `${after.provider}/${after.model}`,
        changed: before.provider !== after.provider || before.model !== after.model,
      });
    }
  }
  return { seq, note: revision.note, rules: rules || [], problems, diff,
           changedCount: diff.filter((d) => d.changed).length };
}

export async function activeRoutingRevision({ db = supabase } = {}) {
  const { data } = await db.from(ROUTING_REVISIONS).select("id, revision_seq").eq("status", "active").maybeSingle();
  if (!data) return null;
  const { data: rules } = await db.from(ROUTING_RULES)
    .select("workload, call_role, provider_id, model_policy_key, enabled").eq("revision_id", data.id);
  return { revision_seq: data.revision_seq, id: data.id, rules: rules || [] };
}

/** Arm a routing revision. Root-gated upstream. */
export async function activateRoutingRevision({ seq, privilegedAccountId, db = supabase, env = process.env }) {
  const preview = await previewRoutingActivation({ seq, db, env });
  // Refusing here rather than at call time is the cheap direction: a revision
  // that cannot serve every rule must never become the thing production reads.
  if (preview.problems.length) {
    throw new IntelligenceMutationError("intelligence_revision_invalid",
      "Revision does not validate against this deployment.", preview.problems);
  }
  const revision = await revisionBySeq(db, ROUTING_REVISIONS, seq);

  const now = new Date().toISOString();
  const { error: supersedeError } = await db.from(ROUTING_REVISIONS)
    .update({ status: "superseded", superseded_at: now }).eq("status", "active");
  if (supersedeError) {
    throw new IntelligenceMutationError("intelligence_supersede_failed", supersedeError.message);
  }
  const { error } = await db.from(ROUTING_REVISIONS).update({
    status: "active", activated_at: now, activated_by_privileged_account_id: privilegedAccountId,
  }).eq("id", revision.id);
  if (error) throw new IntelligenceMutationError("intelligence_activation_failed", error.message);

  return { seq, activatedAt: now, changedRoutes: preview.changedCount, diff: preview.diff };
}

/**
 * Stand a routing revision down.
 *
 * The cheap direction, and mod-tier upstream on purpose: an emergency stop
 * nobody can reach is not an emergency stop. Routing falls back to the
 * environment bootstrap, which needs no database and no deploy.
 */
export async function rollbackRoutingRevision({ privilegedAccountId, db = supabase }) {
  const current = await activeRoutingRevision({ db });
  if (!current) {
    throw new IntelligenceMutationError("intelligence_no_active_revision",
      "No routing revision is active; the environment bootstrap is already effective.");
  }
  const { error } = await db.from(ROUTING_REVISIONS)
    .update({ status: "superseded", superseded_at: new Date().toISOString() })
    .eq("id", current.id);
  if (error) throw new IntelligenceMutationError("intelligence_rollback_failed", error.message);
  return { supersededSeq: current.revision_seq, effectiveSource: "bootstrap",
           note: "Routing now resolves from the environment bootstrap." };
}

/** Arm a pricing revision. Root-gated upstream. */
export async function activatePricingRevision({ seq, privilegedAccountId, db = supabase }) {
  const revision = await revisionBySeq(db, PRICING_REVISIONS, seq);
  if (!revision) throw new IntelligenceMutationError("intelligence_revision_unknown", `No pricing revision ${seq}.`);
  if (revision.status === "active") {
    throw new IntelligenceMutationError("intelligence_revision_already_active", `Pricing revision ${seq} is already active.`);
  }
  const { data: rates } = await db.from(PRICING_RATES).select("provider, model").eq("revision_id", revision.id);
  if (!rates?.length) {
    throw new IntelligenceMutationError("intelligence_pricing_empty",
      "A pricing revision with no rates would value every call as unknown_model.");
  }
  const now = new Date().toISOString();
  await db.from(PRICING_REVISIONS).update({ status: "superseded" }).eq("status", "active");
  const { error } = await db.from(PRICING_REVISIONS).update({
    status: "active", activated_at: now, activated_by_privileged_account_id: privilegedAccountId,
  }).eq("id", revision.id);
  if (error) throw new IntelligenceMutationError("intelligence_activation_failed", error.message);
  const models = [...new Set(rates.map((r) => `${r.provider}/${r.model}`))];
  return { seq, activatedAt: now, rateCount: rates.length, models };
}

/**
 * Re-value calls whose latest valuation is not `priced`.
 *
 * APPEND-ONLY. Never touches intelligence_calls — the database refuses that
 * anyway, which is the point of the separation. Historical usage is not a thing
 * a price change gets to edit.
 */
export async function revalueUnpricedCalls({ privilegedAccountId, limit = 5000, db = supabase, dryRun = false }) {
  const { data: revision } = await db.from(PRICING_REVISIONS)
    .select("id, revision_seq, currency").eq("status", "active").maybeSingle();
  if (!revision) {
    throw new IntelligenceMutationError("intelligence_no_active_pricing", "No pricing revision is active.");
  }
  const { data: rates } = await db.from(PRICING_RATES)
    .select("provider, model, dimension, service_tier, unit_rate").eq("revision_id", revision.id);
  const byModel = new Map();
  for (const r of rates || []) {
    const k = `${r.provider}:${r.model}`;
    if (!byModel.has(k)) byModel.set(k, []);
    byModel.get(k).push(r);
  }

  const { data: calls } = await db.from(CALLS)
    .select("call_id, provider, model, billing_state, usage_input_tokens, usage_cached_input_tokens, "
      + "usage_cache_write_5m_tokens, usage_cache_write_1h_tokens, usage_output_tokens, "
      + "usage_reasoning_tokens, usage_service_tier, usage_completeness")
    .limit(limit);

  const latest = new Map();
  const { data: valuations } = await db.from(VALUATIONS).select("call_id, valuation_seq, pricing_status");
  for (const v of valuations || []) {
    const prev = latest.get(v.call_id);
    if (!prev || v.valuation_seq > prev.valuation_seq) latest.set(v.call_id, v);
  }

  const rows = [];
  const transitions = new Map();
  for (const call of calls || []) {
    const current = latest.get(call.call_id);
    if (!current || current.pricing_status === "priced") continue;
    const attempt = { billingState: call.billing_state, usage: {
      input: call.usage_input_tokens, cachedInput: call.usage_cached_input_tokens,
      cacheWrite5m: call.usage_cache_write_5m_tokens, cacheWrite1h: call.usage_cache_write_1h_tokens,
      output: call.usage_output_tokens, reasoning: call.usage_reasoning_tokens,
      serviceTier: call.usage_service_tier, completeness: call.usage_completeness } };
    const v = valueAttempt({ attempt, revision, rates: byModel.get(`${call.provider}:${call.model}`) || [] });
    const key = `${current.pricing_status} -> ${v.pricingStatus}`;
    transitions.set(key, (transitions.get(key) || 0) + 1);
    // Only append when the verdict improves; restating it grows history without
    // adding truth.
    if (v.pricingStatus === current.pricing_status && v.amount === null) continue;
    rows.push({
      call_id: call.call_id, valuation_seq: current.valuation_seq + 1,
      pricing_revision_id: v.pricingRevisionId, pricing_status: v.pricingStatus,
      currency: v.currency, rate_snapshot: v.rateSnapshot, amount: v.amount,
      computed_by: privilegedAccountId ? `root:${privilegedAccountId}` : "system",
      note: `revalued against pricing revision seq ${revision.revision_seq}`,
    });
  }

  const summary = { pricingRevisionSeq: revision.revision_seq, candidates: rows.length,
                    transitions: Object.fromEntries(transitions),
                    totalAmount: Number(rows.reduce((s, r) => s + Number(r.amount || 0), 0).toFixed(10)) };
  if (dryRun || !rows.length) return { ...summary, applied: 0 };

  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from(VALUATIONS).insert(rows.slice(i, i + 200));
    if (error) throw new IntelligenceMutationError("intelligence_revaluation_failed", error.message);
  }
  return { ...summary, applied: rows.length };
}
