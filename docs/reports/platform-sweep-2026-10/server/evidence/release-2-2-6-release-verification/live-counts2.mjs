// Read-only, audit role: call lifecycle and clearance aggregates since the 2.2.6 deploy (counts only).
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const {withReadOnly} = await import('../catalog/ro-client.mjs');
const D = '2026-11-07T23:25:00Z';
const Q = {
  call_session_cols: `SELECT attname FROM pg_attribute WHERE attrelid='public.call_sessions'::regclass AND attnum>0 AND NOT attisdropped ORDER BY attnum`,
  call_sessions_ended_since: `SELECT sweep_audit.row_count('public.call_sessions','ended_at',$1) n`,
  call_participants_left_since: `SELECT sweep_audit.row_count('public.call_participants','left_at',$1) n`,
  clearance_cols: `SELECT attname, format_type(atttypid,atttypmod) t FROM pg_attribute WHERE attrelid='public.known_content_clearances'::regclass AND attnum>0 AND NOT attisdropped ORDER BY attnum`,
  clearances_since: `SELECT sweep_audit.row_count('public.known_content_clearances','created_at',$1) n`,
  clearances_all: `SELECT sweep_audit.row_count('public.known_content_clearances') n`,
  matched_digests_all: `SELECT sweep_audit.row_count('public.known_content_matched_digests') n`,
  pending_all: `SELECT sweep_audit.row_count('public.child_safety_known_content_pending') n`,
  evidence_all: `SELECT sweep_audit.row_count('public.child_safety_known_content_evidence') n`,
};
const out = await withReadOnly(async (q) => { const r = {}; for (const [k, sql] of Object.entries(Q)) r[k] = await q(k, sql, sql.includes('$1') ? [D] : []); return r; });
out.queries = Q; out.since = D;
fs.writeFileSync(new URL('live-counts2.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows).slice(0, 500) : `ERR ${v.code} ${v.message?.slice(0,90)}`);
