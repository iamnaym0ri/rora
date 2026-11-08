// Read-only, audit role: media_upload_stages status counts bracketed by created_at (counts only; no rows).
// Differences of the "since" counts give the counts inside each window of the walkthrough.
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const {withReadOnly} = await import('../catalog/ro-client.mjs');
const edges = ['2026-11-07T23:25:00Z','2026-11-08T01:35:00Z','2026-11-08T01:37:00Z','2026-11-08T06:04:00Z','2026-11-08T06:05:00Z','2026-11-08T06:25:00Z','2026-11-08T06:30:00Z'];
const out = await withReadOnly(async (q) => {
  const r = {};
  for (const e of edges) r[e] = await q('stages since '+e, `SELECT value, row_count FROM sweep_audit.value_counts('public.media_upload_stages','status','created_at',$1)`, [e]);
  for (const e of edges) r['updated '+e] = await q('stages updated since '+e, `SELECT value, row_count FROM sweep_audit.value_counts('public.media_upload_stages','status','updated_at',$1)`, [e]);
  return r;
});
fs.writeFileSync(new URL('stage-windows.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
