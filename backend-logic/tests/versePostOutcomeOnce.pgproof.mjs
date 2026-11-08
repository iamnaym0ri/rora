// PLATFORM-SWEEP migration 46 (round 2.2.7; iMac #2219/#2224 PS-FUNC-API-767 and PS-FUNC-API-768): Verse Logs post
// outcomes are recorded ONCE, by the database, on every removal path.
// Disposable PostgreSQL 17. The REAL migration 46 (forward, verify, rollback), the REAL migration 27 (its
// reader_work_file_parent_v1 removes a Reader work when a claimed file is refused: the iMac's 768 case), the REAL post
// hold trigger and the live subject-state release guard (as tests/readerWorkFileStages.pgproof.mjs reproduces them),
// and the REAL API writer (verseArch/services/versePostOutcomeLog.js -> controlPlane/ownerAuditService.js) through
// tests/helpers/pgRestSubset.mjs (the PostgREST subset as SQL; not PostgREST itself). Every API write runs as
// service_role, the backend's runtime identity. The owner log table carries the live columns, indexes, RLS and grants
// (audit-role catalog reads 8 Nov, evidence/round-227/owner-audit-catalog.json and m46-and-moderation-catalog.json).
//   node tests/versePostOutcomeOnce.pgproof.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AsyncLocalStorage } from "node:async_hooks";
import crypto from "node:crypto";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";
import { removedEntryRow } from "./helpers/ownerLogOnce.mjs";

process.env.DOTENV_CONFIG_PATH ||= "/nonexistent/verse-post-outcome-once.env";
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const M46 = SQL("PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once.sql");
const M46_VERIFY = SQL("PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once.verify.sql");
const M46_ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once.rollback.sql");
// iMac #2228 (PS-SEC-DB-769): the verify published in 04d43b91, kept to show it passed two broken states.
const M46_VERIFY_04D43B91 = readFileSync(new URL("./fixtures/migration46-superseded/verify-04d43b91.sql", import.meta.url), "utf8").replace(/\r/g, "");
const OPERATION_INDEX = /CREATE UNIQUE INDEX verse_owner_audit_post_operation_once[\s\S]*?metadata \? 'operation';/.exec(M46)?.[0];
const REMOVED_INDEX = /CREATE UNIQUE INDEX verse_owner_audit_post_removed_once[\s\S]*?'verse\.post\.removed';/.exec(M46)?.[0];
if (!OPERATION_INDEX || !REMOVED_INDEX) throw new Error("migration 46 index statements not found");
const M27 = SQL("PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql");
const HOLD_TRIGGER = /CREATE OR REPLACE FUNCTION public\.rora_post_publication_hold_v1\(\)[\s\S]*?\$function\$;/.exec(SQL("TRACK_B_2026-09-23_publication_gate.sql"))?.[0];
if (!HOLD_TRIGGER) throw new Error("hold trigger definition not found");

// The API's shared client is routed per request to one pg session (two sessions race below).
const als = new AsyncLocalStorage();
const { supabase } = await import("../shared/db.js");
const { logger } = await import("../shared/logger.js");
const errors = [];
logger.error = (...args) => { errors.push(args); };
const outcomeLog = await import("../verseArch/services/versePostOutcomeLog.js");
const { listOwnerAuditEvents } = await import("../verseArch/controlPlane/ownerAuditService.js");

const VERSE = 701, OWNER = 30, AUTHOR = 28;
const OP = "6f1d2c3b-4a59-4e6f-8a7b-9c0d1e2f3a4b";
const box = await startDisposablePostgres("verse-post-outcome-once", { image: "postgres:17" });
const clients = Array.from({ length: 3 }, () => new pg.Client({ connectionString: box.connectionString }));
const [db, a, b] = clients;
const restA = createPgRestSubset(a), restB = createPgRestSubset(b);
supabase.from = (table) => (als.getStore() || restA).from(table);
supabase.rpc = (name, args) => (als.getStore() || restA).rpc(name, args);
let failures = 0;
const results = [];
async function step(name, run) {
  try { await run(); results.push(`PASS ${name}`); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; results.push(`FAIL ${name}`); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const entries = async (where = "TRUE", params = []) => (await db.query(
  `SELECT verse_id, actor_user_id, actor_subaccount_id, action_type, target_type, target_id, summary, before_state, after_state, impact, metadata, trace_id
     FROM public.verse_owner_audit_events WHERE action_type LIKE 'verse.post.%' AND ${where} ORDER BY id`, params)).rows
  .map((r) => ({ ...r, verse_id: Number(r.verse_id), actor_user_id: r.actor_user_id == null ? null : Number(r.actor_user_id),
    actor_subaccount_id: r.actor_subaccount_id == null ? null : Number(r.actor_subaccount_id) }));
async function waitingOn(client) {
  const pid = (await client.query("SELECT pg_backend_pid() AS p")).rows[0].p;
  return async () => {
    for (let i = 0; i < 500; i += 1) {
      if ((await db.query("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE pid = $1 AND NOT granted) AS w", [pid])).rows[0].w) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error("never waited");
  };
}

/** A post (or work) by AUTHOR in VERSE, and its moderation subject state. */
async function post(metadata = {}, { verse = String(VERSE), state = "visible" } = {}) {
  const { id } = await one(`INSERT INTO public.rora_posts (user_id, verse_id, verse_subaccount_id, verse_type, visibility, metadata)
    VALUES ($1, $2, $3, 'reader', 'public', $4) RETURNING id`, [AUTHOR, verse, AUTHOR + 1000, JSON.stringify(metadata)]);
  await db.query(`INSERT INTO public.moderation_subject_state (subject_type, subject_id, origin_architecture, visibility_state, decision_state)
    VALUES ('post', $1, 'verse', $2, 'clean') ON CONFLICT (subject_type, subject_id) DO NOTHING`, [String(id), state]);
  return Number(id);
}
/** What the API's moderation repository does (updateSubjectState), as service_role. */
async function apiRemoves(id, client = a, { commit = true } = {}) {
  await client.query("BEGIN; SET LOCAL ROLE service_role;");
  await client.query("UPDATE public.moderation_subject_state SET visibility_state = 'removed', decision_state = 'actioned', updated_at = now() WHERE subject_type = 'post' AND subject_id = $1", [String(id)]);
  if (commit) await client.query("COMMIT");
}
/** A Reader work that claims one file still being checked; the file's verdict, as the admission writer records it. */
async function readerWorkWithPendingFile() {
  const file = crypto.randomUUID();
  await db.query(`INSERT INTO public.verse_resources (id, verse_id, resource_type, storage_object_key, created_by_user_id, created_by_subaccount_id, visibility, status, moderation_status, metadata)
    VALUES ($1, $2::bigint, 'pdf', $3, $4::bigint, $4::bigint + 1000, 'owner_only', 'active', 'removed', $5)`,
    [file, VERSE, `verse/${VERSE}/resources/reader-stage/${file}.pdf`, AUTHOR,
     JSON.stringify({ authority: "reader.work_file", bindingStatus: "staged", stage: { kind: "reader_work_file", operationId: crypto.randomUUID(), expiresAt: "2026-11-30T00:00:00Z" },
       mediaAdmission: { state: "pending", since: "2026-11-08T00:00:00Z" } })]);
  await db.query("INSERT INTO public.media_admissions (subject_type, subject_id, state) VALUES ('verse_resource', $1, 'checking')", [file]);
  await a.query("BEGIN; SET LOCAL ROLE service_role;");
  const { rows } = await a.query(`INSERT INTO public.rora_posts (user_id, verse_id, verse_subaccount_id, verse_type, visibility, metadata)
    VALUES ($1::int, $2, $1::int + 1000, 'reader', 'public', $3) RETURNING id`, [AUTHOR, String(VERSE),
    // The API's files-only hold (gateBlockFor), as tests/readerWorkFileStages.pgproof.mjs FILES_HOLD writes it.
    JSON.stringify({ reader: { kind: "work", title: "[sweep-test] work", resourceIds: [file], stageClaims: [file] },
      moderationGate: { hold: true, holdReason: "awaiting_attached_file", reasonCodes: [], checks: {}, awaitingResources: [file],
        heldAt: "2026-11-08T00:00:00.000Z" } })]);
  await a.query("COMMIT");
  return { id: Number(rows[0].id), file };
}
async function refuseFile(file) {
  await a.query("BEGIN; SET LOCAL ROLE service_role;");
  await a.query("UPDATE public.media_admissions SET state = 'refused', updated_at = clock_timestamp() WHERE subject_type = 'verse_resource' AND subject_id = $1", [file]);
  await a.query("COMMIT");
}
/** A statement that must refuse; its transaction is rolled back so the session stays usable. */
async function refusesWith(client, sql, pattern) {
  await assert.rejects(client.query(sql), pattern);
  await client.query("ROLLBACK").catch(() => {});
}
/** Runs a verify script on `db`: "passed" (its NOTICE) or the exception text. The session stays usable. */
async function verifyOutcome(sql) {
  const notices = [];
  const listen = (n) => notices.push(n.message);
  db.on("notice", listen);
  try {
    await db.query(sql);
    return notices.includes("migration_46_verify_passed") ? "passed" : `no notice (${notices.join("; ")})`;
  } catch (e) {
    await db.query("ROLLBACK").catch(() => {});
    return e.message;
  } finally {
    db.removeListener("notice", listen);
  }
}
const stateOf = async (id) => (await one("SELECT visibility_state v FROM public.moderation_subject_state WHERE subject_type = 'post' AND subject_id = $1", [String(id)])).v;
/** The REAL API writer, inside session `client`'s own open transaction (as one PostgREST request). */
async function writerIn(client, rest, entry) {
  await client.query("BEGIN; SET LOCAL ROLE service_role;");
  return als.run(rest, () => outcomeLog.recordVersePostOutcome(entry));
}
const refusal = { verseId: VERSE, userId: AUTHOR, personaId: AUTHOR + 1000, outcome: "refused", surface: "post", operation: OP };
/** Two identical keyed refusals at once: a writes first (open), b writes and must wait on a, then a commits. */
async function raceRefusals(entry, { expectWait }) {
  const first = await writerIn(a, restA, entry);
  const bWaits = expectWait ? await waitingOn(b) : null;
  const second = writerIn(b, restB, entry);
  if (bWaits) await bWaits();
  else await new Promise((r) => setTimeout(r, 200));
  await a.query("COMMIT");
  const out = await second;
  await b.query("COMMIT").catch(() => b.query("ROLLBACK"));
  return { first, second: out };
}

try {
  for (const c of clients) await c.connect();
  // The schema as tests/readerWorkFileStages.pgproof.mjs reproduces it (live columns these rules read), then the owner
  // log with its live columns, indexes, RLS and grants.
  await db.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.verses (verse_id integer PRIMARY KEY, owner_user_id bigint, status text DEFAULT 'active');
    CREATE TABLE public.verse_resources (id uuid PRIMARY KEY, verse_id bigint NOT NULL, resource_type text NOT NULL, storage_object_key text,
      created_by_user_id bigint, created_by_subaccount_id bigint,
      visibility text NOT NULL DEFAULT 'members' CHECK (visibility IN ('owner_only','members','public')),
      status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived','deleted')),
      moderation_status text NOT NULL DEFAULT 'clean' CHECK (moderation_status IN ('clean','removed')),
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb, updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz);
    CREATE TABLE public.rora_posts (id bigserial PRIMARY KEY, user_id integer NOT NULL, verse_id text, verse_subaccount_id integer, verse_type text,
      visibility text, metadata jsonb, text_content text);
    CREATE TABLE public.media_admissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text NOT NULL, subject_id text NOT NULL,
      state text NOT NULL CHECK (state IN ('checking','awaiting_review','refused','released','cancelled','superseded','failed')),
      admitted_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp());
    CREATE TABLE public.moderation_subject_state (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text NOT NULL, subject_id text NOT NULL,
      origin_architecture text NOT NULL CHECK (origin_architecture IN ('main','verse')), verse_type text, owner_user_id bigint, owner_subaccount_id bigint,
      visibility_state text NOT NULL CHECK (visibility_state IN ('visible','soft_hidden','quarantined','removed')),
      decision_state text NOT NULL CHECK (decision_state IN ('clean','flagged','pending_review','actioned')),
      reason_codes jsonb, actioned_by uuid, metadata jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (subject_type, subject_id));
    CREATE TABLE public.moderation_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text NOT NULL, subject_id text NOT NULL,
      event_type text NOT NULL CHECK (event_type IN ('auto_removed','auto_quarantined','cleared','removed','restored')),
      actor_type text NOT NULL CHECK (actor_type IN ('system','user','mod','admin','root')), actor_id text,
      previous_state jsonb, new_state jsonb, reason_codes jsonb, created_at timestamptz NOT NULL DEFAULT clock_timestamp());
    ${HOLD_TRIGGER}
    CREATE TRIGGER rora_posts_publication_hold AFTER INSERT ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION public.rora_post_publication_hold_v1();
    CREATE FUNCTION public.media_safety_release_guard_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $g$
    BEGIN
      IF coalesce(current_setting('rora.media_safety_writer', true), '') = 'release' THEN RETURN NEW; END IF;
      IF NEW.visibility_state = 'visible' AND OLD.visibility_state IS DISTINCT FROM 'visible'
         AND EXISTS (SELECT 1 FROM public.media_admissions a
                      WHERE a.subject_type = NEW.subject_type AND a.subject_id = NEW.subject_id
                        AND a.state IN ('checking','awaiting_review','refused','failed')) THEN
        RAISE EXCEPTION USING ERRCODE = 'RMS01', MESSAGE = 'media_admission_release_required';
      END IF;
      RETURN NEW;
    END $g$;
    CREATE TRIGGER media_safety_release_guard BEFORE UPDATE ON public.moderation_subject_state FOR EACH ROW EXECUTE FUNCTION public.media_safety_release_guard_v1();
    CREATE TABLE public.hidden_accounts (user_id bigint PRIMARY KEY);
    CREATE FUNCTION public.account_is_hidden(p_user_id bigint) RETURNS boolean LANGUAGE sql STABLE AS
      $$ SELECT EXISTS (SELECT 1 FROM public.hidden_accounts WHERE user_id = p_user_id) $$;
    CREATE TABLE public.media_removal_queue (subject text, subject_id text);
    CREATE FUNCTION public.queue_deleted_resource_media_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS
      $$ BEGIN IF NEW.status = 'deleted' AND OLD.status IS DISTINCT FROM NEW.status THEN INSERT INTO media_removal_queue VALUES ('resource', NEW.id::text); END IF; RETURN NEW; END $$;
    CREATE TRIGGER queue_deleted_resource_media AFTER UPDATE OF status ON public.verse_resources FOR EACH ROW EXECUTE FUNCTION public.queue_deleted_resource_media_v1();
    CREATE TABLE public.verse_owner_audit_events (id bigserial PRIMARY KEY, verse_id bigint NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
      actor_user_id bigint, actor_subaccount_id bigint, action_type text NOT NULL, target_type text, target_id text, summary text,
      before_state jsonb, after_state jsonb, impact jsonb, metadata jsonb NOT NULL DEFAULT '{}'::jsonb, trace_id text,
      created_at timestamptz NOT NULL DEFAULT now());
    CREATE INDEX idx_verse_owner_audit_events_verse_created ON public.verse_owner_audit_events (verse_id, created_at DESC);
    CREATE INDEX idx_verse_owner_audit_events_actor_created ON public.verse_owner_audit_events (actor_user_id, created_at DESC);
    ALTER TABLE public.verse_owner_audit_events ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.verse_owner_audit_events TO anon, authenticated;
    GRANT SELECT, INSERT ON public.verse_owner_audit_events TO service_role;
    GRANT USAGE ON SEQUENCE public.verse_owner_audit_events_id_seq TO service_role;
    GRANT SELECT, INSERT, UPDATE ON public.moderation_subject_state TO service_role;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.rora_posts, public.verse_resources, public.media_admissions TO service_role;
    GRANT USAGE ON SEQUENCE public.rora_posts_id_seq TO service_role;
    INSERT INTO public.verses (verse_id, owner_user_id) VALUES (${VERSE}, ${OWNER});`);
  await db.query(M27);

  // ── before migration 46: the two defects, reproduced ────────────────────────────────────────────────────────────
  await step("768 negative control (before 46): migration 27 removes a Reader work after its file is refused, and Verse Logs gets NO entry", async () => {
    const { id, file } = await readerWorkWithPendingFile();
    await refuseFile(file);
    assert.equal(await stateOf(id), "removed");
    assert.equal((await entries("target_id = $1", [String(id)])).length, 0);
  });
  await step("767 negative control (before 46): two identical keyed refusals at the same instant through the REAL writer BOTH write", async () => {
    const out = await raceRefusals(refusal, { expectWait: false });
    assert.ok(out.first && out.second, "both writes answered a row");
    assert.equal((await entries("action_type = 'verse.post.refused'")).length, 2);
  });
  await db.query("TRUNCATE public.verse_owner_audit_events");

  // ── migration 46 ────────────────────────────────────────────────────────────────────────────────────────────────
  await step("migration 46 applies, verifies (catalog) and refuses a second apply", async () => {
    await db.query(M46);
    const notices = [];
    db.on("notice", (n) => notices.push(n.message));
    await db.query(M46_VERIFY);
    db.removeAllListeners("notice");
    assert.ok(notices.includes("migration_46_verify_passed"), notices.join("; "));
    await refusesWith(db, M46, /migration_46_already_applied/);
  });

  await step("769 control A: RESET search_path leaves the definer function without a fixed path; the 04d43b91 verify PASSED it, the new verify refuses", async () => {
    await db.query("ALTER FUNCTION public.verse_post_outcome_note_removed_v1() RESET search_path");
    assert.equal((await one("SELECT proconfig FROM pg_proc WHERE oid = 'public.verse_post_outcome_note_removed_v1()'::regprocedure")).proconfig, null);
    assert.equal(await verifyOutcome(M46_VERIFY_04D43B91), "passed", "RED: the old verify accepts a NULL proconfig");
    assert.match(await verifyOutcome(M46_VERIFY), /^migration_46_verify_function$/);
    // A different fixed path is refused too (only pg_catalog, public is accepted).
    await db.query("ALTER FUNCTION public.verse_post_outcome_note_removed_v1() SET search_path TO 'public'");
    assert.match(await verifyOutcome(M46_VERIFY), /^migration_46_verify_function$/);
    await db.query("ALTER FUNCTION public.verse_post_outcome_note_removed_v1() SET search_path TO 'pg_catalog', 'public'");
    assert.equal(await verifyOutcome(M46_VERIFY), "passed");
  });

  await step("769 control B: the operation index moved to another table (same name) while the owner log accepts duplicates; the 04d43b91 verify PASSED it, the new verify refuses", async () => {
    await db.query("DROP INDEX public.verse_owner_audit_post_operation_once");
    await db.query(`CREATE TABLE public.decoy_audit (verse_id bigint, action_type text, metadata jsonb)`);
    await db.query(OPERATION_INDEX.replace("ON public.verse_owner_audit_events", "ON public.decoy_audit"));
    // The real owner log now takes two identical keyed refusals.
    const row = { verseId: VERSE, actionType: "verse.post.refused", metadata: JSON.stringify({ outcome: "refused", operation: "op_decoy" }) };
    for (let i = 0; i < 2; i += 1) {
      await db.query("INSERT INTO public.verse_owner_audit_events (verse_id, action_type, metadata) VALUES ($1, $2, $3)", [row.verseId, row.actionType, row.metadata]);
    }
    assert.equal(Number((await one("SELECT count(*) n FROM public.verse_owner_audit_events WHERE metadata->>'operation' = 'op_decoy'")).n), 2);
    assert.equal(await verifyOutcome(M46_VERIFY_04D43B91), "passed", "RED: the old verify accepts the decoy index");
    assert.match(await verifyOutcome(M46_VERIFY), /^migration_46_verify_operation_index \(absent from the owner log\)$/);
    // The same decoy for the removal index is refused as well.
    await db.query("DELETE FROM public.verse_owner_audit_events WHERE metadata->>'operation' = 'op_decoy'");
    await db.query("DROP INDEX public.verse_owner_audit_post_operation_once");
    await db.query(OPERATION_INDEX);
    await db.query("DROP INDEX public.verse_owner_audit_post_removed_once");
    await db.query("ALTER TABLE public.decoy_audit ADD COLUMN target_id text");
    await db.query(REMOVED_INDEX.replace("ON public.verse_owner_audit_events", "ON public.decoy_audit"));
    assert.match(await verifyOutcome(M46_VERIFY), /^migration_46_verify_removed_index \(absent from the owner log\)$/);
    await db.query("DROP TABLE public.decoy_audit");
    await db.query(REMOVED_INDEX);
    assert.equal(await verifyOutcome(M46_VERIFY), "passed");
  });

  await step("768: migration 27's SQL removal (file refused) now writes exactly ONE generic entry, the row the contract fixture shows", async () => {
    const { id, file } = await readerWorkWithPendingFile();
    await refuseFile(file);
    assert.equal(await stateOf(id), "removed");
    const rows = await entries("target_id = $1", [String(id)]);
    const postRow = await one("SELECT id, verse_id, user_id, verse_subaccount_id, metadata FROM public.rora_posts WHERE id = $1", [id]);
    assert.deepEqual(rows, [removedEntryRow({ ...postRow, id: Number(postRow.id) })]);
    assert.equal(rows[0].summary, outcomeLog.VERSE_POST_OUTCOME_SUMMARIES.removed);
    assert.equal(rows[0].target_type, "reader_work");
    assert.deepEqual(Object.keys(rows[0].metadata).sort(), ["contract", "outcome", "surface"]);
    assert.equal(rows[0].metadata.contract, outcomeLog.VERSE_POST_OUTCOME_CONTRACT);
  });

  await step("768: the API repository's removal (service_role), an INSERT already removed, and a Showcase work are each logged once with their surface", async () => {
    const plain = await post();
    await apiRemoves(plain);
    const work = await post({ showcase: { title: "[sweep-test] w" } });
    await apiRemoves(work);
    const inserted = await one(`INSERT INTO public.rora_posts (user_id, verse_id, verse_subaccount_id, metadata) VALUES ($1, $2, NULL, '{}') RETURNING id`, [AUTHOR, String(VERSE)]);
    await db.query(`INSERT INTO public.moderation_subject_state (subject_type, subject_id, origin_architecture, visibility_state, decision_state)
      VALUES ('post', $1, 'verse', 'removed', 'actioned')`, [String(inserted.id)]);
    const rows = await entries("target_id = ANY ($1::text[])", [[String(plain), String(work), String(inserted.id)]]);
    assert.deepEqual(rows.map((r) => [r.target_id, r.target_type, r.actor_user_id, r.actor_subaccount_id]),
      [[String(plain), "post", AUTHOR, AUTHOR + 1000], [String(work), "showcase_work", AUTHOR, AUTHOR + 1000], [String(inserted.id), "post", AUTHOR, null]]);
  });

  await step("767: once per post across repeats, a restore and a second removal", async () => {
    const id = await post();
    await apiRemoves(id);
    await apiRemoves(id);                                     // already removed: no transition
    await db.query("UPDATE public.moderation_subject_state SET visibility_state = 'visible', decision_state = 'clean' WHERE subject_type = 'post' AND subject_id = $1", [String(id)]);
    await apiRemoves(id);                                     // a real transition again: the index keeps one entry
    assert.equal((await entries("target_id = $1", [String(id)])).length, 1);
  });

  await step("767: two sessions removing the same post at once write ONE entry (the second waits on the first, then sees it removed)", async () => {
    const id = await post();
    await apiRemoves(id, a, { commit: false });
    const bWaits = await waitingOn(b);
    const second = apiRemoves(id, b);
    await bWaits();
    await a.query("COMMIT");
    await second;
    assert.equal((await entries("target_id = $1", [String(id)])).length, 1);
  });

  await step("767: two identical keyed refusals at the same instant through the REAL writer: the second waits on the index, answers null, logs no error; ONE entry", async () => {
    errors.length = 0;
    const out = await raceRefusals(refusal, { expectWait: true });
    assert.equal(out.first?.action_type, "verse.post.refused");
    assert.equal(out.second, null);
    assert.equal(errors.length, 0, JSON.stringify(errors));
    assert.equal((await entries("action_type = 'verse.post.refused'")).length, 1);
  });

  await step("767: sequential repeats, a case-changed key and a retry after commit stay one entry; another outcome, another author's same key and unkeyed attempts are their own", async () => {
    errors.length = 0;
    const run = (entry) => als.run(restB, async () => {
      await b.query("SET ROLE service_role");
      try { return await outcomeLog.recordVersePostOutcome(entry); } finally { await b.query("RESET ROLE"); }
    });
    assert.equal(await run(refusal), null);
    assert.equal(await run({ ...refusal, operation: OP.toUpperCase() }), null);
    assert.equal((await run({ ...refusal, outcome: "failed" }))?.action_type, "verse.post.failed");
    assert.equal(await run({ ...refusal, outcome: "failed" }), null);
    assert.ok(await run({ ...refusal, userId: OWNER }));
    const { operation: _o, ...unkeyed } = refusal;
    assert.ok(await run(unkeyed)); assert.ok(await run(unkeyed));
    const rows = await entries("action_type IN ('verse.post.refused','verse.post.failed')");
    assert.deepEqual(rows.map((r) => [r.action_type, r.actor_user_id, Boolean(r.metadata.operation)]), [
      ["verse.post.refused", AUTHOR, true], ["verse.post.failed", AUTHOR, true], ["verse.post.refused", OWNER, true],
      ["verse.post.refused", AUTHOR, false], ["verse.post.refused", AUTHOR, false]]);
    assert.equal(errors.length, 0, JSON.stringify(errors));
  });

  await step("the log never blocks a removal: a failing owner-log insert is a WARNING, the removal commits, no entry", async () => {
    await db.query("ALTER TABLE public.verse_owner_audit_events ADD CONSTRAINT proof_refuses_removed CHECK (action_type <> 'verse.post.removed') NOT VALID");
    const notices = [];
    a.on("notice", (n) => notices.push(n.message));
    const id = await post();
    await apiRemoves(id);
    a.removeAllListeners("notice");
    await db.query("ALTER TABLE public.verse_owner_audit_events DROP CONSTRAINT proof_refuses_removed");
    assert.equal(await stateOf(id), "removed");
    assert.equal((await entries("target_id = $1", [String(id)])).length, 0);
    assert.ok(notices.some((m) => /^verse_post_outcome_note_removed_v1 skipped \(23514\)$/.test(m)), notices.join("; "));
  });

  await step("skipped, never failing: a predefined Verse's post (text key), a Verse that does not exist, and a non-post subject", async () => {
    const predefined = await post({}, { verse: "aesthetics" });
    await apiRemoves(predefined);
    const gone = await post({}, { verse: "999999" });
    await apiRemoves(gone);
    await db.query(`INSERT INTO public.moderation_subject_state (subject_type, subject_id, origin_architecture, visibility_state, decision_state)
      VALUES ('comment', '424242', 'verse', 'removed', 'actioned')`);
    assert.equal(await stateOf(predefined), "removed");
    assert.equal((await entries("target_id = ANY ($1::text[])", [[String(predefined), String(gone), "424242"]])).length, 0);
  });

  await step("the REAL owner-log reader (service_role) lists the database-written entry with the generic projection", async () => {
    await a.query("BEGIN; SET LOCAL ROLE service_role;");
    const listed = await als.run(restA, () => listOwnerAuditEvents({ verseId: VERSE, limit: 100, actionTypes: outcomeLog.VERSE_POST_OUTCOME_ACTION_TYPES }));
    await a.query("COMMIT");
    assert.equal(listed.available, true);
    const removed = listed.entries.filter((e) => e.actionType === "verse.post.removed");
    assert.ok(removed.length >= 4);
    for (const e of removed) {
      assert.equal(e.activity.kind, "authored");
      assert.equal(e.summary, outcomeLog.VERSE_POST_OUTCOME_SUMMARIES.removed);
      assert.doesNotMatch(JSON.stringify({ s: e.summary, m: e.metadata }), /arachnid|photodna|hash|match|csam|classifier|score|reason/i);
    }
  });

  await step("rollback keeps every owner-log row, removes the trigger, function and indexes; a later removal writes nothing; re-apply works", async () => {
    const before = Number((await one("SELECT count(*) n FROM public.verse_owner_audit_events")).n);
    await db.query(M46_ROLLBACK);
    assert.equal(Number((await one("SELECT count(*) n FROM public.verse_owner_audit_events")).n), before);
    assert.equal((await one(`SELECT count(*) n FROM pg_trigger WHERE tgname = 'verse_post_outcome_removed'`)).n, "0");
    assert.equal((await one(`SELECT to_regprocedure('public.verse_post_outcome_note_removed_v1()') f`)).f, null);
    assert.equal((await one(`SELECT to_regclass('public.verse_owner_audit_post_removed_once') i`)).i, null);
    await refusesWith(db, M46_VERIFY, /migration_46_verify_removed_index/);
    const id = await post();
    await apiRemoves(id);
    assert.equal((await entries("target_id = $1", [String(id)])).length, 0);
    await db.query(M46);
    await db.query(M46_VERIFY);
  });
} finally {
  for (const c of clients) await c.end().catch(() => {});
  await box.stop();
}
process.stdout.write(`${failures ? "FAIL" : "PASS"} versePostOutcomeOnce.pgproof ${results.length - failures}/${results.length}\n`);
process.exit(failures ? 1 : 0);
