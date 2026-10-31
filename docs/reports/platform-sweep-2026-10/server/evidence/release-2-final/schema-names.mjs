// Names only: the columns of the media/moderation tables the reconciliation counts, and the Apple token column (O-15).
import { withReadOnly } from "../catalog/ro-client.mjs";
const T = ["media_upload_stages","media_admissions","media_objects","media_entries","moderation_subject_state","moderation_media_jobs",
  "scan_parts","scan_part_objects","media_scan_parts","child_safety_cases","held_texts","takedown_requests","oauth_identities",
  "messages","main_messages","direct_messages","verse_posts","posts","known_content_clearances","media_part_scans"];
const out = await withReadOnly(async (q) => ({
  tables: await q("tables", `SELECT c.relname AS t, array_agg(a.attname ORDER BY a.attnum) FILTER (WHERE a.atttypid IN ('timestamptz'::regtype,'timestamp'::regtype) OR a.attname IN ('status','state','visibility_state','decision_state','subject_type')) AS cols
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
    WHERE n.nspname='public' AND c.relkind='r' AND (c.relname = ANY($1) OR c.relname LIKE 'scan_part%' OR c.relname LIKE 'media_%' ) GROUP BY 1 ORDER BY 1`, [T]),
  appleColumn: await q("apple-col", `SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND table_name='oauth_identities' AND column_name='provider_refresh_token_enc'`),
}));
console.log(JSON.stringify({ identity: out.identity, role: out.sessionRole, ro: out.readOnly, apple: out.result.appleColumn.rows, tables: out.result.tables.rows }, null, 0));
