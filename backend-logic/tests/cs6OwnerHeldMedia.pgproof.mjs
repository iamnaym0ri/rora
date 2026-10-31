// PLATFORM-SWEEP 19 (CS-6 item 2 gap G1, PS-SAFE-API-912): the sender or author opens their own media while
// its automated check is open, and nobody else does. Runs the LIVE byte authorities (captured read-only on
// 2026-10-31, tests/fixtures/cs6OwnerHeldMediaLive-2026-10-31.sql) on a disposable PostgreSQL 17: before 19,
// after 19, after its rollback. Synthetic accounts only.
//
//   G0 the disposable authorities are md5-identical to production
//   G1 before 19 (the gap): an owner's held Main DM, Verse DM, Verse chat, channel, post and Channel Hub media
//      is refused to the owner too
//   G2 19 refuses a drifted authorize_owned_media_v4 and changes nothing; it applies, and a second run changes nothing
//   G3 messages (Main DM, Verse DM, Verse chat key, Verse channel): owner reads while checking and while held for
//      review; the other participant, a stranger and an anonymous viewer (p_viewer NULL) never do
//   G4 refused, removed, restricted (child-safety code, open case), a foreign reason code and a quarantine
//      without an admission stay refused to the owner
//   G5 released: everyone the branch admits reads, exactly as before
//   G6 posts: the author reads during the gate's machine hold; members, strangers and anonymous viewers don't;
//      a text hold, a person's hold, a worker quarantine and a restricted post stay refused to the author
//   G7 Channel Hub v2: the sender gets the row (owner_held true) while checking; others get nothing; refused,
//      restricted and released behave as v1; v1 is unchanged
//   G8 catalog: the helper and v2 are SECURITY DEFINER, EXECUTE for service_role only; D-066: service_role
//      calls authorize_owned_media, the helper and v2
//   G9 rollback restores the live md5 exactly and drops v2 and the helper; re-apply works
//
//   node tests/cs6OwnerHeldMedia.pgproof.mjs [--image=postgres:17] [--out=/abs/receipt.json]
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const fixture = read("./fixtures/cs6OwnerHeldMediaLive-2026-10-31.sql");
const migration = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_19_owner_held_media.sql");
const rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_19_owner_held_media.rollback.sql");
const LIVE_MD5 = Object.fromEntries([...fixture.matchAll(/^--\s+(\S+\(.*?\)) md5 ([0-9a-f]{32})$/gm)].map((m) => [m[1], m[2]]));
const V4 = "authorize_owned_media_v4(uuid,bigint)";

const db = await startDisposablePostgres("cs6-g1", { dataTmpfsMb: 128, image: opts.image || "postgres:17" });
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const errorOf = (promise) => promise.then(() => null, (error) => error);
const md5Of = async (sig) => (await one(`SELECT md5(pg_get_functiondef('public.${sig}'::regprocedure)) AS m`)).m;
const exists = async (sig) => (await one("SELECT to_regprocedure($1) IS NOT NULL AS e", [`public.${sig}`])).e;

// Accounts: OWNER (sender, author, Verse owner), PEER (the other participant and member), STRANGER (no seat).
const OWNER = 30, PEER = 31, STRANGER = 32;
const ANON = null;
const OBJ = {
  mainDm: "22222222-0000-4000-8000-000000000001", verseDm: "22222222-0000-4000-8000-000000000002",
  chatKey: "22222222-0000-4000-8000-000000000003", channel: "22222222-0000-4000-8000-000000000004",
  post: "22222222-0000-4000-8000-000000000005",
};
const MSG = { mainDm: "9001", verseDm: "33333333-0000-4000-8000-000000000001", chatKey: "33333333-0000-4000-8000-000000000002",
  channel: "33333333-0000-4000-8000-000000000003", hub: "33333333-0000-4000-8000-000000000004" };
const POST = "5001";
const HUB = { attachment: "44444444-0000-4000-8000-000000000001", stage: "44444444-0000-4000-8000-000000000002" };
const SUBJECT = { mainDm: ["main_dm_message", MSG.mainDm], verseDm: ["verse_dm_message", MSG.verseDm],
  chatKey: ["verse_chat_message", MSG.chatKey], channel: ["verse_chat_message", MSG.channel], hub: ["verse_chat_message", MSG.hub] };
const REV = "a".repeat(64);

const may = async (object, viewer) => (await one("SELECT count(*)::int n FROM authorize_owned_media_v4($1, $2)", [object, viewer])).n === 1;
const hubRow = async (viewer, fn = "v2") => fn === "v2"
  ? (await db.query("SELECT owner_held FROM get_channel_hub_attachment_access_target_v2($1, $2, $3)", [MSG.hub, HUB.attachment, viewer])).rows[0] || null
  : (await db.query("SELECT 1 FROM get_channel_hub_attachment_access_target($1, $2)", [MSG.hub, HUB.attachment])).rows[0] || null;

// One subject's moderation state and current admission (the shapes media_safety_hold_subject_v1 and the
// decision writers leave behind; the fixture tables carry no keys, so this replaces both rows).
async function setState([type, id], { visibility, decision = "pending_review", admission = null, reasonCodes = [], holdReason = null,
  assessmentCodes = null, human = null, actionedBy = null, metadata = {} }) {
  await db.query("DELETE FROM moderation_subject_state WHERE subject_type=$1 AND subject_id=$2", [type, id]);
  await db.query("DELETE FROM media_admissions WHERE subject_type=$1 AND subject_id=$2", [type, id]);
  await db.query("DELETE FROM child_safety_cases WHERE subject_type=$1 AND subject_id=$2", [type, id]);
  let admissionId = null;
  if (admission) {
    admissionId = (await one(`INSERT INTO media_admissions (id, subject_type, subject_id, revision, owner_user_id, state, origin,
        required_capabilities, objects, hold_reason, assessment, human_decision, admitted_at, updated_at)
      VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 'db_default', '{suitability.image}', '[]', $6, $7, $8, now(), now()) RETURNING id::text`,
    [type, id, REV, OWNER, admission, holdReason,
      assessmentCodes ? JSON.stringify({ suitability: { verdict: "review", reasonCodes: assessmentCodes } }) : null,
      human ? JSON.stringify({ ...human, revision: REV }) : null])).id;
  }
  if (visibility) {
    await db.query(`INSERT INTO moderation_subject_state (id, subject_type, subject_id, origin_architecture, owner_user_id,
        visibility_state, decision_state, reason_codes, actioned_by, metadata, created_at, updated_at)
      VALUES (gen_random_uuid(), $1, $2, 'main', $3, $4, $5, $6, $7, $8, now(), now())`,
    [type, id, OWNER, visibility, decision, JSON.stringify(reasonCodes), actionedBy,
      JSON.stringify({ ...metadata, ...(admissionId ? { admission: { admissionId, state: admission, revision: REV } } : {}) })]);
  }
  return admissionId;
}
const checking = { visibility: "soft_hidden", admission: "checking" };
const heldForReview = { visibility: "quarantined", admission: "awaiting_review", holdReason: "adult_policy_violation",
  reasonCodes: ["adult_policy_violation"], assessmentCodes: ["adult_policy_violation"] };
const released = { visibility: "visible", decision: "clean", admission: "released" };
const messageKeys = ["mainDm", "verseDm", "chatKey", "channel"];

try {
  await db.query(fixture);
  await db.query(`
    INSERT INTO rora(id) VALUES (${OWNER}), (${PEER}), (${STRANGER});
    INSERT INTO verses(verse_id, owner_user_id, slug, template_key, visibility, status, is_predefined) VALUES
      (140, ${OWNER}, 'held-room', 'aesthetic_club', 'invite_only', 'active', false);
    INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings) VALUES
      (900, ${OWNER}, 140, 'aesthetic_club', '{}'), (910, ${PEER}, 140, 'aesthetic_club', '{}');
    INSERT INTO verse_memberships(verse_id, user_id, status, role, subaccount_id) VALUES
      (140, ${OWNER}, 'active', 'owner', 900), (140, ${PEER}, 'active', 'member', 910);
    INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id, audience, created_at, provenance) VALUES
      ${Object.entries(OBJ).map(([k, id]) => `('${id}', 'rora-media', '${k}.jpg', ${OWNER}, 'owner', now() - interval '2 days', 'upload')`).join(",\n      ")};
    INSERT INTO main_message_participants(thread_id, user_id) VALUES (77, ${OWNER}), (77, ${PEER});
    INSERT INTO main_messages(id, thread_id, sender_id, body, attachments, meta, created_at, visible_at)
      VALUES (${MSG.mainDm}, 77, ${OWNER}, '[sweep-test]', '["${OBJ.mainDm}"]', '{}', now(), now());
    INSERT INTO dm_members(thread_id, subaccount_id) VALUES ('55555555-0000-4000-8000-000000000001', 900), ('55555555-0000-4000-8000-000000000001', 910);
    INSERT INTO dm_messages(id, thread_id, sender_subaccount_id, content, attachments, created_at, visible_at)
      VALUES ('${MSG.verseDm}', '55555555-0000-4000-8000-000000000001', 900, '[sweep-test]', '["${OBJ.verseDm}"]', now(), now());
    INSERT INTO verse_chat_memberships(verse_type, channel_key, subaccount_id) VALUES ('aesthetic_club', 'general', 900), ('aesthetic_club', 'general', 910);
    INSERT INTO verse_chat_rooms(id, verse_id, name, is_private, status) VALUES (61, 140, 'room', false, 'active');
    INSERT INTO verse_chat_channels(id, room_id, verse_id, read_policy, write_policy, status) VALUES (71, 61, 140, 'members', 'members', 'active');
    INSERT INTO verse_chat_messages(id, verse_type, channel_key, sender_subaccount_id, content, media_url, created_at, visible_at, room_id, channel_id) VALUES
      ('${MSG.chatKey}', 'aesthetic_club', 'general', 900, '[sweep-test]', 'https://x/${OBJ.chatKey}', now(), now(), NULL, NULL),
      ('${MSG.channel}', 'aesthetic_club', NULL, 900, '[sweep-test]', 'https://x/${OBJ.channel}', now(), now(), 61, 71),
      ('${MSG.hub}', 'aesthetic_club', NULL, 900, '[sweep-test]', NULL, now(), now(), 61, 71);
    INSERT INTO channel_hub_attachment_stages(id, actor_user_id, verse_id, room_id, channel_id, sender_subaccount_id, storage_bucket, storage_object_key, status, committed_message_id)
      VALUES ('${HUB.stage}', ${OWNER}, 140, 61, 71, 900, 'channel-hub-private', 'hub.jpg', 'committed', '${MSG.hub}');
    INSERT INTO channel_hub_message_attachments(id, message_id, stage_id, ordinal) VALUES ('${HUB.attachment}', '${MSG.hub}', '${HUB.stage}', 0);
    INSERT INTO channel_hub_send_receipts(actor_user_id, verse_id, message_id, room_id, channel_id, sender_subaccount_id, attachment_stage_id)
      VALUES (${OWNER}, 140, '${MSG.hub}', 61, 71, 900, '${HUB.stage}');
    INSERT INTO rora_posts(id, user_id, verse_id, verse_type, verse_subaccount_id, visibility, media, metadata)
      VALUES (${POST}, ${OWNER}, '140', 'aesthetic_club', 900, 'public', '["${OBJ.post}"]', '{}');`);

  await check("G0 the disposable authorities are md5-identical to production (31 Oct capture)", async () => {
    assert.ok(Object.keys(LIVE_MD5).length >= 13);
    for (const [sig, md5] of Object.entries(LIVE_MD5)) assert.equal(await md5Of(sig), md5, sig);
  });

  await check("G1 before 19 (the gap): every owner's own held media is refused to the owner too", async () => {
    for (const key of messageKeys) {
      await setState(SUBJECT[key], checking);
      assert.equal(await may(OBJ[key], OWNER), false, key);
      await setState(SUBJECT[key], released);
      assert.equal(await may(OBJ[key], OWNER), true, `${key} released`);
      assert.equal(await may(OBJ[key], PEER), true, `${key} released, peer`);
    }
    await setState(["post", POST], { visibility: "soft_hidden", metadata: { publicationGate: { hold: true, holdReason: "uncertain_result" } } });
    assert.equal(await may(OBJ.post, OWNER), false, "post");
    await setState(SUBJECT.hub, checking);
    assert.equal(await hubRow(OWNER, "v1"), null, "hub v1");
  });

  await check("G2 19 refuses a drifted authorize_owned_media_v4 and changes nothing; it applies, and a re-run changes nothing", async () => {
    const def = (await one(`SELECT pg_get_functiondef('public.${V4}'::regprocedure) d`)).d;
    await db.query(def.replace("DECLARE o owned_media_objects;", "DECLARE o owned_media_objects; /* drift */"));
    const refused = await errorOf(db.query(migration));
    assert.match(refused?.message || "", /md5 is [0-9a-f]{32} \(expected d341e136f25e4cf7fc12a52b1e22e73d\)/);
    assert.equal(await exists("media_owner_held_view_v1(text,text)"), false, "the helper was rolled back with it");
    await db.query(def);
    assert.equal(await md5Of(V4), LIVE_MD5[V4]);
    await db.query(migration);
    const patched = await md5Of(V4);
    assert.notEqual(patched, LIVE_MD5[V4]);
    const body = (await one(`SELECT pg_get_functiondef('public.${V4}'::regprocedure) d`)).d;
    assert.equal(body.match(/media_owner_held_view_v1\(/g).length, 5);
    await db.query(migration);
    assert.equal(await md5Of(V4), patched, "second run: nothing changed");
    process.stdout.write(`     patched authorize_owned_media_v4 md5 ${patched}\n`);
    cells.patchedMd5 = patched;
  });

  await check("G3 messages: the owner reads while checking and while held for review; the peer, a stranger and anonymous never do", async () => {
    for (const key of messageKeys) {
      for (const state of [checking, heldForReview,
        { visibility: "soft_hidden", admission: "awaiting_review", holdReason: "held_by_reviewer", reasonCodes: ["spam"],
          human: { decision: "hold", reasonCodes: ["spam"] }, actionedBy: null }]) {
        await setState(SUBJECT[key], state);
        assert.equal(await may(OBJ[key], OWNER), true, `${key} ${state.admission} owner`);
        for (const viewer of [PEER, STRANGER, ANON]) assert.equal(await may(OBJ[key], viewer), false, `${key} ${state.admission} ${viewer}`);
      }
    }
  });

  await check("G4 refused, removed, restricted, a foreign reason code and a quarantine without an admission stay refused to the owner", async () => {
    const cases = {
      refused: { visibility: "removed", decision: "actioned", admission: "refused", holdReason: "adult_policy_violation", reasonCodes: ["adult_policy_violation"] },
      restrictedCode: { ...heldForReview, reasonCodes: ["csam_uncertain"], assessmentCodes: ["csam_uncertain"] },
      foreignCode: { ...checking, reasonCodes: ["targeted_harassment"] },
      noAdmission: { visibility: "quarantined", reasonCodes: ["spam"] },
      soloReviewHuman: { visibility: "quarantined", admission: "awaiting_review", holdReason: "held_by_reviewer",
        reasonCodes: ["spam"], human: { decision: "refuse", reasonCodes: ["spam"] } },
    };
    for (const key of messageKeys) {
      for (const [name, state] of Object.entries(cases)) {
        await setState(SUBJECT[key], state);
        assert.equal(await may(OBJ[key], OWNER), false, `${key} ${name}`);
      }
      await setState(SUBJECT[key], checking);
      await db.query("INSERT INTO child_safety_cases(subject_type, subject_id, state) VALUES ($1, $2, 'open')", SUBJECT[key]);
      assert.equal(await may(OBJ[key], OWNER), false, `${key} open child-safety case`);
      await db.query("UPDATE child_safety_cases SET state='resolved' WHERE subject_type=$1 AND subject_id=$2", SUBJECT[key]);
      assert.equal(await may(OBJ[key], OWNER), true, `${key} the case resolved: only the check remains`);
      // An earlier revision refused: the subject stays refused even while a newer one checks.
      await setState(SUBJECT[key], checking);
      await db.query(`INSERT INTO media_admissions (id, subject_type, subject_id, revision, owner_user_id, state, origin, required_capabilities, objects, admitted_at, updated_at)
        VALUES (gen_random_uuid(), $1, $2, $3, ${OWNER}, 'refused', 'db_default', '{}', '[]', now() - interval '1 hour', now())`, [...SUBJECT[key], "b".repeat(64)]);
      assert.equal(await may(OBJ[key], OWNER), false, `${key} an earlier refused revision`);
    }
  });

  await check("G5 released: everyone the branch admits reads, exactly as before", async () => {
    for (const key of messageKeys) {
      await setState(SUBJECT[key], released);
      assert.equal(await may(OBJ[key], OWNER), true, key);
      assert.equal(await may(OBJ[key], PEER), true, key);
      assert.equal(await may(OBJ[key], STRANGER), false, key);
      assert.equal(await may(OBJ[key], ANON), false, key);
    }
  });

  await check("G6 posts: the author reads during the gate's machine hold; nobody else does; other holds stay refused to the author", async () => {
    const gate = (holdReason) => ({ metadata: { publicationGate: { hold: true, holdReason } } });
    for (const reason of ["uncertain_result", "provider_unavailable", "unsupported_format"]) {
      await setState(["post", POST], { visibility: "soft_hidden", ...gate(reason) });
      assert.equal(await may(OBJ.post, OWNER), true, reason);
      for (const viewer of [PEER, STRANGER, ANON]) assert.equal(await may(OBJ.post, viewer), false, `${reason} ${viewer}`);
    }
    const refusedToAuthor = {
      textHold: { visibility: "soft_hidden", reasonCodes: ["targeted_harassment"], ...gate("awaiting_human_review") },
      personsHold: { visibility: "soft_hidden", actionedBy: "66666666-0000-4000-8000-000000000001", ...gate("uncertain_result") },
      cleared: { visibility: "soft_hidden", metadata: { publicationGate: { hold: true, holdReason: "uncertain_result" }, humanClearedAt: "2026-10-31T00:00:00Z" } },
      workerQuarantine: { visibility: "quarantined", reasonCodes: ["adult_policy_violation"], ...gate("uncertain_result") },
      restricted: { visibility: "soft_hidden", reasonCodes: ["csam_uncertain"], ...gate("uncertain_result") },
      removed: { visibility: "removed", decision: "actioned", ...gate("uncertain_result") },
      noGate: { visibility: "soft_hidden" },
    };
    for (const [name, state] of Object.entries(refusedToAuthor)) {
      await setState(["post", POST], state);
      assert.equal(await may(OBJ.post, OWNER), false, name);
    }
    await setState(["post", POST], { visibility: "soft_hidden", ...gate("uncertain_result") });
    await db.query("INSERT INTO child_safety_cases(subject_type, subject_id, state) VALUES ('post', $1, 'open')", [POST]);
    assert.equal(await may(OBJ.post, OWNER), false, "open child-safety case");
    await setState(["post", POST], { visibility: "visible", decision: "clean" });
    assert.equal(await may(OBJ.post, OWNER), true);
    assert.equal(await may(OBJ.post, PEER), true, "a cleared public post reads for members, as before");
  });

  await check("G7 Channel Hub v2: the sender gets the row while checking; others nothing; refused, restricted, released as v1; v1 unchanged", async () => {
    await setState(SUBJECT.hub, checking);
    assert.deepEqual(await hubRow(OWNER), { owner_held: true });
    for (const viewer of [PEER, STRANGER, ANON]) assert.equal(await hubRow(viewer), null, String(viewer));
    assert.equal(await hubRow(OWNER, "v1"), null, "v1 unchanged");
    await setState(SUBJECT.hub, heldForReview);
    assert.deepEqual(await hubRow(OWNER), { owner_held: true });
    assert.equal(await hubRow(PEER), null);
    await setState(SUBJECT.hub, { visibility: "removed", decision: "actioned", admission: "refused", holdReason: "adult_policy_violation", reasonCodes: ["adult_policy_violation"] });
    assert.equal(await hubRow(OWNER), null, "refused");
    await setState(SUBJECT.hub, { ...checking, reasonCodes: ["csam_uncertain"] });
    assert.equal(await hubRow(OWNER), null, "restricted");
    await setState(SUBJECT.hub, released);
    assert.deepEqual(await hubRow(PEER), { owner_held: false });
    assert.deepEqual(await hubRow(OWNER), { owner_held: false });
    assert.ok(await hubRow(OWNER, "v1"));
  });

  await check("G8 catalog: SECURITY DEFINER, EXECUTE for service_role only; D-066 runtime reads as service_role", async () => {
    for (const sig of ["media_owner_held_view_v1(text,text)", "get_channel_hub_attachment_access_target_v2(uuid,uuid,bigint)", V4]) {
      const row = await one(`SELECT p.prosecdef, has_function_privilege('service_role', p.oid, 'EXECUTE') sr,
          has_function_privilege('anon', p.oid, 'EXECUTE') anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') auth
        FROM pg_proc p WHERE p.oid = $1::regprocedure`, [`public.${sig}`]);
      assert.deepEqual(row, { prosecdef: true, sr: true, anon: false, auth: false }, sig);
    }
    await setState(SUBJECT.mainDm, checking);
    await setState(SUBJECT.hub, checking);
    const c = new pg.Client({ connectionString: db.connectionString });
    await c.connect();
    try {
      await c.query("SET ROLE service_role");
      assert.equal((await c.query("SELECT count(*)::int n FROM authorize_owned_media($1, $2)", [OBJ.mainDm, OWNER])).rows[0].n, 1);
      assert.equal((await c.query("SELECT count(*)::int n FROM authorize_owned_media($1, $2)", [OBJ.mainDm, PEER])).rows[0].n, 0);
      assert.equal((await c.query("SELECT media_owner_held_view_v1('main_dm_message', $1) v", [MSG.mainDm])).rows[0].v, true);
      assert.equal((await c.query("SELECT count(*)::int n FROM get_channel_hub_attachment_access_target_v2($1, $2, $3)", [MSG.hub, HUB.attachment, OWNER])).rows[0].n, 1);
      await c.query("RESET ROLE");
      await c.query("SET ROLE anon");
      const denied = await errorOf(c.query("SELECT media_owner_held_view_v1('main_dm_message', $1)", [MSG.mainDm]));
      assert.match(denied?.message || "", /permission denied/);
    } finally { await c.end(); }
  });

  await check("G9 rollback restores the live md5 exactly and drops v2 and the helper; re-apply works", async () => {
    await db.query(rollback);
    assert.equal(await md5Of(V4), LIVE_MD5[V4]);
    assert.equal(await exists("media_owner_held_view_v1(text,text)"), false);
    assert.equal(await exists("get_channel_hub_attachment_access_target_v2(uuid,uuid,bigint)"), false);
    await setState(SUBJECT.mainDm, checking);
    assert.equal(await may(OBJ.mainDm, OWNER), false, "the gap is back after the rollback");
    await db.query(rollback);
    assert.equal(await md5Of(V4), LIVE_MD5[V4], "a second rollback changes nothing");
    await db.query(migration);
    assert.equal(await md5Of(V4), cells.patchedMd5);
    assert.equal(await may(OBJ.mainDm, OWNER), true);
  });

  process.stdout.write(`\n${cells.length}/10 checks passed (disposable PostgreSQL ${(await one("SHOW server_version")).server_version})\n`);
  if (opts.out) writeFileSync(opts.out, JSON.stringify({ checks: [...cells], patchedMd5: cells.patchedMd5, liveMd5: LIVE_MD5[V4] }, null, 2) + "\n");
} finally {
  await db.stop();
}
