#!/usr/bin/env node
// PAID. Phase 9 — the translation bake-off.
//
// Runs the REAL planner end to end against a curated corpus, once per provider
// configuration, and reports the metric that actually decides the question:
// COST PER ACCEPTED RUN, not cost per call. A cheaper model that fails plan
// validation more often costs more per accepted Verse, and only run-level
// accounting can show that.
//
// No production writes: the planner stops at a validated plan and never
// resolves or creates a Verse.
//
// Usage: node scripts/intelligence/translationBakeoff.mjs [runs-per-config]

import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import { generatePlan } from "../../verseArch/translation/core/planner.mjs";
import { resetRoutingCache } from "../../intelligenceArch/invoke.mjs";

// A corpus that spans the classifier's real decision space rather than three
// variations of one idea — otherwise the bake-off measures one recipe.
const CORPUS = [
  "a quiet place to publish long essays about architecture, one a week",
  "a gallery for my ceramics practice, work in series with photos",
  "a small chat community for people restoring vintage synths",
];

const CONFIGS = [
  { label: "anthropic (bootstrap)", env: { RORA_INTELLIGENCE_ROUTE_OVERRIDE: "anthropic" } },
  { label: "openai     (task-tier)", env: { RORA_INTELLIGENCE_ROUTE_OVERRIDE: "openai" } },
];

const RUNS = Number(process.argv[2] || 1);

function sum(calls, field) {
  return calls.reduce((n, c) => n + (c.usage?.[field] ?? 0), 0);
}

for (const config of CONFIGS) {
  for (const [k, v] of Object.entries(config.env)) process.env[k] = v;
  resetRoutingCache();

  const rows = [];
  for (let i = 0; i < RUNS; i += 1) {
    for (const brief of CORPUS) {
      const t = Date.now();
      let result;
      try { result = await generatePlan({ description: brief }); }
      catch (e) { result = { ok: false, code: e?.code || "threw", telemetry: { calls: [] } }; }
      const calls = result?.telemetry?.calls || [];
      rows.push({
        brief: brief.slice(0, 34),
        ok: Boolean(result?.ok),
        code: result?.ok ? "" : (result?.code || ""),
        recipe: result?.adapter?.id || result?.telemetry?.recipeId || "",
        calls: calls.length,
        attempts: result?.telemetry?.attempts ?? null,
        inTok: sum(calls, "inputTokens"),
        outTok: sum(calls, "outputTokens"),
        ms: Date.now() - t,
        models: [...new Set(calls.map((c) => c.model))].join(","),
      });
    }
  }

  const accepted = rows.filter((r) => r.ok);
  const totalIn = rows.reduce((n, r) => n + r.inTok, 0);
  const totalOut = rows.reduce((n, r) => n + r.outTok, 0);
  const lat = rows.map((r) => r.ms).sort((a, b) => a - b);
  const p = (q) => lat[Math.min(lat.length - 1, Math.floor(lat.length * q))];

  console.log(`\n=== ${config.label} ===`);
  for (const r of rows) {
    console.log(`  ${r.ok ? "OK  " : "FAIL"} ${r.brief.padEnd(36)} ${String(r.calls)}c ` +
      `${String(r.inTok).padStart(6)}in ${String(r.outTok).padStart(6)}out ` +
      `${String(r.ms).padStart(6)}ms  ${r.recipe || r.code}`);
  }
  console.log(`  models used: ${[...new Set(rows.flatMap(r => r.models.split(",")))].filter(Boolean).join(", ")}`);
  console.log(`  accepted ${accepted.length}/${rows.length} | calls ${rows.reduce((n,r)=>n+r.calls,0)}` +
    ` | tokens ${totalIn}in/${totalOut}out | p50 ${p(0.5)}ms p95 ${p(0.95)}ms`);
  console.log(`  PER ACCEPTED RUN: ${accepted.length ? Math.round(totalIn/accepted.length) : "n/a"}in / ` +
    `${accepted.length ? Math.round(totalOut/accepted.length) : "n/a"}out` +
    `  (tokens for ALL runs divided by ACCEPTED runs — failures are paid for too)`);
}
