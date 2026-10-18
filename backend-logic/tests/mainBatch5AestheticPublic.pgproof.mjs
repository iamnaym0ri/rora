// MAIN-B5 C5-12 (B5-12.2): the Aesthetic visibility data change, exercised
// ONLY on the disposable PostgreSQL helper over the live verses identity
// columns for verses 1–4 (catalog read 2026-10-18).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const migration = read('../scripts/sql/MAIN_B5_2026-10-18_aesthetic_public.sql');
const rollback = read('../scripts/sql/MAIN_B5_2026-10-18_aesthetic_public.rollback.sql');
const db = await startDisposablePostgres('b5-aesthetic-public', { dataTmpfsMb: 96 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const vis = async () => Object.fromEntries((await db.query(`SELECT verse_id, visibility FROM verses ORDER BY verse_id`)).rows.map((r) => [r.verse_id, r.visibility]));
const rejects = async (promise) => assert.equal((await promise.then(() => null, (error) => error))?.code, 'P0001');
const reset = () => db.query(`TRUNCATE verses, verse_recipe_instances;
  INSERT INTO verses(verse_id, slug, template_key, visibility, status, is_predefined, compiled_payload, builder_config) VALUES
  (1,'aesthetics','aesthetics','invite_only','active',true,'{"name":"Aesthetics Verse"}',NULL),
  (2,'tech','tech','invite_only','active',true,'{"name":"Tech Verse"}',NULL),
  (3,'anime','anime','invite_only','active',true,'{"name":"Anime Verse"}',NULL),
  (4,'car','car','invite_only','active',true,'{"name":"Car Verse"}',NULL),
  (145,'spiders','aesthetic_club','invite_only','active',false,'{"name":"Spiders"}','{"privacy":"invite_only"}');`);

try {
  await db.query(`CREATE TABLE verses(verse_id integer PRIMARY KEY, slug text, template_key text, visibility text, status text,
      is_predefined boolean, owner_user_id bigint, compiled_payload jsonb, builder_config jsonb);
    CREATE TABLE verse_recipe_instances(verse_id integer, recipe_key text, status text);`);
  await reset();
  await check('Aesthetic becomes public; Tech, Anime, Car and other first-generation rows are untouched', async () => {
    await db.query(migration);
    assert.deepEqual(await vis(), { 1: 'public', 2: 'invite_only', 3: 'invite_only', 4: 'invite_only', 145: 'invite_only' });
    assert.equal((await db.query(`SELECT builder_config FROM verses WHERE verse_id = 1`)).rows[0].builder_config, null);
  });
  await check('re-running is a no-op', async () => {
    await db.query(migration);
    assert.equal((await vis())[1], 'public');
  });
  await check('identity or visibility drift refuses and changes nothing', async () => {
    for (const drift of [`UPDATE verses SET slug='renamed' WHERE verse_id=1`, `INSERT INTO verse_recipe_instances VALUES (1,'reader','active')`,
      `UPDATE verses SET compiled_payload='{"manifest":{"recipe":{"key":"reader"}}}' WHERE verse_id=1`, `UPDATE verses SET visibility='unlisted' WHERE verse_id=1`,
      `UPDATE verses SET builder_config='{"privacy":"invite_only"}' WHERE verse_id=1`]) {
      await reset(); await db.query(drift);
      const before = await vis();
      await rejects(db.query(migration));
      assert.deepEqual(await vis(), before);
    }
  });
  await check('rollback restores B4 invite_only for Aesthetic only, and refuses on drift', async () => {
    await reset(); await db.query(migration); await db.query(rollback);
    assert.deepEqual(await vis(), { 1: 'invite_only', 2: 'invite_only', 3: 'invite_only', 4: 'invite_only', 145: 'invite_only' });
    await db.query(rollback); // idempotent
    await db.query(`UPDATE verses SET visibility='unlisted' WHERE verse_id=1`);
    await rejects(db.query(rollback));
  });
  process.stdout.write(`${checks} checks passed on disposable PostgreSQL\n`);
} finally {
  db.stop();
}
