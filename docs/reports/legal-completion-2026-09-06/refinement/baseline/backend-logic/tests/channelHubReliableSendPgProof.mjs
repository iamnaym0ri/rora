#!/usr/bin/env node
// Phase 4A-R4A — disposable real-PostgreSQL reliable-send proof.
// Boots a local embedded cluster only. Never reads or writes production.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const migration = fs.readFileSync(
  new URL("../scripts/sql/2026-07-22_variant_layer_phase4a_r4a_reliable_channel_hub_send.sql", import.meta.url),
  "utf8",
);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "channel-hub-r4a-pg-"));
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
function check(name, condition) {
  if (condition) passed += 1;
  else failures.push(name);
}
async function expectCode(name, promise, code) {
  try { await promise; failures.push(`${name}: no error`); }
  catch (error) { check(`${name}: expected ${code}, got ${error.code}`, error.code === code); }
}

const BASE_SQL = `
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
  DO $roles$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
  END $roles$;
  CREATE TABLE verses (
    verse_id bigint PRIMARY KEY,
    owner_user_id bigint,
    template_key text NOT NULL,
    status text NOT NULL,
    is_predefined boolean NOT NULL DEFAULT false
  );
  CREATE TABLE verse_recipe_instances (
    id uuid PRIMARY KEY,
    verse_id bigint NOT NULL REFERENCES verses(verse_id),
    recipe_key text NOT NULL,
    status text NOT NULL
  );
  CREATE UNIQUE INDEX one_active_recipe_instance
    ON verse_recipe_instances(verse_id) WHERE status='active';
  CREATE TABLE verse_chat_rooms (
    id bigint PRIMARY KEY,
    verse_id bigint NOT NULL REFERENCES verses(verse_id),
    name text NOT NULL,
    is_private boolean NOT NULL DEFAULT false,
    status text NOT NULL
  );
  CREATE TABLE verse_chat_channels (
    id bigint PRIMARY KEY,
    room_id bigint NOT NULL REFERENCES verse_chat_rooms(id),
    verse_id bigint NOT NULL REFERENCES verses(verse_id),
    slug text NOT NULL,
    write_policy text NOT NULL,
    read_policy text NOT NULL,
    posting_mode text NOT NULL,
    status text NOT NULL,
    recipe_instance_id uuid REFERENCES verse_recipe_instances(id)
  );
  CREATE TABLE verse_chat_room_members (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    room_id bigint NOT NULL REFERENCES verse_chat_rooms(id),
    user_id bigint NOT NULL,
    status text NOT NULL,
    UNIQUE(room_id,user_id)
  );
  CREATE TABLE verse_sub_accounts (
    id bigint PRIMARY KEY,
    user_id bigint NOT NULL,
    verse_id bigint NOT NULL REFERENCES verses(verse_id)
  );
  CREATE TABLE verse_memberships (
    id bigint PRIMARY KEY,
    verse_id bigint NOT NULL REFERENCES verses(verse_id),
    user_id bigint NOT NULL,
    role text NOT NULL,
    subaccount_id bigint REFERENCES verse_sub_accounts(id),
    status text NOT NULL,
    UNIQUE(verse_id,user_id)
  );
  CREATE TABLE verse_chat_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    verse_type text NOT NULL,
    channel_key text NOT NULL,
    room_id bigint REFERENCES verse_chat_rooms(id),
    channel_id bigint REFERENCES verse_chat_channels(id),
    recipe_instance_id uuid REFERENCES verse_recipe_instances(id),
    sender_subaccount_id bigint NOT NULL REFERENCES verse_sub_accounts(id),
    content text NOT NULL,
    reply_to_message_id uuid REFERENCES verse_chat_messages(id),
    media_url text,
    media_type text,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
  );
  CREATE INDEX idx_verse_chat_messages_channel ON verse_chat_messages(channel_id,created_at DESC);
`;

const INSTANCE_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const INSTANCE_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REPLY_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

async function seedUpgrade(db) {
  await db.query(`
    INSERT INTO verses VALUES
      (41,5,'aesthetic_club','active',false),
      (42,15,'aesthetic_club','active',false),
      (43,25,'aesthetic_club','archived',false),
      (44,NULL,'aesthetic_club','active',true);
    INSERT INTO verse_recipe_instances VALUES
      ('${INSTANCE_A}',41,'channel_hub','active'),
      ('${INSTANCE_B}',42,'channel_hub','active');
    INSERT INTO verse_chat_rooms VALUES
      (7,41,'Main',false,'active'),
      (8,41,'Private',true,'active'),
      (17,42,'Foreign',false,'active');
    INSERT INTO verse_chat_channels VALUES
      (9,7,41,'general','members','members','free','active','${INSTANCE_A}'),
      (10,7,41,'mods','mod','mod','free','active','${INSTANCE_A}'),
      (11,7,41,'news','owner','members','announcements','active','${INSTANCE_A}'),
      (12,8,41,'private','members','members','free','active','${INSTANCE_A}'),
      (19,17,42,'foreign','members','members','free','active','${INSTANCE_B}');
    INSERT INTO verse_sub_accounts VALUES
      (88,5,41),(89,6,41),(90,7,41),(98,15,42),(99,5,42);
    INSERT INTO verse_memberships VALUES
      (1,41,5,'owner',88,'active'),
      (2,41,6,'member',89,'active'),
      (3,41,7,'mod',90,'active'),
      (4,41,8,'mystery',NULL,'active'),
      (5,41,9,'member',NULL,'inactive'),
      (6,42,15,'owner',98,'active'),
      (7,42,5,'member',99,'active');
    INSERT INTO verse_chat_room_members(room_id,user_id,status) VALUES (8,5,'active');
    INSERT INTO verse_chat_messages(
      id,verse_type,channel_key,room_id,channel_id,recipe_instance_id,
      sender_subaccount_id,content
    ) VALUES (
      '${REPLY_A}','aesthetic_club','41:main:general',7,9,'${INSTANCE_A}',88,'existing reply'
    );
  `);
}

async function existingDigest(db) {
  return (await db.query(`
    SELECT jsonb_build_object(
      'verses', (SELECT count(*) FROM verses),
      'instances', (SELECT count(*) FROM verse_recipe_instances),
      'rooms', (SELECT count(*) FROM verse_chat_rooms),
      'channels', (SELECT count(*) FROM verse_chat_channels),
      'memberships', (SELECT count(*) FROM verse_memberships),
      'subaccounts', (SELECT count(*) FROM verse_sub_accounts),
      'messages', (SELECT count(*) FROM verse_chat_messages),
      'message_hash', (SELECT md5(string_agg(id::text || ':' || content, ',' ORDER BY id)) FROM verse_chat_messages)
    ) AS digest
  `)).rows[0].digest;
}

const SQL = `SELECT * FROM apply_channel_hub_message_send($1,$2,$3,$4,$5,$6,$7,$8,$9)`;
async function send(db, {
  actor = 5,
  verse = 41,
  room = 7,
  channel = 9,
  sender = 88,
  action = "11111111-1111-4111-8111-111111111111",
  fingerprint = "a".repeat(64),
  content = "reliable text",
  reply = null,
} = {}) {
  return (await db.query(SQL, [actor, verse, room, channel, sender, action, fingerprint, content, reply])).rows[0];
}

async function count(db, table, where = "true", params = []) {
  return Number((await db.query(`SELECT count(*)::int n FROM ${table} WHERE ${where}`, params)).rows[0].n);
}

await engine.initialise();
await engine.start();
await engine.createDatabase("channel_hub_r4a_clean");
await engine.createDatabase("channel_hub_r4a_upgrade");
const config = (database) => ({ host: "localhost", port, user: "postgres", password: "postgres", database });
const clean = new pg.Client(config("channel_hub_r4a_clean"));
const db = new pg.Client(config("channel_hub_r4a_upgrade"));

try {
  await clean.connect();
  await db.connect();
  await clean.query(BASE_SQL);
  await clean.query(migration);
  check("clean install creates receipt table", await count(clean, "channel_hub_send_receipts") === 0);
  check("clean install creates wrapper", (await clean.query("SELECT to_regprocedure('apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid)') IS NOT NULL ok")).rows[0].ok);
  await clean.query(migration);
  check("clean install reapply is idempotent", await count(clean, "channel_hub_send_receipts") === 0);

  await db.query(BASE_SQL);
  await seedUpgrade(db);
  const beforeMigration = await existingDigest(db);
  await db.query(migration);
  check("upgrade changes no existing rows", JSON.stringify(await existingDigest(db)) === JSON.stringify(beforeMigration));
  await db.query(migration);
  check("upgrade reapply changes no existing rows", JSON.stringify(await existingDigest(db)) === JSON.stringify(beforeMigration));

  const first = await send(db);
  check("first action creates a message", first.replayed === false && !!first.message_id);
  check("first action creates one receipt", await count(db, "channel_hub_send_receipts", "action_id=$1", ["11111111-1111-4111-8111-111111111111"]) === 1);
  const messageCount = await count(db, "verse_chat_messages");
  const replay = await send(db);
  check("same key and fingerprint replays original", replay.replayed === true && replay.message_id === first.message_id);
  check("lost-response replay creates no second message", await count(db, "verse_chat_messages") === messageCount);
  await expectCode("same scoped key with edited body/fingerprint conflicts", send(db, { fingerprint: "b".repeat(64), content: "edited" }), "R4A01");
  check("conflict creates no message", await count(db, "verse_chat_messages") === messageCount);
  await expectCode("same actor/Verse key with another valid target conflicts", send(db, { channel: 10, fingerprint: "0".repeat(64), content: "other target" }), "R4A01");

  const c1 = new pg.Client(config("channel_hub_r4a_upgrade"));
  const c2 = new pg.Client(config("channel_hub_r4a_upgrade"));
  await c1.connect(); await c2.connect();
  const concurrentAction = "22222222-2222-4222-8222-222222222222";
  const identical = await Promise.all([
    send(c1, { action: concurrentAction, fingerprint: "c".repeat(64), content: "concurrent same" }),
    send(c2, { action: concurrentAction, fingerprint: "c".repeat(64), content: "concurrent same" }),
  ]);
  check("concurrent identical requests return one create and one replay", identical.filter((row) => row.replayed).length === 1);
  check("concurrent identical requests persist one message", await count(db, "channel_hub_send_receipts", "action_id=$1", [concurrentAction]) === 1);

  const conflictingAction = "33333333-3333-4333-8333-333333333333";
  const conflicting = await Promise.allSettled([
    send(c1, { action: conflictingAction, fingerprint: "d".repeat(64), content: "winner A" }),
    send(c2, { action: conflictingAction, fingerprint: "e".repeat(64), content: "winner B" }),
  ]);
  check("concurrent conflict has exactly one winner", conflicting.filter((result) => result.status === "fulfilled").length === 1);
  check("concurrent conflict loser is typed", conflicting.filter((result) => result.status === "rejected" && result.reason.code === "R4A01").length === 1);
  check("concurrent conflict persists one message", await count(db, "channel_hub_send_receipts", "action_id=$1", [conflictingAction]) === 1);
  await c1.end(); await c2.end();

  const actorScoped = await send(db, {
    actor: 6, sender: 89, action: "11111111-1111-4111-8111-111111111111",
    fingerprint: "f".repeat(64), content: "same UUID different actor",
  });
  check("same action UUID is independently scoped by actor", actorScoped.replayed === false);
  const verseScoped = await send(db, {
    actor: 5, verse: 42, room: 17, channel: 19, sender: 99,
    action: "11111111-1111-4111-8111-111111111111",
    fingerprint: "0".repeat(64), content: "same UUID different Verse",
  });
  check("same actor/action UUID is independently scoped by Verse", verseScoped.replayed === false);
  await expectCode("Verse A path with Verse B room/channel is refused", send(db, { room: 17, channel: 19, fingerprint: "1".repeat(64) }), "R4A02");
  await expectCode("actor cannot use another sender subaccount", send(db, { sender: 89, fingerprint: "2".repeat(64) }), "R4A02");
  await expectCode("foreign reply is refused", send(db, { reply: first.message_id, channel: 10, fingerprint: "3".repeat(64) }), "R4A02");
  await expectCode("member cannot post to mod channel", send(db, { actor: 6, sender: 89, channel: 10, action: "44444444-4444-4444-8444-444444444444", fingerprint: "4".repeat(64) }), "R4A02");
  const modAllowed = await send(db, { actor: 7, sender: 90, channel: 10, action: "55555555-5555-4555-8555-555555555555", fingerprint: "5".repeat(64) });
  check("moderator can post to mod channel", modAllowed.replayed === false);
  await expectCode("member cannot post announcement", send(db, { actor: 6, sender: 89, channel: 11, action: "66666666-6666-4666-8666-666666666666", fingerprint: "6".repeat(64) }), "R4A02");
  const ownerAnnouncement = await send(db, { channel: 11, action: "77777777-7777-4777-8777-777777777777", fingerprint: "7".repeat(64) });
  check("owner can post announcement", ownerAnnouncement.replayed === false);
  await expectCode("private-room outsider is refused", send(db, { actor: 6, sender: 89, room: 8, channel: 12, action: "88888888-8888-4888-8888-888888888888", fingerprint: "8".repeat(64) }), "R4A02");
  await expectCode("malformed numeric coordinate is refused", send(db, { room: -1, action: "99999999-9999-4999-8999-999999999999", fingerprint: "9".repeat(64) }), "R4A03");

  const beforeMessageFailure = await count(db, "verse_chat_messages");
  await db.query(`CREATE FUNCTION fail_message_insert() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION USING ERRCODE='F0001', MESSAGE='synthetic'; END$$`);
  await db.query(`CREATE TRIGGER r4a_fail_message BEFORE INSERT ON verse_chat_messages FOR EACH ROW EXECUTE FUNCTION fail_message_insert()`);
  await expectCode("message-insert failure is atomic", send(db, { action: "aaaaaaaa-1111-4111-8111-111111111111", fingerprint: "a".repeat(64) }), "F0001");
  check("message failure leaves no message", await count(db, "verse_chat_messages") === beforeMessageFailure);
  check("message failure leaves no receipt", await count(db, "channel_hub_send_receipts", "action_id=$1", ["aaaaaaaa-1111-4111-8111-111111111111"]) === 0);
  await db.query("DROP TRIGGER r4a_fail_message ON verse_chat_messages; DROP FUNCTION fail_message_insert() ");

  const beforeReceiptFailure = await count(db, "verse_chat_messages");
  await db.query(`CREATE FUNCTION fail_receipt_insert() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION USING ERRCODE='F0002', MESSAGE='synthetic'; END$$`);
  await db.query(`CREATE TRIGGER r4a_fail_receipt BEFORE INSERT ON channel_hub_send_receipts FOR EACH ROW EXECUTE FUNCTION fail_receipt_insert()`);
  await expectCode("receipt-insert failure rolls back message", send(db, { action: "bbbbbbbb-1111-4111-8111-111111111111", fingerprint: "b".repeat(64) }), "F0002");
  check("receipt failure rolls back message", await count(db, "verse_chat_messages") === beforeReceiptFailure);
  check("receipt failure leaves no receipt", await count(db, "channel_hub_send_receipts", "action_id=$1", ["bbbbbbbb-1111-4111-8111-111111111111"]) === 0);
  await db.query("DROP TRIGGER r4a_fail_receipt ON channel_hub_send_receipts; DROP FUNCTION fail_receipt_insert() ");

  const security = (await db.query(`
    SELECT c.relrowsecurity AS rls, c.relforcerowsecurity AS force_rls,
      has_table_privilege('anon','channel_hub_send_receipts','SELECT') AS anon_select,
      has_table_privilege('authenticated','channel_hub_send_receipts','SELECT') AS auth_select,
      has_table_privilege('service_role','channel_hub_send_receipts','SELECT') AS service_select,
      has_function_privilege('anon','apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid)','EXECUTE') AS anon_exec,
      has_function_privilege('authenticated','apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid)','EXECUTE') AS auth_exec,
      has_function_privilege('service_role','apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid)','EXECUTE') AS service_exec
    FROM pg_class c WHERE c.oid='channel_hub_send_receipts'::regclass
  `)).rows[0];
  check("receipt ledger enables and forces RLS", security.rls && security.force_rls);
  check("no API role has direct receipt SELECT", !security.anon_select && !security.auth_select && !security.service_select);
  check("only service role can execute wrapper", !security.anon_exec && !security.auth_exec && security.service_exec);

  await db.query("SET ROLE service_role");
  const serviceResult = await send(db, { action: "dddddddd-1111-4111-8111-111111111111", fingerprint: "d".repeat(64), content: "service wrapper" });
  await db.query("RESET ROLE");
  check("service role executes wrapper without direct table DML", serviceResult.replayed === false);
  await db.query("SET ROLE anon");
  await expectCode("anon cannot read receipts", db.query("SELECT * FROM channel_hub_send_receipts"), "42501");
  await db.query("RESET ROLE");

  await db.query("SET enable_seqscan=off");
  const plan = (await db.query(`EXPLAIN (FORMAT JSON) SELECT message_id FROM channel_hub_send_receipts WHERE actor_user_id=5 AND verse_id=41 AND action_id='11111111-1111-4111-8111-111111111111'`)).rows[0]["QUERY PLAN"][0].Plan;
  check("scoped replay lookup uses primary-key index", JSON.stringify(plan).includes("channel_hub_send_receipts_pkey"));

  process.stdout.write(`${JSON.stringify({ verdict: failures.length ? "FAIL" : "PASS", passed, failed: failures.length, failures }, null, 2)}\n`);
  if (failures.length) process.exitCode = 1;
} finally {
  try { await clean.end(); } catch { /* noop */ }
  try { await db.end(); } catch { /* noop */ }
  try { await engine.stop(); } catch { /* noop */ }
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* noop */ }
}
