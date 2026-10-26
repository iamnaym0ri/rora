// VERSE-B6S2 (iMac SR-EE2-02, #851) — a report decision and its history row
// in ONE transaction (migration #4, decide_verse_moderation_report_v1), proven
// with TWO database connections on a disposable PostgreSQL 17 (docker,
// postgres:17). Never reads production config; synthetic rows only.
//
// Schema: the live report tables (moderationPlaneHardeningPgProof LIVE_SHAPE),
// the 2026-08-20 hardening and the open-report uniqueness migrations, the API
// role's grants as production has them (2026-07-18 security closure: reports
// SELECT/INSERT/UPDATE/DELETE, actions SELECT/INSERT only, RLS forced), then
// migration #4, twice (idempotent). Both request connections run as
// service_role (SET ROLE), so every call uses the runtime identity's grants.
//
// The real patchReport runs on each connection through tests/helpers/
// pgRestSubset.mjs (not PostgREST). A test-only trigger on the history table
// pauses the FIRST connection's history insert inside its transaction (an
// advisory lock the test holds), then fails it or lets it through. Every
// outcome below is a fresh SQL read.
//
//   T1  iMac interleaving 1: a note edit whose history insert fails while the
//       owner edits the note: the owner's call waits for the row lock, then
//       commits; the failed edit writes nothing; the owner's note survives,
//       with exactly the owner's history row
//   T2  iMac interleaving 2: a decision whose history insert fails while the
//       same person resends it: the resend waits, then commits as the real
//       decision (not "replayed"); the final row and its one history row agree
//   T3  the same, but the first one commits: the resend is answered replayed
//       only after that commit, with one history row
//   T4  a failed history insert alone: the report row is untouched (the same
//       row version, xmin), no history row
//   T5  identity: the calls ran as service_role; EXECUTE is service_role only;
//       the function is SECURITY INVOKER (no DELETE or new grant needed)
//   T6  rollback script: the function is gone; patchReport answers 503
//       available:false and writes nothing
//
// Base control: run the same file in a tree of d3a9cf4a (the code before this
// fix, which writes the two rows separately): T1 and T2 fail there.
//
// Run: node tests/verseB6S2ReportDecisionPgProof.mjs

process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-report-decision.env";
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pgproof-not-a-real-key";

import fs from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

const { patchReport } = await import("../verseArch/services/verseModerationService.js");
const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const PLANE_PROOF = read("./moderationPlaneHardeningPgProof.mjs");
const LIVE_SHAPE = PLANE_PROOF.slice(PLANE_PROOF.indexOf("const LIVE_SHAPE = `") + "const LIVE_SHAPE = `".length,
  PLANE_PROOF.indexOf("`;", PLANE_PROOF.indexOf("const LIVE_SHAPE = `")));
const HARDENING = read("../scripts/sql/2026-08-20_moderation_plane_hardening.sql");
const OPEN_UNIQUE = read("../scripts/sql/VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql");
const DECISION = read("../scripts/sql/B6S2_2026-10-26_moderation_report_decision.sql");
const DECISION_ROLLBACK = read("../scripts/sql/B6S2_2026-10-26_moderation_report_decision.rollback.sql");

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const VERSE = 71, OWNER = 7, MOD = 8;
const LOCK = 424242;
const types = { getTypeParser: (oid, format) => (oid === 20 ? Number : oid === 1184 ? (v) => new Date(v).toISOString() : pg.types.getTypeParser(oid, format)) };

const pgdb = await startDisposablePostgres("b6s2-report-decision", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: pgdb.connectionString, types });
const c1 = new pg.Client({ connectionString: pgdb.connectionString, types });
const c2 = new pg.Client({ connectionString: pgdb.connectionString, types });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
try {
  await Promise.all([admin.connect(), c1.connect(), c2.connect()]);
  await admin.query(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO service_role;`);
  await admin.query(LIVE_SHAPE);
  await admin.query(HARDENING);
  await admin.query(OPEN_UNIQUE);
  // The API role's grants and RLS as the 2026-07-18 security closure leaves them.
  await admin.query(`
    ALTER TABLE public.verse_moderation_reports ENABLE ROW LEVEL SECURITY; ALTER TABLE public.verse_moderation_reports FORCE ROW LEVEL SECURITY;
    ALTER TABLE public.verse_moderation_actions ENABLE ROW LEVEL SECURITY; ALTER TABLE public.verse_moderation_actions FORCE ROW LEVEL SECURITY;
    REVOKE ALL PRIVILEGES ON TABLE public.verse_moderation_reports, public.verse_moderation_actions FROM service_role;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.verse_moderation_reports TO service_role;
    GRANT SELECT, INSERT ON TABLE public.verse_moderation_actions TO service_role;
    GRANT USAGE ON SEQUENCE public.verse_moderation_reports_id_seq, public.verse_moderation_actions_id_seq TO service_role;`);
  await admin.query(DECISION);
  await admin.query(DECISION); // idempotent
  // Test-only: pause (and optionally fail) the history insert of a session that opted in.
  await admin.query(`
    CREATE FUNCTION public.proof_history_gate() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF coalesce(current_setting('proof.history', true), '') IN ('pause', 'fail') THEN
        PERFORM pg_advisory_xact_lock(${LOCK});
        IF current_setting('proof.history', true) = 'fail' THEN
          RAISE EXCEPTION 'isolated history failure';
        END IF;
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER proof_history_gate BEFORE INSERT ON public.verse_moderation_actions FOR EACH ROW EXECUTE FUNCTION public.proof_history_gate();`);
  await c1.query("SET ROLE service_role");
  await c2.query("SET ROLE service_role");
  const pid1 = (await c1.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
  const pid2 = (await c2.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
  const db1 = createPgRestSubset(c1), db2 = createPgRestSubset(c2);

  const row = async (id) => (await admin.query("SELECT *, xmin::text AS xmin FROM verse_moderation_reports WHERE id = $1", [id])).rows[0];
  const history = async (id) => (await admin.query("SELECT action, actor_user_id, from_status, to_status, note FROM verse_moderation_actions WHERE report_id = $1 ORDER BY id", [id])).rows;
  // One open report per reporter and target (the open-report uniqueness index): each seed has its own reporter.
  let reporter = 100;
  const seed = async () => (await admin.query(`INSERT INTO verse_moderation_reports (verse_id, target_type, reported_user_id, reporter_user_id, reason)
    VALUES ($1, 'user', 9, $2, 'harassment') RETURNING id`, [VERSE, (reporter += 1)])).rows[0].id;
  const decide = (db, id, actor, body) => patchReport({ db, verseId: VERSE, reportId: id, actorUserId: actor, isOwner: actor === OWNER, body, auditRecorder: async () => {} });
  const waitingOn = async (pid, kinds) => (await admin.query("SELECT wait_event_type, wait_event FROM pg_stat_activity WHERE pid = $1", [pid])).rows
    .some((r) => r.wait_event_type === "Lock" && kinds.includes(r.wait_event));
  // Wait until a connection is blocked on a lock, or its call has already finished (the base code never blocks).
  async function blockedOrDone(pid, kinds, pending) {
    let done = false;
    pending.then(() => { done = true; }, () => { done = true; });
    for (let i = 0; i < 200; i += 1) {
      if (done) return "done";
      if (await waitingOn(pid, kinds)) return "blocked";
      await sleep(25);
    }
    return "timeout";
  }
  async function withGate(mode, run) {
    await admin.query("SELECT pg_advisory_lock($1)", [LOCK]);
    await c1.query(`SET proof.history = '${mode}'`);
    try { return await run(); } finally {
      await admin.query("SELECT pg_advisory_unlock_all()");
      await c1.query("RESET proof.history");
    }
  }

  // T1 — iMac interleaving 1: a failing note edit must not erase a later committed note.
  {
    const id = await seed();
    const first = await decide(db1, id, MOD, { status: "resolved", resolution_note: "original" });
    const out = await withGate("fail", async () => {
      const pendingMod = decide(db1, id, MOD, { resolution_note: "first edit" });
      const modState = await blockedOrDone(pid1, ["advisory"], pendingMod);
      const pendingOwner = decide(db2, id, OWNER, { resolution_note: "committed second edit" });
      const ownerState = await blockedOrDone(pid2, ["transactionid", "tuple"], pendingOwner);
      await admin.query("SELECT pg_advisory_unlock_all()");
      return { mod: await pendingMod, owner: await pendingOwner, modState, ownerState };
    });
    const final = await row(id);
    const rows = await history(id);
    check("T1 setup: the moderator's resolution with note 'original' committed", first.ok === true, JSON.stringify({ ok: first.ok, code: first.code }));
    check("T1 the paused edit held the row: the owner's edit waited for it (two connections)", out.modState === "blocked" && out.ownerState === "blocked",
      JSON.stringify({ mod: out.modState, owner: out.ownerState }));
    check("T1 the failed edit answers 500 and the owner's edit 200", out.mod.ok === false && out.mod.code === 500 && out.owner.ok === true,
      JSON.stringify({ mod: [out.mod.ok, out.mod.code], owner: [out.owner.ok, out.owner.code, out.owner.report?.resolution_note] }));
    check("T1 fresh read: the owner's note survives; history is the resolution and the owner's note, never 'first edit'",
      final.resolution_note === "committed second edit" && final.status === "resolved" && Number(final.resolved_by) === MOD
        && JSON.stringify(rows.map((r) => [r.action, r.actor_user_id, r.note])) === JSON.stringify([["resolved", MOD, "original"], ["note_added", OWNER, "committed second edit"]]),
      JSON.stringify({ note: final.resolution_note, history: rows }));
  }

  // T2 — iMac interleaving 2: no replay acknowledged for a decision that is then undone.
  {
    const id = await seed();
    const out = await withGate("fail", async () => {
      const pendingFirst = decide(db1, id, MOD, { status: "resolved" });
      const firstState = await blockedOrDone(pid1, ["advisory"], pendingFirst);
      const pendingAgain = decide(db2, id, MOD, { status: "resolved" });
      const againState = await blockedOrDone(pid2, ["transactionid", "tuple"], pendingAgain);
      await admin.query("SELECT pg_advisory_unlock_all()");
      return { first: await pendingFirst, again: await pendingAgain, firstState, againState };
    });
    const final = await row(id);
    const rows = await history(id);
    check("T2 the resend waited for the paused decision (two connections)", out.firstState === "blocked" && out.againState === "blocked",
      JSON.stringify({ first: out.firstState, again: out.againState }));
    check("T2 the failed first answers 500; the resend is NOT 'replayed': it is the decision that committed",
      out.first.ok === false && out.first.code === 500 && out.again.ok === true && !out.again.replayed && out.again.report?.status === "resolved",
      JSON.stringify({ first: [out.first.ok, out.first.code], again: [out.again.ok, out.again.replayed ?? null, out.again.report?.status] }));
    check("T2 fresh read: resolved by the moderator with exactly one history row; the answer and the row agree",
      final.status === "resolved" && Number(final.resolved_by) === MOD && rows.length === 1 && rows[0].action === "resolved"
        && out.again.report?.status === final.status,
      JSON.stringify({ status: final.status, history: rows }));
  }

  // T3 — the same resend while the first one COMMITS: replayed only after the commit.
  {
    const id = await seed();
    const out = await withGate("pause", async () => {
      const pendingFirst = decide(db1, id, MOD, { status: "resolved" });
      const firstState = await blockedOrDone(pid1, ["advisory"], pendingFirst);
      const pendingAgain = decide(db2, id, MOD, { status: "resolved" });
      const againState = await blockedOrDone(pid2, ["transactionid", "tuple"], pendingAgain);
      await admin.query("SELECT pg_advisory_unlock_all()");
      return { first: await pendingFirst, again: await pendingAgain, firstState, againState };
    });
    const rows = await history(id);
    check("T3 the first commits (200); the resend, held until then, is answered replayed; one history row",
      out.firstState === "blocked" && out.againState === "blocked" && out.first.ok === true && !out.first.replayed
        && out.again.ok === true && out.again.replayed === true && rows.length === 1 && (await row(id)).status === "resolved",
      JSON.stringify({ first: [out.first.ok, out.first.replayed ?? null], again: [out.again.ok, out.again.replayed ?? null], history: rows.length }));
  }

  // T4 — a failed history insert alone: the report row version is untouched.
  {
    const id = await seed();
    const before = await row(id);
    await c1.query("SET proof.history = 'fail'");
    let failed;
    try { failed = await decide(db1, id, MOD, { status: "dismissed", resolution_note: "no action" }); } finally { await c1.query("RESET proof.history"); }
    const after = await row(id);
    check("T4 a failed history insert: 500; the report row is the same version (xmin) and unchanged; no history row",
      failed.ok === false && failed.code === 500 && after.xmin === before.xmin && after.status === "open" && after.resolution_note === null
        && (await history(id)).length === 0,
      JSON.stringify({ code: failed.code, xmin: [before.xmin, after.xmin], status: after.status }));
  }

  // T5 — the runtime identity and the function's privileges.
  {
    const who = (await c1.query("SELECT current_user AS u")).rows[0].u;
    const fn = "public.decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb)";
    const priv = (await admin.query(`SELECT has_function_privilege('service_role', $1, 'EXECUTE') AS service,
      has_function_privilege('anon', $1, 'EXECUTE') AS anon, has_function_privilege('authenticated', $1, 'EXECUTE') AS auth,
      (SELECT prosecdef FROM pg_proc WHERE oid = $1::regprocedure) AS definer,
      has_table_privilege('service_role', 'public.verse_moderation_actions', 'DELETE') AS action_delete`, [fn])).rows[0];
    check("T5 the calls ran as service_role; EXECUTE is service_role only; SECURITY INVOKER; the history table stays append-only for it",
      who === "service_role" && priv.service === true && priv.anon === false && priv.auth === false && priv.definer === false && priv.action_delete === false,
      JSON.stringify({ who, ...priv }));
  }

  // T6 — the rollback script: no function, decisions refused with nothing written.
  {
    const id = await seed();
    await admin.query(DECISION_ROLLBACK);
    const before = await row(id);
    const refused = await decide(db1, id, MOD, { status: "resolved" });
    const after = await row(id);
    const gone = (await admin.query("SELECT to_regprocedure('public.decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb)') IS NULL AS gone")).rows[0].gone;
    check("T6 after the rollback script: the function is gone; a decision answers 503 available:false; the row unchanged, no history",
      gone === true && refused.ok === false && refused.code === 503 && refused.available === false && after.xmin === before.xmin
        && (await history(id)).length === 0,
      JSON.stringify({ gone, code: refused.code, available: refused.available }));
  }
} catch (error) {
  check("proof ran to the end", false, error?.stack || String(error));
} finally {
  await Promise.allSettled([admin.end(), c1.end(), c2.end()]);
  pgdb.stop?.();
}

for (const r of results) process.stdout.write(`${r.ok ? "PASS" : "FAIL"} ${r.label}${r.detail ? `\n     ${r.detail}` : ""}\n`);
const failed = results.filter((r) => !r.ok).length;
process.stdout.write(`Report decision PostgreSQL proof: ${results.length - failed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
