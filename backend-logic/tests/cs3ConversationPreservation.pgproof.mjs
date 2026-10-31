// CS-3 (PS-SAFE-API-908): migration PLATFORM_SWEEP 18 (child-safety conversation preservation) on the disposable
// PostgreSQL helper (postgres:17), beside minimal copies of the live columns it reads
// (evidence/catalog/cs3-dm-preservation-prereq-results.json): reports, Main and Verse conversations, personas,
// child-safety cases and preserved media, L1 evidence, media references and fences, privileged sessions. Messages
// are sealed with a fixture key, so the export → the owner's opener round trip is proven too. Fixture rows only.
//
//   node tests/cs3ConversationPreservation.pgproof.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { generateKeyMaterial } from "../shared/protectedData.js";

process.env.RORA_DATA_KEY_ACTIVE = "k1"; process.env.RORA_DATA_KEY_K1 = generateKeyMaterial();
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const { sealMessage } = await import("../roraArch/contracts/protectedConversations.js");
const { openPreservedConversation } = await import("../moderationArch/childSafety/preservedConversationText.js");
const { retryConversationPreservations } = await import("../moderationArch/childSafety/conversationPreservation.js");
const { createPgRestSubset } = await import("./helpers/pgRestSubset.mjs");

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r/g, "");
const m18 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_18_child_safety_conversations.sql");
const m18Rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_18_child_safety_conversations.rollback.sql");
const quiet = { warn() {}, error() {}, info() {} };

const db = await startDisposablePostgres("cs3-conversations", { dataTmpfsMb: 96, image: "postgres:17" });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const all = async (sql, params = []) => (await db.query(sql, params)).rows;
const refusal = async (promise) => promise.then(() => null, (error) => error);
async function asRole(role, fn) {
  const client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  try { await client.query(`SET ROLE ${role}`); return await fn(client); } finally { await client.end(); }
}
const ANCHOR_AT = "2026-10-20T12:00:00Z";
const at = (minutes) => new Date(Date.parse(ANCHOR_AT) + minutes * 60_000).toISOString();
const report = async (reporter, subjectType, subjectId, reason = "csam") => (await one(
  `INSERT INTO content_reports (reporter_user_id, subject_type, subject_id, origin_architecture, reason_code, status, created_at)
   VALUES ($1, $2, $3, 'main', $4, 'open', $5) RETURNING id`, [reporter, subjectType, String(subjectId), reason, at(5)])).id;
const preservationFor = (reportId) => one("SELECT * FROM child_safety_preserved_conversations WHERE content_report_id = $1", [reportId]);

try {
  await db.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO service_role;`);

  await check("prerequisite: without the conversation, case and media tables, 18 refuses and creates nothing", async () => {
    const err = await refusal(db.query(m18));
    assert.match(String(err?.message), /child_safety_conversations prerequisite missing/);
    assert.equal((await one("SELECT to_regclass('public.child_safety_preserved_conversations') t")).t, null);
  });

  await db.query(`
    CREATE TABLE public.rora (id bigint PRIMARY KEY, username text);
    CREATE TABLE public.privileged_accounts (id uuid PRIMARY KEY, status text NOT NULL, tier text NOT NULL);
    CREATE TABLE public.privileged_sessions (id uuid PRIMARY KEY, account_id uuid NOT NULL, invalidated_at timestamptz, expires_at timestamptz NOT NULL);
    CREATE FUNCTION public.child_safety_operator_session_v1(p_actor uuid, p_session_ref uuid) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $f$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM public.privileged_accounts WHERE id = p_actor AND status = 'active' AND tier IN ('root','admin')) THEN RAISE EXCEPTION 'safety_operator_required'; END IF;
      IF p_session_ref IS NULL OR NOT EXISTS (SELECT 1 FROM public.privileged_sessions s WHERE s.id = p_session_ref AND s.account_id = p_actor AND s.invalidated_at IS NULL AND s.expires_at > clock_timestamp()) THEN
        RAISE EXCEPTION 'safety_operator_session_required'; END IF;
    END $f$;
    CREATE TABLE public.content_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter_user_id bigint, reporter_subaccount_id bigint,
      subject_type text NOT NULL, subject_id text NOT NULL, origin_architecture text NOT NULL, verse_type text, reason_code text NOT NULL, details text,
      status text NOT NULL, resolved_by uuid, created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz);
    -- LIVE (evidence/catalog/cs3-grooming-prereq-results.json, 31 Oct): the reason constraint and the restricted set.
    ALTER TABLE ONLY public.content_reports ADD CONSTRAINT content_reports_reason_code_check CHECK ((reason_code = ANY (ARRAY['illegal_content'::text, 'csam'::text, 'credible_threat'::text, 'doxxing'::text, 'targeted_harassment'::text, 'spam'::text, 'coordinated_abuse'::text, 'self_harm'::text, 'misinformation'::text, 'adult_policy_violation'::text, 'impersonation'::text, 'copyright'::text, 'hate_speech'::text, 'violent_content'::text, 'other'::text])));
    CREATE OR REPLACE FUNCTION public.media_safety_restricted_codes_v1()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $function$ SELECT ARRAY['csam','csam_match','csam_uncertain','csam_suspected_derived','child_safety_review_priority']::text[] $function$;
    CREATE TABLE public.main_message_threads (id bigint PRIMARY KEY, kind text NOT NULL, title text, meta jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.main_message_participants (thread_id bigint NOT NULL, user_id bigint NOT NULL, joined_at timestamptz NOT NULL DEFAULT now(), last_read_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz, role text NOT NULL DEFAULT 'member');
    CREATE TABLE public.main_messages (id bigint PRIMARY KEY, thread_id bigint NOT NULL, sender_id bigint NOT NULL, body text NOT NULL, meta jsonb NOT NULL DEFAULT '{}',
      created_at timestamptz NOT NULL, attachments jsonb, edited_at timestamptz, body_enc text, client_operation_id uuid, client_request_hash text, visible_at timestamptz);
    CREATE TABLE public.verse_sub_accounts (id bigint PRIMARY KEY, user_id bigint NOT NULL);
    CREATE TABLE public.dm_threads (id uuid PRIMARY KEY, verse_type text NOT NULL, is_group boolean NOT NULL, title text, created_by_subaccount_id bigint,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), last_message_text text, last_message_at timestamptz, last_sender_subaccount_id bigint, last_message_text_enc text);
    CREATE TABLE public.dm_members (thread_id uuid NOT NULL, subaccount_id bigint NOT NULL, joined_at timestamptz NOT NULL DEFAULT now(), last_read_at timestamptz);
    CREATE TABLE public.dm_messages (id uuid PRIMARY KEY, thread_id uuid NOT NULL, sender_subaccount_id bigint NOT NULL, content text, media_url text, media_type text,
      reply_to_message_id uuid, created_at timestamptz NOT NULL, attachments jsonb, edited_at timestamptz, media_storage_provider text, media_storage_bucket text,
      media_storage_object_key text, content_enc text, visible_at timestamptz, media_admission jsonb);
    CREATE TABLE public.child_safety_cases (case_reference text PRIMARY KEY CHECK (case_reference ~ '^RORA-[0-9a-f-]{36}$'),
      subject_type text NOT NULL CHECK (subject_type = ANY (ARRAY['post','comment','seed_asset','main_dm_message','verse_dm_message','verse_chat_message','user_profile','verse_profile','board_cover','verse_visual','verse_resource','main_group_avatar','upload_admission'])),
      subject_id text NOT NULL, state text NOT NULL DEFAULT 'open' CHECK (state = ANY (ARRAY['open','assessing','awaiting_external_report','resolved','closed_no_escalation'])),
      opened_at timestamptz NOT NULL DEFAULT now(), opened_by uuid REFERENCES public.privileged_accounts(id), assigned_to uuid, assessment_ref text,
      external_report_status text NOT NULL DEFAULT 'not_reported', external_report_reference text, external_reported_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now(), origin text CHECK (origin IS NULL OR origin = ANY (ARRAY['human_review','user_report','specialist_match','specialist_priority','legacy_automated'])),
      resolved_at timestamptz);
    CREATE UNIQUE INDEX child_safety_cases_one_open_per_subject ON public.child_safety_cases (subject_type, subject_id) WHERE state NOT IN ('resolved','closed_no_escalation');
    CREATE TABLE public.child_safety_preserved_media (case_reference text NOT NULL REFERENCES public.child_safety_cases(case_reference), bucket text NOT NULL, object_key text NOT NULL,
      preserved_at timestamptz NOT NULL DEFAULT clock_timestamp(), preserve_until timestamptz NOT NULL, PRIMARY KEY (case_reference, bucket, object_key),
      CONSTRAINT child_safety_preserved_media_one_year CHECK (preserve_until >= preserved_at + interval '1 year'));
    CREATE TABLE public.child_safety_known_content_evidence (evidence_id uuid PRIMARY KEY, case_reference text REFERENCES public.child_safety_cases(case_reference),
      vendor_test boolean NOT NULL DEFAULT false, uploader_user_id bigint, detected_at timestamptz NOT NULL, surface text, verse_id text, conversation_id text, preserve_until timestamptz);
    CREATE TABLE public.media_storage_references (bucket text NOT NULL, object_key text NOT NULL, source_table text NOT NULL, source_id text NOT NULL,
      owner_user_id bigint, scope_id text, active boolean NOT NULL DEFAULT true, PRIMARY KEY (bucket, object_key, source_table, source_id));
    CREATE TABLE public.owned_media_objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket text NOT NULL, object_key text NOT NULL, owner_user_id bigint, deleted_at timestamptz);
    CREATE TABLE public.media_storage_fences (bucket text NOT NULL, object_key text NOT NULL, epoch bigint NOT NULL DEFAULT 0,
      state text NOT NULL DEFAULT 'live' CHECK (state IN ('live','removing','removed')), started_at timestamptz, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY (bucket, object_key));
    CREATE FUNCTION public.touch_media_fence_v1(p_bucket text, p_key text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
    DECLARE result text;
    BEGIN
      INSERT INTO media_storage_fences(bucket, object_key) VALUES (p_bucket, p_key)
      ON CONFLICT (bucket, object_key) DO UPDATE SET epoch = media_storage_fences.epoch + 1, updated_at = clock_timestamp() RETURNING state INTO result;
      RETURN result;
    END $f$;

    INSERT INTO rora VALUES (30, 'fixture_reporter'), (28, 'fixture_subject'), (40, 'fixture_outsider'), (41, 'fixture_other');
    INSERT INTO privileged_accounts VALUES ('11111111-1111-4111-8111-111111111111', 'active', 'root'), ('22222222-2222-4222-8222-222222222222', 'active', 'admin');
    INSERT INTO privileged_sessions VALUES ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', NULL, now() + interval '1 hour'),
      ('44444444-4444-4444-8444-444444444444', '22222222-2222-4222-8222-222222222222', NULL, now() + interval '1 hour');
    -- Main thread 1 (dm: 30 and 28), Main thread 2 (dm: 40 and 41), Main group 3 (30, 28, 41).
    INSERT INTO main_message_threads (id, kind, updated_at) VALUES (1, 'dm', now()), (2, 'dm', now()), (3, 'group', now());
    INSERT INTO main_message_participants (thread_id, user_id) VALUES (1, 30), (1, 28), (2, 40), (2, 41), (3, 30), (3, 28), (3, 41);
    INSERT INTO verse_sub_accounts VALUES (300, 30), (280, 28), (400, 40);
  `);
  // Thread 1: 130 messages in the 30 days before the anchor, 5 older than 30 days, the anchor, 60 after it inside 7 days,
  // 3 after 7 days. Every body is sealed (the "sealed" mode: the plaintext column holds the empty string).
  let id = 1000;
  const rows = [];
  const add = (thread, sender, minutes, text, extra = {}) => { const mid = ++id; rows.push({ mid, thread, sender, minutes, text, ...extra }); return mid; };
  for (let i = 5; i >= 1; i--) add(1, 28, -(31 * 24 * 60) - i, `old ${i}`);
  for (let i = 130; i >= 1; i--) add(1, i % 2 ? 28 : 30, -i * 60, `before ${i}`);
  const anchor = add(1, 28, 0, "the reported message", { attachments: [{ storageBucket: "rora-media", storageObjectKey: "main/messages/1/28/a.jpg" }] });
  for (let i = 1; i <= 60; i++) add(1, i % 2 ? 30 : 28, i * 60, `after ${i}`);
  for (let i = 1; i <= 3; i++) add(1, 28, 8 * 24 * 60 + i, `late ${i}`);
  const other = add(2, 41, 0, "someone else's conversation");
  for (const r of rows) {
    await db.query(`INSERT INTO main_messages (id, thread_id, sender_id, body, body_enc, created_at, attachments) VALUES ($1, $2, $3, '', $4, $5, $6)`,
      [r.mid, r.thread, r.sender, sealMessage({ table: "main_messages", id: r.mid, text: r.text }), at(r.minutes), r.attachments ? JSON.stringify(r.attachments) : null]);
  }
  await db.query(`INSERT INTO media_storage_references VALUES ('rora-media', 'main/messages/1/28/a.jpg', 'main_messages', '${anchor}', 28, NULL, true),
      ('rora-media', 'main/messages/1/28/b.jpg', 'main_messages', '${anchor}', 28, NULL, true);
    INSERT INTO owned_media_objects (bucket, object_key, owner_user_id) VALUES ('rora-media', 'main/messages/1/28/a.jpg', 28), ('rora-media', 'main/messages/1/28/b.jpg', 28);
    -- b.jpg's removal had already begun: it must be recorded as not held, never claimed.
    INSERT INTO media_storage_fences (bucket, object_key, state, started_at) VALUES ('rora-media', 'main/messages/1/28/b.jpg', 'removing', now());`);

  const RESTRICTED_LIVE_MD5 = "feff0b113a33b7d8ca4c7504d6901676";
  const restrictedMd5 = async () => (await one("SELECT md5(pg_get_functiondef('public.media_safety_restricted_codes_v1()'::regprocedure)) m")).m;
  await check("before 18: the live reason constraint refuses child_grooming; the live restricted set is md5-identical and lacks it", async () => {
    assert.equal(await restrictedMd5(), RESTRICTED_LIVE_MD5);
    assert.equal((await refusal(report(30, "main_dm_message", anchor, "child_grooming")))?.code, "23514");
    assert.equal((await one("SELECT 'child_grooming' = ANY (media_safety_restricted_codes_v1()) x")).x, false);
  });

  await check("apply: 18 applies and re-applies (idempotent); the two triggers exist", async () => {
    await db.query(m18);
    await db.query(m18);
    const t = await all(`SELECT tgname FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('public.content_reports'::regclass, 'public.child_safety_known_content_evidence'::regclass) ORDER BY 1`);
    assert.deepEqual(t.map((r) => r.tgname), ["content_reports_preserve_child_safety_conversation", "known_content_evidence_preserve_conversation"]);
  });

  await check("restricted: anon, authenticated and service_role read nothing and call neither the preservation nor the export; service_role calls only the retry", async () => {
    for (const role of ["anon", "authenticated", "service_role"]) {
      await asRole(role, async (c) => {
        for (const t of ["child_safety_preserved_conversations", "child_safety_preserved_messages", "child_safety_conversation_preservation_failures", "child_safety_conversation_access_log"]) {
          assert.equal((await refusal(c.query(`SELECT 1 FROM ${t}`)))?.code, "42501", `${role} ${t}`);
        }
        assert.equal((await refusal(c.query(`SELECT preserve_child_safety_conversation_v1('child_safety_report', gen_random_uuid(), NULL)`)))?.code, "42501");
        assert.equal((await refusal(c.query(`SELECT * FROM export_child_safety_conversation_v1(gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'x')`)))?.code, "42501");
      });
    }
    await asRole("service_role", async (c) => { assert.equal((await c.query("SELECT * FROM retry_child_safety_conversation_preservations_v1(5)")).rows[0].open_failures, 0); });
    await asRole("anon", async (c) => { assert.equal((await refusal(c.query("SELECT * FROM retry_child_safety_conversation_preservations_v1(5)")))?.code, "42501"); });
  });

  let firstReport;
  await check("a csam report on a Main DM message by a participant preserves the window: the anchor, 100 before it from 30 days, 50 after it from 7 days", async () => {
    firstReport = await report(30, "main_dm_message", anchor);
    const p = await preservationFor(firstReport);
    assert.ok(p, "preserved by the report's own transaction");
    assert.equal(p.conversation_kind, "main"); assert.equal(p.conversation_id, "1"); assert.equal(p.anchor_message_id, String(anchor));
    assert.equal(p.message_count, 151);
    assert.ok(p.preserve_until - p.preserved_at >= 365 * 24 * 3600 * 1000);
    assert.deepEqual(p.window_rule, { before: 100, daysBefore: 30, after: 50, daysAfter: 7 });
    const msgs = await all("SELECT * FROM child_safety_preserved_messages WHERE preservation_id = $1 ORDER BY sent_at", [p.preservation_id]);
    assert.equal(msgs.filter((m) => m.is_anchor).length, 1);
    assert.equal(msgs.filter((m) => new Date(m.sent_at) < new Date(ANCHOR_AT)).length, 100);
    assert.equal(msgs.filter((m) => new Date(m.sent_at) > new Date(ANCHOR_AT)).length, 50);
    assert.equal(msgs[0].message_id, String(anchor - 100), "the 100 closest earlier messages");
    assert.ok(msgs.every((m) => m.body === "" && m.body_enc && m.envelope_context === `main_messages:${m.message_id}:body`));
    assert.equal(msgs.find((m) => m.is_anchor).attachment_count, 1);
    assert.deepEqual(p.participants.map((x) => x.userId).sort(), [28, 30]);
  });

  await check("the reported message's case is opened (user_report) and its live object is held under the fence; the one whose removal began is recorded as not held", async () => {
    const p = await preservationFor(firstReport);
    const c = await one("SELECT * FROM child_safety_cases WHERE case_reference = $1", [p.case_reference]);
    assert.deepEqual({ type: c.subject_type, id: c.subject_id, state: c.state, origin: c.origin, by: c.opened_by }, { type: "main_dm_message", id: String(anchor), state: "open", origin: "user_report", by: null });
    const held = await all("SELECT object_key FROM child_safety_preserved_media WHERE case_reference = $1", [p.case_reference]);
    assert.deepEqual(held.map((h) => h.object_key), ["main/messages/1/28/a.jpg"]);
    assert.deepEqual(p.media.map((m) => [m.objectKey, m.held]), [["main/messages/1/28/a.jpg", true], ["main/messages/1/28/b.jpg", false]]);
    assert.equal(p.media[1].fenceState, "removing");
  });

  await check("once per report; a second participant's report preserves again and reuses the open case", async () => {
    const before = (await one("SELECT count(*)::int n FROM child_safety_preserved_conversations")).n;
    const again = await one(`SELECT preserve_child_safety_conversation_v1('child_safety_report', $1, NULL) id`, [firstReport]);
    assert.equal(again.id, (await preservationFor(firstReport)).preservation_id);
    await db.query("INSERT INTO main_message_participants (thread_id, user_id) VALUES (1, 41)");
    const second = await report(41, "main_dm_message", anchor);
    assert.equal((await one("SELECT count(*)::int n FROM child_safety_preserved_conversations")).n, before + 1);
    assert.equal((await preservationFor(second)).case_reference, (await preservationFor(firstReport)).case_reference);
    assert.equal((await one("SELECT count(*)::int n FROM child_safety_cases WHERE subject_id = $1", [String(anchor)])).n, 1);
  });

  await check("nothing is preserved for a reporter outside the conversation, another reason, or a missing message; each report still stands", async () => {
    const outsider = await report(40, "main_dm_message", anchor);
    const spam = await report(30, "main_dm_message", other, "spam");
    const missing = await report(30, "main_dm_message", 999999);
    for (const r of [outsider, spam, missing]) assert.equal(await preservationFor(r), undefined);
    assert.equal((await one("SELECT count(*)::int n FROM content_reports WHERE id = ANY($1::uuid[])", [[outsider, spam, missing]])).n, 3);
    assert.equal((await one("SELECT count(*)::int n FROM child_safety_conversation_preservation_failures")).n, 0);
  });

  await check("child_grooming (owner, 31 Oct): accepted, restricted, and a participant's report preserves the conversation exactly as csam does", async () => {
    assert.equal((await one("SELECT 'child_grooming' = ANY (media_safety_restricted_codes_v1()) x")).x, true);
    assert.deepEqual((await one("SELECT media_safety_restricted_codes_v1() s")).s,
      ["csam", "csam_match", "csam_uncertain", "csam_suspected_derived", "child_safety_review_priority", "child_grooming"]);
    const grooming = await report(30, "main_dm_message", anchor, "child_grooming");
    const p = await preservationFor(grooming);
    assert.ok(p, "preserved by the report's own transaction");
    assert.equal(p.trigger_kind, "child_safety_report");
    assert.equal(p.conversation_kind, "main"); assert.equal(p.anchor_message_id, String(anchor));
    assert.equal(p.message_count, 151);
    assert.deepEqual(p.window_rule, { before: 100, daysBefore: 30, after: 50, daysAfter: 7 });
    assert.ok(p.preserve_until - p.preserved_at >= 365 * 24 * 3600 * 1000, "the same 1-year hold");
    assert.ok(p.case_reference, "the message's child-safety case is opened or reused");
    const outsider = await report(40, "main_dm_message", anchor, "child_grooming");
    assert.equal(await preservationFor(outsider), undefined, "a reporter outside the conversation preserves nothing");
  });

  await check("a csam report on an account preserves the reporter's direct Main conversation with it (the report's time is the anchor); none for a self-report or no direct conversation", async () => {
    const r = await report(30, "user_profile", 28);
    const p = await preservationFor(r);
    assert.equal(p.conversation_id, "1"); assert.equal(p.anchor_message_id, null); assert.equal(p.case_reference, null);
    assert.ok(p.message_count > 0 && p.message_count <= 150);
    assert.equal(await preservationFor(await report(30, "user_profile", 30)), undefined);
    assert.equal(await preservationFor(await report(30, "user_profile", 40)), undefined);
  });

  const DM = "0f9a8b7c-1234-4abc-9def-0123456789ab";
  await db.query(`INSERT INTO dm_threads (id, verse_type, is_group) VALUES ('${DM}', 'aesthetics', false);
    INSERT INTO dm_members (thread_id, subaccount_id) VALUES ('${DM}', 300), ('${DM}', 280);`);
  const dmIds = [randomUUID(), randomUUID(), randomUUID()];
  for (const [i, mid] of dmIds.entries()) {
    await db.query(`INSERT INTO dm_messages (id, thread_id, sender_subaccount_id, content, content_enc, created_at, media_url) VALUES ($1, $2, $3, NULL, $4, $5, $6)`,
      [mid, DM, i === 1 ? 280 : 300, sealMessage({ table: "dm_messages", id: mid, text: `verse ${i}` }), at(i - 1), i === 1 ? "https://media.invalid/x.jpg" : null]);
  }
  await check("Verse: a csam report on a DM message is proven by the reporter's account personas and preserves the thread; a persona report finds the direct Verse thread", async () => {
    const r = await report(30, "verse_dm_message", dmIds[1]);
    const p = await preservationFor(r);
    assert.equal(p.conversation_kind, "verse_dm"); assert.equal(p.conversation_id, DM); assert.equal(p.message_count, 3);
    const msgs = await all("SELECT * FROM child_safety_preserved_messages WHERE preservation_id = $1 ORDER BY sent_at", [p.preservation_id]);
    assert.deepEqual(msgs.map((m) => [Number(m.sender_subaccount_id), Number(m.sender_user_id)]), [[300, 30], [280, 28], [300, 30]]);
    assert.equal(msgs[1].attachment_count, 1); assert.equal(msgs[1].envelope_context, `dm_messages:${dmIds[1]}:content`);
    assert.equal(await preservationFor(await report(40, "verse_dm_message", dmIds[0])), undefined, "a non-member account");
    const persona = await preservationFor(await report(30, "verse_profile", 280));
    assert.equal(persona.conversation_id, DM);
    assert.equal(await preservationFor(await report(30, "verse_profile", 301)), undefined, "the reporter's own persona");
  });

  await check("an L1 match in a conversation preserves it under the match's case; a vendor test image, a conversation the uploader isn't in, or no conversation preserve nothing", async () => {
    const caseRef = `RORA-${randomUUID()}`;
    await db.query(`INSERT INTO child_safety_cases (case_reference, subject_type, subject_id, state, origin) VALUES ($1, 'upload_admission', 'e1', 'awaiting_external_report', 'specialist_match')`, [caseRef]);
    const ev = randomUUID();
    await db.query(`INSERT INTO child_safety_known_content_evidence (evidence_id, case_reference, uploader_user_id, detected_at, surface, conversation_id)
      VALUES ($1, $2, 28, $3, 'main/messages/:id/:id/staged-v1/:uuid', '1')`, [ev, caseRef, at(30)]);
    const p = await one("SELECT * FROM child_safety_preserved_conversations WHERE evidence_id = $1", [ev]);
    assert.equal(p.case_reference, caseRef); assert.equal(p.trigger_kind, "known_content_match"); assert.ok(p.message_count > 0);
    const verseEv = randomUUID();
    await db.query(`INSERT INTO child_safety_known_content_evidence (evidence_id, uploader_user_id, detected_at, conversation_id) VALUES ($1, 28, $2, $3)`, [verseEv, at(1), DM]);
    assert.equal((await one("SELECT conversation_kind k FROM child_safety_preserved_conversations WHERE evidence_id = $1", [verseEv])).k, "verse_dm");
    const none = [randomUUID(), randomUUID(), randomUUID()];
    await db.query(`INSERT INTO child_safety_known_content_evidence (evidence_id, vendor_test, uploader_user_id, detected_at, conversation_id) VALUES ($1, true, 28, now(), '1'), ($2, false, 40, now(), '1'), ($3, false, 28, now(), NULL)`, none);
    assert.equal((await one("SELECT count(*)::int n FROM child_safety_preserved_conversations WHERE evidence_id = ANY($1::uuid[])", [none])).n, 0);
  });

  await check("a failure never blocks the report or the match: it is recorded (state and message only) and the retry completes it", async () => {
    await db.query("ALTER FUNCTION public.touch_media_fence_v1(text, text) RENAME TO touch_media_fence_v1_hidden");
    await db.query("INSERT INTO main_message_participants (thread_id, user_id) VALUES (3, 40)");
    const groupMsg = 5000;
    await db.query(`INSERT INTO main_messages (id, thread_id, sender_id, body, created_at) VALUES (${groupMsg}, 3, 41, 'group text', now());
      INSERT INTO media_storage_references VALUES ('rora-media', 'main/messages/3/41/c.jpg', 'main_messages', '${groupMsg}', 41, NULL, true);`);
    const r = await report(40, "main_dm_message", groupMsg);
    // Review R2: the conversation is kept at once (no media holds yet); only the holds wait for the retry.
    const snap = await preservationFor(r);
    assert.ok(snap, "the messages snapshot survives the failure");
    assert.equal(snap.media_state, "pending"); assert.equal(snap.case_reference, null);
    const f = await one("SELECT * FROM child_safety_conversation_preservation_failures WHERE content_report_id = $1", [r]);
    assert.equal(f.error_state, "42883"); assert.equal(f.resolved_at, null);
    assert.equal(f.stage, "media"); assert.equal(f.preservation_id, snap.preservation_id);
    assert.equal((await one("SELECT count(*)::int n FROM content_reports WHERE id = $1", [r])).n, 1, "the report stands");
    await db.query("ALTER FUNCTION public.touch_media_fence_v1_hidden(text, text) RENAME TO touch_media_fence_v1");
    const outcome = await asRole("service_role", (c) => retryConversationPreservations({ db: createPgRestSubset(c), log: quiet }));
    assert.deepEqual(outcome, { applied: true });
    const done = await preservationFor(r);
    assert.equal(done.preservation_id, snap.preservation_id, "the same preservation, completed");
    assert.equal(done.media_state, "complete"); assert.ok(done.case_reference, "the message's case is opened");
    assert.ok((await one("SELECT resolved_at FROM child_safety_conversation_preservation_failures WHERE content_report_id = $1", [r])).resolved_at);
  });

  await check("review R2: failure → edit / delete / purge of the source → retry: the snapshot kept at the report stands; the retry completes it", async () => {
    await db.query("ALTER FUNCTION public.touch_media_fence_v1(text, text) RENAME TO touch_media_fence_v1_hidden");
    await db.query("INSERT INTO main_message_participants (thread_id, user_id) VALUES (3, 42)");
    const msg = 5100;
    await db.query(`INSERT INTO main_messages (id, thread_id, sender_id, body, created_at) VALUES (${msg}, 3, 41, 'original text', now() - interval '1 minute');
      INSERT INTO media_storage_references VALUES ('rora-media', 'main/messages/3/41/d.jpg', 'main_messages', '${msg}', 41, NULL, true);`);
    const r = await report(42, "main_dm_message", msg);
    const snap = await preservationFor(r);
    assert.ok(snap); assert.equal(snap.media_state, "pending");
    const before = await all("SELECT message_id, body FROM child_safety_preserved_messages WHERE preservation_id = $1 ORDER BY message_id", [snap.preservation_id]);
    assert.ok(before.some((m) => m.message_id === String(msg) && m.body === "original text"));
    // The sender edits, then the message and the whole thread go (a purge removes them).
    await db.query(`UPDATE main_messages SET body = 'edited text' WHERE id = ${msg}`);
    await db.query(`DELETE FROM main_messages WHERE thread_id = 3; DELETE FROM media_storage_references WHERE source_id = '${msg}'`);
    await db.query("ALTER FUNCTION public.touch_media_fence_v1_hidden(text, text) RENAME TO touch_media_fence_v1");
    const outcome = await asRole("service_role", (c) => retryConversationPreservations({ db: createPgRestSubset(c), log: quiet }));
    assert.deepEqual(outcome, { applied: true });
    const after = await all("SELECT message_id, body FROM child_safety_preserved_messages WHERE preservation_id = $1 ORDER BY message_id", [snap.preservation_id]);
    assert.deepEqual(after, before, "the preserved copy is the report-time text, unchanged by the edit and the deletion");
    assert.equal((await preservationFor(r)).media_state, "complete");
    assert.ok((await one("SELECT resolved_at FROM child_safety_conversation_preservation_failures WHERE content_report_id = $1", [r])).resolved_at);
  });

  await check("review R2: nothing could be kept (the snapshot failed too) and the source is gone → the retry never resolves it: unrecoverable, open, stuck (alerted); report and match triggers alike", async () => {
    // Make every preservation insert fail for a moment (the full attempt and the snapshot both fail).
    await db.query(`CREATE FUNCTION public.__fail_preservation() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN RAISE EXCEPTION 'fixture_outage'; END $f$;
      CREATE TRIGGER __fail BEFORE INSERT ON public.child_safety_preserved_conversations FOR EACH ROW EXECUTE FUNCTION public.__fail_preservation();`);
    await db.query("INSERT INTO main_message_participants (thread_id, user_id) VALUES (1, 43)");
    const lost = 6100, kept = 6101;
    await db.query(`INSERT INTO main_messages (id, thread_id, sender_id, body, created_at) VALUES (${lost}, 1, 28, 'gone later', now()), (${kept}, 1, 28, 'still here', now());`);
    const rLost = await report(43, "main_dm_message", lost);
    const rKept = await report(43, "main_dm_message", kept);
    await db.query(`INSERT INTO main_message_threads (id, kind, updated_at) VALUES (99, 'dm', now());
      INSERT INTO main_message_participants (thread_id, user_id) VALUES (99, 28), (99, 30);
      INSERT INTO main_messages (id, thread_id, sender_id, body, created_at) VALUES (6200, 99, 28, 'match thread', now());`);
    const ev = randomUUID();
    await db.query("INSERT INTO child_safety_known_content_evidence (evidence_id, uploader_user_id, detected_at, conversation_id) VALUES ($1, 28, now(), '99')", [ev]);
    const stages = await all("SELECT coalesce(content_report_id, evidence_id)::text k, stage, preservation_id FROM child_safety_conversation_preservation_failures WHERE coalesce(content_report_id, evidence_id) = ANY($1::uuid[])", [[rLost, rKept, ev]]);
    assert.equal(stages.length, 3);
    assert.ok(stages.every((x) => x.stage === "snapshot" && x.preservation_id === null));
    await db.query("DROP TRIGGER __fail ON public.child_safety_preserved_conversations; DROP FUNCTION public.__fail_preservation()");
    // The reported message and the match's conversation are gone before the retry.
    await db.query(`DELETE FROM main_messages WHERE id = ${lost}`);
    await db.query("DELETE FROM main_messages WHERE thread_id = 99; DELETE FROM main_message_participants WHERE thread_id = 99; DELETE FROM main_message_threads WHERE id = 99");
    const err = await asRole("service_role", (c) => retryConversationPreservations({ db: createPgRestSubset(c), log: quiet }).then(() => null, (e) => e));
    assert.equal(err?.code, "child_safety_preservation_stuck", "the job fails, so the operator is alerted");
    const row = async (k) => one("SELECT resolved_at, unrecoverable_at, unrecoverable_reason FROM child_safety_conversation_preservation_failures WHERE coalesce(content_report_id, evidence_id) = $1", [k]);
    for (const k of [rLost, ev]) {
      const x = await row(k);
      assert.equal(x.resolved_at, null, "never resolved without evidence");
      assert.ok(x.unrecoverable_at); assert.equal(x.unrecoverable_reason, "source_unavailable");
    }
    assert.ok((await row(rKept)).resolved_at, "an intact source is preserved and resolved");
    assert.ok(await preservationFor(rKept));
    const counts = await asRole("service_role", async (c) => (await c.query("SELECT * FROM retry_child_safety_conversation_preservations_v1(5)")).rows[0]);
    assert.equal(counts.retried, 0, "an unrecoverable failure is not retried again");
    assert.ok(counts.open_failures >= 2 && counts.stuck >= 2, "it stays open and stuck");
    // A person closes them (proof data only), so the later checks start clean.
    await db.query("UPDATE child_safety_conversation_preservation_failures SET resolved_at = now() WHERE resolved_at IS NULL");
  });

  await check("the retry reports a preservation that keeps failing (3 attempts) so the job alerts; before 18 it is a no-op", async () => {
    await db.query(`INSERT INTO child_safety_conversation_preservation_failures (trigger_kind, content_report_id, attempts) VALUES ('child_safety_report', gen_random_uuid(), 3)`);
    await db.query("DROP FUNCTION public.preserve_child_safety_conversation_v1(text, uuid, uuid, boolean)");
    const err = await asRole("service_role", (c) => retryConversationPreservations({ db: createPgRestSubset(c), log: quiet }).then(() => null, (e) => e));
    assert.equal(err?.code, "child_safety_preservation_stuck");
    await db.query(m18);
    await db.query("UPDATE child_safety_conversation_preservation_failures SET resolved_at = now() WHERE resolved_at IS NULL");
    const missing = { rpc: async () => ({ data: null, error: { code: "PGRST202" } }) };
    assert.deepEqual(await retryConversationPreservations({ db: missing, log: quiet }), { applied: false });
  });

  await check("the export: root with a live session and a purpose, logged; ids and text only, no media location; the owner's opener opens every sealed copy", async () => {
    const p = await preservationFor(firstReport);
    const root = "11111111-1111-4111-8111-111111111111", session = "33333333-3333-4333-8333-333333333333";
    assert.match(String((await refusal(db.query("SELECT * FROM export_child_safety_conversation_v1($1, $2, $3, 'case review')", [p.preservation_id, "22222222-2222-4222-8222-222222222222", "44444444-4444-4444-8444-444444444444"])))?.message), /evidence_owner_required/);
    assert.match(String((await refusal(db.query("SELECT * FROM export_child_safety_conversation_v1($1, $2, $3, 'case review')", [p.preservation_id, root, randomUUID()])))?.message), /safety_operator_session_required/);
    assert.match(String((await refusal(db.query("SELECT * FROM export_child_safety_conversation_v1($1, $2, $3, 'x')", [p.preservation_id, root, session])))?.message), /evidence_purpose_required/);
    const rows = await all("SELECT * FROM export_child_safety_conversation_v1($1, $2, $3, 'CyberTipline report')", [p.preservation_id, root, session]);
    assert.equal(rows.length, 151);
    assert.ok(rows.every((row) => !JSON.stringify(row).includes("a.jpg")), "no media location");
    assert.equal((await one("SELECT count(*)::int n FROM child_safety_conversation_access_log WHERE preservation_id = $1 AND actor = $2", [p.preservation_id, root])).n, 1);
    const opened = openPreservedConversation(rows);
    assert.equal(opened.messages.find((m) => m.isAnchor).text, "the reported message");
    assert.ok(opened.messages.every((m) => m.textSource === "sealed" && /^(before|after|the reported)/.test(m.text)));
    const tampered = { ...rows[0], envelope_context: "main_messages:1:body" };
    assert.throws(() => openPreservedConversation([tampered]), /envelope context mismatch/);
  });

  await check("the copy outlives the messages and the accounts (no reference to either)", async () => {
    const p = await preservationFor(firstReport);
    await db.query("DELETE FROM main_messages WHERE thread_id = 1; DELETE FROM main_message_participants WHERE thread_id = 1; DELETE FROM rora WHERE id = 28");
    assert.equal((await one("SELECT count(*)::int n FROM child_safety_preserved_messages WHERE preservation_id = $1", [p.preservation_id])).n, 151);
  });

  await check("rollback keeps every preserved row (renamed aside) and removes the triggers and functions; re-apply works", async () => {
    const before = (await one("SELECT count(*)::int n FROM child_safety_preserved_messages")).n;
    const notices = [];
    const watcher = new pg.Client({ connectionString: db.connectionString });
    await watcher.connect();
    watcher.on("notice", (n) => notices.push(n.message));
    await watcher.query(m18Rollback);
    await watcher.end();
    await db.query(m18Rollback);
    assert.equal(await restrictedMd5(), RESTRICTED_LIVE_MD5, "the restricted set returns to its live definition exactly");
    const groomingReports = (await one("SELECT count(*)::int n FROM content_reports WHERE reason_code = 'child_grooming'")).n;
    assert.ok(groomingReports > 0);
    assert.ok(notices.some((m) => m.includes(`${groomingReports} report(s) use child_grooming`)), "kept with a notice: reports use it");
    assert.match((await one("SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname = 'content_reports_reason_code_check'")).d, /child_grooming/);
    assert.equal((await one("SELECT count(*)::int n FROM child_safety_preserved_messages_rolled_back")).n, before);
    assert.equal((await one("SELECT count(*)::int n FROM pg_trigger WHERE NOT tgisinternal AND tgrelid = 'public.content_reports'::regclass")).n, 0);
    assert.equal((await one("SELECT to_regprocedure('public.preserve_child_safety_conversation_v1(text,uuid,uuid,boolean)') f")).f, null);
    await db.query(m18);
    assert.equal((await one("SELECT count(*)::int n FROM child_safety_preserved_conversations")).n, 0);
  });

  process.stdout.write(`\n${checks}/${checks} checks passed\n`);
} finally {
  await db.stop();
}
