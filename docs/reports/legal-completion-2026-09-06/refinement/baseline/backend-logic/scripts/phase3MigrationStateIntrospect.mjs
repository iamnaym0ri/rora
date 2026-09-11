// =====================================================================
// Variant Layer — Phase 3 — Gate M read-only migration-state introspection
// =====================================================================
//
// Conclusively determines WHICH Config Core migrations are installed in
// production and which remain pending, by inventorying the EXACT current
// function signatures + grants in the live database. This removes the
// "D-024 already?" ambiguity with positive evidence instead of inference.
//
// Read-only and physically incapable of mutating production: everything runs
// inside a `BEGIN; SET TRANSACTION READ ONLY; ... ROLLBACK;` transaction.
// Aggregate-safe: prints only catalog metadata (signatures/grants), never any
// config content, names, slugs, or secrets.
//
// Run: node --env-file=.env scripts/phase3MigrationStateIntrospect.mjs
//   (or: node scripts/phase3MigrationStateIntrospect.mjs — reads ../.env)

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch { /* noop */ }
  return null;
}
async function q(client, sql, params = []) { return (await client.query(sql, params)).rows; }

// The functions we care about, and how their CURRENT signature reveals which
// migration is installed.
const EXPECTED = {
  apply_verse_config_mutation: {
    installedMarkers: {
      "18-arg (pre-twin)": (a) => a.split(",").length === 18 && !a.includes("relational"),
      "20-arg (w1-twin APPLIED)": (a) => a.includes("p_relational_slug") && a.includes("p_relational_visibility"),
      "15-arg (Phase 2 base only)": (a) => a.split(",").length === 15,
    },
  },
  apply_verse_config_rollback: {
    installedMarkers: {
      "10-arg (pre-D024)": (a) => a.split(",").length === 10 && !a.includes("p_after_config"),
      "15-arg (D-024 APPLIED)": (a) => a.includes("p_after_config") && a.includes("p_compiled_payload"),
    },
  },
  apply_verse_config_init: { installedMarkers: { "13-arg (Phase 3)": (a) => a.split(",").length === 13, "9-arg (Phase 2)": (a) => a.split(",").length === 9 } },
  apply_verse_config_recipe_migration: { installedMarkers: { "17-arg (Gate H APPLIED)": (a) => a.includes("p_recipe_instance") } },
  advance_event_consumer_cursor: { installedMarkers: { "cursor wrapper": () => true } },
  apply_verse_authority_fallback: { installedMarkers: { "Gate L fallback APPLIED": () => true } },
  apply_verse_return_to_canonical: { installedMarkers: { "Gate L return APPLIED": () => true } },
  variant_config_apply_core: { installedMarkers: { "18-arg core (Phase 3)": (a) => a.split(",").length === 18, "15-arg core (Phase 2)": (a) => a.split(",").length === 15 } },
};
const HELPERS = ["variant_config_escape_string", "variant_config_canonical_json", "variant_config_hash", "variant_config_rate_backstop_per_minute", "variant_config_reject_mutation", "variant_config_guard_builder_config"];

async function main() {
  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found"); process.exit(2); }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET TRANSACTION READ ONLY");
    const who = (await q(client, "select current_database() db, current_user usr"))[0];
    const ro = (await q(client, "show transaction_read_only"))[0].transaction_read_only;
    console.log(`Connected: db=${who.db} user=${who.usr} read_only=${ro}\n`);

    // ── 1. Function signature + grant inventory ─────────────────────────
    console.log("== FUNCTION INVENTORY (name / identity-args / grants) ==");
    const allNames = [...Object.keys(EXPECTED), ...HELPERS];
    const rows = await q(client, `
      SELECT p.proname,
             pg_get_function_identity_arguments(p.oid) AS args,
             p.prosecdef AS secdef,
             (SELECT string_agg(pc.setting,', ') FROM unnest(p.proconfig) pc(setting)) AS proconfig,
             has_function_privilege('service_role', p.oid, 'EXECUTE') AS svc,
             has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authd,
             COALESCE((SELECT bool_or(a.privilege_type='EXECUTE')
                        FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                       WHERE a.grantee = 0), false) AS pub
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname='public' AND p.proname = ANY($1)
       ORDER BY p.proname, args`, [allNames]);

    const byName = {};
    for (const r of rows) { (byName[r.proname] = byName[r.proname] || []).push(r); }

    for (const name of allNames) {
      const defs = byName[name] || [];
      if (!defs.length) { console.log(`  ${name}: ABSENT`); continue; }
      for (const d of defs) {
        const nargs = d.args ? d.args.split(",").length : 0;
        console.log(`  ${name}(${nargs}a) secdef=${d.secdef} search_path=[${d.proconfig || "-"}] grants{svc=${d.svc} anon=${d.anon} auth=${d.authd} pub=${d.pub}}`);
        console.log(`      args: ${d.args}`);
      }
      if (defs.length > 1) console.log(`      ⚠ ${defs.length} overloads present`);
    }

    // ── 2. Installed-vs-pending verdict ─────────────────────────────────
    console.log("\n== INSTALLED-VS-PENDING VERDICT ==");
    const verdict = {};
    for (const [name, spec] of Object.entries(EXPECTED)) {
      const defs = byName[name] || [];
      if (!defs.length) { verdict[name] = "ABSENT"; console.log(`  ${name}: ABSENT`); continue; }
      const labels = defs.map((d) => {
        for (const [label, test] of Object.entries(spec.installedMarkers)) { if (test(d.args || "")) return label; }
        return `UNKNOWN(${(d.args || "").split(",").length}a)`;
      });
      verdict[name] = labels.join(" | ");
      console.log(`  ${name}: ${labels.join(" | ")}`);
    }
    const mutTwin = /w1-twin APPLIED/.test(verdict.apply_verse_config_mutation || "");
    const rbD024 = /D-024 APPLIED/.test(verdict.apply_verse_config_rollback || "");
    const gateH = verdict.apply_verse_config_recipe_migration !== "ABSENT";
    const gateL = verdict.apply_verse_authority_fallback !== "ABSENT" && verdict.apply_verse_return_to_canonical !== "ABSENT";
    console.log("\n== PENDING MIGRATION SUMMARY ==");
    console.log(`  d024_rollback:        ${rbD024 ? "INSTALLED" : "PENDING"}`);
    console.log(`  w1_relational_twin:   ${mutTwin ? "INSTALLED" : "PENDING"}`);
    console.log(`  gate_h_recipe_migration: ${gateH ? "INSTALLED" : "PENDING"}`);
    console.log(`  gate_l_authority_fallback: ${gateL ? "INSTALLED" : "PENDING"}`);

    // ── 3. verse_recipe_instances schema parity (for the schema source) ─
    console.log("\n== verse_recipe_instances SCHEMA (for repo schema-source parity) ==");
    const tExists = (await q(client, `SELECT to_regclass('public.verse_recipe_instances') IS NOT NULL AS e`))[0].e;
    console.log(`  table exists: ${tExists}`);
    if (tExists) {
      const cols = await q(client, `SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns WHERE table_schema='public' AND table_name='verse_recipe_instances' ORDER BY ordinal_position`);
      for (const c of cols) console.log(`    ${c.column_name} ${c.data_type} null=${c.is_nullable} default=${c.column_default || "-"}`);
      const cons = await q(client, `SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint WHERE conrelid='public.verse_recipe_instances'::regclass ORDER BY conname`);
      console.log("  constraints:");
      for (const c of cons) console.log(`    ${c.conname}: ${c.def}`);
      const idx = await q(client, `SELECT indexname, indexdef FROM pg_indexes WHERE schemaname='public' AND tablename='verse_recipe_instances' ORDER BY indexname`);
      console.log("  indexes:");
      for (const i of idx) console.log(`    ${i.indexname}: ${i.indexdef}`);
    }

    // ── 4. RLS + append-only guard presence (Gate M security baseline) ──
    console.log("\n== CONFIG CORE TABLE SECURITY BASELINE ==");
    const sec = await q(client, `SELECT c.relname, c.relrowsecurity AS rls
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='public' AND c.relname = ANY($1) ORDER BY c.relname`,
      [["verse_configs", "verse_config_revisions", "verse_events", "event_consumer_cursors"]]);
    for (const s of sec) console.log(`  ${s.relname}: RLS=${s.rls}`);
    const ccensus = (await q(client, `select
        (select count(*)::int from verse_configs where config_authority='canonical') canonical,
        (select coalesce(max(revision),0)::int from verse_config_revisions) max_rev,
        (select coalesce(max(last_event_id),0)::int from event_consumer_cursors) cursor_max,
        (select count(*)::int from verse_events) events`))[0];
    console.log(`  census: canonical=${ccensus.canonical} maxRev=${ccensus.max_rev} cursor=${ccensus.cursor_max} events=${ccensus.events}`);

    await client.query("ROLLBACK");
    console.log("\n(read-only transaction rolled back; no writes performed)");
  } finally {
    await client.end();
  }
}
main().catch((e) => { console.error("INTROSPECT ERROR:", e.message); process.exit(1); });
