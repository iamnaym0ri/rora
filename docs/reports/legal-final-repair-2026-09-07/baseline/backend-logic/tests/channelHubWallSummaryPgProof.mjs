#!/usr/bin/env node
// Phase 4A-R2 — disposable production-shaped PostgreSQL/query-plan proof.
// Boots embedded PostgreSQL only; never reads or writes production.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import {
  evaluateChannelHubReadCandidates,
} from "../verseArch/services/channelHubChatAuthority.js";
import {
  canonicalChatChannelKey,
} from "../verseArch/services/channelHubChatLane.js";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "channel-hub-r2-pg-"));
const port = 55000 + Math.floor(Math.random() * 8000);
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
    if (node["Node Type"]) nodeTypes.add(node["Node Type"]);
    if (node["Index Name"]) indexNames.add(node["Index Name"]);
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

async function rowCounts(client) {
  const tables = [
    "verses", "verse_chat_rooms", "verse_chat_channels", "verse_memberships",
    "verse_sub_accounts", "verse_chat_messages", "verse_chat_channel_reads",
    "verse_chat_presence", "moderation_subject_state",
  ];
  const result = {};
  for (const table of tables) {
    result[table] = Number((await client.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n);
  }
  return result;
}

async function seed(client) {
  await client.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE TABLE verses (
      verse_id bigint PRIMARY KEY,
      owner_user_id bigint,
      template_key text NOT NULL,
      status text NOT NULL,
      is_predefined boolean NOT NULL DEFAULT false
    );
    CREATE TABLE verse_chat_rooms (
      id bigint PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      name text NOT NULL,
      is_private boolean NOT NULL,
      status text NOT NULL,
      sort_index integer NOT NULL,
      created_at timestamptz NOT NULL
    );
    CREATE INDEX verse_chat_rooms_verse_id_status_idx ON verse_chat_rooms (verse_id, status);
    CREATE TABLE verse_chat_channels (
      id bigint PRIMARY KEY,
      room_id bigint NOT NULL REFERENCES verse_chat_rooms(id),
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      slug text NOT NULL,
      name text NOT NULL,
      kind text NOT NULL,
      topic text,
      write_policy text NOT NULL,
      read_policy text NOT NULL,
      posting_mode text NOT NULL,
      sort_index integer NOT NULL,
      status text NOT NULL,
      created_at timestamptz NOT NULL,
      updated_at timestamptz NOT NULL
    );
    CREATE INDEX idx_verse_chat_channels_verse ON verse_chat_channels (verse_id);
    CREATE INDEX idx_verse_chat_channels_room ON verse_chat_channels (room_id, sort_index);
    CREATE TABLE verse_chat_room_members (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      room_id bigint NOT NULL REFERENCES verse_chat_rooms(id),
      user_id bigint NOT NULL,
      status text NOT NULL,
      UNIQUE (room_id, user_id)
    );
    CREATE INDEX verse_chat_room_members_user_id_idx ON verse_chat_room_members (user_id);
    CREATE TABLE verse_sub_accounts (
      id bigint PRIMARY KEY,
      user_id bigint NOT NULL,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      profiledata jsonb
    );
    CREATE INDEX idx_verse_sub_accounts_verse_id ON verse_sub_accounts (verse_id);
    CREATE TABLE verse_memberships (
      id bigint PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      user_id bigint NOT NULL,
      role text NOT NULL,
      subaccount_id bigint REFERENCES verse_sub_accounts(id),
      status text NOT NULL,
      UNIQUE (verse_id, user_id)
    );
    CREATE INDEX idx_verse_memberships_verse_id ON verse_memberships (verse_id);
    CREATE TABLE verse_chat_messages (
      id uuid PRIMARY KEY,
      room_id bigint,
      channel_id bigint,
      sender_subaccount_id bigint NOT NULL REFERENCES verse_sub_accounts(id),
      content text NOT NULL,
      created_at timestamptz NOT NULL
    );
    CREATE INDEX idx_verse_chat_messages_channel ON verse_chat_messages (channel_id, created_at DESC);
    CREATE TABLE verse_chat_channel_reads (
      channel_id bigint NOT NULL REFERENCES verse_chat_channels(id),
      user_id bigint NOT NULL,
      verse_id bigint NOT NULL,
      last_read_at timestamptz NOT NULL,
      PRIMARY KEY (channel_id, user_id)
    );
    CREATE INDEX idx_verse_chat_channel_reads_user ON verse_chat_channel_reads (user_id);
    CREATE INDEX idx_verse_chat_channel_reads_verse ON verse_chat_channel_reads (verse_id);
    CREATE TABLE verse_chat_presence (
      verse_type text NOT NULL,
      channel_key text NOT NULL,
      subaccount_id bigint NOT NULL REFERENCES verse_sub_accounts(id),
      last_seen_at timestamptz NOT NULL,
      PRIMARY KEY (verse_type, channel_key, subaccount_id)
    );
    CREATE INDEX vcp_room_lastseen_idx ON verse_chat_presence (verse_type, channel_key, last_seen_at DESC);
    CREATE TABLE moderation_subject_state (
      subject_type text NOT NULL,
      subject_id text NOT NULL,
      visibility_state text NOT NULL,
      decision_state text,
      PRIMARY KEY (subject_type, subject_id)
    );
  `);
  await client.query(`
    INSERT INTO verses VALUES
      (101, 1001, 'aesthetic_club', 'active', false),
      (102, 2001, 'aesthetic_club', 'active', false);
    INSERT INTO verse_chat_rooms (id, verse_id, name, is_private, status, sort_index, created_at) VALUES
      (201, 101, 'Room 1', false, 'active', 0, now() - interval '2 days'),
      (202, 101, 'Room 2', false, 'active', 1, now() - interval '2 days'),
      (203, 101, 'Room 3', true,  'active', 2, now() - interval '2 days'),
      (301, 102, 'Foreign 1', false, 'active', 0, now() - interval '2 days'),
      (302, 102, 'Foreign 2', false, 'active', 1, now() - interval '2 days'),
      (303, 102, 'Foreign 3', true,  'active', 2, now() - interval '2 days');
    INSERT INTO verse_chat_channels
      (id, room_id, verse_id, slug, name, kind, topic, write_policy, read_policy, posting_mode, sort_index, status, created_at, updated_at)
    SELECT 1000 + n,
           201 + ((n - 1) % 3),
           101,
           'channel-' || n,
           'Channel ' || n,
           'text',
           'Synthetic topic ' || n,
           CASE WHEN n % 7 = 0 THEN 'mod' ELSE 'members' END,
           CASE WHEN n % 11 = 0 THEN 'owner' WHEN n % 5 = 0 THEN 'mod' ELSE 'members' END,
           CASE WHEN n % 9 = 0 THEN 'announcements' ELSE 'free' END,
           n,
           'active',
           now() - interval '2 days',
           now() - (n || ' minutes')::interval
      FROM generate_series(1, 30) AS n;
    INSERT INTO verse_chat_channels VALUES
      (1901, 201, 101, 'archived', 'Archived', 'text', null, 'members', 'members', 'free', 99, 'archived', now(), now()),
      (2901, 301, 102, 'foreign', 'Foreign', 'text', null, 'members', 'members', 'free', 1, 'active', now(), now()),
      (1902, 301, 101, 'bad-hierarchy', 'Bad hierarchy', 'text', null, 'members', 'members', 'free', 100, 'active', now(), now());
  `);
  await client.query(`
    INSERT INTO verse_sub_accounts (id, user_id, verse_id, profiledata)
    SELECT 4000 + n, 1000 + n, 101, jsonb_build_object('displayName', 'Member ' || n)
      FROM generate_series(1, 100) AS n;
    INSERT INTO verse_sub_accounts (id, user_id, verse_id, profiledata)
    SELECT 5000 + n, 2000 + n, 102, jsonb_build_object('displayName', 'Foreign ' || n)
      FROM generate_series(1, 100) AS n;
    INSERT INTO verse_memberships (id, verse_id, user_id, role, subaccount_id, status)
    SELECT 6000 + n, 101, 1000 + n,
           CASE WHEN n = 1 THEN 'owner' WHEN n % 10 = 0 THEN 'mod' ELSE 'member' END,
           4000 + n, 'active'
      FROM generate_series(1, 100) AS n;
    INSERT INTO verse_memberships (id, verse_id, user_id, role, subaccount_id, status)
    SELECT 7000 + n, 102, 2000 + n,
           CASE WHEN n = 1 THEN 'owner' ELSE 'member' END,
           5000 + n, 'active'
      FROM generate_series(1, 100) AS n;
    INSERT INTO verse_chat_room_members (room_id, user_id, status) VALUES (203, 1002, 'active');
  `);
  await client.query(`
    INSERT INTO verse_chat_messages (id, room_id, channel_id, sender_subaccount_id, content, created_at)
    SELECT md5('wall-' || n)::uuid,
           201 + ((n - 1) % 3),
           1001 + ((n - 1) % 30),
           4001 + ((n - 1) % 100),
           'Synthetic message ' || n,
           timestamptz '2026-07-21 12:00:00+00' - (floor((n - 1) / 5) || ' seconds')::interval
      FROM generate_series(1, 500) AS n;
    INSERT INTO verse_chat_messages (id, room_id, channel_id, sender_subaccount_id, content, created_at)
    SELECT md5('room-only-' || n)::uuid, 201, null, 4001, 'Room-only ' || n, now()
      FROM generate_series(1, 20) AS n;
    INSERT INTO verse_chat_messages (id, room_id, channel_id, sender_subaccount_id, content, created_at)
    SELECT md5('foreign-' || n)::uuid, 301, 2901, 5001, 'Foreign ' || n, now()
      FROM generate_series(1, 20) AS n;
    INSERT INTO verse_chat_channel_reads (channel_id, user_id, verse_id, last_read_at)
    SELECT 1000 + n, 1001, 101, timestamptz '2026-07-21 11:58:00+00' + (n || ' seconds')::interval
      FROM generate_series(1, 30) AS n;
    INSERT INTO moderation_subject_state VALUES
      ('verse_chat_message', md5('wall-1')::uuid::text, 'removed', 'decided');
  `);
  const rooms = (await client.query("SELECT * FROM verse_chat_rooms WHERE verse_id = 101 ORDER BY id")).rows;
  const channels = (await client.query("SELECT * FROM verse_chat_channels WHERE verse_id = 101 AND status = 'active' AND room_id < 300 ORDER BY id")).rows;
  for (let index = 0; index < channels.length; index += 1) {
    const channel = channels[index];
    const room = rooms.find((row) => Number(row.id) === Number(channel.room_id));
    const key = canonicalChatChannelKey({ verseId: 101, room, channel });
    await client.query(
      `INSERT INTO verse_chat_presence VALUES
        ('aesthetic_club', $1, $2, timestamptz '2026-07-21 11:59:30+00'),
        ('aesthetic_club', $1, $3, timestamptz '2026-07-21 11:57:00+00'),
        ('aesthetic_club', $1, $4, timestamptz '2026-07-21 11:59:40+00')`,
      [key, 4001 + (index % 100), 4002 + (index % 99), 5001],
    );
  }
  await client.query("ANALYZE");
}

async function runWallModel(client, { pageSize }) {
  let queryCount = 0;
  const q = async (text, params = []) => {
    queryCount += 1;
    return client.query(text, params);
  };
  const verse = (await q("SELECT * FROM verses WHERE verse_id = $1", [101])).rows[0];
  const membership = (await q(
    "SELECT * FROM verse_memberships WHERE verse_id = $1 AND user_id = $2 AND status = 'active'",
    [101, 1001],
  )).rows[0];
  const rooms = (await q(
    "SELECT * FROM verse_chat_rooms WHERE verse_id = $1 AND status = 'active' ORDER BY sort_index, id",
    [101],
  )).rows;
  const channels = (await q(
    "SELECT * FROM verse_chat_channels WHERE verse_id = $1 AND status = 'active' ORDER BY room_id, sort_index, id",
    [101],
  )).rows;
  const privateFacts = (await q(
    "SELECT room_id FROM verse_chat_room_members WHERE user_id = $1 AND status = 'active' AND room_id = ANY($2::bigint[])",
    [1001, rooms.filter((row) => row.is_private).map((row) => row.id)],
  )).rows;
  const authority = evaluateChannelHubReadCandidates({
    verse,
    verseId: 101,
    actorUserId: 1001,
    membership,
    rooms,
    channels,
    privateRoomMemberIds: privateFacts.map((row) => row.room_id),
  });
  const authorizedIds = authority.readable.map(({ channel }) => channel.id);
  const messages = (await q(
    `SELECT m.*, s.user_id AS sender_user_id, s.verse_id AS sender_verse_id
       FROM verse_chat_messages m
       JOIN verse_sub_accounts s ON s.id = m.sender_subaccount_id
      WHERE m.channel_id = ANY($1::bigint[])
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT 1001`,
    [authorizedIds],
  )).rows;
  const latestByChannel = new Map();
  for (const row of messages) if (!latestByChannel.has(Number(row.channel_id))) latestByChannel.set(Number(row.channel_id), row);
  const ordered = authority.readable.map(({ room, channel }) => ({
    room,
    channel,
    latest: latestByChannel.get(Number(channel.id)),
  })).sort((a, b) => (
    String(b.latest?.created_at || b.channel.updated_at).localeCompare(String(a.latest?.created_at || a.channel.updated_at))
    || Number(b.channel.id) - Number(a.channel.id)
  ));
  const page = ordered.slice(0, pageSize);
  const pageIds = page.map(({ channel }) => channel.id);
  const latestIds = page.map(({ latest }) => latest?.id).filter(Boolean);
  const moderation = (await q(
    "SELECT * FROM moderation_subject_state WHERE subject_type = 'verse_chat_message' AND subject_id = ANY($1::text[])",
    [latestIds.map(String)],
  )).rows;
  const reads = (await q(
    "SELECT * FROM verse_chat_channel_reads WHERE verse_id = $1 AND user_id = $2 AND channel_id = ANY($3::bigint[])",
    [101, 1001, pageIds],
  )).rows;
  const keys = page.map(({ room, channel }) => canonicalChatChannelKey({ verseId: 101, room, channel }));
  const presence = (await q(
    `SELECT * FROM verse_chat_presence
      WHERE verse_type = $1 AND channel_key = ANY($2::text[]) AND last_seen_at >= $3
      ORDER BY last_seen_at DESC, subaccount_id
      LIMIT 1001`,
    ["aesthetic_club", keys, "2026-07-21T11:59:00.000Z"],
  )).rows;
  const presenceIds = [...new Set(presence.map((row) => row.subaccount_id))];
  const activeMemberships = (await q(
    "SELECT * FROM verse_memberships WHERE verse_id = $1 AND status = 'active' AND subaccount_id = ANY($2::bigint[])",
    [101, presenceIds.length ? presenceIds : [-1]],
  )).rows;
  const subaccounts = (await q(
    "SELECT * FROM verse_sub_accounts WHERE verse_id = $1 AND id = ANY($2::bigint[])",
    [101, presenceIds.length ? presenceIds : [-1]],
  )).rows;
  return { queryCount, verse, authority, messages, page, moderation, reads, presence, activeMemberships, subaccounts };
}

await engine.initialise();
await engine.start();
await engine.createDatabase("channel_hub_r2");
const client = new pg.Client({ host: "localhost", port, user: "postgres", password: "postgres", database: "channel_hub_r2" });

try {
  await client.connect();
  await seed(client);
  const counts = await rowCounts(client);
  check(counts.verse_chat_rooms === 6, "fixture has six rooms");
  check(counts.verse_chat_channels >= 33, "fixture has 30 active channels plus negatives");
  check(counts.verse_chat_messages >= 500, "fixture has at least 500 messages");
  check(counts.verse_memberships === 200, "fixture has 200 memberships");
  check(counts.verse_sub_accounts === 200, "fixture has 200 subaccounts");

  const before = await rowCounts(client);
  const startedAt = performance.now();
  const sparse = await runWallModel(client, { pageSize: 1 });
  const dense = await runWallModel(client, { pageSize: 30 });
  const elapsedMs = performance.now() - startedAt;
  const after = await rowCounts(client);
  check(sparse.queryCount === 11, "one-channel page uses eleven model queries");
  check(dense.queryCount === 11, "thirty-channel page uses eleven model queries");
  check(dense.page.length === 30, "dense page contains thirty authorized channels");
  check(dense.authority.omitted.some((row) => Number(row.channelId) === 1902), "malformed cross-Verse hierarchy is omitted");
  check(dense.messages.every((row) => row.channel_id != null), "room-only messages never enter channel batch");
  check(dense.messages.every((row) => Number(row.sender_verse_id) === 101), "foreign sender projection excluded by Verse bind");
  check(dense.presence.some((row) => Number(row.subaccount_id) === 5001), "fixture includes foreign presence negative");
  check(dense.activeMemberships.every((row) => Number(row.verse_id) === 101), "presence membership intersection is Verse-bound");
  check(dense.subaccounts.every((row) => Number(row.verse_id) === 101), "presence subaccount projection is Verse-bound");
  const outsiderMembership = (await client.query(
    "SELECT * FROM verse_memberships WHERE verse_id = 101 AND user_id = 1003",
  )).rows[0];
  const outsiderAuthority = evaluateChannelHubReadCandidates({
    verse: dense.verse,
    verseId: 101,
    actorUserId: 1003,
    membership: outsiderMembership,
    rooms: dense.authority.readable.map((row) => row.room).filter(
      (row, index, all) => all.findIndex((candidate) => Number(candidate.id) === Number(row.id)) === index,
    ),
    channels: dense.authority.readable.map((row) => row.channel),
    privateRoomMemberIds: [],
  });
  check(outsiderAuthority.readable.every(({ room }) => room.is_private !== true), "private outsider receives no private-room channel");
  assert.deepEqual(after, before, "wall reads changed no rows"); assertions += 1;

  await client.query("BEGIN READ ONLY");
  const plans = {
    latestMessage: await explain(client,
      "SELECT id, channel_id, created_at FROM verse_chat_messages WHERE channel_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1",
      [1001]),
    readMarker: await explain(client,
      "SELECT last_read_at FROM verse_chat_channel_reads WHERE channel_id = $1 AND user_id = $2",
      [1001, 1001]),
    presence: await explain(client,
      "SELECT subaccount_id FROM verse_chat_presence WHERE verse_type = $1 AND channel_key = $2 AND last_seen_at >= $3 ORDER BY last_seen_at DESC",
      ["aesthetic_club", "101:room 1:channel-1", "2026-07-21T11:59:00.000Z"]),
    rooms: await explain(client,
      "SELECT id FROM verse_chat_rooms WHERE verse_id = $1 AND status = 'active'",
      [101]),
    actorMembership: await explain(client,
      "SELECT subaccount_id FROM verse_memberships WHERE verse_id = $1 AND user_id = $2 AND status = 'active'",
      [101, 1001]),
    subaccount: await explain(client,
      "SELECT id FROM verse_sub_accounts WHERE verse_id = $1 AND id = $2",
      [101, 4001]),
  };
  await client.query("ROLLBACK");
  check(plans.latestMessage.indexNames.includes("idx_verse_chat_messages_channel"), "latest-message plan can use channel/time index");
  check(plans.readMarker.indexNames.includes("verse_chat_channel_reads_pkey"), "read marker plan uses actor/channel primary key");
  check(plans.presence.indexNames.includes("vcp_room_lastseen_idx"), "presence plan uses lane/window index");
  check(plans.rooms.indexNames.includes("verse_chat_rooms_verse_id_status_idx"), "room plan uses Verse/status index");
  check(plans.actorMembership.indexNames.includes("verse_memberships_verse_id_user_id_key"), "actor membership uses Verse/user unique index");
  check(
    plans.subaccount.indexNames.includes("verse_sub_accounts_pkey")
      || plans.subaccount.indexNames.includes("idx_verse_sub_accounts_verse_id"),
    "subaccount bind is indexed",
  );

  process.stdout.write(`${JSON.stringify({
    verdict: "PASS",
    assertions,
    fixture: counts,
    queryCounts: { oneChannel: sparse.queryCount, thirtyChannels: dense.queryCount },
    informationalElapsedMs: Number(elapsedMs.toFixed(2)),
    plans,
    zeroRowMutation: true,
    migrationRequired: false,
  }, null, 2)}\n`);
} finally {
  try { await client.end(); } catch { /* noop */ }
  try { await engine.stop(); } catch { /* noop */ }
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* noop */ }
}
