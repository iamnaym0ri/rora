// Showcase Wall — database-backed authority proof.
//
// Runs the real closure SQL against a DISPOSABLE embedded PostgreSQL, so every
// assertion below is a statement about actual rows and actual transactions, not
// about an HTTP status or a mocked client. It covers the authority matrix items
// that live in the database: owner/member/foreign/non-Showcase targets, CAS,
// idempotent replay and key reuse, Resource revalidation, visibility
// preservation, the zero-or-one Featured invariant under CONCURRENCY, and the
// whole-Verse read aggregate beyond one page.
//
// Nothing here touches a shared database.

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const MIGRATION = new URL("../scripts/sql/2026-08-08_showcase_work_mutation_authority.sql", import.meta.url);
const IMAGE = "11111111-1111-4111-8111-111111111111";
const IMAGE2 = "22222222-2222-4222-8222-222222222222";
const MATERIAL = "33333333-3333-4333-8333-333333333333";
const REMOVED = "44444444-4444-4444-8444-444444444444";
const CALL = `SELECT * FROM public.mutate_showcase_work_v1(
  $1::bigint,$2::bigint,$3::bigint,$4::timestamptz,$5::text,$6::text,$7::text,$8::jsonb
)`;
const SUMMARY = "SELECT * FROM public.showcase_wall_summary_v1($1::bigint,$2::text)";

const key = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
// A distinct 64-char lowercase-hex fingerprint per label. The function rejects
// anything that is not hex, so the helper must only ever emit hex.
const fp = (label) => crypto.createHash("sha256").update(String(label), "utf8").digest("hex");
const pickPort = () => 57000 + Math.floor(Math.random() * 7000);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "showcase-work-pg-"));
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

function eq(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

await engine.initialise();
await engine.start();
await engine.createDatabase("showcase_work");
const connection = { host: "localhost", port, user: "postgres", password: "postgres", database: "showcase_work" };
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

async function featuredIds(verseId = 41) {
  const res = await admin.query(
    `SELECT id FROM rora_posts
      WHERE verse_id=$1 AND metadata->'showcase'->>'kind'='work'
        AND metadata->'showcase'->>'featured'='true' ORDER BY id`,
    [String(verseId)],
  );
  return res.rows.map((r) => Number(r.id));
}

async function auditCount(workId = 100) {
  return Number((await admin.query(
    "SELECT count(*)::integer n FROM verse_audit_events WHERE entity_type='showcase_work' AND entity_id=$1",
    [String(workId)],
  )).rows[0].n);
}

const showcase = (over = {}) => JSON.stringify({
  kind: "work", title: "Original", statement: "", medium: "", year: "", series: "",
  credits: "", featured: false, displayOrder: null, publishedAt: "2026-08-01T00:00:00Z",
  resourceIds: [MATERIAL], coverResourceId: IMAGE, client: "", location: "",
  dimensions: "", processNote: "", ...over,
});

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
      verse_id bigint NOT NULL, user_id bigint NOT NULL, role text NOT NULL,
      subaccount_id bigint, status text NOT NULL
    );
    CREATE TABLE public.verse_recipe_instances (
      id uuid PRIMARY KEY, verse_id bigint NOT NULL,
      archetype_key text NOT NULL, recipe_key text NOT NULL, status text NOT NULL
    );
    CREATE UNIQUE INDEX verse_recipe_instances_active_idx ON public.verse_recipe_instances(verse_id) WHERE status='active';
    CREATE TABLE public.rora_posts (
      id bigint PRIMARY KEY, user_id bigint NOT NULL, verse_id text NOT NULL,
      text_content text, media jsonb, hashtags jsonb, visibility text NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
    CREATE INDEX rora_posts_verse_created_idx ON public.rora_posts(verse_id, created_at DESC, id DESC);
    CREATE TABLE public.verse_resources (
      id uuid PRIMARY KEY, verse_id bigint NOT NULL, status text NOT NULL,
      moderation_status text NOT NULL, resource_type text NOT NULL DEFAULT 'image'
    );
    CREATE TABLE public.verse_audit_events (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL, actor_user_id bigint, event_type text NOT NULL,
      entity_type text, entity_id text, summary text,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
    CREATE INDEX verse_audit_events_entity_idx ON public.verse_audit_events(verse_id,entity_type,entity_id,id DESC);

    -- 41 = the Showcase Verse under test (owner 7, ordinary member 8, moderator 10)
    -- 42 = a foreign Showcase Verse owned by 9
    -- 43 = a Reader Verse owned by 11 (wrong recipe)
    INSERT INTO verses VALUES (41,7,false),(42,9,false),(43,11,false);
    INSERT INTO verse_memberships(verse_id,user_id,role,subaccount_id,status) VALUES
      (41,7,'owner',70,'active'),(41,8,'member',80,'active'),(41,10,'moderator',100,'active'),
      (42,9,'owner',90,'active'),(43,11,'owner',110,'active');
    INSERT INTO verse_recipe_instances VALUES
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',41,'gallery_showcase','showcase_wall','active'),
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',42,'gallery_showcase','showcase_wall','active'),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc',43,'editorial_journal','reader','active');
    INSERT INTO verse_resources VALUES
      ('${IMAGE}',41,'active','clean','image'),
      ('${IMAGE2}',41,'active','clean','image'),
      ('${MATERIAL}',41,'active','clean','file'),
      ('${REMOVED}',41,'archived','clean','image');
  `);

  await admin.query(
    `INSERT INTO rora_posts(id,user_id,verse_id,text_content,media,hashtags,visibility,metadata,created_at,updated_at) VALUES
      (100,7,'41','','[]','[]','private',
        jsonb_build_object('rootSibling', jsonb_build_object('keep', true), 'showcase', $1::jsonb),
        '2026-08-01T00:00:00Z','2026-08-08T01:00:00.123456Z'),
      (101,7,'41','','[]','[]','public',
        jsonb_build_object('showcase', $2::jsonb),
        '2026-08-02T00:00:00Z','2026-08-08T01:00:00Z'),
      (102,7,'41','','[]','[]','followers',
        jsonb_build_object('showcase', $3::jsonb),
        '2026-08-03T00:00:00Z','2026-08-08T01:00:00Z'),
      (150,7,'41','a plain verse post','[]','[]','public','{"primaryAesthetic":null}'::jsonb,
        '2026-08-04T00:00:00Z','2026-08-08T01:00:00Z'),
      (200,9,'42','','[]','[]','public', jsonb_build_object('showcase', $4::jsonb),
        '2026-08-01T00:00:00Z','2026-08-08T01:00:00Z'),
      (300,11,'43','','[]','[]','public', jsonb_build_object('reader', '{"kind":"work"}'::jsonb),
        '2026-08-01T00:00:00Z','2026-08-08T01:00:00Z')`,
    [
      showcase({ title: "Private original", series: "Tidewrack" }),
      showcase({ title: "Public one", series: "Tidewrack", featured: true }),
      showcase({ title: "Members one", series: "Salt" }),
      showcase({ title: "Foreign" }),
    ],
  );

  const migration = fs.readFileSync(MIGRATION, "utf8");
  await admin.query(migration);

  await check("migration applies and re-applies idempotently", async () => {
    await admin.query(migration);
  });

  // ── Authority matrix ──────────────────────────────────────────────────────

  await check("ordinary active member cannot feature (fails as not_found, no leak)", async () => {
    const before = await row(100);
    const result = await call(admin, {
      actor: 8, expected: before.expected_updated_at, idempotencyKey: key(1),
      fingerprint: fp("a"), operation: "feature", patch: { featured: true },
    });
    eq(result.outcome, "not_found", "member outcome");
    eq((await row(100)).metadata.showcase.featured, false, "member could not change state");
  });

  await check("moderator role is not publication authority either", async () => {
    const before = await row(100);
    const result = await call(admin, {
      actor: 10, expected: before.expected_updated_at, idempotencyKey: key(2),
      fingerprint: fp("a"), operation: "feature", patch: { featured: true },
    });
    eq(result.outcome, "not_found", "moderator outcome");
  });

  await check("foreign Verse work id is refused without leaking existence", async () => {
    const foreign = await row(200);
    const result = await call(admin, {
      workId: 200, actor: 7, expected: foreign.expected_updated_at, idempotencyKey: key(3),
      fingerprint: fp("a"), operation: "feature", patch: { featured: true },
    });
    // Same code as a missing id: the Verse predicate shares the lookup.
    eq(result.outcome, "not_found", "foreign outcome");
    eq((await row(200)).metadata.showcase.featured, false, "foreign row untouched");
  });

  await check("a generic non-Showcase post in the same Verse is not a Work", async () => {
    const generic = await row(150);
    const result = await call(admin, {
      workId: 150, expected: generic.expected_updated_at, idempotencyKey: key(4),
      fingerprint: fp("a"), operation: "feature", patch: { featured: true },
    });
    eq(result.outcome, "not_found", "generic post outcome");
    eq((await row(150)).metadata.showcase, undefined, "generic post gained no recipe identity");
  });

  await check("a Verse running a different recipe is refused", async () => {
    const other = await row(300);
    const result = await call(admin, {
      verseId: 43, workId: 300, actor: 11, expected: other.expected_updated_at,
      idempotencyKey: key(5), fingerprint: fp("a"), operation: "feature", patch: { featured: true },
    });
    eq(result.outcome, "not_found", "wrong recipe outcome");
  });

  await check("a malformed request is rejected before anything is read", async () => {
    const before = await row(100);
    const bad = await call(admin, {
      expected: before.expected_updated_at, idempotencyKey: "not-a-uuid",
      fingerprint: fp("a"), operation: "feature", patch: { featured: true },
    });
    eq(bad.outcome, "invalid_request", "bad key outcome");
    const wrongOp = await call(admin, {
      expected: before.expected_updated_at, idempotencyKey: key(6),
      fingerprint: fp("a"), operation: "archive", patch: {},
    });
    eq(wrongOp.outcome, "invalid_request", "unsupported operation outcome");
  });

  // ── Featured singleton ────────────────────────────────────────────────────

  await check("featuring a PRIVATE work never changes its visibility (SW-R01)", async () => {
    const before = await row(100);
    eq(before.visibility, "private", "precondition");
    const result = await call(admin, {
      expected: before.expected_updated_at, idempotencyKey: key(10),
      fingerprint: fp("b"), operation: "feature", patch: { featured: true },
    });
    eq(result.outcome, "accepted", "outcome");
    const after = await row(100);
    eq(after.visibility, "private", "visibility preserved byte-for-byte");
    eq(after.metadata.showcase.featured, true, "featured applied");
    eq(after.metadata.rootSibling.keep, true, "unrelated sibling metadata preserved");
  });

  await check("promotion atomically demotes the previous lead (zero-or-one)", async () => {
    // 101 was seeded featured; 100 has just been promoted.
    eq((await featuredIds()).join(","), "100", "exactly one featured work remains");
    eq((await row(101)).metadata.showcase.featured, false, "previous lead demoted");
    eq((await row(101)).visibility, "public", "demoted work keeps its visibility");
  });

  await check("featuring a MEMBERS work replaces the lead and preserves visibility", async () => {
    const before = await row(102);
    const result = await call(admin, {
      workId: 102, expected: before.expected_updated_at, idempotencyKey: key(11),
      fingerprint: fp("c"), operation: "feature", patch: { featured: true },
    });
    eq(result.outcome, "accepted", "outcome");
    eq(result.demoted_ids.map(Number).join(","), "100", "reported the demoted work");
    eq((await featuredIds()).join(","), "102", "still exactly one lead");
    eq((await row(102)).visibility, "followers", "members visibility preserved");
  });

  await check("unfeaturing the lead leaves zero featured works", async () => {
    const before = await row(102);
    const result = await call(admin, {
      workId: 102, expected: before.expected_updated_at, idempotencyKey: key(12),
      fingerprint: fp("d"), operation: "feature", patch: { featured: false },
    });
    eq(result.outcome, "accepted", "outcome");
    eq((await featuredIds()).length, 0, "zero featured works is a valid state");
  });

  await check("unfeaturing an already-unfeatured work is safe and idempotent in effect", async () => {
    const before = await row(101);
    const result = await call(admin, {
      workId: 101, expected: before.expected_updated_at, idempotencyKey: key(13),
      fingerprint: fp("e"), operation: "feature", patch: { featured: false },
    });
    eq(result.outcome, "accepted", "outcome");
    eq((await featuredIds()).length, 0, "still zero");
  });

  await check("TWO CONCURRENT promotions leave exactly one lead, never two", async () => {
    const a = await client();
    const b = await client();
    try {
      const rowA = await row(100);
      const rowB = await row(101);
      await a.query("BEGIN");
      await b.query("BEGIN");
      // Both transactions try to become the lead at the same time. The Verse row
      // lock inside the function serializes them; the loser waits, then demotes
      // the winner rather than co-existing with it.
      const first = a.query(CALL, [41, 100, 7, rowA.expected_updated_at, key(20), fp("f"), "feature", JSON.stringify({ featured: true })]);
      await new Promise((resolve) => setTimeout(resolve, 60));
      const second = b.query(CALL, [41, 101, 7, rowB.expected_updated_at, key(21), fp("g"), "feature", JSON.stringify({ featured: true })]);
      const [resA] = (await first).rows;
      await a.query("COMMIT");
      const [resB] = (await second).rows;
      await b.query("COMMIT");
      eq(resA.outcome, "accepted", "first outcome");
      eq(resB.outcome, "accepted", "second outcome");
      const leads = await featuredIds();
      eq(leads.length, 1, `exactly one lead survived (got ${JSON.stringify(leads)})`);
      eq(leads[0], 101, "the later promotion won");
    } finally {
      await a.end();
      await b.end();
    }
  });

  // ── CAS / idempotency ─────────────────────────────────────────────────────

  await check("a stale revision is refused and changes nothing", async () => {
    const current = await row(101);
    const result = await call(admin, {
      workId: 101, expected: "2026-08-01T00:00:00Z", idempotencyKey: key(30),
      fingerprint: fp("h"), operation: "feature", patch: { featured: false },
    });
    eq(result.outcome, "stale_write", "outcome");
    eq(String(result.current_updated_at.toISOString().slice(0, 10)), current.updated_at.toISOString().slice(0, 10), "current revision returned");
    eq((await row(101)).metadata.showcase.featured, true, "no silent overwrite");
  });

  await check("an identical retry replays one durable result, not two", async () => {
    const before = await row(100);
    const auditsBefore = await auditCount(100);
    const first = await call(admin, {
      expected: before.expected_updated_at, idempotencyKey: key(31),
      fingerprint: fp("i"), operation: "feature", patch: { featured: false },
    });
    eq(first.outcome, "accepted", "first outcome");
    eq(first.replayed, false, "first is not a replay");
    const retry = await call(admin, {
      expected: before.expected_updated_at, idempotencyKey: key(31),
      fingerprint: fp("i"), operation: "feature", patch: { featured: false },
    });
    eq(retry.outcome, "accepted", "retry outcome");
    eq(retry.replayed, true, "retry is a replay");
    eq(await auditCount(100), auditsBefore + 1, "exactly one durable effect");
  });

  await check("the same key with a DIFFERENT payload is rejected", async () => {
    const before = await row(100);
    const result = await call(admin, {
      expected: before.expected_updated_at, idempotencyKey: key(31),
      fingerprint: fp("j"), operation: "feature", patch: { featured: true },
    });
    eq(result.outcome, "idempotency_mismatch", "outcome");
    eq((await row(100)).metadata.showcase.featured, false, "state unchanged");
  });

  // ── Edit ──────────────────────────────────────────────────────────────────

  await check("an edit cannot promote itself to lead or rewrite publication history", async () => {
    const before = await row(100);
    const result = await call(admin, {
      expected: before.expected_updated_at, idempotencyKey: key(40), fingerprint: fp("k"),
      operation: "edit",
      patch: {
        visibility: "private",
        showcase: JSON.parse(showcase({
          title: "Edited", featured: true, publishedAt: "1999-01-01T00:00:00Z", series: "Tidewrack",
        })),
      },
    });
    eq(result.outcome, "accepted", "outcome");
    const after = await row(100);
    eq(after.metadata.showcase.title, "Edited", "title applied");
    eq(after.metadata.showcase.featured, false, "featured is server-owned");
    eq(after.metadata.showcase.publishedAt, "2026-08-01T00:00:00Z", "publishedAt is server-owned");
    eq(after.visibility, "private", "requested visibility applied");
  });

  await check("an edit referencing a removed Resource fails closed, changing nothing", async () => {
    const before = await row(100);
    const result = await call(admin, {
      expected: before.expected_updated_at, idempotencyKey: key(41), fingerprint: fp("l"),
      operation: "edit",
      patch: {
        visibility: "private",
        showcase: JSON.parse(showcase({ title: "Should not save", resourceIds: [REMOVED] })),
      },
    });
    eq(result.outcome, "dependency_failure", "outcome");
    eq((await row(100)).metadata.showcase.title, "Edited", "no partial write");
  });

  await check("an edit whose cover Resource is not an image fails closed", async () => {
    const before = await row(100);
    const result = await call(admin, {
      expected: before.expected_updated_at, idempotencyKey: key(42), fingerprint: fp("m"),
      operation: "edit",
      patch: {
        visibility: "private",
        showcase: JSON.parse(showcase({ title: "Wrong cover", coverResourceId: MATERIAL })),
      },
    });
    eq(result.outcome, "dependency_failure", "outcome");
    eq((await row(100)).metadata.showcase.title, "Edited", "no partial write");
  });

  await check("an edit with an untitled work is refused", async () => {
    const before = await row(100);
    const result = await call(admin, {
      expected: before.expected_updated_at, idempotencyKey: key(43), fingerprint: fp("n"),
      operation: "edit",
      patch: { visibility: "private", showcase: JSON.parse(showcase({ title: "   " })) },
    });
    eq(result.outcome, "invalid_request", "outcome");
  });

  await check("a rolled-back transaction leaves no partial work or audit state", async () => {
    const db = await client();
    try {
      const before = await row(100);
      const auditsBefore = await auditCount(100);
      await db.query("BEGIN");
      const result = (await db.query(CALL, [
        41, 100, 7, before.expected_updated_at, key(44), fp("o"), "feature", JSON.stringify({ featured: true }),
      ])).rows[0];
      eq(result.outcome, "accepted", "in-transaction outcome");
      await db.query("ROLLBACK");
      eq((await row(100)).metadata.showcase.featured, false, "work state rolled back");
      eq(await auditCount(100), auditsBefore, "audit rolled back with it");
    } finally {
      await db.end();
    }
  });

  // ── Whole-Verse read aggregate ────────────────────────────────────────────

  await check("summary counts, facets and lead are viewer-scoped", async () => {
    const owner = (await admin.query(SUMMARY, [41, "owner"])).rows[0];
    const member = (await admin.query(SUMMARY, [41, "member"])).rows[0];
    const anon = (await admin.query(SUMMARY, [41, "public"])).rows[0];
    eq(owner.work_count, 3, "owner sees every work");
    eq(member.work_count, 2, "member sees public + members");
    eq(anon.work_count, 1, "public sees only public");
    // The generic post 150 is excluded from every scope.
    const anonSeries = anon.series.map((s) => s.series).join(",");
    eq(anonSeries, "Tidewrack", "public facets contain only public work series");
    eq(Number(anon.featured_work_id), 101, "public lead is the public featured work");
    eq(anon.featured_overflow, 0, "no residual overflow");
  });

  await check("counts and facets are NOT capped at one page (>48 works)", async () => {
    await admin.query(
      `INSERT INTO rora_posts(id,user_id,verse_id,text_content,media,hashtags,visibility,metadata,created_at,updated_at)
         SELECT 1000 + g, 7, '41', '', '[]'::jsonb, '[]'::jsonb, 'public',
                jsonb_build_object('showcase', jsonb_build_object(
                  'kind','work','title','Bulk ' || g, 'featured', false,
                  'series', CASE WHEN g % 2 = 0 THEN 'Bulk even' ELSE 'Bulk odd' END,
                  'publishedAt','2026-08-05T00:00:00Z','resourceIds','[]'::jsonb)),
                '2026-08-05T00:00:00Z', clock_timestamp()
           FROM generate_series(1, 60) g`,
    );
    const anon = (await admin.query(SUMMARY, [41, "public"])).rows[0];
    eq(anon.work_count, 61, "all 61 public works counted, not 48");
    const facets = Object.fromEntries(anon.series.map((s) => [s.series, s.count]));
    eq(facets["Bulk even"], 30, "even facet counted across the whole Verse");
    eq(facets["Bulk odd"], 30, "odd facet counted across the whole Verse");
    eq(Number(anon.featured_work_id), 101, "lead still resolved beyond the first page");
  });

  await check("the read aggregate performs no writes", async () => {
    const before = Number((await admin.query("SELECT count(*)::integer n FROM verse_audit_events")).rows[0].n);
    const posts = Number((await admin.query("SELECT count(*)::integer n FROM rora_posts")).rows[0].n);
    await admin.query(SUMMARY, [41, "owner"]);
    await admin.query(SUMMARY, [41, "public"]);
    eq(Number((await admin.query("SELECT count(*)::integer n FROM verse_audit_events")).rows[0].n), before, "no audit rows written");
    eq(Number((await admin.query("SELECT count(*)::integer n FROM rora_posts")).rows[0].n), posts, "no post rows written");
  });

  await check("the wall query uses the Verse+ordering index", async () => {
    const plan = (await admin.query(
      `EXPLAIN (FORMAT JSON) SELECT id FROM rora_posts
         WHERE verse_id='41' AND metadata->'showcase'->>'kind'='work' AND visibility='public'
         ORDER BY created_at DESC, id DESC LIMIT 25`,
    )).rows[0]["QUERY PLAN"];
    const text = JSON.stringify(plan);
    if (!text.includes("rora_posts_verse_created_idx")) {
      throw new Error(`expected the verse/created index in the plan, got ${text}`);
    }
  });

  await check("EXECUTE is granted to service_role only", async () => {
    const grants = (await admin.query(
      `SELECT grantee FROM information_schema.role_routine_grants
        WHERE routine_name IN ('mutate_showcase_work_v1','showcase_wall_summary_v1')
        ORDER BY grantee`,
    )).rows.map((r) => r.grantee);
    if (grants.includes("PUBLIC") || grants.includes("anon") || grants.includes("authenticated")) {
      throw new Error(`unexpected grantees: ${grants.join(",")}`);
    }
    if (!grants.includes("service_role")) throw new Error("service_role is missing EXECUTE");
  });
} finally {
  await admin.end();
  await engine.stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
}

if (failed > 0) {
  console.log(`\nShowcase work mutation PG proof — ${passed} passed, ${failed} failed`);
  for (const failure of failures) console.log(`  ✗ ${failure}`);
  process.exit(1);
}
console.log(`\nShowcase work mutation PG proof — ${passed}/${passed} passed`);
