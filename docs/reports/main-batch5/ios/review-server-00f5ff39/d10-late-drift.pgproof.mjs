// MAIN-B5 round 2, D10 (C5-2.09.3, owner answer C16): the anonymous Verse
// author's picture through media safety. Runs the LIVE slot check, slot
// installer and media authority (captured read-only 2026-10-19:
// tests/fixtures/mainBatch5R2LiveMediaAuthority.sql and
// tests/fixtures/mainBatch5R2LiveMediaSafetySlots.sql) on disposable
// PostgreSQL: before D10, without D8, after D10, with D9 as well, and after
// each rollback. Synthetic accounts and objects only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startDisposablePostgres } from './helpers/review7eDisposablePostgres.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const fixtures = [read('./fixtures/mainBatch5R2LiveMediaAuthority.sql'), read('./fixtures/mainBatch5R2LiveMediaSafetySlots.sql')];
const d8 = read('../scripts/sql/MAIN_B5R2_2026-10-19_verse_engagement_settings.sql');
const d8Rollback = read('../scripts/sql/MAIN_B5R2_2026-10-19_verse_engagement_settings.rollback.sql');
const d9 = read('../scripts/sql/MAIN_B5R2_2026-10-19_dm_shared_post_media.sql');
const d9Rollback = read('../scripts/sql/MAIN_B5R2_2026-10-19_dm_shared_post_media.rollback.sql');
const d10 = read('../scripts/sql/MAIN_B5R2_2026-10-19_anonymous_author_picture.sql');
const d10Rollback = read('../scripts/sql/MAIN_B5R2_2026-10-19_anonymous_author_picture.rollback.sql');
const db = await startDisposablePostgres('b5r2-anonymous-picture', { dataTmpfsMb: 128 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const rejects = async (promise, pattern) => {
  const error = await promise.then(() => null, (err) => err);
  assert.ok(error, 'expected a refusal'); assert.match(error.message, pattern);
};

const OWNER = 30, MEMBER = 41, STRANGER = 43, BLOCKED = 44;
const PICTURE = '22222222-0000-4000-8000-000000000304';
const FNS = ['media_safety_slot_target_check_v1(text,text,jsonb,bigint)', 'media_safety_install_slot_v1(media_admissions)', 'authorize_owned_media_v4(uuid,bigint)'];
const hashes = async () => Object.fromEntries(await Promise.all(FNS.map(async (fn) => [fn,
  (await one(`SELECT md5(pg_get_functiondef($1::regprocedure)) h`, [fn])).h])));
const target = (verseId, extra = {}) => ({ surface: 'verse_anonymous_author', table: 'verse_engagement_settings', key: { verse_id: verseId },
  column: 'anonymous_picture', value: `https://api.rorasocial.com/media/v1/o/${PICTURE}`, ...extra });
const slotCheck = async (subjectId, t, owner = OWNER) => (await one(
  `SELECT media_safety_slot_target_check_v1('verse_visual', $1, $2::jsonb, $3) r`, [subjectId, JSON.stringify(t), owner])).r;
const admit = async (id, t, owner = OWNER) => db.query(`INSERT INTO media_admissions(id, subject_type, subject_id, owner_user_id, state, objects, pending_target)
  VALUES ($1, 'verse_visual', $2, $3, 'checking', '[]', $4::jsonb)`, [id, `${t.key.verse_id}:anonymous_picture`, owner, JSON.stringify(t)]);
const install = async (id) => (await one(`SELECT media_safety_install_slot_v1(a) r FROM media_admissions a WHERE a.id = $1`, [id])).r;
const may = async (viewer) => (await one('SELECT count(*)::int n FROM authorize_owned_media_v4($1, $2)', [PICTURE, viewer])).n === 1;

try {
  for (const sql of fixtures) await db.query(sql);
  await db.query(`ALTER TABLE rora ADD PRIMARY KEY (id); ALTER TABLE verses ADD PRIMARY KEY (verse_id);
    INSERT INTO rora(id) VALUES (${OWNER}), (${MEMBER}), (${STRANGER}), (${BLOCKED});
    INSERT INTO verses(verse_id, owner_user_id, slug, template_key, visibility, status, is_predefined) VALUES
      (304, ${OWNER}, 'inner-circle', 'aesthetic_club', 'invite_only', 'active', false),
      (305, ${MEMBER}, 'other', 'aesthetic_club', 'public', 'active', false);
    INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id, audience, created_at, provenance) VALUES
      ('${PICTURE}', 'rora-media', 'anon.jpg', ${OWNER}, 'owner', now() - interval '2 days', 'upload');
    INSERT INTO user_blocks(user_id, blocked_user_id, kind) VALUES (${OWNER}, ${BLOCKED}, 'block');`);
  const original = await hashes();

  await check('before D10 the target is unsupported and nobody else may view the picture', async () => {
    assert.equal(await slotCheck('304:anonymous_picture', target(304)), 'slot_target_unsupported');
    assert.equal(await may(STRANGER), false);
  });
  await check('D10 is refused, changing nothing, until D8 exists', async () => {
    await rejects(db.query(d10), /D10 refused: verse_engagement_settings \(D8\) is not applied/);
    assert.deepEqual(await hashes(), original);
  });

  await db.query(d8);
  await db.query(d10);
  await check('after D10 the slot check admits exactly the owner\'s anonymous_picture target', async () => {
    assert.equal(await slotCheck('304:anonymous_picture', target(304)), null);
    assert.equal(await slotCheck('304:anonymous_picture', target(304), MEMBER), 'slot_target_invalid');   // not the owner
    assert.equal(await slotCheck('305:anonymous_picture', target(305)), 'slot_target_invalid');           // another owner's Verse
    assert.equal(await slotCheck('304:anonymous_picture', target(304, { column: 'anonymous_name' })), 'slot_target_invalid');
    assert.equal(await slotCheck('304:anonymous_picture', target(304, { value: 7 })), 'slot_target_invalid');
    assert.equal(await slotCheck('999:anonymous_picture', target(304)), 'slot_target_invalid');           // subject id names another row
  });
  await check('release installs the picture by upsert (owner only); a second release replaces it', async () => {
    await admit('33333333-0000-4000-8000-000000000001', target(304));
    assert.equal((await install('33333333-0000-4000-8000-000000000001')).installed, true);
    assert.equal((await one(`SELECT anonymous_picture p FROM verse_engagement_settings WHERE verse_id = 304`)).p, target(304).value);
    await admit('33333333-0000-4000-8000-000000000002', target(304, { value: 'https://api.rorasocial.com/media/v1/o/other' }));
    await install('33333333-0000-4000-8000-000000000002');
    assert.equal((await one(`SELECT anonymous_picture p, updated_by u FROM verse_engagement_settings WHERE verse_id = 304`)).p, 'https://api.rorasocial.com/media/v1/o/other');
    await admit('33333333-0000-4000-8000-000000000003', target(304), MEMBER);
    await rejects(install('33333333-0000-4000-8000-000000000003'), /slot_target_invalid/);
    await db.query(`UPDATE verse_engagement_settings SET anonymous_picture = $1 WHERE verse_id = 304`, [target(304).value]);
  });
  await check('the released picture is viewable by anyone who can see the Verse, signed out included', async () => {
    for (const viewer of [OWNER, MEMBER, STRANGER, null]) assert.equal(await may(viewer), true, `viewer ${viewer}`);
  });
  await check('earlier refusals still win: a block with the owner, an unavailable Verse, a copyright restriction', async () => {
    assert.equal(await may(BLOCKED), false);
    await db.query(`INSERT INTO verse_platform_containment(verse_id, state) VALUES (304, 'quarantined')`);
    assert.equal(await may(STRANGER), false);
    await db.query(`DELETE FROM verse_platform_containment`);
    await db.query(`INSERT INTO copyright_use_restrictions(source_table, source_id, object_scope, active) VALUES ('verse_engagement_settings', '304', '${PICTURE}', true)`);
    assert.equal(await may(STRANGER), false);
    await db.query(`DELETE FROM copyright_use_restrictions`);
    await db.query(`UPDATE verse_engagement_settings SET anonymous_picture = NULL WHERE verse_id = 304`);
    assert.equal(await may(STRANGER), false); // removed: no longer a reference
    await db.query(`UPDATE verse_engagement_settings SET anonymous_picture = $1 WHERE verse_id = 304`, [target(304).value]);
  });
  await check('re-running D10 changes nothing; D8\'s rollback is refused while D10 is applied', async () => {
    const applied = await hashes();
    await db.query(d10);
    assert.deepEqual(await hashes(), applied);
    await rejects(db.query(d8Rollback), /D8 rollback refused: D10 is applied/);
  });
  await check('with D9 too: both grants work; rolling D10 back leaves D9 intact; rolling D9 back restores the original', async () => {
    await db.query(d9);
    assert.equal(await may(STRANGER), true);
    const def = (await one(`SELECT pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'::regprocedure) d`)).d;
    assert.ok(def.includes('media_post_shared_with_v1') && def.includes('verse_engagement_settings'));
    await db.query(d10Rollback);
    const afterD10Rollback = (await one(`SELECT pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'::regprocedure) d`)).d;
    assert.ok(afterD10Rollback.includes('media_post_shared_with_v1') && !afterD10Rollback.includes('verse_engagement_settings'));
    assert.equal(await may(STRANGER), false);
    await db.query(d9Rollback);
    assert.deepEqual(await hashes(), original);
  });
  await check('D10 rollback alone restores all three functions byte for byte; then D8 rolls back', async () => {
    await db.query(d10);
    await db.query(d10Rollback);
    assert.deepEqual(await hashes(), original);
    await db.query(d8Rollback);
    assert.equal((await one(`SELECT to_regclass('public.verse_engagement_settings') t`)).t, null);
  });
  await check('independent late drift: failure in THIRD function rolls back first two patches', async () => {
    await db.query(d8);
    const auth = (await one(`SELECT pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'::regprocedure) d`)).d;
    const anchor=" IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload'";
    assert.ok(auth.includes(anchor));
    await db.query(auth.replace(anchor, anchor.replace('IF allowed OR','IF  allowed OR')));
    const before=await hashes();
    await rejects(db.query(d10), /D10 refused: an anchor occurs 0 times in public\.authorize_owned_media_v4/);
    assert.deepEqual(await hashes(),before);
    await db.query(auth);
  });
  await check('drift: one missing anchor refuses the whole of D10 (nothing patched)', async () => {
    await db.query(d8);
    const chk = (await one(`SELECT pg_get_functiondef('media_safety_slot_target_check_v1(text,text,jsonb,bigint)'::regprocedure) d`)).d;
    await db.query(chk.replace("    ELSE\n      ok := false;", "    ELSE\n      ok := (1 = 0);"));
    const drifted = await hashes();
    await rejects(db.query(d10), /D10 refused: an anchor occurs 0 times in public\.media_safety_slot_target_check_v1/);
    assert.deepEqual(await hashes(), drifted);
  });
  process.stdout.write(`\n${checks} checks passed\n`);
} finally {
  await db.stop();
}
