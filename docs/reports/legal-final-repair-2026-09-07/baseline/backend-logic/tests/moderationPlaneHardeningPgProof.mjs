#!/usr/bin/env node
// Command Panel V2 — Phase 5b.1. The moderation plane, proven against a real
// PostgreSQL rather than described.
//
// THIS SUITE EXISTS BECAUSE OF ONE SENTENCE, written by the migration that
// cured half of this defect fourteen months of phases ago:
//
//   "In-memory contract tests do not enforce DB CHECKs, so this was invisible
//    until a real-DB E2E ran."
//     — 2026-06-21_moderation_report_target_type_fix.sql
//
// That is exactly how the six Hybrid Club target types stayed broken: the
// service resolved them, the contract tests passed, and only the database said
// no. An in-memory assertion would not have caught the original defect and will
// not catch a regression, so every claim here is made against a server.
//
// It builds the moderation tables from their live shape, applies the shipped
// artifact on top, and proves what only a database can own: a nullable column,
// two widened CHECKs that did not lose their old values, a coherence rule in
// both directions, and a partial index the planner can actually use.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const MIGRATION = new URL("../scripts/sql/2026-08-20_moderation_plane_hardening.sql", import.meta.url);

// The live shape, read from the production catalog and reproduced exactly —
// including the two CHECKs the artifact is about to widen and the NOT NULLs it
// is about to drop. An approximated fixture here would prove the artifact
// against a table that does not exist.
const LIVE_SHAPE = `
create table public.verse_moderation_reports (
  id bigint generated always as identity primary key,
  verse_id bigint not null,
  channel_id bigint,
  room_id bigint,
  message_id text,
  reported_user_id bigint,
  reporter_user_id bigint not null,
  target_type text not null,
  reason text not null,
  details text,
  status text not null default 'open',
  severity text not null default 'normal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by bigint,
  resolution_note text,
  metadata jsonb not null default '{}'::jsonb,
  constraint verse_moderation_reports_severity_check
    check (severity = any (array['low','normal','high','urgent'])),
  constraint verse_moderation_reports_status_check
    check (status = any (array['open','reviewing','resolved','dismissed','escalated'])),
  constraint verse_moderation_reports_target_type_check
    check (target_type = any (array['message','channel','user','verse','post','resource'])),
  constraint verse_moderation_reports_target_present_check
    check (
      target_type = 'verse'
      or (target_type = 'message'  and message_id is not null)
      or (target_type = 'channel'  and channel_id is not null)
      or (target_type = 'user'     and reported_user_id is not null)
      or (target_type = 'post'     and message_id is not null)
      or (target_type = 'resource' and message_id is not null)
    )
);

create index verse_moderation_reports_verse_status_created_idx
  on public.verse_moderation_reports (verse_id, status, created_at desc);
create index verse_moderation_reports_verse_channel_created_idx
  on public.verse_moderation_reports (verse_id, channel_id, created_at desc);
create index verse_moderation_reports_reported_user_idx
  on public.verse_moderation_reports (reported_user_id, created_at desc);
create index verse_moderation_reports_reporter_user_idx
  on public.verse_moderation_reports (reporter_user_id, created_at desc);

create table public.verse_moderation_actions (
  id bigint generated always as identity primary key,
  report_id bigint not null references public.verse_moderation_reports(id) on delete cascade,
  verse_id bigint not null,
  actor_user_id bigint not null,
  action text not null,
  from_status text,
  to_status text,
  note text,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create index verse_moderation_actions_report_created_idx
  on public.verse_moderation_actions (report_id, created_at desc);
create index verse_moderation_actions_verse_created_idx
  on public.verse_moderation_actions (verse_id, created_at desc);
create index verse_moderation_actions_actor_created_idx
  on public.verse_moderation_actions (actor_user_id, created_at desc);
`;

const NEW_TARGET_TYPES = [
  "prompt", "prompt_response", "presence_trace",
  "hearth_drop", "cadence", "open_hours_featured_response",
];
const ORIGINAL_TARGET_TYPES = ["message", "channel", "user", "verse", "post", "resource"];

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
 * Run a statement that is expected to be refused, and return the SQLSTATE.
 *
 * No savepoint: the client is in autocommit, so each statement is its own
 * transaction and a failure poisons nothing. Wrapping these in `SAVEPOINT`
 * would itself raise 25P01 (no transaction in progress) and every assertion
 * would then compare the wrong code — which is precisely the class of quiet
 * wrongness this suite exists to catch.
 */
async function rejects(client, sql, params = []) {
  try {
    await client.query(sql, params);
    return null;
  } catch (error) {
    return String(error.code);
  }
}

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "rora-mod-hardening-pg-"));
  const port = 57_000 + Math.floor(Math.random() * 2_000);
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
    await client.query(LIVE_SHAPE);

    // ── The defect, reproduced before it is fixed ─────────────────────────
    await check("BEFORE: a hearth_drop report is refused by the live CHECK — the bug users hit", async () => {
      const code = await rejects(client, `
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, target_type, reason)
        values (900, 'drop-1', 7, 'hearth_drop', 'spam')`);
      assert.equal(code, "23514", "this is the 23514 the service turns into a 500");
    });

    await check("BEFORE: a report cannot be filed without naming a person", async () => {
      const code = await rejects(client, `
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, target_type, reason)
        values (900, 'post-1', null, 'post', 'spam')`);
      assert.equal(code, "23502", "NOT NULL — the constraint 5b had to work around");
    });

    // ── Apply ─────────────────────────────────────────────────────────────
    const migration = fs.readFileSync(MIGRATION, "utf8");
    await check("the artifact applies to the live table shape", async () => {
      await client.query(migration);
    });

    await check("it is idempotent — a second run changes nothing and raises nothing", async () => {
      await client.query(migration);
      const columns = await client.query(`
        select count(*)::int n from information_schema.columns
        where table_schema='public' and table_name='verse_moderation_reports'
          and column_name in ('reporter_type','reporter_ref')`);
      assert.equal(columns.rows[0].n, 2, "the columns must not be duplicated or lost");
    });

    // ── §1.2 — the six target types, the real-database assertion ─────────
    await check("AFTER: all six Hybrid Club target types now insert", async () => {
      for (const type of NEW_TARGET_TYPES) {
        const inserted = await client.query(`
          insert into public.verse_moderation_reports
            (verse_id, message_id, reporter_user_id, target_type, reason)
          values (900, $2, 7, $1, 'spam') returning id, reporter_type`, [type, `obj-${type}`]);
        assert.equal(inserted.rowCount, 1, `${type} must insert`);
        assert.equal(inserted.rows[0].reporter_type, "user",
          "an existing writer that says nothing still files a user report");
      }
    });

    await check("AFTER: the original six still insert — the CHECK was widened, not replaced", async () => {
      for (const [type, extra] of [
        ["message", { message_id: "m1" }],
        ["channel", { channel_id: 5 }],
        ["user", { reported_user_id: 9 }],
        ["verse", {}],
        ["post", { message_id: "p1" }],
        ["resource", { message_id: "r1" }],
      ]) {
        const inserted = await client.query(`
          insert into public.verse_moderation_reports
            (verse_id, message_id, channel_id, reported_user_id, reporter_user_id, target_type, reason)
          values (900, $1, $2, $3, 7, $4, 'spam') returning id`,
          [extra.message_id ?? null, extra.channel_id ?? null, extra.reported_user_id ?? null, type]);
        assert.equal(inserted.rowCount, 1, `${type} must still insert`);
      }
      assert.equal(ORIGINAL_TARGET_TYPES.length, 6);
    });

    await check("AFTER: an invented target type is still refused", async () => {
      assert.equal(await rejects(client, `
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, target_type, reason)
        values (900, 'x', 7, 'invented_kind', 'spam')`), "23514");
    });

    await check("AFTER: target_present widened in step — a new kind with no object id is refused", async () => {
      for (const type of NEW_TARGET_TYPES) {
        assert.equal(await rejects(client, `
          insert into public.verse_moderation_reports
            (verse_id, message_id, reporter_user_id, target_type, reason)
          values (900, null, 7, $1, 'spam')`, [type]), "23514",
          `${type} with no object id must be refused by target_present`);
      }
    });

    // ── §1.1 — the non-human reporter ────────────────────────────────────
    await check("a machine files a report with NO person named anywhere on it", async () => {
      const report = await client.query(`
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, reporter_type, reporter_ref, target_type, reason)
        values (900, 'drop-9', null, 'service', 'moderation_pipeline', 'hearth_drop', 'spam')
        returning id, reporter_user_id, reporter_type, reporter_ref`);
      assert.equal(report.rows[0].reporter_user_id, null);
      assert.equal(report.rows[0].reporter_type, "service");
      assert.equal(report.rows[0].reporter_ref, "moderation_pipeline");

      const action = await client.query(`
        insert into public.verse_moderation_actions
          (report_id, verse_id, actor_user_id, actor_type, actor_ref, action, to_status)
        values ($1, 900, null, 'service', 'moderation_pipeline', 'created', 'open')
        returning actor_user_id, actor_type, actor_ref`, [report.rows[0].id]);
      assert.equal(action.rows[0].actor_user_id, null, "the action row too — the defect moved nowhere");
      assert.equal(action.rows[0].actor_type, "service");
    });

    await check("the coherence rule holds in BOTH directions, on both tables", async () => {
      // A service report may not carry a person's id…
      assert.equal(await rejects(client, `
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, reporter_type, reporter_ref, target_type, reason)
        values (900, 'x', 42, 'service', 'svc', 'post', 'spam')`), "23514");
      // …a user report may not omit one…
      assert.equal(await rejects(client, `
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, reporter_type, target_type, reason)
        values (900, 'x', null, 'user', 'post', 'spam')`), "23514");
      // …a user report may not carry a ref instead…
      assert.equal(await rejects(client, `
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, reporter_type, reporter_ref, target_type, reason)
        values (900, 'x', 7, 'user', 'svc', 'post', 'spam')`), "23514");
      // …a non-user report may not omit its ref…
      assert.equal(await rejects(client, `
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, reporter_type, target_type, reason)
        values (900, 'x', null, 'operator', 'post', 'spam')`), "23514");
      // …and the same rule governs the action row.
      const anyReport = (await client.query(
        "select id from public.verse_moderation_reports limit 1")).rows[0];
      assert.equal(await rejects(client, `
        insert into public.verse_moderation_actions
          (report_id, verse_id, actor_user_id, actor_type, actor_ref, action)
        values ($1, 900, 42, 'service', 'svc', 'created')`, [anyReport.id]), "23514");
    });

    await check("the reporter vocabulary is closed", async () => {
      assert.equal(await rejects(client, `
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, reporter_type, reporter_ref, target_type, reason)
        values (900, 'x', null, 'robot', 'r2d2', 'post', 'spam')`), "23514");
      // …and `operator` is admitted, so an operator-filed report needs no
      // further migration when the Admin work arrives.
      const operator = await client.query(`
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, reporter_type, reporter_ref, target_type, reason)
        values (900, 'x', null, 'operator', 'op-42', 'post', 'spam') returning id`);
      assert.equal(operator.rowCount, 1);
    });

    // ── §1.3 — the dedupe index ──────────────────────────────────────────
    await check("the dedupe index is partial on the unresolved statuses", async () => {
      const idx = (await client.query(`
        select indexdef from pg_indexes where schemaname='public'
          and indexname='verse_moderation_reports_dedupe_idx'`)).rows[0];
      assert.ok(idx, "the index must exist");
      assert.match(idx.indexdef, /\(verse_id, target_type, message_id\)/);
      assert.match(idx.indexdef, /WHERE/i);
      for (const status of ["open", "reviewing", "escalated"]) {
        assert.ok(idx.indexdef.includes(`'${status}'`), `the predicate must include ${status}`);
      }
      for (const status of ["resolved", "dismissed"]) {
        assert.ok(!idx.indexdef.includes(`'${status}'`),
          `${status} must NOT be indexed — those rows accumulate forever and are never read by the dedupe`);
      }
    });

    await check("THE PLANNER ACTUALLY USES IT for the exact query the finding writer issues", async () => {
      // A partial index the planner cannot match is decoration. This runs the
      // real predicate and reads the plan rather than assuming.
      await client.query("analyze public.verse_moderation_reports");
      await client.query("set enable_seqscan = off");
      const plan = await client.query(`
        explain (format json)
        select id, status from public.verse_moderation_reports
        where verse_id = 900 and target_type = 'hearth_drop' and message_id = 'drop-9'
          and status in ('open','reviewing','escalated')
        limit 1`);
      const text = JSON.stringify(plan.rows[0]["QUERY PLAN"]);
      assert.ok(text.includes("verse_moderation_reports_dedupe_idx"),
        `the dedupe index must be chosen; plan was ${text}`);
      await client.query("set enable_seqscan = on");
    });

    // ── Nothing else moved ───────────────────────────────────────────────
    await check("every pre-existing index survived", async () => {
      for (const name of [
        "verse_moderation_reports_verse_status_created_idx",
        "verse_moderation_reports_verse_channel_created_idx",
        "verse_moderation_reports_reported_user_idx",
        "verse_moderation_reports_reporter_user_idx",
        "verse_moderation_actions_report_created_idx",
        "verse_moderation_actions_verse_created_idx",
        "verse_moderation_actions_actor_created_idx",
      ]) {
        const found = await client.query(
          "select 1 from pg_indexes where schemaname='public' and indexname=$1", [name]);
        assert.equal(found.rowCount, 1, `${name} must still exist`);
      }
      // The status and severity vocabularies are untouched.
      assert.equal(await rejects(client, `
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, target_type, reason, status)
        values (900, 'x', 7, 'post', 'spam', 'invented')`), "23514");
      assert.equal(await rejects(client, `
        insert into public.verse_moderation_reports
          (verse_id, message_id, reporter_user_id, target_type, reason, severity)
        values (900, 'x', 7, 'post', 'spam', 'catastrophic')`), "23514");
    });

    await check("the artifact touches nothing it was not authorized to touch", async () => {
      const body = migration.split("\n")
        .map((line) => { const i = line.indexOf("--"); return i === -1 ? line : line.slice(0, i); })
        .join("\n");
      for (const forbidden of [
        "self_verse_signal_events", "self_verse_target_signal_stats", "self_verse_interest_profiles",
        "verse_operational_events", "verse_operational_rollups",
        "verse_service_bindings", "verse_service_taps", "verse_service_results",
        "verse_recipe_instances", "runtime_flags", "content_reports", "moderation_subject_state",
      ]) {
        assert.ok(!new RegExp(`\\b${forbidden}\\b`).test(body),
          `the artifact must not mention ${forbidden} in executable SQL`);
      }
      assert.ok(!/drop table|drop column|drop index/i.test(body), "nothing may be dropped");
      assert.ok(!/\binsert into\b|\bupdate public\.|\bdelete from\b/i.test(body),
        "no row may be written — there is no backfill");
      const altered = [...body.matchAll(/alter table (?:if exists )?public\.([a-z_]+)/gi)].map((m) => m[1]);
      assert.deepEqual([...new Set(altered)].sort(),
        ["verse_moderation_actions", "verse_moderation_reports"]);
    });
  } finally {
    await client.end();
    await server.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  process.stdout.write(`\nModeration plane hardening PostgreSQL proof: ${passed} passed, ${failed} failed\n`);
  if (failed) {
    process.stderr.write(`\nFailures:\n${failures.map((n) => `  - ${n}`).join("\n")}\n`);
    process.exit(1);
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
