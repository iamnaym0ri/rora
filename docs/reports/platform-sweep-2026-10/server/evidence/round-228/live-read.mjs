// Round 2.2.8 "Pexels as posts" — the live facts the design rests on (PLATFORM-SWEEP §1.3: read-only catalog and
// aggregate counts; names and counts only, no row values). Audit role rora_audit_ro, ONE READ ONLY transaction,
// a savepoint per query, rolled back. Every query is in this file; the results are in live-read.json.
//   RORA_SWEEP_REQUIRE_AUDIT_ROLE=1 node live-read.mjs
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const { withReadOnly } = await import('../catalog/ro-client.mjs');
const TABLES = ['verse_seed_assets', 'verse_seed_asset_events', 'rora_post_likes', 'rora_posts', 'verse_board_items',
  'verse_boards', 'rora_post_interactions', 'moderation_subject_state', 'moderation_media_jobs'];
const FUNCS = ['promote_seed_asset_to_post', 'toggle_like', 'verse_feed_candidates_v1', 'verse_post_detail_v1'];
const md5 = (s) => createHash('md5').update(s).digest('hex');
const out = await withReadOnly(async (q) => {
  const r = {};
  r.tables = await q('tables present', `select c.relname, c.relkind, c.relrowsecurity rls from pg_class c join pg_namespace n
    on n.oid=c.relnamespace where n.nspname='public' and c.relname = any($1) order by 1`, [TABLES]);
  r.columns = await q('columns', `select c.relname tbl, a.attnum, a.attname, format_type(a.atttypid,a.atttypmod) typ, a.attnotnull nn,
    pg_get_expr(d.adbin,d.adrelid) dflt from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
    left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
    where n.nspname='public' and c.relname = any($1) and a.attnum>0 and not a.attisdropped order by 1,2`,
    [['verse_seed_assets', 'verse_seed_asset_events', 'rora_post_likes', 'rora_posts', 'verse_board_items']]);
  r.constraints = await q('constraints', `select conrelid::regclass::text tbl, conname, contype, pg_get_constraintdef(oid) def
    from pg_constraint where conrelid = any(select c.oid from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname = any($1)) order by 1,2`, [['verse_seed_assets', 'verse_seed_asset_events', 'rora_post_likes', 'verse_board_items']]);
  r.indexes = await q('indexes', `select i.indrelid::regclass::text tbl, c.relname idx, i.indisunique uniq, i.indisvalid valid,
    pg_get_indexdef(i.indexrelid) def from pg_index i join pg_class c on c.oid=i.indexrelid
    where i.indrelid = any(select c2.oid from pg_class c2 join pg_namespace n on n.oid=c2.relnamespace
    where n.nspname='public' and c2.relname = any($1)) order by 1,2`, [['verse_seed_assets', 'verse_seed_asset_events', 'rora_post_likes', 'verse_board_items']]);
  r.triggers = await q('triggers', `select t.tgrelid::regclass::text tbl, t.tgname, t.tgenabled, p.oid::regprocedure::text fn
    from pg_trigger t join pg_proc p on p.oid=t.tgfoid where not t.tgisinternal and t.tgrelid = any(select c.oid from pg_class c
    join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname = any($1)) order by 1,2`,
    [['verse_seed_assets', 'verse_seed_asset_events', 'rora_post_likes', 'rora_posts', 'verse_board_items', 'rora_post_interactions']]);
  r.funcs = await q('function definitions', `select p.oid::regprocedure::text sig, p.prosecdef secdef, p.proconfig cfg,
    pg_get_userbyid(p.proowner) owner, pg_get_functiondef(p.oid) def from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname = any($1) order by 1`, [FUNCS]);
  r.funcGrants = await q('function EXECUTE grants', `select p.oid::regprocedure::text sig, coalesce(array_agg(distinct
    case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end) filter (where a.privilege_type='EXECUTE'), '{}') execs
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace left join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a on true
    where n.nspname='public' and p.proname = any($1) group by 1 order by 1`, [FUNCS]);
  r.seedReaders = await q('functions whose source names the seed tables', `select p.oid::regprocedure::text sig from pg_proc p
    join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.prosrc ilike '%verse_seed_assets%' or p.prosrc ilike '%verse_seed_asset_events%') order by 1`);
  r.tablePrivs = await q('table privileges', `select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) privs
    from information_schema.role_table_grants where table_schema='public' and table_name = any($1) group by 1,2 order by 1,2`,
    [['verse_seed_assets', 'verse_seed_asset_events', 'rora_post_likes']]);
  // Aggregate counts (no row values).
  r.count = {};
  for (const t of ['verse_seed_assets', 'verse_seed_asset_events', 'rora_post_likes'])
    r.count[t] = await q(`row_count ${t}`, `select sweep_audit.row_count($1::regclass) n`, [`public.${t}`]);
  r.values = {};
  for (const [t, c] of [['verse_seed_assets', 'status'], ['verse_seed_assets', 'moderation_status'], ['verse_seed_assets', 'feed_eligible'],
    ['verse_seed_assets', 'verse_type'], ['verse_seed_assets', 'source_platform'], ['verse_seed_asset_events', 'event_type'],
    ['verse_seed_asset_events', 'verse_type']])
    r.values[`${t}.${c}`] = await q(`value_counts ${t}.${c}`, `select * from sweep_audit.value_counts($1::regclass, $2)`, [`public.${t}`, c]);
  return r;
});
const res = out.result;
for (const f of res.funcs.rows || []) { f.md5 = md5(f.def); }
writeFileSync(new URL('./live-read.json', import.meta.url), JSON.stringify({ identity: out.identity, sessionRole: out.sessionRole,
  readOnly: out.readOnly, startedAt: out.startedAt, ...res, funcs: { ...res.funcs, rows: (res.funcs.rows || []).map(({ def, ...f }) => f) } }, null, 1) + '\n');
for (const f of res.funcs.rows || []) writeFileSync(new URL(`./live-fn-${f.sig.replace(/\(.*/, '')}-${f.md5.slice(0, 8)}.sql`, import.meta.url), f.def + '\n');
const ok = Object.entries(res).filter(([, v]) => v && v.label).map(([k, v]) => `${k}:${v.ok ? v.rowCount : v.code}`);
process.stdout.write(`${out.identity} ${out.sessionRole} ro=${out.readOnly}\n${ok.join(' ')}\n`);
