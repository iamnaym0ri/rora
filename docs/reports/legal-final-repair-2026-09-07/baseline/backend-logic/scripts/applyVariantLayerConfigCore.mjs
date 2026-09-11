// =====================================================================
// Variant Layer — Phase 2B — Config Core production migration driver
// =====================================================================
//
// Applies + verifies the reviewed Config Core migration
//   backend-logic/scripts/sql/2026-07-12_variant_layer_config_core.sql
// against the configured (production Supabase) database, using the repo's
// established node+pg mechanism (same source `psql "$DATABASE_URL"` would use,
// mirroring applySelfVerseAdaptiveFoundationSql.mjs). There is no psql/CLI in
// the operator environment.
//
// MODES (explicit; no default action, so an accidental bare run never writes):
//   node scripts/applyVariantLayerConfigCore.mjs preflight   -> READ-ONLY inspection (§6 brief)
//   node scripts/applyVariantLayerConfigCore.mjs apply       -> apply migration in ONE transaction
//   node scripts/applyVariantLayerConfigCore.mjs verify       -> post-apply verification + zero-write smoke
//   node scripts/applyVariantLayerConfigCore.mjs preflight-helper-privileges
//   node scripts/applyVariantLayerConfigCore.mjs apply-helper-privileges
//   node scripts/applyVariantLayerConfigCore.mjs verify-helper-privileges
//
// Safety:
//   * the migration is fully idempotent (CREATE ... IF NOT EXISTS /
//     CREATE OR REPLACE) and additive; `apply` runs it in ONE transaction with
//     lock_timeout + statement_timeout guards, so it is all-or-nothing;
//   * `preflight` and `verify` never write outside a rolled-back smoke txn;
//   * the zero-write RPC smoke runs inside BEGIN ... ROLLBACK, so it leaves zero
//     residue even in the impossible case a rejection path wrote a row;
//   * no secrets are ever printed (db name + user + version only; the Supabase
//     project ref is compared but never printed).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { canonicalize, configHash } from "../verseArch/configCore/canonicalJson.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const BASE_MIGRATION_PATH = resolve(__dirname, "sql/2026-07-12_variant_layer_config_core.sql");
const HELPER_PRIVILEGE_MIGRATION_PATH = resolve(
  __dirname,
  "sql/2026-07-13_variant_layer_config_core_helper_privileges.sql"
);

const CONFIG_TABLES = [
  "verse_configs",
  "verse_config_revisions",
  "verse_events",
  "event_consumer_cursors",
];

// Exact identity arg-lists from the migration (for privilege / signature checks).
const SIG = {
  mutation:
    "bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb",
  rollback: "bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb",
  init: "bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb",
  core: "bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb",
  hash: "jsonb",
  canonical: "jsonb",
  escape: "text",
  rateBackstop: "",
  rejectMutation: "",
};
const WRAPPER_FUNCTIONS = [
  ["apply_verse_config_mutation", SIG.mutation],
  ["apply_verse_config_rollback", SIG.rollback],
  ["apply_verse_config_init", SIG.init],
];
const HELPER_FUNCTIONS = [
  ["variant_config_escape_string", SIG.escape],
  ["variant_config_canonical_json", SIG.canonical],
  ["variant_config_hash", SIG.hash],
  ["variant_config_rate_backstop_per_minute", SIG.rateBackstop],
  ["variant_config_reject_mutation", SIG.rejectMutation],
];
const CORE_FUNCTION = ["variant_config_apply_core", SIG.core];

// ---------------------------------------------------------------------------
// env / connection
// ---------------------------------------------------------------------------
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

// Extract the Supabase project ref from a DATABASE_URL (db.<ref>.supabase.co
// or pooler with user postgres.<ref>) or a SUPABASE_URL (https://<ref>.supabase.co).
function projectRef(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname || "";
    let m = host.match(/^db\.([a-z0-9]+)\.supabase\.(co|com|net)$/i);
    if (m) return m[1];
    m = host.match(/^([a-z0-9]+)\.supabase\.(co|com|net)$/i);
    if (m && m[1] !== "db") return m[1];
    // pooler: user is postgres.<ref>
    const user = decodeURIComponent(u.username || "");
    m = user.match(/^postgres\.([a-z0-9]+)$/i);
    if (m) return m[1];
  } catch {
    /* ignore */
  }
  return null;
}

let checks = 0;
let failures = 0;
function check(label, ok, detail = "") {
  checks += 1;
  if (ok) console.log(`  ✓ ${label}${detail ? ` — ${detail}` : ""}`);
  else {
    failures += 1;
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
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

async function functionPrivileges(client, name, sig) {
  const fq = `public.${name}(${sig})`;
  const rows = await q(
    client,
    `with fn as (
       select p.oid, p.proacl, p.proowner
         from pg_proc p
        where p.oid = to_regprocedure($1)
     )
     select exists (select 1 from fn) as exists,
            coalesce((
              select bool_or(a.privilege_type = 'EXECUTE')
                from fn, aclexplode(coalesce(fn.proacl, acldefault('f', fn.proowner))) a
               where a.grantee = 0
            ), false) as pub,
            case when exists (select 1 from fn) then has_function_privilege('anon', (select oid from fn), 'EXECUTE') else false end as anon,
            case when exists (select 1 from fn) then has_function_privilege('authenticated', (select oid from fn), 'EXECUTE') else false end as authd,
            case when exists (select 1 from fn) then has_function_privilege('service_role', (select oid from fn), 'EXECUTE') else false end as svc`,
    [fq]
  );
  return { fq, ...rows[0] };
}

function matrixText(priv) {
  return `PUBLIC=${priv.pub} anon=${priv.anon} authenticated=${priv.authd} service_role=${priv.svc}`;
}

async function checkFunctionMatrix(client, label, name, sig, expected) {
  const priv = await functionPrivileges(client, name, sig);
  check(`${label}: exact signature exists`, priv.exists === true, priv.fq);
  check(`${label}: PUBLIC EXECUTE=${expected.pub}`, priv.pub === expected.pub, matrixText(priv));
  check(`${label}: anon EXECUTE=${expected.anon}`, priv.anon === expected.anon, matrixText(priv));
  check(`${label}: authenticated EXECUTE=${expected.authd}`, priv.authd === expected.authd, matrixText(priv));
  check(`${label}: service_role EXECUTE=${expected.svc}`, priv.svc === expected.svc, matrixText(priv));
  return priv;
}

async function printFunctionMatrix(client, label, name, sig) {
  const priv = await functionPrivileges(client, name, sig);
  check(`${label}: exact signature exists`, priv.exists === true, priv.fq);
  info(`${label} privilege matrix`, matrixText(priv));
  return priv;
}

function checkPhase2FlagsOff() {
  const routeFlag = readEnvValue("VARIANT_CONFIG_CORE_ROUTES_ENABLED");
  const idFirstFlag = readEnvValue("VARIANT_ID_FIRST_ENABLED");
  check("VARIANT_CONFIG_CORE_ROUTES_ENABLED is OFF", routeFlag !== "1", routeFlag == null ? "unset" : routeFlag);
  check("VARIANT_ID_FIRST_ENABLED is OFF", idFirstFlag !== "1", idFirstFlag == null ? "unset" : idFirstFlag);
}

// ---------------------------------------------------------------------------
async function main() {
  const mode = process.argv[2];
  const modes = [
    "preflight",
    "apply",
    "verify",
    "preflight-helper-privileges",
    "apply-helper-privileges",
    "verify-helper-privileges",
  ];
  if (!modes.includes(mode)) {
    console.error("usage: applyVariantLayerConfigCore.mjs <preflight|apply|verify|preflight-helper-privileges|apply-helper-privileges|verify-helper-privileges>");
    process.exit(2);
  }
  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) {
    console.error("✗ DATABASE_URL not found (env or backend-logic/.env). Nothing done.");
    process.exit(2);
  }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    const who = (await q(client, "select current_database() db, current_user usr, version() v"))[0];
    console.log(`Connected: db=${who.db} user=${who.usr}`);
    console.log(`Server: ${who.v}`);

    // Environment-identity guard (stop condition: unexpected project). Refs are
    // compared but never printed.
    const dbRef = projectRef(dbUrl);
    const supaRef = projectRef(readEnvValue("SUPABASE_URL"));
    if (dbRef && supaRef) {
      check("DATABASE_URL project ref matches SUPABASE_URL project ref", dbRef === supaRef);
    } else {
      info("project-ref cross-check", "indeterminate (pooler/custom host) — verified by db+user");
    }

    if (mode === "preflight") await preflight(client);
    else if (mode === "apply") await apply(client, BASE_MIGRATION_PATH, "base Config Core migration");
    else if (mode === "verify") await verify(client);
    else if (mode === "preflight-helper-privileges") await preflightHelperPrivileges(client);
    else if (mode === "apply-helper-privileges") await apply(client, HELPER_PRIVILEGE_MIGRATION_PATH, "Phase 2C helper-privilege corrective migration");
    else if (mode === "verify-helper-privileges") await verifyHelperPrivileges(client);

    if (failures > 0) {
      console.error(`\n✗ ${failures}/${checks} check(s) failed`);
      process.exitCode = 1;
    } else {
      console.log(`\n✓ ${mode} complete — ${checks} checks, 0 failed`);
    }
  } finally {
    await client.end();
  }
}

// ---------------------------------------------------------------------------
// PREFLIGHT — read-only (§6)
// ---------------------------------------------------------------------------
async function preflight(client) {
  console.log("\n== PREFLIGHT (read-only) ==");

  const ext = await tryQ(client, "extensions", "select extname, extversion from pg_extension order by extname");
  if (ext) info("extensions", ext.map((e) => `${e.extname}@${e.extversion}`).join(", "));

  // sha256 / digest availability + exact signatures.
  const hashFns = await tryQ(
    client,
    "hash fns",
    `select p.proname, pg_get_function_identity_arguments(p.oid) args, n.nspname
       from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where p.proname in ('sha256','digest') order by p.proname, args`
  );
  if (hashFns) hashFns.forEach((f) => info("hash fn", `${f.nspname}.${f.proname}(${f.args})`));
  const sha = await tryQ(client, "sha256 exec", "select encode(sha256('abc'::bytea),'hex') h");
  if (sha) check("built-in sha256(bytea) is callable", sha[0].h === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", sha[0].h);

  // Identity types.
  const cols = await tryQ(
    client,
    "verses cols",
    `select table_name, column_name, data_type, is_nullable
       from information_schema.columns
      where table_schema='public'
        and (   (table_name='verses' and column_name in ('id','verse_id','owner_user_id','is_predefined'))
             or (table_name='rora' and column_name='id')
             or (table_name='verse_recipe_instances' and column_name in ('id','verse_id','status')) )
      order by table_name, column_name`
  );
  if (cols) cols.forEach((c) => info("column", `${c.table_name}.${c.column_name} :: ${c.data_type} (nullable=${c.is_nullable})`));

  // verses.verse_id uniqueness (the bigint FK target must be UNIQUE/PK or the migration FK fails).
  const uniq = await tryQ(
    client,
    "verse_id unique",
    `select i.indexrelid::regclass idx, i.indisprimary, pg_get_indexdef(i.indexrelid) def
       from pg_index i
       join pg_class c on c.oid=i.indrelid
      where c.relname='verses' and i.indisunique
        and (select array_agg(a.attname::text order by a.attnum)
               from pg_attribute a
              where a.attrelid=i.indrelid and a.attnum = any(i.indkey)) = array['verse_id']::text[]`
  );
  check("verses.verse_id has a UNIQUE/PK index (bigint FK target is valid)", !!uniq && uniq.length >= 1,
    uniq && uniq[0] ? `${uniq[0].idx} (primary=${uniq[0].indisprimary})` : "none");

  // Existing Config Core objects?
  const existingTables = await tryQ(
    client,
    "existing tables",
    `select tablename from pg_tables where schemaname='public' and tablename = any($1)`,
    [CONFIG_TABLES]
  );
  const present = new Set((existingTables || []).map((r) => r.tablename));
  for (const t of CONFIG_TABLES) info(`config-core table ${t}`, present.has(t) ? "ALREADY EXISTS" : "absent (expected)");
  if (present.size > 0) {
    for (const t of present) {
      const cnt = await tryQ(client, `count ${t}`, `select count(*)::int n from ${t}`);
      if (cnt) check(`pre-existing ${t} is EMPTY (else STOP)`, cnt[0].n === 0, `${cnt[0].n} rows`);
    }
  }
  const existingFns = await tryQ(
    client,
    "existing fns",
    `select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public'
        and proname in ('apply_verse_config_mutation','apply_verse_config_rollback',
                        'apply_verse_config_init','variant_config_apply_core',
                        'variant_config_hash','variant_config_canonical_json',
                        'variant_config_escape_string','variant_config_reject_mutation',
                        'variant_config_rate_backstop_per_minute')`
  );
  info("pre-existing config-core functions", existingFns && existingFns.length ? existingFns.map((r) => r.proname).join(", ") : "none (expected)");

  // Roles.
  const roles = await tryQ(client, "roles", `select rolname from pg_roles where rolname in ('anon','authenticated','service_role') order by rolname`);
  info("Supabase API roles present", roles ? roles.map((r) => r.rolname).join(", ") : "n/a");

  // RLS + SECURITY DEFINER conventions (sample an existing self_verse_* object).
  const secdef = await tryQ(
    client,
    "secdef convention",
    `select p.proname, p.prosecdef, pg_get_userbyid(p.proowner) owner, p.proconfig
       from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname in ('self_verse_similar_targets','self_verse_related_targets')
      limit 4`
  );
  if (secdef) secdef.forEach((f) => info("existing SECURITY DEFINER convention", `${f.proname} secdef=${f.prosecdef} owner=${f.owner} config=${JSON.stringify(f.proconfig)}`));

  // Counts (§6).
  const counts = {};
  const c1 = await tryQ(client, "verses count", "select count(*)::int n from verses");
  counts.verses = c1 ? c1[0].n : "n/a";
  const c2 = await tryQ(client, "predefined count", "select count(*)::int n from verses where is_predefined is true or owner_user_id is null");
  counts.predefined = c2 ? c2[0].n : "n/a";
  const c3 = await tryQ(client, "self count", "select count(*)::int n from verses where coalesce(is_predefined,false)=false and owner_user_id is not null");
  counts.selfVerses = c3 ? c3[0].n : "n/a";
  const c4 = await tryQ(client, "recipe instances", "select count(*)::int n from verse_recipe_instances");
  counts.recipeInstances = c4 ? c4[0].n : "n/a";
  // identity-less self-verses = self-verses with no recipe instance (proxy for PINNED_LEGACY aggregate).
  const c5 = await tryQ(
    client,
    "identity-less",
    `select count(*)::int n from verses v
      where coalesce(v.is_predefined,false)=false and v.owner_user_id is not null
        and not exists (select 1 from verse_recipe_instances i where i.verse_id = v.verse_id)`
  );
  counts.identityLessSelfVerses = c5 ? c5[0].n : "n/a";
  console.log("  counts:", JSON.stringify(counts));

  // Precise breakdown reconciling Phase 1 categories (predefined vs self vs pinned-legacy).
  const bd = await tryQ(
    client,
    "breakdown",
    `select
        (select count(*)::int from verses where is_predefined is true) predefined_flag,
        (select count(*)::int from verses where owner_user_id is null) owner_null,
        (select count(*)::int from verses where is_predefined is true and owner_user_id is null) predef_and_ownernull,
        (select count(*)::int from verses where coalesce(is_predefined,false)=false) not_predefined,
        (select count(*)::int from verses v
           where coalesce(v.is_predefined,false)=false
             and not exists (select 1 from verse_recipe_instances i where i.verse_id=v.verse_id)) selfverse_no_instance,
        (select count(*)::int from verses v
           where coalesce(v.is_predefined,false)=false
             and exists (select 1 from verse_recipe_instances i where i.verse_id=v.verse_id)) selfverse_with_instance,
        (select count(*)::int from verses v
           where coalesce(v.is_predefined,false)=false and v.owner_user_id is null
             and not exists (select 1 from verse_recipe_instances i where i.verse_id=v.verse_id)) ownernull_nonpredef_no_instance`
  );
  if (bd) console.log("  breakdown:", JSON.stringify(bd[0]));

  console.log("\nPreflight is read-only. No rows were written.");
}

async function preflightHelperPrivileges(client) {
  console.log("\n== PREFLIGHT HELPER PRIVILEGES (read-only) ==");

  const existingTables = await q(
    client,
    `select tablename from pg_tables where schemaname='public' and tablename = any($1)`,
    [CONFIG_TABLES]
  );
  const present = new Set(existingTables.map((r) => r.tablename));
  for (const t of CONFIG_TABLES) {
    check(`config-core table ${t} exists`, present.has(t));
    if (present.has(t)) {
      const n = (await q(client, `select count(*)::int n from ${t}`))[0].n;
      check(`${t} remains empty before corrective apply`, n === 0, `${n} rows`);
    }
  }

  console.log("  -- current helper privilege matrix (expected pre-correction exposure may be true) --");
  for (const [name, sig] of HELPER_FUNCTIONS) {
    await printFunctionMatrix(client, `helper ${name}`, name, sig);
  }

  console.log("  -- wrapper/core privilege guardrails --");
  for (const [name, sig] of WRAPPER_FUNCTIONS) {
    await checkFunctionMatrix(client, `wrapper ${name}`, name, sig, { pub: false, anon: false, authd: false, svc: true });
  }
  await checkFunctionMatrix(client, "internal core", CORE_FUNCTION[0], CORE_FUNCTION[1], { pub: false, anon: false, authd: false, svc: false });

  checkPhase2FlagsOff();
  const agg = await liveAggregate(client);
  console.log("  live aggregate:", JSON.stringify(agg));
  console.log("\nHelper privilege preflight is read-only. No rows were written.");
}

async function verifyHelperPrivileges(client) {
  console.log("\n== VERIFY HELPER PRIVILEGES (schema + security + data-state + smoke) ==");

  for (const [name, sig] of HELPER_FUNCTIONS) {
    await checkFunctionMatrix(client, `helper ${name}`, name, sig, { pub: false, anon: false, authd: false, svc: false });
  }
  for (const [name, sig] of WRAPPER_FUNCTIONS) {
    await checkFunctionMatrix(client, `wrapper ${name}`, name, sig, { pub: false, anon: false, authd: false, svc: true });
  }
  await checkFunctionMatrix(client, "internal core", CORE_FUNCTION[0], CORE_FUNCTION[1], { pub: false, anon: false, authd: false, svc: false });

  for (const t of CONFIG_TABLES) {
    const n = (await q(client, `select count(*)::int n from ${t}`))[0].n;
    check(`${t} is empty (0 rows)`, n === 0, `${n} rows`);
  }
  checkPhase2FlagsOff();
  const agg = await liveAggregate(client);
  console.log("  live aggregate:", JSON.stringify(agg));

  await hashParity(client);
  await zeroWriteSmoke(client);
  await helperPrivilegeSmoke(client);
}

async function liveAggregate(client) {
  return (await q(
    client,
    `select (select count(*)::int from verses) verses,
            (select count(*)::int from verses where is_predefined is true) predefined_flag,
            (select count(*)::int from verses where coalesce(is_predefined,false)=false and owner_user_id is not null) self_verses,
            (select count(*)::int from verse_recipe_instances) recipe_instances,
            (select count(*)::int from verses v
              where coalesce(v.is_predefined,false)=false and v.owner_user_id is not null
                and not exists (select 1 from verse_recipe_instances i where i.verse_id=v.verse_id)) identity_less_self_verses`
  ))[0];
}

// ---------------------------------------------------------------------------
// APPLY — one transaction, guarded (§8)
// ---------------------------------------------------------------------------
async function apply(client, migrationPath, label) {
  console.log("\n== APPLY (single transaction) ==");
  console.log(`migration: ${label}`);
  console.log(`path: ${migrationPath}`);
  const sql = readFileSync(migrationPath, "utf8");
  const start = new Date();
  console.log(`start: ${start.toISOString()}`);
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SET LOCAL statement_timeout = '120s'");
    await client.query(sql);
    await client.query("COMMIT");
    const end = new Date();
    console.log(`  ✓ migration committed`);
    console.log(`finish: ${end.toISOString()} (elapsed ${end - start} ms)`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(`  ✗ apply failed, transaction rolled back: ${err.message}`);
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// VERIFY — post-apply (§9, §10)
// ---------------------------------------------------------------------------
async function verify(client) {
  console.log("\n== VERIFY (schema + security + data-state + smoke) ==");

  // 9.1 Tables + RLS.
  const tbls = await q(
    client,
    `select c.relname tablename, c.relrowsecurity rowsecurity, c.relforcerowsecurity forcerowsecurity
       from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relkind='r' and c.relname = any($1)`,
    [CONFIG_TABLES]
  );
  const tmap = new Map(tbls.map((r) => [r.tablename, r]));
  for (const t of CONFIG_TABLES) {
    check(`table ${t} exists`, tmap.has(t));
    if (tmap.has(t)) {
      check(`table ${t} RLS enabled`, tmap.get(t).rowsecurity === true);
      check(`table ${t} RLS FORCED`, tmap.get(t).forcerowsecurity === true);
    }
  }
  // No RLS policies (deny-all).
  const pols = await q(client, `select tablename, count(*)::int n from pg_policies where schemaname='public' and tablename = any($1) group by tablename`, [CONFIG_TABLES]);
  check("no RLS policies on config-core tables (deny-all)", pols.length === 0, pols.map((p) => `${p.tablename}:${p.n}`).join(","));

  // Key columns / constraints on verse_configs.
  const vcCols = await q(client, `select column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema='public' and table_name='verse_configs' order by ordinal_position`);
  const vcMap = new Map(vcCols.map((c) => [c.column_name, c]));
  check("verse_configs.verse_id is bigint PK", vcMap.get("verse_id") && vcMap.get("verse_id").data_type === "bigint");
  check("verse_configs.effective_hash is NULLABLE (D-018)", vcMap.get("effective_hash") && vcMap.get("effective_hash").is_nullable === "YES");
  check("verse_configs.config_hash is NOT NULL", vcMap.get("config_hash") && vcMap.get("config_hash").is_nullable === "NO");
  check("verse_configs.config_authority default legacy", vcMap.get("config_authority") && /legacy/.test(vcMap.get("config_authority").column_default || ""));

  // FK deletion behavior = RESTRICT everywhere referencing verses / verse_configs.
  const fks = await q(
    client,
    `select conrelid::regclass tbl, conname, confdeltype, confrelid::regclass ref
       from pg_constraint
      where contype='f' and conrelid::regclass::text = any($1)`,
    [CONFIG_TABLES]
  );
  for (const fk of fks) check(`FK ${fk.tbl}.${fk.conname} -> ${fk.ref} is ON DELETE RESTRICT`, fk.confdeltype === "r", `confdeltype=${fk.confdeltype}`);

  // Unique constraints / partial idempotency index.
  const idxs = await q(client, `select indexname, indexdef from pg_indexes where schemaname='public' and tablename='verse_config_revisions'`);
  check("revisions UNIQUE(verse_id,revision) exists", idxs.some((i) => /unique/i.test(i.indexdef) && /verse_id, revision/.test(i.indexdef)));
  check("revisions partial UNIQUE(verse_id,idempotency_key) WHERE key NOT NULL", idxs.some((i) => /idempotency_key/.test(i.indexdef) && /where .*idempotency_key is not null/i.test(i.indexdef)));

  // 9.2 Append-only triggers.
  const trigs = await q(
    client,
    `select tgname, c.relname tbl, p.proname fn, tgtype
       from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_proc p on p.oid=t.tgfoid
      where not t.tgisinternal and c.relname in ('verse_config_revisions','verse_events')`
  );
  for (const tb of ["verse_config_revisions", "verse_events"]) {
    const tt = trigs.filter((t) => t.tbl === tb);
    check(`append-only trigger on ${tb} calls variant_config_reject_mutation`, tt.some((t) => t.fn === "variant_config_reject_mutation"));
  }

  // 9.3 RPC signatures + SECURITY DEFINER + search_path + owner. Resolve each
  // overload by EXACT type signature via to_regprocedure (returns NULL if absent).
  const fnSpecs = [
    ["apply_verse_config_mutation", SIG.mutation, true],
    ["apply_verse_config_rollback", SIG.rollback, true],
    ["apply_verse_config_init", SIG.init, true],
    ["variant_config_apply_core", SIG.core, false], // internal, NOT secdef
    ["variant_config_escape_string", SIG.escape, false],
    ["variant_config_hash", SIG.hash, false],
    ["variant_config_canonical_json", SIG.canonical, false],
    ["variant_config_rate_backstop_per_minute", SIG.rateBackstop, false],
    ["variant_config_reject_mutation", SIG.rejectMutation, false],
  ];
  for (const [name, sig, wantSecdef] of fnSpecs) {
    const fq = `public.${name}(${sig})`;
    const r = (await q(client,
      `select p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) owner
         from pg_proc p where p.oid = to_regprocedure($1)`, [fq]))[0];
    check(`function ${name} exists with exact signature`, !!r, fq);
    if (r) {
      check(`  ${name} SECURITY DEFINER=${wantSecdef}`, r.prosecdef === wantSecdef);
      check(`  ${name} search_path pinned`, Array.isArray(r.proconfig) && r.proconfig.some((c) => c.startsWith("search_path=")), JSON.stringify(r.proconfig));
      check(`  ${name} owned by postgres`, r.owner === "postgres", r.owner);
    }
  }

  // Grants: public wrappers -> service_role only; anon/authenticated denied; core -> nobody.
  for (const [name, sig] of WRAPPER_FUNCTIONS) {
    await checkFunctionMatrix(client, name, name, sig, { pub: false, anon: false, authd: false, svc: true });
  }
  await checkFunctionMatrix(client, "internal core", CORE_FUNCTION[0], CORE_FUNCTION[1], { pub: false, anon: false, authd: false, svc: false });
  for (const [name, sig] of HELPER_FUNCTIONS) {
    await checkFunctionMatrix(client, `helper ${name}`, name, sig, { pub: false, anon: false, authd: false, svc: false });
  }

  // Table grants: anon/authenticated NONE; service_role SELECT-only (RPC-only writes).
  for (const t of CONFIG_TABLES) {
    const tp = (await q(client,
      `select has_table_privilege('anon',$1,'SELECT') a_sel,
              has_table_privilege('anon',$1,'INSERT') a_ins,
              has_table_privilege('authenticated',$1,'SELECT') u_sel,
              has_table_privilege('authenticated',$1,'INSERT') u_ins,
              has_table_privilege('service_role',$1,'SELECT') s_sel,
              has_table_privilege('service_role',$1,'INSERT') s_ins,
              has_table_privilege('service_role',$1,'UPDATE') s_upd,
              has_table_privilege('service_role',$1,'DELETE') s_del`, [`public.${t}`]))[0];
    check(`${t}: anon has no SELECT/INSERT`, tp.a_sel === false && tp.a_ins === false);
    check(`${t}: authenticated has no SELECT/INSERT`, tp.u_sel === false && tp.u_ins === false);
    check(`${t}: service_role has SELECT (backend reads)`, tp.s_sel === true);
    check(`${t}: service_role has NO write DML (RPC-only writes)`, tp.s_ins === false && tp.s_upd === false && tp.s_del === false);
  }

  // 9.4 Data-state: all config-core tables empty.
  for (const t of CONFIG_TABLES) {
    const n = (await q(client, `select count(*)::int n from ${t}`))[0].n;
    check(`${t} is empty (0 rows)`, n === 0, `${n} rows`);
  }
  // No verse received a config row (implied) — explicit check for any real/synthetic verse.
  const anyCfg = (await q(client, "select count(*)::int n from verse_configs"))[0].n;
  check("no existing Verse received a config row (0 verse_configs)", anyCfg === 0);

  // Live aggregate counts (isolation proof).
  const agg = (await q(client,
    `select (select count(*)::int from verses) verses,
            (select count(*)::int from verses where is_predefined is true or owner_user_id is null) predefined,
            (select count(*)::int from verse_recipe_instances) recipe_instances`))[0];
  console.log("  live aggregate:", JSON.stringify(agg));

  // 10. Safe pure-function hash parity (read-only, IMMUTABLE fn).
  await hashParity(client);

  // 10. Zero-write typed-rejection RPC smoke (BEGIN ... ROLLBACK).
  await zeroWriteSmoke(client);
}

async function hashParity(client) {
  console.log("  -- pure hash parity (Node <-> Postgres) --");
  const fixtures = [
    { a: 1, b: "x", nested: { z: [1, 2, 3], y: "ué☃" } },
    { schemaVersion: 1, identity: { recipeKey: "discovery_loop" }, layout: { profile: "atrium" } },
  ];
  for (const fx of fixtures) {
    const nodeCanon = canonicalize(fx);
    const nodeHash = configHash(fx);
    const row = (await q(client, "select variant_config_canonical_json($1::jsonb) c, variant_config_hash($1::jsonb) h", [JSON.stringify(fx)]))[0];
    check("DB canonical JSON == Node canonical JSON", row.c === nodeCanon, row.c === nodeCanon ? "" : `db=${row.c} node=${nodeCanon}`);
    check("DB config_hash == Node config_hash", row.h === nodeHash);
  }
  // reordered keys -> same hash; changed value -> different hash.
  const h1 = (await q(client, `select variant_config_hash('{"a":1,"b":2}'::jsonb) h`))[0].h;
  const h2 = (await q(client, `select variant_config_hash('{"b":2,"a":1}'::jsonb) h`))[0].h;
  const h3 = (await q(client, `select variant_config_hash('{"a":1,"b":3}'::jsonb) h`))[0].h;
  check("reordered keys produce the SAME hash", h1 === h2);
  check("changed value produces a DIFFERENT hash", h1 !== h3);
}

async function zeroWriteSmoke(client) {
  console.log("  -- zero-write typed-rejection RPC smoke (BEGIN ... ROLLBACK) --");
  const SYNTH = 900000001; // far above any real verse_id
  const cfg = { schemaVersion: 1, identity: { recipeKey: "discovery_loop" } };
  const cfgJson = JSON.stringify(cfg);
  const cfgHash = configHash(cfg);
  await client.query("BEGIN");
  try {
    // mutation on nonexistent verse -> not_found (VL010), zero writes.
    await expectRpcError(client, "mutation -> not_found (VL010)", "VL010",
      `select * from apply_verse_config_mutation($1,1,'owner',4242,'instant','{}'::jsonb,$2::jsonb,$3,'{}'::text[],null,'none',null,null,null,null)`,
      [SYNTH, cfgJson, cfgHash]);
    // init on nonexistent verse (with recipe identity) -> not_found (VL010), zero writes.
    await expectRpcError(client, "init -> verse not_found (VL010)", "VL010",
      `select * from apply_verse_config_init($1,'owner',4242,$2::jsonb,$3,null,null,null,null)`,
      [SYNTH + 1, cfgJson, cfgHash]);
    // init with NO recipe identity -> invalid_recipe_identity (VL013), zero writes.
    await expectRpcError(client, "init -> missing recipe identity (VL013)", "VL013",
      `select * from apply_verse_config_init($1,'owner',4242,'{"schemaVersion":1}'::jsonb,$2,null,null,null,null)`,
      [SYNTH + 2, configHash({ schemaVersion: 1 })]);
    // rollback on nonexistent verse/revision -> invalid rollback target (VL014), zero writes.
    await expectRpcError(client, "rollback -> invalid target (VL014)", "VL014",
      `select * from apply_verse_config_rollback($1,1,'owner',4242,1,'none',null,null,null,null)`,
      [SYNTH + 3]);

    // Prove zero writes for synthetic ids BEFORE the rollback safety net.
    const n = (await q(client,
      `select (select count(*) from verse_configs where verse_id >= 900000000)
            + (select count(*) from verse_config_revisions where verse_id >= 900000000)
            + (select count(*) from verse_events where verse_id >= 900000000) n`))[0].n;
    check("zero config/revision/event rows written by rejected RPCs", Number(n) === 0, `rows=${n}`);
  } finally {
    await client.query("ROLLBACK");
    console.log("  ✓ smoke transaction rolled back (zero residue)");
  }
  // Privilege proof that anon truly cannot execute (catalog already checked; SET ROLE run).
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE anon");
    let denied = false;
    try {
      await client.query(`select * from apply_verse_config_mutation(1,1,'owner',1,'instant','{}'::jsonb,'{}'::jsonb,$1,'{}'::text[],null,'none',null,null,null,null)`, [configHash({})]);
    } catch (err) {
      denied = err.code === "42501"; // insufficient_privilege
    }
    check("anon SET ROLE cannot EXECUTE apply_verse_config_mutation (42501)", denied);
  } finally {
    await client.query("ROLLBACK").catch(() => {});
  }
}

async function helperPrivilegeSmoke(client) {
  console.log("  -- helper privilege smoke (BEGIN ... ROLLBACK) --");

  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE service_role");
    let denied = false;
    try {
      await client.query("select variant_config_hash('{}'::jsonb)");
    } catch (err) {
      denied = err.code === "42501";
    }
    check("service_role cannot EXECUTE variant_config_hash directly (42501)", denied);
  } finally {
    await client.query("ROLLBACK").catch(() => {});
  }

  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE service_role");
    const cfg = { schemaVersion: 1, identity: { recipeKey: "discovery_loop" } };
    await expectRpcError(client, "service_role wrapper execution reaches not_found path (VL010)", "VL010",
      `select * from apply_verse_config_mutation($1,1,'owner',4242,'instant','{}'::jsonb,$2::jsonb,$3,'{}'::text[],null,'none',null,null,null,null)`,
      [900000101, JSON.stringify(cfg), configHash(cfg)]);
  } finally {
    await client.query("ROLLBACK").catch(() => {});
  }
}

async function expectRpcError(client, label, wantCode, sql, params) {
  try {
    await client.query("SAVEPOINT sp");
    await client.query(sql, params);
    await client.query("RELEASE SAVEPOINT sp");
    check(label, false, "no error raised (unexpected)");
  } catch (err) {
    await client.query("ROLLBACK TO SAVEPOINT sp").catch(() => {});
    check(label, err.code === wantCode, `got code=${err.code} msg=${err.message}`);
  }
}

main().catch((err) => {
  console.error("FATAL:", err.message);
  process.exit(1);
});
