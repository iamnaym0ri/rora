import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const IDENTITY_MIGRATION = new URL(
  "../scripts/sql/2026-08-06_self_verse_membership_identity_authority.sql",
  import.meta.url,
);
const DISCUSSION_MIGRATION = new URL(
  "../scripts/sql/2026-08-06_reader_discussion_authority.sql",
  import.meta.url,
);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "reader-participation-pg-"));
const port = 57000 + Math.floor(Math.random() * 7000);
const engine = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: false,
});
const connection = {
  host: "localhost",
  port,
  user: "postgres",
  password: "postgres",
  database: "reader_participation",
};
let passed = 0;
let failed = 0;

async function check(name, run) {
  try {
    await run();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

await engine.initialise();
await engine.start();
await engine.createDatabase(connection.database);
const admin = new pg.Client(connection);
await admin.connect();

async function openClient() {
  const client = new pg.Client(connection);
  await client.connect();
  return client;
}

async function ensure(client, userId, verseId, role = "member", profile = {}) {
  return (await client.query(
    "SELECT * FROM ensure_self_verse_identity_v1($1,$2,$3,$4::jsonb,$5::jsonb,$6)",
    [userId, verseId, "reader", JSON.stringify(profile), "{}", role],
  )).rows[0];
}

async function createComment(client, {
  verseId = 41,
  workId = 100,
  actor = 8,
  text = "A response",
  parentId = null,
} = {}) {
  return (await client.query(
    "SELECT * FROM create_reader_comment_v1($1,$2,$3,$4,$5)",
    [verseId, workId, actor, text, parentId],
  )).rows[0];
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
      is_predefined boolean NOT NULL DEFAULT false,
      template_key text NOT NULL
    );
    CREATE TABLE public.verse_sub_accounts (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id bigint NOT NULL,
      versetype text NOT NULL,
      verse_id bigint,
      profiledata jsonb NOT NULL DEFAULT '{}'::jsonb,
      acc_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
      deactivated_at timestamptz,
      purge_after timestamptz,
      purged_at timestamptz,
      leave_reason text,
      last_active_at timestamptz
    );
    CREATE UNIQUE INDEX verse_sub_accounts_self_verse_unique
      ON public.verse_sub_accounts(user_id,verse_id) WHERE verse_id IS NOT NULL;
    CREATE TABLE public.verse_memberships (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL,
      user_id bigint NOT NULL,
      role text NOT NULL,
      subaccount_id bigint REFERENCES public.verse_sub_accounts(id),
      status text NOT NULL,
      joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      UNIQUE(verse_id,user_id)
    );
    CREATE TABLE public.rora_posts (
      id bigint PRIMARY KEY,
      user_id bigint NOT NULL,
      verse_id text NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      comment_count integer NOT NULL DEFAULT 0
    );
    CREATE TABLE public.rora_comments (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      post_id bigint NOT NULL REFERENCES public.rora_posts(id),
      parent_comment_id bigint REFERENCES public.rora_comments(id),
      user_id bigint NOT NULL,
      text text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      verse_subaccount_id bigint REFERENCES public.verse_sub_accounts(id)
    );

    INSERT INTO public.verses VALUES
      (41,7,false,'reader'),
      (42,9,false,'reader'),
      (43,10,true,'reader'),
      (44,11,false,'hearth');
  `);

  const identitySql = fs.readFileSync(IDENTITY_MIGRATION, "utf8");
  await admin.query(identitySql);

  await check("identity migration applies and re-applies idempotently", async () => {
    await admin.query(identitySql);
    const columns = (await admin.query(`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema='public' AND table_name='verse_memberships'
    `)).rows.map((row) => row.column_name);
    assert.ok(columns.includes("metadata"));
  });

  await check("create links exactly one active subaccount and membership", async () => {
    const account = await ensure(admin, 7, 41, "owner", { displayName: "Owner" });
    const membership = (await admin.query(
      "SELECT * FROM verse_memberships WHERE verse_id=41 AND user_id=7",
    )).rows[0];
    assert.equal(membership.status, "active");
    assert.equal(Number(membership.subaccount_id), Number(account.id));
    assert.equal(account.deactivated_at, null);
    assert.equal(Number((await admin.query(
      "SELECT count(*) n FROM verse_sub_accounts WHERE verse_id=41 AND user_id=7",
    )).rows[0].n), 1);
  });

  await check("replay is idempotent and preserves existing profile content", async () => {
    const first = await ensure(admin, 8, 41, "cohost", { displayName: "First" });
    const replay = await ensure(admin, 8, 41, "cohost", { displayName: "Replacement" });
    assert.equal(replay.id, first.id);
    assert.equal(replay.profiledata.displayName, "First");
    assert.equal(Number((await admin.query(
      "SELECT count(*) n FROM verse_memberships WHERE verse_id=41 AND user_id=8",
    )).rows[0].n), 1);
  });

  await check("concurrent first joins converge on one coordinate", async () => {
    const left = await openClient();
    const right = await openClient();
    try {
      const rows = await Promise.all([
        ensure(left, 12, 41),
        ensure(right, 12, 41),
      ]);
      assert.equal(rows[0].id, rows[1].id);
      assert.equal(Number((await admin.query(
        "SELECT count(*) n FROM verse_sub_accounts WHERE verse_id=41 AND user_id=12",
      )).rows[0].n), 1);
    } finally {
      await left.end();
      await right.end();
    }
  });

  await check("leave and reactivation move both lifecycle halves", async () => {
    const original = await ensure(admin, 13, 41);
    await admin.query(
      "SELECT * FROM deactivate_self_verse_identity_v1(13,41,'member leave')",
    );
    let membership = (await admin.query(
      "SELECT * FROM verse_memberships WHERE verse_id=41 AND user_id=13",
    )).rows[0];
    let account = (await admin.query(
      "SELECT * FROM verse_sub_accounts WHERE id=$1",
      [original.id],
    )).rows[0];
    assert.equal(membership.status, "inactive");
    assert.ok(account.deactivated_at);
    assert.ok(account.purge_after);
    account = await ensure(admin, 13, 41);
    membership = (await admin.query(
      "SELECT * FROM verse_memberships WHERE verse_id=41 AND user_id=13",
    )).rows[0];
    assert.equal(account.id, original.id);
    assert.equal(account.deactivated_at, null);
    assert.equal(membership.status, "active");
  });

  await check("moderation status is mirrored and banned replay is refused", async () => {
    const account = await ensure(admin, 14, 41);
    const membership = (await admin.query(
      "SELECT * FROM verse_memberships WHERE verse_id=41 AND user_id=14",
    )).rows[0];
    const banned = (await admin.query(
      "SELECT * FROM mutate_self_verse_membership_v1($1,'member','banned','{}')",
      [membership.id],
    )).rows[0];
    assert.equal(banned.status, "banned");
    assert.ok((await admin.query(
      "SELECT deactivated_at FROM verse_sub_accounts WHERE id=$1",
      [account.id],
    )).rows[0].deactivated_at);
    await assert.rejects(() => ensure(admin, 14, 41), /membership is banned/);
    const active = (await admin.query(
      "SELECT * FROM mutate_self_verse_membership_v1($1,'member','active','{}')",
      [membership.id],
    )).rows[0];
    assert.equal(active.status, "active");
  });

  await check("foreign template and predefined Verse requests fail closed", async () => {
    await assert.rejects(() => ensure(admin, 15, 44), /self verse not found/);
    await assert.rejects(() => ensure(admin, 15, 43), /self verse not found/);
  });

  await check("identity lifecycle functions are service-role only", async () => {
    const grants = (await admin.query(`SELECT
      has_function_privilege('service_role','ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text)','EXECUTE') service,
      has_function_privilege('anon','ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text)','EXECUTE') anon,
      has_function_privilege('authenticated','ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text)','EXECUTE') authenticated
    `)).rows[0];
    assert.deepEqual(grants, { service: true, anon: false, authenticated: false });
  });

  await ensure(admin, 9, 42, "owner");
  await admin.query(`
    INSERT INTO public.rora_posts(id,user_id,verse_id,metadata) VALUES
      (100,7,'41','{"reader":{"kind":"work","discussionEnabled":true},"allowComments":true}'),
      (101,7,'41','{"reader":{"kind":"work","discussionEnabled":false},"allowComments":false}'),
      (102,7,'41','{"reader":{"kind":"work","discussionEnabled":true,"archivedAt":"2026-08-06T00:00:00Z"},"allowComments":true}'),
      (200,9,'42','{"reader":{"kind":"work","discussionEnabled":true},"allowComments":true}');
  `);
  const discussionSql = fs.readFileSync(DISCUSSION_MIGRATION, "utf8");
  await admin.query(discussionSql);

  await check("discussion migration applies and re-applies idempotently", async () => {
    await admin.query(discussionSql);
    const functions = (await admin.query(`
      SELECT proname FROM pg_proc
       WHERE proname IN ('create_reader_comment_v1','reader_discussion_previews_v1')
    `)).rows.map((row) => row.proname).sort();
    assert.deepEqual(functions, ["create_reader_comment_v1", "reader_discussion_previews_v1"]);
  });

  let root;
  let reply;
  await check("active member comments with server-bound subaccount identity", async () => {
    root = await createComment(admin);
    assert.equal(Number(root.post_id), 100);
    assert.equal(Number(root.user_id), 8);
    assert.ok(root.verse_subaccount_id);
    assert.equal((await admin.query("SELECT comment_count FROM rora_posts WHERE id=100")).rows[0].comment_count, 1);
  });

  await check("one reply level is allowed and a nested reply is refused", async () => {
    reply = await createComment(admin, { parentId: root.id, text: "A reply" });
    assert.equal(Number(reply.parent_comment_id), Number(root.id));
    await assert.rejects(
      () => createComment(admin, { parentId: reply.id, text: "Too deep" }),
      /invalid Reader reply target/,
    );
  });

  await check("disabled, archived, foreign and nonmember comments fail closed", async () => {
    await assert.rejects(() => createComment(admin, { workId: 101 }), /discussion not found/);
    await assert.rejects(() => createComment(admin, { workId: 102 }), /discussion not found/);
    await assert.rejects(() => createComment(admin, { workId: 200 }), /discussion not found/);
    await assert.rejects(() => createComment(admin, { actor: 99 }), /work not found/);
  });

  await check("a reply parent must belong to the exact work", async () => {
    const foreignRoot = await createComment(admin, { verseId: 42, workId: 200, actor: 9 });
    await assert.rejects(
      () => createComment(admin, { parentId: foreignRoot.id }),
      /invalid Reader reply target/,
    );
  });

  await check("archive previews batch ids and cap comment payloads", async () => {
    await createComment(admin, { text: "A second root" });
    await createComment(admin, { text: "A third root" });
    const previews = (await admin.query(
      "SELECT * FROM reader_discussion_previews_v1(41,ARRAY[100,101,200]::bigint[])",
    )).rows;
    assert.deepEqual(previews.map((row) => Number(row.post_id)).sort(), [100, 101]);
    const enabled = previews.find((row) => Number(row.post_id) === 100);
    assert.equal(Number(enabled.total_count), 4);
    assert.equal(enabled.comments.length, 2);
  });

  await check("discussion functions are service-role only", async () => {
    const grants = (await admin.query(`SELECT
      has_function_privilege('service_role','create_reader_comment_v1(bigint,bigint,bigint,text,bigint)','EXECUTE') service,
      has_function_privilege('anon','create_reader_comment_v1(bigint,bigint,bigint,text,bigint)','EXECUTE') anon,
      has_function_privilege('authenticated','create_reader_comment_v1(bigint,bigint,bigint,text,bigint)','EXECUTE') authenticated
    `)).rows[0];
    assert.deepEqual(grants, { service: true, anon: false, authenticated: false });
  });
} finally {
  await admin.end().catch(() => {});
  await engine.stop().catch(() => {});
}

process.stdout.write(`Reader participation PostgreSQL proof — ${passed}/${passed + failed} passed\n`);
if (failed) process.exit(1);
