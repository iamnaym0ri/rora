#!/usr/bin/env node
// Command Panel V2 — Phase 5c. The migration, executed against a real
// PostgreSQL rather than described.
//
// The contract suite next door proves the RULES against an in-memory store, and
// an in-memory store proves nothing about a CHECK constraint or a primary key.
// 5b's own report records why that matters: "in-memory contract tests do not
// enforce database CHECKs", and 5b.1's bug stayed invisible for exactly that
// reason until a real-database proof ran.
//
// This applies Phase 3's artifact, then 5a's, then 5b's, then 5c's, in the order
// production saw them, on a disposable embedded server — so it proves the
// migration is applicable to the schema that actually exists rather than to a
// hand-built approximation of it.
//
// It proves the half only a database can own:
//   * the coordinate columns exist, are NOT NULL, and default to the unsliced
//     sentinel, so every pre-5c writer keeps meaning what it meant;
//   * the PRIMARY KEY carries them, which is what lets a slice and its
//     Verse-wide row coexist instead of overwriting each other;
//   * `all` is structurally reserved — a dimension cannot claim it;
//   * the unsliced sentinel cannot be half-written in either direction;
//   * an upsert on the FULL key updates in place and does not fan out;
//   * Phase 3's own ten constraints and its `retain_until` shape survive;
//   * `verse_operational_events` is untouched, including its identity column;
//   * and the whole artifact is idempotent.
//
// Modelled on `contentEventsPgProof.mjs`, which is 5b's precedent.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const PHASE_3 = new URL("../scripts/sql/2026-08-19_command_panel_operational_telemetry.sql", import.meta.url);
const PHASE_5A = new URL("../scripts/sql/2026-08-19_verse_service_binding_outlet.sql", import.meta.url);
const PHASE_5B = new URL("../scripts/sql/2026-08-19_command_panel_content_events.sql", import.meta.url);
const PHASE_5C = new URL("../scripts/sql/2026-08-20_command_panel_analytics_coordinates.sql", import.meta.url);

const INSTANCE = "11111111-1111-4111-8111-111111111111";

// $1 verse_id  $2 metric_key  $3 bucket_kind  $4 bucket_start
// $5 retain_until  $6 coordinate_kind  $7 coordinate_key
const INSERT_ROLLUP = `
  insert into public.verse_operational_rollups
    (verse_id, recipe_key, recipe_instance_id, metric_family, metric_key, metric_kind,
     bucket_kind, bucket_start, value_state, aggregate, sample_count, retain_until,
     coordinate_kind, coordinate_key)
  values ($1, 'channel_hub', '${INSTANCE}', 'entity', $2, 'gauge',
          $3, $4, 'ok', '{"value":1}'::jsonb, 1, $5,
          coalesce($6, 'verse'), coalesce($7, 'all'))`;

let passed = 0;
let failed = 0;
const failures = [];

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

/**
 * Run a statement expecting a refusal, and return its SQLSTATE.
 *
 * Each probe gets its OWN transaction, and that is not fussiness. A CHECK
 * violation aborts the enclosing transaction, so a shared one would make the
 * FIRST refusal real and every later probe return 25P02
 * (in_failed_sql_transaction) — a proof that reports the schema is broken when
 * what broke is the proof. Rolling back also means a probe that SUCCEEDS leaves
 * nothing behind to collide with the next one.
 */
async function refusal(client, sql, params) {
  await client.query("begin");
  try {
    await client.query(sql, params);
    await client.query("rollback");
    return null;
  } catch (error) {
    await client.query("rollback");
    return error.code;
  }
}

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "rora-analytics-coordinates-pg-"));
  const port = 55_000 + Math.floor(Math.random() * 2_000);
  const server = new EmbeddedPostgres({
    databaseDir: dataDir, user: "postgres", password: "postgres", port, persistent: false,
  });

  await server.initialise();
  await server.start();

  const client = new pg.Client({
    host: "localhost", port, user: "postgres", password: "postgres", database: "postgres",
  });
  await client.connect();

  try {
    await client.query(`
      do $$ begin
        if not exists (select 1 from pg_roles where rolname = 'service_role')
          then create role service_role nologin; end if;
        if not exists (select 1 from pg_roles where rolname = 'anon')
          then create role anon nologin; end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated')
          then create role authenticated login password 'authenticated'; end if;
      end $$;`);
    await client.query("create extension if not exists pgcrypto");

    const phase5c = fs.readFileSync(PHASE_5C, "utf8");

    await check("the three prior artifacts apply, in the order production saw them", async () => {
      await client.query(fs.readFileSync(PHASE_3, "utf8"));
      await client.query(fs.readFileSync(PHASE_5A, "utf8"));
      await client.query(fs.readFileSync(PHASE_5B, "utf8"));
    });

    await check("the coordinates artifact applies to that exact schema", async () => {
      await client.query(phase5c);
    });

    await check("it is idempotent — a second run changes nothing and raises nothing", async () => {
      await client.query(phase5c);
      const columns = await client.query(`
        select count(*)::int n from information_schema.columns
        where table_schema='public' and table_name='verse_operational_rollups'
          and column_name in ('coordinate_kind','coordinate_key')`);
      assert.equal(columns.rows[0].n, 2, "neither column may be duplicated");
      const keys = await client.query(`
        select count(*)::int n from pg_constraint
        where conrelid='public.verse_operational_rollups'::regclass and contype='p'`);
      assert.equal(keys.rows[0].n, 1, "exactly one primary key must survive a re-run");
    });

    // ── The columns ────────────────────────────────────────────────────────
    await check("both columns are NOT NULL and default to the unsliced sentinel", async () => {
      const rows = (await client.query(`
        select column_name, data_type, is_nullable, column_default
        from information_schema.columns
        where table_schema='public' and table_name='verse_operational_rollups'
          and column_name in ('coordinate_kind','coordinate_key')
        order by column_name`)).rows;
      assert.equal(rows.length, 2);
      const byName = Object.fromEntries(rows.map((row) => [row.column_name, row]));
      for (const name of ["coordinate_kind", "coordinate_key"]) {
        assert.equal(byName[name].data_type, "text");
        assert.equal(byName[name].is_nullable, "NO");
      }
      assert.equal(byName.coordinate_kind.column_default, "'verse'::text");
      assert.equal(byName.coordinate_key.column_default, "'all'::text");
    });

    await check("a row written with NO coordinate is the whole-Verse row", async () => {
      await client.query(`
        insert into public.verse_operational_rollups
          (verse_id, recipe_key, recipe_instance_id, metric_family, metric_key, metric_kind,
           bucket_kind, bucket_start, value_state, aggregate, sample_count)
        values (900, 'channel_hub', '${INSTANCE}', 'entity', 'entity.messages.count', 'gauge',
                'current', to_timestamp(0), 'ok', '{"value":42}'::jsonb, 1)`);
      const row = (await client.query(`
        select coordinate_kind, coordinate_key from public.verse_operational_rollups
        where verse_id = 900`)).rows[0];
      assert.deepEqual(row, { coordinate_kind: "verse", coordinate_key: "all" });
    });

    // ── The primary key ────────────────────────────────────────────────────
    await check("the PRIMARY KEY carries the coordinate, and still carries Phase 3's five", async () => {
      const def = (await client.query(`
        select pg_get_constraintdef(oid) def from pg_constraint
        where conrelid='public.verse_operational_rollups'::regclass and contype='p'`)).rows[0].def;
      for (const column of [
        "verse_id", "recipe_instance_id", "metric_key", "bucket_kind", "bucket_start",
        "coordinate_kind", "coordinate_key",
      ]) {
        assert.ok(def.includes(column), `the key must carry ${column} — ${def}`);
      }
    });

    await check("a slice and its Verse-wide row COEXIST at the same metric and bucket", async () => {
      // This is the whole reason the coordinate is in the key rather than beside
      // it. Under the pre-5c key these three rows are one row, and the last
      // writer would silently win.
      for (const [kind, key] of [["channel", "35"], ["channel", "70"], ["channel", "none"]]) {
        await client.query(INSERT_ROLLUP,
          [900, "entity.messages.count", "current", new Date(0), null, kind, key]);
      }
      const n = (await client.query(`
        select count(*)::int n from public.verse_operational_rollups
        where verse_id = 900 and metric_key = 'entity.messages.count' and bucket_kind = 'current'`)).rows[0].n;
      assert.equal(n, 4, "one Verse-wide row plus three slices");
    });

    await check("an upsert on the FULL key updates in place and does not fan out", async () => {
      await client.query(`
        insert into public.verse_operational_rollups
          (verse_id, recipe_key, recipe_instance_id, metric_family, metric_key, metric_kind,
           bucket_kind, bucket_start, value_state, aggregate, sample_count,
           coordinate_kind, coordinate_key)
        values (900, 'channel_hub', '${INSTANCE}', 'entity', 'entity.messages.count', 'gauge',
                'current', to_timestamp(0), 'ok', '{"value":99}'::jsonb, 2, 'channel', '35')
        on conflict (verse_id, recipe_instance_id, metric_key, bucket_kind, bucket_start,
                     coordinate_kind, coordinate_key)
        do update set aggregate = excluded.aggregate, sample_count = excluded.sample_count`);
      const rows = (await client.query(`
        select coordinate_key, aggregate from public.verse_operational_rollups
        where verse_id = 900 and metric_key = 'entity.messages.count' and bucket_kind = 'current'
        order by coordinate_key`)).rows;
      assert.equal(rows.length, 4, "still four rows — the upsert updated, it did not insert");
      assert.deepEqual(rows.find((row) => row.coordinate_key === "35").aggregate, { value: 99 });
      assert.deepEqual(rows.find((row) => row.coordinate_key === "all").aggregate, { value: 42 },
        "the Verse-wide row is untouched by a write to one of its slices");
    });

    // ── The reserved token ─────────────────────────────────────────────────
    await check("`all` is structurally reserved: a dimension cannot claim it", async () => {
      const code = await refusal(client, INSERT_ROLLUP,
        [901, "entity.messages.count", "current", new Date(0), null, "channel", "all"]);
      assert.equal(code, "23514", "a CHECK must refuse it, not a convention");
    });

    await check("the unsliced sentinel cannot be half-written, in either direction", async () => {
      assert.equal(
        await refusal(client, INSERT_ROLLUP,
          [902, "entity.messages.count", "current", new Date(0), null, "verse", "35"]),
        "23514", "kind 'verse' with a real key");
      assert.equal(
        await refusal(client, INSERT_ROLLUP,
          [903, "entity.messages.count", "current", new Date(0), null, "channel", "all"]),
        "23514", "key 'all' with a real kind");
    });

    await check("malformed coordinates are refused by format", async () => {
      for (const [kind, key, why] of [
        ["Channel Hub", "35", "a dimension name with spaces and capitals"],
        ["channel-x", "35", "a hyphen is not a dimension name"],
        ["channel", "#general", "a channel NAME is not a coordinate key"],
        ["channel", "", "an empty key"],
      ]) {
        assert.equal(
          await refusal(client, INSERT_ROLLUP,
            [904, "entity.messages.count", "current", new Date(0), null, kind, key]),
          "23514", why);
      }
    });

    await check("`none` IS accepted — it is a real value of a real dimension", async () => {
      // 60% of live chat messages carry a room and no channel. If this were
      // refused, the slices could not sum to the total beside them.
      const code = await refusal(client, INSERT_ROLLUP,
        [905, "entity.messages.count", "current", new Date(0), null, "channel", "none"]);
      assert.equal(code, null, "the unassigned population must be storable");
    });

    // ── Phase 3's own constraints, unchanged ───────────────────────────────
    await check("Phase 3's ten constraints all survive the key change", async () => {
      const names = (await client.query(`
        select conname from pg_constraint
        where conrelid='public.verse_operational_rollups'::regclass and contype='c'
        order by conname`)).rows.map((row) => row.conname);
      for (const name of [
        "verse_operational_rollups_aggregate_object",
        "verse_operational_rollups_bucket_kind",
        "verse_operational_rollups_metric_family",
        "verse_operational_rollups_metric_key_format",
        "verse_operational_rollups_metric_kind",
        "verse_operational_rollups_recipe_key_format",
        "verse_operational_rollups_retention_shape",
        "verse_operational_rollups_sample_count_nonnegative",
        "verse_operational_rollups_state_shape",
        "verse_operational_rollups_value_state",
      ]) {
        assert.ok(names.includes(name), `${name} is missing`);
      }
    });

    await check("a SLICE still cannot carry a value in a non-ok state", async () => {
      // Phase 3 proved this for the Verse-wide row; a coordinate must not have
      // opened a door around it. This is how a failed read becomes a plausible
      // zero, at a finer grain where it is harder to notice.
      const code = await refusal(client, `
        insert into public.verse_operational_rollups
          (verse_id, recipe_key, recipe_instance_id, metric_family, metric_key, metric_kind,
           bucket_kind, bucket_start, value_state, reason, aggregate, sample_count,
           coordinate_kind, coordinate_key)
        values (906, 'channel_hub', '${INSTANCE}', 'entity', 'entity.messages.count', 'gauge',
                'current', to_timestamp(0), 'unavailable', 'read_failed', '{"value":0}'::jsonb, 0,
                'channel', '35')`, []);
      assert.equal(code, "23514");
    });

    await check("a sliced `current` row still may not carry a retain_until, and a sliced history row must", async () => {
      assert.equal(
        await refusal(client, INSERT_ROLLUP,
          [907, "entity.messages.count", "current", new Date(0), new Date(), "channel", "35"]),
        "23514", "a current row with an expiry");
      assert.equal(
        await refusal(client, INSERT_ROLLUP,
          [908, "entity.messages.count", "day", new Date("2026-08-19T00:00:00Z"), null, "channel", "35"]),
        "23514", "a history row without one");
    });

    // ── The index ──────────────────────────────────────────────────────────
    await check("the rollups class cursor has an index it can seek on", async () => {
      const def = (await client.query(`
        select indexdef from pg_indexes where schemaname='public'
          and indexname='verse_operational_rollups_class_cursor_idx'`)).rows[0]?.indexdef;
      assert.ok(def, "the index must exist");
      assert.match(def, /verse_id, bucket_start/);
      assert.match(def, /bucket_kind <> 'current'/,
        "it is partial: a current row is never served by that class, so it must not bloat the index");
    });

    await check("Phase 3's two rollup indexes survive", async () => {
      const names = (await client.query(`
        select indexname from pg_indexes
        where schemaname='public' and tablename='verse_operational_rollups'`)).rows.map((r) => r.indexname);
      assert.ok(names.includes("verse_operational_rollups_scope_history_idx"));
      assert.ok(names.includes("verse_operational_rollups_retention_idx"));
    });

    // ── The event table is untouched ───────────────────────────────────────
    await check("verse_operational_events gained no column and kept its identity", async () => {
      const coordinate = (await client.query(`
        select count(*)::int n from information_schema.columns
        where table_schema='public' and table_name='verse_operational_events'
          and column_name like 'coordinate%'`)).rows[0].n;
      assert.equal(coordinate, 0, "the event coordinate rides in the existing metadata allowlist");
      const seq = (await client.query(`
        select is_identity, identity_generation from information_schema.columns
        where table_schema='public' and table_name='verse_operational_events' and column_name='event_seq'`)).rows[0];
      assert.equal(seq.is_identity, "YES");
      assert.equal(seq.identity_generation, "ALWAYS", "5b's guarantee must survive 5c");
    });

    await check("a coordinate rides in event metadata with no schema change at all", async () => {
      const inserted = await client.query(`
        insert into public.verse_operational_events
          (verse_id, recipe_key, recipe_instance_id, event_family, event_name,
           target_type, target_key, outcome_class, outcome, metadata)
        values (900, 'channel_hub', '${INSTANCE}', 'health', 'health.write',
                'health_signal', 'message-writes', 'success', 'succeeded',
                '{"coordinate_kind":"channel","coordinate_key":"35"}'::jsonb)
        returning event_seq, metadata`);
      assert.equal(inserted.rows[0].metadata.coordinate_key, "35");
      assert.ok(Number(inserted.rows[0].event_seq) > 0);
    });

    // ── Security, unchanged ────────────────────────────────────────────────
    await check("RLS, zero policies and the exact service-role grants survive", async () => {
      const rls = (await client.query(`
        select relrowsecurity from pg_class where oid='public.verse_operational_rollups'::regclass`)).rows[0];
      assert.equal(rls.relrowsecurity, true);
      const policies = (await client.query(`
        select count(*)::int n from pg_policies
        where schemaname='public' and tablename='verse_operational_rollups'`)).rows[0].n;
      assert.equal(policies, 0);
      const grants = (await client.query(`
        select grantee, privilege_type from information_schema.role_table_grants
        where table_schema='public' and table_name='verse_operational_rollups'
          and grantee in ('anon','authenticated','service_role')`)).rows;
      const service = grants.filter((g) => g.grantee === "service_role").map((g) => g.privilege_type).sort();
      assert.deepEqual([...new Set(service)], ["DELETE", "INSERT", "SELECT", "UPDATE"]);
      assert.equal(grants.filter((g) => g.grantee !== "service_role").length, 0);
    });

    // ── The artifact's own discipline ──────────────────────────────────────
    await check("the artifact drops nothing, writes no row, and alters exactly ONE table", async () => {
      const body = phase5c.replace(/--[^\n]*/g, "");
      assert.ok(!/drop column/i.test(body), "no column may be dropped");
      assert.ok(!/drop table/i.test(body), "no table may be dropped");
      assert.ok(!/\bdelete\s+from\b|\bupdate\s+public\.|\binsert\s+into\b/i.test(body),
        "no row may be written — there is no backfill, and none was possible to get wrong");
      const altered = [...body.matchAll(/alter table (?:if exists )?public\.([a-z_]+)/gi)].map((m) => m[1]);
      assert.deepEqual([...new Set(altered)], ["verse_operational_rollups"],
        "ONE table: the event store is not touched, which discharges 5a §I13 rather than managing it");
    });
  } finally {
    await client.end();
    await server.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  process.stdout.write(`\nAnalytics coordinates PostgreSQL proof: ${passed} passed, ${failed} failed\n`);
  if (failed) {
    process.stderr.write(`\nFailures:\n${failures.map((n) => `  - ${n}`).join("\n")}\n`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
