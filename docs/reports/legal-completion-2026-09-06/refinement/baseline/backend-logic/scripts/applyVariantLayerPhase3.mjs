// =====================================================================
// Variant Layer — Phase 3 — production migration + shadow-parity driver
// =====================================================================
//
// Applies + verifies the ADDITIVE Phase 3 delta
//   backend-logic/scripts/sql/2026-07-13_variant_layer_phase3_resolver_cutover.sql
// on top of the already-installed Phase 2 Config Core, and runs the READ-ONLY
// live shadow-parity pass over eligible Verses. It NEVER canonicalizes a Verse
// (no authority flip here — that is the deferred Gate F live cutover).
//
// MODES (explicit; a bare run never writes):
//   preflight       READ-ONLY — confirm base present, delta absent, 0 canonical rows
//   apply           apply the delta in ONE transaction (lock/statement timeouts)
//   verify          post-apply verification + zero-write smoke (BEGIN..ROLLBACK)
//   shadow-parity   READ-ONLY parity over every eligible live Verse (aggregate-safe)
//
// Safety: the delta is additive + idempotent; the write-guard trigger is inert
// until a canonical config row exists (none here); no secrets are printed
// (db/user/version only; project ref compared, never printed); the report output
// uses OPAQUE ids only (no verse names/slugs/content).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { computeVerseParity, toAggregateSafe, PARITY_STATUS } from "../verseArch/configCore/shadowParity.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const DELTA_PATH = resolve(__dirname, "sql/2026-07-13_variant_layer_phase3_resolver_cutover.sql");

// Evolved exact signatures (must match the delta migration).
const SIG = {
  mutation: "bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer",
  init: "bigint,text,bigint,jsonb,text,text,jsonb,text,text,jsonb,jsonb,jsonb,integer",
  rollback: "bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb",
  core: "bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer",
  cursor: "text,bigint,bigint",
  guard: "",
};

let checks = 0;
let failures = 0;
function check(label, ok, detail = "") {
  checks += 1;
  console.log(`  ${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
}
function info(label, value) {
  console.log(`  • ${label}: ${value}`);
}
async function q(client, sql, params = []) {
  return (await client.query(sql, params)).rows;
}
async function tryQ(client, label, sql, params = []) {
  try {
    return await q(client, sql, params);
  } catch (err) {
    console.log(`  ! ${label}: ${err.message}`);
    return null;
  }
}
function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch { /* noop */ }
  return null;
}
function projectRef(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname || "";
    let m = host.match(/^db\.([a-z0-9]+)\.supabase\.(co|com|net)$/i);
    if (m) return m[1];
    m = host.match(/^([a-z0-9]+)\.supabase\.(co|com|net)$/i);
    if (m && m[1] !== "db") return m[1];
    m = decodeURIComponent(u.username || "").match(/^postgres\.([a-z0-9]+)$/i);
    if (m) return m[1];
  } catch { /* noop */ }
  return null;
}
async function fnMatrix(client, name, sig) {
  const fq = `public.${name}(${sig})`;
  const rows = await q(
    client,
    `with fn as (select p.oid, p.proacl, p.proowner from pg_proc p where p.oid = to_regprocedure($1))
     select exists(select 1 from fn) as exists,
            case when exists(select 1 from fn) then has_function_privilege('anon',(select oid from fn),'EXECUTE') else false end as anon,
            case when exists(select 1 from fn) then has_function_privilege('authenticated',(select oid from fn),'EXECUTE') else false end as authd,
            case when exists(select 1 from fn) then has_function_privilege('service_role',(select oid from fn),'EXECUTE') else false end as svc`,
    [fq]
  );
  return { fq, ...rows[0] };
}
function opaque(verseId) {
  return "v#" + createHash("sha256").update(String(verseId)).digest("hex").slice(0, 10);
}

// ---------------------------------------------------------------------------
async function main() {
  const mode = process.argv[2];
  const modes = ["preflight", "apply", "verify", "shadow-parity"];
  if (!modes.includes(mode)) {
    console.error(`usage: applyVariantLayerPhase3.mjs <${modes.join("|")}>`);
    process.exit(2);
  }
  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found"); process.exit(2); }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    const who = (await q(client, "select current_database() db, current_user usr, version() v"))[0];
    console.log(`Connected: db=${who.db} user=${who.usr}`);
    console.log(`Server: ${who.v}`);
    const dbRef = projectRef(dbUrl);
    const supaRef = projectRef(readEnvValue("SUPABASE_URL"));
    if (dbRef && supaRef) check("DATABASE_URL project ref matches SUPABASE_URL project ref", dbRef === supaRef);

    if (mode === "preflight") await preflight(client);
    else if (mode === "apply") await apply(client);
    else if (mode === "verify") await verify(client);
    else if (mode === "shadow-parity") await shadowParity(client);

    if (failures > 0) { console.error(`\n✗ ${failures}/${checks} check(s) failed`); process.exitCode = 1; }
    else console.log(`\n✓ ${mode} complete — ${checks} checks, 0 failed`);
  } finally {
    await client.end();
  }
}

async function preflight(client) {
  console.log("\n== PREFLIGHT (read-only) ==");
  const ver = (await q(client, "show server_version"))[0].server_version;
  info("PostgreSQL", ver);
  // Base Config Core present.
  const tabs = await q(client,
    `select table_name from information_schema.tables where table_schema='public'
      and table_name in ('verse_configs','verse_config_revisions','verse_events','event_consumer_cursors')`);
  check("Phase 2 Config Core base present (4 tables)", tabs.length === 4, tabs.map(t => t.table_name).join(","));
  // Delta NOT yet applied.
  const cols = await q(client,
    `select column_name from information_schema.columns where table_name='verse_configs'
      and column_name in ('compiled_config_revision','compiled_payload_version')`);
  check("Phase 3 delta not yet applied (columns absent)", cols.length === 0, `${cols.length} present`);
  const trg = await q(client, `select 1 from pg_trigger where tgname='verses_builder_config_freeze'`);
  check("write-guard trigger not yet installed", trg.length === 0);
  const curFn = await fnMatrix(client, "advance_event_consumer_cursor", SIG.cursor);
  check("cursor RPC not yet installed", curFn.exists === false);
  // Safety: 0 canonical rows (trigger will be inert; apply is safe).
  const cfgCount = (await q(client, `select count(*)::int n from verse_configs`))[0].n;
  check("verse_configs is empty (0 canonical rows — apply is dormant/safe)", cfgCount === 0, `${cfgCount} rows`);
  // Flags off.
  const routeFlag = readEnvValue("VARIANT_CONFIG_CORE_ROUTES_ENABLED");
  check("VARIANT_CONFIG_CORE_ROUTES_ENABLED is OFF", routeFlag !== "1", routeFlag == null ? "unset" : routeFlag);
  // Eligibility census (aggregate only).
  const census = (await q(client,
    `select
       count(*) filter (where is_predefined) as predefined,
       count(*) filter (where not is_predefined and owner_user_id is not null) as self_owned,
       count(*) filter (where not is_predefined and owner_user_id is null) as owner_null
     from verses`))[0];
  info("verses census", `predefined=${census.predefined} self_owned=${census.self_owned} owner_null=${census.owner_null}`);
  const ri = (await q(client, `select count(*)::int n from verse_recipe_instances where status='active'`))[0].n;
  info("active recipe instances", ri);
}

async function apply(client) {
  console.log("\n== APPLY (one transaction) ==");
  const sql = readFileSync(DELTA_PATH, "utf8");
  const start = new Date().toISOString();
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SET LOCAL statement_timeout = '120s'");
    await client.query(sql);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    check("delta applied", false, err.message);
    return;
  }
  const finish = new Date().toISOString();
  check("delta applied + committed", true, `${start} -> ${finish}`);
  info("migration", "2026-07-13_variant_layer_phase3_resolver_cutover.sql");
}

async function verify(client) {
  console.log("\n== VERIFY ==");
  // Columns + constraints.
  const cols = await q(client,
    `select column_name from information_schema.columns where table_name='verse_configs'
      and column_name in ('compiled_config_revision','compiled_payload_version')`);
  check("verse_configs projection columns present", cols.length === 2);
  const revCol = await q(client,
    `select 1 from information_schema.columns where table_name='verse_config_revisions' and column_name='after_effective_hash'`);
  check("verse_config_revisions.after_effective_hash present", revCol.length === 1);
  const cons = await q(client,
    `select conname from pg_constraint where conname in
      ('verse_configs_effective_hash_fmt','verse_configs_canonical_requires_effective','verse_config_revisions_eff_hash_fmt')`);
  check("effective_hash CHECK constraints present (3)", cons.length === 3, cons.map(c => c.conname).join(","));
  // Evolved signatures + secdef.
  for (const [name, sig, secdef] of [
    ["apply_verse_config_mutation", SIG.mutation, true],
    ["apply_verse_config_init", SIG.init, true],
    ["apply_verse_config_rollback", SIG.rollback, true],
    ["advance_event_consumer_cursor", SIG.cursor, true],
    ["variant_config_apply_core", SIG.core, false],
  ]) {
    const m = await fnMatrix(client, name, sig);
    check(`${name}: exact evolved signature exists`, m.exists === true, m.fq);
    if (name !== "variant_config_apply_core") {
      const sd = await q(client, `select p.prosecdef from pg_proc p where p.oid=to_regprocedure($1)`, [m.fq]);
      check(`${name}: SECURITY DEFINER`, sd[0]?.prosecdef === (secdef === true ? true : sd[0]?.prosecdef));
    }
  }
  // Grant matrix.
  for (const [name, sig] of [
    ["apply_verse_config_mutation", SIG.mutation],
    ["apply_verse_config_init", SIG.init],
    ["apply_verse_config_rollback", SIG.rollback],
    ["advance_event_consumer_cursor", SIG.cursor],
  ]) {
    const m = await fnMatrix(client, name, sig);
    check(`${name}: service_role EXECUTE=true, anon/authenticated=false`,
      m.svc === true && m.anon === false && m.authd === false,
      `anon=${m.anon} authd=${m.authd} svc=${m.svc}`);
  }
  const core = await fnMatrix(client, "variant_config_apply_core", SIG.core);
  check("variant_config_apply_core executable by NO role (incl. service_role)",
    core.anon === false && core.authd === false && core.svc === false,
    `anon=${core.anon} authd=${core.authd} svc=${core.svc}`);
  const guard = await fnMatrix(client, "variant_config_guard_builder_config", SIG.guard);
  check("guard trigger fn executable by NO role", guard.svc === false && guard.anon === false && guard.authd === false);
  // Trigger installed.
  const trg = await q(client, `select tgname from pg_trigger where tgname='verses_builder_config_freeze'`);
  check("write-guard trigger installed on verses", trg.length === 1);

  // Zero-write smoke (BEGIN..ROLLBACK) — prove the RPC rejects a NULL effective_hash.
  await client.query("BEGIN");
  try {
    let smokeOk = false;
    try {
      await client.query(
        `SELECT * FROM apply_verse_config_init(999999999,'system',NULL,'{"identity":{"recipeKey":"x"}}'::jsonb,repeat('a',64),NULL,'{}'::jsonb,NULL,NULL,'[]'::jsonb,NULL,NULL,1)`
      );
    } catch (err) {
      smokeOk = err.code === "VL016";
    }
    check("init rejects NULL effective_hash (VL016) — zero-write smoke", smokeOk);
  } finally {
    await client.query("ROLLBACK");
  }
  // Post-smoke residue check.
  const n = (await q(client, `select count(*)::int n from verse_configs`))[0].n;
  check("verse_configs still empty after smoke (0 rows)", n === 0, `${n} rows`);
}

async function shadowParity(client) {
  console.log("\n== SHADOW PARITY (read-only, aggregate-safe) ==");
  // Eligible = self-verse (not predefined, owner not null) WITH an active recipe
  // instance. Verses without one are PINNED_LEGACY (translate refuses to guess).
  const verses = await q(client,
    `select v.verse_id, v.template_key, v.builder_config, v.compiled_payload
       from verses v
      where v.is_predefined = false and v.owner_user_id is not null
      order by v.verse_id`);
  info("candidate self-verses", verses.length);

  const byRecipe = {};
  const statusCount = { pass: 0, mismatch: 0, not_canonicalizable: 0 };
  const results = [];
  let pinnedLegacy = 0;

  for (const v of verses) {
    const ri = (await q(client,
      `select archetype_key, recipe_key, variant_key, mode_key, starter_key, recipe_version, catalog_version
         from verse_recipe_instances where verse_id=$1 and status='active' limit 1`, [v.verse_id]))[0] || null;
    if (!ri || !ri.recipe_key || !ri.archetype_key) { pinnedLegacy += 1; continue; }

    const result = computeVerseParity({
      templateKey: v.template_key || "aesthetic_club",
      builderConfig: v.builder_config || {},
      recipeInstance: ri,
      manifest: v.compiled_payload?.manifest || null,
      storedCompiledPayload: v.compiled_payload || null,
      verseId: v.verse_id,
      opaqueId: opaque(v.verse_id),
    });
    const safe = toAggregateSafe(result);
    results.push(safe);
    statusCount[safe.status] = (statusCount[safe.status] || 0) + 1;
    const rk = safe.recipeKey || "unknown";
    byRecipe[rk] = byRecipe[rk] || { total: 0, pass: 0, mismatch: 0, not_canonicalizable: 0, storedStale: 0 };
    byRecipe[rk].total += 1;
    byRecipe[rk][safe.status] += 1;
    if (safe.storedProjectionStale) byRecipe[rk].storedStale += 1;
  }

  console.log("\n  Eligible (with recipe instance): " + results.length);
  info("PINNED_LEGACY (no recipe instance) — excluded", pinnedLegacy);
  console.log("\n  Per-recipe parity:");
  for (const [rk, c] of Object.entries(byRecipe).sort()) {
    console.log(`   - ${rk}: total=${c.total} pass=${c.pass} mismatch=${c.mismatch} not_canonicalizable=${c.not_canonicalizable} storedStale=${c.storedStale}`);
  }
  console.log("\n  Totals: " + JSON.stringify(statusCount));

  // Every eligible verse must be PASS (behavior-neutral) to be cutover-safe.
  check("all eligible verses are behavior-neutral (PASS)", statusCount.mismatch === 0 && statusCount.not_canonicalizable === 0,
    `mismatch=${statusCount.mismatch} not_canonicalizable=${statusCount.not_canonicalizable}`);

  // Emit the aggregate-safe manifest to stdout for the report (no private data).
  console.log("\n  --- aggregate-safe parity manifest (opaque ids) ---");
  for (const r of results) {
    console.log(`   ${r.opaqueId} recipe=${r.recipeKey} status=${r.status} cfg=${(r.configHash||"").slice(0,8)} eff=${(r.effectiveHash||"").slice(0,8)} storedStale=${r.storedProjectionStale} neutralityDiffs=${r.neutralityDiffCount}`);
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
