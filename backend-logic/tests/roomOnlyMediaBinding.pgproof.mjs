// PLATFORM-SWEEP 30 (release 2.2.4, PS-FUNC-IOS-732 P1, second half): images in ROOM-ONLY Verse room messages
// (room_id set, channel_id NULL: what the send path stores for a room without a channel, live on R2.2.3 for both
// phones) are served to exactly the viewers the API's room-only read admits, and to nobody else. Runs the LIVE byte
// authority on a disposable PostgreSQL 17: the 31 Oct capture + migration 19 + migration 28 = the live md5 read on
// 2 Nov 2026 after 28 (24efe4de…). Then before 30, after 30, after its rollback. Synthetic accounts only.
//
//   S0 the disposable authority is md5-identical to production after 28 (2 Nov read)
//   S1 before 30 (the defect, both ways): a room-only image is refused to its sender and members (predefined and
//      custom; staged and multipart key); a channel image is served (control)
//   S2 30 refuses a drifted authorize_owned_media_v4 and changes nothing; it applies once; a re-run changes nothing
//   S3 predefined room-only after 30: every viewer with an active Verse membership served (the API's room read);
//      anonymous, a seat with no membership, a left member, a banned member, a blocked member, a member of another
//      Verse refused; the same audience as the room's members channel; a sender seat of another predefined Verse, a
//      deactivated sender and an untyped sender refused
//   S4 room-only binding: a private room serves only the owner and room members; an inactive room, a room of another
//      Verse, a dangling channel_id and a channel of another room refuse everyone
//   S5 every earlier guard still refuses a room-only image: removed, held (sender only via the 19 owner view),
//      contained Verse
//   S6 custom Verse room-only: owner and members served, a non-member and anonymous refused; private room members
//      only; a persona of another Verse refused
//   S7 every message that names a channel, and the legacy chat key: every (object, viewer) answer is identical
//      before and after 30 (the viewer rule is not widened for them)
//   S8 class probe: the send path writes exactly three shapes (legacy key, room-only, channel), each covered here;
//      catalog: SECURITY DEFINER, EXECUTE for service_role only; D-066 service_role reads a room-only object
//   S9 rollback restores 24efe4de exactly; the defect is back; a second rollback changes nothing; re-apply works
//
//   node tests/roomOnlyMediaBinding.pgproof.mjs [--image=postgres:17] [--out=/abs/receipt.json]
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const fixture = read("./fixtures/cs6OwnerHeldMediaLive-2026-10-31.sql");
const m19 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_19_owner_held_media.sql");
const m28 = read("../scripts/sql/PLATFORM_SWEEP_2026-11-02_28_room_media_seat_binding.sql");
const migration = read("../scripts/sql/PLATFORM_SWEEP_2026-11-02_30_room_only_media_binding.sql");
const rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-11-02_30_room_only_media_binding.rollback.sql");
const LIVE_MD5 = "24efe4ded642666129bc61c2e184ef2d"; // live authorize_owned_media_v4 after 28 (2 Nov, audit-role read)
const V4 = "authorize_owned_media_v4(uuid,bigint)";

const db = await startDisposablePostgres("room-only-media-30", { dataTmpfsMb: 128, image: opts.image || "postgres:17" });
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const errorOf = (promise) => promise.then(() => null, (error) => error);
const md5Of = async () => (await one(`SELECT md5(pg_get_functiondef('public.${V4}'::regprocedure)) AS m`)).m;
const may = async (object, viewer) => (await one("SELECT count(*)::int n FROM authorize_owned_media_v4($1, $2)", [object, viewer])).n === 1;

// Accounts (as the 28 proof). Predefined Verse 1 (aesthetics): SENDER 28 (seat 1), MEMBER 30 (seat 12), MOD 31
// (seat 13), SEATONLY 32 (seat 14, no membership row), LEFT 33 (seat 15, left), BLOCKED 34 (seat 16, blocked by the
// sender), ROOMMATE 36 (seat 17, private-room member), GRANTED 37 (seat 18), TECHIE 38 (an aesthetics seat 19 member
// AND a tech seat 20), DEACT 39 (deactivated seat 21), NOTYPE 40 (seat 22, no versetype), and new here BANNED 41
// (seat 23, membership banned). Custom Verse 140 (aesthetic_club): OWNER 30 (persona 900), PEER 31 (persona 910,
// member), OUTSIDER 35 (owner of Verse 141, persona 920).
const SENDER = 28, MEMBER = 30, MOD = 31, SEATONLY = 32, LEFT = 33, BLOCKED = 34, OUTSIDER = 35, ROOMMATE = 36,
  GRANTED = 37, TECHIE = 38, DEACT = 39, NOTYPE = 40, BANNED = 41, ANON = null;
const VIEWERS = [SENDER, MEMBER, MOD, SEATONLY, LEFT, BLOCKED, OUTSIDER, ROOMMATE, GRANTED, TECHIE, DEACT, NOTYPE, BANNED, ANON];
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


  // --- release 2.2.4 (30): the room-only shape, plus the negatives it must not admit ---
  await db.query(`
    INSERT INTO rora(id) VALUES (41);
    INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings, deactivated_at) VALUES (23, 41, NULL, 'aesthetics', '{}', NULL);
    INSERT INTO verse_memberships(verse_id, user_id, status, role, subaccount_id) VALUES (1, 41, 'banned', 'member', 23);
    INSERT INTO verse_chat_rooms(id, verse_id, name, is_private, status) VALUES (4, 1, 'old', false, 'archived');`);
  await roomImage("ro", { channel: null });                                   // predefined room 2, room-only, staged key
  await roomImage("roMultipart", { channel: null, path: "1_main" });          // the same, multipart key
  await roomImage("roPriv", { room: 3, channel: null });                      // predefined private room, room-only
  await roomImage("roInactive", { room: 4, channel: null });                  // archived room
  await roomImage("roOtherVerseRoom", { room: 61, channel: null });           // a Verse 1 seat naming Verse 140's room
  await roomImage("roTech", { owner: TECHIE, persona: 20, verseType: "tech", channel: null }); // a tech seat in Verse 1's room
  await roomImage("roDeact", { owner: DEACT, persona: 21, channel: null });
  await roomImage("roNoType", { owner: NOTYPE, persona: 22, channel: null });
  await roomImage("roHeld", { channel: null });
  await roomImage("roRemoved", { channel: null });
  await roomImage("chDangling", { channel: 999 });                            // names a channel that does not exist
  await roomImage("chForeignRoom", { channel: 7 });                           // channel 7 belongs to room 3, not room 2
  await roomImage("cRo", { owner: MEMBER, persona: 900, verseType: "aesthetic_club", room: 61, channel: null });
  await roomImage("cRoPeer", { owner: MOD, persona: 910, verseType: "aesthetic_club", room: 61, channel: null });
  await roomImage("cRoPriv", { owner: MEMBER, persona: 900, verseType: "aesthetic_club", room: 62, channel: null });
  await roomImage("cRoWrongVerse", { owner: OUTSIDER, persona: 920, verseType: "aesthetic_club", room: 61, channel: null });
  await holdChecking(MSG.roHeld);
  await db.query(`INSERT INTO moderation_subject_state (id, subject_type, subject_id, origin_architecture, owner_user_id, visibility_state,
      decision_state, reason_codes, metadata, created_at, updated_at)
    VALUES (gen_random_uuid(), 'verse_chat_message', $1, 'main', 28, 'removed', 'removed', '["spam"]', '{}', now(), now())`, [MSG.roRemoved]);
  // Every message that names a channel, and the legacy chat key: the S7 equivalence set (the 28 proof's whole matrix).
  const EQUIV = ["pub", "pubMultipart", "mod", "priv", "held", "removed", "fenced", "erased", "copyright", "techSender", "deactSender",
    "noTypeSender", "legacy", "chDangling", "chForeignRoom", ...CUSTOM];

  await db.query(m28);
  await check("S0 the disposable authority is md5-identical to production after 28 (fixture + 19 + 28 = the 2 Nov live read)", async () => {
    assert.equal(await md5Of(), LIVE_MD5);
  });

  let equivBefore;
  await check("S1 before 30 (the defect): a room-only image is refused to its sender and members, predefined and custom, staged or multipart", async () => {
    for (const key of ["ro", "roMultipart"]) for (const viewer of [SENDER, MEMBER, MOD]) assert.equal(await may(OBJ[key], viewer), false, `${key} ${viewer}`);
    for (const viewer of [MEMBER, MOD]) assert.equal(await may(OBJ.cRo, viewer), false, `cRo ${viewer}`);
    assert.equal(await may(OBJ.pub, MEMBER), true, "control: a channel image is served after 28");
    equivBefore = await answers(EQUIV);
  });

  await check("S2 30 refuses a drifted authorize_owned_media_v4 and changes nothing; it applies once; a re-run changes nothing", async () => {
    const def = (await one(`SELECT pg_get_functiondef('public.${V4}'::regprocedure) d`)).d;
    await db.query(def.replace("DECLARE o owned_media_objects;", "DECLARE o owned_media_objects; /* drift */"));
    const refused = await errorOf(db.query(migration));
    assert.match(refused?.message || "", /md5 is [0-9a-f]{32} \(expected 24efe4ded642666129bc61c2e184ef2d\)/);
    await db.query(def);
    assert.equal(await md5Of(), LIVE_MD5);
    await db.query(migration);
    const patched = await md5Of();
    assert.notEqual(patched, LIVE_MD5);
    const body = (await one(`SELECT pg_get_functiondef('public.${V4}'::regprocedure) d`)).d;
    assert.equal(body.match(/PS-SWEEP 30 732/g).length, 4);
    assert.equal(body.match(/PS-SWEEP 28 732/g).length, 3, "28's three patches are kept");
    assert.equal(body.includes("room.id=c.room_id AND room.verse_id=c.verse_id"), false);
    await db.query(migration);
    assert.equal(await md5Of(), patched, "second run: nothing changed");
    cells.patchedMd5 = patched;
    process.stdout.write(`     patched authorize_owned_media_v4 md5 ${patched}\n`);
  });

  await check("S3 predefined room-only after 30: members served; anon, seat-only, left, banned, blocked, other-Verse refused; foreign, deactivated or untyped sender refused", async () => {
    for (const key of ["ro", "roMultipart"]) {
      // DEACT and NOTYPE hold ACTIVE Verse memberships: the API's read (fetchActiveMembership: verse, user, status
      // active) admits them, so the byte authority does too, exactly as it does for a channel message (S7).
      for (const viewer of [SENDER, MEMBER, MOD, ROOMMATE, GRANTED, TECHIE, DEACT, NOTYPE]) assert.equal(await may(OBJ[key], viewer), true, `${key} ${viewer}`);
      for (const viewer of [ANON, SEATONLY, LEFT, BANNED, BLOCKED, OUTSIDER]) assert.equal(await may(OBJ[key], viewer), false, `${key} ${viewer}`);
      for (const viewer of VIEWERS) assert.equal(await may(OBJ[key], viewer), await may(OBJ.pub, viewer), `${key} ${viewer}: the same audience as the room's members channel`);
    }
    for (const key of ["roTech", "roDeact", "roNoType"]) for (const viewer of VIEWERS) assert.equal(await may(OBJ[key], viewer), false, `${key} ${viewer}`);
  });

  await check("S4 room-only binding: private room members only; inactive room, another Verse's room, a dangling or foreign channel refuse everyone", async () => {
    assert.equal(await may(OBJ.roPriv, MEMBER), false, "private room: member outside the room");
    assert.equal(await may(OBJ.roPriv, ROOMMATE), true, "private room: room member");
    assert.equal(await may(OBJ.roPriv, SENDER), true, "private room: the sender (a room member)");
    assert.equal(await may(OBJ.roPriv, ANON), false);
    for (const key of ["roInactive", "roOtherVerseRoom", "chDangling", "chForeignRoom"]) for (const viewer of VIEWERS) assert.equal(await may(OBJ[key], viewer), false, `${key} ${viewer}`);
  });

  await check("S5 every earlier guard still refuses a room-only image: removed, held (sender only via the 19 owner view), contained Verse", async () => {
    for (const viewer of VIEWERS) assert.equal(await may(OBJ.roRemoved, viewer), false, `roRemoved ${viewer}`);
    assert.equal(await may(OBJ.roHeld, SENDER), true, "held: its sender (migration 19 owner view)");
    for (const viewer of VIEWERS.filter((v) => v !== SENDER)) assert.equal(await may(OBJ.roHeld, viewer), false, `roHeld ${viewer}`);
    await db.query("INSERT INTO verse_platform_containment(verse_id, state, updated_at) VALUES (1, 'quarantined', now())");
    for (const viewer of VIEWERS) assert.equal(await may(OBJ.ro, viewer), false, `contained Verse ${viewer}`);
    await db.query("DELETE FROM verse_platform_containment WHERE verse_id = 1");
    assert.equal(await may(OBJ.ro, MEMBER), true, "containment lifted");
  });

  await check("S6 custom Verse room-only: owner and member served, outsiders refused; private room members only; another Verse's persona refused", async () => {
    for (const key of ["cRo", "cRoPeer"]) {
      assert.equal(await may(OBJ[key], MEMBER), true, `${key}: the Verse owner`);
      assert.equal(await may(OBJ[key], MOD), true, `${key}: a member`);
      for (const viewer of [ANON, OUTSIDER, SENDER, SEATONLY]) assert.equal(await may(OBJ[key], viewer), false, `${key} ${viewer}`);
    }
    assert.equal(await may(OBJ.cRoPriv, MEMBER), true, "custom private room: the owner (a room member)");
    assert.equal(await may(OBJ.cRoPriv, MOD), false, "custom private room: a member outside the room");
    for (const viewer of VIEWERS) assert.equal(await may(OBJ.cRoWrongVerse, viewer), false, `cRoWrongVerse ${viewer}`);
  });

  await check("S7 every message that names a channel, and the legacy key: every (object, viewer) answer is identical before and after 30", async () => {
    const after = await answers(EQUIV);
    assert.deepEqual(after, equivBefore);
    assert.equal(after[`pub:${MEMBER}`], true);
    assert.equal(after[`mod:${MEMBER}`], false, "mod-only channel: still refused to a member");
    assert.equal(after[`chDangling:${SENDER}`], false);
    process.stdout.write(`     ${Object.keys(after).length} channel/legacy (object, viewer) answers unchanged\n`);
  });

  await check("S8 class probe: the send path writes exactly three shapes, each covered; catalog and D-066", async () => {
    // JS writers of verse_chat_messages rows (every .from("verse_chat_messages").insert in backend-logic, not tests).
    const root = new URL("../", import.meta.url);
    const files = [];
    const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (["node_modules", "tests", "scripts", ".git"].includes(e.name)) continue;
      const p = new URL(e.name + (e.isDirectory() ? "/" : ""), dir);
      if (e.isDirectory()) walk(p); else if (e.name.endsWith(".js") || e.name.endsWith(".mjs")) files.push(p);
    } };
    walk(root);
    const writers = [];
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      for (const m of text.matchAll(/from\(\s*["']verse_chat_messages["']\s*\)\s*\.insert\(/g)) {
        const fnStart = text.lastIndexOf("export async function ", m.index);
        writers.push({ file: f.pathname.split("/backend-logic/")[1], fn: /export async function (\w+)/.exec(text.slice(fnStart))[1], body: text.slice(fnStart, m.index) });
      }
    }
    assert.deepEqual(writers.map((w) => `${w.file}:${w.fn}`).sort(), ["verseArch/verseModel.js:sendRoomMessage", "verseArch/verseModel.js:sendRoomMessageByRoomId"]);
    const legacy = writers.find((w) => w.fn === "sendRoomMessage").body;
    assert.equal(/\broom_id\s*:/.test(legacy) || /\bchannel_id\s*:/.test(legacy), false, "sendRoomMessage writes the legacy key shape (no room, no channel)");
    const byRoom = writers.find((w) => w.fn === "sendRoomMessageByRoomId").body;
    assert.match(byRoom, /room_id:\s*roomId/, "sendRoomMessageByRoomId always writes the room");
    assert.match(byRoom, /if \(channelId != null\) insertRow\.channel_id = channelId;/, "and the channel only when one is named: room-only or channel");
    const service = readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
    assert.match(service, /resolvedChannelId = target\.channel \? Number\(target\.channel\.id\) : null;/, "a room with no channel is sent room-only");
    // SQL writers (Channel Hub reliable send, attachments, protected conversations): every one refuses a NULL channel.
    const sqlDir = new URL("../scripts/sql/", import.meta.url);
    let sqlWriters = 0;
    for (const f of readdirSync(sqlDir).filter((x) => x.endsWith(".sql") && !x.includes("rollback"))) {
      const text = readFileSync(new URL(f, sqlDir), "utf8");
      for (const m of text.matchAll(/INSERT INTO public\.verse_chat_messages \(/g)) {
        const fnText = text.slice(text.lastIndexOf("CREATE OR REPLACE FUNCTION", m.index), m.index);
        assert.match(fnText, /p_channel_id IS NULL/, `${f}: the SQL writer refuses a NULL channel (channel shape only)`);
        sqlWriters += 1;
      }
    }
    assert.ok(sqlWriters >= 4, `SQL writers found: ${sqlWriters}`);
    // Each of the three shapes, staged and multipart, has a served case in this proof.
    for (const [shape, keys] of [["legacy key", ["legacy"]], ["room-only", ["ro", "roMultipart"]], ["channel", ["pub", "pubMultipart"]]]) {
      for (const key of keys) assert.equal(await may(OBJ[key], MEMBER), true, `${shape}: ${key} served to a member`);
    }
    process.stdout.write(`     writers: 2 JS (legacy; room-only or channel), ${sqlWriters} SQL (channel only)\n`);
    const row = await one(`SELECT p.prosecdef, has_function_privilege('service_role', p.oid, 'EXECUTE') sr,
        has_function_privilege('anon', p.oid, 'EXECUTE') anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') auth
      FROM pg_proc p WHERE p.oid = $1::regprocedure`, [`public.${V4}`]);
    assert.deepEqual(row, { prosecdef: true, sr: true, anon: false, auth: false });
    const c = new pg.Client({ connectionString: db.connectionString });
    await c.connect();
    try {
      await c.query("SET ROLE service_role");
      assert.equal((await c.query("SELECT count(*)::int n FROM authorize_owned_media($1, $2)", [OBJ.ro, MEMBER])).rows[0].n, 1);
      assert.equal((await c.query("SELECT count(*)::int n FROM authorize_owned_media($1, $2)", [OBJ.ro, SEATONLY])).rows[0].n, 0);
      await c.query("RESET ROLE");
      await c.query("SET ROLE anon");
      const denied = await errorOf(c.query("SELECT count(*) FROM authorize_owned_media_v4($1, $2)", [OBJ.ro, MEMBER]));
      assert.match(denied?.message || "", /permission denied/);
    } finally { await c.end(); }
  });

  await check("S9 rollback restores 24efe4de exactly; the defect is back; a second rollback changes nothing; re-apply works", async () => {
    await db.query(rollback);
    assert.equal(await md5Of(), LIVE_MD5);
    assert.equal(await may(OBJ.ro, MEMBER), false, "the defect is back after the rollback");
    assert.deepEqual(await answers(EQUIV), equivBefore, "channel/legacy answers as before");
    await db.query(rollback);
    assert.equal(await md5Of(), LIVE_MD5, "a second rollback changes nothing");
    await db.query(migration);
    assert.equal(await md5Of(), cells.patchedMd5);
    assert.equal(await may(OBJ.ro, MEMBER), true);
  });
} finally {
  await db.stop?.();
  await db.close?.();
}
const receipt = { proof: "roomOnlyMediaBinding", migration: "PLATFORM_SWEEP_2026-11-02_30_room_only_media_binding.sql", liveMd5: LIVE_MD5,
  patchedMd5: cells.patchedMd5, passed: cells.filter((c) => typeof c === "string").length, cells: cells.filter((c) => typeof c === "string") };
if (opts.out) writeFileSync(opts.out, JSON.stringify(receipt, null, 2) + "\n");
process.stdout.write(`${receipt.passed}/10 cells passed\n`);
if (receipt.passed !== 10) process.exitCode = 1;
