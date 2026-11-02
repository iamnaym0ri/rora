// Read-only (audit role): the sweep_audit countable-column allow-list, and the timestamp columns of the reconcile tables.
import { withReadOnly } from "../catalog/ro-client.mjs";
const T = ["media_upload_stages","composer_stage_consumers","media_prescreen_jobs","moderation_subject_state","media_admissions","verse_resources","rora_posts","verse_chat_messages","media_removal_steps","moderation_media_jobs","media_screening_results","owned_media_objects","media_storage_fences","known_content_scans","media_object_withholds"];
const s = await withReadOnly(async (q) => {
  const cc = await q("cc", "SELECT table_name, column_name FROM sweep_audit.countable_columns ORDER BY 1,2");
  const ts = await q("ts", "SELECT c.relname t, string_agg(a.attname, ',' ORDER BY a.attnum) cols FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname = ANY($1) AND a.attnum>0 AND NOT a.attisdropped AND format_type(a.atttypid,a.atttypmod) LIKE 'timestamp%' GROUP BY 1 ORDER BY 1", [T]);
  return { cc: cc.ok ? cc.rows : cc, ts: ts.ok ? ts.rows : ts };
});
console.log(JSON.stringify(s.result, null, 0));
