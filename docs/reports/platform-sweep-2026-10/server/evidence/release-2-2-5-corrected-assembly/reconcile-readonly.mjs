// Bounded production aggregates only. No backend .env, privileged fallback or write.
import fs from 'node:fs';
import { withReadOnly } from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const queries = [];
const windows = {
  original_20261104: ['2026-11-04T21:10:44Z', '2026-11-04T21:13:14Z'],
  canonical_20261105: ['2026-11-05T09:18:33Z', '2026-11-05T09:21:03Z'],
};
const result = await withReadOnly(async q => {
  const run = (label, sql, params = []) => {
    queries.push({ label, sql, params });
    return q(label, sql, params);
  };
  const out = {};
  out.receipt_table = await run('receipt_table', "SELECT count(*) AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='verse_text_post_operations'");
  out.direct_read_privilege = await run('direct_read_privilege', "SELECT has_table_privilege(current_user,'public.rora_posts','SELECT') AS permitted");
  out.windows = {};
  for (const [label, bounds] of Object.entries(windows)) {
    const counts = {};
    for (const [table, column] of [['rora_posts', 'created_at'], ['media_upload_stages', 'created_at'], ['media_admissions', 'admitted_at'], ['moderation_media_jobs', 'created_at'], ['held_texts', 'created_at']]) {
      const ends = [];
      for (let i = 0; i < 2; i++) ends.push(await run(`${label}_${table}_${i}`, 'SELECT sweep_audit.row_count($1::regclass,$2::name,$3::timestamptz) AS n', [`public.${table}`, column, bounds[i]]));
      counts[table] = { lower: ends[0], upper: ends[1], count: ends.every(x => x.ok) ? Number(ends[0].rows[0].n) - Number(ends[1].rows[0].n) : null };
    }
    out.windows[label] = counts;
  }
  return out;
});
if (result.sessionRole !== 'rora_audit_ro' || result.readOnly !== 'on') throw Error('Audit-role READ ONLY invariant failed');
const receipt = { ...result, queries, interpretation: 'Temporal aggregate only, not account/operation correlation. Both outcomes remain UNKNOWN without authoritative identity-bound logs/receipts; no resend or cleanup.', productionWrites: 0 };
fs.writeFileSync(new URL('reconciliation.json', import.meta.url), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ startedAt: result.startedAt, role: result.sessionRole, readOnly: result.readOnly, receiptTable: result.result.receipt_table, directReadPrivilege: result.result.direct_read_privilege, windows: Object.fromEntries(Object.entries(result.result.windows).map(([k,v])=>[k,Object.fromEntries(Object.entries(v).map(([t,c])=>[t,{count:c.count,errors:[c.lower,c.upper].filter(x=>!x.ok).map(x=>x.code)}]))])), interpretation: receipt.interpretation }) + '\n');
