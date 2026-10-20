// Read-only: page Railway httpLogs for one deployment over [start, end) into JSONL (all HttpLog fields), deduped by requestId.
//   node pull-http.mjs <deploymentId> <startISO> <endISO> <out.jsonl>
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const [dep, start, end, out] = process.argv.slice(2);
const F = 'timestamp requestId method path host httpStatus totalDuration upstreamRqDuration upstreamErrors responseDetails clientUa srcIp edgeRegion downstreamProto upstreamProto upstreamAddress txBytes rxBytes deploymentInstanceId';
const Q = `query($d:String!,$a:String!,$e:String,$al:Int,$bl:Int){httpLogs(deploymentId:$d,anchorDate:$a,afterDate:$e,afterLimit:$al,beforeLimit:$bl){${F}}}`;
const rq = new URL('./rq.mjs', import.meta.url).pathname;
const seen = new Set(); let cursor = start, pages = 0, rows = 0;
fs.writeFileSync(out, '');
while (pages < 400) {
  const data = JSON.parse(execFileSync(process.execPath, [rq, Q, JSON.stringify({ d: dep, a: cursor, e: end, al: 1000, bl: 0 })], { encoding: 'utf8', maxBuffer: 1 << 28 }));
  pages++;
  const page = data.httpLogs.filter((r) => r.timestamp >= start && r.timestamp < end).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  let added = 0;
  for (const r of page) { const k = r.requestId || `${r.timestamp}|${r.path}`; if (seen.has(k)) continue; seen.add(k); fs.appendFileSync(out, JSON.stringify(r) + '\n'); added++; }
  rows += added;
  const last = page.at(-1)?.timestamp;
  if (!added || !last || last <= cursor) break;
  cursor = last;
}
console.log(JSON.stringify({ dep, start, end, pages, rows, lastCursor: cursor }));
