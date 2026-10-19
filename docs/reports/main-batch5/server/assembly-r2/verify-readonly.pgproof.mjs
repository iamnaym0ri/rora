// MAIN-B5 round 2 assembly: proves MAIN_B5R2_verify_readonly.sql (beside this
// file) reads what the release proposal says it reads, on disposable
// PostgreSQL over the captured live definitions (identical to production at
// assembly, see live-vs-fixture.txt):
//   before the release      P and INV t; D8, D9, D10 f   (= the live baseline)
//   after D8, D9, D10        each step's rows t as it lands; P and INV stay t
//   re-run of all three      unchanged (idempotent)
//   rollback D10, D9, D8     each step's rows f again; functions byte-identical
// Every query of the verify script runs inside a READ ONLY transaction, as the
// operator runs it. Synthetic database only.
//
//   node docs/reports/main-batch5/server/assembly-r2/verify-readonly.pgproof.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startDisposablePostgres } from '../../../../../backend-logic/tests/helpers/disposablePostgres.mjs';

const pg = createRequire(new URL('../../../../../backend-logic/package.json', import.meta.url))('pg');

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const sql = (name) => read(`../../../../../backend-logic/scripts/sql/${name}`);
const fixtures = ['mainBatch5R2LiveMediaAuthority.sql', 'mainBatch5R2LiveMediaSafetySlots.sql']
  .map((name) => read(`../../../../../backend-logic/tests/fixtures/${name}`));
const verify = read('./MAIN_B5R2_verify_readonly.sql');
const D8 = sql('MAIN_B5R2_2026-10-19_verse_engagement_settings.sql');
const D8R = sql('MAIN_B5R2_2026-10-19_verse_engagement_settings.rollback.sql');
const D9 = sql('MAIN_B5R2_2026-10-19_dm_shared_post_media.sql');
const D9R = sql('MAIN_B5R2_2026-10-19_dm_shared_post_media.rollback.sql');
const D10 = sql('MAIN_B5R2_2026-10-19_anonymous_author_picture.sql');
const D10R = sql('MAIN_B5R2_2026-10-19_anonymous_author_picture.rollback.sql');

const db = await startDisposablePostgres('b5r2-verify-readonly', { dataTmpfsMb: 128 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
// One connection: BEGIN READ ONLY, the script, ROLLBACK, exactly as the operator runs it.
const run = async () => {
  const client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    assert.equal((await client.query('SHOW transaction_read_only')).rows[0].transaction_read_only, 'on');
    const rows = (await client.query(verify)).rows;
    await client.query('ROLLBACK');
    return rows;
  } finally { await client.end(); }
};
const states = (rows) => Object.fromEntries(['P', 'INV', 'D8', 'D9', 'D10'].map((step) => [step,
  [...new Set(rows.filter((row) => row.step === step).map((row) => String(row.ok)))].join('/')]));
const expectStates = async (expected, label) => {
  const rows = await run();
  assert.deepEqual(states(rows), expected, `${label}: ${JSON.stringify(rows.filter((r) => !r.ok))}`);
  return rows;
};
const FNS = ['authorize_owned_media_v4(uuid,bigint)', 'media_safety_slot_target_check_v1(text,text,jsonb,bigint)', 'media_safety_install_slot_v1(media_admissions)'];
const defs = async () => (await db.query(`SELECT string_agg(md5(pg_get_functiondef(f::regprocedure)), ',' ORDER BY f) d FROM unnest($1::text[]) f`, [FNS])).rows[0].d;

try {
  for (const fixture of fixtures) await db.query(fixture);
  // The live identity and ACLs (read 2026-10-19 at assembly): owner postgres,
  // SECURITY DEFINER; authorize executable by service_role only, the two slot
  // functions by postgres only.
  await db.query(`ALTER TABLE rora ADD PRIMARY KEY (id); ALTER TABLE verses ADD PRIMARY KEY (verse_id);
    REVOKE ALL ON FUNCTION public.authorize_owned_media_v4(uuid,bigint) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.authorize_owned_media_v4(uuid,bigint) TO service_role;
    REVOKE ALL ON FUNCTION public.media_safety_slot_target_check_v1(text,text,jsonb,bigint) FROM PUBLIC;
    REVOKE ALL ON FUNCTION public.media_safety_install_slot_v1(media_admissions) FROM PUBLIC;`);
  const original = await defs();
  const all = { P: 'true', INV: 'true' };

  await check('before the release the script reads the live baseline (P and INV t; D8, D9, D10 f)', async () => {
    await expectStates({ ...all, D8: 'false', D9: 'false', D10: 'false' }, 'baseline');
  });
  await db.query(D8);
  await check('after D8: D8 rows t (table, columns, constraints, RLS without policy, grants)', async () => {
    await expectStates({ ...all, D8: 'true', D9: 'false', D10: 'false' }, 'after D8');
  });
  await db.query(D9);
  await check('after D9: D9 rows t (index, helper secdef and not executable by anon/authenticated, authority calls it); P still t', async () => {
    const rows = await expectStates({ ...all, D8: 'true', D9: 'true', D10: 'false' }, 'after D9');
    assert.equal(rows.find((r) => r.check.startsWith('D9 anchor')).detail, 'applied');
  });
  await db.query(D10);
  await check('after D10: every row t', async () => {
    const rows = await expectStates({ ...all, D8: 'true', D9: 'true', D10: 'true' }, 'after D10');
    assert.ok(rows.filter((r) => r.check.startsWith('D10 anchors')).every((r) => r.detail === 'applied'));
  });
  await check('re-running D8, D9 and D10 changes nothing and still reads all t', async () => {
    const before = await defs();
    await db.query(D8); await db.query(D9); await db.query(D10);
    assert.equal(await defs(), before);
    await expectStates({ ...all, D8: 'true', D9: 'true', D10: 'true' }, 're-run');
  });
  await check('rollback D10, then D9, then D8: each step reads f again; functions byte-identical to before', async () => {
    await db.query(D10R);
    await expectStates({ ...all, D8: 'true', D9: 'true', D10: 'false' }, 'after D10 rollback');
    await db.query(D9R);
    await expectStates({ ...all, D8: 'true', D9: 'false', D10: 'false' }, 'after D9 rollback');
    await db.query(D8R);
    await expectStates({ ...all, D8: 'false', D9: 'false', D10: 'false' }, 'after D8 rollback');
    assert.equal(await defs(), original);
  });
  await check('drift: a changed anchor turns its P row f (the stop signal)', async () => {
    await db.query(`DO $$ DECLARE d text := pg_get_functiondef('public.media_safety_install_slot_v1(media_admissions)'::regprocedure);
      BEGIN EXECUTE replace(d, '  WHEN ''main_message_threads'' THEN', '  WHEN ''main_message_threads''  THEN'); END $$`);
    const rows = await run();
    const row = rows.find((r) => r.check === 'D10 anchors in media_safety_install_slot_v1');
    assert.equal(row.ok, false); assert.equal(row.detail, 'anchor hits={1,0}');
  });
  process.stdout.write(`\n${checks} checks passed\n`);
} finally {
  await db.stop();
}
