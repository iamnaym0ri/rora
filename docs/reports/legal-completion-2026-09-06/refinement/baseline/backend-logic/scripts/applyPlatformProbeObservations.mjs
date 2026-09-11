// =====================================================================
// Command Panel V2 — Phase 7.2 §3.5 — platform probe migration driver
// =====================================================================
//
//   node scripts/applyPlatformProbeObservations.mjs preflight
//   node scripts/applyPlatformProbeObservations.mjs apply
//   node scripts/applyPlatformProbeObservations.mjs verify
//
// The fixed sequence: design and write it down; interrogate it; apply
// idempotently; verify by reading the schema BACK; then exercise the real
// client. `verify` does what a catalog read cannot — it writes the row shapes
// the design depends on inside a transaction that is always rolled back, and
// proves the ones the schema must REFUSE. Each refusal gets its own SAVEPOINT,
// because a CHECK violation aborts the enclosing transaction and without one
// the first refusal is real while every later probe returns 25P02: a test
// reporting that the schema is broken when what broke is the test.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const MIGRATION_PATH = resolve(__dirname, "sql/2026-08-21_platform_probe_observations.sql");
const TABLE = "platform_probe_observations";

// Nothing this migration touches may change. `platform_heartbeats` heads the
// list because the probe table is its twin and a migration that disturbed it
// would break the coverage plane the probes are meant to complement.
const WITNESS_TABLES = [
  "platform_heartbeats",
  "verse_operational_events",
  "verse_operational_rollups",
  "verse_service_bindings",
  "verse_service_results",
  "system_settings",
  "platform_emergency_state",
  "event_consumer_cursors",
];

function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch { /* no file */ }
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

async function tableExists(client, table) {
  const r = await client.query(
    `select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
     where n.nspname='public' and c.relkind='r' and c.relname=$1`, [table]);
  return r.rowCount > 0;
}

async function constraintDef(client, name) {
  const r = await client.query(
    `select pg_get_constraintdef(oid) def from pg_constraint
     where conrelid = ('public.' || $1)::regclass and conname = $2`, [TABLE, name]);
  return r.rows[0]?.def || null;
}

async function main() {
  const mode = process.argv[2];
  if (!["preflight", "apply", "verify"].includes(mode)) {
    console.error("Usage: node scripts/applyPlatformProbeObservations.mjs preflight|apply|verify");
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
      check(`public.${TABLE} does not exist yet`, !(await tableExists(client, TABLE)));
      check("this artifact creates exactly one table", (sql.match(/create table/gi) || []).length === 1);
      check("it alters no existing table",
        !/alter table public\.(?!platform_probe_observations)/i.test(sql));
      // Line comments AND single-quoted literals are stripped first. The
      // artifact's own COMMENT ON text deliberately names
      // `verse_operational_rollups` — to record why the probe plane is not a
      // coordinate on it — and a check that failed on that would be forbidding
      // the explanation rather than the thing, which is 7.1 §D2's distinction.
      const executable = sql
        .split("\n").filter((line) => !line.trim().startsWith("--")).join("\n")
        .replace(/'(?:[^']|'')*'/g, "''");
      check("it names no verse-scoped table in any EXECUTABLE statement — this plane is platform-scoped",
        !/verse_/i.test(executable));
      console.log("\nrow counts BEFORE — nothing below may move:");
      console.log(JSON.stringify(await counts(client), null, 2));
    }

    if (mode === "apply") {
      const before = await counts(client);
      await client.query(sql);
      console.log("✓ artifact executed");
      const after = await counts(client);
      for (const table of WITNESS_TABLES) {
        check(`${table} row count unchanged`, before[table] === after[table], `${before[table]} → ${after[table]}`);
      }
      const created = (await client.query(`select count(*)::int n from public.${TABLE}`)).rows[0];
      check(`${TABLE} exists and is empty`, created?.n === 0, `${created?.n} rows`);
    }

    if (mode === "verify") {
      // ── Columns ───────────────────────────────────────────────────────────
      const columns = (await client.query(
        `select column_name, data_type, is_nullable, column_default
         from information_schema.columns where table_schema='public' and table_name=$1
         order by ordinal_position`, [TABLE])).rows;
      const byName = new Map(columns.map((c) => [c.column_name, c]));
      for (const [name, type, nullable] of [
        ["probe_key", "text", "NO"],
        ["tick_at", "timestamp with time zone", "NO"],
        ["writer_id", "text", "NO"],
        ["observed_at", "timestamp with time zone", "NO"],
        ["outcome", "text", "NO"],
        ["reason", "text", "YES"],
        ["latency_ms", "integer", "YES"],
        ["cadence_seconds", "integer", "NO"],
        ["release_id", "text", "YES"],
        ["retain_until", "timestamp with time zone", "NO"],
        ["created_at", "timestamp with time zone", "NO"],
      ]) {
        const column = byName.get(name);
        check(`${name} is ${type}, nullable=${nullable}`,
          column?.data_type === type && column?.is_nullable === nullable,
          column ? `${column.data_type}/${column.is_nullable}` : "MISSING");
      }
      check("no column beyond the eleven declared", columns.length === 11, `${columns.length} columns`);
      check("there is NO verse_id column — a probe cannot pretend to be Verse-scoped",
        !byName.has("verse_id") && !byName.has("recipe_instance_id"));

      // ── The (target, slot, writer) identity ───────────────────────────────
      const pk = (await client.query(
        `select pg_get_constraintdef(oid) def from pg_constraint
         where conrelid=('public.'||$1)::regclass and contype='p'`, [TABLE])).rows[0]?.def;
      check("the primary key is (probe_key, tick_at, writer_id) — so a retry is idempotent",
        /probe_key/.test(String(pk)) && /tick_at/.test(String(pk)) && /writer_id/.test(String(pk)), pk);

      for (const name of [
        "platform_probe_observations_key_format",
        "platform_probe_observations_writer_id_format",
        "platform_probe_observations_release_id_format",
        "platform_probe_observations_outcome",
        "platform_probe_observations_reason_shape",
        "platform_probe_observations_latency_nonnegative",
        "platform_probe_observations_cadence_bounds",
        "platform_probe_observations_tick_is_slot",
        "platform_probe_observations_retention_shape",
      ]) {
        check(`constraint ${name} present`, !!(await constraintDef(client, name)));
      }
      for (const name of [
        "platform_probe_observations_latest_idx",
        "platform_probe_observations_retention_idx",
      ]) {
        const r = await client.query(`select 1 from pg_indexes where schemaname='public' and indexname=$1`, [name]);
        check(`index ${name} present`, r.rowCount > 0);
      }

      // ── Security: the shape every table in this program uses ──────────────
      const rls = (await client.query(
        `select relrowsecurity from pg_class where oid=('public.'||$1)::regclass`, [TABLE])).rows[0];
      check("RLS enabled", rls?.relrowsecurity === true);
      const policies = (await client.query(
        `select count(*)::int n from pg_policies where schemaname='public' and tablename=$1`, [TABLE])).rows[0];
      check("zero policies", policies?.n === 0, `${policies?.n}`);
      const grants = (await client.query(
        `select grantee, privilege_type from information_schema.role_table_grants
         where table_schema='public' and table_name=$1 and grantee in ('anon','authenticated','service_role')`,
        [TABLE])).rows;
      const service = grants.filter((g) => g.grantee === "service_role").map((g) => g.privilege_type);
      for (const privilege of ["SELECT", "INSERT", "DELETE"]) {
        check(`service_role holds ${privilege}`, service.includes(privilege));
      }
      check("service_role does NOT hold UPDATE — a recorded observation cannot be rewritten",
        !service.includes("UPDATE"), service.join(","));
      check("anon and authenticated hold nothing",
        grants.filter((g) => g.grantee !== "service_role").length === 0);

      // ── The live shape smoke, inside a rolled-back transaction ────────────
      await client.query("begin");
      try {
        const CAD = 300;
        const slot = (offsetSlots = 0) =>
          new Date((Math.floor(Date.now() / 1000 / CAD) - offsetSlots) * CAD * 1000).toISOString();
        const insert = async (extra = {}) => {
          const row = {
            probe_key: "database.primary",
            tick_at: slot(),
            writer_id: "probe.instance-a",
            outcome: "available",
            reason: null,
            latency_ms: 12,
            cadence_seconds: CAD,
            retain_until: new Date(Date.now() + 90 * 86400_000).toISOString(),
            ...extra,
          };
          const cols = Object.keys(row);
          await client.query(
            `insert into public.${TABLE} (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`,
            cols.map((c) => row[c]),
          );
        };
        const refusalCode = async (extra) => {
          await client.query("savepoint p");
          try {
            await insert(extra);
            await client.query("release savepoint p");
            return null;
          } catch (error) {
            await client.query("rollback to savepoint p");
            return error.code;
          }
        };

        await insert();
        check("a well-formed observation is accepted", true);

        check("the SAME target at the SAME slot from the SAME writer is idempotent",
          (await refusalCode({})) === "23505");

        await insert({ probe_key: "storage.media" });
        await insert({ writer_id: "probe.instance-b" });
        const shape = (await client.query(
          `select count(*)::int rows, count(distinct writer_id)::int writers,
                  count(distinct probe_key)::int targets, count(distinct tick_at)::int slots
           from public.${TABLE} where writer_id like 'probe.%'`)).rows[0];
        check("two targets and two writers coexist at ONE slot — four facts, one cycle",
          shape?.rows === 3 && shape?.writers === 2 && shape?.targets === 2 && shape?.slots === 1,
          JSON.stringify(shape));

        // ── The four the schema must REFUSE ─────────────────────────────────
        check("an UNFLOORED wall clock is refused",
          (await refusalCode({ tick_at: new Date().toISOString(), probe_key: "storage.private" })) === "23514");
        check("`available` WITH a reason is refused — the three-state shape, in the schema",
          (await refusalCode({ probe_key: "storage.private", reason: "probe_slow" })) === "23514");
        check("`unavailable` WITHOUT a reason is refused — an unexplained failure is not evidence",
          (await refusalCode({ probe_key: "storage.private", outcome: "unavailable", reason: null })) === "23514");
        check("an outcome outside the closed vocabulary is refused",
          (await refusalCode({ probe_key: "storage.private", outcome: "flaky", reason: "x" })) === "23514");
        check("a malformed probe key is refused by format",
          (await refusalCode({ probe_key: "Database Primary" })) === "23514");
        check("a negative latency is refused",
          (await refusalCode({ probe_key: "storage.private", latency_ms: -1 })) === "23514");
        check("retain_until before the tick is refused",
          (await refusalCode({ probe_key: "storage.private", retain_until: new Date(0).toISOString() })) === "23514");

        check("service_role's grant list contains no UPDATE (re-read after the writes)",
          !(await client.query(
            `select 1 from information_schema.role_table_grants
             where table_schema='public' and table_name=$1 and grantee='service_role' and privilege_type='UPDATE'`,
            [TABLE])).rowCount);
      } finally {
        await client.query("rollback");
      }

      const leftover = (await client.query(
        `select count(*)::int n from public.${TABLE} where writer_id like 'probe.%'`)).rows[0];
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
