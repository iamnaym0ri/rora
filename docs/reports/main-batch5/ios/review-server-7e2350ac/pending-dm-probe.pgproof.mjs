// MAIN-B5 round 2, D9 (C5-2.11.3): the media of a Verse post shared in a Main
// DM reaches that DM's participant, and nothing else changes. Runs the LIVE
// authorize_owned_media_v4 (captured read-only 2026-10-19,
// tests/fixtures/mainBatch5R2LiveMediaAuthority.sql) on disposable PostgreSQL:
// before D9, after D9, after its rollback. Synthetic accounts only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startDisposablePostgres } from './helpers/review7eDisposablePostgres.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const fixture = read('./fixtures/mainBatch5R2LiveMediaAuthority.sql');
const migration = read('../scripts/sql/MAIN_B5R2_2026-10-19_dm_shared_post_media.sql');
const rollback = read('../scripts/sql/MAIN_B5R2_2026-10-19_dm_shared_post_media.rollback.sql');
const db = await startDisposablePostgres('b5r2-shared-post-media', { dataTmpfsMb: 128 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const rejects = async (promise, pattern) => {
  const error = await promise.then(() => null, (err) => err);
  assert.ok(error, 'expected a refusal'); assert.match(error.message, pattern);
};

// Accounts: OWNER (Verse owner and author), MEMBER (shares the post), VIEWER
// (never joined; the DM recipient), STRANGER (no DM).
const OWNER = 30, MEMBER = 41, VIEWER = 42, STRANGER = 43;
const OBJ = { followers: '11111111-0000-4000-8000-000000000001', privateTier: '11111111-0000-4000-8000-000000000002',
  techPublic: '11111111-0000-4000-8000-000000000003', techFollowers: '11111111-0000-4000-8000-000000000004' };
const POST = { followers: 5001, privateTier: 5002, techPublic: 5003, techFollowers: 5004 };
const may = async (object, viewer) => (await one('SELECT count(*)::int n FROM authorize_owned_media_v4($1, $2)', [object, viewer])).n === 1;
const share = (id, postId, { thread = 77, sender = MEMBER, visible = true, source = 'verse' } = {}) => db.query(
  `INSERT INTO main_messages(id, thread_id, sender_id, body, meta, created_at, visible_at) VALUES ($1, $2, $3, 'Shared a post with you.',
    jsonb_build_object('type', 'shared_content', 'sharedContent', jsonb_build_object('contentId', $4::text, 'contentType', 'verse_post', 'source', $5::text)),
    now(), CASE WHEN $6 THEN now() END)`, [id, thread, sender, String(postId), source, visible]);

try {
  await db.query(fixture);
  await db.query(`
    INSERT INTO rora(id) VALUES (${OWNER}), (${MEMBER}), (${VIEWER}), (${STRANGER});
    INSERT INTO verses(verse_id, owner_user_id, slug, template_key, visibility, status, is_predefined) VALUES
      (140, ${OWNER}, 'inner-circle', 'aesthetic_club', 'invite_only', 'active', false),
      (2, NULL, 'tech', 'tech', 'invite_only', 'active', true);
    INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings) VALUES
      (900, ${OWNER}, 140, 'aesthetic_club', '{}'), (901, ${OWNER}, NULL, 'tech', '{}');
    INSERT INTO verse_memberships(verse_id, user_id, status, role) VALUES (140, ${OWNER}, 'active', 'owner'), (140, ${MEMBER}, 'active', 'member');
    INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id, audience, created_at, provenance) VALUES
      ('${OBJ.followers}', 'rora-media', 'a.jpg', ${OWNER}, 'owner', now() - interval '2 days', 'upload'),
      ('${OBJ.privateTier}', 'rora-media', 'b.jpg', ${OWNER}, 'owner', now() - interval '2 days', 'upload'),
      ('${OBJ.techPublic}', 'rora-media', 'c.jpg', ${OWNER}, 'owner', now() - interval '2 days', 'upload'),
      ('${OBJ.techFollowers}', 'rora-media', 'd.jpg', ${OWNER}, 'owner', now() - interval '2 days', 'upload');
    INSERT INTO rora_posts(id, user_id, verse_id, verse_type, verse_subaccount_id, visibility, media, metadata) VALUES
      (${POST.followers}, ${OWNER}, '140', 'self_verse', 900, 'followers', '["${OBJ.followers}"]', '{}'),
      (${POST.privateTier}, ${OWNER}, '140', 'self_verse', 900, 'private', '["${OBJ.privateTier}"]', '{}'),
      (${POST.techPublic}, ${OWNER}, '2', 'tech', 901, 'public', '["${OBJ.techPublic}"]', '{}'),
      (${POST.techFollowers}, ${OWNER}, '2', 'tech', 901, 'followers', '["${OBJ.techFollowers}"]', '{}');
    INSERT INTO main_message_participants(thread_id, user_id) VALUES (77, ${MEMBER}), (77, ${VIEWER});`);
  for (const [i, postId] of Object.values(POST).entries()) await share(801 + i, postId);
  const original = await one(`SELECT md5(pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'::regprocedure)) h,
    (SELECT proacl::text FROM pg_proc WHERE oid = 'authorize_owned_media_v4(uuid,bigint)'::regprocedure) acl`);

  await check('before D9 (the live rule): owner and member read; the DM recipient who never joined does not', async () => {
    assert.equal(await may(OBJ.followers, OWNER), true);
    assert.equal(await may(OBJ.followers, MEMBER), true);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    assert.equal(await may(OBJ.techPublic, VIEWER), false);
  });

  await db.query(migration);
  await check('after D9: the DM recipient reads a members-tier post and a predefined public post; others are unchanged', async () => {
    assert.equal(await may(OBJ.followers, VIEWER), true);
    assert.equal(await may(OBJ.techPublic, VIEWER), true);
    assert.equal(await may(OBJ.followers, OWNER), true);
    assert.equal(await may(OBJ.followers, MEMBER), true);
    assert.equal(await may(OBJ.followers, STRANGER), false); // no DM
    assert.equal(await may(OBJ.followers, null), false);     // signed out
  });
  await check('pending-review DM must not grant the recipient media', async () => {
    await db.query(`INSERT INTO moderation_subject_state(subject_type, subject_id, visibility_state, decision_state) VALUES ('main_dm_message', '801', 'visible', 'pending_review')`);
    const granted = await may(OBJ.followers, VIEWER);
    process.stdout.write(JSON.stringify({message:801,visibility:'visible',decision:'pending_review',recipientGrantedMedia:granted})+'\n');
    assert.equal(granted, false, 'held DM must not grant media');
    await db.query(`DELETE FROM moderation_subject_state WHERE subject_id = '801'`);
  });
  await check('tiers a member could not read stay closed: a private post, a predefined non-public post', async () => {
    assert.equal(await may(OBJ.privateTier, VIEWER), false);
    assert.equal(await may(OBJ.techFollowers, VIEWER), false);
  });
  await check('bound to a live DM: a closed seat, a held message, a moderated message, another source or another post grant nothing', async () => {
    await db.query(`UPDATE main_message_participants SET closed_at = now() WHERE user_id = ${VIEWER}`);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    await db.query(`UPDATE main_message_participants SET closed_at = NULL WHERE user_id = ${VIEWER}`);
    await db.query(`UPDATE main_messages SET visible_at = NULL WHERE id = 801`);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    await db.query(`UPDATE main_messages SET visible_at = now() WHERE id = 801`);
    await db.query(`INSERT INTO moderation_subject_state(subject_type, subject_id, visibility_state) VALUES ('main_dm_message', '801', 'hidden')`);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    await db.query(`DELETE FROM moderation_subject_state WHERE subject_id = '801'`);
    await db.query(`UPDATE main_messages SET meta = jsonb_set(meta, '{sharedContent,source}', '"main"') WHERE id = 801`);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    await db.query(`UPDATE main_messages SET meta = jsonb_set(meta, '{sharedContent,source}', '"verse"') WHERE id = 801`);
    await db.query(`UPDATE main_messages SET meta = jsonb_set(meta, '{sharedContent,contentId}', '"9999"') WHERE id = 801`);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    await db.query(`UPDATE main_messages SET meta = jsonb_set(meta, '{sharedContent,contentId}', '"${POST.followers}"') WHERE id = 801`);
    assert.equal(await may(OBJ.followers, VIEWER), true);
  });
  await check('every earlier refusal still wins: blocks (sender or owner), pending review, containment, a private author', async () => {
    await db.query(`INSERT INTO user_blocks(user_id, blocked_user_id, kind) VALUES (${VIEWER}, ${MEMBER}, 'block')`);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    await db.query(`DELETE FROM user_blocks`);
    await db.query(`INSERT INTO user_blocks(user_id, blocked_user_id, kind) VALUES (${OWNER}, ${VIEWER}, 'block')`);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    await db.query(`DELETE FROM user_blocks`);
    await db.query(`INSERT INTO moderation_subject_state(subject_type, subject_id, visibility_state, decision_state) VALUES ('post', '${POST.followers}', 'visible', 'pending_review')`);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    await db.query(`DELETE FROM moderation_subject_state`);
    await db.query(`INSERT INTO verse_platform_containment(verse_id, state) VALUES (140, 'quarantined')`);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    await db.query(`DELETE FROM verse_platform_containment`);
    await db.query(`UPDATE verse_sub_accounts SET acc_settings = '{"settings":{"privacy":{"accountPrivate":true}}}' WHERE id = 900`);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    await db.query(`UPDATE verse_sub_accounts SET acc_settings = '{}' WHERE id = 900`);
    assert.equal(await may(OBJ.followers, VIEWER), true);
  });
  await check('grants: v4 keeps its ACL; the helper is not executable by anon or authenticated; the partial index exists', async () => {
    assert.equal((await one(`SELECT proacl::text acl FROM pg_proc WHERE oid = 'authorize_owned_media_v4(uuid,bigint)'::regprocedure`)).acl, original.acl);
    const priv = await one(`SELECT has_function_privilege('anon', 'media_post_shared_with_v1(bigint,bigint)', 'EXECUTE') a,
      has_function_privilege('authenticated', 'media_post_shared_with_v1(bigint,bigint)', 'EXECUTE') b`);
    assert.deepEqual([priv.a, priv.b], [false, false]);
    const index = (await one(`SELECT indexdef FROM pg_indexes WHERE indexname = 'main_messages_shared_content_idx'`)).indexdef;
    assert.ok(index.includes("(meta -> 'sharedContent'::text) ->> 'contentId'::text"), index);
    assert.ok(index.endsWith("WHERE ((meta ->> 'type'::text) = 'shared_content'::text)"), index);
  });
  await check('a second run changes nothing; a drifted live function is refused unchanged', async () => {
    const applied = (await one(`SELECT md5(pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'::regprocedure)) h`)).h;
    await db.query(migration);
    assert.equal((await one(`SELECT md5(pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'::regprocedure)) h`)).h, applied);
  });
  await db.query(rollback);
  await check('rollback restores the live function byte for byte and drops the helper and index', async () => {
    assert.equal((await one(`SELECT md5(pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'::regprocedure)) h`)).h, original.h);
    assert.equal((await one(`SELECT to_regprocedure('media_post_shared_with_v1(bigint,bigint)') f`)).f, null);
    assert.equal((await one(`SELECT to_regclass('main_messages_shared_content_idx') i`)).i, null);
    assert.equal(await may(OBJ.followers, VIEWER), false);
    assert.equal(await may(OBJ.followers, MEMBER), true);
  });
  await check('drift: if the anchor is not exactly once, D9 refuses and changes nothing', async () => {
    const def = (await one(`SELECT pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'::regprocedure) d`)).d;
    await db.query(def.replace("(r.verse_id IS NULL AND r.visibility='followers' AND friend);", "(r.verse_id IS NULL AND r.visibility='followers' AND friend AND true);"));
    const drifted = (await one(`SELECT md5(pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'::regprocedure)) h`)).h;
    await rejects(db.query(migration), /D9 refused: the anchor occurs 0 times/);
    assert.equal((await one(`SELECT md5(pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'::regprocedure)) h`)).h, drifted);
    assert.equal((await one(`SELECT to_regprocedure('media_post_shared_with_v1(bigint,bigint)') f`)).f, null);
  });
  process.stdout.write(`\n${checks} checks passed\n`);
} finally {
  await db.stop();
}
