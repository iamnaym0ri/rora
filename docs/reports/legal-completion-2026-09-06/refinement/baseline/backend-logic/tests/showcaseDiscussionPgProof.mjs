// Showcase discussion authority — disposable PostgreSQL proof.
//
// Applies `2026-08-10_showcase_discussion_authority.sql` to a throwaway embedded
// cluster and proves the adversarial matrix the owner brief requires:
// unauthenticated/nonmember writes denied, cross-Verse targets denied, hidden or
// private Work threads denied, spoofed identity ignored, nesting bounded,
// oversized text rejected, and the canonical comment count kept exact.
//
// It NEVER touches a shared database. The migration remains unapplied in
// production; this file is the evidence that it is correct when it is applied.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const MIGRATION = new URL("../scripts/sql/2026-08-10_showcase_discussion_authority.sql", import.meta.url);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "showcase-discussion-pg-"));
const port = 58000 + Math.floor(Math.random() * 6000);
const engine = new EmbeddedPostgres({
  databaseDir: dataDir, user: "postgres", password: "postgres", port, persistent: false,
});
const connection = {
  host: "localhost", port, user: "postgres", password: "postgres", database: "showcase_discussion",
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

async function rejects(promise, fragment) {
  try {
    await promise;
  } catch (error) {
    assert.match(String(error?.message || ""), fragment);
    return;
  }
  throw new Error(`expected rejection matching ${fragment}`);
}

await engine.initialise();
await engine.start();
await engine.createDatabase(connection.database);
const admin = new pg.Client(connection);
await admin.connect();

function comment(client, { verseId = 41, workId = 100, actor = 8, text = "A response", parentId = null } = {}) {
  return client.query("SELECT * FROM create_showcase_comment_v1($1,$2,$3,$4,$5)",
    [verseId, workId, actor, text, parentId]);
}

try {
  // A faithful minimal slice of the real schema: the same column names and types
  // the production function depends on, and nothing it does not read.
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
    CREATE TABLE public.verse_recipe_instances (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL,
      archetype_key text NOT NULL,
      recipe_key text NOT NULL,
      status text NOT NULL
    );
    CREATE TABLE public.verse_sub_accounts (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id bigint NOT NULL,
      versetype text NOT NULL,
      verse_id bigint,
      profiledata jsonb NOT NULL DEFAULT '{}'::jsonb,
      deactivated_at timestamptz,
      purged_at timestamptz
    );
    CREATE TABLE public.verse_memberships (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL,
      user_id bigint NOT NULL,
      role text NOT NULL,
      subaccount_id bigint REFERENCES public.verse_sub_accounts(id),
      status text NOT NULL,
      UNIQUE(verse_id,user_id)
    );
    CREATE TABLE public.rora_posts (
      id bigint PRIMARY KEY,
      user_id bigint NOT NULL,
      verse_id text NOT NULL,
      visibility text NOT NULL DEFAULT 'public',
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
      (41,7,false,'aesthetic_club'),
      (42,9,false,'aesthetic_club'),
      (43,10,false,'aesthetic_club');
    INSERT INTO public.verse_recipe_instances(verse_id,archetype_key,recipe_key,status) VALUES
      (41,'gallery_showcase','showcase_wall','active'),
      (42,'gallery_showcase','showcase_wall','active'),
      (43,'editorial_journal','reader','active');

    -- owner(7) and member(8) in verse 41; stranger(9) owns verse 42; 12 has no seat.
    INSERT INTO public.verse_sub_accounts(user_id,versetype,verse_id,profiledata) VALUES
      (7,'self_verse',41,'{"displayName":"Owner"}'),
      (8,'self_verse',41,'{"displayName":"Member"}'),
      (9,'self_verse',42,'{"displayName":"Stranger"}'),
      (11,'self_verse',41,'{"displayName":"Departed"}');
    INSERT INTO public.verse_memberships(verse_id,user_id,role,subaccount_id,status) VALUES
      (41,7,'owner',1,'active'),
      (41,8,'member',2,'active'),
      (42,9,'owner',3,'active'),
      (41,11,'member',4,'removed');

    INSERT INTO public.rora_posts(id,user_id,verse_id,visibility,metadata) VALUES
      (100,7,'41','public','{"showcase":{"kind":"work","title":"Public work"}}'),
      (101,7,'41','members','{"showcase":{"kind":"work","title":"Members work"}}'),
      (102,7,'41','private','{"showcase":{"kind":"work","title":"Private work"}}'),
      (103,7,'41','public','{"reader":{"kind":"work"}}'),
      (200,9,'42','public','{"showcase":{"kind":"work","title":"Other verse"}}'),
      (300,10,'43','public','{"showcase":{"kind":"work","title":"Wrong recipe"}}');
  `);

  const sql = fs.readFileSync(MIGRATION, "utf8");
  await admin.query(sql);

  await check("migration applies and re-applies idempotently", async () => {
    await admin.query(sql);
    const rows = (await admin.query(`
      SELECT proname FROM pg_proc WHERE proname = 'create_showcase_comment_v1'
    `)).rows;
    assert.equal(rows.length, 1);
  });

  await check("it is granted to service_role only — never anon or authenticated", async () => {
    const acl = (await admin.query(`
      SELECT proacl::text FROM pg_proc WHERE proname='create_showcase_comment_v1'
    `)).rows[0].proacl;
    assert.ok(acl.includes("service_role=X"), acl);
    assert.ok(!/(^|,)=X/.test(acl), `PUBLIC must not hold EXECUTE: ${acl}`);
    assert.ok(!acl.includes("anon=X"), acl);
    assert.ok(!acl.includes("authenticated=X"), acl);
  });

  await check("an active member may comment on a public work and the count moves", async () => {
    const row = (await comment(admin, { actor: 8, text: "A calm response" })).rows[0];
    assert.equal(row.post_id, "100");
    assert.equal(row.user_id, "8");
    // identity is DERIVED from the membership, never taken from the caller
    assert.equal(Number(row.verse_subaccount_id), 2);
    assert.equal(row.text, "A calm response");
    const count = (await admin.query("SELECT comment_count FROM rora_posts WHERE id=100")).rows[0].comment_count;
    assert.equal(Number(count), 1);
  });

  await check("the owner may comment on their own private work", async () => {
    const row = (await comment(admin, { actor: 7, workId: 102, text: "Note to self" })).rows[0];
    assert.equal(row.post_id, "102");
    assert.equal(Number(row.verse_subaccount_id), 1);
  });

  await check("a member may comment on a members-visibility work", async () => {
    const row = (await comment(admin, { actor: 8, workId: 101, text: "Members only" })).rows[0];
    assert.equal(row.post_id, "101");
  });

  await check("a member may NOT comment on a private work", async () => {
    await rejects(comment(admin, { actor: 8, workId: 102, text: "Peeking" }), /not found/i);
  });

  await check("a non-member is denied and cannot distinguish that from a missing work", async () => {
    await rejects(comment(admin, { actor: 12, text: "No seat" }), /not found/i);
  });

  await check("a removed membership is denied", async () => {
    await rejects(comment(admin, { actor: 11, text: "I left" }), /not found/i);
  });

  await check("a cross-Verse target is denied", async () => {
    // user 9 is an active owner in verse 42, but names verse 41's coordinates
    await rejects(comment(admin, { verseId: 41, workId: 200, actor: 9 }), /not found/i);
    await rejects(comment(admin, { verseId: 42, workId: 100, actor: 9 }), /not found/i);
  });

  await check("a non-Showcase post in the same Verse is not a discussion target", async () => {
    await rejects(comment(admin, { workId: 103, actor: 8 }), /not found/i);
  });

  await check("a Verse whose active recipe is not Showcase is denied", async () => {
    await rejects(comment(admin, { verseId: 43, workId: 300, actor: 8 }), /not found/i);
  });

  await check("a deactivated subaccount cannot write", async () => {
    await admin.query("UPDATE verse_sub_accounts SET deactivated_at = now() WHERE id = 2");
    await rejects(comment(admin, { actor: 8, text: "Still here?" }), /not found/i);
    await admin.query("UPDATE verse_sub_accounts SET deactivated_at = NULL WHERE id = 2");
  });

  await check("replies are bounded to one level and never inflate the root count", async () => {
    const root = (await comment(admin, { actor: 8, text: "Root" })).rows[0];
    const before = Number((await admin.query("SELECT comment_count FROM rora_posts WHERE id=100")).rows[0].comment_count);
    const reply = (await comment(admin, { actor: 7, text: "Reply", parentId: Number(root.id) })).rows[0];
    assert.equal(Number(reply.parent_comment_id), Number(root.id));
    const after = Number((await admin.query("SELECT comment_count FROM rora_posts WHERE id=100")).rows[0].comment_count);
    assert.equal(after, before, "a reply must not increment the root comment count");
    await rejects(
      comment(admin, { actor: 8, text: "Reply to a reply", parentId: Number(reply.id) }),
      /invalid Showcase reply target/,
    );
  });

  await check("a reply may not adopt a parent from another work", async () => {
    const foreign = (await comment(admin, { actor: 7, workId: 102, text: "Elsewhere" })).rows[0];
    await rejects(
      comment(admin, { actor: 8, workId: 100, text: "Cross parent", parentId: Number(foreign.id) }),
      /invalid Showcase reply target/,
    );
  });

  await check("empty, whitespace-only and oversized text are rejected", async () => {
    for (const [label, text] of [["empty", ""], ["whitespace", "   \n  "], ["oversized", "x".repeat(2001)]]) {
      try {
        await comment(admin, { actor: 8, text });
        throw new Error(`${label} text was accepted`);
      } catch (error) {
        assert.match(String(error?.message || ""), /invalid Showcase comment/, `${label}: ${error?.message}`);
      }
    }
  });

  await check("text is trimmed but otherwise stored verbatim — no markup contract", async () => {
    const row = (await comment(admin, { actor: 8, text: "  <b>not markup</b>  " })).rows[0];
    assert.equal(row.text, "<b>not markup</b>");
  });

  await check("negative and absurd identifiers are rejected before any lookup", async () => {
    await rejects(comment(admin, { verseId: -1 }), /invalid Showcase comment/);
    await rejects(comment(admin, { workId: 0 }), /invalid Showcase comment/);
    await rejects(comment(admin, { actor: -5 }), /invalid Showcase comment/);
  });

  await check("a visibility downgrade immediately closes the thread to members", async () => {
    await admin.query("UPDATE rora_posts SET visibility='private' WHERE id=101");
    await rejects(comment(admin, { actor: 8, workId: 101, text: "After downgrade" }), /not found/i);
    // the owner still reaches it
    const row = (await comment(admin, { actor: 7, workId: 101, text: "Owner still" })).rows[0];
    assert.equal(row.post_id, "101");
  });
} finally {
  await admin.end().catch(() => {});
  await engine.stop().catch(() => {});
  fs.rmSync(dataDir, { recursive: true, force: true });
}

process.stdout.write(`\nShowcase discussion authority pg proof — ${passed}/${passed + failed} passed\n`);
if (failed > 0) process.exitCode = 1;
