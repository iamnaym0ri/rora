// SELF-VERSE REBUILD — PHASE 10B-A2 Task 7
// Owner: self-verse-only (operational repair script)
// Policy: Walk every non-predefined verse row, recompile the manifest
//   from the row's `builder_config` through the current template
//   compiler, and persist the refreshed `compiled_payload` so legacy
//   self-verse rows pick up: instance-aware `payload.id`, the new
//   `manifest.runtime.regionPolicy`, the expanded behavior catalog
//   (board.ordering / community.conversationPosture / etc.), and any
//   archetype/style hints introduced after the row was originally
//   compiled.
//
// Usage:
//   node backend-logic/scripts/recompileSelfVerseManifests.js [--dry] [--limit=N] [--verseId=ID]
//
//   --dry           Print intended changes without writing
//   --limit=N       Stop after processing N rows (default: 5000)
//   --verseId=ID    Only recompile this verse row
//
// Exit codes: 0 = success (with summary); 1 = at least one row failed
//   compile/validate. Failures are reported per row and do not abort
//   the whole pass — Codex / next assistant can use the printed list
//   as the "true blocker" payload required by Gate A2.17.

import { createRequire } from "module";
import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";

const require = createRequire(import.meta.url);
const { compileVersePayload, validateCompiledPayload } = require("../verseArch/templateCompiler/index.cjs");

function parseArgs(argv) {
  const out = { dry: false, limit: 5000, verseId: null };
  for (const arg of argv.slice(2)) {
    if (arg === "--dry") out.dry = true;
    else if (arg.startsWith("--limit=")) {
      const n = Number(arg.slice("--limit=".length));
      if (Number.isFinite(n) && n > 0) out.limit = n;
    } else if (arg.startsWith("--verseId=")) {
      const n = Number(arg.slice("--verseId=".length));
      if (Number.isFinite(n) && n > 0) out.verseId = n;
    }
  }
  return out;
}

async function fetchTargetRows({ verseId, limit }) {
  let query = supabase
    .from("verses")
    .select("verse_id, slug, template_key, is_predefined, builder_config, compiled_payload, payload_version, status")
    .eq("is_predefined", false)
    .neq("status", "deleted")
    .order("verse_id", { ascending: true })
    .limit(limit);
  if (verseId != null) query = query.eq("verse_id", verseId);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

function tryRecompile(row) {
  const builder = row.builder_config && typeof row.builder_config === "object" ? row.builder_config : {};
  const compiled = compileVersePayload(row.template_key, builder, {
    verseId: row.verse_id,
    previewMode: false,
  });
  if (!compiled?.valid) {
    return { ok: false, stage: "compile", errors: compiled?.errors || ["unknown compile error"] };
  }
  const validated = validateCompiledPayload(row.template_key, compiled.payload);
  if (!validated?.valid) {
    return { ok: false, stage: "validate", errors: validated?.errors || ["unknown validation error"] };
  }
  return { ok: true, payload: validated.payload };
}

async function persist(verseId, payload, payloadVersion) {
  const { error } = await supabase
    .from("verses")
    .update({
      compiled_payload: payload,
      payload_version: Number(payloadVersion || 0) + 1,
    })
    .eq("verse_id", verseId);
  if (error) throw error;
}

async function main() {
  const args = parseArgs(process.argv);
  const rows = await fetchTargetRows(args);
  const summary = { processed: 0, refreshed: 0, unchanged: 0, failed: [], skipped: 0 };

  for (const row of rows) {
    summary.processed += 1;
    if (!row.template_key) {
      summary.skipped += 1;
      continue;
    }
    const result = tryRecompile(row);
    if (!result.ok) {
      summary.failed.push({
        verseId: row.verse_id,
        slug: row.slug,
        templateKey: row.template_key,
        stage: result.stage,
        errors: result.errors,
      });
      continue;
    }
    const before = JSON.stringify(row.compiled_payload || null);
    const after = JSON.stringify(result.payload);
    if (before === after) {
      summary.unchanged += 1;
      continue;
    }
    if (args.dry) {
      summary.refreshed += 1;
      logger.info({
        verseId: row.verse_id,
        slug: row.slug,
        templateKey: row.template_key,
        dry: true,
      }, "Would refresh compiled_payload");
      continue;
    }
    try {
      await persist(row.verse_id, result.payload, row.payload_version);
      summary.refreshed += 1;
      logger.info({
        verseId: row.verse_id,
        slug: row.slug,
        templateKey: row.template_key,
      }, "Refreshed compiled_payload");
    } catch (err) {
      summary.failed.push({
        verseId: row.verse_id,
        slug: row.slug,
        stage: "persist",
        errors: [err?.message || "persist failed"],
      });
    }
  }

  logger.info({ summary }, "recompileSelfVerseManifests finished");
  // Surface a human-readable summary on stdout so an operator running
  // this manually sees the counts immediately, without needing the log
  // sink configured.
  process.stdout.write(`\nSummary:\n  processed=${summary.processed}\n  refreshed=${summary.refreshed}\n  unchanged=${summary.unchanged}\n  skipped=${summary.skipped}\n  failed=${summary.failed.length}\n`);
  if (summary.failed.length) {
    process.stdout.write(`\nFailed rows:\n${JSON.stringify(summary.failed, null, 2)}\n`);
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  logger.error({ err }, "recompileSelfVerseManifests crashed");
  process.exit(1);
});
