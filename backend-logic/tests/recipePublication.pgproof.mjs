// Production-schema clone only: actual Showcase authority and deployed hold trigger.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';
import { clone } from './helpers/currentSchemaProofDatabase.mjs';
const args = Object.fromEntries(process.argv.slice(2).map(value => value.slice(2).split(/=(.*)/s).slice(0, 2)));
if (!args.state || !args.out) throw new Error('--state=<private proof state> --out=<receipt> required');
const state = JSON.parse(readFileSync(args.state, 'utf8'));
const database = 'metadata_publication_proof';
await clone({ state: args.state, template: 'current', database });
const db = new pg.Client({ host: state.host, user: 'postgres', database });
await db.connect();
const migration = readFileSync(new URL('../scripts/sql/TRACK_B_2026-10-05_recipe_publication.sql', import.meta.url), 'utf8');
const rollback = readFileSync(new URL('../scripts/sql/TRACK_B_2026-10-05_recipe_publication.rollback.sql', import.meta.url), 'utf8');
const writer = 'public.mutate_showcase_work_v1(bigint,bigint,bigint,timestamp with time zone,text,text,text,jsonb)';
const signatures = [writer, 'public.showcase_wall_summary_v1(bigint,text)', 'public.rora_post_publication_edit_hold_v1()'];
const receipt = { at: new Date().toISOString(), database, migration: 'TRACK_B_2026-10-05_recipe_publication.sql', cells: [], functions: {} };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const hashes = async () => Object.fromEntries(await Promise.all(signatures.map(async sig => [sig, (await one('SELECT md5(pg_get_functiondef($1::regprocedure)) value', [sig])).value])));
async function check(name, run) {
  try { await run(); receipt.cells.push({ name, pass: true }); }
  catch (error) { receipt.cells.push({ name, pass: false, error: error.message }); throw error; }
}
const USER = 99701, VERSE = 99721, SUB = 99711, WORK = 99731;
const revision = async () => (await one('SELECT updated_at::text AS value FROM rora_posts WHERE id=$1', [WORK])).value;
const work = { kind: 'work', title: 'Recipe proof work', series: 'Accepted series', featured: false, resourceIds: [], coverResourceId: null, publishedAt: '2026-10-01T00:00:00Z' };
const held = { hold: true, holdReason: 'awaiting_human_review', reasonCodes: ['targeted_harassment'], checks: { sourceRevision: 'a'.repeat(64), policy: { active: true }, hardPolicy: { ran: true }, text: { enabled: true, hits: 1 } }, heldAt: '2026-10-05T00:00:00Z' };
const key = randomUUID(), fingerprint = createHash('sha256').update('synthetic recipe proof').digest('hex');
const call = async (expected, patch, options = {}) => one('SELECT * FROM public.mutate_showcase_work_v1($1,$2,$3,$4,$5,$6,$7,$8)',
  [VERSE, WORK, USER, expected, options.key || key, fingerprint, options.operation || 'edit', JSON.stringify(patch)]);
try {
  receipt.functions.before = await hashes();
  await check('apply twice is idempotent; deployed hold trigger unchanged', async () => {
    await db.query(migration); receipt.functions.applied = await hashes();
    await db.query(migration); assert.deepEqual(await hashes(), receipt.functions.applied);
    assert.equal(receipt.functions.before[signatures[2]], receipt.functions.applied[signatures[2]]);
  });
  await check('rollback restores original function bodies exactly; reapply succeeds', async () => {
    await db.query(rollback); assert.deepEqual(await hashes(), receipt.functions.before);
    await db.query(migration); assert.deepEqual(await hashes(), receipt.functions.applied);
  });
  await db.query("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES ($1,'recipe-proof','Recipe proof','recipe-proof@example.invalid','synthetic','1990-01-01')", [USER]);
  await db.query("INSERT INTO verses(verse_id,owner_user_id,is_predefined,status,visibility,slug,compiled_payload,template_key) VALUES ($1,$2,false,'active','public','recipe-proof','{}','aesthetic_club')", [VERSE, USER]);
  await db.query("INSERT INTO verse_sub_accounts(id,user_id,verse_id,versetype,acc_settings) VALUES ($1,$2,$3,'aesthetic_club','{}')", [SUB, USER, VERSE]);
  await db.query("INSERT INTO verse_memberships(verse_id,user_id,subaccount_id,role,status) VALUES ($1,$2,$3,'owner','active')", [VERSE, USER, SUB]);
  await db.query("INSERT INTO verse_recipe_instances(id,verse_id,archetype_key,recipe_key,status) VALUES ($1,$2,'gallery_showcase','showcase_wall','active')", [randomUUID(), VERSE]);
  await db.query("INSERT INTO rora_posts(id,user_id,verse_subaccount_id,post_type,visibility,verse_type,verse_id,scope,text_content,media,metadata) VALUES ($1,$2,$3,'post','public','aesthetic_club',$4,'verse','','[]',$5)", [WORK, USER, SUB, String(VERSE), JSON.stringify({ showcase: work, sibling: { keep: true } })]);
  let expected = await revision();
  const patch = { showcase: { ...work, series: 'Held metadata must not appear in facets' }, visibility: 'public', moderationGate: held };
  await check('runtime service role commits prose and hold together; sibling preserved', async () => {
    await db.query('SET ROLE service_role');
    try {
      const result = await call(expected, patch);
      assert.equal(result.outcome, 'accepted'); assert.equal(result.replayed, false);
      assert.deepEqual(await one("SELECT visibility_state,decision_state FROM moderation_subject_state WHERE subject_type='post' AND subject_id=$1", [String(WORK)]), { visibility_state: 'soft_hidden', decision_state: 'pending_review' });
      const post = await one('SELECT metadata FROM rora_posts WHERE id=$1', [WORK]);
      assert.deepEqual(post.metadata.moderationGate, held); assert.deepEqual(post.metadata.sibling, { keep: true });
      assert.equal(post.metadata.showcase.series, patch.showcase.series);
    } finally { await db.query('RESET ROLE'); }
  });
  await check('held metadata absent from public/member summary facets, count and featured', async () => {
    for (const scope of ['public', 'member']) {
      const row = await one('SELECT * FROM public.showcase_wall_summary_v1($1,$2)', [VERSE, scope]);
      assert.equal(row.work_count, 0); assert.deepEqual(row.series, []); assert.equal(row.featured_work_id, null);
    }
  });
  await check('retry replays; stale CAS changes neither prose nor gate', async () => {
    assert.equal((await call(expected, patch)).replayed, true);
    assert.equal((await call(expected, { ...patch, showcase: { ...work, title: 'stale' } }, { key: randomUUID() })).outcome, 'stale_write');
    assert.equal((await one('SELECT metadata FROM rora_posts WHERE id=$1', [WORK])).metadata.showcase.title, work.title);
  });
  await check('invalid gate type refuses without updating the row', async () => {
    expected = await revision();
    assert.equal((await call(expected, { ...patch, moderationGate: 'invalid' }, { key: randomUUID() })).outcome, 'invalid_request');
    assert.equal(await revision(), expected);
  });
  await check('feature stays compatible and cannot drop a hold', async () => {
    assert.equal((await call(expected, { featured: true }, { key: randomUUID(), operation: 'feature' })).outcome, 'accepted');
    const row = await one('SELECT metadata FROM rora_posts WHERE id=$1', [WORK]);
    assert.deepEqual(row.metadata.moderationGate, held); assert.equal(row.metadata.showcase.featured, true);
  });
  await check('approved edit removes gate block without releasing previous hold', async () => {
    assert.equal((await call(await revision(), { showcase: work, visibility: 'public', moderationGate: null }, { key: randomUUID() })).outcome, 'accepted');
    assert.equal(Object.hasOwn((await one('SELECT metadata FROM rora_posts WHERE id=$1', [WORK])).metadata, 'moderationGate'), false);
    assert.equal((await one("SELECT visibility_state FROM moderation_subject_state WHERE subject_type='post' AND subject_id=$1", [String(WORK)])).visibility_state, 'soft_hidden');
  });
  await check('visible work has facet; held create is excluded by existing insert hold', async () => {
    await db.query("UPDATE moderation_subject_state SET visibility_state='visible',decision_state='clean' WHERE subject_type='post' AND subject_id=$1", [String(WORK)]);
    await db.query("INSERT INTO rora_posts(user_id,verse_subaccount_id,post_type,visibility,verse_type,verse_id,scope,text_content,media,metadata) VALUES ($1,$2,'post','public','aesthetic_club',$3,'verse','','[]',$4)", [USER, SUB, String(VERSE), JSON.stringify({ showcase: { ...work, title: 'Held create', series: 'Hidden create series' }, moderationGate: held })]);
    const row = await one('SELECT * FROM public.showcase_wall_summary_v1($1,$2)', [VERSE, 'public']);
    assert.equal(row.work_count, 1); assert.deepEqual(row.series, [{ series: 'Accepted series', count: 1 }]);
  });
  await check('writer execute grant stays service role only', async () => {
    assert.deepEqual(await one("SELECT has_function_privilege('anon',$1,'execute') anon,has_function_privilege('authenticated',$1,'execute') authenticated,has_function_privilege('service_role',$1,'execute') runtime", [writer]), { anon: false, authenticated: false, runtime: true });
  });
  receipt.passed = receipt.cells.length;
} finally {
  writeFileSync(args.out, JSON.stringify(receipt, null, 2) + '\n');
  await db.end();
}
process.stdout.write(JSON.stringify({ passed: receipt.passed, database, out: args.out }) + '\n');
