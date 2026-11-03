// Read-only prerequisites for W-10 transactional delivery. No backend .env or privileged fallback.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { withReadOnly } from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const queries = {functions: `SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) md5, pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('media_reference_keys_v1','media_safety_message_items_v1','media_safety_required_capabilities_v1','media_safety_media_class_v1','media_safety_revision_v1','media_safety_store_admission_v1','media_safety_is_array_v1') ORDER BY 1`};
const result = await withReadOnly(async q => {
  const out = {};
  for (const [name, sql] of Object.entries(queries)) out[name] = await q(name, sql);
  return out;
});
if (result.sessionRole !== 'rora_audit_ro' || result.readOnly !== 'on'
    || Object.values(result.result).some(x => !x.ok)) throw Error('read-only prerequisite failed');
fs.writeFileSync(new URL('helpers-catalog.json', import.meta.url), JSON.stringify({ queries, ...result }, null, 2) + '\n');
process.stdout.write(JSON.stringify({identity:result.sessionRole,readOnly:result.readOnly,functions:result.result.functions.rowCount})+'\n');
