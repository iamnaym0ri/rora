// MAIN-B4 B4-S21-R1: bounded disposable-PostgreSQL cases for the owner-applied
// Reader members-visibility SQL. Runs the SAME builder as the committed files
// (asserted byte-equal), with synthetic rows pinned the same way. Run from
// backend-logic: node <this file>
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '..');
const { PROPOSALS, buildSql } = await import(join(dir, 'reader-members-visibility.mjs'));
const { startDisposablePostgres } = await import(join(here, '../../../../../../backend-logic/tests/helpers/disposablePostgres.mjs'));

const results = [];
const check = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };

for (const spec of Object.values(PROPOSALS)) {
  for (const direction of ['apply', 'rollback']) {
    const name = `reader-${spec.verseId}-members-visibility${direction === 'rollback' ? '-rollback' : ''}.sql`;
    check(`committed ${name} equals builder output`, readFileSync(join(dir, name), 'utf8') === buildSql(spec, direction));
  }
}

const db = await startDisposablePostgres('b4rvis', { dataTmpfsMb: 96 });
// spawnSync keeps stderr on success too: psql prints the NOTICE receipt there.
const psql = (sql) => {
  const r = spawnSync('docker', ['exec', '-i', db.name, 'psql', '-U', 'postgres', '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-f', '-'],
    { input: sql, encoding: 'utf8' });
  return { ok: r.status === 0, out: r.stdout || '', err: r.stderr || '' };
};
const notice = (res) => (res.err.match(/NOTICE:\s+(.*RECEIPT.*)/) || [])[1] || '';
const error = (res) => (res.err.match(/ERROR:\s+(.*)/) || [])[1] || '';
const state = (ids) => psql(`SELECT string_agg(id || ':' || visibility, ',' ORDER BY id) FROM public.rora_posts WHERE id IN (${ids.join(',')});`).out.trim();

// Synthetic spec shaped like the real ones: N scaffold rows plus decoys.
async function scenario(label, n, body) {
  const verse = 900 + n, author = 70, persona = 700;
  const ids = Array.from({ length: n }, (_, i) => 5000 + n * 10 + i);
  psql(`DELETE FROM public.rora_posts;
    INSERT INTO public.rora_posts (id, user_id, verse_subaccount_id, text_content, media, visibility, metadata, created_at, updated_at, verse_type, verse_id)
    SELECT id, ${author}, ${persona}, '', '[]'::jsonb, 'private',
      jsonb_build_object('reader', jsonb_build_object('kind','work','title','Topic '||id,'resourceIds','[]'::jsonb,'publishedAt','2026-09-12T18:35:28Z')),
      timestamp '2026-09-12 18:35:28.1' + (id % 10) * interval '1 millisecond', timestamp '2026-09-12 18:35:28.1' + (id % 10) * interval '1 millisecond',
      'self_verse', '${verse}' FROM unnest(ARRAY[${ids.join(',')}]::bigint[]) id;
    INSERT INTO public.rora_posts VALUES (9001, ${author}, ${persona}, 'real private draft', '[]', 'private', '{"reader":{"kind":"work"}}', now(), now(), 'self_verse', '${verse}'),
      (9002, 51, 510, '', '[]', 'private', '{"reader":{"kind":"work"}}', now(), now(), 'self_verse', '999');`);
  const pinned = JSON.parse(psql(`SELECT json_agg(json_build_object('id', id, 'updatedAt', updated_at::text,
      'metadataSha256', encode(sha256(convert_to(metadata::text,'UTF8')),'hex')) ORDER BY id) FROM public.rora_posts WHERE id IN (${ids.join(',')});`).out);
  const spec = { verseId: verse, authorId: author, personaId: persona, label: `synthetic ${label}`, rows: pinned };
  await body({ spec, ids, apply: () => psql(buildSql(spec, 'apply')), rollback: () => psql(buildSql(spec, 'rollback')) });
}

try {
  psql(`CREATE TABLE public.rora_posts (id bigint PRIMARY KEY, user_id bigint, verse_subaccount_id bigint, text_content text,
    media jsonb, visibility text CHECK (visibility = ANY (ARRAY['public','followers','verse_only','private'])), metadata jsonb,
    created_at timestamp, updated_at timestamp, verse_type text, verse_id text);`);
  const decoys = () => state([9001, 9002]) === '9001:private,9002:private';
  for (const n of [4, 3]) {
    await scenario(`n=${n} genuine`, n, async ({ ids, apply, rollback }) => {
      let r = apply();
      check(`n=${n} apply changes all pinned rows`, r.ok && /APPLIED, \d+ rows private -> followers/.test(notice(r)) && state(ids) === ids.map(i => `${i}:followers`).join(',') && decoys(), notice(r));
      r = apply();
      check(`n=${n} genuine replay verifies after-state, 0 changed`, r.ok && /REPLAY, all \d+ rows already followers/.test(notice(r)), notice(r));
      r = rollback();
      check(`n=${n} rollback restores all pinned rows`, r.ok && /APPLIED, \d+ rows followers -> private/.test(notice(r)) && state(ids) === ids.map(i => `${i}:private`).join(',') && decoys(), notice(r));
      r = rollback();
      check(`n=${n} rollback replay verified, 0 changed`, r.ok && /REPLAY, all \d+ rows already private/.test(notice(r)), notice(r));
    });
  }
  const refused = (name, prep, run = 'apply', expect = 'private') => scenario(name, 4, async ({ ids, apply, rollback }) => {
    if (run === 'rollback') apply();
    psql(prep(ids));
    const before = state(ids);
    const r = run === 'apply' ? apply() : rollback();
    check(`refused: ${name}`, !r.ok && state(ids) === before && decoys(), error(r));
  });
  await refused('intervening private text edit (still private)', ids => `UPDATE public.rora_posts SET text_content='private chapter' WHERE id=${ids[3]};`);
  await refused('intervening private media edit', ids => `UPDATE public.rora_posts SET media='[{"url":"x"}]' WHERE id=${ids[1]};`);
  await refused('intervening metadata edit (title)', ids => `UPDATE public.rora_posts SET metadata=jsonb_set(metadata,'{reader,title}','"Edited"') WHERE id=${ids[0]};`);
  await refused('version moved (updated_at only)', ids => `UPDATE public.rora_posts SET updated_at=updated_at + interval '1 second' WHERE id=${ids[2]};`);
  await refused('all four archived (zero match is not a replay)', ids => `UPDATE public.rora_posts SET metadata=jsonb_set(metadata,'{reader,archivedAt}','"2026-10-17T00:00:00Z"') WHERE id IN (${ids.join(',')});`);
  await refused('all four set public (zero match is not a replay)', ids => `UPDATE public.rora_posts SET visibility='public' WHERE id IN (${ids.join(',')});`);
  await refused('one row missing', ids => `DELETE FROM public.rora_posts WHERE id=${ids[1]};`);
  await refused('row reassigned to another author', ids => `UPDATE public.rora_posts SET user_id=99 WHERE id=${ids[0]};`);
  await refused('mixed state (2 followers, 2 private)', ids => `UPDATE public.rora_posts SET visibility='followers' WHERE id IN (${ids[0]},${ids[1]});`);
  await refused('rollback after an intervening edit while members-only', ids => `UPDATE public.rora_posts SET text_content='members chapter' WHERE id=${ids[2]};`, 'rollback');
  await refused('rollback after owner made one row public', ids => `UPDATE public.rora_posts SET visibility='public' WHERE id=${ids[0]};`, 'rollback');
} finally { db.stop(); }
const failed = results.filter(r => !r.pass);
console.log(`${results.length - failed.length}/${results.length} PASS`);
process.exitCode = failed.length ? 1 : 0;
