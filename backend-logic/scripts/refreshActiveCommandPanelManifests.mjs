#!/usr/bin/env node
// Command Panel layout pass — targeted production manifest repair.
//
// The live compiler emits the structured Command Panel v2 contract, while the
// active canonical Verse projections pre-date it. This driver refreshes only
// `manifest.runtime.commandPanel` and `manifest.recipe.firstRunTasks` in
// active, non-predefined, canonical Verses. No owner configuration, recipe
// state, lifecycle state, content, or other compiled surface is changed.
//
// WHY THE SECOND PATH. The two are one repair. A control surface reaching a
// step (`onSuccess.completeSetupTask`) and the step itself (`firstRunTasks`)
// are compiled from the same catalog entry; refreshing one and not the other
// leaves a manifest whose controls complete tasks its own checklist does not
// declare. The scope guard below is unchanged in kind — it still refuses any
// diff outside the declared paths, so a recompile that touched content, routes
// or design would abort rather than ride along.
//
// Usage:
//   node scripts/refreshActiveCommandPanelManifests.mjs plan
//   node scripts/refreshActiveCommandPanelManifests.mjs apply --yes
//
// `plan` is read-only. `apply` compiles every candidate before opening one
// serializable transaction, locks the exact rows, refuses concurrent drift,
// updates both projection-version stamps, verifies, and commits all-or-none.

import "dotenv/config";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

import pg from "pg";

import { logger } from "../shared/logger.js";
import { canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";
import {
  compilePersistedProjection,
  validatePersistedPayload,
} from "../verseArch/configCore/runtimeProjection.js";
import { semanticDiffPaths } from "../verseArch/configCore/shadowParity.js";

const require = createRequire(import.meta.url);
const { validateCompiledPayload } = require("../verseArch/templateCompiler/index.cjs");

const mode = String(process.argv[2] || "plan").toLowerCase();
const confirmed = process.argv.includes("--yes");
// Every path this driver is allowed to write. A diff anywhere else aborts the
// whole run — all-or-none, so a surprise never lands on one Verse.
const ALLOWED_PATHS = Object.freeze([
  "/manifest/runtime/commandPanel",
  "/manifest/recipe/firstRunTasks",
]);

// The logger's privacy serializer keeps an error's frames, not its message, so an
// operator running this at release would see no reason for an abort. The script's
// own refusals carry no data (fixed text, JSON-pointer paths, validator rule
// names) and are printed on failure; any other error prints only its code.
class RefreshAbort extends Error {}

function digest(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function controlsOf(payload) {
  const value = payload?.manifest?.runtime?.commandPanel?.capabilities?.operationalControls;
  return Array.isArray(value) ? value : [];
}

function sectionsOf(payload) {
  const value = payload?.manifest?.runtime?.commandPanel?.capabilities?.sections;
  return Array.isArray(value) ? value : [];
}

function summarize(candidates) {
  const byRecipe = {};
  for (const candidate of candidates) {
    const key = candidate.recipeKey;
    byRecipe[key] ||= { verses: 0, controlGroups: 0, commandIds: 0, sections: 0 };
    byRecipe[key].verses += 1;
    byRecipe[key].controlGroups += candidate.controlGroups;
    byRecipe[key].commandIds += candidate.commandIds;
    byRecipe[key].sections += candidate.sections;
  }
  return {
    targetCount: candidates.length,
    alreadyCurrent: candidates.filter((row) => row.changed === false).length,
    refreshCount: candidates.filter((row) => row.changed === true).length,
    byRecipe,
  };
}

async function readTargets(client, { lock = false } = {}) {
  const lockClause = lock ? "for update of v, c" : "";
  const result = await client.query(`
    select v.verse_id, v.template_key, v.compiled_payload, v.payload_version,
           c.config, c.config_revision, c.config_hash,
           c.compiled_config_revision, c.compiled_payload_version,
           ri.recipe_key
      from public.verses v
      join public.verse_configs c
        on c.verse_id = v.verse_id and c.config_authority = 'canonical'
      join lateral (
        select recipe_key
          from public.verse_recipe_instances
         where verse_id = v.verse_id and status = 'active'
         order by updated_at desc
         limit 1
      ) ri on true
     where v.status = 'active'
       and v.is_predefined = false
     order by v.verse_id
     ${lockClause}
  `);
  return result.rows;
}

function buildCandidate(row) {
  if (Number(row.compiled_config_revision) !== Number(row.config_revision)) {
    throw new RefreshAbort("canonical projection revision stamp is stale");
  }
  if (Number(row.compiled_payload_version) !== Number(row.payload_version)) {
    throw new RefreshAbort("canonical projection version stamps disagree");
  }

  const fresh = compilePersistedProjection({
    templateKey: row.template_key,
    compilerInput: canonicalToCompilerInput(row.config),
    verseId: row.verse_id,
  });
  if (fresh?.manifest?.recipe?.key !== row.recipe_key) {
    throw new RefreshAbort("fresh projection recipe identity disagrees with the active instance");
  }
  const freshPanel = fresh?.manifest?.runtime?.commandPanel;
  const freshControls = controlsOf(fresh);
  const freshSections = sectionsOf(fresh);
  if (!freshPanel || freshPanel.contractVersion !== 2) {
    throw new RefreshAbort("compiler did not emit Command Panel contract v2");
  }
  if (freshControls.length === 0) {
    throw new RefreshAbort("compiler emitted no operational-control groups");
  }
  if (freshSections.length === 0) {
    throw new RefreshAbort("compiler emitted no Command Panel sections");
  }

  const patched = structuredClone(row.compiled_payload);
  patched.manifest ||= {};
  patched.manifest.runtime ||= {};
  patched.manifest.runtime.commandPanel = structuredClone(freshPanel);
  // The checklist the panel and the Verse both read. Only written when the
  // fresh projection actually declares one — a recipe with no first-run tasks
  // must not have an empty array introduced where the key was absent.
  const freshTasks = fresh?.manifest?.recipe?.firstRunTasks;
  if (Array.isArray(freshTasks)) {
    patched.manifest.recipe ||= {};
    patched.manifest.recipe.firstRunTasks = structuredClone(freshTasks);
  }
  validatePersistedPayload(patched, row.verse_id);
  const validated = validateCompiledPayload(row.template_key, patched);
  if (!validated?.valid) {
    throw new RefreshAbort(`patched projection failed compiler validation: ${(validated?.errors || []).slice(0, 3).join("; ")}`);
  }

  const payload = validated.payload;
  const diffPaths = semanticDiffPaths(row.compiled_payload, payload);
  const outOfScope = diffPaths.filter(
    (path) => !ALLOWED_PATHS.some((allowed) => path.startsWith(allowed)),
  );
  if (outOfScope.length > 0) {
    throw new RefreshAbort(`targeted patch escaped its declared paths: ${outOfScope.slice(0, 3).join(", ")}`);
  }

  return {
    verseId: Number(row.verse_id),
    recipeKey: row.recipe_key,
    configRevision: Number(row.config_revision),
    configHash: row.config_hash,
    payloadVersion: Number(row.payload_version),
    beforeDigest: digest(row.compiled_payload),
    payload,
    afterDigest: digest(payload),
    changed: diffPaths.length > 0,
    diffPathCount: diffPaths.length,
    controlGroups: freshControls.length,
    commandIds: freshControls.reduce(
      (total, control) => total + (Array.isArray(control?.commandIds) ? control.commandIds.length : 0),
      0,
    ),
    sections: freshSections.length,
  };
}

async function verifyStored(client, expectedCount) {
  const result = await client.query(`
    select count(*)::int as total,
           count(*) filter (
             where coalesce(jsonb_array_length(
               v.compiled_payload->'manifest'->'runtime'->'commandPanel'->'capabilities'->'operationalControls'
             ), 0) > 0
           )::int as with_controls,
           count(*) filter (
             where v.payload_version is distinct from c.compiled_payload_version
                or c.compiled_config_revision is distinct from c.config_revision
           )::int as stamp_mismatch
      from public.verses v
      join public.verse_configs c
        on c.verse_id = v.verse_id and c.config_authority = 'canonical'
      where v.status = 'active' and v.is_predefined = false
  `);
  const row = result.rows[0];
  if (Number(row.total) !== expectedCount
      || Number(row.with_controls) !== expectedCount
      || Number(row.stamp_mismatch) !== 0) {
    throw new RefreshAbort(`post-write verification failed: total=${row.total} withControls=${row.with_controls} stampMismatch=${row.stamp_mismatch}`);
  }
  return {
    total: Number(row.total),
    withControls: Number(row.with_controls),
    stampMismatch: Number(row.stamp_mismatch),
  };
}

async function applyCandidates(client, candidates) {
  const changing = candidates.filter((candidate) => candidate.changed);
  await client.query("begin isolation level serializable");
  try {
    await client.query("set local lock_timeout = '10s'");
    await client.query("set local statement_timeout = '60s'");
    const lockedRows = await readTargets(client, { lock: true });
    if (lockedRows.length !== candidates.length) {
      throw new RefreshAbort("active canonical target set changed after preflight");
    }
    const lockedById = new Map(lockedRows.map((row) => [Number(row.verse_id), row]));

    for (const candidate of candidates) {
      const locked = lockedById.get(candidate.verseId);
      if (!locked
          || Number(locked.payload_version) !== candidate.payloadVersion
          || Number(locked.config_revision) !== candidate.configRevision
          || locked.config_hash !== candidate.configHash
          || digest(locked.compiled_payload) !== candidate.beforeDigest) {
        throw new RefreshAbort("a target changed concurrently after preflight");
      }
    }

    for (const candidate of changing) {
      const nextVersion = candidate.payloadVersion + 1;
      const verseWrite = await client.query(`
        update public.verses
           set compiled_payload = $2::jsonb,
               payload_version = $3
         where verse_id = $1
           and status = 'active'
           and payload_version = $4
           and compiled_payload = $5::jsonb
         returning verse_id
      `, [candidate.verseId, candidate.payload, nextVersion, candidate.payloadVersion, lockedById.get(candidate.verseId).compiled_payload]);
      if (verseWrite.rowCount !== 1) throw new RefreshAbort("Verse projection compare-and-set failed");

      const configWrite = await client.query(`
        update public.verse_configs
           set compiled_payload_version = $2
         where verse_id = $1
           and config_authority = 'canonical'
           and config_revision = $3
           and config_hash = $4
           and compiled_payload_version = $5
         returning verse_id
      `, [candidate.verseId, nextVersion, candidate.configRevision, candidate.configHash, candidate.payloadVersion]);
      if (configWrite.rowCount !== 1) throw new RefreshAbort("Config projection-stamp compare-and-set failed");
    }

    const verification = await verifyStored(client, candidates.length);
    await client.query("commit");
    return { changed: changing.length, verification };
  } catch (error) {
    try { await client.query("rollback"); } catch { /* preserve the original failure */ }
    throw error;
  }
}

async function main() {
  if (!process.env.DATABASE_URL) throw new RefreshAbort("DATABASE_URL is required");
  if (!["plan", "apply"].includes(mode)) throw new RefreshAbort("usage: refreshActiveCommandPanelManifests.mjs <plan|apply> [--yes]");
  if (mode === "apply" && !confirmed) throw new RefreshAbort("apply requires --yes");

  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    await client.query("begin transaction read only");
    const rows = await readTargets(client);
    const candidates = rows.map(buildCandidate);
    await client.query("rollback");
    const summary = summarize(candidates);
    logger.info({ mode, summary }, "Command Panel manifest refresh preflight complete");

    if (mode === "plan") {
      process.stdout.write(`${JSON.stringify({ mode, summary }, null, 2)}\n`);
      return;
    }

    const outcome = await applyCandidates(client, candidates);
    const postCommit = await verifyStored(client, candidates.length);
    const finalSummary = { ...summary, changed: outcome.changed, verification: postCommit };
    logger.info({ mode, summary: finalSummary }, "Command Panel manifest refresh committed");
    process.stdout.write(`${JSON.stringify({ mode, summary: finalSummary }, null, 2)}\n`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  logger.error({ err: error }, "Command Panel manifest refresh failed");
  const aborted = error instanceof RefreshAbort ? error.message : `unexpected error${error?.code ? ` (${error.code})` : ""}; nothing was committed unless the summary was printed`;
  process.stderr.write(`${JSON.stringify({ mode, aborted })}\n`);
  process.exitCode = 1;
});
