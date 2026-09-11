// =====================================================================
// Command Panel V2 — Phase 5c — analytics coordinates migration driver
// =====================================================================
//
// Applies and verifies
//   backend-logic/scripts/sql/2026-08-20_command_panel_analytics_coordinates.sql
// through the repository's established node+pg mechanism
// (`applyCommandPanelContentEvents.mjs` is the immediate pattern).
//
// MODES — explicit, so a bare run never writes:
//   node scripts/applyAnalyticsCoordinates.mjs preflight
//   node scripts/applyAnalyticsCoordinates.mjs apply
//   node scripts/applyAnalyticsCoordinates.mjs verify
//
// `preflight` records the row counts BEFORE anything runs. The brief expected
// this to be the first migration in the program landing on a POPULATED table,
// and it is not: both telemetry tables measured zero. That claim is the whole
// safety argument for extending a PRIMARY KEY in place, so it is measured here
// rather than asserted, and measured again afterwards.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const MIGRATION_PATH = resolve(__dirname, "sql/2026-08-20_command_panel_analytics_coordinates.sql");

// Every table whose row count must be unchanged. The Discovery Loop signal
// tables are here because they remain out of bounds and an absence is only
// evidence if it was measured.
const WITNESS_TABLES = [
  "verse_operational_events",
  "verse_operational_rollups",
  "verse_service_bindings",
  "verse_service_taps",
  "verse_service_results",
  "verse_moderation_reports",
  "verse_moderation_actions",
  "verse_audit_events",
  "self_verse_signal_events",
  "self_verse_target_signal_stats",
  "self_verse_interest_profiles",
  "verse_recipe_instances",
  "verse_owner_audit_events",
];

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

async function counts(client) {
  const out = {};
  for (const table of WITNESS_TABLES) {
    try {
      const r = await client.query(`select count(*)::bigint n from public.${table}`);
      out[table] = Number(r.rows[0].n);
    } catch (error) {
      out[table] = `ERROR: ${error.message}`;
    }
  }
  return out;
}

async function primaryKeyDef(client) {
  const r = await client.query(`
    select pg_get_constraintdef(oid) def from pg_constraint
    where conrelid = 'public.verse_operational_rollups'::regclass and contype = 'p'`);
  return r.rows[0]?.def || null;
}

async function columnRow(client, table, column) {
  const r = await client.query(`
    select data_type, is_nullable, column_default from information_schema.columns
    where table_schema='public' and table_name=$1 and column_name=$2`, [table, column]);
  return r.rows[0] || null;
}

async function constraintDef(client, table, name) {
  const r = await client.query(`
    select pg_get_constraintdef(oid) def from pg_constraint
    where conrelid = ('public.' || $1)::regclass and conname = $2`, [table, name]);
  return r.rows[0]?.def || null;
}

async function main() {
  const mode = process.argv[2];
  if (!["preflight", "apply", "verify"].includes(mode)) {
    console.error("Usage: node scripts/applyAnalyticsCoordinates.mjs preflight|apply|verify");
    process.exit(2);
  }

  const sql = readFileSync(MIGRATION_PATH, "utf8");
  console.log(`artifact sha256: ${createHash("sha256").update(sql).digest("hex")}`);

  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) {
    console.error("✗ DATABASE_URL not found (env or backend-logic/.env). Nothing done.");
    process.exit(1);
  }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();

  try {
    const who = (await client.query("select current_database() db, current_user usr")).rows[0];
    console.log(`connected: db=${who.db} user=${who.usr}\n`);

    if (mode === "preflight") {
      for (const column of ["coordinate_kind", "coordinate_key"]) {
        check(`verse_operational_rollups.${column} absent`, !(await columnRow(client, "verse_operational_rollups", column)));
      }
      const pk = await primaryKeyDef(client);
      console.log(`primary key now: ${pk}`);
      check("the primary key does NOT yet carry a coordinate", !String(pk).includes("coordinate_kind"));
      check("verse_operational_events is NOT being altered by this artifact",
        !sql.includes("alter table public.verse_operational_events"));

      console.log("\nrow counts BEFORE — the empty-table claim, measured rather than assumed:");
      const before = await counts(client);
      console.log(JSON.stringify(before, null, 2));
      check("verse_operational_rollups is empty, so the PK change is a metadata operation",
        before.verse_operational_rollups === 0, `${before.verse_operational_rollups} rows`);
      check("verse_operational_events is empty",
        before.verse_operational_events === 0, `${before.verse_operational_events} rows`);
    }

    if (mode === "apply") {
      const before = await counts(client);
      console.log("row counts BEFORE apply:");
      console.log(JSON.stringify(before, null, 2));
      await client.query(sql);
      console.log("\n✓ artifact executed");
      const after = await counts(client);
      console.log("\nrow counts AFTER apply:");
      console.log(JSON.stringify(after, null, 2));
      for (const table of WITNESS_TABLES) {
        check(`${table} row count unchanged`, before[table] === after[table],
          `${before[table]} → ${after[table]}`);
      }
    }

    if (mode === "verify") {
      // ── The two columns, read back from the catalog ────────────────────────
      for (const [column, expectedDefault] of [
        ["coordinate_kind", "'verse'::text"],
        ["coordinate_key", "'all'::text"],
      ]) {
        const row = await columnRow(client, "verse_operational_rollups", column);
        check(`${column} exists as text`, row?.data_type === "text", row?.data_type);
        check(`${column} is NOT NULL`, row?.is_nullable === "NO");
        check(`${column} defaults to ${expectedDefault} — every existing writer keeps meaning what it meant`,
          row?.column_default === expectedDefault, row?.column_default);
      }

      // ── Shape ─────────────────────────────────────────────────────────────
      const kindFormat = await constraintDef(client, "verse_operational_rollups",
        "verse_operational_rollups_coordinate_kind_format");
      check("coordinate_kind has a format CHECK, not an enum", !!kindFormat, kindFormat);
      const keyFormat = await constraintDef(client, "verse_operational_rollups",
        "verse_operational_rollups_coordinate_key_format");
      check("coordinate_key has a format CHECK", !!keyFormat, keyFormat);
      const shape = await constraintDef(client, "verse_operational_rollups",
        "verse_operational_rollups_coordinate_shape");
      check("the unsliced sentinel is coherent in BOTH directions", !!shape, shape);

      // ── The primary key ───────────────────────────────────────────────────
      const pk = await primaryKeyDef(client);
      check("the primary key carries coordinate_kind", String(pk).includes("coordinate_kind"), pk);
      check("the primary key carries coordinate_key", String(pk).includes("coordinate_key"));
      for (const column of ["verse_id", "recipe_instance_id", "metric_key", "bucket_kind", "bucket_start"]) {
        check(`the primary key still carries ${column}`, String(pk).includes(column));
      }

      // ── Phase 3's own constraints, unchanged ──────────────────────────────
      for (const name of [
        "verse_operational_rollups_metric_family",
        "verse_operational_rollups_metric_key_format",
        "verse_operational_rollups_metric_kind",
        "verse_operational_rollups_bucket_kind",
        "verse_operational_rollups_value_state",
        "verse_operational_rollups_state_shape",
        "verse_operational_rollups_retention_shape",
        "verse_operational_rollups_aggregate_object",
        "verse_operational_rollups_sample_count_nonnegative",
        "verse_operational_rollups_recipe_key_format",
      ]) {
        check(`Phase 3 constraint ${name} intact`, !!(await constraintDef(client, "verse_operational_rollups", name)));
      }

      // ── Indexes ───────────────────────────────────────────────────────────
      for (const name of [
        "verse_operational_rollups_scope_history_idx",
        "verse_operational_rollups_retention_idx",
      ]) {
        const r = await client.query(
          `select 1 from pg_indexes where schemaname='public' and indexname=$1`, [name]);
        check(`Phase 3 index ${name} intact`, r.rowCount > 0);
      }
      const classIdx = (await client.query(
        `select indexdef from pg_indexes where schemaname='public'
         and indexname='verse_operational_rollups_class_cursor_idx'`)).rows[0]?.indexdef;
      check("the rollups class cursor has an index it can seek on",
        /verse_id, bucket_start/.test(classIdx || ""), classIdx);

      // ── verse_operational_events untouched ────────────────────────────────
      for (const column of ["coordinate_kind", "coordinate_key"]) {
        check(`verse_operational_events.${column} was NOT added — the event coordinate rides in metadata`,
          !(await columnRow(client, "verse_operational_events", column)));
      }
      const eventPk = (await client.query(`
        select pg_get_constraintdef(oid) def from pg_constraint
        where conrelid='public.verse_operational_events'::regclass and contype='p'`)).rows[0]?.def;
      check("verse_operational_events primary key is unchanged",
        String(eventPk).includes("id") && !String(eventPk).includes("coordinate"), eventPk);
      for (const name of [
        "verse_operational_events_scope_time_idx",
        "verse_operational_events_fold_idx",
        "verse_operational_events_retention_idx",
        "verse_operational_events_correlation_uidx",
        "verse_operational_events_outlet_seq_idx",
      ]) {
        const r = await client.query(
          `select 1 from pg_indexes where schemaname='public' and indexname=$1`, [name]);
        check(`event index ${name} intact`, r.rowCount > 0);
      }

      // ── Security, unchanged ───────────────────────────────────────────────
      const rls = (await client.query(`
        select relrowsecurity from pg_class where oid='public.verse_operational_rollups'::regclass`)).rows[0];
      check("RLS still enabled on verse_operational_rollups", rls?.relrowsecurity === true);
      const policies = (await client.query(`
        select count(*)::int n from pg_policies
        where schemaname='public' and tablename='verse_operational_rollups'`)).rows[0];
      check("still zero RLS policies — no browser client reaches this table", policies?.n === 0);
      const grants = (await client.query(`
        select grantee, privilege_type from information_schema.role_table_grants
        where table_schema='public' and table_name='verse_operational_rollups'
          and grantee in ('anon','authenticated','service_role')
        order by grantee, privilege_type`)).rows;
      const service = grants.filter((g) => g.grantee === "service_role").map((g) => g.privilege_type);
      for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
        check(`service_role retains ${privilege}`, service.includes(privilege));
      }
      check("anon / authenticated still hold nothing",
        grants.filter((g) => g.grantee !== "service_role").length === 0);

      // ── The live shape smoke, inside a rolled-back transaction ────────────
      // A catalog read cannot prove the thing works. This writes the four row
      // shapes the design depends on, proves the two that must be refused, and
      // leaves nothing behind.
      await client.query("begin");
      try {
        const instance = "00000000-0000-4000-8000-00000000c5c1";
        const base = {
          verse_id: -975311, recipe_key: "channel_hub", recipe_instance_id: instance,
          metric_family: "entity", metric_key: "entity.messages.count", metric_kind: "gauge",
          bucket_kind: "current", bucket_start: new Date(0).toISOString(),
        };
        const insert = async (extra) => {
          const row = { ...base, ...extra };
          const cols = Object.keys(row);
          await client.query(
            `insert into public.verse_operational_rollups (${cols.join(", ")})
             values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`,
            cols.map((c) => row[c]),
          );
        };

        // Each refusal gets its own SAVEPOINT. A CHECK violation aborts the
        // enclosing transaction, so without one the FIRST refusal is real and
        // every later probe returns 25P02 (in_failed_sql_transaction) — a test
        // that reports the schema is broken when what broke is the test.
        const refusalCode = async (extra) => {
          await client.query("savepoint probe");
          try {
            await insert(extra);
            await client.query("release savepoint probe");
            return null;
          } catch (error) {
            await client.query("rollback to savepoint probe");
            return error.code;
          }
        };

        await insert({});
        check("a row written with NO coordinate lands as the unsliced sentinel", true);
        const sentinel = (await client.query(
          `select coordinate_kind, coordinate_key from public.verse_operational_rollups
           where verse_id = $1`, [base.verse_id])).rows[0];
        check("…and that sentinel is ('verse','all')",
          sentinel?.coordinate_kind === "verse" && sentinel?.coordinate_key === "all",
          JSON.stringify(sentinel));

        await insert({ coordinate_kind: "channel", coordinate_key: "35" });
        await insert({ coordinate_kind: "channel", coordinate_key: "none" });
        const total = (await client.query(
          `select count(*)::int n from public.verse_operational_rollups where verse_id = $1`,
          [base.verse_id])).rows[0];
        check("an unsliced row and its slices COEXIST at the same metric and bucket",
          total?.n === 3, `${total?.n} rows`);
        check("…including the reserved 'none' population, so slices can sum to the whole", true);

        check("a dimension cannot claim the reserved 'all' token",
          (await refusalCode({ coordinate_kind: "channel", coordinate_key: "all" })) === "23514");
        check("the unsliced sentinel cannot be half-written",
          (await refusalCode({ coordinate_kind: "verse", coordinate_key: "35" })) === "23514");
        check("a malformed dimension name is refused by format",
          (await refusalCode({ coordinate_kind: "Channel Hub", coordinate_key: "35" })) === "23514");
        check("a malformed coordinate value is refused by format",
          (await refusalCode({ coordinate_kind: "channel", coordinate_key: "#general" })) === "23514");
        check("an upsert on the OLD conflict target no longer identifies a row uniquely",
          (await refusalCode({ coordinate_kind: "channel", coordinate_key: "35" })) === "23505",
          "the slice already inserted above collides only on the FULL key");
      } finally {
        await client.query("rollback");
      }
      const leftover = (await client.query(
        `select count(*)::int n from public.verse_operational_rollups where verse_id = -975311`)).rows[0];
      check("the smoke left nothing behind", leftover?.n === 0, `${leftover?.n} rows`);

      console.log("\nrow counts AFTER verify:");
      console.log(JSON.stringify(await counts(client), null, 2));
    }
  } finally {
    await client.end();
  }

  console.log(ok ? "\nALL CHECKS PASSED" : "\nSOME CHECKS FAILED");
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error("✗ driver failed:", error.message);
  process.exit(1);
});
