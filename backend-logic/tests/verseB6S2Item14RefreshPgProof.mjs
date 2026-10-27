// VERSE-B6S2 CP-10 readiness (turn 32): owner release item 14 (#134 D3) run for
// real on a disposable database.
//
// `scripts/refreshActiveCommandPanelManifests.mjs` is the release step that
// carries the CP-04 and CP-07 declarations (and the current Setup labels) to
// EXISTING Verses after the API deploy. Until now it was proven only by
// compile-level checks. Here the REAL script runs, as a child process, against
// an embedded PostgreSQL carrying the production Config Core chain
// (support/configCoreEphemeralPg.mjs), with Verses whose stored projections
// were compiled by R 9a2ca7cc's own compiler: exactly the state production is in.
//
//   K1 seed: three canonical Verses (Reader, Showcase, Channel Hub) whose stored
//      payloads are R-compiled; a predefined and an archived Verse sit beside them.
//   K2 `plan` is read-only: it reports 3 targets, 3 to refresh, and writes nothing.
//   K3 `apply` without `--yes` is refused and writes nothing.
//   K4 `apply --yes` commits: 3 changed; each stored payload now carries the R2
//      panel (Reader comms:invite, Showcase wall-identity, Hub without autoFocus)
//      and current firstRunTasks; every other path is unchanged; payload_version
//      and compiled_payload_version moved together by one; predefined and
//      archived Verses are untouched.
//   K5 `plan` again reports 0 to refresh (idempotent).
//   K6 the refresh rewrites nothing else: beside a stale Verse, a stored value
//      outside the two paths is kept as it is (only the stale Verse changes).
//   K7 all-or-none: one Verse whose version stamps disagree aborts the whole run
//      in preflight; nothing is written, not even the stale Verse beside it.
//
// The child gets DATABASE_URL = the disposable database (sslmode=disable) and
// DOTENV_CONFIG_PATH=/nonexistent, so no .env is read. Nothing else is touched.
//
// Run: LD_LIBRARY_PATH=/tmp/b6-pglib node tests/verseB6S2Item14RefreshPgProof.mjs
//      (R's Config Core projection is read from a git archive of 9a2ca7cc; see RTREE below)

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pgproof-not-a-real-key";
process.env.VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED = "1";
delete process.env.VARIANT_REALTIME_INVALIDATION_ENABLED;
delete process.env.VARIANT_PHASE3_MAINTENANCE_ENABLED;

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";
import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, "..");
const repo = path.resolve(backend, "..");
const { supabase } = await import("../shared/db.js");
const { configCoreModel } = await import("../verseArch/configCore/configCoreModel.js");
const { configCoreService } = await import("../verseArch/configCore/configCoreService.js");
const { canonicalizeVerse } = await import("../verseArch/configCore/canonicalizeVerse.js");
const { semanticDiffPaths } = await import("../verseArch/configCore/shadowParity.js");
const now = await import("../verseArch/templateCompiler/index.cjs");
const nowProjection = await import("../verseArch/configCore/runtimeProjection.js");
const nowTranslator = await import("../verseArch/configCore/legacyTranslator.js");

// R's own Config Core projection (compiler + translator), from a git archive of
// R 9a2ca7cc (read-only, scratch): the code that wrote today's stored payloads.
const RTREE = fs.mkdtempSync(path.join(os.tmpdir(), "item14-r-"));
execFileSync("bash", ["-c", `git -C '${repo}' archive 9a2ca7cc backend-logic/package.json backend-logic/verseArch | tar -x -C '${RTREE}'`]);
const rProjection = await import(pathToFileURL(path.join(RTREE, "backend-logic/verseArch/configCore/runtimeProjection.js")).href);
const rTranslator = await import(pathToFileURL(path.join(RTREE, "backend-logic/verseArch/configCore/legacyTranslator.js")).href);
const project = (impl, translator, config, verseId) => impl.compilePersistedProjection({ templateKey: "aesthetic_club", compilerInput: translator.canonicalToCompilerInput(config), verseId });

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const OWNER = 7;
const SEEDS = [[91, "editorial_journal", "reader"], [92, "gallery_showcase", "showcase_wall"], [93, "chat_community", "channel_hub"]];
const ALLOWED = ["/manifest/runtime/commandPanel", "/manifest/recipe/firstRunTasks"];
const builderFor = (archetype, recipe, verseId) => {
  const r = now.resolveRecipeSelection({ archetype, recipe }).resolved;
  return { tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" }, name: `Verse ${verseId}`, slug: `verse-${verseId}`,
    archetype: r.archetype, recipe: r.recipe, variant: r.variant, mode: r.mode, recipeStarter: r.starter };
};
const caps = (p) => p?.manifest?.runtime?.commandPanel?.capabilities || {};

const harness = await startConfigCorePg({ applyPhase3: true });
const client = harness.admin;
const url = `postgres://postgres:postgres@localhost:${harness.port}/vl_configcore?sslmode=disable`;
const runScript = (...args) => spawnSync(process.execPath, [path.join(backend, "scripts/refreshActiveCommandPanelManifests.mjs"), ...args], {
  cwd: backend, encoding: "utf8",
  env: { PATH: process.env.PATH, LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH || "", DATABASE_URL: url, DOTENV_CONFIG_PATH: "/nonexistent/item14.env",
    SUPABASE_URL: "http://127.0.0.1:9", SUPABASE_SERVICE_ROLE_KEY: "pgproof-not-a-real-key", LOG_LEVEL: "error" },
});
// On failure the script prints {"mode","aborted"} on stderr (its own refusal text).
const abortedOf = (r) => { const line = r.stderr.split("\n").reverse().find((l) => l.startsWith('{"mode"')); try { return JSON.parse(line).aborted; } catch { return null; } };
const parseOut = (r) => { try { return JSON.parse(r.stdout.slice(r.stdout.indexOf("{"))); } catch { return null; } };
const rows = async () => (await client.query(`SELECT v.verse_id, v.status, v.is_predefined, v.payload_version, v.compiled_payload, c.compiled_payload_version, c.config_revision, c.config
  FROM verses v LEFT JOIN verse_configs c ON c.verse_id = v.verse_id AND c.config_authority = 'canonical' ORDER BY v.verse_id`)).rows;

let rest = null;
try {
  await client.query(`ALTER TABLE verses ADD COLUMN IF NOT EXISTS governance jsonb, ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(), ADD COLUMN IF NOT EXISTS updated_at timestamptz;
    CREATE TABLE IF NOT EXISTS verse_owner_audit_events (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, actor_user_id bigint, actor_subaccount_id bigint,
      action_type text NOT NULL, target_type text, target_id text, summary text, before_state jsonb, after_state jsonb, impact jsonb,
      metadata jsonb NOT NULL DEFAULT '{}', trace_id text, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS verse_chat_rooms (id bigserial PRIMARY KEY, verse_id bigint, name text, status text DEFAULT 'active', recipe_origin_key text, recipe_origin_kind text);
    CREATE TABLE IF NOT EXISTS verse_chat_channels (id bigserial PRIMARY KEY, verse_id bigint, room_id bigint, slug text, status text DEFAULT 'active', recipe_origin_key text, recipe_origin_kind text);`);
  rest = new pg.Client({ ...harness.connConfig,
    types: { getTypeParser: (oid, format) => (oid === 20 ? Number : oid === 1184 ? (v) => new Date(v).toISOString() : pg.types.getTypeParser(oid, format)) } });
  await rest.connect();
  const db = createPgRestSubset(rest, { log: [] });
  supabase.from = (table) => db.from(table);
  supabase.rpc = (name, args) => db.rpc(name, args);

  // K1 — canonical Verses through the production cutover, then their stored
  // projection set to R's compile of the same builder (the pre-R2 state).
  const seeded = [];
  for (const [verseId, archetype, recipe] of SEEDS) {
    const builder = builderFor(archetype, recipe, verseId);
    const compiled = now.validateCompiledPayload("aesthetic_club", now.compileVersePayload("aesthetic_club", builder, { verseId }).payload).payload;
    await client.query(`INSERT INTO verses (verse_id, owner_user_id, slug, template_key, status, visibility, builder_config, compiled_payload, payload_version)
      VALUES ($1, $2, $3, 'aesthetic_club', 'active', 'public', $4::jsonb, $5::jsonb, 1)`, [verseId, OWNER, builder.slug, JSON.stringify(builder), JSON.stringify(compiled)]);
    await client.query(`INSERT INTO verse_recipe_instances (verse_id, archetype_key, recipe_key, variant_key, mode_key, starter_key, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'active')`, [verseId, builder.archetype, builder.recipe, builder.variant, builder.mode, builder.recipeStarter]);
    const result = await canonicalizeVerse({ service: configCoreService, model: configCoreModel, verseId, actorId: OWNER });
    const { rows: [cfg] } = await client.query("SELECT config FROM verse_configs WHERE verse_id = $1 AND config_authority = 'canonical'", [verseId]);
    const rPayload = project(rProjection, rTranslator, cfg.config, verseId);
    await client.query("UPDATE verses SET compiled_payload = $2::jsonb WHERE verse_id = $1", [verseId, JSON.stringify(rPayload)]);
    seeded.push({ verseId, recipe, result: result?.result || result?.reason || null });
  }
  // Out of scope: a predefined Verse and an archived canonical-looking one.
  await client.query(`INSERT INTO verses (verse_id, owner_user_id, slug, is_predefined, status, compiled_payload, payload_version) VALUES (94, NULL, 'predef', true, 'active', '{"manifest":{}}', 1),
    (95, 7, 'gone', false, 'archived', '{"manifest":{}}', 1)`);
  const before = await rows();
  const canonicalCount = before.filter((r) => r.config_revision != null && r.status === "active" && !r.is_predefined).length;
  check("K1 seed: three canonical Verses with R-compiled stored payloads; a predefined and an archived Verse beside them", canonicalCount === 3,
    JSON.stringify({ seeded, canonicalCount }));

  // K2 — plan is read-only.
  const plan = runScript("plan");
  const planOut = parseOut(plan);
  const afterPlan = await rows();
  check("K2 `plan` reports 3 targets and 3 to refresh, and writes nothing", plan.status === 0 && planOut?.summary?.targetCount === 3
    && planOut?.summary?.refreshCount === 3 && JSON.stringify(afterPlan) === JSON.stringify(before),
    JSON.stringify({ exit: plan.status, summary: planOut?.summary, err: plan.stderr.slice(-300) }));

  // K3 — apply needs --yes.
  const noYes = runScript("apply");
  check("K3 `apply` without --yes is refused (exit 1) with its reason, and writes nothing", noYes.status === 1 && abortedOf(noYes) === "apply requires --yes"
    && JSON.stringify(await rows()) === JSON.stringify(before), JSON.stringify({ exit: noYes.status, aborted: abortedOf(noYes) }));

  // K4 — apply --yes.
  const apply = runScript("apply", "--yes");
  const applyOut = parseOut(apply);
  const after = await rows();
  const byId = (list) => Object.fromEntries(list.map((r) => [r.verse_id, r]));
  const b = byId(before), a = byId(after);
  const fresh = Object.fromEntries(SEEDS.map(([verseId]) => [verseId, project(nowProjection, nowTranslator, a[verseId].config, verseId)]));
  const perVerse = SEEDS.map(([verseId, , recipe]) => {
    const diff = semanticDiffPaths(b[verseId].compiled_payload, a[verseId].compiled_payload);
    return { verseId, recipe, diff: diff.length, outside: diff.filter((p) => !ALLOWED.some((x) => p.startsWith(x))).length,
      panelIsFresh: semanticDiffPaths(a[verseId].compiled_payload.manifest.runtime.commandPanel, fresh[verseId].manifest.runtime.commandPanel).length === 0
        && semanticDiffPaths(a[verseId].compiled_payload.manifest.recipe?.firstRunTasks ?? null, fresh[verseId].manifest.recipe?.firstRunTasks ?? null).length === 0,
      versions: [b[verseId].payload_version, a[verseId].payload_version, a[verseId].compiled_payload_version] };
  });
  const controlKeys = (id) => (caps(a[id].compiled_payload).operationalControls || []).map((c) => c.key);
  const accessIds = (id) => (caps(a[id].compiled_payload).operationalControls || []).find((c) => c.key === "access")?.commandIds || [];
  const autoFocus = JSON.stringify(a[93].compiled_payload).match(/"autoFocus":true/g)?.length || 0;
  check("K4 `apply --yes` commits 3 changes; each stored panel equals the R2 compile; nothing outside the two paths moved; both version stamps +1 together",
    apply.status === 0 && applyOut?.summary?.changed === 3 && perVerse.every((v) => v.outside === 0 && v.diff > 0 && v.panelIsFresh
      && v.versions[1] === v.versions[0] + 1 && v.versions[2] === v.versions[1]),
    JSON.stringify({ exit: apply.status, changed: applyOut?.summary?.changed, perVerse, err: apply.stderr.slice(-300) }));
  check("K4 the refreshed declarations: Reader has comms:invite in access; Showcase has wall-identity, works and materials; the Hub forms have no autoFocus",
    accessIds(91).includes("comms:invite") && ["wall-identity", "works", "materials"].every((k) => controlKeys(92).includes(k)) && autoFocus === 0,
    JSON.stringify({ readerAccess: accessIds(91), showcase: controlKeys(92), hubAutoFocus: autoFocus }));
  check("K4 the predefined and archived Verses are untouched", JSON.stringify(a[94]) === JSON.stringify(b[94]) && JSON.stringify(a[95]) === JSON.stringify(b[95]));

  // K5 — idempotent.
  const again = parseOut(runScript("plan"));
  check("K5 `plan` again: 3 targets, 0 to refresh", again?.summary?.targetCount === 3 && again?.summary?.refreshCount === 0, JSON.stringify(again?.summary));

  // K6 — the refresh rewrites nothing else, even a stored value today's compiler
  // would not produce: one Verse is stale again (R panel) and another carries a
  // value outside the two paths. Only the stale one changes; the other value stays.
  // (The script's escape guard compares the stored payload with its own patch,
  // and the R2 validator rewrites nothing outside the two paths, so a stored
  // drift is carried, never reverted. The guard stays as a defence.)
  await client.query("UPDATE verses SET compiled_payload = $2::jsonb WHERE verse_id = $1", [91, JSON.stringify(project(rProjection, rTranslator, a[91].config, 91))]);
  const drifted = structuredClone(a[92].compiled_payload);
  drifted.manifest.item14Drift = "outside the allowed paths";
  await client.query("UPDATE verses SET compiled_payload = $2::jsonb WHERE verse_id = $1", [92, JSON.stringify(drifted)]);
  const beforeDrift = byId(await rows());
  const driftRun = runScript("apply", "--yes");
  const driftOut = parseOut(driftRun);
  const afterDrift = byId(await rows());
  check("K6 a stale Verse beside a stored value outside the two paths: only the stale one changes (1); the other value is kept, its row untouched",
    driftRun.status === 0 && driftOut?.summary?.changed === 1 && afterDrift[91].payload_version === beforeDrift[91].payload_version + 1
      && JSON.stringify(afterDrift[92]) === JSON.stringify(beforeDrift[92]) && afterDrift[92].compiled_payload.manifest.item14Drift === "outside the allowed paths",
    JSON.stringify({ exit: driftRun.status, changed: driftOut?.summary?.changed, reader: [beforeDrift[91].payload_version, afterDrift[91].payload_version] }));

  // K7 — all-or-none: the Reader is stale again and the Hub's two version
  // stamps disagree; the preflight aborts and nothing is written to any Verse.
  await client.query("UPDATE verses SET compiled_payload = $2::jsonb WHERE verse_id = $1", [91, JSON.stringify(project(rProjection, rTranslator, afterDrift[91].config, 91))]);
  await client.query("UPDATE verses SET payload_version = payload_version + 5 WHERE verse_id = 93");
  const beforeAbort = await rows();
  const abort = runScript("apply", "--yes");
  check("K7 one Verse with disagreeing version stamps aborts the whole run (exit 1) before any write, naming the reason; the stale Reader is NOT refreshed either",
    abort.status === 1 && JSON.stringify(await rows()) === JSON.stringify(beforeAbort)
      && abortedOf(abort) === "canonical projection version stamps disagree" && !/"changed"/.test(abort.stdout),
    JSON.stringify({ exit: abort.status, aborted: abortedOf(abort) }));
} catch (err) {
  check("proof ran to completion", false, err?.stack || String(err));
} finally {
  await rest?.end().catch(() => {});
  await harness.admin.end().catch(() => {});
  await harness.stop?.().catch?.(() => {});
  fs.rmSync(RTREE, { recursive: true, force: true });
}

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.label}${r.detail ? `  [${r.detail}]` : ""}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\nItem-14 refresh (real script, disposable PG): ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
