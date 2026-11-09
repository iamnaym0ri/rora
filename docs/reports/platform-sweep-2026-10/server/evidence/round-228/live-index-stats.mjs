// Round 2.2.8: catalog statistics for the seed promotion link (no row read). A partial index holds exactly the rows
// matching its predicate, so its reltuples (as of the last VACUUM/ANALYZE) estimates how many seed assets are linked
// to a promoted post. Audit role, one READ ONLY transaction; catalog only.
import { writeFileSync } from 'node:fs';
const { withReadOnly } = await import('../catalog/ro-client.mjs');
const out = await withReadOnly(async (q) => ({
  stats: await q('index and table reltuples', `select c.relname, c.relkind, c.reltuples::bigint reltuples, c.relpages,
    s.last_vacuum, s.last_autovacuum, s.last_analyze, s.last_autoanalyze
    from pg_class c join pg_namespace n on n.oid=c.relnamespace left join pg_stat_user_tables s on s.relid=c.oid
    where n.nspname='public' and c.relname = any($1) order by 1`,
    [['verse_seed_assets', 'verse_seed_assets_promoted_post_id_uidx', 'verse_seed_assets_promotable_idx', 'rora_posts']]),
  idxScans: await q('index scans', `select indexrelname, idx_scan, idx_tup_read from pg_stat_user_indexes
    where schemaname='public' and relname='verse_seed_assets' order by 1`),
}));
writeFileSync(new URL('./live-index-stats.json', import.meta.url), JSON.stringify({ identity: out.identity, sessionRole: out.sessionRole, readOnly: out.readOnly, startedAt: out.startedAt, ...out.result }, null, 1) + '\n');
console.log(JSON.stringify(out.result, null, 1));
