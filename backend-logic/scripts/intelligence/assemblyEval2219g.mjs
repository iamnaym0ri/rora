// PAID. Release 2.2.19g (owner brief B2): which Claude model and effort for which step of Verse assembly.
//
// Runs the REAL planner (real prompts, real schemas, the cached catalogue, refusal fallbacks) over the
// constructed corpus for each configuration, and measures what the brief asks for:
//   · recipe accuracy (strict, and with the corpus's acceptable alternates);
//   · guidance and refusal behaviour (clarify / out of scope where expected, and where not);
//   · design fit: a blind rubric scored by Claude Opus 5.5, which never sees the configuration;
//   · p50 / p90 planner latency (the deterministic build after it adds a few seconds);
//   · cost per assembly, from each call's own usage at its own model's rates, cache reads and writes included.
// A spend guard stops the run before it passes the approved budget.
//
// The key is read from ANTHROPIC_API_KEY and never printed. Nothing here writes to a database: calls go through
// the bounded executor with an explicit model, which bypasses routing and the ledger, as the earlier bake-offs did.
//
// Usage:  ANTHROPIC_API_KEY=… node scripts/intelligence/assemblyEval2219g.mjs --configs A,B,C --out <dir> [--budget 40]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { generatePlan } from "../../verseArch/translation/core/planner.mjs";
import { generateStructured } from "../../verseArch/translation/core/modelProvider.mjs";
import { findLayout, findPreset } from "../../verseArch/translation/core/choiceSpace.mjs";
import { CORPUS } from "./assemblyCorpus2219g.mjs";

const OPUS = "claude-opus-5-5";
const SONNET = "claude-sonnet-5-5";

// Per token, US$ (Claude API pricing as of 3 Nov 2026: Opus 5.5 $4/$20, Sonnet 5.5 $2/$10 per million; cache
// reads 0.05x input on both; cache writes 1.25x (5 min) and 2x (1 h) input). Fallback models a refusal might be
// served by are priced too, so a fallback is never valued at zero.
export const PRICE = Object.freeze({
  [OPUS]: { input: 4e-6, output: 20e-6, cachedInput: 0.2e-6, cacheWrite5m: 5e-6, cacheWrite1h: 8e-6 },
  [SONNET]: { input: 2e-6, output: 10e-6, cachedInput: 0.1e-6, cacheWrite5m: 2.5e-6, cacheWrite1h: 4e-6 },
  "claude-opus-5": { input: 5e-6, output: 25e-6, cachedInput: 0.5e-6, cacheWrite5m: 6.25e-6, cacheWrite1h: 10e-6 },
  "claude-opus-4-8": { input: 5e-6, output: 25e-6, cachedInput: 0.5e-6, cacheWrite5m: 6.25e-6, cacheWrite1h: 10e-6 },
  "claude-sonnet-5": { input: 2e-6, output: 10e-6, cachedInput: 0.2e-6, cacheWrite5m: 2.5e-6, cacheWrite1h: 4e-6 },
});

export const CONFIGS = Object.freeze({
  A: { label: "everything on Opus 5.5 high",
    models: { recipe: OPUS, structure: OPUS, overrides: OPUS, framing: OPUS },
    effort: { recipe: "high", structure: "high", overrides: "high", framing: "high" } },
  B: { label: "the laptop's table: Opus 5.5 to understand and design, Sonnet 5.5 medium to fine-tune and write",
    models: { recipe: OPUS, structure: OPUS, overrides: SONNET, framing: SONNET },
    effort: { recipe: "high", structure: "high", overrides: "medium", framing: "medium" } },
  C: { label: "everything on Sonnet 5.5 medium",
    models: { recipe: SONNET, structure: SONNET, overrides: SONNET, framing: SONNET },
    effort: { recipe: "medium", structure: "medium", overrides: "medium", framing: "medium" } },
});

const ROLE_BY_KIND = Object.freeze({ recipe: "recipe", structure: "structure", framing: "framing" });

export function costOf(usage, model) {
  const p = PRICE[model];
  if (!p || !usage) return null;
  return (usage.inputTokens || 0) * p.input + (usage.outputTokens || 0) * p.output
    + (usage.cacheReadTokens || 0) * p.cachedInput + (usage.cacheWrite5mTokens || 0) * p.cacheWrite5m
    + (usage.cacheWrite1hTokens || 0) * p.cacheWrite1h;
}

function evalProvider(config, record) {
  return {
    isConfigured: () => true,
    activeModel: () => config.models.framing,
    async generateStructured(args) {
      const role = args.callRole || ROLE_BY_KIND[args.callKind] || "framing";
      const model = config.models[role];
      const started = Date.now();
      const result = await generateStructured({ ...args, model });
      const declinedCost = (result.declined || []).reduce((sum, d) => sum + (d.billingState === "known_usage"
        ? (costOf({ inputTokens: d.usage.input, outputTokens: d.usage.output, cacheReadTokens: d.usage.cachedInput,
          cacheWrite5mTokens: d.usage.cacheWrite5m, cacheWrite1hTokens: d.usage.cacheWrite1h }, d.model) || 0) : 0), 0);
      record.push({ role, model: result.model, requested: model, wallMs: Date.now() - started,
        usage: result.usage, cost: (costOf(result.usage, result.model) ?? costOf(result.usage, model) ?? 0) + declinedCost,
        fellBack: Boolean(result.declined?.length) });
      return result;
    },
  };
}

async function runCase(config, kase) {
  const calls = [];
  const started = Date.now();
  try {
    const result = await generatePlan({ description: kase.text, provider: evalProvider(config, calls), effort: config.effort });
    const wallMs = Date.now() - started;
    const base = { id: kase.id, cat: kase.cat, expect: kase.expect, acceptable: kase.acceptable || [], wallMs, calls,
      cost: calls.reduce((sum, c) => sum + (c.cost || 0), 0) };
    if (!result.ok) {
      const outcome = result.code === "description_needs_detail" ? "clarify"
        : result.code === "description_out_of_scope" ? "out_of_scope" : result.code;
      return { ...base, outcome, recipeId: null };
    }
    const layout = findLayout(result.choiceSpace, result.plan.structure.layoutId);
    const preset = findPreset(result.choiceSpace, result.plan.presentation.presetKey);
    return { ...base, outcome: "generate", recipeId: result.adapter.id, kindLabel: result.adapter.label,
      layout: layout ? { label: layout.label, summary: layout.summary } : null,
      look: preset ? { label: preset.label, description: preset.description } : null,
      overrides: result.plan.presentation.overrides.length,
      content: result.plan.content, explanation: result.explanation };
  } catch (error) {
    return { id: kase.id, cat: kase.cat, expect: kase.expect, acceptable: kase.acceptable || [],
      wallMs: Date.now() - started, calls, cost: calls.reduce((sum, c) => sum + (c.cost || 0), 0),
      outcome: "error", error: String(error?.code || error?.message || error).slice(0, 120) };
  }
}

const JUDGE_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["layoutFit", "lookFit", "writingFit", "sectionsFit", "explanationQuality", "note"],
  properties: {
    layoutFit: { type: "integer" }, lookFit: { type: "integer" }, writingFit: { type: "integer" },
    sectionsFit: { type: "integer" }, explanationQuality: { type: "integer" }, note: { type: "string" },
  },
};
const JUDGE_SYSTEM = [
  "You review one Verse that Rora assembled from a person's description. A Verse is a space on Rora: a reading",
  "archive, a gallery, or a community with channels. Score each aspect from 1 (poor) to 5 (excellent):",
  "  layoutFit           does the chosen layout suit what the description says the space is for?",
  "  lookFit             does the chosen look (colours, type, mood) suit the character the description asks for?",
  "  writingFit          are the tagline, description and bio specific to THIS description, plain and unhurried,",
  "                      with no invented facts about the person?",
  "  sectionsFit         are the starting sections the ones this space would actually need? Score 3 when the kind",
  "                      of space has no sections.",
  "  explanationQuality  do the explanations say truly, in plain words tied to the description, why each choice",
  "                      was made, without internal jargon?",
  "Judge only what is shown. `note` is one short sentence on the weakest aspect.",
].join("\n");

async function judgeCase(row) {
  const decisions = row.explanation || {};
  const shown = [
    `DESCRIPTION: ${row.text}`,
    `KIND: ${row.kindLabel}`,
    `LAYOUT: ${row.layout?.label} — ${row.layout?.summary}`,
    `LOOK: ${row.look?.label} — ${row.look?.description}`,
    `ADJUSTMENTS ON THE LOOK: ${row.overrides}`,
    `TAGLINE: ${row.content?.tagline}`,
    `DESCRIPTION WRITTEN: ${row.content?.description}`,
    `BIO: ${row.content?.identity?.bio}`,
    `SECTIONS: ${(row.content?.scaffold || []).map((s) => s.label).join(" | ") || "(none)"}`,
    `WHY THIS KIND: ${decisions.kindWhy || "(none)"}`,
    `WHY THIS LAYOUT: ${decisions.layoutWhy || "(none)"}`,
    `WHY THIS LOOK: ${decisions.finishWhy || "(none)"}`,
    `SUMMARY: ${decisions.summary || "(none)"}`,
    `SECTIONS EXPLAINED: ${(decisions.sections || []).map((s) => `${s.label}: ${s.purpose} / ${s.why}`).join(" | ") || "(none)"}`,
    `END RESULT: ${decisions.endResult || "(none)"}`,
  ].join("\n");
  const result = await generateStructured({ systemPrompt: JUDGE_SYSTEM, userPrompt: shown, schema: JUDGE_SCHEMA,
    effort: "medium", maxTokens: 4000, model: OPUS });
  const p = result.parsed || {};
  const clamp = (v) => Math.max(1, Math.min(5, Number(v) || 1));
  const scores = { layoutFit: clamp(p.layoutFit), lookFit: clamp(p.lookFit), writingFit: clamp(p.writingFit),
    sectionsFit: clamp(p.sectionsFit), explanationQuality: clamp(p.explanationQuality) };
  return { scores, note: String(p.note || "").slice(0, 200), cost: costOf(result.usage, OPUS) || 0 };
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const index = next; next += 1; out[index] = await fn(items[index], index); }
  }));
  return out;
}

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
};

export function summarize(rows) {
  const recipeCases = rows.filter((r) => !["clarify", "out_of_scope"].includes(r.expect));
  const guidanceCases = rows.filter((r) => ["clarify", "out_of_scope"].includes(r.expect));
  const generated = rows.filter((r) => r.outcome === "generate");
  const judged = generated.filter((r) => r.judge);
  const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
  const fit = judged.map((r) => mean(Object.values(r.judge.scores)));
  return {
    cases: rows.length,
    recipeStrict: recipeCases.filter((r) => r.recipeId === r.expect).length / recipeCases.length,
    recipeAcceptable: recipeCases.filter((r) => r.recipeId === r.expect || r.acceptable.includes(r.recipeId)).length / recipeCases.length,
    falseGuidance: recipeCases.filter((r) => ["clarify", "out_of_scope"].includes(r.outcome)).length,
    guidanceCorrect: guidanceCases.filter((r) => r.outcome === r.expect).length,
    guidanceCases: guidanceCases.length,
    validationFailed: rows.filter((r) => r.outcome === "generated_plan_invalid").length,
    errors: rows.filter((r) => r.outcome === "error").length,
    fallbacks: rows.reduce((n, r) => n + r.calls.filter((c) => c.fellBack).length, 0),
    p50Ms: percentile(rows.map((r) => r.wallMs), 50),
    p90Ms: percentile(rows.map((r) => r.wallMs), 90),
    p90GeneratedMs: percentile(generated.map((r) => r.wallMs), 90),
    meanCostUsd: mean(rows.map((r) => r.cost)),
    meanCostGeneratedUsd: mean(generated.map((r) => r.cost)),
    totalCostUsd: rows.reduce((a, r) => a + r.cost + (r.judge?.cost || 0), 0),
    designFit: mean(fit),
    aspects: judged.length ? Object.fromEntries(["layoutFit", "lookFit", "writingFit", "sectionsFit", "explanationQuality"]
      .map((k) => [k, mean(judged.map((r) => r.judge.scores[k]))])) : null,
    explanationCoverage: generated.length ? {
      kindWhy: generated.filter((r) => r.explanation?.kindWhy).length / generated.length,
      layoutWhy: generated.filter((r) => r.explanation?.layoutWhy).length / generated.length,
      finishWhy: generated.filter((r) => r.explanation?.finishWhy).length / generated.length,
      summary: generated.filter((r) => r.explanation?.summary).length / generated.length,
    } : null,
  };
}

export async function runEval({ configs = ["A", "B", "C"], cases = CORPUS, concurrency = 3, budgetUsd = 40, judge = true,
  outDir, log = console.log } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  let spent = 0;
  const summaries = {};
  for (const key of configs) {
    const config = CONFIGS[key];
    if (spent >= budgetUsd) { log(JSON.stringify({ stopped: "budget", spent })); break; }
    log(JSON.stringify({ config: key, label: config.label, cases: cases.length, spentSoFar: Number(spent.toFixed(4)) }));
    const rows = await pool(cases, concurrency, async (kase) => {
      if (spent >= budgetUsd) return { id: kase.id, cat: kase.cat, expect: kase.expect, acceptable: kase.acceptable || [], calls: [], cost: 0, wallMs: 0, outcome: "skipped_budget" };
      const row = await runCase(config, kase);
      row.text = kase.text;
      spent += row.cost;
      if (judge && row.outcome === "generate" && spent < budgetUsd) {
        try { row.judge = await judgeCase(row); spent += row.judge.cost; } catch (error) { row.judgeError = String(error?.code || error?.message).slice(0, 80); }
      }
      log(JSON.stringify({ config: key, id: row.id, outcome: row.outcome, recipeOk: row.recipeId === row.expect || row.outcome === row.expect,
        s: Math.round(row.wallMs / 100) / 10, usd: Number(row.cost.toFixed(4)), fit: row.judge ? Object.values(row.judge.scores).join("") : null }));
      return row;
    });
    fs.writeFileSync(path.join(outDir, `results-${key}.json`), JSON.stringify(rows, null, 2));
    summaries[key] = { label: config.label, ...summarize(rows.filter((r) => r.outcome !== "skipped_budget")) };
    log(JSON.stringify({ config: key, summary: summaries[key] }));
  }
  fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify({ spentUsd: spent, summaries }, null, 2));
  return { spentUsd: spent, summaries };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
  if (!process.env.ANTHROPIC_API_KEY) { console.error("ANTHROPIC_API_KEY is required (never printed)."); process.exit(2); }
  const result = await runEval({ configs: arg("configs", "A,B,C").split(","), outDir: arg("out", "./assembly-eval-2219g"),
    budgetUsd: Number(arg("budget", "40")) });
  console.log(JSON.stringify({ spentUsd: result.spentUsd }));
}
