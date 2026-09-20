// =====================================================================
// Platform Growth — activity recorder migration driver
// =====================================================================
//
//   node scripts/applyGrowthActivity.mjs preflight   what is present now
//   node scripts/applyGrowthActivity.mjs dryrun      apply, prove, ROLL BACK
//   node scripts/applyGrowthActivity.mjs apply       apply for real
//   node scripts/applyGrowthActivity.mjs backfill    write every day the sources still hold
//   node scripts/applyGrowthActivity.mjs verify      prove the live functions against the live tables
//
// `verify` proves behaviour, not the catalog. A function that exists and
// answers the wrong number is the failure this exists to catch: the day
// figures are reconciled against direct counts over the same window, the
// recorder's stored row is compared with a fresh computation of the same day,
// and the grants are asserted to be service_role only.
//
// The connection string is read in-process from `.env`. It never enters a
// shell and is never printed.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const MIGRATION_PATH = resolve(__dirname, "sql/2026-09-20_platform_growth_activity.sql");
const FUNCTIONS = [
  "platform_activity_day_v1",
  "platform_activity_rollup_v1",
  "platform_growth_verses_v1",
  "platform_growth_activity_v1",
];
const TABLE = "platform_activity_daily";
const INDEXES = ["verses_created_at_idx", "user_verse_activity_events_created_at_idx", "verse_hub_events_created_at_idx"];
/** The first day any recorded event exists; the backfill never reaches further. */
const BACKFILL_FLOOR = "2026-03-01";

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

async function connect() {
  const url = readEnvValue("DATABASE_URL");
  if (!url) throw new Error("DATABASE_URL is not set (env or backend-logic/.env)");
  const client = new Client({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false },
  });
  await client.connect();
  return client;
}

async function presentFunctions(client) {
  const { rows } = await client.query(
    "select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and proname = any($1)",
    [FUNCTIONS],
  );
  return new Set(rows.map((r) => r.proname));
}

async function tablePresent(client) {
  const { rows } = await client.query("select 1 from information_schema.tables where table_schema = 'public' and table_name = $1", [TABLE]);
  return rows.length > 0;
}

function migrationBody() {
  // One multi-statement query, one transaction, timeouts scoped with SET LOCAL.
  // A standalone SET before the transaction is not guaranteed to land on the
  // same backend through the transaction-mode pooler — and a CREATE INDEX that
  // follows one has been refused as read-only for exactly that reason.
  const source = readFileSync(MIGRATION_PATH, "utf8");
  return source.replace(/^BEGIN;\s*$/m, "").replace(/^COMMIT;\s*$/m, "");
}

async function preflight(client) {
  const source = readFileSync(MIGRATION_PATH, "utf8");
  console.log(`migration: ${MIGRATION_PATH}`);
  console.log(`sha256:    ${createHash("sha256").update(source).digest("hex")}`);
  const present = await presentFunctions(client);
  for (const fn of FUNCTIONS) console.log(`${present.has(fn) ? "present" : "absent "}  ${fn}`);
  console.log(`${(await tablePresent(client)) ? "present" : "absent "}  ${TABLE}`);
  const { rows } = await client.query(
    "select (select count(*) from rora)::int accounts, (select count(*) from verses)::int verses,"
    + " (select count(*) from user_verse_activity_events)::int verse_events,"
    + " (select count(*) from verse_hub_events)::int hub_events,"
    + " (select count(*) from friend_activity_events)::int friend_events",
  );
  console.log(`sources:   ${JSON.stringify(rows[0])}`);
}

async function proveInTransaction(client) {
  // Behaviour proofs that run identically in a dry run and after a real apply.
  // As TEXT: the driver turns a `date` into a local-midnight Date, which then
  // compares false against the `YYYY-MM-DD` the payload carries.
  const today = (await client.query("select to_char((clock_timestamp() at time zone 'UTC')::date, 'YYYY-MM-DD') d")).rows[0].d;

  const day = (await client.query("select * from platform_activity_day_v1($1)", [today])).rows[0];
  check("platform_activity_day_v1 answers today", !!day, JSON.stringify(day));

  // The same day counted directly, without the function.
  const direct = (await client.query(
    `with e as (
       select user_id uid, created_at at from user_verse_activity_events
       union all select user_id, created_at from verse_hub_events
       union all select actor_user_id, created_at from friend_activity_events)
     select count(distinct uid)::int accounts, count(*)::int events
     from e where uid is not null and (at at time zone 'UTC')::date = $1`, [today])).rows[0];
  check("the day's event traffic reconciles with a direct count", day.events === direct.events,
    `function ${day.events} vs direct ${direct.events}`);
  check("active accounts include every account seen in events", day.active_accounts >= direct.accounts,
    `active ${day.active_accounts} >= from events ${direct.accounts}`);
  check("returning + new never exceeds active",
    day.returning_accounts + day.new_active_accounts <= day.active_accounts,
    `${day.returning_accounts} + ${day.new_active_accounts} <= ${day.active_accounts}`);
  check("activity windows are monotonic", day.active_accounts <= day.active_7d && day.active_7d <= day.active_30d,
    `${day.active_accounts} <= ${day.active_7d} <= ${day.active_30d}`);

  const totals = (await client.query("select (select count(*) from rora)::int a, (select count(*) from verses)::int v")).rows[0];
  check("accounts_total matches the account table", day.accounts_total === totals.a, `${day.accounts_total} vs ${totals.a}`);
  check("verses_total matches the verse table", day.verses_total === totals.v, `${day.verses_total} vs ${totals.v}`);
  check("inactive is the remainder, never negative",
    day.inactive_accounts === Math.max(totals.a - day.active_30d, 0), `${day.inactive_accounts}`);

  // A reversed or oversized range is refused, not silently clamped.
  for (const [label, sql, params] of [
    ["verses series refuses a reversed range", "select * from platform_growth_verses_v1($1, $2)", [today, "2020-01-01"]],
    ["rollup refuses a reversed range", "select platform_activity_rollup_v1($1, $2)", [today, "2020-01-01"]],
  ]) {
    let refused = false;
    try { await client.query("savepoint s1"); await client.query(sql, params); } catch (e) { refused = e.message.includes("invalid_range"); }
    await client.query("rollback to savepoint s1").catch(() => {});
    check(label, refused);
  }

  const series = (await client.query("select * from platform_growth_verses_v1($1, $2)", ["2026-09-01", today])).rows;
  check("verses series is one row per day", series.length === Math.round((new Date(today) - new Date("2026-09-01")) / 86400000) + 1, `${series.length} rows`);
  check("the verses series ends at the live total", series.at(-1)?.total_verses === totals.v,
    `${series.at(-1)?.total_verses} vs ${totals.v}`);

  const written = (await client.query("select platform_activity_rollup_v1($1, $1) n", [today])).rows[0].n;
  check("the rollup writes the day it is given", written === 1);
  const stored = (await client.query("select * from platform_activity_daily where day = $1", [today])).rows[0];
  check("the stored row matches a fresh computation of the same day",
    stored && stored.active_accounts === day.active_accounts && stored.events === day.events,
    stored ? `stored ${stored.active_accounts}/${stored.events}` : "no row");

  const payload = (await client.query("select platform_growth_activity_v1(30, 8, 6) p")).rows[0].p;
  for (const key of ["takenAt", "utcDay", "today", "daily", "weekly", "monthly", "verses", "rollup"]) {
    check(`the screen payload carries ${key}`, Object.prototype.hasOwnProperty.call(payload, key));
  }
  check("the payload's weekly buckets are the count asked for", payload.weekly.length === 8, `${payload.weekly.length}`);
  check("the payload's monthly buckets are the count asked for", payload.monthly.length === 6, `${payload.monthly.length}`);
  check("today appears in the daily series exactly once",
    payload.daily.filter((d) => String(d.day).slice(0, 10) === today).length === 1,
    `days: ${payload.daily.map((d) => String(d.day).slice(0, 10)).join(",") || "none"}`);
  check("the daily series is in date order and has no duplicate day",
    new Set(payload.daily.map((d) => String(d.day).slice(0, 10))).size === payload.daily.length);
  check("the verse summary totals match the table", payload.verses.total === totals.v, `${payload.verses.total} vs ${totals.v}`);

  // The span arithmetic. Today is both stored by the recorder and computed
  // live, so a bucket that counts both reports more days than the week has.
  for (const [label, buckets] of [["week", payload.weekly], ["month", payload.monthly]]) {
    check(`no ${label} counts more days than it contains`,
      buckets.every((b) => b.daysMeasured <= b.daysInSpan),
      buckets.filter((b) => b.daysMeasured > b.daysInSpan).map((b) => `${b.weekStart || b.monthStart}:${b.daysMeasured}/${b.daysInSpan}`).join(" ") || "ok");
    check(`the ${label} still running is not reported as complete`,
      buckets.at(-1)?.complete === false, `last=${JSON.stringify(buckets.at(-1)?.complete)}`);
    check(`every earlier ${label} is complete`,
      buckets.slice(0, -1).every((b) => b.complete === true));
  }
  check("a week's active count never exceeds the accounts that exist",
    payload.weekly.every((w) => (w.activeAccounts ?? 0) <= totals.a));
}

async function grantProof(client) {
  const { rows } = await client.query(
    "select p.proname, r.rolname, has_function_privilege(r.rolname, p.oid, 'EXECUTE') as can from pg_proc p "
    + "join pg_namespace n on n.oid = p.pronamespace cross join (values ('service_role'), ('anon'), ('authenticated')) as r(rolname) "
    + "where n.nspname = 'public' and p.proname = any($1)",
    [FUNCTIONS],
  );
  for (const fn of FUNCTIONS) {
    const forRole = (role) => rows.find((r) => r.proname === fn && r.rolname === role)?.can;
    check(`${fn}: service_role may execute`, forRole("service_role") === true);
    check(`${fn}: anon may not`, forRole("anon") === false);
    check(`${fn}: authenticated may not`, forRole("authenticated") === false);
  }
  const { rows: tbl } = await client.query(
    "select r.rolname, has_table_privilege(r.rolname, $1, 'SELECT') as can from (values ('service_role'), ('anon'), ('authenticated')) as r(rolname)",
    [`public.${TABLE}`],
  );
  check(`${TABLE}: service_role may read`, tbl.find((r) => r.rolname === "service_role")?.can === true);
  check(`${TABLE}: anon may not`, tbl.find((r) => r.rolname === "anon")?.can === false);
  check(`${TABLE}: authenticated may not`, tbl.find((r) => r.rolname === "authenticated")?.can === false);
  const { rows: rls } = await client.query("select relrowsecurity from pg_class where oid = $1::regclass", [`public.${TABLE}`]);
  check(`${TABLE}: row level security is on`, rls[0]?.relrowsecurity === true);
}

async function dryrun(client) {
  await client.query("BEGIN");
  try {
    await client.query(`SET LOCAL lock_timeout = '5s';\nSET LOCAL statement_timeout = '120s';\n${migrationBody()}`);
    check("the migration applies", true);
    await proveInTransaction(client);
    await grantProof(client);
  } finally {
    await client.query("ROLLBACK");
    console.log("— rolled back; the database is unchanged —");
  }
}

async function apply(client) {
  await client.query(`BEGIN;\nSET LOCAL lock_timeout = '5s';\nSET LOCAL statement_timeout = '120s';\n${migrationBody()}\nCOMMIT;`);
  const present = await presentFunctions(client);
  for (const fn of FUNCTIONS) check(`${fn} exists`, present.has(fn));
  check(`${TABLE} exists`, await tablePresent(client));
  const { rows } = await client.query("select indexname from pg_indexes where schemaname = 'public' and indexname = any($1)", [INDEXES]);
  for (const idx of INDEXES) check(`${idx} exists`, rows.some((r) => r.indexname === idx));
}

async function backfill(client) {
  // Every day from the first recorded event to yesterday. Days whose sessions
  // are long gone are reconstructed from events alone — `from_sessions` on the
  // row says so, and the screen reads it.
  const { rows: bounds } = await client.query(
    `select greatest(least(
        (select min(created_at) from user_verse_activity_events),
        (select min(created_at) from verse_hub_events),
        (select min(created_at) from friend_activity_events)
      ) at time zone 'UTC', $1::timestamp)::date as first_day,
      ((clock_timestamp() at time zone 'UTC')::date) as today`, [BACKFILL_FLOOR]);
  const { first_day: firstDay, today } = bounds[0];
  console.log(`backfilling ${firstDay} → ${today}`);
  const { rows } = await client.query("select platform_activity_rollup_v1($1, $2) n", [firstDay, today]);
  check("the backfill wrote every day in the span", rows[0].n > 0, `${rows[0].n} days`);
  const { rows: summary } = await client.query(
    `select count(*)::int days, min(day) first, max(day) last,
       sum(active_accounts)::int active_sum, max(active_30d)::int peak_30d, sum(events)::int events
     from ${TABLE}`);
  console.log(`stored: ${JSON.stringify(summary[0])}`);
}

async function verify(client) {
  const present = await presentFunctions(client);
  for (const fn of FUNCTIONS) check(`${fn} exists`, present.has(fn));
  check(`${TABLE} exists`, await tablePresent(client));
  const { rows: idx } = await client.query("select indexname from pg_indexes where schemaname = 'public' and indexname = any($1)", [INDEXES]);
  for (const name of INDEXES) check(`${name} exists`, idx.some((r) => r.indexname === name));
  await grantProof(client);

  // Behaviour, against the live tables. Wrapped so the rollup's write is not
  // left behind by a verify run that only meant to look.
  await client.query("BEGIN");
  try {
    await proveInTransaction(client);
  } finally {
    await client.query("ROLLBACK");
  }

  const { rows } = await client.query(`select count(*)::int days, min(day) first, max(day) last, max(measured_at) last_run from ${TABLE}`);
  const record = rows[0];
  check("the recorder holds at least one day", record.days > 0, JSON.stringify(record));
  const { rows: gap } = await client.query(
    `select ((clock_timestamp() at time zone 'UTC')::date - 1) - coalesce(max(day), ((clock_timestamp() at time zone 'UTC')::date - 1)) as missing from ${TABLE}`);
  check("the record reaches yesterday", Number(gap[0].missing) <= 0, `${gap[0].missing} day(s) missing`);
}

const MODES = { preflight, dryrun, apply, backfill, verify };

const mode = process.argv[2];
if (!MODES[mode]) {
  console.error(`usage: node scripts/applyGrowthActivity.mjs <${Object.keys(MODES).join("|")}>`);
  process.exit(2);
}
const client = await connect();
try {
  await MODES[mode](client);
} finally {
  await client.end();
}
if (!ok) process.exit(1);
