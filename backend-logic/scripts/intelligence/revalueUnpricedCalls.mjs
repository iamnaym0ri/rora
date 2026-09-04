#!/usr/bin/env node
// Revalue calls whose latest valuation is not `priced`, against the ACTIVE
// pricing revision. Append-only: it writes new valuation rows and never touches
// intelligence_calls, which the database enforces anyway (no UPDATE grant).
//
// Uses the SAME valueAttempt() the runtime uses. A second implementation here
// would be a second answer to "what did this cost", which is the one thing a
// financial ledger must not have.
//
// Usage: node scripts/intelligence/revalueUnpricedCalls.mjs [--apply]

import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import pg from "pg";
import { valueAttempt } from "../../intelligenceArch/accounting/pricing.mjs";

const apply = process.argv.includes("--apply");
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();

const rev = (await c.query(
  `select id, revision_seq, currency from public.intelligence_pricing_revisions where status='active'`)).rows[0];
if (!rev) { console.error("no active pricing revision"); process.exit(1); }
console.log(`active pricing revision: seq ${rev.revision_seq} (${rev.currency})`);

const rates = (await c.query(
  `select provider, model, dimension, service_tier, unit_rate from public.intelligence_pricing_rates
   where revision_id=$1`, [rev.id])).rows;
const rateIndex = new Map();
for (const r of rates) {
  const k = `${r.provider}:${r.model}`;
  if (!rateIndex.has(k)) rateIndex.set(k, []);
  rateIndex.get(k).push(r);
}

// Latest valuation per call; only those not already `priced`.
const calls = (await c.query(`
  select c.call_id, c.provider, c.model, c.billing_state,
         c.usage_input_tokens, c.usage_cached_input_tokens,
         c.usage_cache_write_5m_tokens, c.usage_cache_write_1h_tokens,
         c.usage_output_tokens, c.usage_reasoning_tokens,
         c.usage_service_tier, c.usage_completeness,
         v.valuation_seq, v.pricing_status
  from public.intelligence_calls c
  join lateral (
    select valuation_seq, pricing_status from public.intelligence_call_valuations
    where call_id = c.call_id order by valuation_seq desc limit 1
  ) v on true
  where v.pricing_status <> 'priced'
  order by c.started_at`)).rows;

console.log(`candidates (latest valuation not priced): ${calls.length}`);
const summary = new Map();
const writes = [];

for (const row of calls) {
  const attempt = {
    billingState: row.billing_state,
    usage: {
      input: row.usage_input_tokens, cachedInput: row.usage_cached_input_tokens,
      cacheWrite5m: row.usage_cache_write_5m_tokens, cacheWrite1h: row.usage_cache_write_1h_tokens,
      output: row.usage_output_tokens, reasoning: row.usage_reasoning_tokens,
      serviceTier: row.usage_service_tier, completeness: row.usage_completeness,
    },
  };
  const v = valueAttempt({ attempt, revision: rev, rates: rateIndex.get(`${row.provider}:${row.model}`) || [] });
  const key = `${row.pricing_status} -> ${v.pricingStatus}`;
  summary.set(key, (summary.get(key) || 0) + 1);
  // Only append when the answer actually improves; re-stating the same verdict
  // would grow valuation history without adding truth.
  if (v.pricingStatus !== row.pricing_status || v.amount !== null) {
    writes.push({ row, v });
  }
}

console.log("\ntransitions:");
for (const [k, n] of [...summary.entries()].sort()) console.log(`  ${k.padEnd(38)} ${n}`);
console.log(`\nwould append ${writes.length} valuation rows`);

const total = writes.reduce((s, w) => s + Number(w.v.amount || 0), 0);
console.log(`total newly priced amount: ${total.toFixed(10)} ${rev.currency}`);

if (!apply) { console.log("\n(dry run — pass --apply to write)"); await c.end(); process.exit(0); }

let n = 0;
for (const { row, v } of writes) {
  await c.query(`insert into public.intelligence_call_valuations
    (call_id, valuation_seq, pricing_revision_id, pricing_status, currency, rate_snapshot, amount, computed_by, note)
    values ($1,$2,$3,$4,$5,$6,$7,'system',$8)`,
    [row.call_id, row.valuation_seq + 1, v.pricingRevisionId, v.pricingStatus,
     v.currency, JSON.stringify(v.rateSnapshot), v.amount,
     `revalued against pricing revision seq ${rev.revision_seq}`]);
  n += 1;
}
console.log(`\nappended ${n} valuation rows (intelligence_calls untouched)`);
await c.end();
