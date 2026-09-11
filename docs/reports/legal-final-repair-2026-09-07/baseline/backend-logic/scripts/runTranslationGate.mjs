#!/usr/bin/env node
// Translation Layer V1 — Phase 3 gate runner.
//
// Runs the three hand-written plans through the resolver against the LIVE
// database and reports what was created. No model is involved: the plans are
// fixtures, so any failure here is a pipeline failure, which is the entire
// point of running this before generation exists.
//
// THIS WRITES TO PRODUCTION. Three Verses are created, and there is currently
// V2: there IS now a supported archive/discard authority (`verseLifecycle`), so a
// exists but is reachable only from the ID-first creation finalizer. Anything
// this script creates is permanent until an operator removes it by hand.
//
// For that reason it refuses to run without an explicit acknowledgement:
//
//   node scripts/runTranslationGate.mjs --owner <userId> --i-understand-this-writes-to-production
//
// Add `--only <key>` to run a single plan (`broadsheet-press`,
// `reading-room-slate`, `ink-archive-ivory`).

import "dotenv/config";
import { writeFileSync } from "node:fs";

import { validatePlan } from "../verseArch/translation/core/planValidator.mjs";
import { resolvePlan } from "../verseArch/translation/core/resolver.mjs";
import { adapterFor, listAdapters } from "../verseArch/translation/core/registry.mjs";
import { GATE_PLANS, bindGatePlan } from "../verseArch/translation/recipes/reader/gatePlans.mjs";
import { SHOWCASE_GATE_PLANS } from "../verseArch/translation/recipes/showcase/gatePlans.mjs";
import { CHANNEL_HUB_GATE_PLANS } from "../verseArch/translation/recipes/channelHub/gatePlans.mjs";
import { findUserById } from "../roraArch/models/identityModel.js";

// V2: nine plans, three per recipe. The fixtures live beside their adapters and
// are bound to whichever contract the adapter actually resolves, so a contract
// rotation moves the gate with it rather than silently going stale.
const GATE_SETS = [
  { recipeId: "editorial_journal.reader", plans: GATE_PLANS },
  { recipeId: "gallery_showcase.showcase_wall", plans: SHOWCASE_GATE_PLANS },
  { recipeId: "chat_community.channel_hub", plans: CHANNEL_HUB_GATE_PLANS },
];

function arg(flag) {
  const index = process.argv.indexOf(flag);
  return index === -1 ? null : process.argv[index + 1];
}
const has = (flag) => process.argv.includes(flag);

if (!has("--i-understand-this-writes-to-production")) {
  console.error([
    "",
    "REFUSING TO RUN.",
    "",
    "This creates NINE real Verses in the live database. V2 added an archive/",
    "discard authority, so they CAN be removed — but only deliberately, by an",
    "operator, and nothing here does it for you.",
    "",
    "  node scripts/runTranslationGate.mjs --owner <userId> --i-understand-this-writes-to-production",
    "",
  ].join("\n"));
  process.exit(2);
}

const ownerId = Number(arg("--owner"));
if (!Number.isInteger(ownerId) || ownerId <= 0) {
  console.error("A valid --owner <userId> is required.");
  process.exit(2);
}

const only = arg("--only");
// `--recipe <id>` runs one recipe's three plans; omit for all nine.
const onlyRecipe = arg("--recipe");
const owner = await findUserById(ownerId);
if (!owner) {
  console.error(`No user with id ${ownerId}.`);
  process.exit(2);
}

const suffix = Date.now().toString(36).slice(-5);

console.log(`\nOwner        : ${owner.username} (#${owner.id})`);
console.log(`Slug suffix  : -${suffix}   (keeps reruns from colliding)`);
for (const adapter of listAdapters()) {
  console.log(`  ${adapter.id.padEnd(31)} ${adapter.buildChoiceSpace().contract.contractHash}`);
}
console.log("");

const results = [];

for (const set of GATE_SETS) {
  if (onlyRecipe && set.recipeId !== onlyRecipe) continue;
  const adapter = adapterFor(set.recipeId);
  const choiceSpace = adapter.buildChoiceSpace();

for (const gatePlan of set.plans) {
  if (only && gatePlan.key !== only) continue;

  // Slugs are suffixed so a rerun after a partial failure does not immediately
  // hit SLUG_TAKEN on a Verse this same script created.
  const identity = {
    ...gatePlan.identity,
    slug: `${gatePlan.identity.slug}-${suffix}`.slice(0, 40),
  };

  process.stdout.write(`── ${set.recipeId} / ${gatePlan.key}\n`);
  process.stdout.write(`   ${identity.name}  →  /verse/${identity.slug}\n`);

  const validated = validatePlan(bindGatePlan(gatePlan, choiceSpace.contract.contractHash), choiceSpace);
  if (!validated.ok) {
    console.error(`   PLAN INVALID: ${JSON.stringify(validated.errors, null, 2)}`);
    results.push({ key: gatePlan.key, ok: false, stage: "validate", errors: validated.errors });
    continue;
  }

  const started = Date.now();
  const outcome = await resolvePlan({
    plan: validated.plan,
    identity,
    actor: owner,
    adapter,
    choiceSpace,
  });
  const elapsed = Date.now() - started;

  if (!outcome.ok) {
    console.error(`   FAILED at step "${outcome.step}" (${outcome.code}) after ${elapsed}ms`);
    console.error(`   ${outcome.message}`);
    if (outcome.verseId) {
      console.error(outcome.discarded
        ? `   Verse ${outcome.verseId} was created and has been DISCARDED (A4).`
        : `   ⚠ Verse ${outcome.verseId} EXISTS, is incomplete, and could NOT be discarded — manual cleanup required.`);
    }
    if (outcome.detail) console.error(`   detail: ${JSON.stringify(outcome.detail)}`);
    results.push({ key: gatePlan.key, recipeId: set.recipeId, ok: false, ...outcome, elapsedMs: elapsed });
    continue;
  }

  console.log(`   ✓ verse ${outcome.verseId} in ${elapsed}ms`);
  console.log(`     layout      ${outcome.summary.layoutId}`);
  console.log(`     layoutKey   ${outcome.summary.layoutKey}   (read back from the durable row)`);
  console.log(`     preset      ${outcome.summary.presetKey} (+${outcome.summary.overrideCount} overrides)`);
  console.log(`     operations  ${outcome.summary.presentation.operationCount}`
    + `, config revision ${outcome.summary.presentation.configRevision}`);
  console.log(`     containers  ${outcome.summary.scaffold.length}`
    + (outcome.summary.scaffold.length ? ` — ${outcome.summary.scaffold.map((s) => s.label).join(", ")}` : " (none, by design)"));
  console.log(`     identity    ${outcome.summary.identity}`);
  console.log(`     enter at    ${outcome.navigateTo}\n`);

  results.push({ key: gatePlan.key, recipeId: set.recipeId, ok: true, ...outcome, elapsedMs: elapsed });
}
}

const passed = results.filter((entry) => entry.ok).length;
const evidencePath = new URL(
  `../../docs/reports/translation-layer-v2/gate-run-${suffix}.json`,
  import.meta.url,
).pathname;

try {
  writeFileSync(evidencePath, JSON.stringify({
    ranAt: new Date().toISOString(),
    ownerId,
    contracts: Object.fromEntries(listAdapters().map((a) => [a.id, a.buildChoiceSpace().contract.contractHash])),
    results,
  }, null, 2));
  console.log(`Evidence written to ${evidencePath}`);
} catch (error) {
  console.warn(`Could not write evidence file: ${error.message}`);
}

console.log(`\nGATE: ${passed}/${results.length} plans produced a live Verse.\n`);
process.exit(passed === results.length && results.length > 0 ? 0 : 1);
