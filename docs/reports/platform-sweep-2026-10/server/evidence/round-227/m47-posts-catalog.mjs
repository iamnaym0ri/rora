// Read-only, audit role (round 2.2.7, R227-492): does rora_posts carry a soft-delete or lifecycle column, and does the
// live delete_owned_verse_post_v1 remove the row? Names and a boolean only (no definitions or rows are stored).
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const { withReadOnly } = await import('../catalog/ro-client.mjs');
const Q = {
  lifecycle_columns: `SELECT a.attname, format_type(a.atttypid, a.atttypmod) AS type FROM pg_attribute a
    WHERE a.attrelid = 'public.rora_posts'::regclass AND a.attnum > 0 AND NOT a.attisdropped
      AND (a.attname ~ 'delet|archiv|status|removed|hidden|state') ORDER BY 1`,
  delete_fn_removes_row: `SELECT p.proname, pg_get_functiondef(p.oid) ~* 'DELETE\\s+FROM\\s+(public\\.)?rora_posts' AS deletes_row,
    pg_get_functiondef(p.oid) ~* 'UPDATE\\s+(public\\.)?rora_posts' AS updates_row
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'delete_owned_verse_post_v1'`,
};
const out = await withReadOnly(async (q) => { const r = {}; for (const [k, sql] of Object.entries(Q)) r[k] = await q(k, sql); return r; });
out.queries = Q;
fs.writeFileSync(new URL('m47-posts-catalog.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message?.slice(0, 100)}`);
