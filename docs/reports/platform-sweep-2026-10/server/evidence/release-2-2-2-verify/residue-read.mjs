// Read-only residue check for release 2.2.2 (audit role, ONE READ ONLY transaction): counts by status/authority of the
// media_upload_stages created since migration 26 (04:29Z), and the function signatures of sweep_audit used. Counts only.
import { withReadOnly } from "../catalog/ro-client.mjs";
const SINCE = "2026-11-02T04:29:00Z";
const s = await withReadOnly(async (raw) => {
  const out = {};
  out.who = (await raw("who", "SELECT current_user u, current_setting('transaction_read_only') ro")).rows[0];
  out.fns = (await raw("fns", "SELECT p.oid::regprocedure::text s FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='sweep_audit' ORDER BY 1")).rows.map((r) => r.s);
  for (const col of ["status", "authority"]) {
    const r = await raw(`vc-${col}`, "SELECT * FROM sweep_audit.value_counts('public.media_upload_stages'::regclass, $1, 'created_at', $2::timestamptz)", [col, SINCE]);
    out[`media_upload_stages.${col} since 26`] = r.ok ? r.rows : { code: r.code, message: r.message };
  }
  const r2 = await raw("vc-prescreen", "SELECT * FROM sweep_audit.value_counts('public.media_prescreen_jobs'::regclass, 'status', 'created_at', $1::timestamptz)", [SINCE]);
  out["media_prescreen_jobs.status since 26"] = r2.ok ? r2.rows : { code: r2.code, message: r2.message };
  return out;
});
console.log(JSON.stringify(s.result, null, 1));
