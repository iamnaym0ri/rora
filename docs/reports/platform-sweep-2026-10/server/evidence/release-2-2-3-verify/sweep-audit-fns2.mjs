// Read-only: window_predicate source, the countable_columns allow-list for the 070 tables, and their column types (catalog only).
import { withReadOnly } from "../catalog/ro-client.mjs";
const s = await withReadOnly(async (q) => {
  const wp = await q("wp", "SELECT pg_get_functiondef('sweep_audit.window_predicate(regclass,name,timestamptz)'::regprocedure) d");
  const cc = await q("cc", "SELECT table_name, column_name FROM sweep_audit.countable_columns WHERE table_name IN ('media_removal_steps','media_admissions','verse_resources','moderation_media_jobs','media_upload_stages','rora_posts','moderation_subject_state') ORDER BY 1,2");
  const cols = await q("cols", "SELECT c.relname t, a.attname c, format_type(a.atttypid,a.atttypmod) ty, a.attnotnull nn FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid WHERE c.oid IN ('public.media_removal_steps'::regclass) AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum");
  return { wp: wp.ok ? wp.rows[0].d : wp, cc: cc.ok ? cc.rows : cc, cols: cols.ok ? cols.rows : cols };
});
console.log(JSON.stringify(s.result, null, 1));
