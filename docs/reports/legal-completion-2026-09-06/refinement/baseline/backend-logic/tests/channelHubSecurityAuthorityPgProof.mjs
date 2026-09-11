// =====================================================================
// Channel Hub Phase 4A-S — five-table PostgreSQL security proof
// =====================================================================
//
// Boots a real, disposable embedded PostgreSQL cluster.  Production is never
// contacted.  The proof runs the reviewed migration over both:
//   1. an upgrade-from-current shape carrying Supabase-style broad defaults,
//      broad API-role grants, a permissive drift policy, and existing rows;
//   2. a clean-install shape with the same production-shaped tables/rows.
//
// It proves exact table/sequence ACLs, forced RLS + zero policies, all
// anon/authenticated DML denials, exact service_role positives/negatives,
// owner/SECURITY DEFINER continuity, hardened future defaults, repeat apply,
// Config Core isolation, and byte-stable protected-row hashes.
//
// Run:
//   node backend-logic/tests/channelHubSecurityAuthorityPgProof.mjs

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import {
  CHAT_AUTHORITY_CODES,
  ChannelHubChatAuthorityError,
  createChannelHubChatAuthority,
} from "../verseArch/services/channelHubChatAuthority.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoSql = (name) => path.resolve(__dirname, "../scripts/sql", name);
const MIGRATION_PATH = repoSql("2026-07-18_channel_hub_security_authority_closure.sql");
const RESOURCE_CHAIN = [
  repoSql("2026-06-20_verse_resources.sql"),
  repoSql("2026-06-21_verse_resource_private_storage.sql"),
  repoSql("2026-06-23_verse_resource_adapter_scopes.sql"),
];
const MIGRATION_SQL = fs.readFileSync(MIGRATION_PATH, "utf8");
const MIGRATION_SHA256 = createHash("sha256").update(MIGRATION_SQL).digest("hex");

const PROTECTED = [
  "verse_resources",
  "verse_resource_links",
  "verse_moderation_reports",
  "verse_moderation_actions",
  "verse_audit_events",
];
const PRIVILEGES = ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"];
const SERVICE_EXPECTED = {
  verse_resources: new Set(["SELECT", "INSERT", "UPDATE"]),
  verse_resource_links: new Set(["SELECT", "INSERT", "DELETE"]),
  verse_moderation_reports: new Set(["SELECT", "INSERT", "UPDATE", "DELETE"]),
  verse_moderation_actions: new Set(["SELECT", "INSERT"]),
  verse_audit_events: new Set(["SELECT", "INSERT"]),
};

let passed = 0;
let failed = 0;
const failures = [];
let directDenials = 0;

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    console.error(`  ✗ ${name}\n      ${error?.stack || error?.message || error}`);
  }
}

function highPort() {
  return 55000 + Math.floor(Math.random() * 8000);
}

async function expectRoleDenied(client, role, query, expectedCode = "42501") {
  await client.query("BEGIN");
  try {
    await client.query(`SET LOCAL ROLE ${role}`);
    let caught = null;
    try {
      await client.query(query);
    } catch (error) {
      caught = error;
    }
    assert.ok(caught, `${role} unexpectedly succeeded: ${query}`);
    assert.equal(caught.code, expectedCode, `${role} denial code for ${query}`);
    directDenials += 1;
  } finally {
    await client.query("ROLLBACK");
  }
}

async function asRoleRollback(client, role, fn) {
  await client.query("BEGIN");
  try {
    await client.query(`SET LOCAL ROLE ${role}`);
    return await fn();
  } finally {
    await client.query("ROLLBACK");
  }
}

async function protectedSnapshot(db) {
  const snapshot = {};
  for (const table of PROTECTED) {
    const rows = (await db.query(`SELECT to_jsonb(t) AS row FROM public.${table} t ORDER BY id::text`)).rows;
    snapshot[table] = {
      count: rows.length,
      sha256: createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
    };
  }
  return snapshot;
}

async function configCoreSentinel(db) {
  const table = (await db.query(`
    SELECT c.relrowsecurity AS rls,
           c.relforcerowsecurity AS force_rls,
           has_table_privilege('service_role', c.oid, 'SELECT') AS svc_select,
           has_table_privilege('service_role', c.oid, 'INSERT') AS svc_insert,
           has_table_privilege('anon', c.oid, 'SELECT') AS anon_select,
           has_table_privilege('authenticated', c.oid, 'SELECT') AS auth_select
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'verse_configs'
  `)).rows[0];
  const fn = (await db.query(`
    SELECT has_function_privilege('service_role', 'public._config_core_wrapper_probe()', 'EXECUTE') AS svc,
           has_function_privilege('anon', 'public._config_core_wrapper_probe()', 'EXECUTE') AS anon,
           has_function_privilege('authenticated', 'public._config_core_wrapper_probe()', 'EXECUTE') AS auth
  `)).rows[0];
  return { table, fn };
}

async function setupSchema(db, { vulnerable }) {
  await db.query("CREATE EXTENSION IF NOT EXISTS pgcrypto");
  await db.query("GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role, backend_executor");

  if (vulnerable) {
    // Production parity: Supabase API roles received explicit broad default
    // grants, so a PUBLIC-only revoke would be an invalid proof.
    await db.query("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO anon, authenticated, service_role");
    await db.query("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO anon, authenticated, service_role");
    await db.query("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role");
  }

  await db.query(`
    CREATE TABLE public.verse_recipe_instances (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid()
    );
    CREATE TABLE public.verses (
      verse_id bigint PRIMARY KEY,
      owner_user_id bigint NOT NULL,
      status text NOT NULL DEFAULT 'active'
    );
    CREATE TABLE public.verse_configs (
      verse_id bigint PRIMARY KEY,
      config jsonb NOT NULL DEFAULT '{}'::jsonb
    );
    CREATE TABLE public.verse_sub_accounts (
      id bigint PRIMARY KEY,
      user_id bigint NOT NULL,
      verse_id bigint NOT NULL
    );
    CREATE TABLE public.verse_memberships (
      id bigint PRIMARY KEY,
      verse_id bigint NOT NULL,
      user_id bigint NOT NULL,
      role text,
      subaccount_id bigint,
      status text NOT NULL,
      joined_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (verse_id, user_id)
    );
    CREATE TABLE public.verse_chat_rooms (
      id bigint PRIMARY KEY,
      verse_id bigint NOT NULL,
      name text NOT NULL,
      is_private boolean NOT NULL DEFAULT false,
      status text NOT NULL DEFAULT 'active'
    );
    CREATE TABLE public.verse_chat_channels (
      id bigint PRIMARY KEY,
      verse_id bigint NOT NULL,
      room_id bigint NOT NULL REFERENCES public.verse_chat_rooms(id),
      slug text NOT NULL,
      read_policy text NOT NULL DEFAULT 'members',
      write_policy text NOT NULL DEFAULT 'members',
      posting_mode text NOT NULL DEFAULT 'free',
      status text NOT NULL DEFAULT 'active'
    );
    CREATE TABLE public.verse_chat_room_members (
      id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      room_id bigint NOT NULL,
      user_id bigint NOT NULL,
      status text NOT NULL DEFAULT 'active',
      UNIQUE (room_id, user_id)
    );
    CREATE TABLE public.verse_chat_messages (
      id text PRIMARY KEY,
      room_id bigint NOT NULL,
      channel_id bigint,
      sender_subaccount_id bigint
    );
    CREATE TABLE public.verse_chat_channel_reads (
      channel_id bigint NOT NULL,
      user_id bigint NOT NULL,
      verse_id bigint NOT NULL,
      last_read_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (channel_id, user_id)
    );
    CREATE TABLE public.verse_channel_pins (
      id bigint PRIMARY KEY,
      channel_id bigint NOT NULL,
      verse_id bigint NOT NULL,
      title text
    );
    CREATE TABLE public.verse_channel_access_requests (
      id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL,
      channel_id bigint NOT NULL,
      user_id bigint NOT NULL,
      note text,
      status text NOT NULL DEFAULT 'pending',
      requested_at timestamptz NOT NULL DEFAULT now(),
      resolved_at timestamptz,
      resolved_by bigint
    );
    GRANT SELECT ON TABLE public.verse_chat_rooms, public.verse_chat_channels TO service_role;
  `);

  // Use the real Resource migration chain, not a hand-built Resource fixture.
  for (const sqlPath of RESOURCE_CHAIN) {
    await db.query(fs.readFileSync(sqlPath, "utf8"));
  }

  // The original moderation/audit create migration is not present in this
  // checkout.  These definitions reproduce every column/constraint exercised
  // by the current backend and the live catalog's identity-backed ID posture.
  await db.query(`
    CREATE TABLE public.verse_moderation_reports (
      id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL,
      channel_id bigint,
      room_id bigint,
      message_id text,
      reported_user_id bigint,
      reporter_user_id bigint NOT NULL,
      target_type text NOT NULL,
      reason text NOT NULL,
      details text,
      status text NOT NULL DEFAULT 'open',
      severity text NOT NULL DEFAULT 'normal',
      assigned_to_user_id bigint,
      resolution_note text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE public.verse_moderation_actions (
      id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      report_id bigint NOT NULL REFERENCES public.verse_moderation_reports(id) ON DELETE CASCADE,
      verse_id bigint NOT NULL,
      actor_user_id bigint NOT NULL,
      action text NOT NULL,
      from_status text,
      to_status text,
      note text,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE public.verse_audit_events (
      id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL,
      actor_user_id bigint,
      event_type text NOT NULL,
      entity_type text,
      entity_id text,
      summary text NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX verse_moderation_reports_verse_idx ON public.verse_moderation_reports(verse_id);
    CREATE INDEX verse_moderation_actions_verse_idx ON public.verse_moderation_actions(verse_id);
    CREATE INDEX verse_audit_events_verse_idx ON public.verse_audit_events(verse_id);
  `);

  // Existing Config Core posture is a regression sentinel: FORCE RLS,
  // service_role SELECT-only, and one sealed SECURITY DEFINER wrapper.
  await db.query(`
    ALTER TABLE public.verse_configs ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.verse_configs FORCE ROW LEVEL SECURITY;
    REVOKE ALL PRIVILEGES ON TABLE public.verse_configs FROM PUBLIC, anon, authenticated, service_role;
    GRANT SELECT ON TABLE public.verse_configs TO service_role;

    CREATE FUNCTION public._config_core_wrapper_probe()
      RETURNS integer
      LANGUAGE sql
      SECURITY DEFINER
      SET search_path = pg_catalog, public
      AS 'SELECT 1';
    REVOKE ALL ON FUNCTION public._config_core_wrapper_probe() FROM PUBLIC, anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION public._config_core_wrapper_probe() TO service_role;
  `);

  // Owner/function continuity probe.  It is executable only by a non-client
  // trusted test role; API roles never receive a bypass function.
  await db.query(`
    CREATE FUNCTION public._backend_owner_audit_probe(p_verse_id bigint)
      RETURNS bigint
      LANGUAGE sql
      SECURITY DEFINER
      SET search_path = pg_catalog, public
      AS 'INSERT INTO public.verse_audit_events(verse_id,event_type,summary) VALUES (p_verse_id,''proof.owner_function'',''aggregate-safe proof'') RETURNING id';
    REVOKE ALL ON FUNCTION public._backend_owner_audit_probe(bigint) FROM PUBLIC, anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION public._backend_owner_audit_probe(bigint) TO backend_executor;
  `);

  const resourceId = "00000000-0000-4000-8000-000000000101";
  await db.query(`
    INSERT INTO public.verses(verse_id, owner_user_id, status)
    VALUES
      (41001, 51001, 'active'),
      (42001, 52001, 'active'),
      (43001, 53001, 'archived');
    INSERT INTO public.verse_sub_accounts(id, user_id, verse_id)
    VALUES
      (61001, 51001, 41001),
      (61002, 51002, 41001),
      (61003, 51003, 41001),
      (61004, 51004, 41001),
      (61005, 51005, 42001),
      (61006, 51006, 41001),
      (61007, 51007, 41001),
      (62001, 52001, 42001),
      (62002, 52002, 42001);
    INSERT INTO public.verse_memberships(id, verse_id, user_id, role, subaccount_id, status)
    VALUES
      (71001, 41001, 51001, 'owner', 61001, 'active'),
      (71002, 41001, 51002, 'member', 61002, 'active'),
      (71003, 41001, 51003, 'moderator', 61003, 'active'),
      (71004, 41001, 51004, 'member', 61004, 'active'),
      (71005, 41001, 51005, 'member', 61005, 'active'),
      (71006, 41001, 51006, 'guest', 61006, 'active'),
      (71007, 41001, 51007, 'member', 61007, 'inactive'),
      (72001, 42001, 52001, 'owner', 62001, 'active'),
      (72002, 42001, 52002, 'member', 62002, 'active');
    INSERT INTO public.verse_chat_rooms(id, verse_id, name, is_private, status)
    VALUES
      (1001, 41001, 'main', false, 'active'),
      (1002, 41001, 'private', true, 'active'),
      (1003, 41001, 'archived-room', false, 'archived'),
      (2001, 42001, 'main', false, 'active');
    INSERT INTO public.verse_chat_channels
      (id, verse_id, room_id, slug, read_policy, write_policy, posting_mode, status)
    VALUES
      (10001, 41001, 1001, 'general', 'members', 'members', 'free', 'active'),
      (10002, 41001, 1002, 'private', 'members', 'members', 'free', 'active'),
      (10003, 41001, 1001, 'moderators', 'mod', 'mod', 'free', 'active'),
      (10004, 41001, 1001, 'announcements', 'members', 'members', 'announcements', 'active'),
      (10005, 41001, 1001, 'archived', 'members', 'members', 'free', 'archived'),
      (20001, 42001, 2001, 'general', 'members', 'members', 'free', 'active'),
      (20002, 42001, 1001, 'bad-hierarchy', 'members', 'members', 'free', 'active');
    INSERT INTO public.verse_chat_room_members(room_id, user_id, status)
    VALUES (1002, 51002, 'active'), (1002, 51004, 'removed');
    INSERT INTO public.verse_chat_messages(id, room_id, channel_id, sender_subaccount_id)
    VALUES
      ('message-a', 1001, 10001, 61002),
      ('message-a-room-only', 1001, NULL, 61002),
      ('message-b', 2001, 20001, 62002);
    INSERT INTO public.verse_chat_channel_reads(channel_id, user_id, verse_id)
    VALUES (20001, 52002, 42001);
    INSERT INTO public.verse_channel_pins(id, channel_id, verse_id, title)
    VALUES (81001, 10001, 41001, 'A pin'), (82001, 20001, 42001, 'B pin');
    INSERT INTO public.verse_channel_access_requests(id, verse_id, channel_id, user_id, status)
    VALUES
      (91001, 41001, 10003, 51002, 'pending'),
      (91002, 42001, 20001, 52002, 'pending'),
      (91003, 41001, 10003, 51002, 'approved');
    INSERT INTO public.verse_resources
      (id, verse_id, resource_type, title, url, visibility, status, moderation_status)
    VALUES
      ('${resourceId}', 41001, 'link', 'aggregate-safe fixture', 'https://example.invalid/', 'members', 'active', 'clean');
    INSERT INTO public.verse_resource_links
      (id, verse_id, resource_id, scope_type, scope_id)
    VALUES
      ('00000000-0000-4000-8000-000000000201', 41001, '${resourceId}', 'verse', NULL);
    INSERT INTO public.verse_moderation_reports
      (verse_id, reporter_user_id, target_type, reason, status)
    VALUES (41001, 51001, 'resource', 'proof', 'open');
    INSERT INTO public.verse_moderation_actions
      (report_id, verse_id, actor_user_id, action, to_status)
    VALUES (1, 41001, 51001, 'created', 'open');
    INSERT INTO public.verse_audit_events
      (verse_id, actor_user_id, event_type, summary)
    VALUES (41001, 51001, 'proof.seed', 'aggregate-safe fixture');
    INSERT INTO public.verse_configs(verse_id, config) VALUES (41001, '{"authority":"canonical"}'::jsonb);
  `);

  if (vulnerable) {
    // Positive control: a permissive policy exists before the migration.  RLS
    // remains disabled on this table, matching the source-verified P0.
    await db.query("CREATE POLICY _unsafe_upgrade_probe ON public.verse_resources FOR ALL TO authenticated USING (true) WITH CHECK (true)");
  }
}

function createPgAuthorityModel(db) {
  const one = async (sql, values) => (await db.query(sql, values)).rows[0] || null;
  return {
    fetchVerseById: (verseId) => one(
      "SELECT verse_id, owner_user_id, status FROM public.verses WHERE verse_id=$1",
      [verseId],
    ),
    getVerseRoomById: ({ roomId }) => one(
      "SELECT id, verse_id, name, is_private, status FROM public.verse_chat_rooms WHERE id=$1",
      [roomId],
    ),
    getVerseChannelById: ({ channelId }) => one(
      "SELECT id, verse_id, room_id, slug, read_policy, write_policy, posting_mode, status FROM public.verse_chat_channels WHERE id=$1",
      [channelId],
    ),
    getVerseChannelByRoomAndSlug: ({ roomId, slug }) => one(
      "SELECT id, verse_id, room_id, slug, read_policy, write_policy, posting_mode, status FROM public.verse_chat_channels WHERE room_id=$1 AND slug=$2",
      [roomId, slug],
    ),
    fetchActiveMembership: (verseId, userId) => one(
      "SELECT id, verse_id, user_id, role, subaccount_id, status FROM public.verse_memberships WHERE verse_id=$1 AND user_id=$2 AND status='active'",
      [verseId, userId],
    ),
    isRoomMember: async ({ roomId, userId }) => Boolean(await one(
      "SELECT id FROM public.verse_chat_room_members WHERE room_id=$1 AND user_id=$2 AND status='active'",
      [roomId, userId],
    )),
    fetchSubAccountById: ({ subAccId }) => one(
      "SELECT id, user_id, verse_id FROM public.verse_sub_accounts WHERE id=$1",
      [subAccId],
    ),
    getVerseChatMessageById: ({ messageId }) => one(
      "SELECT id, room_id, channel_id, sender_subaccount_id FROM public.verse_chat_messages WHERE id=$1",
      [messageId],
    ),
  };
}

async function expectAuthorityFailure(fn, code, httpStatus) {
  let caught = null;
  try {
    await fn();
  } catch (error) {
    caught = error;
  }
  assert.ok(caught instanceof ChannelHubChatAuthorityError, "expected typed authority denial");
  assert.equal(caught.code, code);
  assert.equal(caught.httpStatus, httpStatus);
  assert.doesNotMatch(caught.message, /41001|42001|10001|20001|message-[ab]/, "denial is content-minimizing");
}

async function relationalMutationSnapshot(db) {
  const tables = [
    "verse_chat_messages",
    "verse_chat_channel_reads",
    "verse_channel_pins",
    "verse_channel_access_requests",
  ];
  const snapshot = {};
  for (const table of tables) {
    const rows = (await db.query(
      `SELECT to_jsonb(t) AS row FROM public.${table} t ORDER BY to_jsonb(t)::text`,
    )).rows;
    snapshot[table] = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  }
  return snapshot;
}

async function assertRelationalAuthorityAndMutations(db) {
  const before = await relationalMutationSnapshot(db);
  const resolve = createChannelHubChatAuthority({ model: createPgAuthorityModel(db) });
  const base = {
    requestVerseId: 41001,
    roomId: 1001,
    channelId: 10001,
  };

  const member = await resolve({ ...base, actorUserId: 51002, action: "read" });
  assert.equal(member.role, "member");
  assert.equal(member.verseId, 41001);
  assert.equal(member.channel.id, "10001");
  await resolve({ ...base, actorUserId: 51002, action: "write", senderSubaccountId: 61002 });
  await resolve({ ...base, actorUserId: 51003, channelId: 10003, action: "write", senderSubaccountId: 61003 });
  await resolve({ ...base, actorUserId: 51001, channelId: 10004, action: "write", senderSubaccountId: 61001 });
  await resolve({ ...base, actorUserId: 51002, roomId: 1002, channelId: 10002, action: "read" });
  await resolve({ ...base, actorUserId: 51002, channelId: 10003, action: "access_request" });
  await resolve({
    requestVerseId: "41001",
    actorUserId: "51002",
    roomId: "1001",
    action: "read",
    replyToMessageId: "message-a-room-only",
  });

  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51001, roomId: 2001, channelId: 20001, action: "read" }),
    CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE,
    404,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51001, channelId: 20002, action: "read" }),
    CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE,
    404,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 59999, action: "read" }),
    CHAT_AUTHORITY_CODES.ACCESS_DENIED,
    403,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51007, action: "read" }),
    CHAT_AUTHORITY_CODES.ACCESS_DENIED,
    403,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51006, action: "read" }),
    CHAT_AUTHORITY_CODES.ACCESS_DENIED,
    403,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51004, roomId: 1002, channelId: 10002, action: "read" }),
    CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE,
    404,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51002, channelId: 10003, action: "read" }),
    CHAT_AUTHORITY_CODES.ACCESS_DENIED,
    403,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51002, channelId: 10004, action: "write", senderSubaccountId: 61002 }),
    CHAT_AUTHORITY_CODES.ACCESS_DENIED,
    403,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51005, action: "write", senderSubaccountId: 61005 }),
    CHAT_AUTHORITY_CODES.ACCESS_DENIED,
    403,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51002, action: "write", senderSubaccountId: 61003 }),
    CHAT_AUTHORITY_CODES.ACCESS_DENIED,
    403,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51002, action: "write", senderSubaccountId: 61002, replyToMessageId: "message-b" }),
    CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE,
    404,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51002, channelId: 10005, action: "read" }),
    CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE,
    404,
  );
  await expectAuthorityFailure(
    () => resolve({ ...base, actorUserId: 51002, channelId: 20001, action: "access_request" }),
    CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE,
    404,
  );

  await db.query("BEGIN");
  try {
    await resolve({ ...base, actorUserId: 51002, action: "read_marker", requireChannel: true });
    await db.query(`
      INSERT INTO public.verse_chat_channel_reads(channel_id,user_id,verse_id,last_read_at,updated_at)
      VALUES (10001,51002,41001,now(),now())
      ON CONFLICT (channel_id,user_id) DO UPDATE
        SET verse_id=EXCLUDED.verse_id,last_read_at=EXCLUDED.last_read_at,updated_at=EXCLUDED.updated_at
    `);
    const read = (await db.query(
      "SELECT verse_id FROM public.verse_chat_channel_reads WHERE channel_id=10001 AND user_id=51002",
    )).rows[0];
    assert.equal(read.verse_id, "41001");
    await expectAuthorityFailure(
      () => resolve({ ...base, actorUserId: 51002, roomId: 2001, channelId: 20001, action: "read_marker", requireChannel: true }),
      CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE,
      404,
    );
    assert.equal(Number((await db.query(
      "SELECT count(*) AS n FROM public.verse_chat_channel_reads WHERE channel_id=20001 AND user_id=51002",
    )).rows[0].n), 0);

    const foreignPin = await db.query(
      "DELETE FROM public.verse_channel_pins WHERE id=$1 AND verse_id=$2 RETURNING id",
      [82001, 41001],
    );
    assert.equal(foreignPin.rowCount, 0, "foreign pin is not deleted through request Verse scope");
    const ownPin = await db.query(
      "DELETE FROM public.verse_channel_pins WHERE id=$1 AND verse_id=$2 RETURNING id",
      [81001, 41001],
    );
    assert.equal(ownPin.rowCount, 1, "same-Verse pin delete remains functional");

    await resolve({ ...base, actorUserId: 51002, channelId: 10003, action: "access_request" });
    await db.query(`
      INSERT INTO public.verse_channel_access_requests(verse_id,channel_id,user_id,note,status)
      VALUES (41001,10003,51002,'proof','pending')
    `);
    const foreignRequest = await db.query(`
      UPDATE public.verse_channel_access_requests
         SET status='denied', resolved_by=51001, resolved_at=now()
       WHERE id=91002 AND verse_id=41001 AND status='pending'
       RETURNING id
    `);
    assert.equal(foreignRequest.rowCount, 0, "foreign access request cannot be resolved");
    const alreadyApproved = await db.query(`
      UPDATE public.verse_channel_access_requests
         SET status='denied', resolved_by=51001, resolved_at=now()
       WHERE id=91003 AND verse_id=41001 AND status='pending'
       RETURNING id
    `);
    assert.equal(alreadyApproved.rowCount, 0, "non-pending access request cannot be rewritten");
    const pending = await db.query(`
      UPDATE public.verse_channel_access_requests
         SET status='denied', resolved_by=51001, resolved_at=now()
       WHERE id=91001 AND verse_id=41001 AND status='pending'
       RETURNING id
    `);
    assert.equal(pending.rowCount, 1, "same-Verse pending denial remains functional");
  } finally {
    await db.query("ROLLBACK");
  }
  assert.deepEqual(await relationalMutationSnapshot(db), before, "authority proof leaves no partial writes");
}

async function assertMigrationHygiene() {
  const withoutComments = MIGRATION_SQL.replace(/--.*$/gm, "");
  assert.match(withoutComments, /^\s*BEGIN\s*;/i);
  assert.match(withoutComments, /SET\s+LOCAL\s+lock_timeout\s*=/i);
  assert.match(withoutComments, /SET\s+LOCAL\s+statement_timeout\s*=/i);
  assert.match(withoutComments, /COMMIT\s*;\s*$/i);
  assert.doesNotMatch(withoutComments, /\bINSERT\s+INTO\b/i, "migration must not insert rows");
  assert.doesNotMatch(withoutComments, /\bUPDATE\s+[\w.]+\s+SET\b/i, "migration must not update rows");
  assert.doesNotMatch(withoutComments, /\bDELETE\s+FROM\b/i, "migration must not delete rows");
}

async function assertRlsPoliciesAndAcls(db) {
  const rls = (await db.query(`
    SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = ANY($1)
     ORDER BY c.relname
  `, [PROTECTED])).rows;
  assert.equal(rls.length, PROTECTED.length);
  for (const row of rls) {
    assert.equal(row.relrowsecurity, true, `${row.relname}: RLS enabled`);
    assert.equal(row.relforcerowsecurity, true, `${row.relname}: RLS forced`);
  }
  const policyCount = Number((await db.query(`
    SELECT count(*) AS n FROM pg_policies
     WHERE schemaname = 'public' AND tablename = ANY($1)
  `, [PROTECTED])).rows[0].n);
  assert.equal(policyCount, 0, "protected tables have no client policy");

  const guard = (await db.query(`
    SELECT p.prosecdef,
           array_to_string(p.proconfig, ',') AS config,
           has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth,
           has_function_privilege('service_role', p.oid, 'EXECUTE') AS service,
           EXISTS (
             SELECT 1 FROM pg_trigger t
              WHERE t.tgrelid = 'public.verse_resource_links'::regclass
                AND t.tgname = 'verse_resource_links_authority_guard'
                AND NOT t.tgisinternal
           ) AS trigger_exists
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = 'enforce_verse_resource_link_authority'
  `)).rows[0];
  assert.ok(guard, "Resource placement authority trigger function exists");
  assert.equal(guard.prosecdef, false, "Resource authority function is SECURITY INVOKER");
  assert.match(guard.config || "", /search_path=/, "Resource authority function pins search_path");
  assert.equal(guard.anon, false);
  assert.equal(guard.auth, false);
  assert.equal(guard.service, false);
  assert.equal(guard.trigger_exists, true);
  const uniqueChannelPlacement = (await db.query(`
    SELECT i.indisunique,
           pg_get_expr(i.indpred, i.indrelid) AS predicate
      FROM pg_index i
      JOIN pg_class idx ON idx.oid = i.indexrelid
     WHERE idx.relname = 'verse_resource_links_channel_placement_uidx'
  `)).rows[0];
  assert.equal(uniqueChannelPlacement?.indisunique, true, "channel placement retry index is unique");
  assert.match(uniqueChannelPlacement?.predicate || "", /scope_type.*channel/i);

  for (const table of PROTECTED) {
    for (const role of ["anon", "authenticated"]) {
      for (const privilege of PRIVILEGES) {
        const allowed = (await db.query(
          "SELECT has_table_privilege($1, $2, $3) AS allowed",
          [role, `public.${table}`, privilege],
        )).rows[0].allowed;
        assert.equal(allowed, false, `${role}: no ${privilege} on ${table}`);
      }
    }
    for (const privilege of PRIVILEGES) {
      const allowed = (await db.query(
        "SELECT has_table_privilege('service_role', $1, $2) AS allowed",
        [`public.${table}`, privilege],
      )).rows[0].allowed;
      assert.equal(allowed, SERVICE_EXPECTED[table].has(privilege), `service_role ${table} ${privilege}`);
    }
    const publicUnsafe = (await db.query(`
      SELECT COALESCE(bool_or(a.grantee = 0 AND a.privilege_type = ANY($2)), false) AS unsafe
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        LEFT JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a ON true
       WHERE n.nspname = 'public' AND c.relname = $1
    `, [table, PRIVILEGES])).rows[0].unsafe;
    assert.equal(publicUnsafe, false, `PUBLIC has no unsafe grant on ${table}`);
  }
}

async function assertDirectClientDenials(client) {
  const operations = {
    verse_resources: {
      SELECT: "SELECT * FROM public.verse_resources LIMIT 1",
      INSERT: "INSERT INTO public.verse_resources(verse_id,resource_type,title,url) VALUES (41002,'link','x','https://example.invalid/x')",
      UPDATE: "UPDATE public.verse_resources SET title='x'",
      DELETE: "DELETE FROM public.verse_resources",
    },
    verse_resource_links: {
      SELECT: "SELECT * FROM public.verse_resource_links LIMIT 1",
      INSERT: "INSERT INTO public.verse_resource_links(verse_id,resource_id,scope_type) VALUES (41001,'00000000-0000-4000-8000-000000000101','verse')",
      UPDATE: "UPDATE public.verse_resource_links SET pinned=true",
      DELETE: "DELETE FROM public.verse_resource_links",
    },
    verse_moderation_reports: {
      SELECT: "SELECT * FROM public.verse_moderation_reports LIMIT 1",
      INSERT: "INSERT INTO public.verse_moderation_reports(verse_id,reporter_user_id,target_type,reason) VALUES (41001,1,'post','x')",
      UPDATE: "UPDATE public.verse_moderation_reports SET status='closed'",
      DELETE: "DELETE FROM public.verse_moderation_reports",
    },
    verse_moderation_actions: {
      SELECT: "SELECT * FROM public.verse_moderation_actions LIMIT 1",
      INSERT: "INSERT INTO public.verse_moderation_actions(report_id,verse_id,actor_user_id,action) VALUES (1,41001,1,'note_added')",
      UPDATE: "UPDATE public.verse_moderation_actions SET action='x'",
      DELETE: "DELETE FROM public.verse_moderation_actions",
    },
    verse_audit_events: {
      SELECT: "SELECT * FROM public.verse_audit_events LIMIT 1",
      INSERT: "INSERT INTO public.verse_audit_events(verse_id,event_type,summary) VALUES (41001,'x','x')",
      UPDATE: "UPDATE public.verse_audit_events SET summary='x'",
      DELETE: "DELETE FROM public.verse_audit_events",
    },
  };
  for (const role of ["anon", "authenticated"]) {
    for (const table of PROTECTED) {
      for (const query of Object.values(operations[table])) {
        await expectRoleDenied(client, role, query);
      }
    }
  }
}

async function assertServiceRoleMatrix(client) {
  await asRoleRollback(client, "service_role", async () => {
    await client.query("SELECT * FROM public.verse_resources WHERE verse_id=41001");
    await client.query(`INSERT INTO public.verse_resources(id,verse_id,resource_type,title,url) VALUES ('00000000-0000-4000-8000-000000000102',41001,'link','svc','https://example.invalid/svc')`);
    await client.query("UPDATE public.verse_resources SET title='svc-updated' WHERE id='00000000-0000-4000-8000-000000000102'");

    await client.query("SELECT * FROM public.verse_resource_links WHERE verse_id=41001");
    await client.query(`INSERT INTO public.verse_resource_links(id,verse_id,resource_id,scope_type,scope_id) VALUES ('00000000-0000-4000-8000-000000000202',41001,'00000000-0000-4000-8000-000000000102','verse',NULL)`);
    await client.query("DELETE FROM public.verse_resource_links WHERE id='00000000-0000-4000-8000-000000000202'");
    await client.query(`INSERT INTO public.verse_resource_links(id,verse_id,resource_id,scope_type,scope_id) VALUES ('00000000-0000-4000-8000-000000000203',41001,'00000000-0000-4000-8000-000000000102','channel','10001')`);
    await client.query("DELETE FROM public.verse_resource_links WHERE id='00000000-0000-4000-8000-000000000203'");

    await client.query("SELECT * FROM public.verse_moderation_reports WHERE verse_id=41001");
    const report = (await client.query("INSERT INTO public.verse_moderation_reports(verse_id,reporter_user_id,target_type,reason) VALUES (41001,51001,'post','svc') RETURNING id")).rows[0];
    await client.query("UPDATE public.verse_moderation_reports SET status='reviewing' WHERE id=$1", [report.id]);
    await client.query("DELETE FROM public.verse_moderation_reports WHERE id=$1", [report.id]);

    await client.query("SELECT * FROM public.verse_moderation_actions WHERE verse_id=41001");
    await client.query("INSERT INTO public.verse_moderation_actions(report_id,verse_id,actor_user_id,action) VALUES (1,41001,51001,'note_added')");
    await client.query("SELECT * FROM public.verse_audit_events WHERE verse_id=41001");
    await client.query("INSERT INTO public.verse_audit_events(verse_id,actor_user_id,event_type,summary) VALUES (41001,51001,'proof.service','safe')");
  });

  await expectRoleDenied(client, "service_role", "DELETE FROM public.verse_resources");
  await expectRoleDenied(client, "service_role", "UPDATE public.verse_resource_links SET pinned=true");
  await expectRoleDenied(client, "service_role", "UPDATE public.verse_moderation_actions SET action='x'");
  await expectRoleDenied(client, "service_role", "DELETE FROM public.verse_moderation_actions");
  await expectRoleDenied(client, "service_role", "UPDATE public.verse_audit_events SET summary='x'");
  await expectRoleDenied(client, "service_role", "DELETE FROM public.verse_audit_events");
  await expectRoleDenied(
    client,
    "service_role",
    "INSERT INTO public.verse_resource_links(id,verse_id,resource_id,scope_type,scope_id) VALUES ('00000000-0000-4000-8000-000000000299',41001,'00000000-0000-4000-8000-000000000101','channel','20001')",
    "23514",
  );
}

async function assertSequenceAcls(db) {
  for (const table of ["verse_moderation_reports", "verse_moderation_actions", "verse_audit_events"]) {
    const sequence = (await db.query("SELECT pg_get_serial_sequence($1, 'id') AS name", [`public.${table}`])).rows[0].name;
    assert.ok(sequence, `${table}: identity sequence exists`);
    for (const role of ["anon", "authenticated"]) {
      assert.equal((await db.query("SELECT has_sequence_privilege($1,$2,'USAGE') AS p", [role, sequence])).rows[0].p, false);
    }
    assert.equal((await db.query("SELECT has_sequence_privilege('service_role',$1,'USAGE') AS p", [sequence])).rows[0].p, true);
    assert.equal((await db.query("SELECT has_sequence_privilege('service_role',$1,'SELECT') AS p", [sequence])).rows[0].p, false);
  }
}

async function assertOwnerFunctionContinuity(client) {
  const result = await asRoleRollback(client, "backend_executor", () =>
    client.query("SELECT public._backend_owner_audit_probe(41001) AS id")
  );
  assert.ok(Number(result.rows[0].id) > 0, "SECURITY DEFINER owner insert succeeds under FORCE RLS");
}

async function assertHardenedDefaults(db) {
  await db.query(`
    CREATE TABLE public._channel_hub_default_table_probe(id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY);
    CREATE FUNCTION public._channel_hub_default_function_probe() RETURNS int LANGUAGE sql AS 'SELECT 1';
  `);
  try {
    for (const role of ["anon", "authenticated", "service_role"]) {
      for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
        const allowed = (await db.query("SELECT has_table_privilege($1,'public._channel_hub_default_table_probe',$2) AS p", [role, privilege])).rows[0].p;
        assert.equal(allowed, false, `${role}: future table ${privilege} is not auto-granted`);
      }
      const execute = (await db.query("SELECT has_function_privilege($1,'public._channel_hub_default_function_probe()','EXECUTE') AS p", [role])).rows[0].p;
      assert.equal(execute, false, `${role}: future function EXECUTE is not auto-granted`);
      const sequence = (await db.query("SELECT pg_get_serial_sequence('public._channel_hub_default_table_probe','id') AS s")).rows[0].s;
      const usage = (await db.query("SELECT has_sequence_privilege($1,$2,'USAGE') AS p", [role, sequence])).rows[0].p;
      assert.equal(usage, false, `${role}: future sequence USAGE is not auto-granted`);
    }
  } finally {
    await db.query("DROP FUNCTION public._channel_hub_default_function_probe()");
    await db.query("DROP TABLE public._channel_hub_default_table_probe");
  }
}

async function runDatabaseProof({ db, client, label, fullMatrix }) {
  const before = await protectedSnapshot(db);
  const configBefore = await configCoreSentinel(db);

  await db.query(MIGRATION_SQL);
  const afterFirst = await protectedSnapshot(db);
  const configAfter = await configCoreSentinel(db);

  assert.deepEqual(afterFirst, before, `${label}: migration preserves counts and hashes`);
  assert.deepEqual(configAfter, configBefore, `${label}: Config Core ACL/RLS/function sentinel unchanged`);

  await assertRlsPoliciesAndAcls(db);
  await assertSequenceAcls(db);
  await assertOwnerFunctionContinuity(client);
  await assertHardenedDefaults(db);

  if (fullMatrix) {
    await assertDirectClientDenials(client);
    await assertServiceRoleMatrix(client);
    await assertRelationalAuthorityAndMutations(db);
  }

  await db.query(MIGRATION_SQL);
  const afterSecond = await protectedSnapshot(db);
  assert.deepEqual(afterSecond, before, `${label}: repeat apply preserves counts and hashes`);
  await assertRlsPoliciesAndAcls(db);

  return { before, afterFirst, afterSecond };
}

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "channel-hub-security-pg-"));
const port = highPort();
const engine = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: false,
});

let upgradeDb;
let cleanDb;
try {
  await engine.initialise();
  await engine.start();
  await engine.createDatabase("channel_hub_upgrade");
  await engine.createDatabase("channel_hub_clean");

  upgradeDb = new pg.Client({ host: "localhost", port, user: "postgres", password: "postgres", database: "channel_hub_upgrade" });
  cleanDb = new pg.Client({ host: "localhost", port, user: "postgres", password: "postgres", database: "channel_hub_clean" });
  await upgradeDb.connect();
  await upgradeDb.query("CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; CREATE ROLE backend_executor NOLOGIN");
  await cleanDb.connect();

  console.log("Channel Hub five-table PostgreSQL security proof\n");
  await check("migration hygiene: transaction, bounded timeouts, no row DML", assertMigrationHygiene);
  await check("upgrade fixture models real Resource chain + vulnerable Supabase grants", () => setupSchema(upgradeDb, { vulnerable: true }));
  await check("upgrade-from-current: relational authority, ACL/RLS, client denials, backend positives, idempotency, zero-data-change", () =>
    runDatabaseProof({ db: upgradeDb, client: upgradeDb, label: "upgrade", fullMatrix: true })
  );
  await check("clean fixture models the same production-shaped protected tables", () => setupSchema(cleanDb, { vulnerable: false }));
  await check("clean install: ACL/RLS matrix, owner function, defaults, idempotency, zero-data-change", () =>
    runDatabaseProof({ db: cleanDb, client: cleanDb, label: "clean", fullMatrix: false })
  );
} finally {
  try { await upgradeDb?.end(); } catch { /* noop */ }
  try { await cleanDb?.end(); } catch { /* noop */ }
  try { await engine.stop(); } catch { /* noop */ }
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* noop */ }
}

console.log(`\nMigration SHA-256: ${MIGRATION_SHA256}`);
console.log(`Direct role-operation denials proved: ${directDenials}`);
console.log(`Result: ${passed} passed, ${failed} failed`);
if (failures.length) console.error(`Failures: ${failures.join(", ")}`);
if (failed) process.exit(1);
