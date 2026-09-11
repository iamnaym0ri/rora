// Intelligence Core — the Admin read model.
//
// Canonical truth is the raw ledger. This shapes bounded responses and keeps
// Rora's three-state discipline: `ok`, `unavailable` and `not_applicable` are
// different answers, and none of them is zero. Two states must never be
// conflated — "no calls in this window" and "calls exist but are unpriced" —
// because reporting the second as a total silently under-reports spend.
//
// Economics reads are AGGREGATE-ONLY and never expose user_id. The column
// exists for future abuse and operational use; surfacing it needs a new root
// action and a separate policy decision.

import { supabase } from "../shared/db.js";
import { foldIntelligenceHealth } from "./health/intelligenceHealth.mjs";
import { describeModelPolicy } from "./policy/modelPolicy.mjs";
import { describeExecutionPolicy } from "./policy/executionPolicy.mjs";
import { listProviders } from "./registry/providers.mjs";
import { listModels, CAPABILITY_REVISION } from "./registry/models.mjs";

const STATE = Object.freeze({ OK: "ok", UNAVAILABLE: "unavailable", NOT_APPLICABLE: "not_applicable" });

function windowStart(hours = 24) {
  return new Date(Date.now() - hours * 3600_000).toISOString();
}

export function createIntelligenceReadModel({ db = supabase } = {}) {
  async function activeRoutingRevision() {
    const { data: rev, error } = await db.from("intelligence_routing_revisions")
      .select("id, revision_seq, status, activated_at, note").eq("status", "active").maybeSingle();
    if (error || !rev) return null;
    const { data: rules } = await db.from("intelligence_routing_rules")
      .select("workload, call_role, provider_id, model_policy_key, enabled").eq("revision_id", rev.id);
    return { ...rev, rules: rules || [] };
  }

  async function recentCalls(hours = 24, limit = 5000) {
    const { data, error } = await db.from("intelligence_calls")
      .select("call_id, workload, call_role, provider, model, outcome, error_code, billing_state, http_status, wall_ms, started_at")
      .gte("started_at", windowStart(hours)).order("started_at", { ascending: false }).limit(limit);
    if (error) return { state: STATE.UNAVAILABLE, reason: error.message, rows: [] };
    return { state: STATE.OK, rows: data || [] };
  }

  /** Spend by workload / provider / model, with unpriced counted, never hidden. */
  async function economics({ hours = 24 } = {}) {
    const calls = await recentCalls(hours);
    if (calls.state !== STATE.OK) return { state: calls.state, reason: calls.reason };
    if (calls.rows.length === 0) {
      return { state: STATE.NOT_APPLICABLE, reason: "no intelligence calls in this window",
               windowHours: hours };
    }
    const ids = calls.rows.map((c) => c.call_id);
    const { data: vals, error } = await db.from("intelligence_call_valuations")
      .select("call_id, valuation_seq, pricing_status, currency, amount").in("call_id", ids);
    if (error) return { state: STATE.UNAVAILABLE, reason: error.message };

    // Latest valuation per call.
    const latest = new Map();
    for (const v of vals || []) {
      const prev = latest.get(v.call_id);
      if (!prev || v.valuation_seq > prev.valuation_seq) latest.set(v.call_id, v);
    }

    const byKey = new Map();
    let priced = 0, unpriced = 0, indeterminate = 0, total = 0, currency = null;
    for (const call of calls.rows) {
      const v = latest.get(call.call_id);
      const key = `${call.workload}|${call.provider}|${call.model}`;
      if (!byKey.has(key)) {
        byKey.set(key, { workload: call.workload, provider: call.provider, model: call.model,
                         attempts: 0, amount: 0, pricedAttempts: 0, unpricedAttempts: 0 });
      }
      const bucket = byKey.get(key);
      bucket.attempts += 1;
      if (v?.pricing_status === "priced" && v.amount !== null) {
        bucket.amount += Number(v.amount); bucket.pricedAttempts += 1;
        total += Number(v.amount); priced += 1; currency = currency || v.currency;
      } else if (v?.pricing_status === "unbilled") {
        bucket.pricedAttempts += 1; priced += 1;
      } else if (v?.pricing_status === "indeterminate") {
        bucket.unpricedAttempts += 1; indeterminate += 1; unpriced += 1;
      } else {
        bucket.unpricedAttempts += 1; unpriced += 1;
      }
    }
    return {
      state: STATE.OK, windowHours: hours, currency,
      totalAttempts: calls.rows.length,
      // Stated as a floor, not a total, whenever anything is unpriced. A number
      // that excludes unpriced calls and does not say so is a wrong number.
      spend: { amount: Number(total.toFixed(10)), isComplete: unpriced === 0,
               pricedAttempts: priced, unpricedAttempts: unpriced,
               indeterminateAttempts: indeterminate },
      byWorkloadProviderModel: [...byKey.values()].sort((a, b) => b.attempts - a.attempts),
    };
  }

  /** Outcome, refusal, truncation and retry rates over the window. */
  async function reliability({ hours = 24 } = {}) {
    const calls = await recentCalls(hours);
    if (calls.state !== STATE.OK) return { state: calls.state, reason: calls.reason };
    if (!calls.rows.length) return { state: STATE.NOT_APPLICABLE, windowHours: hours };
    const n = calls.rows.length;
    const count = (fn) => calls.rows.filter(fn).length;
    const latencies = calls.rows.map((c) => c.wall_ms).filter((x) => typeof x === "number")
      .sort((a, b) => a - b);
    const pct = (p) => latencies.length
      ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * p))] : null;
    return {
      state: STATE.OK, windowHours: hours, attempts: n,
      outcomes: {
        ok: count((c) => c.outcome === "ok"), refused: count((c) => c.outcome === "refused"),
        incomplete: count((c) => c.outcome === "incomplete"),
        malformed: count((c) => c.outcome === "malformed"),
        failed: count((c) => c.outcome === "failed"),
      },
      billing: {
        knownUsage: count((c) => c.billing_state === "known_usage"),
        knownUnbilled: count((c) => c.billing_state === "known_unbilled"),
        // The number an operator must see: attempts that may have been paid for
        // and cannot be valued.
        possiblyProcessed: count((c) => c.billing_state === "possibly_processed"),
        usageUnavailable: count((c) => c.billing_state === "usage_unavailable"),
      },
      latencyMs: { p50: pct(0.5), p95: pct(0.95) },
    };
  }

  /** Effective routing truth plus the registries behind it. */
  async function routing() {
    const revision = await activeRoutingRevision();
    return {
      state: STATE.OK,
      activeRevision: revision
        ? { seq: revision.revision_seq, activatedAt: revision.activated_at, note: revision.note,
            rules: revision.rules }
        : null,
      // Says WHY when there is no active revision, instead of implying misconfiguration.
      effectiveSource: revision ? "policy" : "bootstrap",
      providers: listProviders().map((p) => ({ id: p.id, label: p.label })),
      models: listModels().map((m) => ({ provider: m.provider, id: m.id, provenance: m.provenance })),
      capabilityRevision: CAPABILITY_REVISION,
      modelPolicy: describeModelPolicy(),
      executionPolicy: describeExecutionPolicy(),
    };
  }

  async function health({ hours = 24 } = {}) {
    const [revision, calls] = await Promise.all([activeRoutingRevision(), recentCalls(hours, 2000)]);
    if (calls.state !== STATE.OK) return { state: STATE.UNAVAILABLE, reason: calls.reason };
    return { state: STATE.OK, windowHours: hours,
             ...foldIntelligenceHealth({ recentCalls: calls.rows, revision }) };
  }

  /** Accounting gaps — the observable half of the durability guarantee. */
  async function accountingGaps({ hours = 168 } = {}) {
    const { data, error } = await db.from("intelligence_accounting_gaps")
      .select("id, detected_at, reason, workload, provider, model, attempt_count, occurred_at")
      .gte("detected_at", windowStart(hours)).order("detected_at", { ascending: false }).limit(200);
    if (error) return { state: STATE.UNAVAILABLE, reason: error.message };
    const rows = data || [];
    return {
      state: rows.length ? STATE.OK : STATE.NOT_APPLICABLE,
      windowHours: hours,
      guarantee: "best_effort_with_observable_gaps",
      totalLostAttempts: rows.reduce((n, r) => n + (r.attempt_count || 1), 0),
      oldestLossAt: rows.length ? rows[rows.length - 1].detected_at : null,
      gaps: rows,
    };
  }

  return Object.freeze({ economics, reliability, routing, health, accountingGaps, STATE });
}
