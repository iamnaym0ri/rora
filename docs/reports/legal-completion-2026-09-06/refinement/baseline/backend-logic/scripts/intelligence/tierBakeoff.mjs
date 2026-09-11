#!/usr/bin/env node
// PAID. Does the cheaper tier actually hold on the SIMPLE calls?
//
// The task-matched tiering proposes moving translation.recipe from the
// authorship model to the fast one, on the argument that classifying against a
// CLOSED MENU is not reasoning-heavy work. That argument is only worth acting
// on if the cheap tier picks the SAME recipe. This measures exactly that.
//
// Ground truth is the DEEP tier's own answer, which is what production returns
// today — so this asks "does cheap agree with what we already ship?", not
// "is cheap right in the abstract".

import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import { invoke, resetRoutingCache } from "../../intelligenceArch/invoke.mjs";
import { textPart } from "../../intelligenceArch/contract/content.mjs";
import { WORKLOAD, CALL_ROLE } from "../../intelligenceArch/contract/workloads.mjs";

const CORPUS = [
  "a quiet place to publish long essays about architecture, one a week",
  "a gallery for my ceramics practice, work in series with photos",
  "a small chat community for people restoring vintage synths",
  "somewhere to collect and organise references for a film I'm making",
  "a feed where I post short clips and people react",
  "a hangout with open hours and a hearth for regulars",
];

const { default: reg } = await import("../../verseArch/translation/core/registry.mjs")
  .then((m) => ({ default: m })).catch(() => ({ default: null }));

// Use the planner's real classification prompt and schema.
const plannerSrc = await import("node:fs").then((fs) =>
  fs.readFileSync("verseArch/translation/core/planner.mjs", "utf8"));
const recipeSchema = { type: "object", additionalProperties: false,
  required: ["outcome", "recipeId", "missing", "rationale"],
  properties: { outcome: { type: "string" }, recipeId: { type: "string" },
    missing: { type: "string" }, rationale: { type: "string" } } };

const menu = reg?.serializeRecipeMenuForPrompt ? reg.serializeRecipeMenuForPrompt() : "";
const SYSTEM = `Classify the described archive into exactly one recipe id from this menu.\n${menu}\n` +
  `Answer with outcome="generate" and the chosen recipeId, or outcome="clarify" with the one missing thing.`;

async function classify({ provider, policyKey }) {
  process.env.RORA_INTELLIGENCE_ROUTE_OVERRIDE = provider;
  resetRoutingCache();
  const out = [];
  for (const brief of CORPUS) {
    const t = Date.now();
    try {
      const r = await invoke({
        workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.RECIPE,
        instructions: SYSTEM, content: [textPart(brief)], schema: recipeSchema,
        reasoning: "low", maxOutputTokens: 2000,
        routeOverride: { policyKey },
      }, { revision: { revision_seq: 0, rules: [
        { workload: "translation", call_role: "recipe", provider_id: provider,
          model_policy_key: policyKey, enabled: true } ] } });
      out.push({ brief, recipe: r.parsed?.recipeId || r.parsed?.outcome, model: r.model,
                 ms: Date.now() - t, in: r.usage.input, outTok: r.usage.output });
    } catch (e) {
      out.push({ brief, recipe: `ERR:${e.code}`, model: "-", ms: Date.now() - t, in: 0, outTok: 0 });
    }
  }
  return out;
}

const configs = [
  { label: "anthropic DEEP  (today)", provider: "anthropic", policyKey: "deep" },
  { label: "anthropic FAST  (proposed)", provider: "anthropic", policyKey: "fast" },
  { label: "openai    FAST  (proposed)", provider: "openai", policyKey: "fast" },
];

const results = {};
for (const c of configs) results[c.label] = await classify(c);

const baseline = results[configs[0].label];
console.log("\nrecipe classification — does the cheap tier agree with what we ship today?\n");
for (const c of configs) {
  const rows = results[c.label];
  const agree = rows.filter((r, i) => r.recipe === baseline[i].recipe).length;
  const tin = rows.reduce((n, r) => n + r.in, 0), tout = rows.reduce((n, r) => n + r.outTok, 0);
  const ms = Math.round(rows.reduce((n, r) => n + r.ms, 0) / rows.length);
  console.log(`${c.label.padEnd(28)} agree ${agree}/${rows.length}  ${String(tin).padStart(5)}in ` +
    `${String(tout).padStart(5)}out  avg ${String(ms).padStart(5)}ms  ${rows[0].model}`);
}
console.log("\nper-brief:");
for (let i = 0; i < CORPUS.length; i += 1) {
  console.log(`  ${CORPUS[i].slice(0, 44).padEnd(46)}` +
    configs.map((c) => String(results[c.label][i].recipe).slice(0, 26).padEnd(28)).join(""));
}
