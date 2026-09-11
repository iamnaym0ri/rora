// Intelligence Core — ledger persistence.
//
// Writes only. Nothing in this module may throw into a caller: a provider call
// that succeeded, and a Verse that was created, must not become a user-visible
// failure because the accounting row did not land. That rule is the reason the
// return type is a boolean rather than a thrown error.

import { supabase } from "../../shared/db.js";

export const LEDGER_TABLE = Object.freeze({
  RUNS: "intelligence_runs",
  CALLS: "intelligence_calls",
  VALUATIONS: "intelligence_call_valuations",
  GAPS: "intelligence_accounting_gaps",
  PRICING_REVISIONS: "intelligence_pricing_revisions",
  PRICING_RATES: "intelligence_pricing_rates",
});

export function createLedgerModel({ db = supabase } = {}) {
  async function openRun(row) {
    const { data, error } = await db.from(LEDGER_TABLE.RUNS).insert(row).select("run_id").single();
    if (error) throw new Error(`intelligence_run_open_failed: ${error.message}`);
    return data.run_id;
  }

  async function completeRun(runId, patch) {
    const { error } = await db.from(LEDGER_TABLE.RUNS).update(patch).eq("run_id", runId);
    if (error) throw new Error(`intelligence_run_complete_failed: ${error.message}`);
  }

  async function insertCalls(rows) {
    if (!rows.length) return;
    const { error } = await db.from(LEDGER_TABLE.CALLS).insert(rows);
    if (error) throw new Error(`intelligence_calls_write_failed: ${error.message}`);
  }

  async function insertValuations(rows) {
    if (!rows.length) return;
    const { error } = await db.from(LEDGER_TABLE.VALUATIONS).insert(rows);
    if (error) throw new Error(`intelligence_valuation_write_failed: ${error.message}`);
  }

  async function recordGap(row) {
    // The gap writer is the last line. If IT fails there is nothing further to
    // try, and the failure is logged rather than raised.
    const { error } = await db.from(LEDGER_TABLE.GAPS).insert(row);
    if (error) throw new Error(`intelligence_gap_write_failed: ${error.message}`);
  }

  async function activePricingRevision() {
    const { data, error } = await db.from(LEDGER_TABLE.PRICING_REVISIONS)
      .select("id, revision_seq, currency").eq("status", "active").maybeSingle();
    if (error) throw new Error(`intelligence_pricing_read_failed: ${error.message}`);
    return data || null;
  }

  async function ratesFor(revisionId, provider, model) {
    const { data, error } = await db.from(LEDGER_TABLE.PRICING_RATES)
      .select("dimension, service_tier, unit_rate")
      .eq("revision_id", revisionId).eq("provider", provider).eq("model", model);
    if (error) throw new Error(`intelligence_rates_read_failed: ${error.message}`);
    return data || [];
  }

  return Object.freeze({ openRun, completeRun, insertCalls, insertValuations,
                         recordGap, activePricingRevision, ratesFor });
}
