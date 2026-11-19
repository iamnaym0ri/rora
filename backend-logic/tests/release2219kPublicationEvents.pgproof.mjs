// Release 2.2.19k (owner brief H2, client contract S5): "add a automatic reload whenever posts are done getting
// screened", on a disposable PostgreSQL 17 with the REAL migration 63 and the REAL writers of a post's moderation state:
//   - the creation gate (rora_post_publication_hold_v1) and the edit gate (rora_post_publication_edit_hold_v1 +
//     rora_publication_gate_auto_releasable_v1), from their migration files;
//   - the embed worker's release UPDATE and its UPSERT_MODERATION_SUBJECT_STATE_SQL, read from rora_embed_worker.py;
//   - decide_reviewed_post_v1's clear (its exact state write) and the API's repository.updateSubjectState as service_role;
//   - the API's drainer (roraArch/services/postPublicationEvents.js) through tests/helpers/pgRestSubset.mjs as service_role.
// Proves: one outbox row per change of EFFECTIVE state (held → published, held → removed, published → held, and back),
// none for a post born held, a held → held step, an unrelated update or another subject; a failing outbox never fails
// a moderation write; the drainer announces each post's latest state to its poster and rings the Verse only for a
// published post members may see; claims under concurrency are disjoint and never wait (SKIP LOCKED), leases and the
// 10-offer cap hold, only the lease owner completes; retention; client roles refused; verify and rollback run clean.
// Synthetic rows only.
//
//   node tests/release2219kPublicationEvents.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-19_63_post_publication_events.sql");
const VERIFY = SQL("PLATFORM_SWEEP_2026-11-19_63_post_publication_events.verify.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-19_63_post_publication_events.rollback.sql");
const extract = (text, re, what) => { const m = re.exec(text); if (!m) throw new Error(`${what} not found`); return m[1] ?? m[0]; };
const GATE = SQL("TRACK_B_2026-09-23_publication_gate.sql");
const EDIT_GATE = SQL("TRACK_B_2026-10-03_publication_gate_edits.sql");
const HOLD_TRIGGER = extract(GATE, /CREATE OR REPLACE FUNCTION public\.rora_post_publication_hold_v1\(\)[\s\S]*?\$function\$;/, "creation gate");
const AUTO_RELEASABLE = extract(EDIT_GATE, /CREATE OR REPLACE FUNCTION public\.rora_publication_gate_auto_releasable_v1\(p_gate jsonb\)[\s\S]*?\$function\$;/, "auto-releasable");
const EDIT_TRIGGER = extract(EDIT_GATE, /CREATE OR REPLACE FUNCTION public\.rora_post_publication_edit_hold_v1\(\)[\s\S]*?\$function\$;/, "edit gate");
const WORKER = readFileSync(new URL("../../embed-worker/rora_embed_worker.py", import.meta.url), "utf8").replace(/\r/g, "");
const numbered = (sql) => { let i = 0; return sql.replace(/%s/g, () => `$${++i}`); };
// release_publication_hold's fenced UPDATE (2 parameters: post id, the gate block it was bound to).
const WORKER_RELEASE = numbered(extract(WORKER, /(UPDATE public\.moderation_subject_state\s+SET visibility_state='visible', decision_state='clean', updated_at=now\(\)[\s\S]*?metadata->'publicationGate'=%s::jsonb)/, "worker release"));
// upsert_moderation_subject_state (10 parameters).
const WORKER_UPSERT = numbered(extract(WORKER, /UPSERT_MODERATION_SUBJECT_STATE_SQL = """([\s\S]*?)"""/, "worker upsert"));

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "proof";
process.env.RORA_REALTIME_ENABLED = "1";
delete process.env.REDIS_URL;
// No `.env` may be read: shared/db.js calls dotenv.config() from the cwd.
process.chdir(mkdtempSync(path.join(os.tmpdir(), "rora-2219k-publication-proof-")));
const { supabase } = await import("../shared/db.js");
const { drainPublicationEvents, PUBLICATION_EVENTS_RPC } = await import("../roraArch/services/postPublicationEvents.js");
const { updateSubjectState } = await import("../moderationArch/moderation/repository.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const { FRAME } = await import("../realtimeArch/realtimeContract.js");

const box = await startDisposablePostgres("publication-2219k", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: box.connectionString });
const runtime = new pg.Client({ connectionString: box.connectionString });
const second = new pg.Client({ connectionString: box.connectionString });
const third = new pg.Client({ connectionString: box.connectionString });
const clients = [admin, runtime, second, third];
const checks = [];
let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const notices = [];
admin.on("notice", (n) => notices.push(n.message));
const warnings = [];
runtime.on("notice", (n) => warnings.push(n.message));

const VERSE = 214, POSTER = 28, MEMBER = 30, REVIEWER = "6f1d2c3b-4a59-4e6f-8a7b-9c0d1e2f3a4b";
const gateBlock = (over = {}) => ({ hold: true, holdReason: "uncertain_result", reasonCodes: [], heldAt: "2026-11-19T00:00:00.000Z",
  checks: { policy: { active: true }, hardPolicy: { ran: true }, text: { enabled: true, hits: 0 }, media: { required: false } }, ...over });

try {
  for (const c of clients) await c.connect();
  await admin.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    -- The live columns these writers read or write.
    CREATE TABLE public.rora_posts (id bigserial PRIMARY KEY, user_id integer NOT NULL, verse_id text, verse_subaccount_id integer,
      verse_type text, visibility text NOT NULL DEFAULT 'public', metadata jsonb, text_content text, media jsonb,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.moderation_subject_state (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text NOT NULL, subject_id text NOT NULL,
      origin_architecture text NOT NULL CHECK (origin_architecture IN ('main','verse')), verse_type text, owner_user_id bigint, owner_subaccount_id bigint,
      visibility_state text NOT NULL CHECK (visibility_state IN ('visible','soft_hidden','quarantined','removed')),
      decision_state text NOT NULL CHECK (decision_state IN ('clean','flagged','pending_review','actioned')),
      reason_codes jsonb, confidence_scores jsonb, policy_version uuid, actioned_by uuid, metadata jsonb,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE (subject_type, subject_id));
    CREATE TABLE public.moderation_media_jobs (id bigserial PRIMARY KEY, subject_type text NOT NULL, subject_id text NOT NULL, media_url text,
      status text NOT NULL DEFAULT 'pending', attempts integer NOT NULL DEFAULT 0, claimed_by text, claimed_at timestamptz,
      available_at timestamptz DEFAULT now(), last_error text, result jsonb, updated_at timestamptz DEFAULT now());
    ${HOLD_TRIGGER}
    CREATE TRIGGER rora_posts_publication_hold AFTER INSERT ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION public.rora_post_publication_hold_v1();
    ${AUTO_RELEASABLE}
    ${EDIT_TRIGGER}
    CREATE TRIGGER rora_posts_publication_edit_hold AFTER UPDATE ON public.rora_posts FOR EACH ROW
      WHEN (NEW.metadata->'moderationGate' IS DISTINCT FROM OLD.metadata->'moderationGate')
      EXECUTE FUNCTION public.rora_post_publication_edit_hold_v1();
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.rora_posts, public.moderation_subject_state, public.moderation_media_jobs TO service_role;
    GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO service_role;`);

  await step("migration 63 applies (its pre- and postconditions pass); a second run is refused and changes nothing", async () => {
    await admin.query(MIGRATION);
    assert.ok(notices.includes("m63_ok"), JSON.stringify(notices));
    await assert.rejects(admin.query(MIGRATION), /m63_precondition: post_publication_events exists/);
    await admin.query("ROLLBACK");
    const triggers = (await admin.query(`SELECT tgname, tgenabled FROM pg_trigger WHERE tgrelid = 'public.moderation_subject_state'::regclass
      AND NOT tgisinternal ORDER BY 1`)).rows;
    assert.deepEqual(triggers, [{ tgname: "post_publication_event_on_insert", tgenabled: "O" }, { tgname: "post_publication_event_on_update", tgenabled: "O" }]);
  });

  await step("RLS on; anon/authenticated reach nothing; service_role reads and drains but cannot write; nobody calls the trigger", async () => {
    assert.equal((await admin.query("SELECT relrowsecurity r FROM pg_class WHERE oid = 'public.post_publication_events'::regclass")).rows[0].r, true);
    for (const [role, privs] of [["service_role", ["SELECT"]], ["anon", []], ["authenticated", []]]) {
      for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"]) {
        assert.equal((await admin.query("SELECT has_table_privilege($1, 'public.post_publication_events', $2) h", [role, p])).rows[0].h, privs.includes(p), `${role} ${p}`);
      }
    }
    const fns = ["public.post_publication_state_v1(text,text)", "public.claim_post_publication_events_v1(text,integer,integer)",
      "public.complete_post_publication_events_v1(text,bigint[])", "public.prune_post_publication_events_v1(integer)"];
    const pub = async (fn) => (await admin.query(`SELECT coalesce(bool_or(a.grantee = 0), false) h FROM pg_proc p, aclexplode(p.proacl) a
      WHERE p.oid = $1::regprocedure AND a.privilege_type = 'EXECUTE'`, [fn])).rows[0].h;
    for (const fn of fns) {
      for (const [role, can] of [["service_role", true], ["anon", false], ["authenticated", false]]) {
        assert.equal((await admin.query("SELECT has_function_privilege($1, $2, 'EXECUTE') h", [role, fn])).rows[0].h, can, `${role} ${fn}`);
      }
      assert.equal(await pub(fn), false, `PUBLIC ${fn}`);
    }
    for (const role of ["service_role", "anon", "authenticated"]) {
      assert.equal((await admin.query("SELECT has_function_privilege($1, 'public.post_publication_event_record_v1()', 'EXECUTE') h", [role])).rows[0].h, false, role);
    }
    assert.equal(await pub("public.post_publication_event_record_v1()"), false);
    const c = new pg.Client({ connectionString: box.connectionString }); await c.connect();
    try {
      for (const role of ["anon", "authenticated"]) {
        await c.query(`SET ROLE ${role}`);
        for (const sql of ["SELECT * FROM public.post_publication_events", "INSERT INTO public.post_publication_events (post_id, state, previous_state) VALUES (1, 'published', 'held')",
          "SELECT * FROM public.claim_post_publication_events_v1('x', 5, 30)", "SELECT public.complete_post_publication_events_v1('x', '{1}')",
          "SELECT public.prune_post_publication_events_v1(5)", "SELECT public.post_publication_state_v1('visible', 'clean')"]) {
          await assert.rejects(c.query(sql), (e) => e.code === "42501", `${role}: ${sql}`);
        }
        await c.query("RESET ROLE");
      }
      await c.query("SET ROLE service_role");
      for (const sql of ["INSERT INTO public.post_publication_events (post_id, state, previous_state) VALUES (1, 'published', 'held')",
        "UPDATE public.post_publication_events SET emitted_at = now()", "DELETE FROM public.post_publication_events", "TRUNCATE public.post_publication_events"]) {
        await assert.rejects(c.query(sql), (e) => e.code === "42501", `service_role: ${sql}`);
      }
    } finally { await c.end(); }
  });

  // ── The writers, as each runs in production ─────────────────────────────────
  await runtime.query("SET ROLE service_role");
  await second.query("SET ROLE service_role");
  await third.query("SET ROLE service_role");
  const rest = createPgRestSubset(runtime);
  supabase.from = (table) => rest.from(table);
  supabase.rpc = (name, args) => rest.rpc(name, args);
  /** A post as the API inserts it (as service_role); a gate block makes the creation trigger hold it. */
  const createPost = async ({ verse = String(VERSE), verseType = "showcase", visibility = "public", metadata = {}, gate = null, user = POSTER } = {}) => Number((await runtime.query(
    `INSERT INTO public.rora_posts (user_id, verse_id, verse_type, visibility, metadata) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [user, verse, verseType, visibility, JSON.stringify({ ...metadata, ...(gate ? { moderationGate: gate } : {}) })])).rows[0].id);
  const state = async (id) => (await admin.query("SELECT visibility_state v, decision_state d FROM public.moderation_subject_state WHERE subject_type = 'post' AND subject_id = $1", [String(id)])).rows[0] || null;
  const events = async (id) => (await admin.query("SELECT previous_state || '>' || state AS t FROM public.post_publication_events WHERE post_id = $1 ORDER BY id", [id])).rows.map((r) => r.t);
  const total = async () => Number((await admin.query("SELECT count(*) n FROM public.post_publication_events")).rows[0].n);
  const workerRelease = async (id) => {
    const { rows } = await admin.query("SELECT metadata->'publicationGate' g FROM public.moderation_subject_state WHERE subject_type = 'post' AND subject_id = $1", [String(id)]);
    return (await admin.query(WORKER_RELEASE, [String(id), JSON.stringify(rows[0].g)])).rowCount;
  };
  const workerUpsert = (id, visibility, decision, codes) => admin.query(WORKER_UPSERT,
    ["post", String(id), "verse", "showcase", POSTER, null, visibility, decision, JSON.stringify(codes), JSON.stringify({})]);
  /** decide_reviewed_post_v1's clear: its exact state write (MEDIA_SAFETY_2026-10-06_09_human_decisions.sql). */
  const reviewedClear = (id) => runtime.query(`UPDATE public.moderation_subject_state SET visibility_state='visible', decision_state='clean', actioned_by=$2,
    metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('humanClearedAt',clock_timestamp(),'humanClearedBy',$2::uuid), updated_at=clock_timestamp()
    WHERE subject_type = 'post' AND subject_id = $1`, [String(id), REVIEWER]);
  const posts = {};

  await step("a post born held by the creation gate is no change: no row (its create already answered `review`)", async () => {
    posts.released = await createPost({ metadata: { showcase: { kind: "work", title: "[proof] released" } }, gate: gateBlock() });
    assert.deepEqual(await state(posts.released), { v: "soft_hidden", d: "pending_review" });
    assert.deepEqual(await events(posts.released), []);
    assert.equal(await total(), 0);
  });

  await step("held → published: the embed worker's real release statement records one row", async () => {
    assert.equal(await workerRelease(posts.released), 1);
    assert.deepEqual(await state(posts.released), { v: "visible", d: "clean" });
    assert.deepEqual(await events(posts.released), ["held>published"]);
  });

  await step("held → removed: the embed worker's real upsert (remove) records one row", async () => {
    posts.refused = await createPost({ verseType: "reader", metadata: { reader: { kind: "work", title: "[proof] refused" } }, gate: gateBlock() });
    assert.equal((await workerUpsert(posts.refused, "removed", "actioned", ["sexual_content"])).rowCount, 1);
    assert.deepEqual(await state(posts.refused), { v: "removed", d: "actioned" });
    assert.deepEqual(await events(posts.refused), ["held>removed"]);
  });

  await step("held → held (the scan hands it to a person) records nothing; the person's clear records held → published", async () => {
    posts.reviewed = await createPost({ verse: null, verseType: null, gate: gateBlock() });
    assert.equal((await workerUpsert(posts.reviewed, "quarantined", "pending_review", ["awaiting_manual_review"])).rowCount, 1);
    assert.deepEqual(await state(posts.reviewed), { v: "quarantined", d: "pending_review" });
    assert.deepEqual(await events(posts.reviewed), []);
    await reviewedClear(posts.reviewed);
    assert.deepEqual(await events(posts.reviewed), ["held>published"]);
  });

  await step("published → held: an edit hold on a post with no state row (insert path) and on a visible one (update path)", async () => {
    posts.editNoRow = await createPost({ verseType: "aesthetic", metadata: {} });
    assert.equal(await state(posts.editNoRow), null);
    await runtime.query("UPDATE public.rora_posts SET metadata = jsonb_build_object('moderationGate', $2::jsonb) WHERE id = $1",
      [posts.editNoRow, JSON.stringify(gateBlock({ heldAt: "2026-11-19T01:00:00.000Z" }))]);
    assert.deepEqual(await state(posts.editNoRow), { v: "soft_hidden", d: "pending_review" });
    assert.deepEqual(await events(posts.editNoRow), ["published>held"]);

    await runtime.query("UPDATE public.rora_posts SET metadata = metadata || jsonb_build_object('moderationGate', $2::jsonb) WHERE id = $1",
      [posts.released, JSON.stringify(gateBlock({ heldAt: "2026-11-19T02:00:00.000Z" }))]);
    assert.deepEqual(await state(posts.released), { v: "soft_hidden", d: "pending_review" });
    assert.deepEqual(await events(posts.released), ["held>published", "published>held"]);
    assert.equal(await workerRelease(posts.released), 1);
    assert.deepEqual(await events(posts.released), ["held>published", "published>held", "held>published"]);
  });

  await step("the API's own moderation writes (repository.updateSubjectState, as service_role) record each change", async () => {
    posts.api = await createPost({ verseType: "aesthetic", metadata: {} });
    await admin.query(`INSERT INTO public.moderation_subject_state (subject_type, subject_id, origin_architecture, visibility_state, decision_state)
      VALUES ('post', $1, 'verse', 'visible', 'clean')`, [String(posts.api)]);
    assert.deepEqual(await events(posts.api), [], "a visible row inserted is no change");
    await updateSubjectState("post", posts.api, { visibility_state: "quarantined", decision_state: "pending_review" });
    await updateSubjectState("post", posts.api, { visibility_state: "removed", decision_state: "actioned", reason_codes: ["spam"] });
    await reviewedClear(posts.api);
    await runtime.query("UPDATE public.moderation_subject_state SET decision_state = 'pending_review' WHERE subject_type = 'post' AND subject_id = $1", [String(posts.api)]);
    assert.deepEqual(await events(posts.api), ["published>held", "held>removed", "removed>published", "published>held"]);
  });

  await step("nothing is recorded for an unrelated update, a non-effective change, another subject or a malformed post id", async () => {
    const before = await total();
    await runtime.query("UPDATE public.moderation_subject_state SET reason_codes = '[\"x\"]', updated_at = now() WHERE subject_type = 'post' AND subject_id = $1", [String(posts.reviewed)]);
    await runtime.query("UPDATE public.moderation_subject_state SET decision_state = 'flagged' WHERE subject_type = 'post' AND subject_id = $1", [String(posts.reviewed)]);
    await runtime.query(`INSERT INTO public.moderation_subject_state (subject_type, subject_id, origin_architecture, visibility_state, decision_state)
      VALUES ('comment', '77', 'main', 'quarantined', 'pending_review'), ('post', 'abc', 'main', 'removed', 'actioned'), ('post', '0', 'main', 'removed', 'actioned')`);
    await runtime.query("UPDATE public.moderation_subject_state SET visibility_state = 'visible', decision_state = 'clean' WHERE subject_type = 'comment' AND subject_id = '77'");
    assert.equal(await total(), before);
  });

  await step("a failing outbox never fails the moderation write: the decision commits, a WARNING says so, no row", async () => {
    posts.unrecorded = await createPost({ gate: gateBlock(), metadata: { showcase: { kind: "work" } } });
    await admin.query("ALTER TABLE public.post_publication_events ADD CONSTRAINT proof_refuse CHECK (post_id < 0) NOT VALID");
    try {
      warnings.length = 0;
      await runtime.query("BEGIN");
      await runtime.query("UPDATE public.moderation_subject_state SET visibility_state = 'removed', decision_state = 'actioned' WHERE subject_type = 'post' AND subject_id = $1", [String(posts.unrecorded)]);
      await runtime.query("COMMIT");
      assert.deepEqual(await state(posts.unrecorded), { v: "removed", d: "actioned" });
      assert.ok(warnings.includes("post_publication_event_not_recorded"), JSON.stringify(warnings));
      assert.deepEqual(await events(posts.unrecorded), []);
    } finally { await admin.query("ALTER TABLE public.post_publication_events DROP CONSTRAINT proof_refuse"); }
  });

  await step("the real drainer (service_role): each post's latest state to its poster, the Verse rung only for member-visible publications, every row emitted", async () => {
    // A private work that is released: its poster hears, the Verse does not.
    posts.privateWork = await createPost({ visibility: "private", metadata: { showcase: { kind: "work" } }, gate: gateBlock() });
    await workerRelease(posts.privateWork);
    hub.__test.reset();
    const open = (userId, topics) => {
      const written = [];
      const { connection } = hub.openConnection({ userId, write: (frame, data) => { written.push([frame, data]); return true; }, close: () => {} });
      for (const topic of topics) { connection.topics.add(topic); hub.__test.byTopic.set(topic, new Set([...(hub.__test.byTopic.get(topic) || []), connection.id])); }
      return () => written.filter(([frame]) => frame === FRAME.EVENT).map(([, data]) => data);
    };
    const poster = open(POSTER, ["posts.publication"]);
    const member = open(MEMBER, ["posts.publication", `verse.feed:${VERSE}`]);
    const pending = await total();
    const result = await drainPublicationEvents({ db: rest, owner: "proof-drainer", limit: 200 });
    assert.equal(result.claimed, pending);
    const byPost = new Map(poster().map((f) => [f.data.postId, f.data]));
    const expected = {
      [posts.released]: { surface: "showcase_work", verseId: String(VERSE), state: "published" },
      [posts.refused]: { surface: "reader_work", verseId: String(VERSE), state: "removed" },
      [posts.reviewed]: { surface: "main_post", verseId: null, state: "published" },
      [posts.editNoRow]: { surface: "verse_post", verseId: String(VERSE), state: "held" },
      [posts.api]: { surface: "verse_post", verseId: String(VERSE), state: "held" },
      [posts.privateWork]: { surface: "showcase_work", verseId: String(VERSE), state: "published" },
    };
    assert.deepEqual(Object.fromEntries([...byPost].map(([id, d]) => [id, { surface: d.surface, verseId: d.verseId, state: d.state }])),
      Object.fromEntries(Object.entries(expected).map(([id, d]) => [String(id), d])));
    assert.equal(poster().length, Object.keys(expected).length, "one announcement per post: its latest transition");
    // The member hears no other account's posts.publication, and one doorbell: the public released work.
    assert.deepEqual(member().map((f) => [f.topic, f.data]), [[`verse.feed:${VERSE}`, { verseId: String(VERSE), postId: String(posts.released), state: "published" }]]);
    assert.equal(Number((await admin.query("SELECT count(*) n FROM public.post_publication_events WHERE emitted_at IS NULL")).rows[0].n), 0);
    assert.equal((await drainPublicationEvents({ db: rest, owner: "proof-drainer" })).claimed, 0, "nothing is offered twice");
    hub.__test.reset();
  });

  await step("claims under concurrency: disjoint, and an open claim never makes another instance wait (SKIP LOCKED)", async () => {
    await admin.query("DELETE FROM public.post_publication_events");
    await admin.query("INSERT INTO public.post_publication_events (post_id, state, previous_state) SELECT g, 'published', 'held' FROM generate_series(1001, 1060) g");
    await runtime.query("BEGIN");
    const a = (await runtime.query("SELECT id FROM public.claim_post_publication_events_v1('instance-a', 25, 30)")).rows.map((r) => Number(r.id));
    await second.query("BEGIN; SET LOCAL lock_timeout = '1s'");
    const b = (await second.query("SELECT id FROM public.claim_post_publication_events_v1('instance-b', 25, 30)")).rows.map((r) => Number(r.id));
    await second.query("COMMIT");
    await runtime.query("COMMIT");
    const [c, d] = await Promise.all([third, second].map((client, i) => client.query("SELECT id FROM public.claim_post_publication_events_v1($1, 25, 30)", [`instance-${i ? "d" : "c"}`]).then((r) => r.rows.map((x) => Number(x.id)))));
    assert.equal(a.length, 25); assert.equal(b.length, 25);
    assert.equal(c.length + d.length, 10);
    const all = [...a, ...b, ...c, ...d];
    assert.equal(new Set(all).size, 60, "every row went to exactly one instance");
    assert.equal((await third.query("SELECT count(*) n FROM public.claim_post_publication_events_v1('instance-e', 200, 30)")).rows[0].n, "0", "leased rows are not offered again");
  });

  await step("leases expire and are re-offered; only the lease owner completes; a row is offered at most 10 times", async () => {
    const owned = (await admin.query("SELECT id FROM public.post_publication_events WHERE lease_owner = 'instance-a' ORDER BY id")).rows.map((r) => Number(r.id));
    assert.equal(await (await runtime.query("SELECT public.complete_post_publication_events_v1('instance-b', $1) n", [owned])).rows[0].n, 0, "another owner cannot complete");
    assert.equal((await runtime.query("SELECT public.complete_post_publication_events_v1('instance-a', $1) n", [owned.slice(0, 5)])).rows[0].n, 5);
    await admin.query("UPDATE public.post_publication_events SET lease_until = clock_timestamp() - interval '1 second' WHERE lease_owner = 'instance-b'");
    const again = (await third.query("SELECT id, attempts FROM public.claim_post_publication_events_v1('instance-f', 200, 30)")).rows;
    assert.equal(again.length, 25, "the expired lease's rows only");
    assert.ok(again.every((r) => r.attempts === 2));
    assert.equal((await runtime.query("SELECT public.complete_post_publication_events_v1('instance-b', $1) n", [again.map((r) => Number(r.id))])).rows[0].n, 0, "the expired owner lost them");
    await admin.query("UPDATE public.post_publication_events SET attempts = 10, lease_owner = NULL, lease_until = NULL WHERE lease_owner = 'instance-f'");
    assert.equal((await third.query("SELECT count(*) n FROM public.claim_post_publication_events_v1('instance-g', 200, 30)")).rows[0].n, "0", "the 10-offer cap holds");
    assert.equal(Number((await admin.query("SELECT count(*) n FROM public.post_publication_events WHERE emitted_at IS NOT NULL")).rows[0].n), 5);
  });

  await step("retention: emitted rows after a day, undelivered ones after 7 days, in bounded batches; nothing else", async () => {
    await admin.query("DELETE FROM public.post_publication_events");
    await admin.query(`INSERT INTO public.post_publication_events (post_id, state, previous_state, created_at, emitted_at) VALUES
      (1, 'published', 'held', now() - interval '3 days', now() - interval '2 days'),
      (2, 'published', 'held', now() - interval '3 days', now() - interval '25 hours'),
      (3, 'published', 'held', now() - interval '2 hours', now() - interval '1 hour'),
      (4, 'held', 'published', now() - interval '8 days', NULL),
      (5, 'held', 'published', now() - interval '2 days', NULL),
      (6, 'removed', 'held', now(), NULL)`);
    assert.equal((await runtime.query("SELECT public.prune_post_publication_events_v1(2) n")).rows[0].n, 2, "the limit holds");
    assert.equal((await runtime.query("SELECT public.prune_post_publication_events_v1(1000) n")).rows[0].n, 1);
    assert.deepEqual((await admin.query("SELECT post_id FROM public.post_publication_events ORDER BY post_id")).rows.map((r) => Number(r.post_id)), [3, 5, 6]);
    // The drainer's call shape answers through PostgREST's scalar rule.
    assert.deepEqual(await rest.rpc(PUBLICATION_EVENTS_RPC.prune, { p_limit: 1000 }), { data: 0, error: null });
  });

  await step("verify (as service_role, rolled back) passes on a live outbox, and the rollback removes exactly migration 63", async () => {
    notices.length = 0;
    const outboxBefore = Number((await admin.query("SELECT count(*) n FROM public.post_publication_events")).rows[0].n);
    await admin.query(VERIFY);
    assert.ok(notices.includes("migration_63_verify_ok"), JSON.stringify(notices));
    assert.equal(Number((await admin.query("SELECT count(*) n FROM public.post_publication_events")).rows[0].n), outboxBefore, "verify changed nothing");
    const moderationBefore = (await admin.query("SELECT subject_type, subject_id, visibility_state, decision_state FROM public.moderation_subject_state ORDER BY 1, 2")).rows;
    await admin.query(ROLLBACK);
    assert.ok(notices.includes("m63_rollback_ok"), JSON.stringify(notices));
    for (const object of ["public.post_publication_events"]) assert.equal((await admin.query("SELECT to_regclass($1) r", [object])).rows[0].r, null);
    for (const fn of ["public.post_publication_state_v1(text,text)", "public.post_publication_event_record_v1()", "public.claim_post_publication_events_v1(text,integer,integer)",
      "public.complete_post_publication_events_v1(text,bigint[])", "public.prune_post_publication_events_v1(integer)"]) {
      assert.equal((await admin.query("SELECT to_regprocedure($1) f", [fn])).rows[0].f, null, fn);
    }
    assert.deepEqual((await admin.query("SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.moderation_subject_state'::regclass AND NOT tgisinternal")).rows, []);
    assert.deepEqual((await admin.query("SELECT subject_type, subject_id, visibility_state, decision_state FROM public.moderation_subject_state ORDER BY 1, 2")).rows, moderationBefore);
    // Moderation writes are unaffected after the rollback, and the drainer reads the missing outbox as "not installed".
    await workerUpsert(posts.privateWork, "removed", "actioned", ["x"]);
    assert.deepEqual(await state(posts.privateWork), { v: "removed", d: "actioned" });
    const missing = await rest.rpc(PUBLICATION_EVENTS_RPC.claim, { p_owner: "after-rollback", p_limit: 5, p_lease_seconds: 30 });
    assert.equal(missing.error?.code, "42883");
    await assert.rejects(admin.query(ROLLBACK), /m63_rollback_precondition: migration 63 is not installed/);
    await admin.query("ROLLBACK");
  });
} finally {
  await Promise.allSettled(clients.map((c) => c.end()));
  box.stop();
}

process.stdout.write(`\n${checks.length - failures}/${checks.length} checks passed\n`);
process.exit(failures ? 1 : 0);
