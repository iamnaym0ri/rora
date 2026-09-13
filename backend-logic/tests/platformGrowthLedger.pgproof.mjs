// PLATFORM GROWTH LEDGER — proof against a disposable PostgreSQL 17.6.
//
//   node --test tests/platformGrowthLedger.pgproof.mjs
//
// Applies the real migration file to a minimal account table and proves:
// the baseline is recorded once with the opening count; a committed insert
// adds one registration for its UTC day and a rolled-back one adds nothing;
// a delete adds one deletion; concurrent inserts are counted exactly once
// each; series v2 reports the reconstruction and the ledger side by side and
// says which days are measured; a re-application is idempotent.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const growthSql = readFileSync(new URL("../scripts/sql/2026-09-12_platform_growth.sql", import.meta.url), "utf8");
const ledgerSql = readFileSync(new URL("../scripts/sql/2026-09-13_platform_growth_ledger.sql", import.meta.url), "utf8");

test("platform growth ledger against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("growth-ledger");
  t.after(() => db.stop());

  // Minimal shape of what the migrations touch: accounts, sessions, deletion requests, the service role.
  await db.query(`
    CREATE ROLE service_role NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE TABLE public.rora (id serial PRIMARY KEY, username text, created_at timestamptz NOT NULL DEFAULT now(), created_via text);
    CREATE TABLE public.session (sid varchar PRIMARY KEY, sess json NOT NULL, expire timestamp(6) NOT NULL);
    CREATE TABLE public.account_deletion_requests (id serial PRIMARY KEY, status text);
    INSERT INTO public.rora (username, created_at) VALUES ('a', now() - interval '40 days'), ('b', now() - interval '2 days'), ('c', now() - interval '2 days');
  `);
  await db.query(growthSql);
  await db.query(ledgerSql);

  await t.test("the baseline records the opening total once", async () => {
    const { rows } = await db.query("SELECT opening_total, (started_at AT TIME ZONE 'UTC')::date AS day FROM platform_account_ledger_baseline");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].opening_total, 3);
    await db.query(ledgerSql); // idempotent re-application
    const again = await db.query("SELECT count(*)::int AS n, min(opening_total) AS t FROM platform_account_ledger_baseline");
    assert.deepEqual(again.rows[0], { n: 1, t: 3 });
  });

  await t.test("a committed registration counts once; a rolled-back one never", async () => {
    await db.query("INSERT INTO public.rora (username) VALUES ('d')");
    const client = new pg.Client({ connectionString: db.connectionString });
    await client.connect();
    await client.query("BEGIN");
    await client.query("INSERT INTO public.rora (username) VALUES ('ghost')");
    await client.query("ROLLBACK");
    await client.end();
    const { rows } = await db.query("SELECT registrations, deletions FROM platform_account_ledger_daily WHERE day = (now() AT TIME ZONE 'UTC')::date");
    assert.deepEqual(rows[0], { registrations: 1, deletions: 0 });
  });

  await t.test("a deletion counts once and never rewrites the registration count", async () => {
    await db.query("DELETE FROM public.rora WHERE username = 'd'");
    const { rows } = await db.query("SELECT registrations, deletions FROM platform_account_ledger_daily WHERE day = (now() AT TIME ZONE 'UTC')::date");
    assert.deepEqual(rows[0], { registrations: 1, deletions: 1 });
  });

  await t.test("concurrent registrations are each counted exactly once", async () => {
    const clients = await Promise.all(Array.from({ length: 6 }, async () => { const c = new pg.Client({ connectionString: db.connectionString }); await c.connect(); return c; }));
    await Promise.all(clients.map((c, i) => c.query("INSERT INTO public.rora (username) VALUES ($1)", [`p${i}`])));
    await Promise.all(clients.map((c) => c.end()));
    const { rows } = await db.query("SELECT registrations FROM platform_account_ledger_daily WHERE day = (now() AT TIME ZONE 'UTC')::date");
    assert.equal(rows[0].registrations, 7);
  });

  await t.test("series v2 carries the reconstruction and the ledger, and marks measured days", async () => {
    const { rows } = await db.query("SELECT * FROM platform_growth_series_v2((now() AT TIME ZONE 'UTC')::date - 3, (now() AT TIME ZONE 'UTC')::date)");
    assert.equal(rows.length, 4);
    const today = rows.at(-1);
    assert.equal(today.measured, true);
    assert.equal(today.registrations, 7);
    assert.equal(today.deletions, 1);
    assert.equal(today.new_users, 6, "six of today's seven registrations survive");
    assert.equal(today.total_users, 9, "3 opening + 7 - 1");
    const before = rows[0];
    assert.equal(before.measured, false);
    assert.equal(before.registrations, null);
    assert.equal(before.deletions, null);
    const twoDaysAgo = rows[1];
    assert.equal(twoDaysAgo.new_users, 2, "reconstruction still answers unmeasured days");
    const baseline = (await db.query("SELECT platform_growth_baseline_v1() AS b")).rows[0].b;
    assert.equal(baseline.openingTotal, 3);
    assert.ok(baseline.day);
  });

  await t.test("the ledger holds counts only", async () => {
    const { rows } = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'platform_account_ledger_daily' ORDER BY ordinal_position");
    assert.deepEqual(rows.map((r) => r.column_name), ["day", "registrations", "deletions", "updated_at"]);
  });
});
