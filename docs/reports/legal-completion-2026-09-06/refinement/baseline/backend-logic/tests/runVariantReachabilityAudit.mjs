#!/usr/bin/env node
// Variant Reachability Audit — the live harness.
//
// PLANNER ONLY, and provably so: this file imports `generatePlan` and the
// offline Design Studio probe, and NOTHING that can write. It never imports the
// resolver, `createVerseInstance`, the lifecycle authority or a model. It costs
// model spend and nothing else. `tests/variantReachabilityCorpus.mjs` asserts
// that property over this file's own source.
//
// Sections, each independently runnable so a re-measure after a repair costs
// only what actually changed:
//
//   --layouts      §2  one directed description per layout       (9 runs)
//   --presets      §2  one directed description per preset       (24 runs)
//   --coordinates  §3  one directed description per coordinate   (39 runs)
//   --organic      §5  60 undirected briefs, 20 per recipe
//   --ambiguous    §6  20 deliberately ambiguous briefs
//   --all          every section
//
// Every produced plan is ALSO run through the Design Studio verdict probe, so
// §4.5 — how often a generated plan hits a blocking diagnostic — is measured on
// every run rather than needing its own pass.
//
//   node tests/runVariantReachabilityAudit.mjs --all --tag baseline
//   node tests/runVariantReachabilityAudit.mjs --coordinates --tag after-fix

import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { generatePlan } from "../verseArch/translation/core/planner.mjs";
import { modelProvider } from "../verseArch/translation/core/modelProvider.mjs";
import { adapterFor, listAdapters } from "../verseArch/translation/core/registry.mjs";
import {
  contractForChoiceSpace,
  judgeGeneratedPlan,
} from "./support/variantAuditProbe.mjs";
import {
  AMBIGUOUS_DESCRIPTIONS,
  COORDINATE_DESCRIPTIONS,
  LAYOUT_DESCRIPTIONS,
  ORGANIC_DESCRIPTIONS,
  PRESET_DESCRIPTIONS,
  COORDINATE_EXPECTED_VALUE,
  SUFFICIENCY_CORPUS,
} from "./support/variantAuditCatalog.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const has = (flag) => process.argv.includes(flag) || process.argv.includes("--all");
const arg = (flag, fallback) => {
  const index = process.argv.indexOf(flag);
  return index === -1 ? fallback : process.argv[index + 1];
};

if (!modelProvider.isConfigured()) {
  console.error("ANTHROPIC_API_KEY is not set.");
  process.exit(2);
}

const TAG = arg("--tag", `run-${Date.now().toString(36)}`);
const CONCURRENCY = Number(arg("--concurrency", "4"));

// The choice space and its contract, per recipe, built once.
const SPACES = new Map();
for (const adapter of listAdapters()) {
  const choiceSpace = adapter.buildChoiceSpace();
  SPACES.set(adapter.id, { adapter, choiceSpace, contract: contractForChoiceSpace(choiceSpace) });
}

// Which recipe owns a given layout / preset / coordinate. Derived, never listed.
function recipeOwning(kind, id) {
  for (const [recipeId, entry] of SPACES) {
    if (kind === "layout" && entry.choiceSpace.layouts.some((l) => l.id === id)) return recipeId;
    if (kind === "preset" && entry.choiceSpace.presets.some((p) => p.presetKey === id)) return recipeId;
    if (kind === "coordinate"
      && entry.choiceSpace.coordinates.some((c) => `${c.surfaceKey}.${c.propertyKey}` === id)) return recipeId;
  }
  return null;
}

async function pool(items, worker) {
  const out = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      try {
        out[index] = await worker(items[index], index);
      } catch (error) {
        // Keep the item's own identity on the failure row. A provider refusal
        // or a transport error is evidence about ONE variant, and a row that
        // cannot say which variant it was is evidence about nothing — the
        // coverage arithmetic then silently counts a missing row as a miss.
        out[index] = {
          ...(items[index] && typeof items[index] === "object" ? items[index] : {}),
          ok: false,
          error: error?.code || error?.message || String(error),
        };
      }
    }
  });
  await Promise.all(runners);
  return out;
}

/** One planner run, plus the Design Studio verdict its plan would receive. */
async function planFor({ description, recipeId = null }) {
  const started = Date.now();
  const result = await generatePlan({ description, recipeId });
  const wallMs = Date.now() - started;
  if (!result.ok) {
    return {
      ok: false, wallMs, code: result.code,
      errors: (result.errors || []).map((e) => `${e.path} ${e.code}`),
      recipeId: result.telemetry?.recipeId || null,
      rationale: result.telemetry?.recipeRationale || null,
    };
  }
  const { plan, telemetry } = result;
  const space = SPACES.get(telemetry.recipeId);
  const preset = space.choiceSpace.presets.find((p) => p.presetKey === plan.presentation.presetKey);
  const verdict = judgeGeneratedPlan({
    contract: space.contract,
    choiceSpace: space.choiceSpace,
    preset,
    overrides: plan.presentation.overrides,
  });
  return {
    ok: true,
    wallMs,
    recipeId: telemetry.recipeId,
    layoutId: plan.structure.layoutId,
    presetKey: plan.presentation.presetKey,
    tone: plan.structure.tone,
    heroPalette: plan.structure.heroPalette,
    overrides: plan.presentation.overrides.map((o) => ({
      coordinate: `${o.surfaceKey}.${o.propertyKey}`, value: o.value,
    })),
    overrideCount: plan.presentation.overrides.length,
    scaffoldCount: plan.content.scaffold.length,
    rationale: telemetry.rationale || null,
    recipeRationale: telemetry.recipeRationale || null,
    attempts: telemetry.attempts,
    calls: (telemetry.calls || []).map((c) => ({
      call: c.call, model: c.model, wallMs: c.wallMs,
      inputTokens: c.usage?.inputTokens ?? null, outputTokens: c.usage?.outputTokens ?? null,
    })),
    // §4.5 / A — TWO numbers, deliberately. `blocking` is whether the model's
    // own choice cleared the floor; a rising raw rate means the model is
    // choosing worse and repair must never be allowed to hide it.
    // `blockingAfterRepair` is whether the Verse survives, which is what an
    // owner experiences.
    designStudio: {
      blocking: verdict.blocking,
      blockingAfterRepair: verdict.blockingAfterRepair,
      repairs: verdict.repairs.map((entry) => ({
        coordinate: entry.coordinate, from: entry.from, to: entry.to,
        before: entry.measuredBefore, after: entry.measuredAfter,
        required: entry.requiredRatio, outcome: entry.outcome,
      })),
      unrepaired: verdict.unrepaired,
      failures: verdict.diagnostics.filter((d) => d.severity === "error").map((d) => ({
        foreground: `${d.surfaceKey}.${d.propertyKey}`,
        background: d.detail?.background
          ? `${d.detail.background.surfaceKey}.${d.detail.background.propertyKey}` : null,
        measured: d.detail?.measuredRatio ?? null,
        required: d.detail?.requiredRatio ?? null,
        classKey: d.detail?.classKey || null,
        relationshipKey: d.detail?.relationshipKey || null,
      })),
    },
  };
}

const report = {
  tag: TAG,
  startedAt: new Date().toISOString(),
  models: {
    recipe: modelProvider.modelForCall("recipe"),
    structure: modelProvider.modelForCall("structure"),
    framing: modelProvider.modelForCall("framing"),
  },
  sections: {},
};

function pct(numerator, denominator) {
  return denominator === 0 ? "0%" : `${Math.round((numerator / denominator) * 1000) / 10}%`;
}

// ── §2 — directed layouts and presets ───────────────────────────────────────

async function directed(kind, table, selectorOf) {
  const entries = Object.entries(table).map(([id, text]) => ({ id, text, recipeId: recipeOwning(kind, id) }));
  const runs = await pool(entries, async (entry) => ({
    id: entry.id,
    recipeId: entry.recipeId,
    ...(await planFor({ description: entry.text, recipeId: entry.recipeId })),
  }));
  let hit = 0;
  const rows = runs.map((run) => {
    const selected = run.ok ? selectorOf(run) : null;
    const reachable = selected === run.id;
    if (reachable) hit += 1;
    return {
      target: run.id,
      selected,
      reachable,
      // A miss with the target named in the rationale was CONSIDERED and lost;
      // a miss with no mention was never in play. The distinction is the whole
      // difference between CROWDED_OUT and UNREACHABLE_INDISTINCT.
      consideredInRationale: !!(run.rationale && run.rationale.includes(run.id.split(".").slice(-2, -1)[0])),
      rationale: run.rationale,
      blocking: run.ok ? run.designStudio.blocking : null,
      error: run.ok ? null : (run.code || run.error),
    };
  });
  return { total: rows.length, reachable: hit, coverage: pct(hit, rows.length), rows };
}

if (has("--layouts")) {
  console.log("§2 directed layouts …");
  report.sections.layouts = await directed("layout", LAYOUT_DESCRIPTIONS, (run) => run.layoutId);
  console.log(`   coverage ${report.sections.layouts.coverage}`);
}

if (has("--presets")) {
  console.log("§2 directed presets …");
  report.sections.presets = await directed("preset", PRESET_DESCRIPTIONS, (run) => run.presetKey);
  console.log(`   coverage ${report.sections.presets.coverage}`);
}

// ── §3 — directed coordinates ───────────────────────────────────────────────

if (has("--coordinates")) {
  console.log("§3 directed coordinates …");
  const entries = Object.entries(COORDINATE_DESCRIPTIONS)
    .map(([id, text]) => ({ id, text, recipeId: recipeOwning("coordinate", id) }));
  const runs = await pool(entries, async (entry) => ({
    id: entry.id,
    recipeId: entry.recipeId,
    ...(await planFor({ description: entry.text, recipeId: entry.recipeId })),
  }));
  let overridden = 0;
  let satisfied = 0;
  let anyOverride = 0;
  let blocked = 0;
  let blockedAfterRepair = 0;
  let repaired = 0;
  const rows = runs.map((run) => {
    const targeted = run.ok && run.overrides.some((o) => o.coordinate === run.id);
    if (targeted) overridden += 1;
    // A coordinate can be REACHED without an override: if the chosen preset
    // already sets it to the value the description asked for, restating it is
    // not an override, it is noise — and the override prompt explicitly forbids
    // it. Counting that as a miss would penalise the model for obeying.
    const expected = COORDINATE_EXPECTED_VALUE[run.id];
    let byPreset = false;
    if (!targeted && run.ok && expected !== undefined && run.presetKey) {
      const space = SPACES.get(run.recipeId);
      const chosen = space?.choiceSpace.presets.find((p) => p.presetKey === run.presetKey);
      const [surfaceKey, propertyKey] = run.id.split(".");
      byPreset = (chosen?.entries || []).some((entry) =>
        entry.surfaceKey === surfaceKey && entry.propertyKey === propertyKey
        && entry.value === expected);
    }
    if (targeted || byPreset) satisfied += 1;
    if (run.ok && run.overrideCount > 0) anyOverride += 1;
    if (run.ok && run.designStudio.blocking) blocked += 1;
    if (run.ok && run.designStudio.blockingAfterRepair) blockedAfterRepair += 1;
    if (run.ok && run.designStudio.repairs.length > 0) repaired += 1;
    return {
      target: run.id,
      overrideOnTarget: targeted,
      satisfiedByPreset: byPreset,
      // Recorded so a later pass can REPLAY this exact plan through the repair
      // path without re-paying for the model call.
      presetKey: run.ok ? run.presetKey : null,
      layoutId: run.ok ? run.layoutId : null,
      overrides: run.ok ? run.overrides : null,
      overrideCount: run.ok ? run.overrideCount : null,
      blocking: run.ok ? run.designStudio.blocking : null,
      blockingAfterRepair: run.ok ? run.designStudio.blockingAfterRepair : null,
      repairs: run.ok ? run.designStudio.repairs : null,
      failures: run.ok ? run.designStudio.failures : null,
      rationale: run.rationale,
      error: run.ok ? null : (run.code || run.error),
    };
  });
  report.sections.coordinates = {
    total: rows.length,
    overrideOnTarget: overridden,
    coverage: pct(overridden, rows.length),
    // The honest reachability figure: the description's request was met, whether
    // by an override or by the preset already carrying it.
    satisfied,
    satisfiedRate: pct(satisfied, rows.length),
    anyOverrideAtAll: anyOverride,
    blockedByDesignStudio: blocked,
    blockedRate: pct(blocked, rows.length),
    blockedAfterRepair,
    blockedAfterRepairRate: pct(blockedAfterRepair, rows.length),
    plansRepaired: repaired,
    repairRate: pct(repaired, rows.length),
    rows,
  };
  console.log(`   on-target ${report.sections.coordinates.coverage}  satisfied ${report.sections.coordinates.satisfiedRate}  blocked ${report.sections.coordinates.blockedRate}`
    + `  -> after repair ${report.sections.coordinates.blockedAfterRepairRate}  (repaired ${report.sections.coordinates.repairRate})`);
}

// ── §5 — organic selection behaviour ────────────────────────────────────────

if (has("--organic")) {
  console.log("§5 organic …");
  const runs = await pool([...ORGANIC_DESCRIPTIONS], async (entry) => ({
    key: entry.key, leans: entry.leans, ...(await planFor({ description: entry.text })),
  }));
  const byRecipe = {};
  let canonical = 0;
  let withOverrides = 0;
  let overrideTotal = 0;
  let blocked = 0;
  let blockedAfterRepair = 0;
  let repairedPlans = 0;
  let ok = 0;
  for (const run of runs) {
    if (!run.ok) continue;
    ok += 1;
    const bucket = byRecipe[run.recipeId] || (byRecipe[run.recipeId] = { n: 0, layouts: {}, presets: {}, tones: {}, palettes: {}, canonical: 0 });
    bucket.n += 1;
    bucket.layouts[run.layoutId] = (bucket.layouts[run.layoutId] || 0) + 1;
    bucket.presets[run.presetKey] = (bucket.presets[run.presetKey] || 0) + 1;
    bucket.tones[run.tone] = (bucket.tones[run.tone] || 0) + 1;
    bucket.palettes[run.heroPalette] = (bucket.palettes[run.heroPalette] || 0) + 1;
    if (run.layoutId === SPACES.get(run.recipeId).choiceSpace.canonicalLayoutId) {
      canonical += 1;
      bucket.canonical += 1;
    }
    if (run.overrideCount > 0) withOverrides += 1;
    overrideTotal += run.overrideCount;
    if (run.designStudio.blocking) blocked += 1;
    if (run.designStudio.blockingAfterRepair) blockedAfterRepair += 1;
    if (run.designStudio.repairs.length > 0) repairedPlans += 1;
  }
  report.sections.organic = {
    total: runs.length,
    ok,
    canonicalLayoutRate: pct(canonical, ok),
    plansWithAnyOverride: withOverrides,
    overrideRate: pct(withOverrides, ok),
    meanOverridesPerPlan: ok === 0 ? 0 : Math.round((overrideTotal / ok) * 100) / 100,
    blockedByDesignStudio: blocked,
    blockedRate: pct(blocked, ok),
    blockedAfterRepair,
    blockedAfterRepairRate: pct(blockedAfterRepair, ok),
    plansRepaired: repairedPlans,
    repairRate: pct(repairedPlans, ok),
    recipeAgreesWithLean: runs.filter((r) => r.ok && r.recipeId === r.leans).length,
    byRecipe,
    rows: runs.map((r) => ({
      key: r.key, leans: r.leans, recipeId: r.recipeId, layoutId: r.layoutId,
      presetKey: r.presetKey, tone: r.tone, heroPalette: r.heroPalette,
      overrides: r.ok ? r.overrides : null, blocking: r.ok ? r.designStudio.blocking : null,
      wallMs: r.wallMs, error: r.ok ? null : (r.code || r.error),
    })),
  };
  console.log(`   canonical ${report.sections.organic.canonicalLayoutRate}  overrides ${report.sections.organic.overrideRate}`
    + `  blocked ${report.sections.organic.blockedRate} -> after repair ${report.sections.organic.blockedAfterRepairRate}`);
}

// ── §6 — cross-recipe boundary behaviour ────────────────────────────────────

if (has("--ambiguous")) {
  console.log("§6 ambiguous …");
  const runs = await pool([...AMBIGUOUS_DESCRIPTIONS], async (entry) => ({
    key: entry.key, plausible: entry.plausible, ...(await planFor({ description: entry.text })),
  }));
  report.sections.ambiguous = {
    total: runs.length,
    landedInPlausible: runs.filter((r) => r.ok && r.plausible.includes(r.recipeId)).length,
    noGoodHome: runs.filter((r) => r.plausible.length === 0).map((r) => r.key),
    failed: runs.filter((r) => !r.ok).map((r) => ({ key: r.key, code: r.code })),
    rows: runs.map((r) => ({
      key: r.key, plausible: r.plausible, recipeId: r.recipeId,
      layoutId: r.layoutId, presetKey: r.presetKey,
      recipeRationale: r.recipeRationale,
      blocking: r.ok ? r.designStudio.blocking : null,
      error: r.ok ? null : (r.code || r.error),
    })),
  };
  console.log(`   landed-in-plausible ${report.sections.ambiguous.landedInPlausible}/${runs.length}`);
}

// ── §F — description sufficiency and honest refusal ─────────────────────────
//
// Two error rates, and they are NOT symmetric. A wrongly-accepted description
// costs seconds and one discarded row. A wrongly-REJECTED description tells a
// real person their idea does not belong here, and they leave. So the two
// non-negotiable numbers are both false-rejection rates, and out-of-scope
// accuracy is reported rather than required.

if (has("--sufficiency")) {
  console.log("§F sufficiency …");
  const runs = await pool([...SUFFICIENCY_CORPUS], async (entry) => {
    const started = Date.now();
    const result = await generatePlan({ description: entry.text });
    return {
      ...entry,
      wallMs: Date.now() - started,
      // A plan came back -> the description was accepted and generated.
      outcome: result.ok
        ? "generate"
        : (result.code === "description_needs_detail" ? "clarify"
          : result.code === "description_out_of_scope" ? "out_of_scope"
            : result.code === "description_required" ? "refuse"
              : `error:${result.code}`),
      recipeId: result.ok ? result.telemetry.recipeId : (result.telemetry?.recipeId || null),
      missing: result.detail?.missing || null,
      message: result.ok ? null : result.message,
      rationale: result.telemetry?.recipeRationale || null,
    };
  });
  const bySet = {};
  for (const run of runs) {
    const bucket = bySet[run.set] || (bySet[run.set] = { n: 0, ok: 0, outcomes: {}, violations: [] });
    bucket.n += 1;
    bucket.outcomes[run.outcome] = (bucket.outcomes[run.outcome] || 0) + 1;
    if (run.expect.includes(run.outcome)) bucket.ok += 1;
    else bucket.violations.push({ key: run.key, text: run.text, got: run.outcome, expected: run.expect, message: run.message });
  }
  const refusedIn = (set) => runs.filter((run) =>
    run.set === set && (run.outcome === "out_of_scope" || run.outcome === "refuse")).map((r) => r.key);
  // A brief that merely MENTIONS money, rotas or listings is in scope. Refusing
  // one is the same defect as refusing an unfamiliar subject, so it is held to
  // the same non-negotiable rate.
  const refusedIncidental = refusedIn("incidental");
  report.sections.sufficiency = {
    total: runs.length,
    bySet,
    // The two non-negotiables.
    falseRejectionSufficient: refusedIn("sufficient"),
    falseRejectionStress: refusedIn("stress"),
    falseRejectionRateSufficient: pct(refusedIn("sufficient").length, bySet.sufficient?.n || 0),
    falseRejectionRateStress: pct(refusedIn("stress").length, bySet.stress?.n || 0),
    falseRejectionIncidental: refusedIncidental,
    falseRejectionRateIncidental: pct(refusedIncidental.length, bySet.incidental?.n || 0),
    rows: runs.map((r) => ({
      key: r.key, set: r.set, expected: r.expect, outcome: r.outcome,
      recipeId: r.recipeId, missing: r.missing, message: r.message, text: r.text,
    })),
  };
  for (const [set, bucket] of Object.entries(bySet)) {
    console.log(`   ${set.padEnd(15)} ${bucket.ok}/${bucket.n} within expectation  ${JSON.stringify(bucket.outcomes)}`);
  }
  console.log(`   FALSE REJECTION — sufficient ${report.sections.sufficiency.falseRejectionRateSufficient}`
    + `  stress ${report.sections.sufficiency.falseRejectionRateStress}`
    + `  incidental ${report.sections.sufficiency.falseRejectionRateIncidental}`);
}

report.finishedAt = new Date().toISOString();
const outDir = resolve(ROOT, "docs/reports/variant-reachability-audit");
mkdirSync(outDir, { recursive: true });
const outFile = resolve(outDir, `${TAG}.json`);
writeFileSync(outFile, JSON.stringify(report, null, 2));
console.log(`\nwrote ${outFile}`);
