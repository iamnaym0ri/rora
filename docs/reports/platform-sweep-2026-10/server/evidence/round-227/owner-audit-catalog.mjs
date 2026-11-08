// Round 2.2.7 (server-fix-release server-mw7hotvb-5vgyk), read-only, audit role: the live shape of
// verse_owner_audit_events (columns, constraints, RLS, grants, triggers) for the Verse Logs record. Names only.
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const {withReadOnly} = await import('../catalog/ro-client.mjs');
const T = 'public.verse_owner_audit_events';
const out = await withReadOnly(async (q) => ({
  columns: await q('columns', `SELECT attname, format_type(atttypid,atttypmod) type, attnotnull FROM pg_attribute WHERE attrelid=$1::regclass AND attnum>0 AND NOT attisdropped ORDER BY attnum`, [T]),
  constraints: await q('constraints', `SELECT conname, contype, pg_get_constraintdef(oid) def FROM pg_constraint WHERE conrelid=$1::regclass ORDER BY 1`, [T]),
  rls: await q('rls', `SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid=$1::regclass`, [T]),
  policies: await q('policies', `SELECT count(*)::int n FROM pg_policy WHERE polrelid=$1::regclass`, [T]),
  triggers: await q('triggers', `SELECT tgname FROM pg_trigger WHERE tgrelid=$1::regclass AND NOT tgisinternal`, [T]),
  grants: await q('grants', `SELECT r, has_table_privilege(r,$1,'SELECT') sel, has_table_privilege(r,$1,'INSERT') ins FROM unnest(ARRAY['anon','authenticated','service_role']) r`, [T]),
  rows: await q('row count', `SELECT sweep_audit.row_count($1) n`, [T]),
}));
fs.writeFileSync(new URL('owner-audit-catalog.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows).slice(0, 700) : `ERR ${v.code} ${v.message}`);
