#!/usr/bin/env node
// Command Panel V2 — Phase 5a. The outlet artifact, executed against a real
// PostgreSQL rather than grepped.
//
// The contract suite next door proves the RULES against an in-memory store, and
// an in-memory store proves nothing about a CHECK constraint or a GRANT. This
// runs the exact shipped artifact on a disposable embedded server and proves the
// half only the database can own: idempotency, compare-and-set, replay,
// the three-state shape, retention shape, RLS, and who may execute the
// lifecycle authority.
//
// Modelled on `designStudioBindingLifecyclePgProof.mjs`, which is the
// repository's precedent for proving a service-role-only lifecycle function.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const MIGRATION = new URL("../scripts/sql/2026-08-19_verse_service_binding_outlet.sql", import.meta.url);

const CALL_SQL = `SELECT * FROM public.apply_verse_service_binding_lifecycle(
  $1::bigint, $2::text, $3::text, $4::text, $5::text,
  $6::text, $7::integer, $8::text, $9::text[], $10::text, $11::bigint, $12::text
)`;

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

function args({
  verseId,
  serviceKey = "pulse",
  action,
  expectedState = null,
  nextState,
  serviceVersion = "1.0.0",
  outletSchemaVersion = 1,
  attachmentMode = "owner",
  grantedClasses = ["operations"],
  actor = "user:7",
  actorUserId = 7,
  reason = null,
}) {
  return [
    verseId, serviceKey, action, expectedState, nextState,
    serviceVersion, outletSchemaVersion, attachmentMode, grantedClasses,
    actor, actorUserId, reason,
  ];
}

const call = async (client, params) => (await client.query(CALL_SQL, args(params))).rows[0];

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "verse-service-outlet-pg-"));
const port = 56000 + Math.floor(Math.random() * 7000);
const engine = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: false,
});

await engine.initialise();
await engine.start();
await engine.createDatabase("verse_service_outlet");
const connection = {
  host: "localhost", port, user: "postgres", password: "postgres", database: "verse_service_outlet",
};
const admin = new pg.Client(connection);
await admin.connect();

async function newClient(role = null) {
  const client = new pg.Client(connection);
  await client.connect();
  if (role) await client.query(`SET ROLE ${role}`);
  return client;
}

try {
  await admin.query("CREATE ROLE anon NOLOGIN");
  await admin.query("CREATE ROLE authenticated NOLOGIN");
  await admin.query("CREATE ROLE service_role NOLOGIN BYPASSRLS");
  await admin.query("GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role");
  // The harness stands in for the two pre-existing tables the artifact writes
  // into. Production already grants the service role on them; the artifact must
  // not, and does not, try to.
  await admin.query("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role");
  await admin.query(`
    CREATE TABLE public.verses (
      verse_id bigint PRIMARY KEY,
      owner_user_id bigint,
      is_predefined boolean NOT NULL DEFAULT false,
      status text NOT NULL DEFAULT 'active'
    );
    CREATE TABLE public.verse_owner_audit_events (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES public.verses(verse_id),
      actor_user_id bigint,
      actor_subaccount_id bigint,
      action_type text NOT NULL,
      target_type text,
      target_id text,
      summary text,
      before_state jsonb,
      after_state jsonb,
      impact jsonb,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      trace_id text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    INSERT INTO public.verses (verse_id, owner_user_id) VALUES (5100, 7), (5101, 7), (5102, 7), (5103, 7);
    INSERT INTO public.verses (verse_id, owner_user_id, is_predefined) VALUES (5199, NULL, true);
  `);

  const migrationSql = fs.readFileSync(MIGRATION, "utf8");
  await admin.query(migrationSql);

  await check("the artifact applies, and re-applies with no drift", async () => {
    await admin.query(migrationSql);
    const tables = (await admin.query(`
      SELECT c.relname, c.relrowsecurity
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE 'verse_service_%'
       ORDER BY 1`)).rows;
    assert.deepEqual(tables.map((row) => row.relname),
      ["verse_service_bindings", "verse_service_results", "verse_service_taps"]);
    assert.ok(tables.every((row) => row.relrowsecurity === true), "RLS must be on for all three");
    const policies = (await admin.query(
      "SELECT count(*)::int n FROM pg_policies WHERE tablename LIKE 'verse_service_%'")).rows[0].n;
    assert.equal(policies, 0, "RLS with zero policies is what keeps a browser client out entirely");
  });

  await check("only service_role reaches the tables; anon and authenticated get nothing", async () => {
    for (const table of ["verse_service_bindings", "verse_service_taps", "verse_service_results"]) {
      const row = (await admin.query(`SELECT
        has_table_privilege('service_role', $1, 'SELECT') s_sel,
        has_table_privilege('service_role', $1, 'INSERT') s_ins,
        has_table_privilege('service_role', $1, 'UPDATE') s_upd,
        has_table_privilege('service_role', $1, 'DELETE') s_del,
        has_table_privilege('anon', $1, 'SELECT') a_sel,
        has_table_privilege('authenticated', $1, 'SELECT') u_sel`, [`public.${table}`])).rows[0];
      assert.deepEqual(row, {
        s_sel: true, s_ins: true, s_upd: true, s_del: true, a_sel: false, u_sel: false,
      }, `${table} privileges`);
    }
  });

  await check("the lifecycle authority is SECURITY DEFINER, search-path pinned, service_role only", async () => {
    const row = (await admin.query(`SELECT p.prosecdef, p.proconfig,
        has_function_privilege('service_role', p.oid, 'EXECUTE') service,
        has_function_privilege('anon', p.oid, 'EXECUTE') anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') authenticated,
        has_function_privilege('public', p.oid, 'EXECUTE') public
        FROM pg_proc p WHERE p.proname='apply_verse_service_binding_lifecycle'`)).rows[0];
    assert.equal(row.prosecdef, true);
    assert.ok(row.proconfig.includes("search_path=pg_catalog, public"));
    assert.equal(row.service, true);
    assert.equal(row.anon, false);
    assert.equal(row.authenticated, false);
    assert.equal(row.public, false);
  });

  const service = await newClient("service_role");

  await check("attach writes the binding and its audit row in one transaction", async () => {
    const row = await call(service, { verseId: 5100, action: "attach", nextState: "active" });
    assert.equal(row.binding_state, "active");
    assert.equal(row.replayed, false);
    const audit = (await service.query(
      "SELECT action_type, target_type, target_id, before_state, after_state FROM public.verse_owner_audit_events WHERE verse_id=5100")).rows;
    assert.equal(audit.length, 1);
    assert.equal(audit[0].action_type, "owner.service_binding.attached");
    assert.equal(audit[0].target_type, "verse_service_binding");
    assert.equal(audit[0].target_id, "pulse");
    assert.deepEqual(audit[0].before_state, { state: "absent" });
    assert.equal(audit[0].after_state.state, "active");
  });

  await check("an identical re-attach is a replay: it returns replayed and writes nothing", async () => {
    const before = (await service.query(
      "SELECT count(*)::int n FROM public.verse_owner_audit_events WHERE verse_id=5100")).rows[0].n;
    const row = await call(service, {
      verseId: 5100, action: "attach", expectedState: "active", nextState: "active",
    });
    assert.equal(row.replayed, true);
    const after = (await service.query(
      "SELECT count(*)::int n FROM public.verse_owner_audit_events WHERE verse_id=5100")).rows[0].n;
    assert.equal(after, before, "a replay must not write a second audit row");
  });

  await check("compare-and-set refuses a transition whose expected state has moved underneath it", async () => {
    await assert.rejects(
      call(service, { verseId: 5100, action: "pause", expectedState: "paused", nextState: "paused" }),
      (error) => error.code === "VSB03",
    );
    await assert.rejects(
      call(service, { verseId: 5100, action: "attach", expectedState: null, nextState: "active" }),
      (error) => error.code === "VSB03",
    );
    await assert.rejects(
      call(service, { verseId: 5101, action: "pause", expectedState: "active", nextState: "paused" }),
      (error) => error.code === "VSB02",
    );
  });

  // VERSE-B6S2 (iMac SR-C8F-01): a SUCCESSFUL pause and resume, each followed
  // by a fresh read of the binding row itself (not only the function's answer).
  await check("pause then resume an active binding: each reads back from verse_service_bindings, with one audit row each", async () => {
    const state = async () => (await service.query(
      "SELECT state FROM public.verse_service_bindings WHERE verse_id=5100 AND service_key='pulse'")).rows[0]?.state;
    const audits = async () => (await service.query(
      "SELECT count(*)::int n FROM public.verse_owner_audit_events WHERE verse_id=5100")).rows[0].n;
    assert.equal(await state(), "active");
    const before = await audits();
    await call(service, { verseId: 5100, action: "pause", expectedState: "active", nextState: "paused" });
    assert.equal(await state(), "paused", "pause reads back paused");
    assert.equal(await audits(), before + 1, "pause writes one audit row");
    await call(service, { verseId: 5100, action: "resume", expectedState: "paused", nextState: "active" });
    assert.equal(await state(), "active", "resume reads back active");
    assert.equal(await audits(), before + 2, "resume writes one audit row");
  });

  await check("a predefined or inactive Verse is not a binding target", async () => {
    await assert.rejects(
      call(service, { verseId: 5199, action: "attach", nextState: "active" }),
      (error) => error.code === "VSB02",
    );
    await assert.rejects(
      call(service, { verseId: 999999, action: "attach", nextState: "active" }),
      (error) => error.code === "VSB02",
    );
  });

  await check("detach clears the cursors and keeps the results", async () => {
    await service.query(`INSERT INTO public.verse_service_taps
      (verse_id, service_key, class_key, cursor_at, cursor_id)
      VALUES (5100, 'pulse', 'operations', now(), gen_random_uuid())`);
    await service.query(`INSERT INTO public.verse_service_results
      (verse_id, service_key, result_key, result_kind, bucket_kind, bucket_start,
       value_state, value_numeric, computed_at)
      VALUES (5100, 'pulse', 'pulse.items_seen', 'counter', 'current', to_timestamp(0), 'ok', 3, now())`);

    await call(service, { verseId: 5100, action: "detach", expectedState: "active", nextState: "detached" });

    const taps = (await service.query(
      "SELECT count(*)::int n FROM public.verse_service_taps WHERE verse_id=5100")).rows[0].n;
    const results = (await service.query(
      "SELECT count(*)::int n FROM public.verse_service_results WHERE verse_id=5100")).rows[0].n;
    assert.equal(taps, 0, "a detached binding must not keep a position");
    assert.equal(results, 1, "results are the Verse's data and survive detach");

    const impact = (await service.query(
      `SELECT impact FROM public.verse_owner_audit_events
        WHERE verse_id=5100 AND action_type='owner.service_binding.detached'`)).rows[0].impact;
    assert.deepEqual(impact, { resultsPreserved: true, cursorsCleared: true });
  });

  await check("re-attaching a detached binding is allowed and starts a fresh position", async () => {
    const row = await call(service, {
      verseId: 5100, action: "attach", expectedState: "detached", nextState: "active",
    });
    assert.equal(row.binding_state, "active");
    assert.equal(row.replayed, false);
  });

  await check("a result may not carry a value unless it is `ok`", async () => {
    await assert.rejects(
      service.query(`INSERT INTO public.verse_service_results
        (verse_id, service_key, result_key, result_kind, bucket_kind, bucket_start,
         value_state, reason, value_numeric, computed_at)
        VALUES (5101, 'pulse', 'pulse.items_seen', 'counter', 'current', to_timestamp(0),
                'unavailable', 'read_failed', 0, now())`),
      (error) => error.code === "23514",
    );
    await assert.rejects(
      service.query(`INSERT INTO public.verse_service_results
        (verse_id, service_key, result_key, result_kind, bucket_kind, bucket_start,
         value_state, computed_at)
        VALUES (5101, 'pulse', 'pulse.items_seen', 'counter', 'current', to_timestamp(0), 'ok', now())`),
      (error) => error.code === "23514",
    );
    const honest = await service.query(`INSERT INTO public.verse_service_results
      (verse_id, service_key, result_key, result_kind, bucket_kind, bucket_start,
       value_state, reason, computed_at)
      VALUES (5101, 'pulse', 'pulse.items_seen', 'counter', 'current', to_timestamp(0),
              'unavailable', 'read_failed', now()) RETURNING value_numeric`);
    assert.equal(honest.rows[0].value_numeric, null);
  });

  await check("a `state` result stores a token and a numeric result does not", async () => {
    await assert.rejects(
      service.query(`INSERT INTO public.verse_service_results
        (verse_id, service_key, result_key, result_kind, bucket_kind, bucket_start,
         value_state, value_numeric, computed_at)
        VALUES (5101, 'pulse', 'pulse.posture', 'state', 'current', to_timestamp(0), 'ok', 1, now())`),
      (error) => error.code === "23514",
    );
    await service.query(`INSERT INTO public.verse_service_results
      (verse_id, service_key, result_key, result_kind, bucket_kind, bucket_start,
       value_state, value_state_token, computed_at)
      VALUES (5101, 'pulse', 'pulse.posture', 'state', 'current', to_timestamp(0), 'ok', 'beating', now())`);
  });

  await check("retention shape: a current row carries no expiry and a bucketed row must", async () => {
    await assert.rejects(
      service.query(`INSERT INTO public.verse_service_results
        (verse_id, service_key, result_key, result_kind, bucket_kind, bucket_start,
         value_state, value_numeric, computed_at, retain_until)
        VALUES (5102, 'pulse', 'pulse.items_seen', 'counter', 'current', to_timestamp(0), 'ok', 1, now(), now())`),
      (error) => error.code === "23514",
    );
    await assert.rejects(
      service.query(`INSERT INTO public.verse_service_results
        (verse_id, service_key, result_key, result_kind, bucket_kind, bucket_start,
         value_state, value_numeric, computed_at)
        VALUES (5102, 'pulse', 'pulse.items_seen', 'counter', 'day', now(), 'ok', 1, now())`),
      (error) => error.code === "23514",
    );
  });

  await check("the granted-class array is shape-checked without naming a single class", async () => {
    await assert.rejects(
      call(service, { verseId: 5102, action: "attach", nextState: "active", grantedClasses: ["Operations"] }),
      (error) => error.code === "23514",
    );
    await assert.rejects(
      call(service, { verseId: 5102, action: "attach", nextState: "active", grantedClasses: [] }),
      (error) => error.code === "VSB01",
    );
    // A class this phase does not ship is accepted by the DATABASE, which is the
    // point: registering a new data class must be a registration, never a
    // migration. The application registry is what refuses an unknown class.
    const row = await call(service, {
      verseId: 5102, action: "attach", nextState: "active", grantedClasses: ["content", "operations"],
    });
    assert.equal(row.binding_state, "active");
  });

  await check("a binding carries no recipe coordinate at all", async () => {
    const columns = (await admin.query(`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema='public' AND table_name='verse_service_bindings' ORDER BY 1`)).rows
      .map((row) => row.column_name);
    assert.ok(!columns.some((name) => /recipe/.test(name)),
      "a binding must survive a recipe migration and its consumer must not know the recipe");
    assert.ok(columns.includes("granted_classes"));
    assert.ok(columns.includes("outlet_schema_version"));
  });

  await check("the tap cursor columns are nullable, so `never pulled` is not a sentinel", async () => {
    const rows = (await admin.query(`
      SELECT column_name, is_nullable FROM information_schema.columns
       WHERE table_schema='public' AND table_name='verse_service_taps'
         AND column_name IN ('cursor_at','cursor_id','served_through_at','gap_acknowledged_at')
       ORDER BY 1`)).rows;
    assert.equal(rows.length, 4);
    assert.ok(rows.every((row) => row.is_nullable === "YES"));
  });

  await check("an authenticated client cannot execute the authority or read a binding through RLS", async () => {
    const client = await newClient("authenticated");
    try {
      await assert.rejects(
        call(client, { verseId: 5103, action: "attach", nextState: "active" }),
        (error) => error.code === "42501",
      );
      await assert.rejects(
        client.query("SELECT * FROM public.verse_service_bindings"),
        (error) => error.code === "42501",
      );
    } finally {
      await client.end();
    }
  });

  await service.end();
} finally {
  try { await admin.end(); } catch { /* disposable harness cleanup */ }
  try { await engine.stop(); } catch { /* disposable harness cleanup */ }
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* disposable harness cleanup */ }
}

process.stdout.write(`\nVerse service outlet PostgreSQL proof: ${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
