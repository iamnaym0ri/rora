// Round 2.2.8: when the seed tables were last written (aggregate windowed counts only; PLATFORM-SWEEP §1.3).
// Audit role, one READ ONLY transaction. sweep_audit.row_count(t, col, since) counts rows with col >= since.
import { writeFileSync } from 'node:fs';
const { withReadOnly } = await import('../catalog/ro-client.mjs');
const EDGES = ['1970-01-01', '2026-03-01', '2026-06-01', '2026-09-01', '2026-09-15', '2026-10-01', '2026-10-15', '2026-11-01', '2026-11-08'];
const COLS = [['verse_seed_assets', 'created_at'], ['verse_seed_assets', 'updated_at'], ['verse_seed_assets', 'published_at'],
  ['verse_seed_assets', 'processed_at'], ['verse_seed_asset_events', 'created_at'], ['rora_post_likes', 'created_at'],
  ['rora_posts', 'created_at'], ['verse_board_items', 'added_at']];
const out = await withReadOnly(async (q) => {
  const r = {};
  for (const [t, c] of COLS) {
    r[`${t}.${c}`] = {};
    for (const e of EDGES) {
      const x = await q(`${t}.${c}>=${e}`, `select sweep_audit.row_count($1::regclass, $2, $3::timestamptz) n`, [`public.${t}`, c, e]);
      r[`${t}.${c}`][e] = x.ok ? Number(x.rows[0].n) : x.code;
    }
  }
  r.feedEligibleSince = {};
  for (const e of ['1970-01-01', '2026-09-01', '2026-11-01'])
    r.feedEligibleSince[e] = (await q('fe', `select * from sweep_audit.value_counts('public.verse_seed_assets'::regclass, 'feed_eligible', 'updated_at', $1::timestamptz)`, [e])).rows;
  r.countableColumns = await q('listed status columns for the seed/post tables', `select table_name, column_name from sweep_audit.countable_columns
    where table_name = any($1) order by 1,2`, [['verse_seed_assets', 'verse_seed_asset_events', 'rora_posts', 'moderation_subject_state', 'moderation_media_jobs', 'process_runs']]);
  return r;
});
writeFileSync(new URL('./live-windows.json', import.meta.url), JSON.stringify({ identity: out.identity, sessionRole: out.sessionRole, readOnly: out.readOnly, startedAt: out.startedAt, ...out.result }, null, 1) + '\n');
console.log(JSON.stringify(out.result, null, 1));
