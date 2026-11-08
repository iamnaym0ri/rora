// Read-only, audit role (round 2.2.7, iMac #2224 767/768 + owner moderation decision 8 Nov). Catalog facts the
// migration 46 design depends on, and aggregate moderation hold counts. Names, types and counts only.
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const { withReadOnly } = await import('../catalog/ro-client.mjs');
const Q = {
  columns: `SELECT c.relname, a.attname, format_type(a.atttypid, a.atttypmod) AS type, a.attnotnull
              FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND a.attnum > 0 AND NOT a.attisdropped
               AND ((c.relname = 'rora_posts' AND a.attname IN ('id','verse_id','user_id','verse_subaccount_id','metadata'))
                 OR (c.relname = 'moderation_subject_state' AND a.attname IN ('id','subject_type','subject_id','visibility_state','decision_state'))
                 OR (c.relname = 'verses' AND a.attname IN ('verse_id'))
                 OR (c.relname = 'verse_owner_audit_events' AND a.attname IN ('verse_id','action_type','target_id','metadata','actor_user_id','actor_subaccount_id')))
             ORDER BY 1, 2`,
  mss_triggers: `SELECT t.tgname, t.tgenabled, pg_get_triggerdef(t.oid) ~ 'AFTER' AS after, p.proname
                   FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
                  WHERE t.tgrelid = 'public.moderation_subject_state'::regclass AND NOT t.tgisinternal ORDER BY 1`,
  audit_indexes: `SELECT indexrelid::regclass::text AS name, indisunique FROM pg_index WHERE indrelid = 'public.verse_owner_audit_events'::regclass ORDER BY 1`,
  audit_triggers: `SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.verse_owner_audit_events'::regclass AND NOT tgisinternal`,
  name_collisions: `SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'public' AND proname LIKE 'verse_post_outcome%'`,
  index_collisions: `SELECT relname FROM pg_class WHERE relname LIKE 'verse_owner_audit_post_%'`,
  audit_rows_by_kind: `SELECT CASE WHEN action_type LIKE 'verse.post.%' THEN 'verse.post.*' ELSE 'other' END AS kind, count(*) AS n
                         FROM public.verse_owner_audit_events GROUP BY 1`,
  mss_visibility: `SELECT value, row_count FROM sweep_audit.value_counts('public.moderation_subject_state', 'visibility_state')`,
  mss_decision: `SELECT value, row_count FROM sweep_audit.value_counts('public.moderation_subject_state', 'decision_state')`,
  admission_state: `SELECT value, row_count FROM sweep_audit.value_counts('public.media_admissions', 'state')`,
  admission_hold_reason: `SELECT value, row_count FROM sweep_audit.value_counts('public.media_admissions', 'hold_reason')`,
  media_jobs: `SELECT value, row_count FROM sweep_audit.value_counts('public.moderation_media_jobs', 'status')`,
  policy_rows: `SELECT sweep_audit.row_count('public.moderation_policy_versions') AS n`,
  server_version: `SELECT current_setting('server_version_num') AS v`,
};
const out = await withReadOnly(async (q) => { const r = {}; for (const [k, sql] of Object.entries(Q)) r[k] = await q(k, sql); return r; });
out.queries = Q;
fs.writeFileSync(new URL('m46-and-moderation-catalog.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(out.identity, out.sessionRole, out.readOnly);
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message?.slice(0, 100)}`);
