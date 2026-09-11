#!/usr/bin/env node
// Phase 4A-R5A — disposable production-shaped PostgreSQL/query-plan proof.
// Boots embedded PostgreSQL only; never reads or writes production.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "channel-hub-r5a-pg-"));
const port = 55000 + Math.floor(Math.random() * 8_000);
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
    CREATE TABLE verse_chat_rooms (
      id bigint PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      is_private boolean NOT NULL DEFAULT false,
      status text NOT NULL
    );
    CREATE INDEX verse_chat_rooms_verse_id_status_idx ON verse_chat_rooms(verse_id,status);
    CREATE TABLE verse_chat_channels (
      id bigint PRIMARY KEY,
      room_id bigint NOT NULL REFERENCES verse_chat_rooms(id),
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      read_policy text NOT NULL,
      status text NOT NULL
    );
    CREATE INDEX idx_verse_chat_channels_verse ON verse_chat_channels(verse_id);
    CREATE TABLE verse_chat_room_members (
      room_id bigint NOT NULL,
      user_id bigint NOT NULL,
      status text NOT NULL,
      PRIMARY KEY(room_id,user_id)
    );
    CREATE TABLE verse_sub_accounts (
      id bigint PRIMARY KEY,
      user_id bigint NOT NULL,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      profiledata jsonb
    );
    CREATE INDEX idx_verse_sub_accounts_verse_id ON verse_sub_accounts(verse_id);
    CREATE UNIQUE INDEX verse_sub_accounts_user_verse_uniq
      ON verse_sub_accounts(user_id,verse_id);
    CREATE TABLE verse_memberships (
      id bigint PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      user_id bigint NOT NULL,
      role text NOT NULL,
      subaccount_id bigint REFERENCES verse_sub_accounts(id),
      status text NOT NULL,
      UNIQUE(verse_id,user_id)
    );
    CREATE INDEX idx_verse_memberships_verse_id ON verse_memberships(verse_id);
    CREATE INDEX idx_verse_memberships_user_id_status ON verse_memberships(user_id,status);
    CREATE TABLE verse_chat_presence (
      verse_type text NOT NULL,
      channel_key text NOT NULL,
      subaccount_id bigint NOT NULL,
      last_seen_at timestamptz NOT NULL,
      PRIMARY KEY(verse_type,channel_key,subaccount_id)
    );
    CREATE INDEX vcp_room_lastseen_idx
      ON verse_chat_presence(verse_type,channel_key,last_seen_at DESC);
    CREATE TABLE verse_resources (
      id uuid PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      resource_type text NOT NULL,
      title text NOT NULL,
      visibility text NOT NULL,
      status text NOT NULL,
      moderation_status text NOT NULL,
      created_at timestamptz NOT NULL
    );
    CREATE INDEX verse_resources_verse_idx ON verse_resources(verse_id);
    CREATE INDEX verse_resources_verse_status_idx ON verse_resources(verse_id,status);
    CREATE INDEX verse_resources_verse_visibility_idx ON verse_resources(verse_id,visibility);
    CREATE INDEX verse_resources_verse_moderation_idx ON verse_resources(verse_id,moderation_status);
    CREATE TABLE verse_resource_links (
      id uuid PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES verses(verse_id),
      resource_id uuid NOT NULL REFERENCES verse_resources(id),
      scope_type text NOT NULL,
      scope_id text,
      access_restriction text
    );
    CREATE INDEX verse_resource_links_verse_idx ON verse_resource_links(verse_id);
    CREATE INDEX verse_resource_links_resource_idx ON verse_resource_links(resource_id);
    CREATE INDEX verse_resource_links_scope_idx
      ON verse_resource_links(verse_id,scope_type,scope_id);
    CREATE TABLE verse_chat_messages (
      id uuid PRIMARY KEY,
      room_id bigint NOT NULL,
      channel_id bigint NOT NULL,
      content text NOT NULL,
      created_at timestamptz NOT NULL
    );
    CREATE INDEX idx_verse_chat_messages_channel
      ON verse_chat_messages(channel_id,created_at DESC);
    CREATE TABLE verse_channel_pins (
      id bigint PRIMARY KEY,
      channel_id bigint NOT NULL,
      verse_id bigint NOT NULL,
      message_id uuid,
      kind text NOT NULL,
      title text,
      body text,
      sort_index integer NOT NULL,
      pinned_at timestamptz NOT NULL
    );
    CREATE INDEX idx_verse_channel_pins_channel
      ON verse_channel_pins(channel_id,sort_index,pinned_at DESC);
    CREATE INDEX idx_verse_channel_pins_verse ON verse_channel_pins(verse_id);
    CREATE TABLE moderation_subject_state (
      subject_type text NOT NULL,
      subject_id text NOT NULL,
      visibility_state text NOT NULL,
      decision_state text,
      PRIMARY KEY(subject_type,subject_id)
    );
  `);
  await client.query(`
    INSERT INTO verses VALUES
      (101,1001,'channel_hub','active',false),
      (102,2001,'channel_hub','active',false);
    INSERT INTO verse_chat_rooms VALUES
      (201,101,false,'active'),
      (202,101,true,'active'),
      (301,102,false,'active');
    INSERT INTO verse_chat_channels VALUES
      (401,201,101,'members','active'),
      (402,202,101,'members','active'),
      (501,301,102,'members','active');
    INSERT INTO verse_chat_room_members VALUES (202,1001,'active');
    INSERT INTO verse_sub_accounts(id,user_id,verse_id,profiledata)
    SELECT 10000+n,1000+n,101,jsonb_build_object(
      'displayName','Member '||n,
      'email','private-'||n||'@invalid.test'
    ) FROM generate_series(1,100)n;
    INSERT INTO verse_sub_accounts(id,user_id,verse_id,profiledata)
    SELECT 20000+n,2000+n,102,jsonb_build_object('displayName','Foreign '||n)
    FROM generate_series(1,100)n;
    INSERT INTO verse_memberships(id,verse_id,user_id,role,subaccount_id,status)
    SELECT n,101,1000+n,
      CASE WHEN n=1 THEN 'owner' WHEN n%10=0 THEN 'mod' ELSE 'member' END,
      10000+n,CASE WHEN n>96 THEN 'inactive' ELSE 'active' END
    FROM generate_series(1,100)n;
    INSERT INTO verse_memberships(id,verse_id,user_id,role,subaccount_id,status)
    SELECT 100+n,102,2000+n,CASE WHEN n=1 THEN 'owner' ELSE 'member' END,
      20000+n,'active'
    FROM generate_series(1,100)n;
    INSERT INTO verse_chat_presence VALUES
      ('channel_hub','101:201:401',10001,timestamptz '2026-07-23 17:59:55+00'),
      ('channel_hub','101:202:402',10001,timestamptz '2026-07-23 17:59:50+00'),
      ('channel_hub','101:201:401',10002,timestamptz '2026-07-23 17:57:00+00'),
      ('channel_hub','101:201:401',20001,timestamptz '2026-07-23 17:59:55+00');
    INSERT INTO verse_resources
    SELECT md5('resource-'||n)::uuid,101,
      CASE WHEN n%10=0 THEN 'file' ELSE 'link' END,
      'Resource '||n,'members','active','clean',
      timestamptz '2026-07-23 17:00:00+00' + (n||' seconds')::interval
    FROM generate_series(1,100)n;
    INSERT INTO verse_resource_links
    SELECT md5('link-'||n)::uuid,101,md5('resource-'||n)::uuid,
      CASE WHEN n<=50 THEN 'verse' ELSE 'channel' END,
      CASE WHEN n<=50 THEN NULL ELSE '401' END,NULL
    FROM generate_series(1,100)n;
    INSERT INTO verse_resources VALUES
      (md5('foreign-resource')::uuid,102,'link','Foreign','members','active','clean',now());
    INSERT INTO verse_resource_links VALUES
      (md5('foreign-link')::uuid,102,md5('foreign-resource')::uuid,'channel','501',NULL);
    INSERT INTO verse_chat_messages
    SELECT md5('pin-message-'||n)::uuid,
      CASE WHEN n=5 THEN 301 ELSE 201 END,
      CASE WHEN n=5 THEN 501 ELSE 401 END,
      'Pinned message '||n,
      timestamptz '2026-07-23 17:00:00+00' + (n||' seconds')::interval
    FROM generate_series(1,98)n;
    INSERT INTO verse_channel_pins
    SELECT n,401,101,
      CASE WHEN n<=2 THEN NULL ELSE md5('pin-message-'||(n-2))::uuid END,
      CASE WHEN n=1 THEN 'note' WHEN n=2 THEN 'rule' ELSE 'message' END,
      CASE WHEN n=2 THEN 'Rules' ELSE NULL END,
      CASE WHEN n=1 THEN 'Pinned note' WHEN n=2 THEN 'Pinned rule' ELSE NULL END,
      n,timestamptz '2026-07-23 17:00:00+00' + (n||' seconds')::interval
    FROM generate_series(1,100)n;
    INSERT INTO moderation_subject_state VALUES
      ('verse_chat_message',md5('pin-message-4')::uuid::text,'hidden','removed');
    ANALYZE;
  `);
}

async function counts(client) {
  const tables = [
    "verses", "verse_memberships", "verse_sub_accounts", "verse_chat_presence",
    "verse_resources", "verse_resource_links", "verse_channel_pins",
    "verse_chat_messages", "moderation_subject_state",
  ];
  const out = {};
  for (const table of tables) {
    out[table] = Number((await client.query(`SELECT count(*)::int n FROM ${table}`)).rows[0].n);
  }
  return out;
}

async function peopleProjectionQueries(client, pageSize) {
  let queryCount = 0;
  const q = async (sql, params = []) => {
    queryCount += 1;
    return client.query(sql, params);
  };
  await q("SELECT * FROM verses WHERE verse_id=$1", [101]);
  await q("SELECT * FROM verse_memberships WHERE verse_id=$1 AND user_id=$2 AND status='active'", [101, 1001]);
  await q("SELECT * FROM verse_chat_rooms WHERE verse_id=$1 AND status='active' LIMIT 51", [101]);
  await q("SELECT * FROM verse_chat_channels WHERE verse_id=$1 AND status='active' LIMIT 501", [101]);
  await q("SELECT * FROM verse_chat_room_members WHERE user_id=$1 AND status='active' AND room_id=ANY($2::bigint[]) LIMIT 51", [1001, [202]]);
  const count = await q("SELECT count(*)::int n FROM verse_memberships WHERE verse_id=$1 AND status='active'", [101]);
  const page = await q(
    "SELECT * FROM verse_memberships WHERE verse_id=$1 AND status='active' AND id>$2 ORDER BY id LIMIT $3",
    [101, 0, pageSize + 1],
  );
  const presence = await q(
    `SELECT * FROM verse_chat_presence
      WHERE verse_type=$1 AND channel_key=ANY($2::text[]) AND last_seen_at >= $3
      ORDER BY last_seen_at DESC LIMIT 1001`,
    ["channel_hub", ["101:201:401", "101:202:402"], "2026-07-23T17:59:00.000Z"],
  );
  const pageIds = page.rows.slice(0, pageSize).map((row) => row.subaccount_id);
  const presenceIds = [...new Set(presence.rows.map((row) => row.subaccount_id))];
  await q("SELECT * FROM verse_sub_accounts WHERE verse_id=$1 AND id=ANY($2::bigint[]) LIMIT $3", [101, pageIds, pageSize + 1]);
  const presenceMemberships = await q(
    "SELECT * FROM verse_memberships WHERE verse_id=$1 AND status='active' AND subaccount_id=ANY($2::bigint[]) LIMIT 1001",
    [101, presenceIds],
  );
  const presenceSubaccounts = await q(
    "SELECT * FROM verse_sub_accounts WHERE verse_id=$1 AND id=ANY($2::bigint[]) LIMIT 1001",
    [101, presenceIds],
  );
  const validPresenceIds = new Set(presenceMemberships.rows
    .filter((membership) => presenceSubaccounts.rows.some((subaccount) => (
      Number(subaccount.id) === Number(membership.subaccount_id)
      && Number(subaccount.user_id) === Number(membership.user_id)
      && Number(subaccount.verse_id) === 101
    )))
    .map((row) => Number(row.subaccount_id)));
  return {
    queryCount,
    membershipCount: Number(count.rows[0].n),
    page: page.rows.slice(0, pageSize),
    presence: presence.rows,
    validPresenceIds,
  };
}

async function materialProjectionQueries(client, pageSize) {
  let queryCount = 0;
  const q = async (sql, params = []) => {
    queryCount += 1;
    return client.query(sql, params);
  };
  const verseLinks = await q(
    "SELECT * FROM verse_resource_links WHERE verse_id=$1 AND scope_type='verse' AND scope_id IS NULL ORDER BY id LIMIT 501",
    [101],
  );
  const channelLinks = await q(
    "SELECT * FROM verse_resource_links WHERE verse_id=$1 AND scope_type='channel' AND scope_id=$2 ORDER BY id LIMIT 501",
    [101, "401"],
  );
  const page = [...verseLinks.rows, ...channelLinks.rows].slice(0, pageSize);
  const resources = await q(
    `SELECT * FROM verse_resources
      WHERE verse_id=$1 AND id=ANY($2::uuid[]) AND status='active'
        AND moderation_status='clean' AND visibility=ANY($3::text[])
      LIMIT $4`,
    [101, page.map((row) => row.resource_id), ["members", "public"], pageSize + 1],
  );
  return { queryCount, links: page, resources: resources.rows };
}

async function referenceProjectionQueries(client, pageSize) {
  let queryCount = 0;
  const q = async (sql, params = []) => {
    queryCount += 1;
    return client.query(sql, params);
  };
  const pins = await q(
    "SELECT * FROM verse_channel_pins WHERE verse_id=$1 AND channel_id=$2 ORDER BY id LIMIT 501",
    [101, 401],
  );
  const page = pins.rows.slice(0, pageSize);
  const messageIds = page.map((row) => row.message_id).filter(Boolean);
  const messages = await q(
    "SELECT * FROM verse_chat_messages WHERE room_id=$1 AND channel_id=$2 AND id=ANY($3::uuid[]) LIMIT 51",
    [201, 401, messageIds],
  );
  const moderation = await q(
    "SELECT * FROM moderation_subject_state WHERE subject_type='verse_chat_message' AND subject_id=ANY($1::text[]) LIMIT 51",
    [messageIds.map(String)],
  );
  return { queryCount, pins: page, messages: messages.rows, moderation: moderation.rows };
}

await engine.initialise();
await engine.start();
await engine.createDatabase("channel_hub_r5a");
const client = new pg.Client({
  host: "localhost",
  port,
  user: "postgres",
  password: "postgres",
  database: "channel_hub_r5a",
});

try {
  await client.connect();
  await seed(client);
  const fixture = await counts(client);
  check(fixture.verses === 2, "fixture has two Verses");
  check(fixture.verse_memberships === 200, "fixture has 200 memberships");
  check(fixture.verse_sub_accounts === 200, "fixture has 200 subaccounts");
  check(fixture.verse_resource_links === 101, "fixture has 100 in-scope and one foreign placement");
  check(fixture.verse_channel_pins === 100, "fixture has 100 pins");

  const before = await counts(client);
  await client.query("BEGIN READ ONLY");
  const peopleOne = await peopleProjectionQueries(client, 1);
  const peopleForty = await peopleProjectionQueries(client, 40);
  const materialOne = await materialProjectionQueries(client, 1);
  const materialForty = await materialProjectionQueries(client, 40);
  const referenceOne = await referenceProjectionQueries(client, 1);
  const referenceForty = await referenceProjectionQueries(client, 40);
  await client.query("ROLLBACK");

  check(peopleOne.queryCount === 11 && peopleForty.queryCount === 11, "People query count is fixed at eleven");
  check(materialOne.queryCount === 3 && materialForty.queryCount === 3, "Material projection query count is fixed at three");
  check(referenceOne.queryCount === 3 && referenceForty.queryCount === 3, "Reference projection query count is fixed at three");
  check(peopleForty.membershipCount === 96, "inactive memberships are excluded from the total");
  check(peopleForty.validPresenceIds.size === 1 && peopleForty.validPresenceIds.has(10001), "presence is deduplicated and Verse-bound");
  check(peopleForty.presence.some((row) => Number(row.subaccount_id) === 20001), "foreign presence negative exists before binding");
  check(materialForty.links.every((row) => Number(row.verse_id) === 101), "foreign placement is excluded");
  check(materialForty.resources.every((row) => Number(row.verse_id) === 101), "Resource Core batch is Verse-bound");
  check(referenceForty.messages.every((row) => Number(row.room_id) === 201 && Number(row.channel_id) === 401), "foreign message coordinate is excluded");
  check(referenceForty.moderation.length === 1, "moderation tombstone state is batch-readable");
  assert.deepEqual(await counts(client), before, "context reads changed no rows"); assertions += 1;

  await client.query("BEGIN READ ONLY");
  const plans = {
    membershipPage: await explain(client,
      "SELECT id FROM verse_memberships WHERE verse_id=$1 AND status='active' AND id>$2 ORDER BY id LIMIT 41",
      [101, 0]),
    actorMembership: await explain(client,
      "SELECT id FROM verse_memberships WHERE verse_id=$1 AND user_id=$2 AND status='active'",
      [101, 1001]),
    subaccountBatch: await explain(client,
      "SELECT id FROM verse_sub_accounts WHERE verse_id=$1 AND id=ANY($2::bigint[])",
      [101, [10001, 10002]]),
    presenceWindow: await explain(client,
      "SELECT subaccount_id FROM verse_chat_presence WHERE verse_type=$1 AND channel_key=$2 AND last_seen_at >= $3 ORDER BY last_seen_at DESC",
      ["channel_hub", "101:201:401", "2026-07-23T17:59:00.000Z"]),
    placementScope: await explain(client,
      "SELECT id FROM verse_resource_links WHERE verse_id=$1 AND scope_type=$2 AND scope_id=$3",
      [101, "channel", "401"]),
    resourceBatch: await explain(client,
      "SELECT id FROM verse_resources WHERE verse_id=$1 AND status='active' AND id=ANY($2::uuid[])",
      [101, [
        "00000000-0000-4000-8000-000000000001",
        "00000000-0000-4000-8000-000000000002",
      ]]),
    pins: await explain(client,
      "SELECT id FROM verse_channel_pins WHERE verse_id=$1 AND channel_id=$2 ORDER BY sort_index,pinned_at DESC",
      [101, 401]),
    messages: await explain(client,
      "SELECT id FROM verse_chat_messages WHERE room_id=$1 AND channel_id=$2 AND id=ANY($3::uuid[])",
      [201, 401, [
        "00000000-0000-4000-8000-000000000003",
        "00000000-0000-4000-8000-000000000004",
      ]]),
  };
  await client.query("ROLLBACK");
  check(
    plans.actorMembership.indexNames.includes("verse_memberships_verse_id_user_id_key")
      || plans.actorMembership.indexNames.includes("idx_verse_memberships_user_id_status"),
    "actor membership uses an existing actor/status or Verse/user index",
  );
  check(
    plans.membershipPage.indexNames.includes("verse_memberships_pkey")
      || plans.membershipPage.indexNames.includes("idx_verse_memberships_verse_id"),
    "membership page uses an existing index",
  );
  check(
    plans.subaccountBatch.indexNames.includes("verse_sub_accounts_pkey")
      || plans.subaccountBatch.indexNames.includes("idx_verse_sub_accounts_verse_id"),
    "subaccount batch uses an existing index",
  );
  check(plans.presenceWindow.indexNames.includes("vcp_room_lastseen_idx"), "presence uses lane/window index");
  check(plans.placementScope.indexNames.includes("verse_resource_links_scope_idx"), "placement uses existing scope index");
  check(
    plans.resourceBatch.indexNames.includes("verse_resources_pkey")
      || plans.resourceBatch.indexNames.includes("verse_resources_verse_status_idx"),
    "resource batch uses existing Resource Core indexes",
  );
  check(
    plans.pins.indexNames.includes("idx_verse_channel_pins_channel")
      || plans.pins.indexNames.includes("idx_verse_channel_pins_verse"),
    "pins use an existing channel/order or Verse index",
  );
  check(plans.messages.indexNames.includes("verse_chat_messages_pkey"), "message batch uses message primary key");

  process.stdout.write(`${JSON.stringify({
    verdict: "PASS",
    assertions,
    fixture,
    queryCounts: {
      people: { one: peopleOne.queryCount, forty: peopleForty.queryCount },
      materialProjection: { one: materialOne.queryCount, forty: materialForty.queryCount },
      referenceProjection: { one: referenceOne.queryCount, forty: referenceForty.queryCount },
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
