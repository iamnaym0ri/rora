// CS-2 / 16-6b (PS-AGE-API-907): migration PLATFORM_SWEEP 17 (a report's call details) on the disposable PostgreSQL
// helper (postgres:17), beside minimal copies of the live columns it reads (content_reports, call_sessions,
// call_participants, verse_sub_accounts; evidence/catalog/cs2-report-call-prereq-results.json). The REAL API helpers
// (moderationArch/moderation/reportCallContext.js and reportContext.describeReportContexts) run as service_role
// through tests/helpers/pgRestSubset.mjs. Fixture rows only.
//
//   node tests/cs2ReportCallContext.pgproof.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const { attachReportCallContext, readReportCallContexts } = await import("../moderationArch/moderation/reportCallContext.js");
const { describeReportContexts } = await import("../moderationArch/moderation/reportContext.js");

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r/g, "");
const m17 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_17_report_call_context.sql");
const m17Rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_17_report_call_context.rollback.sql");
const quiet = { warn() {}, error() {}, info() {} };

const db = await startDisposablePostgres("cs2-report-call", { dataTmpfsMb: 64, image: "postgres:17" });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const refusal = async (promise) => promise.then(() => null, (error) => error);
async function asRole(role, fn) {
  const client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  try { await client.query(`SET ROLE ${role}`); return await fn(client); } finally { await client.end(); }
}
async function serviceRest(fn) {
  return asRole("service_role", (client) => fn(createPgRestSubset(client)));
}
const report = async (reporter, subjectType, subjectId, reporterPersona = null) => (await one(
  `INSERT INTO content_reports (reporter_user_id, reporter_subaccount_id, subject_type, subject_id, origin_architecture, reason_code, status)
   VALUES ($1, $2, $3, $4, 'main', 'spam', 'open') RETURNING id`, [reporter, reporterPersona, subjectType, String(subjectId)])).id;

try {
  await db.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY, username text); INSERT INTO rora (id) VALUES (28), (30), (40), (41);`);

  await check("prerequisite: without the report and call tables, 17 refuses and creates nothing", async () => {
    const err = await refusal(db.query(m17));
    assert.match(String(err?.message), /report_call_context prerequisite missing/);
    assert.equal((await one("SELECT to_regclass('public.content_report_call_contexts') t")).t, null);
  });

  // The live columns 17 reads (names and types from the read-only catalog check).
  await db.query(`CREATE TABLE public.content_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter_user_id bigint, reporter_subaccount_id bigint,
      subject_type text NOT NULL, subject_id text NOT NULL, origin_architecture text NOT NULL, verse_type text, reason_code text NOT NULL, details text,
      status text NOT NULL, resolved_by uuid, created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz);
    CREATE TABLE public.call_sessions (id bigserial PRIMARY KEY, creator_user_id bigint, scope text NOT NULL, verse_key text, thread_id text,
      mode text NOT NULL DEFAULT 'vc', status text NOT NULL DEFAULT 'active', provider text, provider_room_id text, max_participants integer,
      created_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz, creator_subaccount_id bigint);
    CREATE TABLE public.call_participants (id bigserial PRIMARY KEY, session_id bigint NOT NULL REFERENCES call_sessions(id), user_id bigint,
      subaccount_id bigint, role text NOT NULL DEFAULT 'participant', joined_at timestamptz NOT NULL DEFAULT now(), left_at timestamptz);
    CREATE TABLE public.verse_sub_accounts (id bigint PRIMARY KEY, user_id bigint NOT NULL REFERENCES rora(id));
    GRANT SELECT ON content_reports, call_sessions, call_participants, verse_sub_accounts, rora TO service_role;
    INSERT INTO verse_sub_accounts VALUES (280, 28), (300, 30), (301, 30), (400, 40);
    -- Main call 1: 30 (creator) and 28; 40 never joined. Verse call 2: personas 300 (account 30) and 280 (account 28).
    INSERT INTO call_sessions (id, creator_user_id, scope, thread_id, created_at, ended_at) VALUES (1, 30, 'main', 't-1', '2026-10-31T01:00:00Z', '2026-10-31T01:20:00Z');
    INSERT INTO call_sessions (id, scope, verse_key, thread_id, created_at, creator_subaccount_id) VALUES (2, 'verse', 'aesthetics', 'v-2', '2026-10-31T02:00:00Z', 300);
    INSERT INTO call_participants (session_id, user_id, joined_at, left_at) VALUES (1, 30, '2026-10-31T01:00:00Z', '2026-10-31T01:20:00Z'),
      (1, 28, '2026-10-31T01:02:00Z', '2026-10-31T01:05:00Z'), (1, 28, '2026-10-31T01:07:00Z', '2026-10-31T01:19:00Z');
    INSERT INTO call_participants (session_id, subaccount_id, joined_at, left_at) VALUES (2, 300, '2026-10-31T02:00:00Z', NULL), (2, 280, '2026-10-31T02:01:00Z', NULL);`);

  await check("apply: 17 applies and re-applies (idempotent)", async () => {
    await db.query(m17);
    await db.query(m17);
    assert.equal((await one("SELECT relrowsecurity r FROM pg_class WHERE oid = 'public.content_report_call_contexts'::regclass")).r, true);
  });

  await check("grants: anon/authenticated call and read nothing; service_role calls the function and reads, but cannot write the table", async () => {
    const rid = await report(28, "user_profile", 30);
    for (const role of ["anon", "authenticated"]) {
      await asRole(role, async (c) => {
        assert.equal((await refusal(c.query(`SELECT record_report_call_context_v1('${rid}', 1)`)))?.code, "42501");
        assert.equal((await refusal(c.query("SELECT 1 FROM content_report_call_contexts")))?.code, "42501");
      });
    }
    await asRole("service_role", async (c) => {
      assert.equal((await c.query("SELECT count(*)::int n FROM content_report_call_contexts")).rows[0].n, 0);
      assert.equal((await refusal(c.query(`INSERT INTO content_report_call_contexts (report_id, call_session_id, scope, session_started_at, reporter_joined_at, subject_joined_at, participant_count)
        VALUES ('${rid}', 1, 'main', now(), now(), now(), 2)`)))?.code, "42501");
    });
  });

  await check("Main call: both people in it → attached once, with a truthful snapshot (first join, last leave); a second attach changes nothing", async () => {
    const rid = await report(30, "user_profile", 28);
    assert.equal(await serviceRest((rest) => attachReportCallContext({ reportId: rid, callSessionId: "1" }, { db: rest, log: quiet })), "attached");
    const row = await one("SELECT * FROM content_report_call_contexts WHERE report_id = $1", [rid]);
    assert.equal(row.scope, "main"); assert.equal(row.thread_id, "t-1"); assert.equal(row.participant_count, 2);
    assert.equal(row.subject_joined_at.toISOString(), "2026-10-31T01:02:00.000Z");
    assert.equal(row.subject_left_at.toISOString(), "2026-10-31T01:19:00.000Z");
    assert.equal(row.session_ended_at.toISOString(), "2026-10-31T01:20:00.000Z");
    assert.equal(await serviceRest((rest) => attachReportCallContext({ reportId: rid, callSessionId: 1 }, { db: rest, log: quiet })), "attached");
    assert.equal((await one("SELECT count(*)::int n FROM content_report_call_contexts WHERE report_id = $1", [rid])).n, 1);
  });

  await check("Main call: nothing is attached for someone who wasn't in it, a reporter who wasn't in it, a self-report, or another subject type", async () => {
    const cases = [[30, "user_profile", 40], [40, "user_profile", 28], [30, "user_profile", 30], [30, "post", 1], [30, "user_profile", "x"]];
    for (const [reporter, type, subject] of cases) {
      const rid = await report(reporter, type, subject);
      assert.equal(await serviceRest((rest) => attachReportCallContext({ reportId: rid, callSessionId: 1 }, { db: rest, log: quiet })), "not_attached", `${reporter} ${type} ${subject}`);
    }
    assert.equal((await one(`SELECT record_report_call_context_v1((SELECT id FROM content_reports WHERE subject_id = '40' LIMIT 1), 1) o`)).o, "not_in_call");
    assert.equal((await one(`SELECT record_report_call_context_v1((SELECT id FROM content_reports WHERE subject_type = 'post' LIMIT 1), 1) o`)).o, "unsupported_subject");
  });

  await check("Verse call: proven by the reporter's ACCOUNT personas (a persona id the client claimed plays no part); a persona of the reporter's own account, or a Main-type report, attaches nothing", async () => {
    const rid = await report(28, "verse_profile", 300, 999);
    assert.equal((await one(`SELECT record_report_call_context_v1('${rid}', 2) o`)).o, "attached");
    const row = await one("SELECT scope, verse_key, subject_left_at, participant_count FROM content_report_call_contexts WHERE report_id = $1", [rid]);
    assert.deepEqual({ ...row }, { scope: "verse", verse_key: "aesthetics", subject_left_at: null, participant_count: 2 });
    assert.equal((await one(`SELECT record_report_call_context_v1('${await report(30, "verse_profile", 301)}', 2) o`)).o, "not_in_call");
    assert.equal((await one(`SELECT record_report_call_context_v1('${await report(28, "user_profile", 30)}', 2) o`)).o, "not_in_call");
    assert.equal((await one(`SELECT record_report_call_context_v1('${await report(40, "verse_profile", 300)}', 2) o`)).o, "not_in_call");
  });

  await check("unknown session or report, and malformed ids, attach nothing; a database failure answers 'unavailable' and the report stands", async () => {
    const rid = await report(30, "user_profile", 28);
    assert.equal((await one(`SELECT record_report_call_context_v1('${rid}', 999) o`)).o, "session_unknown");
    assert.equal((await one(`SELECT record_report_call_context_v1(gen_random_uuid(), 1) o`)).o, "report_unknown");
    assert.equal(await attachReportCallContext({ reportId: rid, callSessionId: "abc" }, { db: null, log: quiet }), "not_attached");
    const broken = { rpc: async () => ({ data: null, error: { code: "PGRST202" } }) };
    assert.equal(await attachReportCallContext({ reportId: rid, callSessionId: 1 }, { db: broken, log: quiet }), "unavailable");
    assert.equal((await one("SELECT count(*)::int n FROM content_reports WHERE id = $1", [rid])).n, 1);
  });

  await check("D-066 runtime read: service_role reads the details through the API's own reader and the moderator listing", async () => {
    const rid = (await one("SELECT report_id FROM content_report_call_contexts WHERE scope = 'main' LIMIT 1")).report_id;
    const map = await serviceRest((rest) => readReportCallContexts([rid], { db: rest }));
    assert.equal(map.get(String(rid)).sessionId, "1");
    const listed = await serviceRest(async (rest) => describeReportContexts([{ id: rid, subject_type: "user_profile", subject_id: "28", reporter_user_id: 30 }], { db: rest }));
    assert.ok(listed[0].context, "the listing context was built");
    assert.equal(listed[0].context.call.scope, "main");
    assert.equal(listed[0].context.call.sessionId, "1");
    assert.equal(listed[0].context.call.participantCount, 2);
  });

  await check("the details follow their report (ON DELETE CASCADE)", async () => {
    const rid = (await one("SELECT report_id FROM content_report_call_contexts LIMIT 1")).report_id;
    await db.query("DELETE FROM content_reports WHERE id = $1", [rid]);
    assert.equal((await one("SELECT count(*)::int n FROM content_report_call_contexts WHERE report_id = $1", [rid])).n, 0);
  });

  await check("rollback keeps the attached details (renamed aside) and removes the function; re-apply works", async () => {
    const before = (await one("SELECT count(*)::int n FROM content_report_call_contexts")).n;
    await db.query(m17Rollback);
    await db.query(m17Rollback);
    assert.equal((await one("SELECT to_regprocedure('public.record_report_call_context_v1(uuid,bigint)') f")).f, null);
    assert.equal((await one("SELECT count(*)::int n FROM content_report_call_contexts_rolled_back")).n, before);
    await db.query(m17);
    assert.equal((await one("SELECT to_regclass('public.content_report_call_contexts') t")).t, "content_report_call_contexts");
  });

  process.stdout.write(`\n${checks}/${checks} checks passed\n`);
} finally {
  await db.stop();
}
