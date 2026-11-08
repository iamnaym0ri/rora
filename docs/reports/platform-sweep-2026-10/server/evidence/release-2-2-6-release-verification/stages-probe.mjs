// Release 2.2.6 server-verify-release (server-mw74ftmu-fc2kf), read-only, audit role only: the live shape of
// media_upload_stages that the composer stage resolver selects, and aggregate stage states in the walkthrough window.
// Names and counts only.
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const {withReadOnly} = await import('../catalog/ro-client.mjs');
const COLUMNS = 'id,request_key,object_id,bucket,object_key,owner_user_id,authority,intended_audience,intended_use,sha256,size_bytes,mime_type,status,expires_at'.split(',');
const out = await withReadOnly(async (q) => ({
  columns: await q('media_upload_stages columns', `SELECT a.attname name, format_type(a.atttypid,a.atttypmod) type FROM pg_attribute a WHERE a.attrelid='public.media_upload_stages'::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`),
  statusCheck: await q('media_upload_stages status constraint', `SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint WHERE conrelid='public.media_upload_stages'::regclass AND contype='c' ORDER BY 1`),
  serviceSelect: await q('service_role SELECT on media_upload_stages', `SELECT has_table_privilege('service_role','public.media_upload_stages','SELECT') sel`),
  statusSinceDeploy: await q('stage status counts created since the deploy', `SELECT value, row_count FROM sweep_audit.value_counts('public.media_upload_stages','status','created_at','2026-11-07T23:25:00Z')`),
  statusAll: await q('stage status counts (all)', `SELECT value, row_count FROM sweep_audit.value_counts('public.media_upload_stages','status')`),
}));
const cols = out.result.columns.rows?.map((r) => r.name) || [];
out.missingColumns = COLUMNS.filter((c) => !cols.includes(c));
fs.writeFileSync(new URL('stages-probe.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows).slice(0, 600) : `ERR ${v.code} ${v.message}`);
console.log('missingColumns', out.missingColumns, out.sessionRole, out.readOnly);
