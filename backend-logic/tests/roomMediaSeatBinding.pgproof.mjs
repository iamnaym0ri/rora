// PLATFORM-SWEEP 28 (release 2.2.3, PS-FUNC-IOS-732, P1): predefined-Verse room images are served again, to exactly
// the viewers the API's room read admits, and to nobody else. Runs the LIVE byte authority (the 31 Oct capture
// tests/fixtures/cs6OwnerHeldMediaLive-2026-10-31.sql + migration 19 = the live md5 read on 2 Nov, 1592aaed…) on a
// disposable PostgreSQL 17: before 28, after 28, after its rollback. Synthetic accounts only.
//
//   S0 the disposable authority is md5-identical to production (2 Nov read)
//   S1 before 28 (the defect, both ways): a predefined-Verse seat's released room image is refused to its sender and
//      to members (staged key and multipart key alike); the legacy chat-key image is refused to a seat member
//   S2 28 refuses a drifted authorize_owned_media_v4 and changes nothing; it applies once; a re-run changes nothing
//   S3 after 28, predefined room: sender, member, mod served; anonymous, a seat with no membership, a left member,
//      a blocked member, a member of another Verse refused; a sender seat of ANOTHER predefined Verse, a deactivated
//      sender and a sender with no versetype refused
//   S4 after 28, the rest of the audience rule: mod-only channel (member refused, mod and a granted member served);
//      private room (member outside the room refused, room member served)
//   S5 after 28, every guard before the audience still refuses: removed, held (sender only, via the migration 19
//      owner view), fenced, erased, copyright-restricted, contained Verse
//   S6 after 28, legacy chat key: a seat with chat membership AND an active Verse membership served; without either
//      refused
//   S7 custom Verses (personas with a verse_id): every (object, viewer) answer is identical before and after 28
//   S8 catalog and D-066: SECURITY DEFINER, EXECUTE for service_role only; service_role calls authorize_owned_media
//   S9 rollback restores the live md5 exactly; the defect is back; a second rollback changes nothing; re-apply works
//
//   node tests/roomMediaSeatBinding.pgproof.mjs [--image=postgres:17] [--out=/abs/receipt.json]
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const fixture = read("./fixtures/cs6OwnerHeldMediaLive-2026-10-31.sql");
const m19 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_19_owner_held_media.sql");
const migration = read("../scripts/sql/PLATFORM_SWEEP_2026-11-02_28_room_media_seat_binding.sql");
const rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-11-02_28_room_media_seat_binding.rollback.sql");
const LIVE_MD5 = "1592aaed67aacbe012d5030725b3fbe1";
const V4 = "authorize_owned_media_v4(uuid,bigint)";

const db = await startDisposablePostgres("room-media-28", { dataTmpfsMb: 128, image: opts.image || "postgres:17" });
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const errorOf = (promise) => promise.then(() => null, (error) => error);
const md5Of = async () => (await one(`SELECT md5(pg_get_functiondef('public.${V4}'::regprocedure)) AS m`)).m;
const may = async (object, viewer) => (await one("SELECT count(*)::int n FROM authorize_owned_media_v4($1, $2)", [object, viewer])).n === 1;

// Accounts. Predefined Verse 1 (aesthetics): SENDER 28 (seat 1), MEMBER 30 (seat 12), MOD 31 (seat 13),
// SEATONLY 32 (seat 14, no membership row), LEFT 33 (seat 15, membership left), BLOCKED 34 (seat 16, blocked by the
// sender), ROOMMATE 36 (seat 17, private-room member), GRANTED 37 (seat 18, granted the mod channel), TECHIE 38 (an
// aesthetics seat 19 member AND a tech seat 20), DEACT 39 (deactivated seat 21), NOTYPE 40 (seat 22 with no versetype).
// Custom Verse 140 (aesthetic_club): OWNER 30 (persona 900, owner), PEER 31 (persona 910, member), OUTSIDER 35 (none).
const SENDER = 28, MEMBER = 30, MOD = 31, SEATONLY = 32, LEFT = 33, BLOCKED = 34, OUTSIDER = 35, ROOMMATE = 36,
  GRANTED = 37, TECHIE = 38, DEACT = 39, NOTYPE = 40, ANON = null;
const VIEWERS = [SENDER, MEMBER, MOD, SEATONLY, LEFT, BLOCKED, OUTSIDER, ROOMMATE, GRANTED, TECHIE, DEACT, NOTYPE, ANON];
let n = 0;
const OBJ = {}, MSG = {};
const uuid = (prefix, i) => `${prefix}-0000-4000-8000-${String(i).padStart(12, "0")}`;
// One released room image: an owned object (two days old, so the unbound-owner fallback never applies) and its message.
async function roomImage(key, { owner = SENDER, persona = 1, verseType = "aesthetics", room = 2, channel = 5, channelKey = null, path = "staged-v1" } = {}) {
  n += 1;
  OBJ[key] = uuid("22222222", n); MSG[key] = uuid("33333333", n);
  const objectKey = `verse/${verseType}/chat/${path}/${owner}/${key}.png`;
  await db.query(`INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id, audience, created_at, provenance)
    VALUES ($1, 'rora-media', $2, $3, 'owner', now() - interval '2 days', 'upload')`, [OBJ[key], objectKey, owner]);
  await db.query(`INSERT INTO verse_chat_messages(id, verse_type, channel_key, sender_subaccount_id, content, media_url, media_storage_bucket,
      media_storage_object_key, created_at, visible_at, room_id, channel_id)
    VALUES ($1, $2, $3, $4, '[sweep-test]', NULL, 'rora-media', $5, now(), now(), $6, $7)`, [MSG[key], verseType, channelKey, persona, objectKey, room, channel]);
}
const REV = "a".repeat(64);
async function holdChecking(msg) {
  const admissionId = (await one(`INSERT INTO media_admissions (id, subject_type, subject_id, revision, owner_user_id, state, origin,
      required_capabilities, objects, admitted_at, updated_at)
    VALUES (gen_random_uuid(), 'verse_chat_message', $1, $2, $3, 'checking', 'db_default', '{suitability.image}', '[]', now(), now()) RETURNING id::text`, [msg, REV, SENDER])).id;
  await db.query(`INSERT INTO moderation_subject_state (id, subject_type, subject_id, origin_architecture, owner_user_id, visibility_state,
      decision_state, reason_codes, metadata, created_at, updated_at)
    VALUES (gen_random_uuid(), 'verse_chat_message', $1, 'main', $2, 'soft_hidden', 'pending_review', '[]', $3, now(), now())`,
  [msg, SENDER, JSON.stringify({ admission: { admissionId, state: "checking", revision: REV } })]);
}
const answers = async (keys) => {
  const out = {};
  for (const key of keys) for (const viewer of VIEWERS) out[`${key}:${viewer}`] = await may(OBJ[key], viewer);
  return out;
};

try {
  await db.query(fixture);
  await db.query(m19);
  await db.query(`
    INSERT INTO rora(id) VALUES (28),(30),(31),(32),(33),(34),(35),(36),(37),(38),(39),(40);
    INSERT INTO verses(verse_id, owner_user_id, slug, template_key, visibility, status, is_predefined) VALUES
      (1, NULL, 'aesthetics', 'aesthetics', 'public', 'active', true),
      (2, NULL, 'tech', 'tech', 'public', 'active', true),
      (140, 30, 'club', 'aesthetic_club', 'invite_only', 'active', false),
      (141, 31, 'other', 'aesthetic_club', 'invite_only', 'active', false);
    INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings, deactivated_at) VALUES
      (1, 28, NULL, 'aesthetics', '{}', NULL), (12, 30, NULL, 'aesthetics', '{}', NULL), (13, 31, NULL, 'aesthetics', '{}', NULL),
      (14, 32, NULL, 'aesthetics', '{}', NULL), (15, 33, NULL, 'aesthetics', '{}', NULL), (16, 34, NULL, 'aesthetics', '{}', NULL),
      (17, 36, NULL, 'aesthetics', '{}', NULL), (18, 37, NULL, 'aesthetics', '{}', NULL), (19, 38, NULL, 'aesthetics', '{}', NULL),
      (20, 38, NULL, 'tech', '{}', NULL), (21, 39, NULL, 'aesthetics', '{}', now()), (22, 40, NULL, NULL, '{}', NULL),
      (900, 30, 140, 'aesthetic_club', '{}', NULL), (910, 31, 140, 'aesthetic_club', '{}', NULL), (920, 35, 141, 'aesthetic_club', '{}', NULL);
    INSERT INTO verse_memberships(verse_id, user_id, status, role, subaccount_id) VALUES
      (1, 28, 'active', 'member', 1), (1, 30, 'active', 'member', 12), (1, 31, 'active', 'mod', 13), (1, 33, 'left', 'member', 15),
      (1, 34, 'active', 'member', 16), (1, 36, 'active', 'member', 17), (1, 37, 'active', 'member', 18), (1, 38, 'active', 'member', 19),
      (1, 39, 'active', 'member', 21), (1, 40, 'active', 'member', 22),
      (140, 30, 'active', 'owner', 900), (140, 31, 'active', 'member', 910), (141, 35, 'active', 'owner', 920);
    INSERT INTO user_blocks(user_id, blocked_user_id, kind) VALUES (28, 34, 'block');
    INSERT INTO verse_chat_rooms(id, verse_id, name, is_private, status) VALUES
      (2, 1, 'main', false, 'active'), (3, 1, 'quiet', true, 'active'), (61, 140, 'room', false, 'active'), (62, 140, 'den', true, 'active');
    INSERT INTO verse_chat_channels(id, room_id, verse_id, read_policy, write_policy, status) VALUES
      (5, 2, 1, 'members', 'members', 'active'), (6, 2, 1, 'mod', 'mod', 'active'), (7, 3, 1, 'members', 'members', 'active'),
      (71, 61, 140, 'members', 'members', 'active'), (72, 61, 140, 'mod', 'mod', 'active'), (73, 62, 140, 'members', 'members', 'active');
    INSERT INTO verse_chat_room_members(room_id, user_id, status) VALUES (3, 28, 'active'), (3, 36, 'active'), (62, 30, 'active');
    INSERT INTO verse_chat_channel_grants(verse_id, channel_id, user_id, status) VALUES (1, 6, 37, 'active'), (140, 72, 31, 'active');
    INSERT INTO verse_chat_memberships(verse_type, channel_key, subaccount_id) VALUES
      ('aesthetics', 'main', 1), ('aesthetics', 'main', 12), ('aesthetics', 'main', 14),
      ('aesthetic_club', 'general', 900), ('aesthetic_club', 'general', 910), ('aesthetic_club', 'general', 920);`);
  // Predefined Verse 1 (seat senders).
  await roomImage("pub");                                   // room 2 / members channel, staged key
  await roomImage("pubMultipart", { path: "1_main" });      // the same, multipart key
  await roomImage("mod", { channel: 6 });                   // mod-only channel
  await roomImage("priv", { room: 3, channel: 7 });         // private room
  await roomImage("held");
  await roomImage("removed");
  await roomImage("fenced");
  await roomImage("erased");
  await roomImage("copyright");
  await roomImage("techSender", { owner: TECHIE, persona: 20, verseType: "tech" });   // a tech seat in Verse 1's channel
  await roomImage("deactSender", { owner: DEACT, persona: 21 });
  await roomImage("noTypeSender", { owner: NOTYPE, persona: 22 });
  await roomImage("legacy", { room: null, channel: null, channelKey: "main" });       // legacy chat key, seat sender
  // Custom Verse 140 (personas with a verse_id): the S7 equivalence set.
  await roomImage("cPub", { owner: MEMBER, persona: 900, verseType: "aesthetic_club", room: 61, channel: 71 });
  await roomImage("cMod", { owner: MEMBER, persona: 900, verseType: "aesthetic_club", room: 61, channel: 72 });
  await roomImage("cPriv", { owner: MEMBER, persona: 900, verseType: "aesthetic_club", room: 62, channel: 73 });
  await roomImage("cPeer", { owner: MOD, persona: 910, verseType: "aesthetic_club", room: 61, channel: 71 });
  await roomImage("cLegacy", { owner: MEMBER, persona: 900, verseType: "aesthetic_club", room: null, channel: null, channelKey: "general" });
  await roomImage("cWrongVerse", { owner: OUTSIDER, persona: 920, verseType: "aesthetic_club", room: 61, channel: 71 }); // persona of 141 in 140's channel
  await holdChecking(MSG.held);
  await db.query(`INSERT INTO moderation_subject_state (id, subject_type, subject_id, origin_architecture, owner_user_id, visibility_state,
      decision_state, reason_codes, metadata, created_at, updated_at)
    VALUES (gen_random_uuid(), 'verse_chat_message', $1, 'main', 28, 'removed', 'removed', '["spam"]', '{}', now(), now())`, [MSG.removed]);
  await db.query("INSERT INTO media_storage_fences(bucket, object_key, epoch, state, updated_at) SELECT bucket, object_key, 1, 'removing', now() FROM owned_media_objects WHERE id=$1", [OBJ.fenced]);
  await db.query("INSERT INTO media_erasure_ledger(bucket, object_key, request_id, removed_at) SELECT bucket, object_key, 1, now() FROM owned_media_objects WHERE id=$1", [OBJ.erased]);
  await db.query("INSERT INTO copyright_use_restrictions(case_reference, source_table, source_id, object_scope, active, created_at) VALUES ('c1', 'verse_chat_messages', $1, $2, true, now())", [MSG.copyright, OBJ.copyright]);
  const CUSTOM = ["cPub", "cMod", "cPriv", "cPeer", "cLegacy", "cWrongVerse"];

  await check("S0 the disposable authority is md5-identical to production (2 Nov read: fixture + 19)", async () => {
    assert.equal(await md5Of(), LIVE_MD5);
  });

  let customBefore;
  await check("S1 before 28 (the defect): a seat's released room image is refused to its sender and members, staged or multipart; the legacy key too", async () => {
    for (const key of ["pub", "pubMultipart"]) for (const viewer of [SENDER, MEMBER, MOD]) assert.equal(await may(OBJ[key], viewer), false, `${key} ${viewer}`);
    assert.equal(await may(OBJ.legacy, MEMBER), false, "legacy, seat member");
    customBefore = await answers(CUSTOM);
    assert.equal(customBefore[`cPub:${MEMBER}`], true, "control: a custom Verse room image is served before 28");
  });

  await check("S2 28 refuses a drifted authorize_owned_media_v4 and changes nothing; it applies once; a re-run changes nothing", async () => {
    const def = (await one(`SELECT pg_get_functiondef('public.${V4}'::regprocedure) d`)).d;
    await db.query(def.replace("DECLARE o owned_media_objects;", "DECLARE o owned_media_objects; /* drift */"));
    const refused = await errorOf(db.query(migration));
    assert.match(refused?.message || "", /md5 is [0-9a-f]{32} \(expected 1592aaed67aacbe012d5030725b3fbe1\)/);
    await db.query(def);
    assert.equal(await md5Of(), LIVE_MD5);
    await db.query(migration);
    const patched = await md5Of();
    assert.notEqual(patched, LIVE_MD5);
    const body = (await one(`SELECT pg_get_functiondef('public.${V4}'::regprocedure) d`)).d;
    assert.equal(body.match(/PS-SWEEP 28 732/g).length, 3);
    assert.equal(body.includes("c.verse_id=a.verse_id"), false);
    await db.query(migration);
    assert.equal(await md5Of(), patched, "second run: nothing changed");
    cells.patchedMd5 = patched;
    process.stdout.write(`     patched authorize_owned_media_v4 md5 ${patched}\n`);
  });

  await check("S3 predefined room after 28: sender, member, mod served; anon, seat-only, left, blocked, other-Verse refused; a foreign, deactivated or untyped sender refused", async () => {
    for (const key of ["pub", "pubMultipart"]) {
      for (const viewer of [SENDER, MEMBER, MOD, ROOMMATE, GRANTED, TECHIE]) assert.equal(await may(OBJ[key], viewer), true, `${key} ${viewer}`);
      for (const viewer of [ANON, SEATONLY, LEFT, BLOCKED, OUTSIDER]) assert.equal(await may(OBJ[key], viewer), false, `${key} ${viewer}`);
    }
    for (const key of ["techSender", "deactSender", "noTypeSender"]) for (const viewer of VIEWERS) assert.equal(await may(OBJ[key], viewer), false, `${key} ${viewer}`);
  });

  await check("S4 the audience rule is unchanged: mod-only channel and private room", async () => {
    assert.equal(await may(OBJ.mod, MEMBER), false, "mod channel: member");
    assert.equal(await may(OBJ.mod, SENDER), false, "mod channel: the sending member (policy, as the API read)");
    assert.equal(await may(OBJ.mod, MOD), true, "mod channel: mod");
    assert.equal(await may(OBJ.mod, GRANTED), true, "mod channel: granted member");
    assert.equal(await may(OBJ.mod, ANON), false);
    assert.equal(await may(OBJ.priv, MEMBER), false, "private room: member outside the room");
    assert.equal(await may(OBJ.priv, ROOMMATE), true, "private room: room member");
    assert.equal(await may(OBJ.priv, SENDER), true, "private room: the sender (a room member)");
    assert.equal(await may(OBJ.priv, ANON), false);
  });

  await check("S5 every earlier guard still refuses: removed, held (sender only via the 19 owner view), fenced, erased, copyright, contained", async () => {
    for (const viewer of VIEWERS) assert.equal(await may(OBJ.removed, viewer), false, `removed ${viewer}`);
    assert.equal(await may(OBJ.held, SENDER), true, "held: its sender (migration 19 owner view)");
    for (const viewer of VIEWERS.filter((v) => v !== SENDER)) assert.equal(await may(OBJ.held, viewer), false, `held ${viewer}`);
    for (const key of ["fenced", "erased", "copyright"]) for (const viewer of VIEWERS) assert.equal(await may(OBJ[key], viewer), false, `${key} ${viewer}`);
    await db.query("INSERT INTO verse_platform_containment(verse_id, state, updated_at) VALUES (1, 'quarantined', now())");
    for (const viewer of VIEWERS) assert.equal(await may(OBJ.pub, viewer), false, `contained Verse ${viewer}`);
    await db.query("DELETE FROM verse_platform_containment WHERE verse_id = 1");
    assert.equal(await may(OBJ.pub, MEMBER), true, "containment lifted");
  });

  await check("S6 legacy chat key after 28: a seat with chat membership AND an active Verse membership is served; without either refused", async () => {
    assert.equal(await may(OBJ.legacy, MEMBER), true, "chat member + Verse member");
    assert.equal(await may(OBJ.legacy, SENDER), true, "the sender (chat member + Verse member)");
    assert.equal(await may(OBJ.legacy, SEATONLY), false, "chat member, no Verse membership");
    assert.equal(await may(OBJ.legacy, MOD), false, "Verse member, no chat membership");
    assert.equal(await may(OBJ.legacy, ANON), false);
  });

  await check("S7 custom Verses: every (object, viewer) answer is identical before and after 28", async () => {
    const after = await answers(CUSTOM);
    assert.deepEqual(after, customBefore);
    assert.equal(after[`cWrongVerse:${MEMBER}`], false, "a persona of another Verse is not bound to this Verse's channel");
    assert.equal(after[`cPriv:${MOD}`], false, "custom private room: a member outside the room");
    process.stdout.write(`     ${Object.keys(after).length} custom (object, viewer) answers unchanged\n`);
  });

  await check("S8 catalog: SECURITY DEFINER, EXECUTE for service_role only; D-066 runtime read as service_role", async () => {
    const row = await one(`SELECT p.prosecdef, has_function_privilege('service_role', p.oid, 'EXECUTE') sr,
        has_function_privilege('anon', p.oid, 'EXECUTE') anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') auth
      FROM pg_proc p WHERE p.oid = $1::regprocedure`, [`public.${V4}`]);
    assert.deepEqual(row, { prosecdef: true, sr: true, anon: false, auth: false });
    const c = new pg.Client({ connectionString: db.connectionString });
    await c.connect();
    try {
      await c.query("SET ROLE service_role");
      assert.equal((await c.query("SELECT count(*)::int n FROM authorize_owned_media($1, $2)", [OBJ.pub, MEMBER])).rows[0].n, 1);
      assert.equal((await c.query("SELECT count(*)::int n FROM authorize_owned_media($1, $2)", [OBJ.pub, SEATONLY])).rows[0].n, 0);
      await c.query("RESET ROLE");
      await c.query("SET ROLE anon");
      const denied = await errorOf(c.query("SELECT count(*) FROM authorize_owned_media_v4($1, $2)", [OBJ.pub, MEMBER]));
      assert.match(denied?.message || "", /permission denied/);
    } finally { await c.end(); }
  });

  await check("S9 rollback restores the live md5 exactly; the defect is back; a second rollback changes nothing; re-apply works", async () => {
    await db.query(rollback);
    assert.equal(await md5Of(), LIVE_MD5);
    assert.equal(await may(OBJ.pub, MEMBER), false, "the defect is back after the rollback");
    assert.deepEqual(await answers(CUSTOM), customBefore, "custom answers as before");
    await db.query(rollback);
    assert.equal(await md5Of(), LIVE_MD5, "a second rollback changes nothing");
    await db.query(migration);
    assert.equal(await md5Of(), cells.patchedMd5);
    assert.equal(await may(OBJ.pub, MEMBER), true);
  });
} finally {
  await db.stop?.();
  await db.close?.();
}
const receipt = { proof: "roomMediaSeatBinding", migration: "PLATFORM_SWEEP_2026-11-02_28_room_media_seat_binding.sql", liveMd5: LIVE_MD5,
  patchedMd5: cells.patchedMd5, passed: cells.filter((c) => typeof c === "string").length, cells: cells.filter((c) => typeof c === "string") };
if (opts.out) writeFileSync(opts.out, JSON.stringify(receipt, null, 2) + "\n");
process.stdout.write(`${receipt.passed}/10 cells passed\n`);
