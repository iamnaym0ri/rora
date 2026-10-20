// Read-only: page Railway deploymentLogs (app stdout/stderr) over [start,end) in 5-minute slices into JSONL.
//   node pull-app.mjs <deploymentId> <startISO> <endISO> <out.jsonl>
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const [dep, start, end, out] = process.argv.slice(2);
const Q = 'query($d:String!,$s:DateTime,$e:DateTime,$l:Int){deploymentLogs(deploymentId:$d,startDate:$s,endDate:$e,limit:$l){timestamp message severity attributes{key value}}}';
const rq = new URL('./rq.mjs', import.meta.url).pathname;
fs.writeFileSync(out, ''); let total = 0, maxSlice = 0;
for (let t = Date.parse(start); t < Date.parse(end); t += 300000) {
  const s = new Date(t).toISOString(), e = new Date(Math.min(t + 300000, Date.parse(end))).toISOString();
  const d = JSON.parse(execFileSync(process.execPath, [rq, Q, JSON.stringify({ d: dep, s, e, l: 5000 })], { encoding: 'utf8', maxBuffer: 1 << 28 }));
  const rows = d.deploymentLogs.filter((r) => r.timestamp >= s && r.timestamp < e);
  maxSlice = Math.max(maxSlice, d.deploymentLogs.length);
  for (const r of rows) fs.appendFileSync(out, JSON.stringify(r) + '\n');
  total += rows.length;
}
console.log(JSON.stringify({ dep, start, end, total, maxSliceReturned: maxSlice, truncatedRisk: maxSlice >= 5000 }));
