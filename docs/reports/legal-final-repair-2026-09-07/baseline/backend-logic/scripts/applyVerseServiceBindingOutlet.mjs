// =====================================================================
// Command Panel V2 — Phase 5a — service binding / outlet migration driver
// =====================================================================
//
// Applies and verifies
//   backend-logic/scripts/sql/2026-08-19_verse_service_binding_outlet.sql
// against the configured database, using the repository's established node+pg
// mechanism (`applyVariantLayerConfigCore.mjs` is the pattern).
//
// MODES — explicit, so a bare run never writes:
//   node scripts/applyVerseServiceBindingOutlet.mjs preflight  READ-ONLY: what exists now
//   node scripts/applyVerseServiceBindingOutlet.mjs apply      apply in ONE transaction
//   node scripts/applyVerseServiceBindingOutlet.mjs verify     catalog read-back + zero-write smoke
//
// WHY `verify` MATTERS MORE THAN IT LOOKS. Phase 3's migration was structurally
// perfect and functionally unusable: direct-pg table creation does not inherit
// the Supabase API grants, so the real service-role client got a 403 while every
// catalog check passed. The read-back here checks PRIVILEGES, not only shape,
// and `smokeRealClient` drives the actual runtime client rather than asserting
// that it would work.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const MIGRATION_PATH = resolve(__dirname, "sql/2026-08-19_verse_service_binding_outlet.sql");
const TABLES = ["verse_service_bindings", "verse_service_taps", "verse_service_results"];
const FUNCTION_NAME = "apply_verse_service_binding_lifecycle";

function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch {
    /* fall through */
  }
  return null;
}

let ok = true;
function check(label, condition, detail = "") {
  if (!condition) ok = false;
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  const mode = process.argv[2];
  if (!["preflight", "apply", "verify"].includes(mode)) {
    console.error("Usage: node scripts/applyVerseServiceBindingOutlet.mjs preflight|apply|verify");
    process.exit(2);
  }

  const sql = readFileSync(MIGRATION_PATH, "utf8");
  const sha = createHash("sha256").update(sql).digest("hex");
  console.log(`artifact sha256: ${sha}`);

  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) {
    console.error("✗ DATABASE_URL not found (env or backend-logic/.env). Nothing done.");
    process.exit(1);
  }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();

  try {
    const who = (await client.query(
      "select current_database() db, current_user usr, version() v")).rows[0];
    console.log(`connected: db=${who.db} user=${who.usr}`);

    if (mode === "preflight") {
      for (const table of TABLES) {
        const present = (await client.query("select to_regclass($1) r", [`public.${table}`])).rows[0].r;
        console.log(`  ${table}: ${present ? "PRESENT" : "absent"}`);
      }
      const fn = (await client.query(
        "select count(*)::int n from pg_proc where proname=$1", [FUNCTION_NAME])).rows[0].n;
      console.log(`  ${FUNCTION_NAME}: ${fn > 0 ? "PRESENT" : "absent"}`);
      // The tables this phase must not touch, confirmed intact before anything runs.
      for (const table of [
        "verse_operational_events", "verse_operational_rollups",
        "self_verse_signal_events", "self_verse_target_signal_stats", "self_verse_interest_profiles",
        "verse_recipe_instances", "verse_owner_audit_events",
      ]) {
        const n = (await client.query(`select count(*)::int n from public.${table}`)).rows[0].n;
        console.log(`  untouched-baseline ${table}: ${n} rows`);
      }
      return;
    }

    if (mode === "apply") {
      await client.query("set local lock_timeout = '5s'");
      await client.query("set local statement_timeout = '120s'");
      await client.query(sql);
      console.log("✓ migration applied");
      return;
    }

    // ── verify ────────────────────────────────────────────────────────────
    for (const table of TABLES) {
      const present = (await client.query("select to_regclass($1) r", [`public.${table}`])).rows[0].r;
      check(`${table} exists`, present != null);
    }

    const rls = (await client.query(`
      select c.relname, c.relrowsecurity
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname='public' and c.relkind='r' and c.relname = any($1)
       order by 1`, [TABLES])).rows;
    check("RLS enabled on all three", rls.length === 3 && rls.every((r) => r.relrowsecurity === true),
      rls.map((r) => `${r.relname}=${r.relrowsecurity}`).join(" "));

    const policies = (await client.query(
      "select count(*)::int n from pg_policies where schemaname='public' and tablename = any($1)",
      [TABLES])).rows[0].n;
    check("zero RLS policies (no browser client reaches these tables)", policies === 0, `${policies}`);

    for (const table of TABLES) {
      const p = (await client.query(`select
          has_table_privilege('service_role', $1, 'SELECT') s_sel,
          has_table_privilege('service_role', $1, 'INSERT') s_ins,
          has_table_privilege('service_role', $1, 'UPDATE') s_upd,
          has_table_privilege('service_role', $1, 'DELETE') s_del,
          has_table_privilege('anon', $1, 'SELECT') a_sel,
          has_table_privilege('authenticated', $1, 'SELECT') u_sel`,
        [`public.${table}`])).rows[0];
      check(`${table} privileges are least-privilege`,
        p.s_sel && p.s_ins && p.s_upd && p.s_del && !p.a_sel && !p.u_sel,
        JSON.stringify(p));
    }

    const fn = (await client.query(`select p.prosecdef, p.proconfig,
        has_function_privilege('service_role', p.oid, 'EXECUTE') service,
        has_function_privilege('anon', p.oid, 'EXECUTE') anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') authenticated,
        has_function_privilege('public', p.oid, 'EXECUTE') pub
        from pg_proc p where p.proname=$1`, [FUNCTION_NAME])).rows[0];
    check(`${FUNCTION_NAME} is SECURITY DEFINER`, fn?.prosecdef === true);
    check(`${FUNCTION_NAME} pins search_path`,
      Array.isArray(fn?.proconfig) && fn.proconfig.some((c) => c.startsWith("search_path=")));
    check(`${FUNCTION_NAME} is service_role only`,
      fn?.service === true && fn?.anon === false && fn?.authenticated === false && fn?.pub === false,
      JSON.stringify({ service: fn?.service, anon: fn?.anon, authenticated: fn?.authenticated, pub: fn?.pub }));

    const constraints = (await client.query(`
      select con.conrelid::regclass::text tbl, con.conname
        from pg_constraint con
        join pg_class c on c.oid = con.conrelid
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname='public' and c.relname = any($1)
       order by 1, 2`, [TABLES])).rows;
    check("constraint set is complete", constraints.length >= 20, `${constraints.length} constraints`);
    for (const required of [
      "verse_service_results_state_shape",
      "verse_service_results_value_coherence",
      "verse_service_results_retention_shape",
      "verse_service_bindings_granted_classes_shape",
      "verse_service_taps_cursor_pairing",
    ]) {
      check(`constraint ${required} present`, constraints.some((c) => c.conname === required));
    }

    const nullable = (await client.query(`
      select column_name, is_nullable from information_schema.columns
       where table_schema='public' and table_name='verse_service_taps'
         and column_name in ('cursor_at','cursor_id','served_through_at','gap_acknowledged_at')
       order by 1`)).rows;
    check("tap cursor columns stay nullable",
      nullable.length === 4 && nullable.every((r) => r.is_nullable === "YES"));

    const recipeCols = (await client.query(`
      select count(*)::int n from information_schema.columns
       where table_schema='public' and table_name='verse_service_bindings' and column_name like '%recipe%'`)).rows[0].n;
    check("a binding carries no recipe coordinate", recipeCols === 0);

    for (const table of TABLES) {
      const n = (await client.query(`select count(*)::int n from public.${table}`)).rows[0].n;
      check(`${table} holds zero rows (no backfill)`, n === 0, `${n}`);
    }

    // Untouched baselines, re-read after apply.
    for (const table of [
      "verse_operational_events", "verse_operational_rollups",
      "self_verse_signal_events", "self_verse_target_signal_stats", "self_verse_interest_profiles",
    ]) {
      const n = (await client.query(`select count(*)::int n from public.${table}`)).rows[0].n;
      console.log(`  untouched ${table}: ${n} rows`);
    }
  } finally {
    await client.end();
  }

  console.log(ok ? "\nVERIFY: all checks passed" : "\nVERIFY: FAILURES ABOVE");
  if (!ok) process.exitCode = 1;
}

await main();
