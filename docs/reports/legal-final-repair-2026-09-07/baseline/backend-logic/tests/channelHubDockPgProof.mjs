#!/usr/bin/env node
// Phase 4A-R7 — disposable production-shaped dock/query-plan proof.
// Embedded PostgreSQL only. No production connection and no migration write.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "channel-hub-r7-pg-"));
const port = 55_000 + Math.floor(Math.random() * 8_000);
const engine = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: false,
});

let assertions = 0;
function check(condition, message) {
  assert.ok(condition, message);
  assertions += 1;
}

function planFacts(plan) {
  const indexNames = new Set();
  const nodeTypes = new Set();
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (node["Index Name"]) indexNames.add(node["Index Name"]);
    if (node["Node Type"]) nodeTypes.add(node["Node Type"]);
    for (const child of node.Plans || []) visit(child);
  };
  visit(plan);
  return { indexNames: [...indexNames], nodeTypes: [...nodeTypes] };
}

async function explain(client, sql, params) {
  await client.query("SET LOCAL enable_seqscan = off");
  const result = await client.query(`EXPLAIN (FORMAT JSON, COSTS TRUE) ${sql}`, params);
  return planFacts(result.rows[0]["QUERY PLAN"][0].Plan);
}

async function seed(client) {
  await client.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE TABLE verses (
      verse_id bigint PRIMARY KEY,
      owner_user_id bigint NOT NULL,
      template_key text NOT NULL,
      status text NOT NULL,
      is_predefined boolean NOT NULL DEFAULT false
    );
    CREATE TABLE verse_sub_accounts (
      id bigint PRIMARY KEY,
      user_id bigint NOT NULL,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      profiledata jsonb
    );
    CREATE INDEX idx_verse_sub_accounts_verse_id ON verse_sub_accounts(verse_id);
    CREATE TABLE verse_memberships (
      id bigint PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      user_id bigint NOT NULL,
      role text NOT NULL,
      subaccount_id bigint REFERENCES verse_sub_accounts(id),
      status text NOT NULL,
      UNIQUE(verse_id,user_id)
    );
    CREATE INDEX idx_verse_memberships_user_id_status
      ON verse_memberships(user_id,status);
    CREATE INDEX idx_verse_memberships_subaccount_status
      ON verse_memberships(verse_id,subaccount_id,status);
    CREATE TABLE verse_chat_rooms (
      id bigint PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      name text NOT NULL,
      is_private boolean NOT NULL DEFAULT false,
      status text NOT NULL
    );
    CREATE INDEX verse_chat_rooms_verse_id_status_idx
      ON verse_chat_rooms(verse_id,status);
    CREATE TABLE verse_chat_channels (
      id bigint PRIMARY KEY,
      room_id bigint NOT NULL REFERENCES verse_chat_rooms(id),
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      read_policy text NOT NULL,
      write_policy text NOT NULL,
      posting_mode text NOT NULL,
      status text NOT NULL
    );
    CREATE INDEX idx_verse_chat_channels_verse
      ON verse_chat_channels(verse_id);
    CREATE INDEX idx_verse_chat_channels_room
      ON verse_chat_channels(room_id);
    CREATE TABLE verse_chat_room_members (
      room_id bigint NOT NULL REFERENCES verse_chat_rooms(id),
      user_id bigint NOT NULL,
      status text NOT NULL,
      PRIMARY KEY(room_id,user_id)
    );
    CREATE TABLE verse_chat_messages (
      id uuid PRIMARY KEY,
      room_id bigint,
      channel_id bigint,
      sender_subaccount_id bigint,
      content text,
      created_at timestamptz NOT NULL
    );
    CREATE INDEX idx_verse_chat_messages_channel
      ON verse_chat_messages(channel_id,created_at DESC);
    CREATE TABLE verse_chat_channel_reads (
      channel_id bigint NOT NULL,
      user_id bigint NOT NULL,
      verse_id bigint NOT NULL,
      last_read_at timestamptz,
      PRIMARY KEY(channel_id,user_id)
    );
    CREATE INDEX verse_chat_channel_reads_user_verse_idx
      ON verse_chat_channel_reads(user_id,verse_id,channel_id);
    CREATE TABLE moderation_subject_state (
      subject_type text NOT NULL,
      subject_id text NOT NULL,
      visibility_state text NOT NULL,
      decision_state text,
      PRIMARY KEY(subject_type,subject_id)
    );
    CREATE TABLE verse_chat_presence (
      verse_type text NOT NULL,
      channel_key text NOT NULL,
      subaccount_id bigint NOT NULL,
      last_seen_at timestamptz NOT NULL,
      PRIMARY KEY(verse_type,channel_key,subaccount_id)
    );
    CREATE INDEX vcp_room_lastseen_idx
      ON verse_chat_presence(verse_type,channel_key,last_seen_at DESC);
    CREATE TABLE channel_hub_attachments (
      attachment_id uuid PRIMARY KEY,
      display_name text NOT NULL,
      media_class text NOT NULL,
      mime_type text NOT NULL,
      size_bytes bigint NOT NULL,
      storage_object_key text NOT NULL,
      status text NOT NULL
    );
    CREATE TABLE channel_hub_message_attachments (
      message_id uuid NOT NULL,
      attachment_id uuid NOT NULL REFERENCES channel_hub_attachments(attachment_id),
      ordinal integer NOT NULL,
      PRIMARY KEY(message_id,attachment_id)
    );
    CREATE INDEX channel_hub_message_attachments_message_idx
      ON channel_hub_message_attachments(message_id,ordinal);
  `);

  await client.query(`
    INSERT INTO verses VALUES
      (101,1001,'channel_hub','active',false),
      (102,2001,'channel_hub','active',false);
    INSERT INTO verse_sub_accounts VALUES
      (10001,1001,101,'{"displayName":"Owner One","email":"private@invalid.test"}'),
      (10002,1002,101,'{"displayName":"Member Two"}'),
      (10003,1003,101,'{"displayName":"Member Three"}'),
      (20001,2001,102,'{"displayName":"Foreign Owner"}');
    INSERT INTO verse_memberships VALUES
      (1,101,1001,'owner',10001,'active'),
      (2,101,1002,'member',10002,'active'),
      (3,101,1003,'mod',10003,'active'),
      (4,102,2001,'owner',20001,'active');
    INSERT INTO verse_chat_rooms VALUES
      (201,101,'Public',false,'active'),
      (202,101,'Private',true,'active'),
      (301,102,'Foreign',false,'active');
    INSERT INTO verse_chat_channels VALUES
      (401,201,101,'members','members','chat','active'),
      (402,202,101,'members','members','chat','active'),
      (403,201,101,'mod','mod','chat','active'),
      (404,201,101,'owner','owner','announcements','active'),
      (501,301,102,'members','members','chat','active');
    INSERT INTO verse_chat_room_members VALUES (202,1001,'active');
    INSERT INTO verse_chat_messages
      SELECT md5('one-'||n)::uuid,201,401,10002,'One-row lane '||n,
        timestamptz '2026-07-23 17:59:00+00' + (n||' seconds')::interval
      FROM generate_series(1,1)n;
    INSERT INTO verse_chat_messages
      SELECT md5('max-'||n)::uuid,202,402,
        CASE WHEN n=16 THEN 20001 ELSE 10002 END,
        CASE WHEN n=2 THEN 'restricted body' ELSE 'Maximum lane '||n END,
        timestamptz '2026-07-23 17:58:00+00' + (n||' seconds')::interval
      FROM generate_series(1,16)n;
    INSERT INTO verse_chat_messages VALUES
      (md5('room-only')::uuid,201,NULL,10002,'Room-only',timestamptz '2026-07-23 17:59:30+00'),
      (md5('foreign')::uuid,301,501,20001,'Foreign',timestamptz '2026-07-23 17:59:30+00');
    INSERT INTO moderation_subject_state VALUES
      ('verse_chat_message',md5('max-2')::uuid::text,'removed','decided');
    INSERT INTO verse_chat_channel_reads VALUES
      (401,1001,101,timestamptz '2026-07-23 17:50:00+00'),
      (402,1001,101,timestamptz '2026-07-23 17:50:00+00');
    INSERT INTO verse_chat_presence VALUES
      ('channel_hub','101:201:401',10002,timestamptz '2026-07-23 17:59:55+00'),
      ('channel_hub','101:202:402',10003,timestamptz '2026-07-23 17:59:54+00'),
      ('channel_hub','101:202:402',20001,timestamptz '2026-07-23 17:59:53+00'),
      ('channel_hub','101:202:402',10002,timestamptz '2026-07-23 17:55:00+00');
    INSERT INTO channel_hub_attachments VALUES
      (md5('attachment')::uuid,'proof.pdf','document','application/pdf',42000,
       'private/secret/object.pdf','committed');
    INSERT INTO channel_hub_message_attachments VALUES
      (md5('max-1')::uuid,md5('attachment')::uuid,0);
    ANALYZE;
  `);
}

async function counts(client) {
  const tables = [
    "verses", "verse_sub_accounts", "verse_memberships", "verse_chat_rooms",
    "verse_chat_channels", "verse_chat_room_members", "verse_chat_messages",
    "verse_chat_channel_reads", "moderation_subject_state",
    "verse_chat_presence", "channel_hub_attachments",
    "channel_hub_message_attachments",
  ];
  const out = {};
  for (const table of tables) {
    out[table] = Number((await client.query(`SELECT count(*)::int n FROM ${table}`)).rows[0].n);
  }
  return out;
}

async function dockProjectionQueries(client, { roomId, channelId, channelKey }) {
  let queryCount = 0;
  const q = async (sql, params = []) => {
    queryCount += 1;
    return client.query(sql, params);
  };
  const verse = await q("SELECT * FROM verses WHERE verse_id=$1 AND status='active'", [101]);
  const membership = await q(
    "SELECT * FROM verse_memberships WHERE verse_id=$1 AND user_id=$2 AND status='active'",
    [101, 1001],
  );
  const room = await q(
    "SELECT * FROM verse_chat_rooms WHERE verse_id=$1 AND id=$2 AND status='active'",
    [101, roomId],
  );
  const channel = await q(
    "SELECT * FROM verse_chat_channels WHERE verse_id=$1 AND room_id=$2 AND id=$3 AND status='active'",
    [101, roomId, channelId],
  );
  const privateMembership = await q(
    "SELECT * FROM verse_chat_room_members WHERE user_id=$1 AND room_id=$2 AND status='active' LIMIT 2",
    [1001, roomId],
  );
  const messages = await q(
    `SELECT m.*,s.verse_id sender_verse_id,s.user_id sender_user_id,s.profiledata
       FROM verse_chat_messages m
       JOIN verse_sub_accounts s ON s.id=m.sender_subaccount_id
      WHERE m.room_id=$1 AND m.channel_id=$2
      ORDER BY m.created_at DESC,m.id DESC LIMIT 16`,
    [roomId, channelId],
  );
  const messageIds = messages.rows.map((row) => String(row.id));
  const moderation = await q(
    `SELECT * FROM moderation_subject_state
      WHERE subject_type='verse_chat_message' AND subject_id=ANY($1::text[]) LIMIT 17`,
    [messageIds.length ? messageIds : ["00000000-0000-0000-0000-000000000000"]],
  );
  const read = await q(
    "SELECT * FROM verse_chat_channel_reads WHERE verse_id=$1 AND user_id=$2 AND channel_id=$3 LIMIT 2",
    [101, 1001, channelId],
  );
  const unread = await q(
    `SELECT count(*)::int n
       FROM verse_chat_messages m
       JOIN verse_sub_accounts s ON s.id=m.sender_subaccount_id
      WHERE m.room_id=$1 AND m.channel_id=$2 AND m.sender_subaccount_id<>$3
        AND m.created_at>$4 AND s.verse_id=$5`,
    [roomId, channelId, 10001, read.rows[0]?.last_read_at || "epoch", 101],
  );
  const presence = await q(
    `SELECT * FROM verse_chat_presence
      WHERE verse_type=$1 AND channel_key=$2 AND last_seen_at>=$3
      ORDER BY last_seen_at DESC LIMIT 1001`,
    ["channel_hub", channelKey, "2026-07-23T17:59:00.000Z"],
  );
  const attachments = await q(
    `SELECT b.message_id,a.attachment_id,a.display_name,a.media_class,a.mime_type,a.size_bytes
       FROM channel_hub_message_attachments b
       JOIN channel_hub_attachments a ON a.attachment_id=b.attachment_id
      WHERE b.message_id=ANY($1::uuid[]) AND a.status='committed'
      ORDER BY b.message_id,b.ordinal`,
    [messageIds.length ? messageIds : ["00000000-0000-0000-0000-000000000000"]],
  );
  const presenceIds = [...new Set(presence.rows.map((row) => Number(row.subaccount_id)))];
  const presenceMemberships = await q(
    `SELECT * FROM verse_memberships
      WHERE verse_id=$1 AND status='active' AND subaccount_id=ANY($2::bigint[]) LIMIT 1001`,
    [101, presenceIds.length ? presenceIds : [-1]],
  );
  const subaccounts = await q(
    "SELECT * FROM verse_sub_accounts WHERE verse_id=$1 AND id=ANY($2::bigint[]) LIMIT 1001",
    [101, presenceIds.length ? presenceIds : [-1]],
  );
  return {
    queryCount,
    verse: verse.rows[0],
    membership: membership.rows[0],
    room: room.rows[0],
    channel: channel.rows[0],
    privateMembership: privateMembership.rows,
    messages: messages.rows,
    moderation: moderation.rows,
    unread: Number(unread.rows[0].n),
    presence: presence.rows,
    attachments: attachments.rows,
    presenceMemberships: presenceMemberships.rows,
    subaccounts: subaccounts.rows,
  };
}

await engine.initialise();
await engine.start();
await engine.createDatabase("channel_hub_r7");
const client = new pg.Client({
  host: "localhost",
  port,
  user: "postgres",
  password: "postgres",
  database: "channel_hub_r7",
});

try {
  await client.connect();
  await seed(client);
  const fixture = await counts(client);
  check(fixture.verses === 2, "fixture has two Verses");
  check(fixture.verse_chat_messages === 19, "fixture has one/max/room-only/foreign rows");
  check(fixture.moderation_subject_state === 1, "fixture has restricted activity");
  check(fixture.channel_hub_message_attachments === 1, "fixture has committed descriptor binding");

  const before = await counts(client);
  await client.query("BEGIN READ ONLY");
  const one = await dockProjectionQueries(client, {
    roomId: 201,
    channelId: 401,
    channelKey: "101:201:401",
  });
  const maximum = await dockProjectionQueries(client, {
    roomId: 202,
    channelId: 402,
    channelKey: "101:202:402",
  });
  await client.query("ROLLBACK");

  check(one.queryCount === 13 && maximum.queryCount === 13, "one/max model query count fixed at thirteen");
  check(one.messages.length === 1, "one-row lane returns exactly one");
  check(maximum.messages.length === 16, "maximum lane returns exactly sixteen");
  check(maximum.messages.every((row) => Number(row.room_id) === 202 && Number(row.channel_id) === 402), "exact hierarchy excludes room-only and foreign rows");
  check(maximum.messages.some((row) => Number(row.sender_verse_id) === 102), "foreign sender negative exists before service fence");
  check(maximum.moderation.length === 1, "restricted row is batch-readable for tombstoning");
  check(maximum.attachments.length === 1, "safe committed attachment metadata is batch-readable");
  check(!Object.hasOwn(maximum.attachments[0], "storage_object_key"), "attachment projection query omits storage key");
  check(maximum.presence.some((row) => Number(row.subaccount_id) === 20001), "foreign presence negative exists before binding");
  const validPresence = new Set(maximum.presenceMemberships.flatMap((membership) => (
    maximum.subaccounts.some((subaccount) => (
      Number(subaccount.id) === Number(membership.subaccount_id)
      && Number(subaccount.user_id) === Number(membership.user_id)
      && Number(subaccount.verse_id) === 101
    )) ? [Number(membership.subaccount_id)] : []
  )));
  check(validPresence.size === 1 && validPresence.has(10003), "presence membership/subaccount fence excludes foreign presence");
  check(maximum.privateMembership.length === 1, "owner private-room admission is provable");
  check(
    one.unread === 1 && maximum.unread === 15,
    "authoritative unread query uses read marker and fences sender Verse",
  );
  assert.deepEqual(await counts(client), before, "dock reads changed no rows"); assertions += 1;

  const outsider = await client.query(
    "SELECT 1 FROM verse_chat_room_members WHERE room_id=$1 AND user_id=$2 AND status='active'",
    [202, 1002],
  );
  check(outsider.rowCount === 0, "private outsider has no admission row");
  const policyRows = await client.query(
    "SELECT id,read_policy FROM verse_chat_channels WHERE id=ANY($1::bigint[]) ORDER BY id",
    [[401, 403, 404]],
  );
  check(
    policyRows.rows.map((row) => row.read_policy).join(",") === "members,mod,owner",
    "member/mod/owner policy variants exist",
  );
  const mismatch = await client.query(
    "SELECT id FROM verse_chat_channels WHERE verse_id=$1 AND room_id=$2 AND id=$3",
    [101, 201, 501],
  );
  check(mismatch.rowCount === 0, "foreign Verse path + channel mismatch is non-enumerating");

  await client.query("BEGIN READ ONLY");
  const plans = {
    targetChannel: await explain(
      client,
      "SELECT id FROM verse_chat_channels WHERE verse_id=$1 AND room_id=$2 AND id=$3 AND status='active'",
      [101, 202, 402],
    ),
    activity: await explain(
      client,
      "SELECT id FROM verse_chat_messages WHERE room_id=$1 AND channel_id=$2 ORDER BY created_at DESC LIMIT 16",
      [202, 402],
    ),
    unread: await explain(
      client,
      `SELECT count(*) FROM verse_chat_messages m
        JOIN verse_sub_accounts s ON s.id=m.sender_subaccount_id
       WHERE m.room_id=$1 AND m.channel_id=$2 AND m.created_at>$3 AND s.verse_id=$4`,
      [202, 402, "2026-07-23T17:50:00.000Z", 101],
    ),
    readMarker: await explain(
      client,
      "SELECT last_read_at FROM verse_chat_channel_reads WHERE verse_id=$1 AND user_id=$2 AND channel_id=$3",
      [101, 1001, 402],
    ),
    moderation: await explain(
      client,
      "SELECT subject_id FROM moderation_subject_state WHERE subject_type=$1 AND subject_id=ANY($2::text[])",
      ["verse_chat_message", [String(maximum.messages[0].id)]],
    ),
    presence: await explain(
      client,
      "SELECT subaccount_id FROM verse_chat_presence WHERE verse_type=$1 AND channel_key=$2 AND last_seen_at>=$3 ORDER BY last_seen_at DESC",
      ["channel_hub", "101:202:402", "2026-07-23T17:59:00.000Z"],
    ),
    attachments: await explain(
      client,
      "SELECT attachment_id FROM channel_hub_message_attachments WHERE message_id=ANY($1::uuid[]) ORDER BY message_id,ordinal",
      [[String(maximum.messages[0].id)]],
    ),
  };
  await client.query("ROLLBACK");

  check(
    plans.targetChannel.indexNames.some((name) => [
      "verse_chat_channels_pkey",
      "idx_verse_chat_channels_verse",
      "idx_verse_chat_channels_room",
    ].includes(name)),
    "target lookup uses an existing channel identity/hierarchy index",
  );
  check(plans.activity.indexNames.includes("idx_verse_chat_messages_channel"), "activity uses existing channel/time index");
  check(plans.unread.indexNames.includes("idx_verse_chat_messages_channel"), "unread uses existing channel/time index");
  check(
    plans.readMarker.indexNames.includes("verse_chat_channel_reads_pkey")
      || plans.readMarker.indexNames.includes("verse_chat_channel_reads_user_verse_idx"),
    "read marker uses existing primary/user-Verse index",
  );
  check(plans.moderation.indexNames.includes("moderation_subject_state_pkey"), "moderation uses existing primary key");
  check(plans.presence.indexNames.includes("vcp_room_lastseen_idx"), "presence uses existing lane/window index");
  check(
    plans.attachments.indexNames.includes("channel_hub_message_attachments_message_idx")
      || plans.attachments.indexNames.includes("channel_hub_message_attachments_pkey"),
    "attachment binding uses existing message index",
  );

  process.stdout.write(`${JSON.stringify({
    verdict: "PASS",
    assertions,
    fixture,
    queryCounts: {
      model: { one: one.queryCount, maximum: maximum.queryCount },
      productionIncludingConfigProvider: { one: 17, maximum: 17 },
    },
    plans,
    zeroRowMutation: true,
    migrationRequired: false,
  }, null, 2)}\n`);
} finally {
  try { await client.end(); } catch { /* noop */ }
  try { await engine.stop(); } catch { /* noop */ }
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* noop */ }
}
