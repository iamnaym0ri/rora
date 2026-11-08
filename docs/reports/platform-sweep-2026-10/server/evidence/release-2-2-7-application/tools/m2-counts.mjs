// Release 2.2.7 step 6, M-2: held images and videos, counts by class only. Read-only. The query is the proposal's
// section 6 step 5 block, extracted unedited from R2.2.7's release-proposal-2-2-7.md (sha256 75c05b3d…) at run time,
// checked identical to evidence/release-2-2-7-assembly/m2-query-check.sql (proven on disposable PostgreSQL 17), and run
// once with `psql -X -v ON_ERROR_STOP=1 -f` in postgres:17 exactly as written (its own BEGIN TRANSACTION READ ONLY ...
// ROLLBACK). Releases nothing. Output: class names and counts only. Credentials stay in memory; the log is redacted.
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';
import {env,save,BASE} from './db.mjs';
const SRC='/home/iamnaym0ri/rora-ps-release227/src/docs/reports/platform-sweep-2026-10/server/';
const h=b=>crypto.createHash('sha256').update(b).digest('hex');
const prop=fs.readFileSync(SRC+'release-proposal-2-2-7.md');assert.equal(h(prop),'75c05b3dcfa2145555a3bf5da14f8bd224c7e8a79c6d48f21441a08467f6f338','proposal sha256');
const block=(text,after)=>{const L=text.split('\n');const s=L.findIndex((l,i)=>i>=after&&l.trim()==='BEGIN TRANSACTION READ ONLY;'&&L[i+1]?.trim()==='WITH h AS (');const e=L.findIndex((l,i)=>i>s&&l.trim()==='ROLLBACK;');assert.ok(s>0&&e>s,'block');return {s,e,text:L.slice(s,e+1).join('\n')};};
const P=block(prop.toString(),0),C=block(fs.readFileSync(SRC+'evidence/release-2-2-7-assembly/m2-query-check.sql','utf8'),0);
assert.equal(P.text,C.text,'proposal block = disposable-proven block');
assert.ok(!/\b(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|GRANT|REVOKE|TRUNCATE|COMMIT)\b/i.test(P.text),'read-only text');
const out='smoke/m2-counts.json';assert.ok(!fs.existsSync(BASE+'/'+out),'M-2 already read once; keep the first receipt');
const dir=fs.mkdtempSync('/tmp/claude-1000/-home-iamnaym0ri-rora-ps-release22-wt/8e313b84-0a43-4723-ac5a-2184cc479a58/scratchpad/m2-');fs.writeFileSync(dir+'/m2.sql',P.text+'\n');
const values=env();
const r=spawnSync('docker',['run','--rm','--network','host','-e','DBURL','-v',dir+':/sql:ro','postgres:17','sh','-c','psql "$DBURL" -X -v ON_ERROR_STOP=1 --no-align --field-separator="|" -f /sql/m2.sql'],{env:{...process.env,DBURL:values.DATABASE_URL},encoding:'utf8',timeout:120000});
let log=(r.stdout||'')+(r.stderr||'');for(const v of Object.values(values).filter(x=>x.length>12))log=log.split(v).join('[redacted]');log=log.replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted connection]');
const lines=log.split('\n');const hi=lines.findIndex(l=>l==='class|count');
const rows=[];for(let i=hi+1;i<lines.length&&/\|\d+$/.test(lines[i]);i++){const k=lines[i].lastIndexOf('|');rows.push({class:lines[i].slice(0,k),count:Number(lines[i].slice(k+1))});}
const total=rows.reduce((s,x)=>s+x.count,0);
const publishes=rows.filter(x=>/^[ABC] /.test(x.class)).reduce((s,x)=>s+x.count,0);
const res={at:new Date().toISOString(),proposalLines:(P.s+1)+'-'+(P.e+1),querySha256:h(P.text),exit:r.status,began:/^BEGIN$/m.test(log),rolledBack:/^ROLLBACK$/m.test(log),errors:(log.match(/ERROR:.*$/mg)||[]),rows,total,wouldPublishUnderDot2:publishes,staysHeld:total-publishes,
 note:'Indicative classes (proposal section 6 step 5). Nothing released, cleared or re-judged; the owner decides each item in the portal review queue.'};
res.pass=r.status===0&&res.began&&res.rolledBack&&res.errors.length===0&&hi>=0;
save(out,res);console.log(JSON.stringify(res,null,1));if(!res.pass)process.exitCode=1;
