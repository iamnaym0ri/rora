// =====================================================================
// Command Panel V2 — Phase 7.1 §4 — platform heartbeat migration driver
// =====================================================================
//
//   node scripts/applyPlatformHeartbeat.mjs preflight
//   node scripts/applyPlatformHeartbeat.mjs apply
//   node scripts/applyPlatformHeartbeat.mjs verify
//
// `verify` does what a catalog read cannot: it writes the row shapes the design
// depends on inside a transaction that is always rolled back, and proves the
// four the schema must REFUSE. Each refusal gets its own SAVEPOINT — a CHECK
// violation aborts the enclosing transaction, so without one the first refusal
// is real and every later probe returns 25P02, which is a test reporting that
// the schema is broken when what broke is the test.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const MIGRATION_PATH = resolve(__dirname, "sql/2026-08-20_platform_heartbeat.sql");
const TABLE = "platform_heartbeats";

// Nothing this migration touches may change. The telemetry tables are here
// because the heartbeat sits beside them and an absence is only evidence if it
// was measured.
const WITNESS_TABLES = [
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
    console.error("Usage: node scripts/applyPlatformHeartbeat.mjs preflight|apply|verify");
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
      check("it alters no existing table", !/alter table public\.(?!platform_heartbeats)/i.test(sql));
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
        ["tick_at", "timestamp with time zone", "NO"],
        ["writer_id", "text", "NO"],
        ["observed_at", "timestamp with time zone", "NO"],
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
      check("no column beyond the seven declared", columns.length === 7, `${columns.length} columns`);

      // ── The slot IS the identity ──────────────────────────────────────────
      const pk = (await client.query(
        `select pg_get_constraintdef(oid) def from pg_constraint
         where conrelid=('public.'||$1)::regclass and contype='p'`, [TABLE])).rows[0]?.def;
      check("the primary key is (tick_at, writer_id) — so a retry is idempotent",
        /tick_at/.test(String(pk)) && /writer_id/.test(String(pk)), pk);

      for (const name of [
        "platform_heartbeats_writer_id_format",
        "platform_heartbeats_release_id_format",
        "platform_heartbeats_cadence_bounds",
        "platform_heartbeats_tick_is_slot",
        "platform_heartbeats_retention_shape",
      ]) {
        check(`constraint ${name} present`, !!(await constraintDef(client, name)));
      }
      for (const name of ["platform_heartbeats_tick_idx", "platform_heartbeats_retention_idx"]) {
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
      check("service_role does NOT hold UPDATE — a recorded tick cannot be rewritten",
        !service.includes("UPDATE"), service.join(","));
      check("anon and authenticated hold nothing",
        grants.filter((g) => g.grantee !== "service_role").length === 0);

      // ── The live shape smoke, inside a rolled-back transaction ────────────
      await client.query("begin");
      try {
        const CAD = 300;
        const slot = (offsetSlots = 0) => new Date((Math.floor(Date.now() / 1000 / CAD) - offsetSlots) * CAD * 1000).toISOString();
        const insert = async (extra = {}) => {
          const row = {
            tick_at: slot(),
            writer_id: "probe.instance-a",
            cadence_seconds: CAD,
            retain_until: new Date(Date.now() + 400 * 86400_000).toISOString(),
            ...extra,
          };
          const cols = Object.keys(row);
          await client.query(
            `insert into public.${TABLE} (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`,
            cols.map((c) => row[c]),
          );
        };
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

        await insert();
        check("a well-formed tick is accepted", true);

        check("the SAME slot from the SAME writer is idempotent, not a second unit of evidence",
          (await refusalCode({})) === "23505");

        await insert({ writer_id: "probe.instance-b" });
        const sameSlot = (await client.query(
          `select count(*)::int rows, count(distinct writer_id)::int writers, count(distinct tick_at)::int slots
           from public.${TABLE} where writer_id like 'probe.%'`)).rows[0];
        check("two live instances write two rows at ONE slot — the §4.2 distinction is in the data",
          sameSlot?.rows === 2 && sameSlot?.writers === 2 && sameSlot?.slots === 1,
          JSON.stringify(sameSlot));

        check("an UNFLOORED wall clock is refused — otherwise every write would be its own 'covered slot'",
          (await refusalCode({ tick_at: new Date().toISOString(), writer_id: "probe.instance-c" })) === "23514");
        check("a cadence of zero is refused — the reader divides by it",
          (await refusalCode({ cadence_seconds: 0, writer_id: "probe.instance-c" })) === "23514");
        check("a malformed writer identity is refused by format",
          (await refusalCode({ writer_id: "Instance A!" })) === "23514");
        check("retain_until before the tick is refused",
          (await refusalCode({ writer_id: "probe.instance-c", retain_until: new Date(0).toISOString() })) === "23514");

        // The immutability claim, exercised rather than asserted from the grant
        // table: `postgres` here is BYPASSRLS and table owner, so this proves the
        // SERVICE_ROLE grant shape by reading it back rather than by an UPDATE
        // that the owner would be allowed to perform anyway.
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
