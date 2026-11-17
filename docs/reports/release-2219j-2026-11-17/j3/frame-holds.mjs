// Inside the API container (2.2.19j J3), read-only, counts only: admissions held because the screening's frame limit
// was exceeded, by state and by recorded frame count. No ids, no owners, no keys, no content.
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { createClient } = require('@supabase/supabase-js');
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const rows = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await db.from('media_admissions').select('subject_type,state,hold_reason,human_decision,assessment')
    .eq('hold_reason', 'coverage_incomplete').order('admitted_at', { ascending: true }).range(from, from + 999);
  if (error) { console.log(JSON.stringify({ error: error.code || error.message })); process.exit(1); }
  rows.push(...data); if (data.length < 1000) break;
}
const out = { coverageIncomplete: rows.length, frameLimit: 0, byState: {}, bySubject: {}, frames: {}, decidedByPerson: 0, framesWithin256: 0 };
for (const r of rows) {
  const text = JSON.stringify(r.assessment || {});
  if (!/frame_limit_exceeded/.test(text)) continue;
  out.frameLimit++;
  out.byState[r.state] = (out.byState[r.state] || 0) + 1;
  out.bySubject[r.subject_type] = (out.bySubject[r.subject_type] || 0) + 1;
  if (r.human_decision) out.decidedByPerson++;
  const m = /"framesTotal":(\d+)/.exec(text); const n = m ? Number(m[1]) : null;
  const b = n == null ? 'unknown' : n <= 256 ? '65-256' : '>256';
  out.frames[b] = (out.frames[b] || 0) + 1; if (n != null && n <= 256) out.framesWithin256++;
}
console.log(JSON.stringify(out));
