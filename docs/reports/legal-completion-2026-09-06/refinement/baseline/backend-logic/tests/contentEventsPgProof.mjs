#!/usr/bin/env node
// Command Panel V2 — Phase 5b. The migration, executed against a real
// PostgreSQL rather than described.
//
// The contract suite next door proves the RULES against an in-memory store, and
// an in-memory store proves nothing about a CHECK constraint, an identity
// column or an index. This applies Phase 3's artifact, then 5a's, then 5b's, in
// the order production saw them, on a disposable embedded server — so it proves
// the migration is applicable to the schema that actually exists rather than to
// a hand-built approximation of it.
//
// It proves the half only a database can own:
//   * the widened family CHECK admits `content` and still refuses anything else;
//   * `event_seq` is GENERATED ALWAYS, so the application cannot write a position;
//   * the sequence is monotonic in insertion order and unique;
//   * the tap's integer position exists, is nullable, and cannot be ahead of the
//     batch it came from;
//   * the whole artifact is idempotent;
//   * and the thing the brief specifically warns about — that a sequence is NOT
//     monotonic with VISIBILITY, which is why the safety horizon stays.
//
// Modelled on `serviceBindingOutletPgProof.mjs`, which is 5a's precedent.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const PHASE_3 = new URL("../scripts/sql/2026-08-19_command_panel_operational_telemetry.sql", import.meta.url);
const PHASE_5A = new URL("../scripts/sql/2026-08-19_verse_service_binding_outlet.sql", import.meta.url);
const PHASE_5B = new URL("../scripts/sql/2026-08-19_command_panel_content_events.sql", import.meta.url);

const INSERT_EVENT = `
  insert into public.verse_operational_events
    (verse_id, recipe_key, recipe_instance_id, event_family, event_name,
     target_type, target_key, outcome_class, outcome, metadata)
  values ($1, 'channel_hub', '11111111-1111-4111-8111-111111111111', $2, $3,
          $4, $5, 'neutral', 'observed', $6::jsonb)
  returning id, event_seq`;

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

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "rora-content-events-pg-"));
  const port = 55_000 + Math.floor(Math.random() * 2_000);
  const server = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "postgres",
    port,
    persistent: false,
  });

  await server.initialise();
  await server.start();

  const client = new pg.Client({
    host: "localhost", port, user: "postgres", password: "postgres", database: "postgres",
  });
  await client.connect();

  try {
    // Supabase's roles do not exist on a bare server; the artifacts grant to
    // them, so they have to exist for the grants to apply at all.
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

    const phase3 = fs.readFileSync(PHASE_3, "utf8");
    const phase5a = fs.readFileSync(PHASE_5A, "utf8");
    const phase5b = fs.readFileSync(PHASE_5B, "utf8");

    await check("Phase 3's telemetry artifact applies to a bare server", async () => {
      await client.query(phase3);
    });
    await check("Phase 5a's outlet artifact applies on top of it", async () => {
      // `notify pgrst` is meaningless without PostgREST listening; it is a
      // no-op, not an error, so the artifacts run verbatim.
      await client.query(phase5a);
    });

    await check("the content-events artifact applies to that exact schema", async () => {
      await client.query(phase5b);
    });

    await check("it is idempotent — running it a second time changes nothing and raises nothing", async () => {
      await client.query(phase5b);
      const columns = await client.query(`
        select count(*)::int n from information_schema.columns
        where table_schema='public' and table_name='verse_operational_events' and column_name='event_seq'`);
      assert.equal(columns.rows[0].n, 1, "the column must not be duplicated");
    });

    // ── The widened family CHECK ───────────────────────────────────────────
    await check("a `content` event now inserts, and every Phase 3 family still does", async () => {
      for (const [family, name, targetType, targetKey] of [
        ["content", "content.created", "verse", "post"],
        ["activity", "activity.request", "verse", "verse"],
        ["entity", "entity.snapshot", "countable_entity", "rooms"],
        ["health", "health.write", "health_signal", "message-writes"],
        ["command", "command.result", "command", "cmd"],
      ]) {
        const inserted = await client.query(INSERT_EVENT,
          [900, family, name, targetType, targetKey, JSON.stringify({ content_id: "1" })]);
        assert.equal(inserted.rowCount, 1, `${family} must insert`);
      }
    });

    await check("an undeclared family is still refused — the CHECK was widened, not removed", async () => {
      await assert.rejects(
        () => client.query(INSERT_EVENT, [900, "moderation", "content.created", "verse", "post", "{}"]),
        (error) => error.code === "23514",
      );
    });

    // ── The sequence ──────────────────────────────────────────────────────
    await check("event_seq is GENERATED ALWAYS: the application cannot write its own position", async () => {
      await assert.rejects(
        () => client.query(`
          insert into public.verse_operational_events
            (verse_id, recipe_key, recipe_instance_id, event_family, event_name,
             target_type, target_key, outcome_class, outcome, event_seq)
          values (900, 'channel_hub', '11111111-1111-4111-8111-111111111111',
                  'content', 'content.created', 'verse', 'post', 'neutral', 'observed', 1)`),
        (error) => error.code === "428C9",
      );
    });

    await check("the sequence is monotonic in insertion order and strictly increasing", async () => {
      const first = await client.query(INSERT_EVENT,
        [901, "content", "content.created", "verse", "post", JSON.stringify({ content_id: "a" })]);
      const second = await client.query(INSERT_EVENT,
        [901, "content", "content.updated", "verse", "post", JSON.stringify({ content_id: "a" })]);
      const third = await client.query(INSERT_EVENT,
        [902, "content", "content.created", "verse", "message", JSON.stringify({ content_id: "b" })]);
      const seqs = [first, second, third].map((r) => Number(r.rows[0].event_seq));
      assert.ok(seqs[0] < seqs[1] && seqs[1] < seqs[2], `not increasing: ${seqs.join(",")}`);
    });

    await check("the outlet's producer read is ordered and filtered by the sequence alone", async () => {
      const rows = await client.query(`
        select event_seq, metadata->>'content_id' cid from public.verse_operational_events
        where verse_id = 901 and event_family in ('content') order by event_seq`);
      assert.equal(rows.rowCount, 2);
      // A strict `>` on the first position serves exactly the second row.
      const after = await client.query(`
        select count(*)::int n from public.verse_operational_events
        where verse_id = 901 and event_family in ('content') and event_seq > $1`,
        [rows.rows[0].event_seq]);
      assert.equal(after.rows[0].n, 1);
    });

    await check("the index the cursor rides on exists and is the shape the read issues", async () => {
      const idx = await client.query(`
        select indexdef from pg_indexes
        where schemaname='public' and indexname='verse_operational_events_outlet_seq_idx'`);
      assert.equal(idx.rowCount, 1);
      assert.match(idx.rows[0].indexdef, /\(verse_id, event_family, event_seq\)/);
    });

    // ── THE THING THE BRIEF OVERSTATES ────────────────────────────────────
    await check("a sequence is NOT monotonic with visibility, which is why the safety horizon stays", async () => {
      // Two concurrent transactions. The FIRST takes its sequence value and
      // stays open; the SECOND takes a later one and commits. A reader now sees
      // the later position and not the earlier one — exactly the hazard 5a §I8
      // described for timestamps, unchanged by moving to an integer.
      const slow = new pg.Client({ host: "localhost", port, user: "postgres", password: "postgres", database: "postgres" });
      await slow.connect();
      try {
        await slow.query("begin");
        const held = await slow.query(INSERT_EVENT,
          [903, "content", "content.created", "verse", "post", JSON.stringify({ content_id: "slow" })]);
        const heldSeq = Number(held.rows[0].event_seq);

        const quick = await client.query(INSERT_EVENT,
          [903, "content", "content.created", "verse", "post", JSON.stringify({ content_id: "quick" })]);
        const quickSeq = Number(quick.rows[0].event_seq);
        assert.ok(quickSeq > heldSeq, "the open transaction holds the EARLIER position");

        const visible = await client.query(
          "select event_seq from public.verse_operational_events where verse_id = 903 order by event_seq");
        assert.deepEqual(visible.rows.map((r) => Number(r.event_seq)), [quickSeq],
          "the earlier position is not yet visible — a cursor advanced to the later one would skip it");

        await slow.query("commit");
        const afterCommit = await client.query(
          "select count(*)::int n from public.verse_operational_events where verse_id = 903");
        assert.equal(afterCommit.rows[0].n, 2, "and then it appears, behind the cursor");
      } finally {
        await slow.end();
      }
    });

    // ── The tap's integer position ────────────────────────────────────────
    await check("the tap stores an integer position, nullable, beside 5a's timestamps", async () => {
      const columns = await client.query(`
        select column_name, data_type, is_nullable from information_schema.columns
        where table_schema='public' and table_name='verse_service_taps'
          and column_name in ('cursor_seq','served_through_seq','cursor_at','served_through_at')
        order by column_name`);
      assert.equal(columns.rowCount, 4, "5a's timestamp columns must survive alongside the new ones");
      for (const row of columns.rows) {
        assert.equal(row.is_nullable, "YES", `${row.column_name} must stay nullable`);
      }
      const seqTypes = columns.rows.filter((r) => r.column_name.endsWith("_seq"));
      assert.deepEqual(seqTypes.map((r) => r.data_type), ["bigint", "bigint"]);
    });

    await check("an acknowledged position can never be ahead of the batch it came from", async () => {
      await client.query(`
        insert into public.verse_service_taps (verse_id, service_key, class_key, cursor_seq, served_through_seq)
        values (900, 'moderation_pipeline', 'content', 5, 9)`);
      await assert.rejects(
        () => client.query(`
          update public.verse_service_taps set cursor_seq = 12
          where verse_id = 900 and service_key = 'moderation_pipeline' and class_key = 'content'`),
        (error) => error.code === "23514",
      );
      // Nullable both ways: a tap that has never pulled has no position, and a
      // sentinel would make "never pulled" indistinguishable from "at zero".
      await client.query(`
        insert into public.verse_service_taps (verse_id, service_key, class_key)
        values (901, 'moderation_pipeline', 'content')`);
      const fresh = await client.query(`
        select cursor_seq, served_through_seq from public.verse_service_taps
        where verse_id = 901 and service_key = 'moderation_pipeline'`);
      assert.equal(fresh.rows[0].cursor_seq, null);
      assert.equal(fresh.rows[0].served_through_seq, null);
    });

    await check("nothing about Phase 3's own shape moved", async () => {
      for (const name of [
        "verse_operational_events_scope_time_idx",
        "verse_operational_events_fold_idx",
        "verse_operational_events_retention_idx",
        "verse_operational_events_correlation_uidx",
      ]) {
        const idx = await client.query(
          "select 1 from pg_indexes where schemaname='public' and indexname=$1", [name]);
        assert.equal(idx.rowCount, 1, `${name} must still exist`);
      }
      const rls = await client.query(`
        select relrowsecurity from pg_class where oid = 'public.verse_operational_events'::regclass`);
      assert.equal(rls.rows[0].relrowsecurity, true);
      const policies = await client.query(
        "select count(*)::int n from pg_policies where schemaname='public' and tablename='verse_operational_events'");
      assert.equal(policies.rows[0].n, 0, "no browser client may reach this table");
    });

    await check("the artifact touches nothing it was not authorized to touch", async () => {
      const body = fs.readFileSync(PHASE_5B, "utf8")
        .split("\n")
        .map((line) => { const i = line.indexOf("--"); return i === -1 ? line : line.slice(0, i); })
        .join("\n");
      for (const forbidden of [
        "self_verse_signal_events", "self_verse_target_signal_stats", "self_verse_interest_profiles",
        "verse_operational_rollups", "verse_service_bindings", "verse_service_results",
        "verse_moderation_reports", "verse_moderation_actions", "verse_recipe_instances",
      ]) {
        assert.ok(!new RegExp(`\\b${forbidden}\\b`).test(body),
          `the artifact must not mention ${forbidden} in executable SQL`);
      }
      assert.ok(!/drop table/i.test(body), "no table may be dropped");
      assert.ok(!/drop column/i.test(body), "no column may be dropped");
      assert.ok(!/\bdelete\b|\bupdate\s+public\.|\binsert\s+into\b/i.test(body),
        "no row may be written — there is no backfill");
      // Only the two tables the brief authorizes.
      const altered = [...body.matchAll(/alter table (?:if exists )?public\.([a-z_]+)/gi)].map((m) => m[1]);
      assert.deepEqual([...new Set(altered)].sort(),
        ["verse_operational_events", "verse_service_taps"]);
    });
  } finally {
    await client.end();
    await server.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  process.stdout.write(`\nContent events PostgreSQL proof: ${passed} passed, ${failed} failed\n`);
  if (failed) {
    process.stderr.write(`\nFailures:\n${failures.map((n) => `  - ${n}`).join("\n")}\n`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
