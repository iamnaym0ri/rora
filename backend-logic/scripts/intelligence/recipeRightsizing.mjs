#!/usr/bin/env node
// PAID. translation.recipe across every registered model that can serve it.
//
// Uses the REAL planner path — same prompt, same schema, same parser — so a
// result here is what production would have decided. The planner is driven with
// a route override per model; production routing is never touched.
//
// Baseline is the CURRENT production model, not a notion of correctness: the
// question is "does the cheaper model decide what we ship today", and separately
// "does it decide what a careful human would".

import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import { CORPUS } from "./recipeCorpus.mjs";
import { invoke, resetRoutingCache } from "../../intelligenceArch/invoke.mjs";
import { textPart } from "../../intelligenceArch/contract/content.mjs";
import { WORKLOAD, CALL_ROLE } from "../../intelligenceArch/contract/workloads.mjs";

const reg = await import("../../verseArch/translation/core/registry.mjs");
const MENU = reg.serializeRecipeMenuForPrompt();

// The planner's own recipe prompt and schema, reproduced from source.
const SYSTEM = [
  "You choose which kind of Verse a description asks for, from a closed menu.",
  MENU,
  'Answer `outcome`: "generate" with a `recipeId` from the menu; "clarify" with the ONE missing thing when the description genuinely does not say what kind of space it is; "out_of_scope" when the platform does not make it.',
  "Prefer the dominant intent when a description mentions more than one.",
].join("\n\n");

const SCHEMA = { type: "object", additionalProperties: false,
  required: ["outcome", "recipeId", "missing", "rationale"],
  properties: { outcome: { type: "string" }, recipeId: { type: "string" },
                missing: { type: "string" }, rationale: { type: "string" } } };

const CANDIDATES = [
  { provider: "openai",    policyKey: "fast",     label: "openai nano" },
  { provider: "openai",    policyKey: "balanced", label: "openai mini" },
  { provider: "openai",    policyKey: "deep",     label: "openai 5.5  (current)" },
  { provider: "anthropic", policyKey: "fast",     label: "anthropic haiku" },
  { provider: "anthropic", policyKey: "balanced", label: "anthropic sonnet" },
];

function decisionOf(parsed) {
  const outcome = String(parsed?.outcome || "").trim();
  if (outcome === "generate") return String(parsed?.recipeId || "").trim();
  return outcome || "unknown";
}

const results = {};
for (const cand of CANDIDATES) {
  process.env.RORA_INTELLIGENCE_ROUTE_OVERRIDE = cand.provider;
  resetRoutingCache();
  const rows = [];
  for (const item of CORPUS) {
    const t = Date.now();
    try {
      const r = await invoke({
        workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.RECIPE,
        instructions: SYSTEM, content: [textPart(item.text)], schema: SCHEMA,
        reasoning: "low", maxOutputTokens: 2000,
        routeOverride: { policyKey: cand.policyKey },
      }, { revision: { revision_seq: 0, rules: [{ workload: "translation", call_role: "recipe",
            provider_id: cand.provider, model_policy_key: cand.policyKey, enabled: true }] } });
      rows.push({ id: item.id, expect: item.expect, got: decisionOf(r.parsed),
        model: r.model, ms: Date.now() - t,
        inTok: r.usage.input ?? 0, cachedTok: r.usage.cachedInput ?? 0, outTok: r.usage.output ?? 0 });
    } catch (e) {
      rows.push({ id: item.id, expect: item.expect, got: `ERR:${e.code}`, model: "-", ms: Date.now()-t, inTok:0, cachedTok:0, outTok:0 });
    }
  }
  results[cand.label] = rows;
  const ok = rows.filter((r) => r.got === r.expect).length;
  console.log(`${cand.label.padEnd(26)} ${ok}/${rows.length} vs human labels   model=${rows[0].model}`);
}

// Agreement with what production ships today.
const baseline = results["openai 5.5  (current)"];
console.log("\nmodel                       human   agrees-with-prod   avg ms   in/out tokens");
for (const cand of CANDIDATES) {
  const rows = results[cand.label];
  const human = rows.filter((r) => r.got === r.expect).length;
  const prod = rows.filter((r, i) => r.got === baseline[i].got).length;
  const ms = Math.round(rows.reduce((n, r) => n + r.ms, 0) / rows.length);
  const tin = rows.reduce((n, r) => n + r.inTok, 0), tout = rows.reduce((n, r) => n + r.outTok, 0);
  console.log(`  ${cand.label.padEnd(26)} ${String(human).padStart(2)}/${rows.length}      ${String(prod).padStart(2)}/${rows.length}          ${String(ms).padStart(5)}   ${tin}/${tout}`);
}

console.log("\ndisagreements (human label | each model):");
console.log("  id                 expect              " + CANDIDATES.map(c=>c.label.split(" ")[1].slice(0,7).padEnd(8)).join(""));
for (let i = 0; i < CORPUS.length; i += 1) {
  const row = CANDIDATES.map((c) => results[c.label][i].got);
  if (new Set([...row, CORPUS[i].expect]).size === 1) continue;
  const short = (v) => v === "editorial_journal.reader" ? "reader" : v === "gallery_showcase.showcase_wall" ? "showcase"
    : v === "chat_community.channel_hub" ? "hub" : v;
  console.log(`  ${CORPUS[i].id.padEnd(18)} ${short(CORPUS[i].expect).padEnd(19)} ` + row.map(v=>short(v).slice(0,7).padEnd(8)).join(""));
}
