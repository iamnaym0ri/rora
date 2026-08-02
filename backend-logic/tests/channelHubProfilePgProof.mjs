#!/usr/bin/env node
// Channel Hub profile — disposable real-PostgreSQL mutation proof.
// Boots an embedded local cluster only. Never reads or writes production.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { CHANNEL_HUB_PROFILE_READ_COLUMNS } from "../verseArch/channelHub/profile/profileReadSchema.js";

const migration = fs.readFileSync(
  new URL("../scripts/sql/2026-07-31_channel_hub_profile_mutation_authority.sql", import.meta.url),
  "utf8",
);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "channel-hub-profile-pg-"));
const port = 55000 + Math.floor(Math.random() * 8000);
const engine = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: false,
});

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

const BASE_SQL = `
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
  DO $roles$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  END $roles$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  CREATE TABLE verses (
    verse_id bigint PRIMARY KEY,
    owner_user_id bigint,
    template_key text,
    status text,
    is_predefined boolean,
    visibility text
  );
  CREATE TABLE verse_sub_accounts (
    id bigint PRIMARY KEY,
    user_id bigint NOT NULL,
    versetype text NOT NULL,
    profiledata jsonb,
    acc_settings jsonb,
    is_default boolean DEFAULT false,
    is_pinned boolean DEFAULT false,
    display_slot integer,
    deactivated_at timestamptz,
    last_active_at timestamptz,
    created_at timestamptz DEFAULT now(),
    purge_after timestamptz,
    purged_at timestamptz,
    leave_reason text,
    show_backer_badge boolean NOT NULL DEFAULT true,
    verse_id bigint
  );
  CREATE TABLE verse_memberships (
    id bigint PRIMARY KEY,
    verse_id bigint NOT NULL,
    user_id bigint NOT NULL,
    role text NOT NULL DEFAULT 'member',
    subaccount_id bigint,
    status text NOT NULL DEFAULT 'active',
    joined_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE verse_chat_presence (
    subaccount_id bigint NOT NULL,
    last_seen_at timestamptz NOT NULL
  );
  CREATE TABLE moderation_subject_state (
    subject_type text NOT NULL,
    subject_id text NOT NULL,
    visibility_state text NOT NULL DEFAULT 'visible',
    decision_state text NOT NULL DEFAULT 'clean'
  );
  CREATE TABLE verse_resources (
    id uuid PRIMARY KEY,
    verse_id bigint NOT NULL,
    resource_type text NOT NULL,
    status text NOT NULL DEFAULT 'active',
    moderation_status text NOT NULL DEFAULT 'clean',
    visibility text NOT NULL DEFAULT 'members',
    created_by_user_id bigint,
    created_by_subaccount_id bigint,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at timestamptz NOT NULL DEFAULT now(),
    archived_at timestamptz
  );
  CREATE TABLE verse_audit_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    verse_id bigint NOT NULL,
    actor_user_id bigint,
    event_type text NOT NULL,
    entity_type text,
    entity_id text,
    summary text NOT NULL,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
  );
`;

const MUTATION_SQL = `SELECT * FROM mutate_channel_hub_profile_v1(
  $1,$2,$3,$4,$5,$6,$7::jsonb,$8::text[],$9
)`;
const RID_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RID_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const RID_FOREIGN = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const RID_REMOVED = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const RID_SHARED = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

async function call(client, {
  verse = 41,
  actor = 501,
  subaccount = 7001,
  expected = 0,
  key = "profile_key_00000001",
  fingerprint = "a".repeat(64),
  next = {},
  fields = ["bio"],
  event = "channel_hub_account.updated",
} = {}) {
  return (await client.query(MUTATION_SQL, [
    verse, actor, subaccount, expected, key, fingerprint,
    JSON.stringify(next), fields, event,
  ])).rows[0];
}

async function stored(client, subaccount = 7001) {
  return (await client.query("SELECT profiledata FROM verse_sub_accounts WHERE id=$1", [subaccount])).rows[0].profiledata;
}
async function auditCount(client, subaccount = 7001) {
  return Number((await client.query(
    "SELECT count(*)::int n FROM verse_audit_events WHERE entity_id=$1",
    [String(subaccount)],
  )).rows[0].n);
}

await engine.initialise();
await engine.start();
await engine.createDatabase("channel_hub_profile_proof");
const config = { host: "localhost", port, user: "postgres", password: "postgres", database: "channel_hub_profile_proof" };
const db = new pg.Client(config);
const racerA = new pg.Client(config);
const racerB = new pg.Client(config);

try {
  await db.connect();
  await racerA.connect();
  await racerB.connect();
  await db.query(BASE_SQL);
  await db.query(migration);

  await test("migration applies cleanly and repeat-idempotently", async () => {
    await db.query(migration);
    const exists = (await db.query(
      "SELECT to_regprocedure('mutate_channel_hub_profile_v1(bigint,bigint,bigint,bigint,text,text,jsonb,text[],text)') IS NOT NULL ok",
    )).rows[0].ok;
    assert.equal(exists, true);
  });

  await test("only service_role can execute the canonical writer", async () => {
    const signature = "mutate_channel_hub_profile_v1(bigint,bigint,bigint,bigint,text,text,jsonb,text[],text)";
    const row = (await db.query(
      `SELECT has_function_privilege('anon',$1,'EXECUTE') anon,
              has_function_privilege('authenticated',$1,'EXECUTE') authd,
              has_function_privilege('service_role',$1,'EXECUTE') service`,
      [signature],
    )).rows[0];
    assert.deepEqual(row, { anon: false, authd: false, service: true });
  });

  await test("every profile read allowlist executes against the production-shaped schema", async () => {
    for (const [table, columns] of Object.entries(CHANNEL_HUB_PROFILE_READ_COLUMNS)) {
      await db.query(`SELECT ${columns.join(", ")} FROM ${table} LIMIT 0`);
    }
  });

  await test("the disposable schema reproduces the removed-column failure as a negative control", async () => {
    await assert.rejects(
      db.query("SELECT status, moderation_state FROM verse_sub_accounts LIMIT 0"),
      (error) => error?.code === "42703",
    );
    await assert.rejects(
      db.query("SELECT metadata FROM verse_memberships LIMIT 0"),
      (error) => error?.code === "42703",
    );
  });

  await db.query(`
    INSERT INTO verse_sub_accounts(id,user_id,versetype,verse_id,profiledata) VALUES
      (7001,501,'self_verse',41,'{"legacy":{"keep":true}}'),
      (7002,501,'self_verse',42,'{}'),
      (7003,502,'self_verse',41,'{}'),
      (7004,503,'self_verse',41,'{}');
    INSERT INTO verse_resources(
      id,verse_id,resource_type,status,moderation_status,visibility,
      created_by_user_id,created_by_subaccount_id,metadata
    ) VALUES
      ('${RID_A}',41,'image','active','clean','members',501,7001,'{"authority":"channel_hub.profile","bindingStatus":"staged"}'),
      ('${RID_B}',41,'image','active','clean','members',501,7001,'{"authority":"channel_hub.profile","bindingStatus":"staged"}'),
      ('${RID_FOREIGN}',42,'image','active','clean','members',501,7002,'{"authority":"channel_hub.profile","bindingStatus":"staged"}'),
      ('${RID_REMOVED}',41,'image','active','removed','members',501,7001,'{"authority":"channel_hub.profile","bindingStatus":"staged"}'),
      ('${RID_SHARED}',41,'image','active','clean','members',503,7004,'{"authority":"channel_hub.profile","bindingStatus":"staged"}');
  `);

  const firstNext = { displayName: "Rhea", name: "Rhea", bio: "first", legacy: { keep: true } };
  const firstArgs = {
    expected: 0,
    key: "profile_key_00000001",
    fingerprint: "1".repeat(64),
    next: firstNext,
  };
  await test("first write handles absent metadata and preserves unknown keys", async () => {
    const row = await call(db, firstArgs);
    assert.equal(row.outcome, "accepted");
    assert.equal(row.replayed, false);
    assert.equal(Number(row.revision), 1);
    const doc = await stored(db);
    assert.equal(doc.bio, "first");
    assert.deepEqual(doc.legacy, { keep: true });
    assert.equal(doc.chProfile.revision, 1);
    assert.equal(doc.chProfile.writeReceipts.length, 1);
    assert.equal(await auditCount(db), 1);
  });

  const secondArgs = {
    expected: 1,
    key: "profile_key_00000002",
    fingerprint: "2".repeat(64),
    next: { ...firstNext, bio: "second" },
  };
  await test("second write increments once with one audit", async () => {
    const row = await call(db, secondArgs);
    assert.equal(Number(row.revision), 2);
    assert.equal((await stored(db)).bio, "second");
    assert.equal(await auditCount(db), 2);
  });

  await test("stale revision loses without mutation", async () => {
    const before = await stored(db);
    const row = await call(db, {
      expected: 1,
      key: "profile_key_stale_01",
      fingerprint: "3".repeat(64),
      next: { ...before, bio: "stale" },
    });
    assert.equal(row.outcome, "revision_conflict");
    assert.equal(Number(row.current_revision), 2);
    assert.deepEqual(await stored(db), before);
    assert.equal(await auditCount(db), 2);
  });

  await test("older lost-response retry replays original result after a later write", async () => {
    const row = await call(db, firstArgs);
    assert.equal(row.outcome, "accepted");
    assert.equal(row.replayed, true);
    assert.equal(Number(row.revision), 1);
    assert.equal(row.profiledata.bio, "first");
    assert.equal((await stored(db)).bio, "second", "replay must not overwrite newer truth");
    assert.equal(await auditCount(db), 2);
  });

  await test("same key with a different fingerprint is rejected before stale", async () => {
    const row = await call(db, { ...firstArgs, fingerprint: "f".repeat(64), next: { ...firstNext, bio: "edited" } });
    assert.equal(row.outcome, "idempotency_mismatch");
    assert.equal((await stored(db)).bio, "second");
    assert.equal(await auditCount(db), 2);
  });

  await test("Resource descriptor bind, replace, and removal share the transaction", async () => {
    let doc = await stored(db);
    const bound = await call(db, {
      expected: 2, key: "profile_media_bind_01", fingerprint: "4".repeat(64),
      fields: ["pfp"], event: "channel_hub_account.media_updated",
      next: { ...doc, pfp: { resourceId: RID_A, renditionKey: "avatar.sq", focalPoint: { x: 0.5, y: 0.5 } } },
    });
    assert.equal(bound.outcome, "accepted");
    assert.equal((await db.query("SELECT metadata->>'bindingStatus' status FROM verse_resources WHERE id=$1", [RID_A])).rows[0].status, "bound");

    doc = await stored(db);
    const replaced = await call(db, {
      expected: 3, key: "profile_media_swap_01", fingerprint: "5".repeat(64),
      fields: ["pfp"], event: "channel_hub_account.media_updated",
      next: { ...doc, pfp: { resourceId: RID_B, renditionKey: "avatar.sq" } },
    });
    assert.equal(replaced.outcome, "accepted");
    const states = (await db.query("SELECT id,status,metadata->>'bindingStatus' binding FROM verse_resources WHERE id=ANY($1) ORDER BY id", [[RID_A, RID_B]])).rows;
    assert.deepEqual(states.map((row) => [row.id, row.status, row.binding]), [
      [RID_A, "archived", "replaced"], [RID_B, "active", "bound"],
    ]);

    doc = await stored(db);
    const removed = await call(db, {
      expected: 4, key: "profile_media_drop_01", fingerprint: "6".repeat(64),
      fields: ["pfp"], event: "channel_hub_account.media_updated",
      next: { ...doc, pfp: null },
    });
    assert.equal(removed.outcome, "accepted");
    assert.equal((await stored(db)).pfp, null);
    assert.equal((await db.query("SELECT status FROM verse_resources WHERE id=$1", [RID_B])).rows[0].status, "archived");
  });

  await test("cross-Verse and moderated Resource descriptors fail closed", async () => {
    const before = await stored(db);
    const audits = await auditCount(db);
    for (const resourceId of [RID_FOREIGN, RID_REMOVED]) {
      const row = await call(db, {
        expected: 5,
        key: `resource_reject_${resourceId[0]}_01`,
        fingerprint: resourceId[0].repeat(64),
        fields: ["pfp"],
        next: { ...before, pfp: { resourceId, renditionKey: "avatar.sq" } },
      });
      assert.equal(row.outcome, "resource_rejected");
    }
    assert.deepEqual(await stored(db), before);
    assert.equal(await auditCount(db), audits);
  });

  await test("one Resource referenced by avatar and banner retains exact live slots", async () => {
    const both = {
      pfp: { resourceId: RID_SHARED, renditionKey: "avatar.sq" },
      banner: { resourceId: RID_SHARED, renditionKey: "banner.wide" },
    };
    let row = await call(db, {
      actor: 503, subaccount: 7004, expected: 0,
      key: "profile_shared_bind_01", fingerprint: "c".repeat(64),
      fields: ["pfp", "banner"], next: both,
    });
    assert.equal(row.outcome, "accepted");
    let resource = (await db.query("SELECT status,metadata FROM verse_resources WHERE id=$1", [RID_SHARED])).rows[0];
    assert.deepEqual(resource.metadata.boundSlots, ["avatar", "banner"]);

    row = await call(db, {
      actor: 503, subaccount: 7004, expected: 1,
      key: "profile_shared_avatar_remove_01", fingerprint: "d".repeat(64),
      fields: ["pfp"], next: { ...both, pfp: null },
    });
    assert.equal(row.outcome, "accepted");
    resource = (await db.query("SELECT status,metadata FROM verse_resources WHERE id=$1", [RID_SHARED])).rows[0];
    assert.equal(resource.status, "active");
    assert.deepEqual(resource.metadata.boundSlots, ["banner"]);

    row = await call(db, {
      actor: 503, subaccount: 7004, expected: 2,
      key: "profile_shared_banner_remove_01", fingerprint: "e".repeat(64),
      fields: ["banner"], next: { ...both, pfp: null, banner: null },
    });
    assert.equal(row.outcome, "accepted");
    resource = (await db.query("SELECT status,metadata FROM verse_resources WHERE id=$1", [RID_SHARED])).rows[0];
    assert.equal(resource.status, "archived");
    assert.equal(resource.metadata.bindingStatus, "replaced");
  });

  await test("parallel distinct saves from one revision produce exactly one winner", async () => {
    const before = await stored(db);
    const results = await Promise.all([
      call(racerA, { expected: 5, key: "parallel_profile_a1", fingerprint: "7".repeat(64), next: { ...before, bio: "racer A" } }),
      call(racerB, { expected: 5, key: "parallel_profile_b1", fingerprint: "8".repeat(64), next: { ...before, bio: "racer B" } }),
    ]);
    assert.equal(results.filter((row) => row.outcome === "accepted").length, 1);
    assert.equal(results.filter((row) => row.outcome === "revision_conflict").length, 1);
    assert.equal((await stored(db)).chProfile.revision, 6);
  });

  await test("parallel identical retry writes and audits once", async () => {
    const next = { bio: "Verse B" };
    const args = {
      verse: 42, subaccount: 7002, expected: 0,
      key: "parallel_same_key_01", fingerprint: "9".repeat(64), next,
    };
    const rows = await Promise.all([call(racerA, args), call(racerB, args)]);
    assert.equal(rows.filter((row) => row.replayed === false).length, 1);
    assert.equal(rows.filter((row) => row.replayed === true).length, 1);
    assert.equal(await auditCount(db, 7002), 1);
  });

  await test("actor + Verse scope allows the same key independently", async () => {
    const row = await call(db, {
      actor: 502, subaccount: 7003, expected: 0,
      key: "profile_key_00000001", fingerprint: "a".repeat(64), next: { bio: "other actor" },
    });
    assert.equal(row.outcome, "accepted");
    assert.equal(row.replayed, false);
  });

  await test("audit failure rolls back profile and Resource lifecycle", async () => {
    await db.query(`
      CREATE OR REPLACE FUNCTION reject_profile_audit_probe() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.metadata->>'idempotencyKey' = 'force_rollback_0001' THEN
          RAISE EXCEPTION 'forced audit rollback';
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER reject_profile_audit_probe BEFORE INSERT ON verse_audit_events
      FOR EACH ROW EXECUTE FUNCTION reject_profile_audit_probe();
    `);
    const before = await stored(db);
    const audits = await auditCount(db);
    await assert.rejects(call(db, {
      expected: 6, key: "force_rollback_0001", fingerprint: "b".repeat(64), next: { ...before, bio: "must roll back" },
    }));
    assert.deepEqual(await stored(db), before);
    assert.equal(await auditCount(db), audits);
  });

  await test("bounded receipt retention never exceeds sixteen", async () => {
    let doc = await stored(db);
    let revision = Number(doc.chProfile.revision);
    for (let index = 0; index < 20; index += 1) {
      const row = await call(db, {
        expected: revision,
        key: `retention_key_${String(index).padStart(4, "0")}`,
        fingerprint: index.toString(16).padStart(64, "0"),
        next: { ...doc, bio: `retained ${index}` },
      });
      assert.equal(row.outcome, "accepted");
      revision = Number(row.revision);
      doc = row.profiledata;
    }
    assert.equal((await stored(db)).chProfile.writeReceipts.length, 16);
  });

  await test("actual row-lock query plan uses the subaccount primary key", async () => {
    await db.query(`
      INSERT INTO verse_sub_accounts(id,user_id,versetype,verse_id,profiledata)
      SELECT 100000 + n, 900000 + n, 'self_verse', 9000 + n, '{}'::jsonb
        FROM generate_series(1,5000) n
      ON CONFLICT DO NOTHING
    `);
    const plan = (await db.query(`
      EXPLAIN (ANALYZE, FORMAT JSON)
      SELECT * FROM verse_sub_accounts
       WHERE id=7001 AND verse_id=41 AND user_id=501
       FOR UPDATE
    `)).rows[0]["QUERY PLAN"];
    assert.match(JSON.stringify(plan), /Index Scan/);
    assert.match(JSON.stringify(plan), /verse_sub_accounts_pkey/);
  });
} finally {
  await Promise.allSettled([db.end(), racerA.end(), racerB.end()]);
  await engine.stop().catch(() => {});
  fs.rmSync(dataDir, { recursive: true, force: true });
}

process.stdout.write(`\n${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`Failures:\n  - ${failures.join("\n  - ")}\n`);
  process.exit(1);
}
