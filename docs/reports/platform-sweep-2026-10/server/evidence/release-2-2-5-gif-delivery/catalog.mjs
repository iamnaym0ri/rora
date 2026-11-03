// Read-only prerequisites for W-10 transactional delivery. No backend .env or privileged fallback.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { withReadOnly } from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const queries = {
  functions: `SELECT p.oid::regprocedure::text signature, pg_get_userbyid(p.proowner) owner,
    p.prosecdef definer, p.proconfig config, p.proacl::text acl, md5(pg_get_functiondef(p.oid)) md5,
    pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('media_safety_build_admission_v1',
    'media_safety_admission_record_v1','media_safety_release_v1','media_safety_admission_job_v1',
    'media_safety_assessment_releasable_v1','known_content_clearances_v1','known_content_prior_match_v1',
    'media_safety_admission_hold_v1','media_safety_hold_subject_v1','media_safety_resolve_items_v1',
    'media_safety_envelope_v1','media_safety_required_v1','media_safety_class_v1','media_safety_reference_key_v1',
    'media_safety_array_v1','media_safety_expand_parts_v1','media_safety_admission_write_guard_v1',
    'media_safety_admission_attachment_v1','commit_staged_verse_dm_v1','media_safety_release_guard_v1') ORDER BY 1`,
  triggers: `SELECT t.tgname name, t.tgrelid::regclass::text table_name,pg_get_triggerdef(t.oid) definition FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgrelid IN ('public.main_messages'::regclass,'public.dm_messages'::regclass,'public.media_admissions'::regclass) ORDER BY 2,1`,
  tables: `SELECT c.relname name, c.relrowsecurity rls, c.relacl::text acl FROM pg_class c
    JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
    AND c.relname IN ('media_upload_stages','known_content_clearances','provider_gif_clearances') ORDER BY 1`,
  columns: `SELECT c.relname table_name,a.attname column_name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null
    FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('media_upload_stages','known_content_clearances','owned_media_objects','media_safety_release_outbox','main_message_notification_jobs')
    AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum`,
};
const result = await withReadOnly(async q => {
  const out = {};
  for (const [name, sql] of Object.entries(queries)) out[name] = await q(name, sql);
  return out;
});
if (result.sessionRole !== 'rora_audit_ro' || result.readOnly !== 'on'
    || Object.values(result.result).some(x => !x.ok)) throw Error('read-only prerequisite failed');
fs.writeFileSync(new URL('catalog.json', import.meta.url), JSON.stringify({ queries, ...result }, null, 2) + '\n');
process.stdout.write(JSON.stringify({ identity: result.sessionRole, readOnly: result.readOnly,
  functions: result.result.functions.rows.map(({signature,md5}) => ({signature,md5})),
  tables: result.result.tables.rows.map(({name}) => name), columns: result.result.columns.rowCount,
  receiptSha256: crypto.createHash('sha256').update(JSON.stringify(result)).digest('hex') }) + '\n');
