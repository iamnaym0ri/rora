// CHILD-SAFETY-L1 (PLATFORM-SWEEP Part 3) — migrations 01 (evidence, legal hold,
// one-transaction match record), 02 (moderation history append-only), 03
// (heartbeat components) and 04 (the database evidence fallback, owner decision
// 29 Oct: no volume) on the
// disposable PostgreSQL helper, beside the LIVE byte-removal gate
// (tests/fixtures/mainBatch5LiveMediaRemovalGate.sql) patched by MAIN-B5 D6, and
// the REAL match handler (mediaArch/knownContent/matchHandling.js) calling the
// database as service_role through tests/helpers/pgRestSubset.mjs (not PostgREST;
// it issues the same rpc shape). Fixture rows only. The only image is a
// generated 8×8 solid-colour PNG; the "match" is a mocked matcher answer.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import sharp from "sharp";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const { createMatchHandler, recoverKnownContentMatches, EVIDENCE_BUCKET } = await import("../mediaArch/knownContent/matchHandling.js");
const { openEvidence, openEvidenceFacts } = await import("../mediaArch/knownContent/evidenceSeal.js");
const { createManualCyberTiplineReporter } = await import("../mediaArch/knownContent/reporters/manualCyberTipline.js");

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r/g, "");
const m01 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-28_01_known_content_evidence.sql");
const m01Rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-10-28_01_known_content_evidence.rollback.sql");
const m02 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-28_02_moderation_history_append_only.sql");
const m02Rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-10-28_02_moderation_history_append_only.rollback.sql");
const b5 = read("../scripts/sql/MAIN_B5_2026-10-18_child_safety_preservation.sql");
const liveGate = read("./fixtures/mainBatch5LiveMediaRemovalGate.sql");
// The live ban layer (account_is_banned_v1, account_content_hidden_v1), verbatim
// from the migration that created it: what hides a banned account's existing
// content and media (the readers call account_content_hidden_v1; live 28 Oct:
// evidence/catalog/l1-quarantine-live-results.json).
const banLayer = read("../scripts/sql/TRACK_B_2026-10-03_ban_hides_content.sql");
const banPredicates = banLayer.slice(banLayer.indexOf("CREATE OR REPLACE FUNCTION public.account_is_banned_v1"),
  banLayer.indexOf("-- 3. The content readers"));
const m03 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-28_03_heartbeat_components.sql");
const m04 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-28_04_known_content_pending.sql");
const m04Rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-10-28_04_known_content_pending.rollback.sql");
// The live operator-session check, taken verbatim from the migration that created it.
const ms13 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_13_child_safety.sql");
const operatorSession = ms13.slice(ms13.indexOf("CREATE OR REPLACE FUNCTION public.child_safety_operator_session_v1"), ms13.indexOf("END $$;", ms13.indexOf("child_safety_operator_session_v1(p_actor uuid")) + "END $$;".length);

const db = await startDisposablePostgres("child-safety-l1-evidence", { dataTmpfsMb: 128, image: "postgres:17" });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const refusal = async (promise) => promise.then(() => null, (error) => error);
const ROOT = "00000000-0000-4000-8000-0000000000f1", ADMIN = "00000000-0000-4000-8000-0000000000a1";
const SESSION = "00000000-0000-4000-8000-0000000000e1";
// A well-formed seal envelope's shape (the fields evidenceSeal.js writes), for
// SQL-only fixtures; the handler checks use real seals.
const envelopeFor = (digest) => ({ alg: "rora-evidence-seal.v1:RSA-OAEP-256+A256GCM", keyId: "fixture",
  wrappedKey: "d3JhcHBlZA==", contentIv: "aXY=", contentTag: "dGFn", contentCiphertextSha256: digest,
  factsIv: "aXY=", factsTag: "dGFn", factsCiphertext: "e30=" });

async function asRole(role, fn) {
  const client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  try { await client.query(`SET ROLE ${role}`); return await fn(client); } finally { await client.end(); }
}

try {
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false, file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE privileged_accounts(id uuid PRIMARY KEY, status text, tier text);
    CREATE TABLE privileged_sessions(id uuid PRIMARY KEY, account_id uuid, invalidated_at timestamptz, expires_at timestamptz);
    -- child_safety_cases as live on 28 Oct (evidence/catalog/l1-catalog-results.json).
    CREATE TABLE child_safety_cases(case_reference text PRIMARY KEY CHECK (case_reference ~ '^RORA-[0-9a-f-]{36}$'),
      subject_type text NOT NULL, subject_id text NOT NULL,
      state text NOT NULL DEFAULT 'open' CHECK (state = ANY (ARRAY['open','assessing','awaiting_external_report','resolved','closed_no_escalation'])),
      opened_at timestamptz NOT NULL DEFAULT now(), opened_by uuid REFERENCES privileged_accounts(id), assigned_to uuid REFERENCES privileged_accounts(id), assessment_ref text,
      external_report_status text NOT NULL DEFAULT 'not_reported' CHECK (external_report_status = ANY (ARRAY['not_reported','reported','acknowledged'])),
      external_report_reference text, external_reported_at timestamptz, acknowledgment_reference text,
      acknowledged_at timestamptz, reported_by uuid REFERENCES privileged_accounts(id), resolved_at timestamptz, resolution text, updated_at timestamptz NOT NULL DEFAULT now(),
      origin text CHECK (origin IS NULL OR origin IN ('human_review','user_report','specialist_match','specialist_priority','legacy_automated')),
      resolved_by uuid, acknowledged_by uuid,
      CONSTRAINT child_safety_cases_subject_type_check CHECK (subject_type = ANY (ARRAY['post','comment','seed_asset','main_dm_message','verse_dm_message',
        'verse_chat_message','user_profile','verse_profile','board_cover','verse_visual','verse_resource','main_group_avatar'])),
      CONSTRAINT child_safety_cases_reported_has_evidence CHECK (external_report_status = 'not_reported' OR (external_report_reference IS NOT NULL AND external_reported_at IS NOT NULL)));
    CREATE UNIQUE INDEX child_safety_cases_one_open_per_subject ON child_safety_cases (subject_type, subject_id) WHERE state NOT IN ('resolved','closed_no_escalation');
    CREATE TABLE content_reports(id uuid PRIMARY KEY, subject_type text, subject_id text, reason_code text, status text, created_at timestamptz DEFAULT now());
    CREATE TABLE rora(id integer PRIMARY KEY, username text, name text, email text, password text, email_enc text, email_verified boolean, created_via text,
      created_at timestamptz, last_login_at timestamptz, birth_date date, age_band text, is_minor boolean);
    CREATE TABLE rora_posts(id bigint PRIMARY KEY, user_id integer REFERENCES rora(id) ON DELETE CASCADE, text_content text, media jsonb, metadata jsonb, created_at timestamptz DEFAULT now());
    CREATE TABLE rora_comments(id bigint PRIMARY KEY, post_id bigint, user_id integer, text text, created_at timestamptz DEFAULT now());
    CREATE TABLE owned_media_objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket text, object_key text, owner_user_id bigint, audience text DEFAULT 'owner',
      created_at timestamptz DEFAULT now(), deleted_at timestamptz, provenance text DEFAULT 'upload', legacy_urls text[] DEFAULT '{}');
    CREATE TABLE media_storage_references(bucket text, object_key text, source_table text, source_id text, owner_user_id bigint, scope_id text, active boolean);
    CREATE TABLE media_storage_fences(bucket text, object_key text, epoch bigint NOT NULL DEFAULT 0, state text NOT NULL DEFAULT 'live', started_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY (bucket, object_key));
    CREATE TABLE safety_media_holds(case_reference text, bucket text, object_key text, assessment_ref text, report_reference text, reported_at timestamptz, expires_at timestamptz, review_at timestamptz);
    CREATE TABLE copyright_media_holds(case_reference text, bucket text, object_key text, assessment_ref text, review_at timestamptz, expires_at timestamptz);
    CREATE TABLE account_deletion_requests(id bigint, cleanup_user_id bigint, claim_token uuid, status text, purge_after timestamptz);
    CREATE TABLE main_message_participants(thread_id bigint, closed_at timestamptz);
    CREATE TABLE media_removal_steps(kind text, entity_id text, completed_at timestamptz);
    -- moderation tables: live columns, checks and the unique subject index; live grants (full DML) to the three API roles.
    CREATE TABLE moderation_subject_state(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text NOT NULL, subject_id text NOT NULL,
      origin_architecture text NOT NULL CHECK (origin_architecture IN ('main','verse')), verse_type text, owner_user_id bigint, owner_subaccount_id bigint,
      visibility_state text NOT NULL DEFAULT 'visible' CHECK (visibility_state IN ('visible','soft_hidden','quarantined','removed')),
      decision_state text NOT NULL DEFAULT 'clean' CHECK (decision_state IN ('clean','flagged','pending_review','actioned')),
      reason_codes jsonb DEFAULT '[]', confidence_scores jsonb DEFAULT '{}', policy_version uuid, actioned_by uuid REFERENCES privileged_accounts(id),
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), assigned_to uuid, owner_notified_at timestamptz,
      notification_type text, metadata jsonb DEFAULT '{}');
    CREATE UNIQUE INDEX idx_mod_subject_unique ON moderation_subject_state (subject_type, subject_id);
    CREATE TABLE moderation_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text NOT NULL, subject_id text NOT NULL,
      event_type text NOT NULL CHECK (event_type IN ('auto_flagged','auto_removed','auto_quarantined','reported','reviewed','cleared','soft_hidden','quarantined','removed','escalated','appealed','restored','account_restricted','account_banned')),
      actor_type text NOT NULL CHECK (actor_type IN ('system','user','mod','admin','root')), actor_id text, previous_state jsonb, new_state jsonb,
      reason_codes jsonb DEFAULT '[]', ip_address text, session_id text, policy_version uuid, created_at timestamptz NOT NULL DEFAULT now(),
      verdict_sequence integer, was_overturned boolean DEFAULT false, overturned_by_event_id bigint);
    CREATE TABLE privilege_audit_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), action_type text, created_at timestamptz DEFAULT now());
    CREATE TABLE verse_moderation_actions(id bigserial PRIMARY KEY, report_id bigint, verse_id bigint, actor_user_id bigint, action text, created_at timestamptz DEFAULT now());
    ALTER TABLE moderation_subject_state ENABLE ROW LEVEL SECURITY; ALTER TABLE moderation_events ENABLE ROW LEVEL SECURITY;
    ALTER TABLE privilege_audit_log ENABLE ROW LEVEL SECURITY; ALTER TABLE verse_moderation_actions ENABLE ROW LEVEL SECURITY;
    GRANT ALL ON moderation_subject_state, moderation_events TO anon, authenticated, service_role;
    GRANT ALL ON privilege_audit_log, verse_moderation_actions TO service_role;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    GRANT SELECT ON child_safety_cases TO service_role;
    -- The API's session revocation RPC (stub that records the call).
    CREATE TABLE revoked_sessions_log(user_id integer, at timestamptz DEFAULT clock_timestamp());
    CREATE FUNCTION revoke_user_sessions(p_user_id integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS
      $$ BEGIN INSERT INTO revoked_sessions_log(user_id) VALUES (p_user_id); RETURN 1; END $$;
    REVOKE ALL ON FUNCTION revoke_user_sessions(integer) FROM PUBLIC; GRANT EXECUTE ON FUNCTION revoke_user_sessions(integer) TO service_role;
    -- An existing definer function that anonymises history (the purge's shape): must keep working after 02.
    CREATE FUNCTION fixture_definer_anonymise(p_user bigint) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS
      $$ UPDATE verse_moderation_actions SET actor_user_id = NULL WHERE actor_user_id = p_user $$;
    GRANT EXECUTE ON FUNCTION fixture_definer_anonymise(bigint) TO service_role;`);
  await db.query(liveGate);
  await db.query(b5);
  await db.query(operatorSession);
  await db.query(`CREATE TABLE account_erasure_ledger(user_id bigint);
    CREATE FUNCTION account_is_hidden(p_user_id bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
      SELECT EXISTS(SELECT 1 FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging'))
          OR EXISTS(SELECT 1 FROM account_erasure_ledger WHERE user_id=p_user_id) $$;`);
  await db.query(banPredicates);
  await db.query(`CREATE TABLE platform_heartbeats(tick_at timestamptz NOT NULL, writer_id text NOT NULL, observed_at timestamptz NOT NULL DEFAULT now(),
    cadence_seconds integer NOT NULL, release_id text, retain_until timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tick_at, writer_id));`);
  await db.query(`INSERT INTO privileged_accounts VALUES ('${ROOT}','active','root'), ('${ADMIN}','active','admin');
    INSERT INTO privileged_sessions VALUES ('${SESSION}', '${ROOT}', NULL, now() + interval '1 hour');
    INSERT INTO rora VALUES (70, 'fixture_uploader', 'Fixture', 'u@example.invalid', 'secret-hash', 'enc:fixture', true, 'email', now() - interval '9 days', now(), '2000-01-01', 'adult', false),
                            (71, 'fixture_other', 'Other', 'o@example.invalid', 'secret-hash', 'enc:other', true, 'email', now(), now(), '2001-01-01', 'adult', false),
                            (72, 'fixture_prior', 'Prior', 'p@example.invalid', 'secret-hash', 'enc:prior', true, 'email', now(), now(), '2001-01-01', 'adult', false),
                            (73, 'fixture_recovery', 'Recovery', 'r@example.invalid', 'secret-hash', 'enc:recovery', true, 'email', now(), now(), '2001-01-01', 'adult', false),
                            (74, 'fixture_fallback', 'Fallback', 'f@example.invalid', 'secret-hash', 'enc:fallback', true, 'email', now(), now(), '2001-01-01', 'adult', false),
                            (75, 'fixture_heldonly', 'Held', 'h@example.invalid', 'secret-hash', 'enc:held', true, 'email', now(), now(), '2001-01-01', 'adult', false);
    INSERT INTO moderation_subject_state(subject_type, subject_id, origin_architecture, owner_user_id, visibility_state, decision_state, reason_codes, metadata)
      VALUES ('user_profile', '72', 'main', 72, 'removed', 'actioned', '["csam"]', '{"ban_type":"suspension","suspended_until":"2026-11-01T00:00:00Z"}');
    INSERT INTO verse_moderation_actions(report_id, verse_id, actor_user_id, action) VALUES (1, 1, 70, 'note');`);

  await check("migration 01 applies, and applies again unchanged (idempotent)", async () => {
    await db.query(m01);
    await db.query(m01);
    assert.equal((await one(`SELECT count(*)::int n FROM pg_proc WHERE proname IN ('record_known_content_match_v1','account_child_safety_hold_v1','export_known_content_evidence_v1')`)).n, 3);
    const def = (await one(`SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname='child_safety_cases_subject_type_check'`)).d;
    assert.match(def, /upload_admission/); assert.match(def, /main_group_avatar/);
    const bucket = await one(`SELECT public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id='child-safety-evidence'`);
    assert.equal(bucket.public, false); assert.deepEqual(bucket.allowed_mime_types, ["application/octet-stream"]);
  });

  await check("the evidence store and its access log are restricted: RLS on, no table privilege for anon, authenticated or service_role", async () => {
    for (const table of ["child_safety_known_content_evidence", "child_safety_evidence_access_log"]) {
      assert.equal((await one(`SELECT relrowsecurity r FROM pg_class WHERE relname=$1`, [table])).r, true);
      for (const role of ["anon", "authenticated", "service_role"]) {
        for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE"]) {
          assert.equal((await one(`SELECT has_table_privilege($1, $2, $3) p`, [role, `public.${table}`, priv])).p, false, `${role} ${priv} ${table}`);
        }
      }
    }
    const denied = await refusal(asRole("service_role", (c) => c.query(`SELECT * FROM child_safety_known_content_evidence`)));
    assert.equal(denied?.code, "42501");
  });

  await check("function grants: record and hold executable by service_role only; export by no API role", async () => {
    const x = async (role, fn) => (await one(`SELECT has_function_privilege($1, $2, 'EXECUTE') p`, [role, fn])).p;
    for (const fn of ["record_known_content_match_v1(uuid,bigint,jsonb,jsonb)", "account_child_safety_hold_v1(bigint)", "known_content_match_status_v1(uuid)",
      "mark_known_content_bytes_preserved_v1(uuid,text)", "claim_known_content_alerts_v1(integer)", "finish_known_content_alert_v1(bigint,boolean,text)", "known_content_alert_states_v1(text[])"]) {
      assert.equal(await x("service_role", fn), true, fn); assert.equal(await x("anon", fn), false, fn); assert.equal(await x("authenticated", fn), false, fn);
    }
    for (const role of ["service_role", "anon", "authenticated"]) {
      assert.equal(await x(role, "export_known_content_evidence_v1(uuid,uuid,uuid,text)"), false);
      assert.equal(await x(role, "child_safety_hold_guard_v1()"), false);
      for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE"]) assert.equal((await one(`SELECT has_table_privilege($1,'public.child_safety_known_content_alerts',$2) p`, [role, priv])).p, false);
    }
  });

  const defsBefore04 = {};
  await check("migration 04 (database evidence fallback) applies idempotently; the table is restricted and write-once; functions service_role only; guards no API role; D-066 read as service_role", async () => {
    for (const fn of ["account_child_safety_hold_v1(bigint)", "child_safety_hold_guard_v1()"]) defsBefore04[fn] = (await one(`SELECT pg_get_functiondef($1::regprocedure) d`, [fn])).d;
    await db.query(m04); await db.query(m04);
    assert.equal((await one(`SELECT relrowsecurity r FROM pg_class WHERE relname='child_safety_known_content_pending'`)).r, true);
    const x = async (role, fn) => (await one(`SELECT has_function_privilege($1, $2, 'EXECUTE') p`, [role, fn])).p;
    for (const role of ["anon", "authenticated", "service_role"]) {
      for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE"]) assert.equal((await one(`SELECT has_table_privilege($1,'public.child_safety_known_content_pending',$2) p`, [role, priv])).p, false, `${role} ${priv}`);
      for (const fn of ["known_content_pending_guard_v1()", "known_content_pending_immutable_v1()"]) assert.equal(await x(role, fn), false, `${role} ${fn}`);
      if (role !== "service_role") for (const fn of ["known_content_seal_envelope_valid_v1(jsonb)", "known_content_seal_digest_v1(jsonb)"]) assert.equal(await x(role, fn), false, `${role} ${fn}`);
    }
    for (const fn of ["hold_known_content_pending_v1(uuid,jsonb,text,text)", "list_known_content_pending_v1(integer)", "read_known_content_pending_seal_v1(uuid)",
      "clear_known_content_pending_v1(uuid,text)", "known_content_evidence_store_ready_v1()", "account_child_safety_hold_v1(bigint)"]) {
      assert.equal(await x("service_role", fn), true, fn); assert.equal(await x("anon", fn), false, fn); assert.equal(await x("authenticated", fn), false, fn);
    }
    const ready = await asRole("service_role", (c) => c.query(`SELECT known_content_evidence_store_ready_v1() r, (SELECT count(*)::int FROM list_known_content_pending_v1(5)) n`));
    assert.deepEqual(ready.rows[0], { r: true, n: 0 });
    assert.equal((await refusal(asRole("service_role", (c) => c.query(`SELECT * FROM child_safety_known_content_pending`))))?.code, "42501");
  });

  // The real match handler, as service_role, with a generated key pair and a capturing storage double.
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
  const env = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
  const bytes = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#3366ff" } }).png().toBuffer();
  const stored = new Map();
  const mails = [];
  const ended = [];
  const runtime = new pg.Client({ connectionString: db.connectionString });
  await runtime.connect();
  await runtime.query("SET ROLE service_role");
  const rest = createPgRestSubset(runtime);
  rest.storage = { from: (bucket) => ({
    upload: async (key, body, opts) => { if (stored.has(`${bucket}/${key}`)) return { error: { message: "The resource already exists" } }; stored.set(`${bucket}/${key}`, { body: Buffer.from(body), opts }); return { error: null }; },
    download: async (key) => (stored.has(`${bucket}/${key}`) ? { data: new Blob([stored.get(`${bucket}/${key}`).body]), error: null } : { data: null, error: { message: "not found" } }),
    // Supabase Storage semantics: one folder level; `search` is a name prefix.
    list: async (prefix, { search = "" } = {}) => ({ data: [...stored.keys()].filter((k) => k.startsWith(`${bucket}/${prefix}/`)).map((k) => k.slice(`${bucket}/${prefix}/`.length)).filter((n) => !n.includes("/") && n.toLowerCase().startsWith(search.toLowerCase())).map((name) => ({ name })), error: null }),
    remove: async (keys) => { for (const k of keys) stored.delete(`${bucket}/${k}`); return { error: null }; },
  }) };
  const handle = createMatchHandler({
    env, db: rest, reporter: createManualCyberTiplineReporter(),
    send: async (mail) => { mails.push(mail); return { sent: true }; },
    endStreams: ({ userId }) => ended.push(userId),
    log: { warn() {}, error() {}, info() {} },
  });
  const shieldMatch = { status: "match", provider: "arachnid_shield", matchRef: { classification: "csam", matchType: "exact", test: false,
    scannedSha256: "a".repeat(64), scannedSha1Base32: "FIXTURESHA1", sizeBytes: bytes.length, nearMatches: [] } };
  let first;

  await check("a match (mocked answer) is recorded in ONE call as service_role: case report_pending, evidence, legal hold, preserved object, suspension, audit", async () => {
    first = await handle({ bytes, mime: "image/png", mediaClass: "image", uploaderUserId: 70, matches: [shieldMatch],
      context: { folder: "verse/215/posts/70", originalName: "colour.png", uploadContext: { ip: "203.0.113.45", userAgent: "fixture-agent/1.0", receivedAt: "2026-10-28T00:00:00Z" } } });
    assert.ok(first.caseReference?.startsWith("RORA-"));
    assert.deepEqual({ ...first.steps }, { sealed: true, bytesPreserved: true, durable: "bucket", recorded: true, indexed: true, suspended: true, sessionsRevoked: true, reported: "report_pending", alerted: true });
    assert.equal(stored.has(`${EVIDENCE_BUCKET}/known-content/pending/${first.evidenceId}.record.json`), false, "a complete match leaves no pending record");
    const c = await one(`SELECT * FROM child_safety_cases WHERE case_reference=$1`, [first.caseReference]);
    assert.equal(c.subject_type, "upload_admission"); assert.equal(c.subject_id, first.evidenceId);
    assert.equal(c.state, "awaiting_external_report"); assert.equal(c.external_report_status, "not_reported");
    assert.equal(c.origin, "specialist_match"); assert.equal(c.opened_by, null);
    const e = await one(`SELECT * FROM child_safety_known_content_evidence WHERE evidence_id=$1`, [first.evidenceId]);
    assert.equal(e.uploader_user_id, "70"); assert.equal(e.provider, "arachnid_shield"); assert.equal(e.classification, "csam");
    assert.equal(e.surface, "verse/:id/posts/:id"); assert.equal(e.verse_id, "215");
    assert.equal(e.content_sha256, crypto.createHash("sha256").update(bytes).digest("hex"));
    assert.equal(e.coarse_address, "203.0.113.x");
    assert.equal(JSON.stringify(e).includes("203.0.113.45"), false, "the exact address is only inside the seal");
    assert.equal(JSON.stringify(e).includes("fixture-agent"), false, "the user agent is only inside the seal");
    assert.equal(e.account_snapshot.username, "fixture_uploader"); assert.equal(e.account_snapshot.password, undefined); assert.equal(e.account_snapshot.birth_date, undefined);
    assert.ok(new Date(e.preserve_until) - new Date(e.recorded_at) >= 365 * 86400000);
    assert.equal(e.evidence_bucket, EVIDENCE_BUCKET);
    const pm = await one(`SELECT * FROM child_safety_preserved_media WHERE case_reference=$1`, [first.caseReference]);
    assert.equal(pm.bucket, EVIDENCE_BUCKET); assert.equal(pm.object_key, e.evidence_object_key);
    const s = await one(`SELECT * FROM moderation_subject_state WHERE subject_type='user_profile' AND subject_id='70'`);
    assert.equal(s.visibility_state, "removed"); assert.equal(s.decision_state, "actioned"); assert.deepEqual(s.reason_codes, ["csam_match", "child_safety_match"]);
    assert.equal(s.metadata.ban_type, "suspension"); assert.equal(s.metadata.suspended_until, undefined); assert.equal(s.metadata.case_reference, first.caseReference);
    const ev = (await db.query(`SELECT subject_type, event_type, actor_type FROM moderation_events ORDER BY subject_type`)).rows;
    assert.deepEqual(ev, [{ subject_type: "upload_admission", event_type: "auto_removed", actor_type: "system" }, { subject_type: "user_profile", event_type: "account_restricted", actor_type: "system" }]);
    assert.deepEqual((await db.query(`SELECT user_id FROM revoked_sessions_log`)).rows, [{ user_id: 70 }]); assert.deepEqual(ended, [70]);
  });

  await check("the sealed evidence opens only with the owner's private key and holds the exact bytes and the request facts", async () => {
    const e = await one(`SELECT seal, evidence_bucket, evidence_object_key FROM child_safety_known_content_evidence WHERE evidence_id=$1`, [first.evidenceId]);
    const object = stored.get(`${e.evidence_bucket}/${e.evidence_object_key}`);
    assert.ok(object); assert.equal(object.opts.upsert, false); assert.equal(object.body.equals(bytes), false, "the stored object is ciphertext");
    assert.equal(crypto.createHash("sha256").update(object.body).digest("hex"), e.seal.contentCiphertextSha256);
    const opened = openEvidence({ envelope: e.seal, contentCiphertext: object.body, privateKey });
    assert.ok(opened.content.equals(bytes));
    assert.deepEqual(opened.facts, { clientAddress: "203.0.113.45", userAgent: "fixture-agent/1.0", originalName: "colour.png", folder: "verse/215/posts/70", receivedAt: "2026-10-28T00:00:00Z" });
    assert.deepEqual(openEvidenceFacts({ envelope: e.seal, privateKey }), opened.facts, "the facts open without decrypting the image");
    const { privateKey: otherKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
    assert.throws(() => openEvidence({ envelope: e.seal, contentCiphertext: object.body, privateKey: otherKey }));
  });

  await check("the owner alert carries IDs only: no image, no link, no account id, no address", async () => {
    assert.equal(mails.length, 1);
    assert.equal(mails[0].subject, "Child-safety match — report required");
    assert.match(mails[0].text, new RegExp(first.caseReference)); assert.match(mails[0].text, new RegExp(first.evidenceId));
    for (const leak of ["http", "/media", "203.0.113", "fixture_uploader", "colour.png", " 70\n", "u@example"]) assert.equal(mails[0].text.includes(leak), false, leak);
  });

  await check("record is idempotent on the evidence id (a retried call writes nothing new)", async () => {
    const before = await one(`SELECT (SELECT count(*) FROM child_safety_cases) c, (SELECT count(*) FROM moderation_events) m, (SELECT count(*) FROM child_safety_known_content_evidence) e`);
    const again = await rest.rpc("record_known_content_match_v1", { p_evidence_id: first.evidenceId, p_uploader: 70, p_match: { provider: "arachnid_shield" }, p_evidence: { contentSha256: "b".repeat(64) } });
    assert.equal(again.error, null); assert.equal(again.data[0].case_reference, first.caseReference);
    const after = await one(`SELECT (SELECT count(*) FROM child_safety_cases) c, (SELECT count(*) FROM moderation_events) m, (SELECT count(*) FROM child_safety_known_content_evidence) e`);
    assert.deepEqual(after, before);
  });

  await check("an existing timed suspension with a restricted code is merged and made indefinite (it can no longer lapse on its own)", async () => {
    const r = await handle({ bytes, mime: "image/png", mediaClass: "image", uploaderUserId: 72, matches: [shieldMatch], context: { folder: "shell/posts/72" } });
    assert.equal(r.steps.recorded, true);
    const s = await one(`SELECT reason_codes, metadata FROM moderation_subject_state WHERE subject_type='user_profile' AND subject_id='72'`);
    assert.deepEqual([...s.reason_codes].sort(), ["child_safety_match", "csam", "csam_match"]);
    assert.equal(s.metadata.suspended_until, undefined); assert.equal(s.metadata.suspension_kind, "child_safety_match");
  });

  await check("existing content is quarantined: the live ban layer reads the match suspension as a ban in force (content and media hidden), and a prior timed suspension no longer lapses", async () => {
    const hidden = async (u) => (await one(`SELECT account_content_hidden_v1($1) h`, [u])).h;
    assert.equal(await hidden(70), true, "the uploader's existing posts, comments, messages, profile and media are hidden");
    assert.equal(await hidden(71), false, "an account with no match is untouched");
    assert.equal(await hidden(72), true, "the merged suspension has no end, so it stays in force");
    const restricted = (await one(`SELECT reason_codes->>0 first FROM moderation_subject_state WHERE subject_type='user_profile' AND subject_id='70'`)).first;
    assert.equal(restricted, "csam_match", "the existing restricted specialist code comes first for every database and worker list");
  });

  await check("one transaction: a refused record leaves nothing behind (no case, no suspension, no event)", async () => {
    const before = await one(`SELECT (SELECT count(*) FROM child_safety_cases) c, (SELECT count(*) FROM moderation_events) m, (SELECT count(*) FROM moderation_subject_state) s`);
    const bad = await rest.rpc("record_known_content_match_v1", { p_evidence_id: crypto.randomUUID(), p_uploader: 71,
      p_match: { provider: "arachnid_shield" }, p_evidence: { contentSha256: "not-a-digest", mime: "image/png", mediaClass: "image", sizeBytes: 10, bytesPreserved: false } });
    assert.equal(bad.error?.code, "23514");
    const after = await one(`SELECT (SELECT count(*) FROM child_safety_cases) c, (SELECT count(*) FROM moderation_events) m, (SELECT count(*) FROM moderation_subject_state) s`);
    assert.deepEqual(after, before);
  });

  await check("a vendor TEST classification is blocked and recorded, never suspends, never preserves bytes, never opens a case", async () => {
    const test = await handle({ bytes, mime: "image/png", mediaClass: "image", uploaderUserId: 71,
      matches: [{ ...shieldMatch, matchRef: { ...shieldMatch.matchRef, classification: "test", test: true } }], context: { folder: "shell/posts/71" } });
    assert.equal(test.caseReference, null); assert.equal(test.vendorTest, true);
    const e = await one(`SELECT vendor_test, case_reference, bytes_preserved, account_snapshot FROM child_safety_known_content_evidence WHERE evidence_id=$1`, [test.evidenceId]);
    assert.deepEqual(e, { vendor_test: true, case_reference: null, bytes_preserved: false, account_snapshot: null });
    assert.equal((await one(`SELECT count(*)::int n FROM moderation_subject_state WHERE subject_id='71'`)).n, 0);
    assert.equal((await db.query(`SELECT user_id FROM revoked_sessions_log WHERE user_id=71`)).rows.length, 0);
    assert.equal(mails.at(-1).subject, "Child-safety TEST match — no report required");
    const refused = await rest.rpc("record_known_content_match_v1", { p_evidence_id: crypto.randomUUID(), p_uploader: 71,
      p_match: { provider: "arachnid_shield", vendorTest: true }, p_evidence: { bytesPreserved: true } });
    assert.match(refused.error?.message || "", /vendor_test_is_not_evidence/);
  });

  await check("the single byte-removal gate refuses to remove the sealed evidence object", async () => {
    const e = await one(`SELECT evidence_bucket b, evidence_object_key k FROM child_safety_known_content_evidence WHERE evidence_id=$1`, [first.evidenceId]);
    const error = await refusal(db.query(`SELECT begin_media_storage_removal_v1($1, $2) r`, [e.b, e.k]));
    assert.match(String(error?.message), /media_safety_evidence_hold/);
  });

  await check("the legal hold: in force for the uploader, absent for others and for a vendor test; readable by service_role", async () => {
    const hold = async (u) => (await rest.rpc("account_child_safety_hold_v1", { p_user_id: u })).data;
    assert.ok(new Date(await hold(70)) - Date.now() > 364 * 86400000);
    assert.equal(await hold(71), null);
    assert.equal(await hold(9999), null);
  });

  await check("the hold at the database: no code version can delete a held account; once the hold lapses the account deletes and the evidence survives (no FK)", async () => {
    const fks = (await db.query(`SELECT conrelid::regclass::text t FROM pg_constraint WHERE contype='f' AND confrelid='public.rora'::regclass`)).rows.map((r) => r.t);
    assert.equal(fks.includes("child_safety_known_content_evidence"), false);
    assert.match(String((await refusal(db.query(`DELETE FROM rora WHERE id = 70`)))?.message), /child_safety_legal_hold/);
    assert.equal((await one(`SELECT count(*)::int n FROM rora WHERE id = 70`)).n, 1);
    await db.query(`DELETE FROM rora WHERE id = 99999`);
    await db.query(`UPDATE child_safety_known_content_evidence SET recorded_at = now() - interval '2 years', preserve_until = now() - interval '1 day' WHERE uploader_user_id = 70`);
    await db.query(`DELETE FROM rora WHERE id = 70`);
    const e = await one(`SELECT uploader_user_id, account_snapshot->>'username' u FROM child_safety_known_content_evidence WHERE evidence_id=$1`, [first.evidenceId]);
    assert.deepEqual(e, { uploader_user_id: "70", u: "fixture_uploader" });
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_cases WHERE case_reference=$1`, [first.caseReference])).n, 1);
  });

  await check("PS-SAFE-API-713: the root export returns every reporting fact (account snapshot, classification, hashes, context, digest) and never bytes", async () => {
    const row = await one(`SELECT * FROM export_known_content_evidence_v1($1, $2, $3, 'NCMEC CyberTipline report preparation')`, [first.evidenceId, ROOT, SESSION]);
    assert.equal(row.account_snapshot.username, "fixture_uploader"); assert.equal(row.account_snapshot.password, undefined);
    assert.equal(row.uploader_user_id, "70"); assert.equal(row.classification, "csam"); assert.equal(row.match_type, "exact");
    assert.equal(row.provider_match.scannedSha256, "a".repeat(64)); assert.equal(row.surface, "verse/:id/posts/:id"); assert.equal(row.verse_id, "215");
    assert.equal(row.content_sha256, crypto.createHash("sha256").update(bytes).digest("hex")); assert.equal(row.coarse_address, "203.0.113.x");
    assert.ok(row.detected_at && row.evidence_object_key && row.seal);
    const cols = (await db.query(`SELECT * FROM export_known_content_evidence_v1($1, $2, $3, 'second read')`, [first.evidenceId, ROOT, SESSION])).fields.map((f) => f.name);
    for (const banned of ["content", "bytes", "content_ciphertext", "image"]) assert.equal(cols.includes(banned), false);
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_evidence_access_log WHERE evidence_id=$1`, [first.evidenceId])).n, 2);
  });

  await check("export: root with a live session gets the envelope (ciphertext only) and the access is logged; admin and a dead session are refused", async () => {
    const row = await one(`SELECT * FROM export_known_content_evidence_v1($1, $2, $3, 'NCMEC CyberTipline report preparation')`, [first.evidenceId, ROOT, SESSION]);
    assert.equal(row.case_reference, first.caseReference); assert.equal(row.seal.alg.startsWith("rora-evidence-seal.v1"), true);
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_evidence_access_log WHERE evidence_id=$1 AND actor=$2`, [first.evidenceId, ROOT])).n, 3, "every export read is logged (2 above, 1 here)");
    assert.match(String((await refusal(db.query(`SELECT * FROM export_known_content_evidence_v1($1, $2, $3, 'purpose')`, [first.evidenceId, ADMIN, SESSION])))?.message), /evidence_owner_required/);
    await db.query(`UPDATE privileged_sessions SET invalidated_at = now() WHERE id = $1`, [SESSION]);
    assert.match(String((await refusal(db.query(`SELECT * FROM export_known_content_evidence_v1($1, $2, $3, 'purpose')`, [first.evidenceId, ROOT, SESSION])))?.message), /safety_operator_session_required/);
    assert.equal((await refusal(asRole("service_role", (c) => c.query(`SELECT * FROM export_known_content_evidence_v1($1, $2, $3, 'purpose')`, [first.evidenceId, ROOT, SESSION]))))?.code, "42501");
  });

  await check("status-first recovery functions: status before and after a record; bytes marked preserved only with the recorded digest; idempotent", async () => {
    const id = crypto.randomUUID();
    const before = (await rest.rpc("known_content_match_status_v1", { p_evidence_id: id })).data[0];
    assert.equal(before.recorded, false);
    const sealed = envelopeFor("c".repeat(64));
    const rec = await rest.rpc("record_known_content_match_v1", { p_evidence_id: id, p_uploader: 73, p_match: { provider: "arachnid_shield", classification: "csam" },
      p_evidence: { contentSha256: "d".repeat(64), mime: "image/png", mediaClass: "image", sizeBytes: 10, bucket: EVIDENCE_BUCKET, objectKey: `known-content/${id}.seal`, bytesPreserved: false, envelope: sealed } });
    assert.equal(rec.error, null);
    const after = (await rest.rpc("known_content_match_status_v1", { p_evidence_id: id })).data[0];
    assert.deepEqual({ recorded: after.recorded, bytes_preserved: after.bytes_preserved, suspended: after.suspended }, { recorded: true, bytes_preserved: false, suspended: true });
    assert.match((await rest.rpc("mark_known_content_bytes_preserved_v1", { p_evidence_id: id, p_ciphertext_sha256: "e".repeat(64) })).error?.message || "", /evidence_digest_mismatch/);
    assert.equal((await rest.rpc("mark_known_content_bytes_preserved_v1", { p_evidence_id: id, p_ciphertext_sha256: "c".repeat(64) })).data, true);
    assert.equal((await rest.rpc("mark_known_content_bytes_preserved_v1", { p_evidence_id: id, p_ciphertext_sha256: "c".repeat(64) })).data, true);
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_preserved_media WHERE object_key = $1`, [`known-content/${id}.seal`])).n, 1);
    assert.ok(new Date((await one(`SELECT preserve_until p FROM child_safety_preserved_media WHERE object_key = $1`, [`known-content/${id}.seal`])).p) - Date.now() > 364 * 86400000);
  });

  await check("PS-SAFE-API-712: the alert outbox is written in the record transaction, claimed under a lease, retried, and finished sent or failed after 8 attempts", async () => {
    const id = crypto.randomUUID();
    await rest.rpc("record_known_content_match_v1", { p_evidence_id: id, p_uploader: 73, p_match: { provider: "arachnid_shield" },
      p_evidence: { contentSha256: "f".repeat(64), mime: "image/png", mediaClass: "image", sizeBytes: 10, bytesPreserved: false } });
    const outbox = await one(`SELECT a.* FROM child_safety_known_content_alerts a WHERE a.evidence_id = $1`, [id]);
    assert.equal(outbox.kind, "match"); assert.equal(outbox.attempts, 0);
    await db.query(`UPDATE child_safety_known_content_alerts SET sent_at = now() WHERE evidence_id <> $1 AND sent_at IS NULL`, [id]);
    const claimed = (await rest.rpc("claim_known_content_alerts_v1", { p_limit: 10 })).data;
    assert.deepEqual(claimed.map((c) => c.evidence_id), [id]); assert.equal(claimed[0].attempts, 1); assert.equal(claimed[0].suspended, true);
    assert.deepEqual((await rest.rpc("claim_known_content_alerts_v1", { p_limit: 10 })).data, [], "the lease hides it until its backoff");
    let state;
    for (let i = 0; i < 8; i++) {
      state = (await rest.rpc("finish_known_content_alert_v1", { p_alert_id: claimed[0].alert_id, p_sent: false, p_failure: "send_failed" })).data;
      if (state === "failed") break;
      await db.query(`UPDATE child_safety_known_content_alerts SET next_attempt_at = now() - interval '1 second' WHERE evidence_id = $1`, [id]);
      await rest.rpc("claim_known_content_alerts_v1", { p_limit: 10 });
    }
    assert.equal(state, "failed");
    const caseRef = (await one(`SELECT case_reference FROM child_safety_known_content_evidence WHERE evidence_id = $1`, [id])).case_reference;
    assert.deepEqual((await rest.rpc("known_content_alert_states_v1", { p_cases: [caseRef] })).data.map((r) => [r.alert_state, r.attempts]), [["failed", 8]]);
    assert.equal((await rest.rpc("finish_known_content_alert_v1", { p_alert_id: claimed[0].alert_id, p_sent: false, p_failure: "<script>" })).data, "failed");
    assert.equal((await one(`SELECT last_failure FROM child_safety_known_content_alerts WHERE evidence_id = $1`, [id])).last_failure, "send_failed");
  });

  await check("PS-SAFE-API-710: both record calls fail (as service_role) → the durable record holds the operation; recovery replays it through the real SQL: case, suspension, preserved bytes, outbox alert", async () => {
    let failRecord = 2;
    const flaky = { ...rest, storage: rest.storage, rpc: async (name, args) => (name === "record_known_content_match_v1" && failRecord-- > 0 ? { data: null, error: { code: "57P01", message: "terminating connection" } } : rest.rpc(name, args)) };
    const flakyMails = [];
    const flakyHandle = createMatchHandler({ env, db: flaky, reporter: createManualCyberTiplineReporter(), send: async (m) => { flakyMails.push(m); return { sent: true }; }, endStreams: () => {}, log: { warn() {}, error() {}, info() {} } });
    const r = await flakyHandle({ bytes, mime: "image/png", mediaClass: "image", uploaderUserId: 73, matches: [shieldMatch], context: { folder: "shell/posts/73" } });
    assert.deepEqual({ recorded: r.steps.recorded, durable: r.steps.durable, bytesPreserved: r.steps.bytesPreserved }, { recorded: false, durable: "bucket", bytesPreserved: true });
    assert.equal((await rest.rpc("known_content_match_status_v1", { p_evidence_id: r.evidenceId })).data[0].recorded, false);
    const record = JSON.parse(stored.get(`${EVIDENCE_BUCKET}/known-content/pending/${r.evidenceId}.record.json`).body.toString());
    assert.equal(flakyMails.at(-1).subject, "Child-safety match — recording pending");
    const recoveryMails = [];
    await db.query(`UPDATE child_safety_known_content_alerts SET sent_at = now() WHERE sent_at IS NULL AND failed_at IS NULL`);
    await recoverKnownContentMatches({ db: rest, env, send: async (m) => { recoveryMails.push(m); return { sent: true }; }, log: { warn() {}, error() {}, info() {} } });
    const status = (await rest.rpc("known_content_match_status_v1", { p_evidence_id: r.evidenceId })).data[0];
    assert.deepEqual({ recorded: status.recorded, bytes_preserved: status.bytes_preserved, suspended: status.suspended }, { recorded: true, bytes_preserved: true, suspended: true });
    const ev = await one(`SELECT seal, evidence_object_key FROM child_safety_known_content_evidence WHERE evidence_id = $1`, [r.evidenceId]);
    assert.deepEqual(ev.seal, record.operation.p_evidence.envelope, "the replay stored the original envelope, not a new seal");
    const s73 = await one(`SELECT visibility_state, reason_codes FROM moderation_subject_state WHERE subject_type='user_profile' AND subject_id='73'`);
    assert.equal(s73.visibility_state, "removed"); assert.ok(s73.reason_codes.includes("child_safety_match"));
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_preserved_media WHERE object_key = $1`, [ev.evidence_object_key])).n, 1);
    assert.equal(stored.has(`${EVIDENCE_BUCKET}/known-content/pending/${r.evidenceId}.record.json`), false);
    assert.deepEqual(recoveryMails.map((m) => m.subject), ["Child-safety match — report required"]);
    assert.match(recoveryMails[0].text, /Account suspended: yes/);
  });

  await check("owner decision (no volume): Storage down at the match → the REAL handler holds the identical operation and the sealed ciphertext in the restricted table; bytes, digest and a valid seal envelope agree (the sealer encrypts; the stored bytes are not the plaintext); write-once; undeletable until a digest-checked store; 04's rollback refuses; recovery moves it and clears it", async () => {
    const down = { from: () => ({
      upload: async () => ({ error: { message: "storage unavailable" } }),
      download: async () => ({ data: null, error: { message: "storage unavailable" } }),
      list: async () => ({ data: [], error: null }), remove: async () => ({ error: null }),
    }) };
    const handleDown = createMatchHandler({ env, db: { rpc: (n, a) => rest.rpc(n, a), storage: down }, reporter: createManualCyberTiplineReporter(),
      send: async () => ({ sent: true }), endStreams: () => {}, log: { warn() {}, error() {}, info() {} } });
    const r = await handleDown({ bytes, mime: "image/png", mediaClass: "image", uploaderUserId: 74, matches: [shieldMatch], context: { folder: "shell/posts/74" } });
    assert.deepEqual({ durable: r.steps.durable, recorded: r.steps.recorded, suspended: r.steps.suspended, bytesPreserved: r.steps.bytesPreserved },
      { durable: "database", recorded: true, suspended: true, bytesPreserved: false });
    const row = await one(`SELECT seal_sha256, encode(sha256(seal_ciphertext),'hex') d, seal_ciphertext c, position($2::bytea in seal_ciphertext) pos, operation, (preserve_until - held_at >= interval '1 year') AS held_year
                             FROM child_safety_known_content_pending WHERE evidence_id = $1`, [r.evidenceId, bytes.subarray(16, 48)]);
    assert.equal(row.d, row.seal_sha256); assert.equal(row.seal_sha256, row.operation.p_evidence.envelope.contentCiphertextSha256);
    assert.equal(row.pos, 0, "the plaintext is not in the stored bytes"); assert.equal(row.held_year, true);
    assert.equal(crypto.createHash("sha256").update(openEvidence({ envelope: row.operation.p_evidence.envelope, contentCiphertext: row.c, privateKey }).content).digest("hex"),
      crypto.createHash("sha256").update(bytes).digest("hex"), "the held ciphertext is the sealed original");
    const ev = await one(`SELECT seal, bytes_preserved FROM child_safety_known_content_evidence WHERE evidence_id = $1`, [r.evidenceId]);
    assert.deepEqual(ev.seal, row.operation.p_evidence.envelope); assert.equal(ev.bytes_preserved, false);
    // Write-once and undeletable before settlement, even for the table owner.
    assert.match(String((await refusal(db.query(`UPDATE child_safety_known_content_pending SET held_at = held_at WHERE evidence_id = $1`, [r.evidenceId])))?.message), /known_content_pending_immutable/);
    assert.match(String((await refusal(db.query(`DELETE FROM child_safety_known_content_pending WHERE evidence_id = $1`, [r.evidenceId])))?.message), /known_content_pending_unsettled/);
    assert.match((await rest.rpc("clear_known_content_pending_v1", { p_evidence_id: r.evidenceId, p_stored_sha256: "0".repeat(64) })).error?.message || "", /evidence_digest_mismatch/);
    assert.match((await rest.rpc("clear_known_content_pending_v1", { p_evidence_id: r.evidenceId, p_stored_sha256: row.seal_sha256 })).error?.message || "", /known_content_pending_unsettled/);
    // A retry of the same hold answers 'held'; other content under the id is a conflict.
    assert.equal((await rest.rpc("hold_known_content_pending_v1", { p_evidence_id: r.evidenceId, p_operation: row.operation, p_seal_sha256: row.seal_sha256, p_seal_base64: row.c.toString("base64") })).data, "held");
    assert.equal((await rest.rpc("hold_known_content_pending_v1", { p_evidence_id: r.evidenceId, p_operation: { ...row.operation, p_uploader: 1 }, p_seal_sha256: row.seal_sha256, p_seal_base64: null })).data, "conflict");
    // CHECKs: bytes that are not the sealed ciphertext, or a digest that is not the envelope's, are refused.
    const id2 = crypto.randomUUID();
    const op2 = { ...row.operation, p_evidence_id: id2 };
    assert.equal((await rest.rpc("hold_known_content_pending_v1", { p_evidence_id: id2, p_operation: op2, p_seal_sha256: row.seal_sha256, p_seal_base64: bytes.toString("base64") })).error?.code, "23514");
    assert.equal((await rest.rpc("hold_known_content_pending_v1", { p_evidence_id: id2, p_operation: op2, p_seal_sha256: "b".repeat(64), p_seal_base64: null })).error?.code, "23514");
    // 04's rollback refuses while the row exists; 01's refuses while 04 exists.
    assert.match(String((await refusal(db.query(m04Rollback)))?.message), /known_content_pending_present/);
    assert.match(String((await refusal(db.query(m01Rollback)))?.message), /migration_04_present/);
    // Storage back: recovery stores the SAME ciphertext, reads it back, marks it preserved, then clears the copy.
    await recoverKnownContentMatches({ db: rest, env, send: async () => ({ sent: true }), log: { warn() {}, error() {}, info() {} } });
    assert.equal(stored.get(`${EVIDENCE_BUCKET}/known-content/${r.evidenceId}.seal`).body.equals(row.c), true);
    assert.equal((await one(`SELECT bytes_preserved b FROM child_safety_known_content_evidence WHERE evidence_id = $1`, [r.evidenceId])).b, true);
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_preserved_media WHERE object_key = $1`, [`known-content/${r.evidenceId}.seal`])).n, 1);
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_known_content_pending WHERE evidence_id = $1`, [r.evidenceId])).n, 0);
  });

  await check("PS-SAFE-API-714: missing, empty, partial, NULL or malformed seal metadata is refused by every service-role function (hold, record, mark), and cleanup can't discard an unsettled fallback even if a NULL slips past a CHECK", async () => {
    const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
    const benign = Buffer.from("benign fixture text, not an image");
    const digest = sha(benign);
    const opWith = (id, envelope, extra = {}) => ({ p_evidence_id: id, p_uploader: 74, p_match: { provider: "arachnid_shield", classification: "csam", vendorTest: false },
      p_evidence: { contentSha256: "8".repeat(64), mime: "image/png", mediaClass: "image", sizeBytes: benign.length, bucket: EVIDENCE_BUCKET,
        objectKey: `known-content/${id}.seal`, bytesPreserved: false, ...(envelope === undefined ? {} : { envelope }), ...extra } });
    const hold = (id, envelope, sha256, b64) => rest.rpc("hold_known_content_pending_v1", { p_evidence_id: id, p_operation: opWith(id, envelope), p_seal_sha256: sha256, p_seal_base64: b64 });
    const { contentCiphertextSha256: _drop, ...noDigest } = envelopeFor(digest);
    const cases = [
      ["envelope missing", undefined, digest, benign.toString("base64")],
      ["envelope {} (the iMac's probe)", {}, digest, benign.toString("base64")],
      ["envelope JSON null with a digest", null, digest, benign.toString("base64")],
      ["digest key missing", noDigest, digest, benign.toString("base64")],
      ["digest null", { ...envelopeFor(digest), contentCiphertextSha256: null }, digest, benign.toString("base64")],
      ["digest malformed", envelopeFor("XYZ"), "XYZ", null],
      ["digest wrong", envelopeFor("7".repeat(64)), digest, benign.toString("base64")],
      ["a field missing (wrappedKey)", (({ wrappedKey, ...e }) => e)(envelopeFor(digest)), digest, benign.toString("base64")],
      ["algorithm wrong", { ...envelopeFor(digest), alg: "none" }, digest, benign.toString("base64")],
      ["a sealed operation downgraded to metadata-only (no digest, no bytes)", envelopeFor(digest), null, null],
      ["bytes without a digest", undefined, null, benign.toString("base64")],
    ];
    for (const [label, envelope, sha256, b64] of cases) {
      const id = crypto.randomUUID();
      const r = await hold(id, envelope, sha256, b64);
      assert.equal(r.error?.code, "23514", `hold refused: ${label}`);
      assert.equal((await one(`SELECT count(*)::int n FROM child_safety_known_content_pending WHERE evidence_id = $1`, [id])).n, 0, label);
    }
    // The legitimate shapes still hold: metadata-only, and a valid sealed envelope with matching bytes.
    assert.equal((await hold(crypto.randomUUID(), null, null, null)).data, "held", "metadata-only (JSON null envelope)");
    const sealedId = crypto.randomUUID();
    assert.equal((await hold(sealedId, envelopeFor(digest), digest, benign.toString("base64"))).data, "held", "a valid sealed shape");

    // record: an envelope that is present must be valid; preserved bytes need one.
    for (const [label, envelope, preserved] of [["empty", {}, true], ["null digest", { ...envelopeFor(digest), contentCiphertextSha256: null }, false],
      ["a string", "sealed", false], ["preserved with no envelope", undefined, true]]) {
      const id = crypto.randomUUID();
      const r = await rest.rpc("record_known_content_match_v1", { ...opWith(id, envelope, { bytesPreserved: preserved }) });
      assert.match(r.error?.message || "", /evidence_envelope_invalid/, `record refused: ${label}`);
      assert.equal((await one(`SELECT count(*)::int n FROM child_safety_known_content_evidence WHERE evidence_id = $1`, [id])).n, 0);
    }
    // The iMac's chain (hold → record → mark with a NULL digest → clear) now breaks at its first link; and on a
    // legitimately recorded row, mark refuses NULL/empty/malformed/wrong digests, before and after marking.
    assert.equal((await rest.rpc("record_known_content_match_v1", { ...opWith(sealedId, envelopeFor(digest)) })).error, null);
    for (const bad of [null, "", "ZZ", "A".repeat(64)]) {
      assert.match((await rest.rpc("mark_known_content_bytes_preserved_v1", { p_evidence_id: sealedId, p_ciphertext_sha256: bad })).error?.message || "", /evidence_digest_invalid/, `mark ${bad}`);
    }
    assert.match((await rest.rpc("mark_known_content_bytes_preserved_v1", { p_evidence_id: sealedId, p_ciphertext_sha256: "6".repeat(64) })).error?.message || "", /evidence_digest_mismatch/);
    assert.match((await rest.rpc("clear_known_content_pending_v1", { p_evidence_id: sealedId, p_stored_sha256: digest })).error?.message || "", /known_content_pending_unsettled/, "not preserved yet");
    assert.match((await rest.rpc("clear_known_content_pending_v1", { p_evidence_id: sealedId, p_stored_sha256: null })).error?.message || "", /evidence_digest_mismatch/);
    assert.equal((await rest.rpc("mark_known_content_bytes_preserved_v1", { p_evidence_id: sealedId, p_ciphertext_sha256: digest })).data, true);
    for (const bad of [null, "ZZ"]) assert.match((await rest.rpc("mark_known_content_bytes_preserved_v1", { p_evidence_id: sealedId, p_ciphertext_sha256: bad })).error?.message || "", /evidence_digest_invalid/, `marked row, ${bad}`);
    assert.match((await rest.rpc("mark_known_content_bytes_preserved_v1", { p_evidence_id: sealedId, p_ciphertext_sha256: "6".repeat(64) })).error?.message || "", /evidence_digest_mismatch/, "marked row, wrong digest");
    assert.equal((await rest.rpc("clear_known_content_pending_v1", { p_evidence_id: sealedId, p_stored_sha256: digest })).data, true, "settled: cleared");

    // The evidence table itself refuses an invalid seal, even for the table owner.
    assert.equal((await refusal(db.query(`INSERT INTO child_safety_known_content_evidence (evidence_id, vendor_test, detected_at, provider, providers, surface, content_sha256, mime, media_class, size_bytes, bytes_preserved, seal, preserve_until)
      VALUES ($1, true, now(), 'arachnid_shield', '{}', 'x', $2, 'image/png', 'image', 1, false, '{}'::jsonb, now() + interval '2 years')`, [crypto.randomUUID(), "8".repeat(64)])))?.code, "23514");

    // Defence in depth: with the evidence seal CHECK removed inside a rolled-back transaction, an evidence row
    // claiming preserved bytes under an EMPTY seal still can't release a sealed fallback row (the guard is NULL-safe).
    const tx = new pg.Client({ connectionString: db.connectionString });
    await tx.connect();
    try {
      await tx.query("BEGIN");
      const id = crypto.randomUUID();
      await tx.query(`SELECT hold_known_content_pending_v1($1, $2::jsonb, $3, $4)`, [id, JSON.stringify(opWith(id, envelopeFor(digest))), digest, benign.toString("base64")]);
      const con = (await tx.query(`SELECT conname FROM pg_constraint WHERE conrelid = 'public.child_safety_known_content_evidence'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%known_content_seal_envelope_valid_v1%'`)).rows.map((r) => r.conname);
      assert.equal(con.length, 1);
      await tx.query(`ALTER TABLE child_safety_known_content_evidence DROP CONSTRAINT ${con[0]}`);
      await tx.query(`INSERT INTO child_safety_known_content_evidence (evidence_id, vendor_test, detected_at, provider, providers, surface, content_sha256, mime, media_class, size_bytes, bytes_preserved, evidence_bucket, evidence_object_key, seal, preserve_until)
        VALUES ($1, true, now(), 'arachnid_shield', '{}', 'x', $2, 'image/png', 'image', 1, true, 'child-safety-evidence', $3, '{}'::jsonb, now() + interval '2 years')`, [id, "8".repeat(64), `known-content/${id}.seal`]);
      assert.match(String((await refusal(tx.query(`DELETE FROM child_safety_known_content_pending WHERE evidence_id = $1`, [id])))?.message), /known_content_pending_unsettled/);
    } finally {
      await tx.query("ROLLBACK").catch(() => {});
      await tx.end();
    }
    assert.equal((await one(`SELECT count(*)::int n FROM pg_constraint WHERE conrelid = 'public.child_safety_known_content_evidence'::regclass AND pg_get_constraintdef(oid) LIKE '%known_content_seal_envelope_valid_v1%'`)).n, 1, "rolled back: the CHECK is in place");
  });

  await check("a match held ONLY in the database (not yet recorded) keeps the account under the legal hold: the purge gate and the delete trigger both see it", async () => {
    const id = crypto.randomUUID();
    const op = { p_evidence_id: id, p_uploader: 75, p_match: { provider: "arachnid_shield", classification: "csam", vendorTest: false },
      p_evidence: { contentSha256: "9".repeat(64), mime: "image/png", mediaClass: "image", sizeBytes: 10, bytesPreserved: false } };
    assert.equal((await rest.rpc("account_child_safety_hold_v1", { p_user_id: 75 })).data, null);
    assert.equal((await rest.rpc("hold_known_content_pending_v1", { p_evidence_id: id, p_operation: op, p_seal_sha256: null, p_seal_base64: null })).data, "held");
    assert.ok((await rest.rpc("account_child_safety_hold_v1", { p_user_id: 75 })).data, "the hold is in force from the database copy alone");
    assert.match(String((await refusal(db.query(`DELETE FROM rora WHERE id = 75`)))?.message), /child_safety_legal_hold/);
    // Recovery records it (the identical operation) and then clears the copy (nothing sealed to move).
    await recoverKnownContentMatches({ db: rest, env, send: async () => ({ sent: true }), log: { warn() {}, error() {}, info() {} } });
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_known_content_evidence WHERE evidence_id = $1`, [id])).n, 1);
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_known_content_pending WHERE evidence_id = $1`, [id])).n, 0);
    assert.ok((await rest.rpc("account_child_safety_hold_v1", { p_user_id: 75 })).data, "the hold continues from the evidence row");
  });

  await check("migration 02 guard refuses (changing nothing) while an API-executable invoker function mutates history", async () => {
    await db.query(`CREATE FUNCTION fixture_invoker_delete() RETURNS void LANGUAGE sql AS $$ DELETE FROM moderation_events WHERE false $$;
      GRANT EXECUTE ON FUNCTION fixture_invoker_delete() TO service_role;`);
    const error = await refusal(db.query(m02));
    assert.match(String(error?.message), /invoker_function_mutates_history: fixture_invoker_delete/);
    assert.equal((await one(`SELECT has_table_privilege('service_role','public.moderation_events','DELETE') p`)).p, true);
    await db.query(`DROP FUNCTION fixture_invoker_delete()`);
  });

  await check("migration 02: history is append-only for anon, authenticated and service_role; INSERT and SELECT unchanged; definer paths still work", async () => {
    await db.query(m02);
    await db.query(m02);
    for (const table of ["moderation_events", "privilege_audit_log", "verse_moderation_actions"]) {
      for (const priv of ["UPDATE", "DELETE", "TRUNCATE"]) {
        for (const role of ["anon", "authenticated", "service_role"]) assert.equal((await one(`SELECT has_table_privilege($1,$2,$3) p`, [role, `public.${table}`, priv])).p, false, `${role} ${priv} ${table}`);
      }
      assert.equal((await one(`SELECT has_table_privilege('service_role',$1,'INSERT') p`, [`public.${table}`])).p, true);
      assert.equal((await one(`SELECT has_table_privilege('service_role',$1,'SELECT') p`, [`public.${table}`])).p, true);
    }
    assert.equal((await one(`SELECT has_table_privilege('anon','public.moderation_events','INSERT') p`)).p, true, "02 does not widen or narrow INSERT");
    await asRole("service_role", async (c) => {
      assert.equal((await refusal(c.query(`DELETE FROM moderation_events`)))?.code, "42501");
      assert.equal((await refusal(c.query(`TRUNCATE moderation_events`)))?.code, "42501");
      assert.equal((await refusal(c.query(`UPDATE verse_moderation_actions SET action = 'x'`)))?.code, "42501");
      await c.query(`SELECT fixture_definer_anonymise(70)`);
    });
    assert.equal((await one(`SELECT actor_user_id FROM verse_moderation_actions WHERE report_id=1`)).actor_user_id, null);
    const r = await handle({ bytes, mime: "image/png", mediaClass: "image", uploaderUserId: 71, matches: [shieldMatch], context: { folder: "shell/posts/71" } });
    assert.equal(r.steps.recorded, true, "the match record still writes history after 02");
  });

  await check("migration 03: the heartbeat gains a nullable object-only components column, idempotently; a tick without it still writes", async () => {
    await db.query(m03); await db.query(m03);
    await db.query(`INSERT INTO platform_heartbeats(tick_at, writer_id, cadence_seconds, retain_until) VALUES ('2026-10-28T00:00:00Z','api:one',300,'2026-11-28T00:00:00Z')`);
    await db.query(`INSERT INTO platform_heartbeats(tick_at, writer_id, cadence_seconds, retain_until, components) VALUES ('2026-10-28T00:05:00Z','api:one',300,'2026-11-28T00:00:00Z','{"knownContent":{"state":"ready","successRate":1}}')`);
    assert.equal((await refusal(db.query(`INSERT INTO platform_heartbeats(tick_at, writer_id, cadence_seconds, retain_until, components) VALUES ('2026-10-28T00:10:00Z','api:one',300,'2026-11-28T00:00:00Z','[1]')`)))?.code, "23514");
    const col = await one(`SELECT is_nullable, data_type FROM information_schema.columns WHERE table_name='platform_heartbeats' AND column_name='components'`);
    assert.deepEqual(col, { is_nullable: "YES", data_type: "jsonb" });
  });

  await check("rollbacks: 01 refuses while 04 exists and while evidence exists (legal hold is never dropped); 02 restores the 28 Oct grants exactly", async () => {
    assert.match(String((await refusal(db.query(m01Rollback)))?.message), /migration_04_present/);
    assert.equal((await one(`SELECT count(*)::int n FROM pg_proc WHERE proname='record_known_content_match_v1'`)).n, 1);
    await db.query(m02Rollback);
    for (const role of ["anon", "authenticated", "service_role"]) assert.equal((await one(`SELECT has_table_privilege($1,'public.moderation_events','DELETE') p`, [role])).p, true);
    assert.equal((await one(`SELECT has_table_privilege('service_role','public.verse_moderation_actions','TRUNCATE') p`)).p, true);
    await db.query(m02);
  });

  await check("04 rollback on an empty fallback restores 01's hold functions exactly; then 01 refuses only for its evidence; on an empty store 01 rolls back cleanly; 01 and 04 re-apply", async () => {
    const def = async (fn) => (await one(`SELECT pg_get_functiondef($1::regprocedure) d`, [fn])).d;
    await db.query(m04Rollback);
    assert.equal((await one(`SELECT to_regclass('public.child_safety_known_content_pending') r`)).r, null);
    for (const fn of ["account_child_safety_hold_v1(bigint)", "child_safety_hold_guard_v1()"]) assert.equal(await def(fn), defsBefore04[fn], `${fn} is 01's body, byte for byte`);
    assert.equal((await one(`SELECT has_function_privilege('service_role','account_child_safety_hold_v1(bigint)','EXECUTE') p`)).p, true, "the grant is kept");
    assert.match(String((await refusal(db.query(`DELETE FROM rora WHERE id = 75`)))?.message), /child_safety_legal_hold/, "the 01 hold still guards the account");
    assert.match(String((await refusal(db.query(m01Rollback)))?.message), /known_content_evidence_present/);
    await db.query(`DELETE FROM child_safety_known_content_alerts; DELETE FROM child_safety_evidence_access_log; DELETE FROM child_safety_preserved_media WHERE bucket='child-safety-evidence';
      DELETE FROM child_safety_known_content_evidence; DELETE FROM child_safety_cases WHERE subject_type='upload_admission';`);
    await db.query(m01Rollback);
    assert.equal((await one(`SELECT to_regclass('public.child_safety_known_content_evidence') r`)).r, null);
    assert.deepEqual(await one(`SELECT to_regprocedure('public.known_content_seal_envelope_valid_v1(jsonb)') v, to_regprocedure('public.known_content_seal_digest_v1(jsonb)') d`), { v: null, d: null }, "the 714 validators go with 01");
    assert.match(String((await refusal(db.query(m04)))?.message), /migration_01_required/);
    await db.query(m01); await db.query(m04);
    assert.equal((await one(`SELECT relrowsecurity r FROM pg_class WHERE relname='child_safety_known_content_evidence'`)).r, true);
    assert.equal((await def("account_child_safety_hold_v1(bigint)")).includes("child_safety_known_content_pending"), true);
  });

  await runtime.end();
  process.stdout.write(`childSafetyL1Evidence.pgproof: ${checks} checks passed\n`);
} finally {
  await db.stop();
}
