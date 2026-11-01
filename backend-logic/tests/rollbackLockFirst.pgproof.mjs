// PLATFORM-SWEEP PS-SEC-DB-063 (release 2.2; the PS-SEC-DB-721 pattern in older rollbacks): the rollbacks of
// migrations 01, 04, 06, 11, 12 and 13 check that a table is empty before dropping it. Each now locks every
// guarded table that exists BEFORE its guard reads, holds the locks to COMMIT, and forces READ COMMITTED so the
// guard's snapshot is taken after the locks. This proof runs the EXACT rollback files, each against the minimal
// schema it needs (every other object it touches is dropped IF EXISTS), on a disposable postgres:17 with three
// connections and one synthetic row. No production connection.
//
// Per rollback:
//   1. the lock block precedes the guard and names every table the guard reads;
//   2. a write in flight when the exact file starts (session default read committed, then repeatable read):
//      the rollback waits at its lock, the write commits, the guard refuses, the table and the row are kept;
//   3. control A: the same file without the lock block (the 2.1 order) drops the committed row with the table;
//   4. control B (for 01, 06 and 11): the lock block kept but a plain BEGIN under a repeatable-read session also
//      loses the row, so the forced READ COMMITTED is load-bearing;
//   5. an empty table rolls back, and a second run on the rolled-back schema behaves as before (absent tables
//      are skipped by the lock block exactly as the guard skips them).
//
//   node tests/rollbackLockFirst.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (pattern) => {
  const dir = new URL("../scripts/sql/", import.meta.url);
  const names = readdirSync(dir).filter((n) => n.startsWith("PLATFORM_SWEEP_") && n.endsWith(pattern));
  assert.equal(names.length, 1, `exactly one rollback for ${pattern}`);
  const [name] = names;
  return { name, text: readFileSync(new URL(name, dir), "utf8").replace(/\r/g, "") };
};

const ID = "id bigserial PRIMARY KEY";
const SPECS = [
  { n: "01", pattern: "_01_known_content_evidence.rollback.sql", table: "child_safety_known_content_evidence",
    setup: `CREATE TABLE public.rora (id bigint PRIMARY KEY);
      CREATE TABLE public.child_safety_cases (${ID}, subject_type text NOT NULL);
      CREATE TABLE public.child_safety_known_content_evidence (${ID}, uploader_user_id bigint, vendor_test boolean NOT NULL DEFAULT false, preserve_until timestamptz);
      CREATE TABLE public.child_safety_evidence_access_log (${ID});
      CREATE TABLE public.child_safety_known_content_alerts (${ID});`,
    write: "INSERT INTO public.child_safety_known_content_evidence (uploader_user_id, preserve_until) VALUES (1, now() + interval '365 days')",
    refusal: /known_content_evidence_present/, controlB: true },
  { n: "04", pattern: "_04_known_content_pending.rollback.sql", table: "child_safety_known_content_pending",
    setup: `CREATE TABLE public.child_safety_known_content_evidence (${ID}, uploader_user_id bigint, vendor_test boolean NOT NULL DEFAULT false, preserve_until timestamptz);
      CREATE TABLE public.child_safety_known_content_pending (${ID});`,
    write: "INSERT INTO public.child_safety_known_content_pending DEFAULT VALUES", refusal: /known_content_pending_present/ },
  { n: "06", pattern: "_06_takedown_requests.rollback.sql", table: "takedown_requests",
    setup: `CREATE TABLE public.takedown_requests (${ID}); CREATE TABLE public.takedown_removal_runs (${ID});
      CREATE TABLE public.takedown_removal_work (${ID}); CREATE TABLE public.takedown_removal_hashes (${ID});`,
    write: "INSERT INTO public.takedown_requests DEFAULT VALUES", refusal: /takedown_requests_not_empty/, controlB: true },
  { n: "11", pattern: "_11_held_texts.rollback.sql", table: "held_texts",
    setup: `CREATE TABLE public.held_texts (${ID});`,
    write: "INSERT INTO public.held_texts DEFAULT VALUES", refusal: /held_texts has rows/, controlB: true },
  { n: "12", pattern: "_12_parent_links.rollback.sql", table: "parent_links",
    setup: `CREATE TABLE public.parent_links (${ID}); CREATE TABLE public.parent_link_events (${ID});`,
    write: "INSERT INTO public.parent_links DEFAULT VALUES", refusal: /parent_links has rows/ },
  { n: "13", pattern: "_13_parent_controls.rollback.sql", table: "parent_link_controls",
    setup: `CREATE TABLE public.parent_links (${ID}); CREATE TABLE public.parent_link_controls (${ID});
      CREATE TABLE public.account_usage_days (${ID}); CREATE TABLE public.account_usage_sessions (${ID});
      CREATE TABLE public.rora_main_settings (user_id bigint PRIMARY KEY, settings jsonb NOT NULL DEFAULT '{}', updated_at timestamptz);`,
    write: "INSERT INTO public.parent_link_controls DEFAULT VALUES", refusal: /parent controls or usage rows exist/ },
];

const BEGIN_MARK = "-- PS-SEC-DB-063 lock-first: begin\n";
const END_MARK = "-- PS-SEC-DB-063 lock-first: end\n";
const withoutLock = (text) => {
  const a = text.indexOf(BEGIN_MARK), b = text.indexOf(END_MARK);
  assert.ok(a > 0 && b > a, "lock block markers");
  return text.slice(0, a) + text.slice(b + END_MARK.length);
};
const plainBegin = (text) => text.replace("BEGIN ISOLATION LEVEL READ COMMITTED;\n", "BEGIN;\n");

const box = await startDisposablePostgres("rollback-lock-first", { image: "postgres:17" });
const observer = new pg.Client({ connectionString: box.connectionString });
const writer = new pg.Client({ connectionString: box.connectionString });
const reverter = new pg.Client({ connectionString: box.connectionString });
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const settle = (p) => p.then(() => ({ ok: true }), (e) => ({ ok: false, code: e.code, message: e.message }));
const exists = async (table) => (await observer.query("SELECT to_regclass($1) IS NOT NULL AS e", [`public.${table}`])).rows[0].e;
const rows = async (table) => (await observer.query(`SELECT count(*)::int n FROM public.${table}`)).rows[0].n;
async function reset(spec) {
  await observer.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await observer.query(spec.setup);
}
async function waitingPid(pid) {
  for (let i = 0; i < 300; i += 1) {
    const r = await observer.query("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE pid = $1 AND NOT granted) AS w", [pid]);
    if (r.rows[0].w) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("the rollback never waited behind the writer");
}
// One race: the writer's row is in flight when `sql` starts on the reverter; returns the rollback's outcome.
async function race(spec, sql, { isolation = "READ COMMITTED" } = {}) {
  await reset(spec);
  await reverter.query(`SET SESSION CHARACTERISTICS AS TRANSACTION ISOLATION LEVEL ${isolation}`);
  await writer.query("BEGIN");
  try {
    await writer.query(spec.write);
    const pending = settle(reverter.query(sql));
    try {
      await waitingPid(reverterPid);
    } catch (error) {
      // Never leave the writer's transaction open (the next reset would wait for it).
      await writer.query("ROLLBACK").catch(() => {});
      const early = await pending;
      throw new Error(`${error.message}; the rollback ended first: ${early.ok ? "ok" : `${early.code} ${early.message}`}`);
    }
    await writer.query("COMMIT");
    return await pending;
  } finally {
    await writer.query("ROLLBACK").catch(() => {});
    await reverter.query("ROLLBACK").catch(() => {});
    await reverter.query("SET SESSION CHARACTERISTICS AS TRANSACTION ISOLATION LEVEL READ COMMITTED");
  }
}

let reverterPid;
try {
  await observer.connect(); await writer.connect(); await reverter.connect();
  reverterPid = (await reverter.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
  // Some rollbacks restore function texts that reference tables the minimal schema leaves out.
  await reverter.query("SET check_function_bodies = off");

  for (const spec of SPECS) {
    const { name, text } = SQL(spec.pattern);

    await step(`${spec.n}: the lock block follows BEGIN ISOLATION LEVEL READ COMMITTED and precedes the guard, naming every guarded table (${name})`, async () => {
      assert.ok(text.includes("BEGIN ISOLATION LEVEL READ COMMITTED;\nSET LOCAL lock_timeout = '5s';\n" + BEGIN_MARK));
      const lockBlock = text.slice(text.indexOf(BEGIN_MARK), text.indexOf(END_MARK));
      const guardStart = text.indexOf("DO $$", text.indexOf(END_MARK));
      const guardEnd = text.indexOf("END $$;", guardStart);
      assert.ok(guardStart > text.indexOf(END_MARK));
      const guard = text.slice(guardStart, guardEnd);
      const guarded = [...new Set([...guard.matchAll(/EXISTS \(SELECT 1 FROM (public\.[a-z_]+)/g)].map((m) => m[1]))];
      assert.ok(guarded.length > 0);
      for (const t of guarded) assert.ok(lockBlock.includes(`'${t}'`), `${t} is locked first`);
    });

    for (const isolation of ["READ COMMITTED", "REPEATABLE READ"]) {
      await step(`${spec.n}: a write in flight when the exact rollback starts (session ${isolation.toLowerCase()}): it waits at the lock, the write commits, the guard refuses, table and row kept`, async () => {
        const r = await race(spec, text, { isolation });
        assert.equal(r.ok, false, "the rollback must refuse"); assert.equal(r.code, "P0001"); assert.match(r.message, spec.refusal);
        assert.equal(await exists(spec.table), true); assert.equal(await rows(spec.table), 1);
      });
    }

    await step(`${spec.n} control A: without the lock block (the 2.1 order) the committed row is dropped with the table`, async () => {
      const r = await race(spec, plainBegin(withoutLock(text)));
      assert.equal(r.ok, true, `the old order passes its guard (${r.message || ""})`);
      assert.equal(await exists(spec.table), false, "and the table with the committed row is gone");
    });

    if (spec.controlB) {
      await step(`${spec.n} control B: the lock block with a plain BEGIN under a repeatable-read session also loses the row (READ COMMITTED is load-bearing)`, async () => {
        const r = await race(spec, plainBegin(text), { isolation: "REPEATABLE READ" });
        assert.equal(r.ok, true, `the stale snapshot passes the guard (${r.message || ""})`);
        assert.equal(await exists(spec.table), false);
      });
    }

    await step(`${spec.n}: with the table empty the rollback succeeds; a second run behaves as before (absent tables skipped)`, async () => {
      await reset(spec);
      const first = await settle(reverter.query(text));
      await reverter.query("ROLLBACK").catch(() => {});
      assert.equal(first.ok, true, first.message);
      assert.equal(await exists(spec.table), false);
      const again = await settle(reverter.query(text));
      await reverter.query("ROLLBACK").catch(() => {});
      const oldAgain = await settle(reverter.query(plainBegin(withoutLock(text))));
      await reverter.query("ROLLBACK").catch(() => {});
      assert.deepEqual({ ok: again.ok, code: again.code ?? null }, { ok: oldAgain.ok, code: oldAgain.code ?? null });
    });
  }
} finally {
  for (const c of [writer, reverter]) { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
  await observer.end().catch(() => {});
  await box.stop();
}
process.stdout.write(failures ? `\nrollbackLockFirst.pgproof: ${failures} FAILED\n` : "\nrollbackLockFirst.pgproof: all checks passed\n");
process.exit(failures ? 1 : 0);
