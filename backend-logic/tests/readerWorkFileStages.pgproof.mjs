// PLATFORM-SWEEP 27 (release 2.2.2; R222-READER-RESOURCE-STAGE; iMac review of 79172fd4 R1 / PS-FUNC-API-729 and
// R2 / PS-FUNC-DB-730): a Reader work-file stage is consumed by exactly one work, atomically with the work write;
// it is never an ordinary reference while it is a stage; a work published while a claimed file is still being
// checked is shown to nobody but its author until every claimed file clears, and is removed when one is refused;
// and the rollback keeps every never-published pick (row, bytes, admission) out of reach instead of erasing it.
// Disposable PostgreSQL 17. The REAL migration 27 and its rollback, the REAL post hold trigger
// (rora_post_publication_hold_v1, TRACK_B_2026-09-23_publication_gate.sql, = the live body read 1 Nov) and the
// live subject-state release guard (media_safety_release_guard_v1, its live body read 1 Nov, inline below); real
// rows, inserts, updates and transactions. The tables carry only the columns these rules read; account_is_hidden
// and the deleted-resource removal queue are narrow doubles. Every work write and every verdict runs as
// service_role, the API's runtime identity, with no EXECUTE on the definer functions and no privilege on the
// moderation tables (D-066: the rules work through the backend's own identity).
//   node tests/readerWorkFileStages.pgproof.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import crypto from "node:crypto";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.rollback.sql");
const gateSource = SQL("TRACK_B_2026-09-23_publication_gate.sql");
const HOLD_TRIGGER = /CREATE OR REPLACE FUNCTION public\.rora_post_publication_hold_v1\(\)[\s\S]*?\$function\$;/.exec(gateSource)?.[0];
if (!HOLD_TRIGGER) throw new Error("hold trigger definition not found");
const OWNER = 30;
const OTHER = 28;
const VERSE = 701;
const FILES_HOLD = (awaitingResources, extra = {}) => ({ hold: true, holdReason: "awaiting_attached_file", reasonCodes: [], checks: {}, awaitingResources,
  heldAt: "2026-11-02T00:00:00.000Z", ...extra });

const REVIEW_VERSION = /CREATE OR REPLACE FUNCTION public\.post_review_version_v1[\s\S]*?\$\$;/.exec(SQL("TRACK_B_2026-10-05_reviewed_post_decisions.sql"))?.[0];
const DECIDE_REVIEWED = /CREATE OR REPLACE FUNCTION "public"\."decide_reviewed_post_v1"[\s\S]*?END \$_\$;/.exec(SQL("MEDIA_SAFETY_2026-10-06_09_human_decisions.sql"))?.[0];
if (!REVIEW_VERSION || !DECIDE_REVIEWED) throw new Error("reviewed-post decision definitions not found");
const REVIEW_ACTOR = "10000000-0000-4000-8000-000000000001";
const REVIEW_SESSION = "10000000-0000-4000-8000-000000000002";
const HUMAN_HOLD = (awaitingResources) => ({ hold: true, holdReason: "awaiting_human_review", reasonCodes: ["targeted_harassment"], checks: {}, awaitingResources });

const box = await startDisposablePostgres("reader-work-file-stage", { image: "postgres:17" });
const clients = Array.from({ length: 3 }, () => new pg.Client({ connectionString: box.connectionString }));
const [db, a, b] = clients;
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const settle = (p) => p.then((r) => ({ ok: true, r }), (e) => ({ ok: false, code: e.code, message: e.message }));
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];

async function stage({ user = OWNER, verse = VERSE, status = "active", moderation = "clean", pendingMarker = false, authority = "reader.work_file" } = {}) {
  const id = crypto.randomUUID();
  const metadata = { authority, bindingStatus: "staged", stage: { kind: "reader_work_file", operationId: crypto.randomUUID(), expiresAt: "2026-11-08T00:00:00Z" },
    ...(pendingMarker ? { mediaAdmission: { state: "pending", since: "2026-11-01T00:00:00Z" } } : {}) };
  await db.query(`INSERT INTO public.verse_resources (id, verse_id, resource_type, storage_object_key, created_by_user_id, created_by_subaccount_id, visibility, status, moderation_status, metadata)
    VALUES ($1, $2::bigint, 'pdf', $7, $3::bigint, $3::bigint + 1000, 'owner_only', $4, $5, $6)`,
    [id, verse, user, status, moderation, JSON.stringify(metadata), `verse/${verse}/resources/reader-stage/${id}.pdf`]);
  return id;
}
/** A stage still in its first check, with its open admission (automated 'checking' or a person's 'awaiting_review'). */
async function pendingStage(state = "checking", opts = {}) {
  const id = await stage({ moderation: "removed", pendingMarker: true, ...opts });
  await db.query("INSERT INTO public.media_admissions (subject_type, subject_id, state) VALUES ('verse_resource', $1, $2)", [id, state]);
  return id;
}
async function libraryRow() {
  const id = crypto.randomUUID();
  await db.query(`INSERT INTO public.verse_resources (id, verse_id, resource_type, created_by_user_id, created_by_subaccount_id, visibility, status, moderation_status, metadata)
    VALUES ($1, $2::bigint, 'pdf', $3::bigint, $3::bigint + 1000, 'members', 'active', 'clean', '{}')`, [id, VERSE, OWNER]);
  return id;
}
const readerMeta = ({ refs = [], claims = null, cover = null, recipe = "reader", gate = null } = {}) => ({
  [recipe]: { kind: "work", title: "[sweep-test] work", resourceIds: refs, ...(cover ? { coverResourceId: cover } : {}), ...(claims ? { stageClaims: claims } : {}) },
  ...(gate ? { moderationGate: gate } : {}),
});
async function begin(client) { await client.query("BEGIN; SET LOCAL ROLE service_role;"); }
const work = (client, metadata, { user = OWNER, verse = VERSE, visibility = "public" } = {}) =>
  client.query("INSERT INTO public.rora_posts (user_id, verse_id, verse_subaccount_id, verse_type, visibility, metadata) VALUES ($1::int, $2, $1::int + 1000, 'reader', $3, $4) RETURNING id",
    [user, String(verse), visibility, JSON.stringify(metadata)]).then((r) => r.rows[0].id);
/** A file's verdict as the admission writers record it: the state; a release also sets the Resource clean (slot install). */
async function verdict(client, resourceId, state) {
  await client.query("UPDATE public.media_admissions SET state = $2, updated_at = clock_timestamp() WHERE subject_type = 'verse_resource' AND subject_id = $1", [resourceId, state]);
  if (state === "released") await client.query("UPDATE public.verse_resources SET moderation_status = 'clean' WHERE id = $1", [resourceId]);
}
async function commitOne(fn) { await begin(a); try { const id = await fn(a); await a.query("COMMIT"); return id; } catch (e) { await a.query("ROLLBACK"); throw e; } }
const refused = async (fn, message) => {
  const out = await settle(commitOne(fn));
  assert.equal(out.ok, false, `expected ${message}`);
  assert.match(out.message, new RegExp(`^${message}$`));
};
const row = (id) => one("SELECT verse_id, visibility, status, moderation_status, storage_object_key, metadata FROM public.verse_resources WHERE id = $1", [id]);
const stateOf = (postId) => one("SELECT visibility_state v, decision_state d, reason_codes rc, metadata m FROM public.moderation_subject_state WHERE subject_type = 'post' AND subject_id = $1", [String(postId)]);
const events = async (postId) => (await db.query("SELECT event_type e, actor_type a FROM public.moderation_events WHERE subject_id = $1 ORDER BY created_at", [String(postId)])).rows.map((r) => `${r.e}/${r.a}`);
/** The moderator's ordinary reviewed decision through the real RPC, as the API calls it (service_role). */
async function reviewed(client, postId, action = "clear") {
  const { v } = await one(`SELECT public.post_review_version_v1(to_jsonb(p), to_jsonb(s)) v FROM public.rora_posts p
    JOIN public.moderation_subject_state s ON s.subject_type = 'post' AND s.subject_id = p.id::text WHERE p.id = $1`, [postId]);
  return client.query("SELECT public.decide_reviewed_post_v1($1, $2, $3, $4, $5) AS result", [postId, action, v, REVIEW_ACTOR, REVIEW_SESSION]);
}
async function waitingOn(client) {
  const pid = (await client.query("SELECT pg_backend_pid() AS p")).rows[0].p;
  return async () => {
    for (let i = 0; i < 300; i += 1) {
      if ((await db.query("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE pid = $1 AND NOT granted) AS w", [pid])).rows[0].w) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error("never waited");
  };
}
/** a writes first (open), b writes and waits on a's lock, a commits or rolls back. */
async function race(first, second, { firstRollsBack = false } = {}) {
  await begin(a); await begin(b);
  const one1 = await settle(first(a));
  const bWaits = await waitingOn(b);
  const two = settle(second(b));
  await bWaits();
  await a.query(firstRollsBack ? "ROLLBACK" : "COMMIT");
  const out = await two;
  await b.query(out.ok ? "COMMIT" : "ROLLBACK");
  return { first: one1, second: out };
}

try {
  for (const c of clients) await c.connect();
  await db.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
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
    -- media_safety_release_guard_v1, the live body (PLATFORM-SWEEP 20 patched 'failed' in).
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
    -- Narrow doubles: the account gate and the existing deleted-resource byte-removal queue.
    CREATE TABLE public.hidden_accounts (user_id bigint PRIMARY KEY);
    CREATE FUNCTION public.account_is_hidden(p_user_id bigint) RETURNS boolean LANGUAGE sql STABLE AS
      $$ SELECT EXISTS (SELECT 1 FROM public.hidden_accounts WHERE user_id = p_user_id) $$;
    CREATE TABLE public.media_removal_queue (subject text, subject_id text);
    CREATE FUNCTION public.queue_deleted_resource_media_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS
      $$ BEGIN IF NEW.status = 'deleted' AND OLD.status IS DISTINCT FROM NEW.status THEN INSERT INTO media_removal_queue VALUES ('resource', NEW.id::text); END IF; RETURN NEW; END $$;
    CREATE TRIGGER queue_deleted_resource_media AFTER UPDATE OF status ON public.verse_resources FOR EACH ROW EXECUTE FUNCTION public.queue_deleted_resource_media_v1();
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.rora_posts, public.verse_resources, public.media_admissions TO service_role;
    GRANT USAGE ON SEQUENCE public.rora_posts_id_seq TO service_role;`);
  // The REAL reviewed-post decision (decide_reviewed_post_v1, MEDIA_SAFETY_2026-10-06_09_human_decisions.sql) and its
  // review version (post_review_version_v1, TRACK_B_2026-10-05_reviewed_post_decisions.sql), both = the live bodies
  // (catalog read 2 Nov). The narrow fixture its branches read is the iMac's (#1723 reviewer-review-clear.patch).
  await db.query(`
    ALTER TABLE public.rora_posts ADD COLUMN media jsonb DEFAULT '[]';
    ALTER TABLE public.moderation_events ADD COLUMN ip_address text, ADD COLUMN session_id text;
    ALTER TABLE public.media_admissions ADD COLUMN revision bigint DEFAULT 1, ADD COLUMN human_decision jsonb, ADD COLUMN decided_at timestamptz;
    CREATE TABLE public.privileged_accounts(id uuid PRIMARY KEY, tier text, status text);
    CREATE TABLE public.privileged_sessions(id uuid PRIMARY KEY, account_id uuid, invalidated_at timestamptz, expires_at timestamptz);
    CREATE TABLE public.appeal_submissions(id uuid, subject_type text, subject_id text, status text, reviewed_by uuid, review_notes text, resolved_at timestamptz, updated_at timestamptz);
    CREATE TABLE public.appeal_events(appeal_id uuid, event_type text, actor_account_id uuid, notes text);
    CREATE TABLE public.privilege_audit_log(id uuid DEFAULT gen_random_uuid(), actor_kind text, actor_account_id uuid, actor_tier text,
      action_type text, target_type text, target_id text, payload jsonb, ip_address text, session_id uuid, created_at timestamptz DEFAULT now());
    CREATE FUNCTION public.media_safety_restricted_subject_v1(text, text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    CREATE FUNCTION public.media_safety_admission_restricted_v1(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    ALTER TABLE public.moderation_events DROP CONSTRAINT moderation_events_event_type_check;
    ALTER TABLE public.moderation_events ADD CONSTRAINT moderation_events_event_type_check CHECK (event_type IN
      ('auto_flagged','auto_removed','auto_quarantined','reported','reviewed','cleared','soft_hidden','quarantined','removed','escalated','appealed','restored'));`);
  await db.query("INSERT INTO public.privileged_accounts VALUES ($1, 'mod', 'active')", [REVIEW_ACTOR]);
  await db.query("INSERT INTO public.privileged_sessions VALUES ($1, $2, NULL, now() + interval '1 hour')", [REVIEW_SESSION, REVIEW_ACTOR]);
  await db.query(REVIEW_VERSION); await db.query(DECIDE_REVIEWED);
  await db.query(`REVOKE ALL ON FUNCTION public.decide_reviewed_post_v1(bigint,text,text,uuid,uuid,text,text[],jsonb,text,uuid) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.decide_reviewed_post_v1(bigint,text,text,uuid,uuid,text,text[],jsonb,text,uuid) TO service_role;`);

  await step("negative control (before 27): two works that claim one stage BOTH commit and the stage stays a stage", async () => {
    const s = await stage();
    // Both open at once, as two creates that read the stage before either wrote: nothing makes the second wait.
    await begin(a); await begin(b);
    const first = await settle(work(a, readerMeta({ refs: [s], claims: [s] })));
    const second = await settle(work(b, readerMeta({ refs: [s], claims: [s] })));
    await a.query("COMMIT"); await b.query("COMMIT");
    assert.equal(first.ok, true); assert.equal(second.ok, true, second.message);
    assert.equal(Number((await one("SELECT count(*) n FROM public.rora_posts")).n), 2);
    assert.equal((await row(s)).metadata.bindingStatus, "staged");
    await db.query("TRUNCATE public.rora_posts");
  });

  await step("apply 27: six definer functions (pinned search_path, no API EXECUTE); the post trigger fires AFTER the hold trigger; the verdict trigger on media_admissions; the release guard BEFORE UPDATE on moderation_subject_state (every column)", async () => {
    await db.query(MIGRATION);
    for (const fn of ["reader_work_file_stage_consume_v1()", "reader_work_file_verdict_v1()", "reader_work_file_parent_v1(bigint)", "reader_work_file_settle_v1(bigint)",
      "reader_work_file_waiting_v1(bigint)", "reader_work_file_release_guard_v1()"]) {
      const f = await one("SELECT prosecdef d, proconfig c FROM pg_proc WHERE oid = $1::regprocedure", [`public.${fn}`]);
      assert.equal(f.d, true, fn); assert.ok(f.c.some((c) => c === "search_path=pg_catalog, public"), `${fn} ${f.c}`);
      for (const role of ["anon", "authenticated", "service_role"])
        assert.equal((await one("SELECT has_function_privilege($1, $2, 'EXECUTE') v", [role, `public.${fn}`])).v, false, `${role} ${fn}`);
    }
    const tg = (await db.query(`SELECT tgrelid::regclass::text t, tgname n, tgtype::int ty, tgenabled e, array_length(tgattr::int2[], 1) cols
      FROM pg_trigger WHERE tgname IN ('rora_posts_reader_work_files', 'reader_work_file_verdict', 'reader_work_file_release_guard') ORDER BY 2`)).rows;
    assert.deepEqual(tg.map((r) => [r.t, r.n, r.ty, r.e, r.cols]), [["moderation_subject_state", "reader_work_file_release_guard", 19, "O", 0],
      ["media_admissions", "reader_work_file_verdict", 21, "O", 1], ["rora_posts", "rora_posts_reader_work_files", 21, "O", 1]]);
    // Same timing and event fire in name order: the hold row exists before the files decide it.
    const order = (await db.query(`SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.rora_posts'::regclass AND NOT tgisinternal AND tgtype & 4 = 4 ORDER BY tgname`)).rows.map((r) => r.tgname);
    assert.ok(order.indexOf("rora_posts_publication_hold") < order.indexOf("rora_posts_reader_work_files"), order.join(","));
  });

  await step("create consumes its own clean stage in the same transaction: library row, visibility public, consumedBy = the work", async () => {
    const s = await stage();
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s] })));
    const r = await row(s);
    assert.equal(r.visibility, "public"); assert.equal(r.status, "active"); assert.equal(r.moderation_status, "clean");
    assert.equal(r.metadata.authority, undefined); assert.equal(r.metadata.bindingStatus, undefined);
    assert.equal(r.metadata.stage.consumedBy, String(id)); assert.ok(r.metadata.stage.consumedAt);
    assert.equal(r.metadata.stage.operationId.length, 36);
  });

  await step("visibility mapping is the upload-at-Publish one: private -> owner_only, followers -> members", async () => {
    const p = await stage(); const f = await stage();
    await commitOne((c) => work(c, readerMeta({ refs: [p], claims: [p] }), { visibility: "private" }));
    await commitOne((c) => work(c, readerMeta({ refs: [f], claims: [f] }), { visibility: "followers" }));
    assert.equal((await row(p)).visibility, "owner_only"); assert.equal((await row(f)).visibility, "members");
  });

  await step("a stage still in its first check is consumable and STAYS held (removed + pending) until its own admission releases it", async () => {
    const s = await stage({ moderation: "removed", pendingMarker: true });
    await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s] })));
    const r = await row(s);
    assert.equal(r.moderation_status, "removed"); assert.equal(r.metadata.mediaAdmission.state, "pending"); assert.equal(r.metadata.bindingStatus, undefined);
  });

  await step("race: of two works claiming one stage the first commits, the second is refused reader_work_file_stage_used (nothing of it written)", async () => {
    const s = await stage();
    const before = Number((await one("SELECT count(*) n FROM public.rora_posts")).n);
    const { first, second } = await race((c) => work(c, readerMeta({ refs: [s], claims: [s] })), (c) => work(c, readerMeta({ refs: [s], claims: [s] })));
    assert.equal(first.ok, true); assert.equal(second.ok, false); assert.equal(second.message, "reader_work_file_stage_used");
    assert.equal(Number((await one("SELECT count(*) n FROM public.rora_posts")).n), before + 1);
    assert.equal((await row(s)).metadata.stage.consumedBy, String(first.r));
  });

  await step("race with a rollback: if the first work rolls back, the waiting second consumes the stage", async () => {
    const s = await stage();
    const { first, second } = await race((c) => work(c, readerMeta({ refs: [s], claims: [s] })), (c) => work(c, readerMeta({ refs: [s], claims: [s] })), { firstRollsBack: true });
    assert.equal(first.ok, true); assert.equal(second.ok, true, second.message);
    assert.equal((await row(s)).metadata.stage.consumedBy, String(second.r));
  });

  await step("refused, nothing written: another account's stage, another Verse's, a discarded one, a refused file, an unreferenced, null or malformed claim", async () => {
    const before = Number((await one("SELECT count(*) n FROM public.rora_posts")).n);
    const theirs = await stage({ user: OTHER });
    await refused((c) => work(c, readerMeta({ refs: [theirs], claims: [theirs] })), "reader_work_file_stage_unavailable");
    const elsewhere = await stage({ verse: VERSE + 1 });
    await refused((c) => work(c, readerMeta({ refs: [elsewhere], claims: [elsewhere] })), "reader_work_file_stage_unavailable");
    const discarded = await stage({ status: "deleted" });
    await refused((c) => work(c, readerMeta({ refs: [discarded], claims: [discarded] })), "reader_work_file_stage_unavailable");
    const refusedFile = await stage({ moderation: "removed", pendingMarker: false });
    await refused((c) => work(c, readerMeta({ refs: [refusedFile], claims: [refusedFile] })), "reader_work_file_stage_unavailable");
    const mine = await stage();
    await refused((c) => work(c, readerMeta({ refs: [], claims: [mine] })), "reader_work_file_stage_unavailable");
    await refused((c) => work(c, { reader: { kind: "work", title: "t", resourceIds: [mine], stageClaims: [null] } }), "reader_work_file_stage_unavailable");
    await refused((c) => work(c, readerMeta({ refs: ["not-a-uuid"], claims: ["not-a-uuid"] })), "reader_work_file_stage_unavailable");
    const library = await libraryRow();
    await refused((c) => work(c, readerMeta({ refs: [library], claims: [library] })), "reader_work_file_stage_unavailable");
    assert.equal(Number((await one("SELECT count(*) n FROM public.rora_posts")).n), before);
    for (const id of [theirs, elsewhere, mine]) assert.equal((await row(id)).metadata.bindingStatus, "staged");
  });

  await step("a stage is never an ordinary reference: unclaimed in Reader, Atlas, Discovery Loop or as a cover is reader_work_file_stage_unclaimed", async () => {
    const s = await stage();
    await refused((c) => work(c, readerMeta({ refs: [s] })), "reader_work_file_stage_unclaimed");
    await refused((c) => work(c, readerMeta({ refs: [], cover: s })), "reader_work_file_stage_unclaimed");
    await refused((c) => work(c, readerMeta({ refs: [s], recipe: "collectionAtlas" })), "reader_work_file_stage_unclaimed");
    await refused((c) => work(c, readerMeta({ refs: [s.toUpperCase()], recipe: "discoveryLoop" })), "reader_work_file_stage_unclaimed");
    assert.equal((await row(s)).metadata.bindingStatus, "staged");
  });

  await step("ordinary references pass unchanged: library rows and an already consumed work file (a later work may reference it)", async () => {
    const lib = await libraryRow();
    const s = await stage();
    await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s] })));
    const id = await commitOne((c) => work(c, readerMeta({ refs: [lib, s] }), { visibility: "private" }));
    assert.ok(id);
    assert.equal((await row(s)).visibility, "public", "the second work does not move the file's visibility");
    await commitOne((c) => work(c, { caption: "no recipe" }));
  });

  await step("edit (UPDATE): adding a claim consumes; a later save that keeps it, and an unrelated metadata write, consume nothing new", async () => {
    const id = await commitOne((c) => work(c, readerMeta({ refs: [] })));
    const s = await stage();
    await commitOne((c) => c.query("UPDATE public.rora_posts SET metadata = $2 WHERE id = $1 RETURNING id", [id, JSON.stringify(readerMeta({ refs: [s], claims: [s] }))]));
    assert.equal((await row(s)).metadata.stage.consumedBy, String(id));
    await commitOne((c) => c.query("UPDATE public.rora_posts SET metadata = metadata || '{\"x\": 1}'::jsonb WHERE id = $1", [id]));
    await commitOne((c) => c.query("UPDATE public.rora_posts SET text_content = 'edited' WHERE id = $1", [id]));
    // The claim re-added by this same row (e.g. a lost claims list rewritten) is its own: passes.
    await commitOne((c) => c.query("UPDATE public.rora_posts SET metadata = $2 WHERE id = $1", [id, JSON.stringify(readerMeta({ refs: [s] }))]));
    await commitOne((c) => c.query("UPDATE public.rora_posts SET metadata = $2 WHERE id = $1", [id, JSON.stringify(readerMeta({ refs: [s], claims: [s] }))]));
    // Another work claiming the consumed stage is refused.
    await refused((c) => work(c, readerMeta({ refs: [s], claims: [s] })), "reader_work_file_stage_used");
  });

  await step("discard vs publish: the owner's Remove (conditional update on a stage) wins the lock, the waiting publish is refused unavailable", async () => {
    const s = await stage();
    const { first, second } = await race(
      (c) => c.query(`UPDATE public.verse_resources SET status = 'deleted', deleted_at = now(), metadata = metadata || '{"cleanupStatus":"pending"}'
        WHERE id = $1 AND status = 'active' AND metadata @> '{"authority":"reader.work_file","bindingStatus":"staged"}' RETURNING id`, [s]).then((r) => r.rowCount),
      (c) => work(c, readerMeta({ refs: [s], claims: [s] })));
    assert.equal(first.ok, true); assert.equal(first.r, 1);
    assert.equal(second.ok, false); assert.equal(second.message, "reader_work_file_stage_unavailable");
  });

  await step("publish vs discard: a publish that holds the lock wins; the Remove then matches no stage (0 rows) and the work keeps its file", async () => {
    const s = await stage();
    const { first, second } = await race(
      (c) => work(c, readerMeta({ refs: [s], claims: [s] })),
      (c) => c.query(`UPDATE public.verse_resources SET status = 'deleted' WHERE id = $1 AND status = 'active'
        AND metadata @> '{"authority":"reader.work_file","bindingStatus":"staged"}' RETURNING id`, [s]).then((r) => r.rowCount));
    assert.equal(first.ok, true); assert.equal(second.ok, true); assert.equal(second.r, 0);
    assert.equal((await row(s)).status, "active");
  });

  // ── R1 / PS-FUNC-API-729: the work follows every claimed file's verdict ──────────────────────────────────────
  await step("729 automated pending: the work is held for its files (its author's only); the release of its file publishes it, with a system 'cleared' event", async () => {
    const s = await pendingStage("checking");
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s], gate: FILES_HOLD([s]) })));
    assert.deepEqual([(await stateOf(id)).v, (await stateOf(id)).d], ["soft_hidden", "pending_review"]);
    await commitOne((c) => verdict(c, s, "released"));
    const st = await stateOf(id);
    assert.deepEqual([st.v, st.d], ["visible", "clean"]); assert.equal(st.m.readerWorkFiles.decision, "released");
    assert.deepEqual(await events(id), ["cleared/system"]);
  });

  await step("729 human pending: held while a person reviews the file; released when the person releases it", async () => {
    const s = await pendingStage("awaiting_review");
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s], gate: FILES_HOLD([s]) })));
    await commitOne((c) => c.query("UPDATE public.media_admissions SET updated_at = clock_timestamp() WHERE subject_id = $1", [s]));
    assert.equal((await stateOf(id)).v, "soft_hidden");
    await commitOne((c) => verdict(c, s, "released"));
    assert.equal((await stateOf(id)).v, "visible");
  });

  await step("729 all clear at Publish: no files hold is written, no state row, the work is visible at once", async () => {
    const s = await stage();
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s] })));
    assert.equal(await stateOf(id), undefined);
  });

  await step("729 one refused among several: one released keeps it held; the other refused removes it (actioned, attached_file_refused, auto_removed); later verdicts change nothing", async () => {
    const s1 = await pendingStage("checking"); const s2 = await pendingStage("checking"); const s3 = await pendingStage("awaiting_review");
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s1, s2, s3], claims: [s1, s2, s3], gate: FILES_HOLD([s1, s2, s3]) })));
    await commitOne((c) => verdict(c, s1, "released"));
    assert.equal((await stateOf(id)).v, "soft_hidden");
    await commitOne((c) => verdict(c, s2, "refused"));
    let st = await stateOf(id);
    assert.deepEqual([st.v, st.d], ["removed", "actioned"]); assert.deepEqual(st.rc, ["attached_file_refused"]);
    assert.deepEqual(st.m.readerWorkFiles.refused, [s2]);
    await commitOne((c) => verdict(c, s3, "released"));
    st = await stateOf(id);
    assert.deepEqual([st.v, st.d], ["removed", "actioned"]);
    assert.deepEqual(await events(id), ["auto_removed/system"]);
    for (const terminal of ["failed", "cancelled"]) {
      const f = await pendingStage("checking");
      const w = await commitOne((c) => work(c, readerMeta({ refs: [f], claims: [f], gate: FILES_HOLD([f]) })));
      await commitOne((c) => verdict(c, f, terminal));
      assert.equal((await stateOf(w)).v, "removed", terminal);
    }
  });

  await step("729 a verdict that landed before the write (the API saw it pending): the insert itself releases, or removes, the work", async () => {
    const s = await pendingStage("checking");
    await commitOne((c) => verdict(c, s, "released"));
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s], gate: FILES_HOLD([s]) })));
    assert.equal((await stateOf(id)).v, "visible");
    const r = await pendingStage("checking");
    await commitOne((c) => verdict(c, r, "refused"));
    const id2 = await commitOne((c) => work(c, readerMeta({ refs: [r], claims: [r], gate: FILES_HOLD([r]) })));
    assert.equal((await stateOf(id2)).v, "removed");
  });

  await step("729 race, Publish first: the verdict waits on the stage row and releases the committed work", async () => {
    const s = await pendingStage("checking");
    const { first, second } = await race((c) => work(c, readerMeta({ refs: [s], claims: [s], gate: FILES_HOLD([s]) })), (c) => verdict(c, s, "released"));
    assert.equal(first.ok, true); assert.equal(second.ok, true, second.message);
    assert.equal((await stateOf(first.r)).v, "visible");
  });

  await step("729 race, verdict first: the Publish waits on the stage row and releases at its own commit (and a refusal removes)", async () => {
    const s = await pendingStage("checking");
    const { first, second } = await race((c) => verdict(c, s, "released"), (c) => work(c, readerMeta({ refs: [s], claims: [s], gate: FILES_HOLD([s]) })));
    assert.equal(first.ok, true); assert.equal(second.ok, true, second.message);
    assert.equal((await stateOf(second.r)).v, "visible");
    const r = await pendingStage("checking");
    const out = await race((c) => verdict(c, r, "refused"), (c) => work(c, readerMeta({ refs: [r], claims: [r], gate: FILES_HOLD([r]) })));
    assert.equal(out.second.ok, true, out.second.message);
    assert.equal((await stateOf(out.second.r)).v, "removed");
  });

  await step("729 any other hold is never released by the files (the gate's own hold, a later edit hold, reason codes, a person's action); a refused file still removes", async () => {
    const human = await pendingStage("checking");
    const id1 = await commitOne((c) => work(c, readerMeta({ refs: [human], claims: [human],
      gate: { hold: true, holdReason: "awaiting_human_review", reasonCodes: ["targeted_harassment"], checks: {}, awaitingResources: [human] } })));
    await commitOne((c) => verdict(c, human, "released"));
    assert.equal((await stateOf(id1)).v, "soft_hidden");
    const edited = await pendingStage("checking");
    const id2 = await commitOne((c) => work(c, readerMeta({ refs: [edited], claims: [edited], gate: FILES_HOLD([edited]) })));
    await db.query("UPDATE public.moderation_subject_state SET metadata = metadata || '{\"editHeldAt\": \"2026-11-02T00:00:01Z\"}' WHERE subject_id = $1", [String(id2)]);
    await commitOne((c) => verdict(c, edited, "released"));
    assert.equal((await stateOf(id2)).v, "soft_hidden");
    const acted = await pendingStage("checking");
    const id3 = await commitOne((c) => work(c, readerMeta({ refs: [acted], claims: [acted], gate: FILES_HOLD([acted]) })));
    await db.query("UPDATE public.moderation_subject_state SET actioned_by = gen_random_uuid() WHERE subject_id = $1", [String(id3)]);
    await commitOne((c) => verdict(c, acted, "released"));
    assert.equal((await stateOf(id3)).v, "soft_hidden");
    const bad = await pendingStage("checking");
    const id4 = await commitOne((c) => work(c, readerMeta({ refs: [bad], claims: [bad],
      gate: { hold: true, holdReason: "awaiting_human_review", reasonCodes: ["targeted_harassment"], checks: {}, awaitingResources: [bad] } })));
    await commitOne((c) => verdict(c, bad, "refused"));
    const st = await stateOf(id4);
    assert.equal(st.v, "removed"); assert.deepEqual([...st.rc].sort(), ["attached_file_refused", "targeted_harassment"]);
  });

  await step("729 an edit that drops the waited-for file releases a files-only hold; one that keeps it does not", async () => {
    const s = await pendingStage("checking");
    const lib = await libraryRow();
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s, lib], claims: [s], gate: FILES_HOLD([s]) })));
    await commitOne((c) => c.query("UPDATE public.rora_posts SET metadata = metadata || '{\"x\": 1}'::jsonb WHERE id = $1", [id]));
    assert.equal((await stateOf(id)).v, "soft_hidden");
    await commitOne((c) => c.query("UPDATE public.rora_posts SET metadata = jsonb_set(metadata, '{reader,resourceIds}', $2::jsonb) WHERE id = $1", [id, JSON.stringify([lib])]));
    assert.equal((await stateOf(id)).v, "visible");
  });

  await step("729 fail closed: deciding the work never fails the verdict; an error leaves the work held and raises a WARNING", async () => {
    const s = await pendingStage("checking");
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s], gate: FILES_HOLD([s]) })));
    await db.query(`CREATE FUNCTION pg_temp.boom() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit down'; END $$;
      CREATE TRIGGER boom BEFORE INSERT ON public.moderation_events FOR EACH ROW EXECUTE FUNCTION pg_temp.boom();`);
    const warnings = [];
    a.on("notice", (n) => warnings.push(n.message));
    try {
      await commitOne((c) => verdict(c, s, "released"));
    } finally {
      a.removeAllListeners("notice");
      await db.query("DROP TRIGGER boom ON public.moderation_events");
    }
    assert.equal((await one("SELECT state FROM public.media_admissions WHERE subject_id = $1", [s])).state, "released");
    assert.equal((await stateOf(id)).v, "soft_hidden");
    assert.ok(warnings.some((w) => /reader_work_file_settle_unavailable/.test(w)), warnings.join(" | "));
  });

  await step("729 unrelated verdicts change nothing: a Resource no work consumed, another subject type, an undecided state", async () => {
    const s = await pendingStage("checking");
    await commitOne((c) => verdict(c, s, "released"));
    await db.query("INSERT INTO public.media_admissions (subject_type, subject_id, state) VALUES ('post', '999999', 'released')");
    const p = await pendingStage("checking");
    const id = await commitOne((c) => work(c, readerMeta({ refs: [p], claims: [p], gate: FILES_HOLD([p]) })));
    await commitOne((c) => c.query("UPDATE public.media_admissions SET state = 'awaiting_review' WHERE subject_id = $1", [p]));
    assert.equal((await stateOf(id)).v, "soft_hidden");
  });

  // ── 729, the rest (iMac #1723/#1725): no path publishes the work before every claimed file clears ──────────────
  await step("729 the real reviewed Clear (decide_reviewed_post_v1, as service_role) is refused while a claimed file is checking or awaiting a person: RMS01, nothing changes", async () => {
    for (const fileState of ["checking", "awaiting_review"]) {
      const s = await pendingStage(fileState);
      const id = await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s], gate: FILES_HOLD([s]) })));
      const before = (await one("SELECT count(*)::int n FROM public.privilege_audit_log")).n;
      const out = await settle(commitOne((c) => reviewed(c, id)));
      assert.equal(out.ok, false, fileState); assert.equal(out.code, "RMS01"); assert.equal(out.message, "reader_work_file_release_required");
      const st = await stateOf(id);
      assert.deepEqual([st.v, st.d], ["soft_hidden", "pending_review"], fileState);
      assert.equal((await one("SELECT count(*)::int n FROM public.privilege_audit_log")).n, before, "no audit row for a refused decision");
      assert.equal((await one("SELECT state FROM public.media_admissions WHERE subject_id = $1", [s])).state, fileState, "the file stays undecided");
    }
  });

  await step("729 a person's Clear is allowed once every claimed file cleared (moderator authority unchanged); a refused file still removes the work", async () => {
    const s = await pendingStage("checking");
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s], gate: HUMAN_HOLD([s]) })));
    assert.equal((await settle(commitOne((c) => reviewed(c, id)))).ok, false);
    await commitOne((c) => verdict(c, s, "released"));
    assert.equal((await stateOf(id)).v, "soft_hidden", "the gate's own hold still waits for the person");
    const out = await settle(commitOne((c) => reviewed(c, id)));
    assert.equal(out.ok, true, out.message);
    assert.deepEqual([(await stateOf(id)).v, (await stateOf(id)).d], ["visible", "clean"]);
    const r = await pendingStage("checking");
    const id2 = await commitOne((c) => work(c, readerMeta({ refs: [r], claims: [r], gate: HUMAN_HOLD([r]) })));
    assert.equal((await settle(commitOne((c) => reviewed(c, id2)))).ok, false);
    await commitOne((c) => verdict(c, r, "refused"));
    assert.equal((await stateOf(id2)).v, "removed");
  });

  await step("729 every other release path is guarded too: a direct state write (portal, worker, appeal), a restore of a removed work; ordinary posts and already-readable writes are unaffected", async () => {
    const s = await pendingStage("checking");
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s], gate: FILES_HOLD([s]) })));
    for (const [v, d] of [["visible", "clean"], ["visible", "flagged"], ["visible", "actioned"]]) {
      const out = await settle(db.query("UPDATE public.moderation_subject_state SET visibility_state = $2, decision_state = $3 WHERE subject_id = $1", [String(id), v, d]));
      assert.equal(out.ok, false, `${v}/${d}`); assert.equal(out.code, "RMS01");
    }
    // Still hidden to others: visible but pending_review is not readable, so that write passes.
    await db.query("UPDATE public.moderation_subject_state SET visibility_state = 'visible' WHERE subject_id = $1", [String(id)]);
    assert.deepEqual([(await stateOf(id)).v, (await stateOf(id)).d], ["visible", "pending_review"]);
    const r = await pendingStage("checking");
    const removedWork = await commitOne((c) => work(c, readerMeta({ refs: [r], claims: [r], gate: FILES_HOLD([r]) })));
    await commitOne((c) => verdict(c, r, "refused"));
    const restore = await settle(db.query("UPDATE public.moderation_subject_state SET visibility_state = 'visible', decision_state = 'clean' WHERE subject_id = $1", [String(removedWork)]));
    assert.equal(restore.ok, false, "a refused file keeps its work from being restored"); assert.equal(restore.code, "RMS01");
    const plain = await commitOne((c) => work(c, { caption: "[sweep-test] no recipe", moderationGate: HUMAN_HOLD([]) }));
    await db.query("UPDATE public.moderation_subject_state SET visibility_state = 'visible', decision_state = 'clean' WHERE subject_id = $1", [String(plain)]);
    assert.equal((await stateOf(plain)).v, "visible");
    await db.query("UPDATE public.moderation_subject_state SET decision_state = 'flagged' WHERE subject_id = $1", [String(plain)]);
  });

  await step("729 a release verdict and a moderator's Clear on the same work serialise on its state row: the work becomes readable only after its file cleared", async () => {
    const s = await pendingStage("checking");
    const id = await commitOne((c) => work(c, readerMeta({ refs: [s], claims: [s], gate: FILES_HOLD([s]) })));
    const { first, second } = await race((c) => verdict(c, s, "released"), (c) => reviewed(c, id));
    assert.equal(first.ok, true);
    // The Clear waited for the verdict's row; the work was then already released (the Clear sees a changed state).
    assert.ok(second.ok || /review_conflict/.test(second.message), second.message);
    assert.equal((await stateOf(id)).v, "visible");
    assert.equal((await one("SELECT state FROM public.media_admissions WHERE subject_id = $1", [s])).state, "released");
  });

  // ── R2 / PS-FUNC-DB-730: the rollback keeps every never-published pick ──────────────────────────────────────
  let fencedOpen, fencedPending, fencedDiscarded, hiddenPick, consumedFile, heldWaiting, heldClear;
  await step("730 rollback (before the API rollback): every never-published stage is FENCED out of every Verse with its row, status, bytes key and admission unchanged; nothing is queued for removal", async () => {
    fencedOpen = await stage();
    fencedPending = await pendingStage("checking");
    fencedDiscarded = await stage({ status: "deleted" });
    hiddenPick = await stage({ user: 99 });
    await db.query("INSERT INTO public.hidden_accounts VALUES (99) ON CONFLICT DO NOTHING");
    consumedFile = await stage();
    await commitOne((c) => work(c, readerMeta({ refs: [consumedFile], claims: [consumedFile] })));
    const waitFile = await pendingStage("checking");
    heldWaiting = await commitOne((c) => work(c, readerMeta({ refs: [waitFile], claims: [waitFile], gate: FILES_HOLD([waitFile]) })));
    const clearFile = await pendingStage("checking");
    heldClear = await commitOne((c) => work(c, readerMeta({ refs: [clearFile], claims: [clearFile], gate: FILES_HOLD([clearFile]) })));
    // The coupling misses this release (it is turned off for the update), so the rollback must settle it.
    await db.query("ALTER TABLE public.media_admissions DISABLE TRIGGER reader_work_file_verdict");
    await commitOne((c) => verdict(c, clearFile, "released"));
    await db.query("ALTER TABLE public.media_admissions ENABLE TRIGGER reader_work_file_verdict");
    const before = {};
    for (const id of [fencedOpen, fencedPending, fencedDiscarded]) before[id] = await row(id);
    await db.query("TRUNCATE public.media_removal_queue");
    const notices = [];
    db.on("notice", (n) => notices.push(n.message));
    await db.query(ROLLBACK);
    db.removeAllListeners("notice");
    for (const id of [fencedOpen, fencedPending, fencedDiscarded]) {
      const r = await row(id);
      assert.equal(Number(r.verse_id), -VERSE, id); assert.equal(r.metadata.stageFence.verseId, String(VERSE));
      assert.equal(r.status, before[id].status); assert.equal(r.moderation_status, before[id].moderation_status);
      assert.equal(r.storage_object_key, before[id].storage_object_key);
      assert.equal(r.metadata.bindingStatus, "staged"); assert.equal(r.metadata.cleanupStatus, undefined);
    }
    assert.equal((await one("SELECT count(*)::int n FROM public.media_removal_queue")).n, 0, "nothing queued for erasure");
    assert.equal((await one("SELECT state FROM public.media_admissions WHERE subject_id = $1", [fencedPending])).state, "checking");
    assert.equal(Number((await row(hiddenPick)).verse_id), VERSE, "a hidden account's pick is left to its purge");
    assert.equal(Number((await row(consumedFile)).verse_id), VERSE); assert.equal((await row(consumedFile)).metadata.bindingStatus, undefined);
    assert.equal((await stateOf(heldClear)).v, "visible", "a held work whose files cleared is settled");
    assert.equal((await stateOf(heldWaiting)).v, "soft_hidden", "one still waiting stays held");
    // Counts cover every stage this database holds (earlier steps leave some); the rows above are the exact check.
    const notice = notices.find((n) => /never-published Reader work-file stage\(s\) fenced \(bytes kept\)/.test(n)) || "";
    const [, fencedCount, purgeCount, releasedCount] = /(\d+) never-published .* fenced \(bytes kept\), (\d+) left to an account purge; held works: (\d+) released, \d+ removed, \d+ still waiting for a person/.exec(notice) || [];
    assert.ok(Number(fencedCount) >= 3 && Number(purgeCount) === 1 && Number(releasedCount) >= 1, notices.join(" | "));
    for (const name of ["rora_posts_reader_work_files", "reader_work_file_verdict"])
      assert.equal((await one("SELECT count(*)::int n FROM pg_trigger WHERE tgname = $1", [name])).n, 0, name);
    for (const fn of ["reader_work_file_stage_consume_v1", "reader_work_file_verdict_v1", "reader_work_file_parent_v1", "reader_work_file_settle_v1"])
      assert.equal((await one("SELECT count(*)::int n FROM pg_proc WHERE proname = $1", [fn])).n, 0, fn);
    // The release guard stays: a work published under 2.2.2 is never made readable before its files cleared.
    assert.equal((await one("SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'reader_work_file_release_guard'")).n, 1);
    const stillGuarded = await settle(db.query("UPDATE public.moderation_subject_state SET visibility_state = 'visible', decision_state = 'clean' WHERE subject_id = $1", [String(heldWaiting)]));
    assert.equal(stillGuarded.code, "RMS01");
  });

  await step("730 a fenced stage is out of every Verse-scoped read; no stage can appear or come back while rolled back; its own check still completes", async () => {
    assert.equal((await one("SELECT count(*)::int n FROM public.verse_resources WHERE verse_id = $1 AND metadata @> '{\"authority\": \"reader.work_file\", \"bindingStatus\": \"staged\"}'", [VERSE])).n, 1, "only the hidden account's");
    assert.equal((await one("SELECT count(*)::int n FROM public.verse_resources WHERE id = $1 AND verse_id = $2", [fencedOpen, VERSE])).n, 0);
    await refused((c) => c.query(`INSERT INTO public.verse_resources (id, verse_id, resource_type, created_by_user_id, metadata)
      VALUES (gen_random_uuid(), $1, 'pdf', $2, '{"authority": "reader.work_file", "bindingStatus": "staged"}')`, [VERSE, OWNER]), "reader_work_file_stage_closed");
    await refused((c) => c.query("UPDATE public.verse_resources SET verse_id = $2 WHERE id = $1", [fencedOpen, VERSE]), "reader_work_file_stage_closed");
    await commitOne((c) => verdict(c, fencedPending, "released"));
    assert.equal((await row(fencedPending)).moderation_status, "clean");
    await commitOne((c) => c.query(`INSERT INTO public.verse_resources (id, verse_id, resource_type, created_by_user_id, metadata) VALUES (gen_random_uuid(), $1, 'link', $2, '{}')`, [VERSE, OWNER]));
  });

  await step("730 re-applying 27 restores every fenced stage to its Verse and reopens staging; a restored pick is published normally", async () => {
    await db.query(MIGRATION);
    for (const id of [fencedOpen, fencedPending, fencedDiscarded]) {
      const r = await row(id);
      assert.equal(Number(r.verse_id), VERSE, id); assert.equal(r.metadata.stageFence, undefined);
    }
    assert.equal((await one("SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'reader_work_file_stage_closed'")).n, 0);
    assert.equal((await one("SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'reader_work_file_release_guard'")).n, 1);
    const id = await commitOne((c) => work(c, readerMeta({ refs: [fencedOpen], claims: [fencedOpen] })));
    assert.equal((await row(fencedOpen)).metadata.stage.consumedBy, String(id));
    await stage();
  });

  await step("the rollback's lock comes first: a work write in flight holds it off until it commits", async () => {
    await begin(a);
    await work(a, readerMeta({ refs: [] }));
    const waits = await waitingOn(b);
    const rolled = settle(b.query(ROLLBACK));
    await waits();
    await a.query("COMMIT");
    const out = await rolled;
    assert.equal(out.ok, true, out.message);
    await db.query(MIGRATION);
    assert.equal((await settle(db.query(MIGRATION))).ok, false, "a double apply refuses");
    await db.query("ROLLBACK").catch(() => {});
  });
} finally {
  for (const c of clients) await c.end().catch(() => {});
  await box.stop();
}
if (failures) { process.stdout.write(`\n${failures} step(s) failed\n`); process.exit(1); }
process.stdout.write("\nall steps passed\n");
