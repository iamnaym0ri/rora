// REFINEMENT List 01 S4 (L1), migration 67: dm_messages.provider_gif, the Look Into picker GIF as a GIPHY
// reference, on a disposable PostgreSQL 17. Synthetic rows only. dm_messages has production's columns; the
// admission item function is MEDIA_SAFETY 04's own text, so the proof shows the trigger never reads the column.
//   node tests/list01DmProviderGif.pgproof.mjs        (docker, image postgres:17)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (name) => fs.readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), 'utf8').replace(/\r/g, '');
const M67 = read('PLATFORM_SWEEP_2026-11-21_67_dm_provider_gif.sql');
const VERIFY = read('PLATFORM_SWEEP_2026-11-21_67_dm_provider_gif.verify.sql');
const ROLLBACK = read('PLATFORM_SWEEP_2026-11-21_67_dm_provider_gif.rollback.sql');
const holds = read('MEDIA_SAFETY_2026-10-06_04_admission_holds.sql');
const ITEMS_FN = holds.slice(holds.indexOf('CREATE OR REPLACE FUNCTION public.media_safety_message_items_v1'),
  holds.indexOf('-- ── Resolve references to registered objects'));
assert.match(ITEMS_FN, /\$\$;\s*$/, 'the admission item function was extracted whole');

const db = await startDisposablePostgres('dm-provider-gif', { image: 'postgres:17' });
let passed = 0;
const check = async (name, fn) => { await fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const as = async (role, sql, params) => {
  const c = new pg.Client({ connectionString: db.connectionString });
  await c.connect();
  try {
    await c.query('BEGIN'); await c.query(`SET LOCAL ROLE ${role}`);
    if (role === 'authenticated') await c.query(`SELECT set_config('request.subaccount', '70', true)`);
    const rows = (await c.query(sql, params)).rows; await c.query('COMMIT'); return rows;
  } catch (error) { await c.query('ROLLBACK').catch(() => {}); throw error; } finally { await c.end(); }
};
const ref = (over = {}) => ({ provider: 'giphy', providerId: 'fixture225', url: 'https://media2.giphy.com/media/fixture225/giphy.gif',
  previewUrl: 'https://media2.giphy.com/media/fixture225/200w_d.gif', width: 480, height: 270, ...over });
const insert = (role, id, gif) => as(role, `INSERT INTO public.dm_messages(id,thread_id,sender_subaccount_id,content,provider_gif)
  VALUES($1,'00000000-0000-4000-8000-0000000000aa',70,NULL,$2::jsonb)`, [id, gif == null ? null : JSON.stringify(gif)]);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

try {
  await db.query(`CREATE ROLE service_role; CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE TABLE public.dm_messages (id uuid PRIMARY KEY, thread_id uuid, sender_subaccount_id bigint, content text, media_url text,
      media_type text, reply_to_message_id uuid, created_at timestamp with time zone DEFAULT now(), attachments jsonb,
      edited_at timestamp with time zone, media_storage_provider text, media_storage_bucket text, media_storage_object_key text,
      content_enc text, visible_at timestamp with time zone, media_admission jsonb);
    ALTER TABLE public.dm_messages ENABLE ROW LEVEL SECURITY;
    -- Table-level privileges only, as production (least-privilege grants revoke at table level).
    GRANT USAGE ON SCHEMA public TO service_role, authenticated, anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.dm_messages TO service_role, authenticated;
    GRANT SELECT ON public.dm_messages TO anon;
    ALTER ROLE service_role BYPASSRLS;
    CREATE POLICY fixture_member_reads ON public.dm_messages FOR SELECT TO authenticated
      USING (sender_subaccount_id = current_setting('request.subaccount', true)::bigint);
    INSERT INTO public.dm_messages(id,thread_id,sender_subaccount_id,content,attachments)
      VALUES('${uuid(1)}','00000000-0000-4000-8000-0000000000aa',70,'before the migration','[{"type":"image","url":"/media/owned/x"}]');`);
  await db.query(ITEMS_FN);
  const before = (await db.query(`SELECT to_jsonb(m) j FROM public.dm_messages m WHERE id='${uuid(1)}'`)).rows[0].j;

  await check('forward apply; a second apply is refused by its precondition', async () => {
    await db.query(M67);
    await assert.rejects(db.query(M67), /m67_precondition/);
  });
  await check('verify runs clean as the runtime role (service_role reads the column, D-066)', async () => {
    const notices = [];
    const c = new pg.Client({ connectionString: db.connectionString });
    c.on('notice', (n) => notices.push(n.message));
    await c.connect();
    try { await c.query(VERIFY); } finally { await c.end(); }
    assert(notices.includes('migration_67_verify_ok'), notices.join(','));
  });
  await check('the column: jsonb, nullable, no default; the existing row is unchanged', async () => {
    const col = (await db.query(`SELECT data_type, is_nullable, column_default FROM information_schema.columns
      WHERE table_schema='public' AND table_name='dm_messages' AND column_name='provider_gif'`)).rows[0];
    assert.deepEqual(col, { data_type: 'jsonb', is_nullable: 'YES', column_default: null });
    const after = (await db.query(`SELECT to_jsonb(m) - 'provider_gif' j, provider_gif FROM public.dm_messages m WHERE id='${uuid(1)}'`)).rows[0];
    assert.deepEqual(after.j, before); assert.equal(after.provider_gif, null);
  });
  await check('no grant or policy change: the runtime role writes and reads it; a member reads it under the same RLS policy', async () => {
    await insert('service_role', uuid(2), ref());
    const [row] = await as('service_role', `SELECT provider_gif FROM public.dm_messages WHERE id=$1`, [uuid(2)]);
    assert.deepEqual(row.provider_gif, ref());
    const member = await as('authenticated', `SELECT id, provider_gif FROM public.dm_messages WHERE id=$1`, [uuid(2)]);
    assert.equal(member.length, 1); assert.equal(member[0].provider_gif.providerId, 'fixture225');
    const grants = (await db.query(`SELECT count(*)::int n FROM information_schema.column_privileges
      WHERE table_schema='public' AND table_name='dm_messages' AND column_name='provider_gif' AND grantee IN ('anon','authenticated','service_role')`)).rows[0].n;
    const tableGrants = (await db.query(`SELECT count(*)::int n FROM information_schema.column_privileges
      WHERE table_schema='public' AND table_name='dm_messages' AND column_name='content' AND grantee IN ('anon','authenticated','service_role')`)).rows[0].n;
    assert.equal(grants, tableGrants, 'the new column has exactly the privileges every other column has');
  });
  await check('the CHECK keeps GIPHY CDN references only', async () => {
    let n = 10;
    for (const ok of [ref({ url: 'https://i.giphy.com/media/fixture225/giphy.gif' }), ref({ previewUrl: null }), ref({ url: 'https://media.giphy.com/media/v1.Y2lk/fixture225/giphy.gif?cid=x&rid=giphy.gif' }), null]) {
      await insert('service_role', uuid(n++), ok);
    }
    for (const bad of [
      ref({ url: 'https://evil.example/grabber.gif' }), ref({ url: 'http://media.giphy.com/media/x/giphy.gif' }),
      ref({ url: 'https://giphy.com/gifs/fixture225' }), ref({ url: 'https://media.giphy.com.evil.example/x.gif' }),
      ref({ url: 'https://media.giphy.com/x.gif#frag' }), ref({ provider: 'tenor' }), ref({ providerId: '../x' }),
      ref({ previewUrl: 'https://evil.example/p.gif' }), ['not', 'an', 'object'],
    ]) {
      await assert.rejects(insert('service_role', uuid(n++), bad), (e) => e.code === '23514', JSON.stringify(bad));
    }
  });
  await check('the admission trigger never reads it: a GIF-only row has no media items; uploads are still items', async () => {
    const items = async (row) => (await db.query(`SELECT public.media_safety_message_items_v1('dm_messages', $1::jsonb) i`, [JSON.stringify(row)])).rows[0].i;
    assert.deepEqual(await items({ id: uuid(3), content: null, provider_gif: ref() }), []);
    assert.equal((await items({ id: uuid(4), provider_gif: ref(), attachments: [{ type: 'image', url: '/media/owned/y' }] })).length, 1);
  });
  await check('rollback removes the constraint and the column only; forward applies again', async () => {
    await db.query(ROLLBACK);
    const col = (await db.query(`SELECT count(*)::int n FROM information_schema.columns WHERE table_name='dm_messages' AND column_name='provider_gif'`)).rows[0].n;
    const con = (await db.query(`SELECT count(*)::int n FROM pg_constraint WHERE conname='dm_messages_provider_gif_giphy'`)).rows[0].n;
    assert.equal(col, 0); assert.equal(con, 0);
    const kept = (await db.query(`SELECT to_jsonb(m) j FROM public.dm_messages m WHERE id='${uuid(1)}'`)).rows[0].j;
    assert.deepEqual(kept, before);
    assert.equal((await db.query(`SELECT count(*)::int n FROM public.dm_messages`)).rows[0].n, 6, 'rows survive the rollback');
    await db.query(ROLLBACK); // idempotent
    await db.query(M67);
  });
  process.stdout.write(`\nmigration 67 pgproof: ${passed}/${passed} checks passed\n`);
} finally {
  db.stop();
}
