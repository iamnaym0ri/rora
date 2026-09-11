#!/usr/bin/env node
// Paid A/B of the TRANSLATION.STRUCTURE role across model tiers (brief §4-§6).
//
// The recipe bake-off answered one of four roles. Structure is the role that
// decides the Verse's whole shape, so a tier change there needs its own
// evidence rather than an inference from the recipe result.
//
// It sends the REAL structure prompt and the REAL structure schema — imported
// from the planner, not restated — for the three shipped recipes, and reports
// whether the cheaper tier makes the same shape decisions as the tier
// production runs today. Production routing is never touched: each candidate
// rides a per-call `routeOverride` plus an explicit revision object.
import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import { invoke } from "../../intelligenceArch/invoke.mjs";
import { textPart } from "../../intelligenceArch/contract/content.mjs";
import { WORKLOAD, CALL_ROLE } from "../../intelligenceArch/contract/workloads.mjs";
import { adapterFor } from "../../verseArch/translation/core/registry.mjs";
import { shapeSystemPrompt, shapeSchema, describeUserBrief } from "../../verseArch/translation/core/planner.mjs";

const CANDIDATES = [
  { label: "openai 5.5 (current)", provider: "openai", policyKey: "deep" },
  { label: "openai mini",          provider: "openai", policyKey: "balanced" },
  { label: "openai nano",          provider: "openai", policyKey: "fast" },
];

const CASES = [
  { recipe: "editorial_journal.reader", text: "A weekly written journal where I publish long essays about city architecture. Readers should be able to browse past issues and read a single piece at a time." },
  { recipe: "editorial_journal.reader", text: "Field notes from my PhD on coastal erosion — dense, technical, published in irregular bursts, with an archive people can dig through." },
  { recipe: "gallery_showcase.showcase_wall", text: "A portfolio for my film photography. I want big images front and center, grouped into series, with a short statement about each body of work." },
  { recipe: "gallery_showcase.showcase_wall", text: "A quiet place to show ceramics I make. Few pieces, shown large, with the story of each one." },
  { recipe: "chat_community.channel_hub", text: "A place for my running club to talk day to day — separate channels for race planning, gear chat and weekend meetups." },
  { recipe: "chat_community.channel_hub", text: "A busy server for a modding community: lots of rooms, announcements pinned, newcomers guided to an intro channel." },
];

const results = {};
for (const cand of CANDIDATES) {
  const rows = [];
  for (const item of CASES) {
    const adapter = adapterFor(item.recipe);
    const system = shapeSystemPrompt(adapter.buildChoiceSpace(), adapter.promptCopy);
    const t = Date.now();
    try {
      const r = await invoke({
        workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.STRUCTURE,
        instructions: system, content: [textPart(describeUserBrief(item.text))],
        schema: shapeSchema(), reasoning: "low", maxOutputTokens: 4000,
        routeOverride: { policyKey: cand.policyKey },
      }, { revision: { revision_seq: 0, rules: [{ workload: "translation", call_role: "structure",
            provider_id: cand.provider, model_policy_key: cand.policyKey, enabled: true }] } });
      rows.push({ recipe: item.recipe, parsed: r.parsed, model: r.model, ms: Date.now() - t,
                  inTok: r.usage.input ?? 0, outTok: r.usage.output ?? 0 });
    } catch (e) {
      rows.push({ recipe: item.recipe, parsed: null, err: e.code || e.message, model: "-", ms: Date.now()-t, inTok:0, outTok:0 });
    }
  }
  results[cand.label] = rows;
  const okCount = rows.filter((r) => r.parsed).length;
  const ms = Math.round(rows.reduce((a,r)=>a+r.ms,0)/rows.length);
  console.log(`${cand.label.padEnd(22)} valid=${okCount}/${rows.length}  avg ${ms}ms  model=${rows.find(r=>r.model!=="-")?.model}`);
}

// Agreement: does the cheaper tier make the SAME shape decisions as production?
const baseline = results["openai 5.5 (current)"];
// Compare every field the structure call actually returns, not a guessed list:
// a hand-written field list silently scores 1/1 when the schema has moved on.
const fields = [...new Set(baseline.flatMap((r) => (r.parsed ? Object.keys(r.parsed) : [])))];
console.log("\nstructure fields compared:", fields.join(", "));
console.log("\nper-field agreement with the tier production runs today:");
for (const cand of CANDIDATES.slice(1)) {
  const rows = results[cand.label];
  const tally = {}; let same = 0, total = 0;
  rows.forEach((r, i) => {
    const b = baseline[i]?.parsed, g = r.parsed;
    if (!b || !g) return;
    for (const f of fields) {
      if (b[f] === undefined && g[f] === undefined) continue;
      total += 1;
      const match = JSON.stringify(b[f]) === JSON.stringify(g[f]);
      if (match) same += 1; else (tally[f] ??= []).push(`${JSON.stringify(b[f])}->${JSON.stringify(g[f])}`);
    }
  });
  console.log(`  ${cand.label.padEnd(14)} ${same}/${total} fields identical` + (Object.keys(tally).length ? `   differs: ${Object.entries(tally).map(([k,v])=>`${k}(${v.length})`).join(", ")}` : "   (no differences)"));
  for (const [k,v] of Object.entries(tally)) console.log(`      ${k}: ${v.slice(0,4).join("  ")}`);
}
