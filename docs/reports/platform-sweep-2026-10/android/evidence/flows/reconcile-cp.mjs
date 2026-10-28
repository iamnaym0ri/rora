import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('../../../../../../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const parse=text=>text.split(/\r?\n/).filter(x=>/^\| \d+ \|/.test(x)).map(x=>x.split('|').slice(1,-1).map(y=>y.trim()));
const device=parse(read('docs/reports/verse-batch6/stage2/android/cp09-final-a16-table.md'));
const server=parse(read('docs/reports/verse-batch6/stage2/server/cp09-proof-table.md'));
assert.equal(device.length,142);assert.equal(server.length,142);
assert.equal(new Set(device.map(x=>x[0])).size,142);
const rows=device.map(d=>{
  const s=server.find(s=>s[0]===d[0]);assert.ok(s);
  if(d[0]==='134'){assert.ok(s[2].startsWith('Showcase statement'));assert.ok(d[1].includes('CP09-IOS-STATEMENT-01'));}
  else assert.equal(s[2],d[1]);
  return {row:Number(d[0]),setting:d[1],serverSetting:s[2],family:s[1],carried:{declaration:s[3],tier:s[4],destination:s[5],request:s[6],authorization:s[7],persistence:s[8],freshRead:s[9],receipt:s[10],back:s[11],a16:d[2],iphone:d[3],gates:d[4],historicalPrerequisite:d[5],observation:d[6],serverProof:s[18]},sweep:Number(d[0])===111?'Installed publication FAILED: PS-FUNC-ANDROID-406; prior composer/Back proof carries':Number(d[0])===98?'Dispatch proof carries; actual Reader publication failed at row111':Number(d[0])===134?'Corrected fixture evidence carries; device label adds CP09-IOS-STATEMENT-01; no fresh live statement mutation':'Carried only; no new native/live mutation proof'};
});
assert.equal(rows.filter(r=>r.carried.a16==='P½').length,18);
const packet={criterion:'PLATFORM-SWEEP r1 Phase1 B, pinned2026-10-28',source:'b6ef9e66f56bad5f187dd1aa1c914194a20024ae',proof:'historical table join with one fresh installed failure; not a new pass',rows};
writeFileSync(new URL('cp-all-rows.json',import.meta.url),JSON.stringify(packet,null,2)+'\n');
const table=['# Command Panel per-setting evidence carry — checkpoint3','','142 numbered rows, joined by row;141 exact setting labels and the documented row134 correction that adds CP09-IOS-STATEMENT-01. S/F/I/D/P remain the historical source/fixture/in-memory/disposable/installed levels. Fresh sweep proof appears only in the last column. Historic migration prerequisites are not assertions about current production. No old pass is silently upgraded. JSON retains both source labels, complete historic limitations and prerequisite strings.','','| Row | Family / setting | Decl / tier / dest / req / auth / persist / fresh / receipt / Back | A16 / iPhone carried | Sweep delta |','|---|---|---|---|---|',...rows.map(r=>`| ${r.row} | ${r.family}: ${r.setting} | ${['declaration','tier','destination','request','authorization','persistence','freshRead','receipt','back'].map(k=>r.carried[k]).join(' / ')} | ${r.carried.a16} / ${r.carried.iphone} | ${r.sweep} |`),'','C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/cp-setting-proof-table.md',''];
writeFileSync(new URL('../../cp-setting-proof-table.md',import.meta.url),table.join('\n'));
process.stdout.write(JSON.stringify({rows:rows.length,partial:18,matchedLabels:141,documentedLabelCorrections:[134],freshFailures:[111],dependentRows:[98],upgradedPasses:0})+'\n');
