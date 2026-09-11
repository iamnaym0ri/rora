#!/usr/bin/env node
// Seed and activate the first authoritative pricing revision.
//
// Rates come from the operator's pricing handoff (docs/parking.md, 2026-09-04),
// which cites first-party provider documentation. They are NOT recalled from
// memory — the whole reason this was blocked is that a guessed rate is worse
// than an honest "unpriced".
//
// Two rules the packet is explicit about, both encoded here as ABSENCE:
//   · no additive reasoning rate for any model — reasoning is a subset of output
//   · no OpenAI cache-write rows — those model pages publish no such price, and
//     a $0 row would silently value a real cost at nothing
//
// Usage: node scripts/intelligence/seedPricingRevision.mjs [--activate]

import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import pg from "pg";

const RATES = [
  ["anthropic", "claude-opus-5",             { input:"0.0000050000", cachedInput:"0.0000005000", cacheWrite5m:"0.0000062500", cacheWrite1h:"0.0000100000", output:"0.0000250000" }],
  ["anthropic", "claude-sonnet-5",           { input:"0.0000020000", cachedInput:"0.0000002000", cacheWrite5m:"0.0000025000", cacheWrite1h:"0.0000040000", output:"0.0000100000" }],
  ["anthropic", "claude-haiku-4-5-20251001", { input:"0.0000010000", cachedInput:"0.0000001000", cacheWrite5m:"0.0000012500", cacheWrite1h:"0.0000020000", output:"0.0000050000" }],
  // No cacheWrite rows: the current OpenAI model pages publish input / cached
  // input / output only for these snapshots.
  ["openai",    "gpt-5.4-nano-2026-03-17",   { input:"0.0000002000", cachedInput:"0.0000000200", output:"0.0000012500" }],
  ["openai",    "gpt-5.4-mini-2026-03-17",   { input:"0.0000007500", cachedInput:"0.0000000750", output:"0.0000045000" }],
  ["openai",    "gpt-5.5-2026-04-23",        { input:"0.0000050000", cachedInput:"0.0000005000", output:"0.0000300000" }],
];

const NOTE = "First authoritative pricing revision. Standard/default service tier only, USD, "
  + "per-token rates from first-party provider documentation via the operator pricing handoff "
  + "of 2026-09-04. Excludes Batch, Fast, Priority, US-only inference, regional processing and "
  + "GPT-5.5 long-context (>272k) modifiers: a call reporting any of those must stay unpriced "
  + "rather than be valued at the standard rate. No additive reasoning rates (reasoning is a "
  + "subset of output). No OpenAI cache-write rows (those pages publish no such price).";

const activate = process.argv.includes("--activate");
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
try {
  const existing = await c.query("select revision_seq, status from public.intelligence_pricing_revisions order by revision_seq");
  if (existing.rows.length) {
    console.log("pricing revisions already present:", existing.rows.map(r=>`seq${r.revision_seq}=${r.status}`).join(", "));
    process.exit(0);
  }
  await c.query("BEGIN");
  const rev = await c.query(`insert into public.intelligence_pricing_revisions
    (revision_seq, status, currency, effective_from, note, activated_at)
    values (1, $1, 'USD', now(), $2, $3) returning id, revision_seq, status`,
    [activate ? "active" : "draft", NOTE, activate ? new Date().toISOString() : null]);
  const id = rev.rows[0].id;
  let n = 0;
  for (const [provider, model, dims] of RATES) {
    for (const [dimension, rate] of Object.entries(dims)) {
      await c.query(`insert into public.intelligence_pricing_rates
        (revision_id, provider, model, dimension, service_tier, unit_rate)
        values ($1,$2,$3,$4,null,$5)`, [id, provider, model, dimension, rate]);
      n += 1;
    }
  }
  await c.query("COMMIT");
  console.log(`created pricing revision seq ${rev.rows[0].revision_seq} (${rev.rows[0].status}) with ${n} rates`);
} catch (e) {
  await c.query("ROLLBACK").catch(()=>{});
  console.error("seed failed:", e.message); process.exitCode = 1;
} finally { await c.end(); }
