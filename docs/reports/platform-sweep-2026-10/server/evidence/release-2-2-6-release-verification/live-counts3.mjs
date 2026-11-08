// Read-only, audit role: known-content clearances written since the 2.2.6 deploy (counts only; the matcher-set
// label of each is read through sweep_audit only if countable, otherwise not at all).
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const {withReadOnly} = await import('../catalog/ro-client.mjs');
const D = '2026-11-07T23:25:00Z';
const Q = {
  clearances_since: `SELECT sweep_audit.row_count('public.known_content_clearances','cleared_at',$1) n`,
  clearance_matchers_since: `SELECT value,row_count FROM sweep_audit.value_counts('public.known_content_clearances','matchers','cleared_at',$1)`,
};
const out = await withReadOnly(async (q) => { const r = {}; for (const [k, sql] of Object.entries(Q)) r[k] = await q(k, sql, [D]); return r; });
out.queries = Q; out.since = D;
fs.writeFileSync(new URL('live-counts3.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message?.slice(0,90)}`);
