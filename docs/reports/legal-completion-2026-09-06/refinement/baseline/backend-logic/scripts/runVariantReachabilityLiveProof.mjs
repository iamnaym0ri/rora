#!/usr/bin/env node
// Variant Reachability Audit — §7 live verification.
//
// THIS WRITES TO PRODUCTION, and it is the ONLY thing in this audit that does.
// The measurement harness (`tests/runVariantReachabilityAudit.mjs`) is planner-
// only and asserted so; this script exists precisely because a plan that passes
// an offline verdict probe is still only a plan.
//
// It takes the descriptions that were KILLED by a blocking dry-run before the
// choice-space repair, generates a real plan for each, resolves it against the
// live authorities, and then DISCARDS every Verse it created through the
// lifecycle authority — confirming afterwards that each one is gone.
//
// Cleanup runs in a `finally`, so an interruption mid-run still discards what
// was created. Anything it cannot discard is reported loudly rather than
// swallowed.
//
//   node scripts/runVariantReachabilityLiveProof.mjs --owner 50 --i-understand-this-writes-to-production
//   node scripts/runVariantReachabilityLiveProof.mjs --owner 50 --cleanup-only 236,237

import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { generatePlan } from "../verseArch/translation/core/planner.mjs";
import { resolvePlan } from "../verseArch/translation/core/resolver.mjs";
import { modelProvider } from "../verseArch/translation/core/modelProvider.mjs";
import { adapterFor } from "../verseArch/translation/core/registry.mjs";
import {
  discardVerse,
  DISCARD_ORIGIN,
} from "../verseArch/lifecycle/verseLifecycleService.js";
import { fetchVerseById } from "../verseArch/verseModel.js";
import { findUserById } from "../roraArch/models/identityModel.js";
import { COORDINATE_DESCRIPTIONS } from "../tests/support/variantAuditCatalog.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const has = (flag) => process.argv.includes(flag);
const arg = (flag, fallback = null) => {
  const index = process.argv.indexOf(flag);
  return index === -1 ? fallback : process.argv[index + 1];
};

// The five directed coordinate descriptions whose plans were blocked by the
// Design Studio dry-run BEFORE the choice space carried the contrast
// constraint, and are ready after it. Each is a real variant the platform could
// always produce and could not previously be generated into.
const TARGETS = Object.freeze([
  { coordinate: "top_mast.verseTitleColor", recipeId: "editorial_journal.reader", baselineRatio: "1.20/4.5" },
  { coordinate: "featuring_heading.featuringTitleColor", recipeId: "gallery_showcase.showcase_wall", baselineRatio: "1.58/4.5" },
  { coordinate: "rail_sections.sectionTitleColor", recipeId: "gallery_showcase.showcase_wall", baselineRatio: "1.43/4.5" },
  { coordinate: "verse_identity.verseTitleColor", recipeId: "gallery_showcase.showcase_wall", baselineRatio: "2.25/4.5" },
  { coordinate: "works_heading.worksTitleColor", recipeId: "gallery_showcase.showcase_wall", baselineRatio: "1.18/4.5" },
]);

const ownerId = Number(arg("--owner"));
const cleanupOnly = arg("--cleanup-only");

if (!has("--i-understand-this-writes-to-production") && !cleanupOnly) {
  console.error([
    "",
    "REFUSING TO RUN.",
    "",
    `This creates up to ${TARGETS.length} real Verses in the live database and then discards`,
    "them. Pass the acknowledgement to proceed:",
    "",
    "  node scripts/runVariantReachabilityLiveProof.mjs --owner <userId> \\",
    "    --i-understand-this-writes-to-production",
    "",
  ].join("\n"));
  process.exit(2);
}
if (!Number.isInteger(ownerId) || ownerId <= 0) {
  console.error("A valid --owner <userId> is required.");
  process.exit(2);
}

const actor = await findUserById(ownerId);
if (!actor?.id) {
  console.error(`No user ${ownerId}.`);
  process.exit(2);
}

const created = [];

async function discardAll(reason) {
  const results = [];
  for (const entry of created) {
    try {
      const result = await discardVerse({
        verseId: entry.verseId,
        actorUserId: actor.id,
        origin: DISCARD_ORIGIN.OPERATOR_CLEANUP,
        detail: reason,
      });
      results.push({ verseId: entry.verseId, discarded: result?.ok === true, code: result?.code || null });
    } catch (error) {
      results.push({ verseId: entry.verseId, discarded: false, code: error?.code || error?.message });
    }
  }
  // Independent confirmation: a terminal Verse must no longer be readable
  // through the ordinary path. `fetchVerseById` is terminal-aware by default,
  // so a discarded Verse reads back as absent without an opt-in.
  for (const entry of results) {
    try {
      const row = await fetchVerseById(entry.verseId);
      entry.stillReadable = !!row;
      entry.status = row?.status ?? null;
    } catch {
      entry.stillReadable = false;
    }
  }
  return results;
}

if (cleanupOnly) {
  for (const id of String(cleanupOnly).split(",").map((value) => Number(value.trim()))) {
    if (Number.isInteger(id) && id > 0) created.push({ verseId: id });
  }
  console.log(JSON.stringify(await discardAll("variant_reachability_audit:cleanup_only"), null, 2));
  process.exit(0);
}

if (!modelProvider.isConfigured()) {
  console.error("ANTHROPIC_API_KEY is not set.");
  process.exit(2);
}

const stamp = Date.now().toString(36);
const report = { startedAt: new Date().toISOString(), ownerId, runs: [] };

try {
  for (const [index, target] of TARGETS.entries()) {
    const description = COORDINATE_DESCRIPTIONS[target.coordinate];
    console.log(`\n[${index + 1}/${TARGETS.length}] ${target.coordinate}  (was blocked at ${target.baselineRatio})`);

    const planned = await generatePlan({ description, recipeId: target.recipeId });
    if (!planned.ok) {
      report.runs.push({ ...target, stage: "plan", ok: false, code: planned.code });
      console.log(`   PLAN FAILED: ${planned.code}`);
      continue;
    }
    const override = planned.plan.presentation.overrides
      .find((entry) => `${entry.surfaceKey}.${entry.propertyKey}` === target.coordinate);
    console.log(`   plan: ${planned.plan.structure.layoutId} / ${planned.plan.presentation.presetKey}`);
    console.log(`   override on target: ${override ? JSON.stringify(override.value) : "(none)"}`);

    const slug = `vra${stamp}${index}`;
    const resolved = await resolvePlan({
      plan: planned.plan,
      identity: { name: `VRA ${stamp}-${index}`, slug, privacy: "invite_only" },
      actor,
      adapter: adapterFor(target.recipeId),
      choiceSpace: planned.choiceSpace,
    });

    if (resolved.ok) {
      created.push({ verseId: resolved.verseId, slug: resolved.slug });
      console.log(`   LIVE: verse ${resolved.verseId} (${resolved.slug})`);
    } else {
      console.log(`   RESOLVE FAILED at ${resolved.step}: ${resolved.code} — ${resolved.message}`);
    }
    report.runs.push({
      ...target,
      stage: "resolve",
      ok: resolved.ok,
      verseId: resolved.verseId ?? null,
      slug: resolved.slug ?? null,
      step: resolved.step ?? null,
      code: resolved.code ?? null,
      detail: resolved.detail ?? null,
      overrideOnTarget: override ? override.value : null,
      layoutId: planned.plan.structure.layoutId,
      presetKey: planned.plan.presentation.presetKey,
      overrides: planned.plan.presentation.overrides.map((entry) =>
        `${entry.surfaceKey}.${entry.propertyKey}=${JSON.stringify(entry.value)}`),
    });
  }
} finally {
  console.log("\n── cleanup ──");
  report.cleanup = await discardAll("variant_reachability_audit:live_proof");
  for (const entry of report.cleanup) {
    console.log(`   verse ${entry.verseId}: discarded=${entry.discarded} stillReadable=${entry.stillReadable}`);
  }
  report.finishedAt = new Date().toISOString();
  const outDir = resolve(ROOT, "docs/reports/variant-reachability-audit");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, `live-proof-${stamp}.json`), JSON.stringify(report, null, 2));
  console.log(`\nwrote docs/reports/variant-reachability-audit/live-proof-${stamp}.json`);
}
