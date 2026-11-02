// PLATFORM-SWEEP 27 (release 2.2.2; R222-READER-RESOURCE-STAGE): a Reader work-file stage is consumed by exactly
// one work, atomically with the work write, and is never an ordinary reference while it is a stage. Disposable
// PostgreSQL 17. The REAL migration 27 and its rollback, real rows, inserts, updates and transactions. The two
// tables carry only the columns the rule reads; account_is_hidden and the deleted-resource removal queue are
// narrow doubles. Every work write runs as service_role, the API's runtime identity, which has no EXECUTE on the
// definer function (D-066: the rule works through the backend's own identity).
//   node tests/readerWorkFileStages.pgproof.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import crypto from "node:crypto";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.rollback.sql");
const OWNER = 30;
const OTHER = 28;
const VERSE = 701;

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
  await db.query(`INSERT INTO public.verse_resources (id, verse_id, resource_type, created_by_user_id, created_by_subaccount_id, visibility, status, moderation_status, metadata)
    VALUES ($1, $2::bigint, 'pdf', $3::bigint, $3::bigint + 1000, 'owner_only', $4, $5, $6)`, [id, verse, user, status, moderation, JSON.stringify(metadata)]);
  return id;
}
async function libraryRow() {
  const id = crypto.randomUUID();
  await db.query(`INSERT INTO public.verse_resources (id, verse_id, resource_type, created_by_user_id, created_by_subaccount_id, visibility, status, moderation_status, metadata)
    VALUES ($1, $2::bigint, 'pdf', $3::bigint, $3::bigint + 1000, 'members', 'active', 'clean', '{}')`, [id, VERSE, OWNER]);
  return id;
}
const readerMeta = ({ refs = [], claims = null, cover = null, recipe = "reader" } = {}) => ({
  [recipe]: { kind: "work", title: "[sweep-test] work", resourceIds: refs, ...(cover ? { coverResourceId: cover } : {}), ...(claims ? { stageClaims: claims } : {}) },
});
async function begin(client) { await client.query("BEGIN; SET LOCAL ROLE service_role;"); }
const work = (client, metadata, { user = OWNER, verse = VERSE, visibility = "public" } = {}) =>
  client.query("INSERT INTO public.rora_posts (user_id, verse_id, verse_subaccount_id, visibility, metadata) VALUES ($1::int, $2, $1::int + 1000, $3, $4) RETURNING id",
    [user, String(verse), visibility, JSON.stringify(metadata)]).then((r) => r.rows[0].id);
async function commitOne(fn) { await begin(a); try { const id = await fn(a); await a.query("COMMIT"); return id; } catch (e) { await a.query("ROLLBACK"); throw e; } }
const refused = async (fn, message) => {
  const out = await settle(commitOne(fn));
  assert.equal(out.ok, false, `expected ${message}`);
  assert.match(out.message, new RegExp(`^${message}$`));
};
const row = (id) => one("SELECT visibility, status, moderation_status, metadata FROM public.verse_resources WHERE id = $1", [id]);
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
    CREATE TABLE public.verse_resources (id uuid PRIMARY KEY, verse_id bigint NOT NULL, resource_type text NOT NULL,
      created_by_user_id bigint, created_by_subaccount_id bigint,
      visibility text NOT NULL DEFAULT 'members' CHECK (visibility IN ('owner_only','members','public')),
      status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived','deleted')),
      moderation_status text NOT NULL DEFAULT 'clean' CHECK (moderation_status IN ('clean','removed')),
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb, updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz);
    CREATE TABLE public.rora_posts (id bigserial PRIMARY KEY, user_id integer NOT NULL, verse_id text, verse_subaccount_id integer,
      visibility text, metadata jsonb, text_content text);
    -- Narrow doubles: the account gate and the existing deleted-resource byte-removal queue.
    CREATE TABLE public.hidden_accounts (user_id bigint PRIMARY KEY);
    CREATE FUNCTION public.account_is_hidden(p_user_id bigint) RETURNS boolean LANGUAGE sql STABLE AS
      $$ SELECT EXISTS (SELECT 1 FROM public.hidden_accounts WHERE user_id = p_user_id) $$;
    CREATE TABLE public.media_removal_queue (subject text, subject_id text);
    CREATE FUNCTION public.queue_deleted_resource_media_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS
      $$ BEGIN IF NEW.status = 'deleted' AND OLD.status IS DISTINCT FROM NEW.status THEN INSERT INTO media_removal_queue VALUES ('resource', NEW.id::text); END IF; RETURN NEW; END $$;
    CREATE TRIGGER queue_deleted_resource_media AFTER UPDATE OF status ON public.verse_resources FOR EACH ROW EXECUTE FUNCTION public.queue_deleted_resource_media_v1();
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.rora_posts, public.verse_resources TO service_role;
    GRANT USAGE ON SEQUENCE public.rora_posts_id_seq TO service_role;`);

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

  await step("apply 27: definer function with a pinned search_path, no API EXECUTE; AFTER INSERT OR UPDATE OF metadata row trigger on rora_posts", async () => {
    await db.query(MIGRATION);
    const fn = await one("SELECT prosecdef d, proconfig c FROM pg_proc WHERE proname = 'reader_work_file_stage_consume_v1'");
    assert.equal(fn.d, true); assert.ok(fn.c.some((c) => c === "search_path=pg_catalog, public"), String(fn.c));
    for (const role of ["anon", "authenticated", "service_role"])
      assert.equal((await one("SELECT has_function_privilege($1, 'public.reader_work_file_stage_consume_v1()', 'EXECUTE') v", [role])).v, false, role);
    const tg = (await db.query(`SELECT tgrelid::regclass::text t, tgtype::int ty, tgenabled e, array_length(tgattr::int2[], 1) cols
      FROM pg_trigger WHERE tgname = 'reader_work_file_stage_consume'`)).rows;
    assert.deepEqual(tg.map((r) => [r.t, r.ty, r.e, r.cols]), [["rora_posts", 21, "O", 1]]);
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

  await step("rollback (lock-first): retires never-published stages (deleted, removal queued), skips a hidden account's, keeps consumed files, drops the rule", async () => {
    const open = await stage();
    const hidden = await stage({ user: 99 });
    await db.query("INSERT INTO public.hidden_accounts VALUES (99)");
    const consumed = await stage();
    await commitOne((c) => work(c, readerMeta({ refs: [consumed], claims: [consumed] })));
    await db.query("TRUNCATE public.media_removal_queue");
    const notices = [];
    db.on("notice", (n) => notices.push(n.message));
    await db.query(ROLLBACK);
    db.removeAllListeners("notice");
    const r = await row(open);
    assert.equal(r.status, "deleted"); assert.equal(r.metadata.cleanupStatus, "pending");
    assert.deepEqual((await db.query("SELECT subject_id FROM public.media_removal_queue")).rows.map((x) => x.subject_id).includes(open), true);
    assert.equal((await row(hidden)).status, "active");
    assert.equal((await row(consumed)).status, "active"); assert.equal((await row(consumed)).metadata.bindingStatus, undefined);
    assert.ok(notices.some((n) => /never-published Reader work-file stage\(s\) retired/.test(n)), notices.join(" | "));
    assert.equal(Number((await one("SELECT count(*) n FROM pg_trigger WHERE tgname = 'reader_work_file_stage_consume'")).n), 0);
    assert.equal(Number((await one("SELECT count(*) n FROM pg_proc WHERE proname = 'reader_work_file_stage_consume_v1'")).n), 0);
    // Without the rule nothing is checked any more (the API rollback came first: no stage route exists).
    const s = await stage();
    await commitOne((c) => work(c, readerMeta({ refs: [s] })));
  });

  await step("the rollback's lock comes first: a work write in flight holds it off until it commits", async () => {
    await db.query(MIGRATION);
    await begin(a);
    await work(a, readerMeta({ refs: [] }));
    const waits = await waitingOn(b);
    const rolled = settle(b.query(ROLLBACK));
    await waits();
    await a.query("COMMIT");
    const out = await rolled;
    assert.equal(out.ok, true, out.message);
  });
} finally {
  for (const c of clients) await c.end().catch(() => {});
  await box.stop();
}
if (failures) { process.stdout.write(`\n${failures} step(s) failed\n`); process.exit(1); }
process.stdout.write("\nall steps passed\n");
