// PLATFORM-SWEEP release 2.2.2 final verification, PS-FUNC-IOS-732 diagnosis (server-verify-release exec
// server-mvyven9v-rcq0o, 2 Nov 2026). NO product change: this runs the LIVE byte authority on a disposable
// PostgreSQL 17 to show which clause of the room branch refuses a released room image. Synthetic rows only.
//   inputs: /tmp/rv222/fixture.sql   = tests/fixtures/cs6OwnerHeldMediaLive-2026-10-31.sql @ R2.2.2 a69e9868
//           /tmp/rv222/m19.sql       = scripts/sql/PLATFORM_SWEEP_2026-10-31_19_owner_held_media.sql @ a69e9868
//           /tmp/rv222/authorize_owned_media_v4.sql = the LIVE body read today (fn-read.mjs, md5 1592aaed…)
//   node room-media-732.pgproof.mjs
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { startDisposablePostgres } from "/home/iamnaym0ri/projects/rora-main-b4/backend-logic/tests/helpers/disposablePostgres.mjs";
const LIVE_V4_MD5 = "1592aaed67aacbe012d5030725b3fbe1";
const live = readFileSync("/tmp/rv222/authorize_owned_media_v4.sql", "utf8");
assert.equal(crypto.createHash("md5").update(live).digest("hex"), LIVE_V4_MD5, "the captured live body");
const db = await startDisposablePostgres("rv222-732", { dataTmpfsMb: 128, image: "postgres:17" });
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const results = [];
const cell = (label, got, want) => { const ok = got === want; results.push({ label, got, want, ok }); process.stdout.write(`${ok ? "PASS" : "FAIL"} ${label}: ${got}\n`); };
const may = async (object, viewer) => (await one("SELECT count(*)::int n FROM authorize_owned_media_v4($1, $2)", [object, viewer])).n === 1;
try {
  await db.query(readFileSync("/tmp/rv222/fixture.sql", "utf8"));
  await db.query(readFileSync("/tmp/rv222/m19.sql", "utf8"));
  const md5 = (await one("SELECT md5(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure)) m")).m;
  process.stdout.write(`fixture + 19 v4 md5 ${md5}; live ${LIVE_V4_MD5}\n`);
  if (md5 !== LIVE_V4_MD5) await db.query(live); // run the exact live body either way
  cell("P0 disposable v4 = live md5", (await one("SELECT md5(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure)) m")).m, LIVE_V4_MD5);
  // Accounts 28 (sender A), 30 (sender B), 31 (another member). Predefined Verse 1 (aesthetics) room 2 / channel 5;
  // custom Verse 140 room 61 / channel 71 as the control.
  await db.query(`
    INSERT INTO rora(id) VALUES (28), (30), (31);
    INSERT INTO verses(verse_id, owner_user_id, slug, template_key, visibility, status, is_predefined) VALUES
      (1, NULL, 'aesthetics', 'aesthetics', 'public', 'active', true),
      (140, 30, 'club', 'aesthetic_club', 'invite_only', 'active', false);
    INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings) VALUES
      (1, 28, NULL, 'aesthetics', '{}'),   -- predefined seat (verse_id NULL)
      (12, 30, 1, 'aesthetics', '{}'),     -- the same Verse with verse_id set
      (13, 31, NULL, 'aesthetics', '{}'),
      (900, 30, 140, 'aesthetic_club', '{}'), (910, 31, 140, 'aesthetic_club', '{}');
    INSERT INTO verse_memberships(verse_id, user_id, status, role, subaccount_id) VALUES
      (140, 30, 'active', 'owner', 900), (140, 31, 'active', 'member', 910);
    INSERT INTO verse_chat_rooms(id, verse_id, name, is_private, status) VALUES (2, 1, 'room', false, 'active'), (61, 140, 'room', false, 'active');
    INSERT INTO verse_chat_channels(id, room_id, verse_id, read_policy, write_policy, status) VALUES
      (5, 2, 1, 'members', 'members', 'active'), (71, 61, 140, 'members', 'members', 'active');
    INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id, audience, created_at, provenance) VALUES
      ('22222222-0000-4000-8000-0000000000a1', 'rora-media', 'verse/aesthetics/chat/staged-v1/28/a.png', 28, 'owner', now() - interval '2 hours', 'upload'),
      ('22222222-0000-4000-8000-0000000000a2', 'rora-media', 'verse/aesthetics/chat/1_main/b.png', 28, 'owner', now() - interval '2 hours', 'upload'),
      ('22222222-0000-4000-8000-0000000000b1', 'rora-media', 'verse/aesthetics/chat/staged-v1/30/c.png', 30, 'owner', now() - interval '2 hours', 'upload'),
      ('22222222-0000-4000-8000-0000000000c1', 'rora-media', 'verse/aesthetic_club/chat/staged-v1/30/d.png', 30, 'owner', now() - interval '2 hours', 'upload');
    INSERT INTO verse_chat_messages(id, verse_type, channel_key, sender_subaccount_id, content, media_url, media_storage_bucket, media_storage_object_key, created_at, visible_at, room_id, channel_id) VALUES
      ('33333333-0000-4000-8000-0000000000a1', 'aesthetics', '1:main', 1, '[sweep-test]', NULL, 'rora-media', 'verse/aesthetics/chat/staged-v1/28/a.png', now(), now(), 2, 5),
      ('33333333-0000-4000-8000-0000000000a2', 'aesthetics', '1:main', 1, '[sweep-test]', NULL, 'rora-media', 'verse/aesthetics/chat/1_main/b.png', now(), now(), 2, 5),
      ('33333333-0000-4000-8000-0000000000b1', 'aesthetics', '1:main', 12, '[sweep-test]', NULL, 'rora-media', 'verse/aesthetics/chat/staged-v1/30/c.png', now(), now(), 2, 5),
      ('33333333-0000-4000-8000-0000000000c1', 'aesthetic_club', '140:main', 900, '[sweep-test]', NULL, 'rora-media', 'verse/aesthetic_club/chat/staged-v1/30/d.png', now(), now(), 61, 71);
    INSERT INTO moderation_subject_state(id, subject_type, subject_id, origin_architecture, owner_user_id, visibility_state, decision_state, reason_codes, metadata, created_at, updated_at)
      SELECT gen_random_uuid(), 'verse_chat_message', m, 'main', o, 'visible', 'clean', '[]', '{}', now(), now()
      FROM (VALUES ('33333333-0000-4000-8000-0000000000a1', 28), ('33333333-0000-4000-8000-0000000000a2', 28), ('33333333-0000-4000-8000-0000000000b1', 30), ('33333333-0000-4000-8000-0000000000c1', 30)) v(m, o);`);
  const A1 = "22222222-0000-4000-8000-0000000000a1", A2 = "22222222-0000-4000-8000-0000000000a2", B1 = "22222222-0000-4000-8000-0000000000b1", C1 = "22222222-0000-4000-8000-0000000000c1";
  // 1. Predefined Verse 1, seat persona (verse_id NULL), released, no verse_memberships rows: refused to everyone.
  cell("R1 predefined seat sender, released, staged key: sender", await may(A1, 28), false);
  cell("R1 predefined seat sender, released, multipart key: sender (not staging-specific)", await may(A2, 28), false);
  cell("R1 predefined seat sender: another Verse 1 member", await may(A1, 31), false);
  // 2. Give the seat sender and the member active verse_memberships rows (member role): the channel join still
  //    fails on c.verse_id = a.verse_id (NULL), so it is still refused. The clause, not the membership.
  await db.query("INSERT INTO verse_memberships(verse_id, user_id, status, role, subaccount_id) VALUES (1, 28, 'active', 'member', 1), (1, 31, 'active', 'member', 13)");
  cell("R2 + memberships: seat sender still refused (channel join on NULL verse_id)", await may(A1, 28), false);
  cell("R2 + memberships: member still refused", await may(A1, 31), false);
  // 3. Persona with verse_id = 1 (sender B) and memberships: admitted. Without memberships (seat-only viewer): refused.
  cell("R3 verse_id-set sender, members: sender", await may(B1, 30), false);
  await db.query("INSERT INTO verse_memberships(verse_id, user_id, status, role, subaccount_id) VALUES (1, 30, 'active', 'member', 12)");
  cell("R3 verse_id-set sender + its membership: sender", await may(B1, 30), true);
  cell("R3 verse_id-set sender: member with a membership", await may(B1, 31), true);
  await db.query("DELETE FROM verse_memberships WHERE verse_id=1 AND user_id=31");
  cell("R3 verse_id-set sender: seat-only viewer (no verse_memberships row)", await may(B1, 31), false);
  // 4. Control: a custom Verse room image (persona verse_id set, memberships) is served as before.
  cell("R4 custom Verse 140: sender", await may(C1, 30), true);
  cell("R4 custom Verse 140: member", await may(C1, 31), true);
  cell("R4 custom Verse 140: anonymous", await may(C1, null), false);
} finally { await db.close?.(); await db.stop?.(); }
const failed = results.filter((r) => !r.ok);
process.stdout.write(`${results.length - failed.length}/${results.length} cells as expected\n`);
process.exit(failed.length ? 1 : 0);
