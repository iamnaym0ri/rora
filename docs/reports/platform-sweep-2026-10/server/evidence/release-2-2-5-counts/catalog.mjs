import fs from 'node:fs';
import { withReadOnly } from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const queries = {
  functions: `SELECT p.oid::regprocedure::text signature,pg_get_functiondef(p.oid) definition,p.prosecdef definer,p.proconfig config,p.proacl::text acl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('allowed_contact_content_v1','lifecycle_hidden_subjects','account_is_hidden','account_content_hidden_v1','users_blocked_v1','post_counts_for_reader_v1') ORDER BY 1`,
  columns: `SELECT c.relname table_name,a.attname column_name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('rora_posts','rora_post_likes','rora_comments','user_blocks','moderation_subject_state','rora_post_shares') AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,a.attnum`,
  indexes: `SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' AND tablename IN ('rora_post_likes','rora_comments','user_blocks','moderation_subject_state') ORDER BY 1,2`,
  constraints: `SELECT c.relname table_name,k.conname name,pg_get_constraintdef(k.oid) definition FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('rora_comments','rora_post_likes','user_blocks','moderation_subject_state') ORDER BY 1,2`,
  dependencies: `SELECT p.oid::regprocedure::text signature,pg_get_functiondef(p.oid) definition,p.prosecdef definer,p.proconfig config,p.proacl::text acl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('contact_allowed_v1','contact_content_actor_v1','lifecycle_hidden_subjects_before_copyright_v1','lifecycle_hidden_existing_subjects') ORDER BY 1`,
};
const result = await withReadOnly(async q => {
  const out = {}; for (const [name, sql] of Object.entries(queries)) out[name] = await q(name, sql); return out;
});
if (result.sessionRole !== 'rora_audit_ro' || result.readOnly !== 'on' || Object.values(result.result).some(r => !r.ok)) throw Error('read-only catalog unavailable');
fs.writeFileSync(new URL('catalog.json', import.meta.url), JSON.stringify({ queries, ...result }, null, 2) + '\n');
process.stdout.write(JSON.stringify({ role: result.sessionRole, readOnly: result.readOnly,
  counts: Object.fromEntries(Object.entries(result.result).map(([k, v]) => [k, v.rowCount])) }) + '\n');
