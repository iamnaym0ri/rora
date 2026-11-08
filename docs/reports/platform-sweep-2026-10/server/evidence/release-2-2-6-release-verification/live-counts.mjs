// Release 2.2.6 server-verify-release (server-mw74ftmu-fc2kf): read-only aggregate counts, audit role only.
// Calls since the deploy, call events by type, stuck sessions; uploads and known-content clearances; 44/45 tables;
// deletion; posts. Counts only.
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const {withReadOnly} = await import('../catalog/ro-client.mjs');
const D = '2026-11-07T23:25:00Z';
const Q = {
  countable: `SELECT table_name, column_name FROM sweep_audit.countable_columns WHERE table_name IN ('call_sessions','call_events','call_participants','media_admissions','child_safety_known_content_clearances','known_content_clearances','verse_posts','posts','account_deletion_requests','account_deletion_verifications','media_upload_stages','known_content_matches') ORDER BY 1,2`,
  call_sessions_since: `SELECT sweep_audit.row_count('public.call_sessions','created_at',$1) n`,
  call_events_since: `SELECT sweep_audit.row_count('public.call_events','created_at',$1) n`,
  call_event_types_since: `SELECT value,row_count FROM sweep_audit.value_counts('public.call_events','event_type','created_at',$1)`,
  call_session_status_all: `SELECT value,row_count FROM sweep_audit.value_counts('public.call_sessions','status')`,
  call_session_status_since: `SELECT value,row_count FROM sweep_audit.value_counts('public.call_sessions','status','created_at',$1)`,
  call_participants_since: `SELECT sweep_audit.row_count('public.call_participants','joined_at',$1) n`,
  admissions_since: `SELECT sweep_audit.row_count('public.media_admissions','updated_at',$1) n`,
  admission_states_since: `SELECT value,row_count FROM sweep_audit.value_counts('public.media_admissions','state','updated_at',$1)`,
  clearance_tables: `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND (c.relname LIKE '%clearance%' OR c.relname LIKE 'known_content%' OR c.relname LIKE 'child_safety_known%') ORDER BY 1`,
  cases: `SELECT sweep_audit.row_count('public.child_safety_cases') n`,
  intakes: `SELECT sweep_audit.row_count('public.cloudflare_notice_intakes') n`,
  deletion_status: `SELECT value,row_count FROM sweep_audit.value_counts('public.account_deletion_requests','status')`,
  verse_posts_since: `SELECT sweep_audit.row_count('public.verse_posts','created_at',$1) n`,
  text_post_ops_since: `SELECT sweep_audit.row_count('public.verse_text_post_operations','created_at',$1) n`,
};
const out = await withReadOnly(async (q) => {
  const r = {};
  for (const [k, sql] of Object.entries(Q)) r[k] = await q(k, sql, sql.includes('$1') ? [D] : []);
  return r;
});
out.queries = Q; out.since = D;
fs.writeFileSync(new URL('live-counts.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows).slice(0, 400) : `ERR ${v.code} ${v.message?.slice(0,90)}`);
