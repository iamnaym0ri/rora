import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const MIGRATION = new URL("../scripts/sql/2026-08-04_reader_work_mutation_authority.sql", import.meta.url);
const RESOURCE = "11111111-1111-4111-8111-111111111111";
const COVER = "22222222-2222-4222-8222-222222222222";
const CALL = `SELECT * FROM public.mutate_reader_work_v1(
  $1::bigint,$2::bigint,$3::bigint,$4::timestamptz,$5::text,$6::text,$7::text,$8::jsonb
)`;

const key = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const fp = (char) => char.repeat(64);
const pickPort = () => 57000 + Math.floor(Math.random() * 7000);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "reader-work-pg-"));
const port = pickPort();
const engine = new EmbeddedPostgres({ databaseDir: dataDir, user: "postgres", password: "postgres", port, persistent: false });
let passed = 0;
let failed = 0;
const failures = [];

async function check(name, run) {
  try {
    await run(); passed += 1; process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1; failures.push(`${name}: ${error?.message || error}`); process.stderr.write(`  ✗ ${name}\n`);
  }
}

await engine.initialise();
await engine.start();
await engine.createDatabase("reader_work");
const connection = { host: "localhost", port, user: "postgres", password: "postgres", database: "reader_work" };
const admin = new pg.Client(connection);
await admin.connect();

async function client() {
  const value = new pg.Client(connection);
  await value.connect();
  return value;
}

async function call(db, { verseId = 41, workId = 100, actor = 7, expected, idempotencyKey, fingerprint, operation, patch = {} }) {
  return (await db.query(CALL, [verseId, workId, actor, expected, idempotencyKey, fingerprint, operation, JSON.stringify(patch)])).rows[0];
}

async function row(workId = 100) {
  return (await admin.query("SELECT *, updated_at::text AS expected_updated_at FROM rora_posts WHERE id=$1", [workId])).rows[0];
}

async function auditCount(workId = 100) {
  return Number((await admin.query("SELECT count(*)::integer n FROM verse_audit_events WHERE entity_type='reader_work' AND entity_id=$1", [String(workId)])).rows[0].n);
}

try {
  await admin.query(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

    CREATE TABLE public.verses (
      verse_id bigint PRIMARY KEY,
      owner_user_id bigint NOT NULL,
      is_predefined boolean NOT NULL DEFAULT false
    );
    CREATE TABLE public.verse_memberships (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL,
      user_id bigint NOT NULL,
      role text NOT NULL,
      subaccount_id bigint,
      status text NOT NULL
    );
    CREATE INDEX verse_memberships_verse_user_idx ON public.verse_memberships(verse_id,user_id,status);
    CREATE TABLE public.verse_recipe_instances (
      id uuid PRIMARY KEY,
      verse_id bigint NOT NULL,
      archetype_key text NOT NULL,
      recipe_key text NOT NULL,
      status text NOT NULL
    );
    CREATE UNIQUE INDEX verse_recipe_instances_active_idx ON public.verse_recipe_instances(verse_id) WHERE status='active';
    CREATE TABLE public.rora_posts (
      id bigint PRIMARY KEY,
      user_id bigint NOT NULL,
      verse_id text NOT NULL,
      text_content text,
      media jsonb,
      hashtags jsonb,
      visibility text NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
    CREATE INDEX rora_posts_verse_updated_idx ON public.rora_posts(verse_id,updated_at DESC,id DESC);
    CREATE TABLE public.verse_resources (
      id uuid PRIMARY KEY,
      verse_id bigint NOT NULL,
      status text NOT NULL,
      moderation_status text NOT NULL
    );
    CREATE TABLE public.verse_audit_events (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL,
      actor_user_id bigint,
      event_type text NOT NULL,
      entity_type text,
      entity_id text,
      summary text,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
    CREATE INDEX verse_audit_events_entity_idx ON public.verse_audit_events(verse_id,entity_type,entity_id,id DESC);

    INSERT INTO verses VALUES (41,7,false),(42,9,false),(43,11,false);
    INSERT INTO verse_memberships(verse_id,user_id,role,subaccount_id,status) VALUES
      (41,7,'owner',70,'active'),(41,8,'member',80,'active'),(41,10,'moderator',100,'active'),
      (42,9,'owner',90,'active'),(43,11,'owner',110,'active');
    INSERT INTO verse_recipe_instances VALUES
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',41,'editorial_journal','reader','active'),
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',42,'editorial_journal','reader','active'),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc',43,'gallery_showcase','showcase_wall','active');
    INSERT INTO verse_resources VALUES
      ('${RESOURCE}',41,'active','clean'),('${COVER}',41,'active','clean');
    INSERT INTO rora_posts(id,user_id,verse_id,text_content,media,hashtags,visibility,metadata,created_at,updated_at) VALUES
      (100,7,'41','body-original','[{"url":"media"}]','["tag"]','private',
       '{"rootSibling":{"keep":true},"reader":{"kind":"work","title":"Original","excerpt":"Deck","topic":"Papers","topicKey":"papers","featured":false,"publishedAt":"2026-08-01T00:00:00Z","resourceIds":["${RESOURCE}"],"coverResourceId":"${COVER}","sourceLabel":"Source","futureSibling":{"keep":true}}}',
       '2026-08-01T00:00:00Z','2026-08-04T01:00:00.123456Z'),
      (200,9,'42','foreign','[]','[]','public','{"reader":{"kind":"work","title":"Foreign","featured":false,"publishedAt":"2026-08-01T00:00:00Z","resourceIds":[]}}','2026-08-01','2026-08-04T01:00:00Z'),
      (300,11,'43','wrong recipe','[]','[]','public','{"reader":{"kind":"work","title":"Wrong recipe","featured":false,"publishedAt":"2026-08-01T00:00:00Z","resourceIds":[]}}','2026-08-01','2026-08-04T01:00:00Z');
  `);

  const migration = fs.readFileSync(MIGRATION, "utf8");
  await admin.query(migration);

  await check("migration applies and re-applies idempotently", async () => {
    await admin.query(migration);
    const proc = (await admin.query("SELECT prosecdef,proconfig FROM pg_proc WHERE proname='mutate_reader_work_v1'")).rows[0];
    assert.equal(proc.prosecdef, true);
    assert.ok(proc.proconfig.some((entry) => entry.includes("search_path=public, pg_temp")));
  });

  await check("only service_role has execute privilege", async () => {
    const grants = (await admin.query(`SELECT
      has_function_privilege('service_role',p.oid,'EXECUTE') service,
      has_function_privilege('anon',p.oid,'EXECUTE') anon,
      has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,
      has_function_privilege('public',p.oid,'EXECUTE') public
      FROM pg_proc p WHERE p.proname='mutate_reader_work_v1'`)).rows[0];
    assert.deepEqual(grants, { service: true, anon: false, authenticated: false, public: false });
  });

  const initial = await row();
  await check("feature changes one semantic coordinate and preserves every sibling", async () => {
    const result = await call(admin, { expected: initial.expected_updated_at, idempotencyKey: key(1), fingerprint: fp("a"), operation: "feature", patch: { featured: true } });
    assert.equal(result.outcome, "accepted");
    const after = await row();
    assert.equal(after.metadata.reader.featured, true);
    assert.equal(after.text_content, initial.text_content);
    assert.equal(after.visibility, initial.visibility);
    assert.deepEqual(after.media, initial.media);
    assert.deepEqual(after.hashtags, initial.hashtags);
    assert.deepEqual(after.metadata.rootSibling, initial.metadata.rootSibling);
    assert.deepEqual(after.metadata.reader.futureSibling, initial.metadata.reader.futureSibling);
    for (const field of ["title","excerpt","topic","topicKey","publishedAt","resourceIds","coverResourceId","sourceLabel"]) {
      assert.deepEqual(after.metadata.reader[field], initial.metadata.reader[field]);
    }
    assert.equal(await auditCount(), 1);
  });

  await check("same idempotency key replays without a second update or audit", async () => {
    const before = await row();
    const replay = await call(admin, { expected: initial.expected_updated_at, idempotencyKey: key(1), fingerprint: fp("a"), operation: "feature", patch: { featured: true } });
    assert.equal(replay.outcome, "accepted");
    assert.equal(replay.replayed, true);
    assert.equal((await row()).updated_at.toISOString(), before.updated_at.toISOString());
    assert.equal(await auditCount(), 1);
  });

  await check("same key with a changed payload is rejected", async () => {
    const result = await call(admin, { expected: (await row()).expected_updated_at, idempotencyKey: key(1), fingerprint: fp("b"), operation: "feature", patch: { featured: false } });
    assert.equal(result.outcome, "idempotency_mismatch");
    assert.equal(await auditCount(), 1);
  });

  await check("stale mutation is rejected without mutation or audit", async () => {
    const result = await call(admin, { expected: initial.expected_updated_at, idempotencyKey: key(2), fingerprint: fp("c"), operation: "feature", patch: { featured: false } });
    assert.equal(result.outcome, "stale_write");
    assert.equal((await row()).metadata.reader.featured, true);
    assert.equal(await auditCount(), 1);
  });

  await check("member, moderator, foreign owner, and inactive actor cannot publish", async () => {
    const expected = (await row()).expected_updated_at;
    for (const [actor, n] of [[8,3],[10,4],[9,5],[12,6]]) {
      const result = await call(admin, { actor, expected, idempotencyKey: key(n), fingerprint: fp("d"), operation: "feature", patch: { featured: false } });
      assert.notEqual(result.outcome, "accepted");
    }
    assert.equal(await auditCount(), 1);
  });

  await check("cross-Verse id, missing id, and wrong recipe fail without existence detail", async () => {
    const expected = (await row()).expected_updated_at;
    const cross = await call(admin, { workId: 200, expected, idempotencyKey: key(7), fingerprint: fp("e"), operation: "feature", patch: { featured: false } });
    const missing = await call(admin, { workId: 999, expected, idempotencyKey: key(8), fingerprint: fp("e"), operation: "feature", patch: { featured: false } });
    const wrongRecipe = await call(admin, { verseId: 43, workId: 300, actor: 11, expected, idempotencyKey: key(9), fingerprint: fp("e"), operation: "feature", patch: { featured: false } });
    assert.equal(cross.outcome, "not_found");
    assert.equal(missing.outcome, "not_found");
    assert.equal(wrongRecipe.outcome, "not_found");
  });

  await check("edit preserves media/tags/root and unknown Reader siblings", async () => {
    const before = await row();
    const nextReader = { ...before.metadata.reader, title: "Edited", excerpt: "New deck" };
    const result = await call(admin, { expected: before.expected_updated_at, idempotencyKey: key(10), fingerprint: fp("f"), operation: "edit", patch: { body: "body-edited", visibility: "followers", reader: nextReader } });
    assert.equal(result.outcome, "accepted");
    const after = await row();
    assert.equal(after.text_content, "body-edited");
    assert.equal(after.visibility, "followers");
    assert.equal(after.metadata.reader.title, "Edited");
    assert.deepEqual(after.media, before.media);
    assert.deepEqual(after.hashtags, before.hashtags);
    assert.deepEqual(after.metadata.rootSibling, before.metadata.rootSibling);
    assert.deepEqual(after.metadata.reader.futureSibling, before.metadata.reader.futureSibling);
  });

  await check("archive is soft, clears feature, and restore revalidates Resources", async () => {
    let before = await row();
    const archived = await call(admin, { expected: before.expected_updated_at, idempotencyKey: key(11), fingerprint: fp("1"), operation: "archive" });
    assert.equal(archived.outcome, "accepted");
    let after = await row();
    assert.ok(after.metadata.reader.archivedAt);
    assert.equal(after.metadata.reader.featured, false);
    await admin.query("UPDATE verse_resources SET moderation_status='flagged' WHERE id=$1", [RESOURCE]);
    const blocked = await call(admin, { expected: after.expected_updated_at, idempotencyKey: key(12), fingerprint: fp("2"), operation: "restore" });
    assert.equal(blocked.outcome, "dependency_failure");
    assert.ok((await row()).metadata.reader.archivedAt);
    await admin.query("UPDATE verse_resources SET moderation_status='clean' WHERE id=$1", [RESOURCE]);
    before = await row();
    const restored = await call(admin, { expected: before.expected_updated_at, idempotencyKey: key(13), fingerprint: fp("3"), operation: "restore" });
    assert.equal(restored.outcome, "accepted");
    after = await row();
    assert.equal(after.metadata.reader.archivedAt, undefined);
    assert.equal(after.metadata.reader.featured, false);
  });

  await check("concurrent mutations have one winner and one stale result", async () => {
    const before = await row();
    const left = await client(); const right = await client();
    try {
      const results = await Promise.all([
        call(left, { expected: before.expected_updated_at, idempotencyKey: key(14), fingerprint: fp("4"), operation: "feature", patch: { featured: true } }),
        call(right, { expected: before.expected_updated_at, idempotencyKey: key(15), fingerprint: fp("5"), operation: "feature", patch: { featured: false } }),
      ]);
      assert.deepEqual(results.map((result) => result.outcome).sort(), ["accepted", "stale_write"]);
    } finally { await left.end(); await right.end(); }
  });

  await check("audit failure rolls the work mutation back", async () => {
    const before = await row();
    await admin.query(`CREATE OR REPLACE FUNCTION reject_reader_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.event_type='reader.work.archive' THEN RAISE EXCEPTION 'audit rejected'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER reject_reader_audit_trigger BEFORE INSERT ON verse_audit_events FOR EACH ROW EXECUTE FUNCTION reject_reader_audit();`);
    await assert.rejects(() => call(admin, { expected: before.expected_updated_at, idempotencyKey: key(16), fingerprint: fp("6"), operation: "archive" }), /audit rejected/);
    const after = await row();
    assert.equal(after.updated_at.toISOString(), before.updated_at.toISOString());
    assert.equal(after.metadata.reader.archivedAt, undefined);
    await admin.query("DROP TRIGGER reject_reader_audit_trigger ON verse_audit_events");
  });

  await check("exact work lookup uses the existing primary-key index", async () => {
    await admin.query("SET enable_seqscan=off");
    const plan = (await admin.query("EXPLAIN (FORMAT JSON) SELECT * FROM rora_posts WHERE id=100 AND verse_id='41'")).rows[0]["QUERY PLAN"][0].Plan;
    assert.match(JSON.stringify(plan), /rora_posts_pkey/);
    await admin.query("RESET enable_seqscan");
  });
} finally {
  await admin.end().catch(() => {});
  await engine.stop().catch(() => {});
}

process.stdout.write(`Reader work mutation PostgreSQL proof — ${passed}/${passed + failed} passed\n`);
if (failed) {
  failures.forEach((failure) => process.stderr.write(`  ${failure}\n`));
  process.exit(1);
}
