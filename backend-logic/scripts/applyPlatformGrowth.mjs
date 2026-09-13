// =====================================================================
// Platform Growth — migration driver
// =====================================================================
//
//   node scripts/applyPlatformGrowth.mjs preflight
//   node scripts/applyPlatformGrowth.mjs apply
//   node scripts/applyPlatformGrowth.mjs verify
//
// `verify` proves the two functions with the live table, not the catalog: the
// last point of the series must equal `count(*)` of the account table, the
// signups in the window must reconcile against a direct count, and the summary
// must carry every key the service reads. A function that exists but answers
// the wrong number is the failure this exists to catch.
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

const MIGRATION_PATH = resolve(__dirname, "sql/2026-09-12_platform_growth.sql");
const FUNCTIONS = ["platform_growth_series_v1", "platform_growth_summary_v1"];
const INDEX = "rora_created_at_idx";
const SUMMARY_KEYS = ["takenAt", "utcDay", "accounts", "channels", "active", "pendingDeletion", "sessionWindowDays"];
const ACCOUNT_KEYS = ["total", "newToday", "newYesterday", "new7d", "prev7d", "new30d", "prev30d", "firstSignupAt", "lastSignupAt"];
const ACTIVE_KEYS = ["liveSessions", "withSession", "online15m", "active24h", "active7d", "active30d"];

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

async function functionsPresent(client) {
  const { rows } = await client.query(
    "select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and proname = any($1)",
    [FUNCTIONS],
  );
  return new Set(rows.map((row) => row.proname));
}

async function indexPresent(client) {
  const { rows } = await client.query("select 1 from pg_indexes where schemaname = 'public' and indexname = $1", [INDEX]);
  return rows.length > 0;
}

async function preflight(client) {
  const source = readFileSync(MIGRATION_PATH, "utf8");
  console.log(`migration: ${MIGRATION_PATH}`);
  console.log(`sha256:    ${createHash("sha256").update(source).digest("hex")}`);
  const present = await functionsPresent(client);
  for (const fn of FUNCTIONS) console.log(`${present.has(fn) ? "present" : "absent "}  ${fn}`);
  console.log(`${(await indexPresent(client)) ? "present" : "absent "}  ${INDEX}`);
  const { rows } = await client.query("select count(*)::int as n from rora");
  console.log(`accounts:  ${rows[0].n}`);
}

async function apply(client) {
  const source = readFileSync(MIGRATION_PATH, "utf8");
  // One multi-statement query, one transaction, timeouts scoped to it with
  // SET LOCAL — the same shape `applyLegalMigration.mjs` uses. The connection
  // goes through the transaction-mode pooler, where a standalone `SET` before
  // the transaction is not guaranteed to land on the same backend.
  const body = source.replace(/^BEGIN;\s*$/m, "").replace(/^COMMIT;\s*$/m, "");
  await client.query(`BEGIN;\nSET LOCAL lock_timeout = '5s';\nSET LOCAL statement_timeout = '60s';\n${body}\nCOMMIT;`);
  const present = await functionsPresent(client);
  for (const fn of FUNCTIONS) check(`${fn} exists`, present.has(fn));
  check(`${INDEX} exists`, await indexPresent(client));
}

async function verify(client) {
  const present = await functionsPresent(client);
  for (const fn of FUNCTIONS) check(`${fn} exists`, present.has(fn));
  check(`${INDEX} exists`, await indexPresent(client));

  // Grants: service_role only.
  const { rows: grants } = await client.query(
    "select p.proname, r.rolname, has_function_privilege(r.rolname, p.oid, 'EXECUTE') as can from pg_proc p "
    + "join pg_namespace n on n.oid = p.pronamespace cross join (values ('service_role'), ('anon'), ('authenticated')) as r(rolname) "
    + "where n.nspname = 'public' and p.proname = any($1)",
    [FUNCTIONS],
  );
  for (const row of grants) {
    const expected = row.rolname === "service_role";
    check(`${row.proname} EXECUTE for ${row.rolname} is ${expected ? "granted" : "revoked"}`, row.can === expected);
  }

  const today = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  const { rows: series } = await client.query("select * from platform_growth_series_v1($1::date, $2::date)", [from, today]);
  check("series answers 30 days", series.length === 30, `${series.length} rows`);

  const { rows: [{ total }] } = await client.query("select count(*)::int as total from rora");
  const last = series.at(-1);
  check("last total_users equals count(*) of accounts", last && last.total_users === total, `${last?.total_users} vs ${total}`);

  const { rows: [{ inwindow }] } = await client.query(
    "select count(*)::int as inwindow from rora where created_at >= ($1::date::timestamp at time zone 'UTC') and created_at < (($2::date + 1)::timestamp at time zone 'UTC')",
    [from, today],
  );
  const summed = series.reduce((sum, row) => sum + row.new_users, 0);
  check("signups in the window reconcile", summed === inwindow, `${summed} vs ${inwindow}`);
  check("totals never decrease within the series", series.every((row, i) => i === 0 || row.total_users >= series[i - 1].total_users));

  const { rows: [{ all_days }] } = await client.query(
    "select count(*)::int as all_days from platform_growth_series_v1((select min(created_at)::date from rora), current_date)",
  );
  const { rows: [{ span }] } = await client.query("select (current_date - min(created_at)::date + 1)::int as span from rora");
  check("a full-history series has one row per day", all_days === span, `${all_days} vs ${span}`);

  let refused = false;
  try { await client.query("select * from platform_growth_series_v1('2026-01-01', '2025-01-01')"); } catch (err) { refused = /invalid_range/.test(err.message); }
  check("a reversed range is refused with invalid_range", refused);
  refused = false;
  try { await client.query("select * from platform_growth_series_v1('2024-01-01', '2026-01-01')"); } catch (err) { refused = /invalid_range/.test(err.message); }
  check("a two-year range is refused with invalid_range", refused);

  const { rows: [{ summary }] } = await client.query("select platform_growth_summary_v1() as summary");
  for (const key of SUMMARY_KEYS) check(`summary carries ${key}`, summary && key in summary);
  for (const key of ACCOUNT_KEYS) check(`summary.accounts carries ${key}`, summary?.accounts && key in summary.accounts);
  for (const key of ACTIVE_KEYS) check(`summary.active carries ${key}`, summary?.active && key in summary.active);
  check("summary total equals count(*)", summary?.accounts?.total === total, `${summary?.accounts?.total} vs ${total}`);

  // Sessions that belong to an account. The store also holds anonymous rows
  // (a visitor who has not signed in), which are not "accounts in use".
  const { rows: [{ sessions }] } = await client.query(
    "select count(*)::int as sessions from session where expire > now() and (sess->'user'->>'id') is not null",
  );
  check("summary live sessions equal the signed-in rows of the store", summary?.active?.liveSessions === sessions, `${summary?.active?.liveSessions} vs ${sessions}`);
  check("online15m <= active24h <= active7d <= active30d <= withSession",
    summary?.active?.online15m <= summary?.active?.active24h
    && summary?.active?.active24h <= summary?.active?.active7d
    && summary?.active?.active7d <= summary?.active?.active30d
    && summary?.active?.active30d <= summary?.active?.withSession);
  const channelSum = Object.values(summary?.channels || {}).reduce((sum, n) => sum + n, 0);
  check("channel histogram sums to the total", channelSum === total, `${channelSum} vs ${total}`);
}

const mode = process.argv[2];
if (!["preflight", "apply", "verify"].includes(mode)) {
  console.error("usage: node scripts/applyPlatformGrowth.mjs preflight|apply|verify");
  process.exit(2);
}
const client = await connect();
try {
  if (mode === "preflight") await preflight(client);
  if (mode === "apply") await apply(client);
  if (mode === "verify") await verify(client);
} finally {
  await client.end();
}
if (!ok) process.exit(1);
