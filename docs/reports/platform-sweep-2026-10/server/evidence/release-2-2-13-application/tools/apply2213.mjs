// Release 2.2.13 grant step 5: L11 (SENSITIVE legal data, owner-approved). Retarget of release-2-2-8-application/tools/
// apply228.mjs (d496d582…; the guarded psql method, with 2.2.6's L10 framing: `SET LOCAL lock_timeout='5s';` plus a
// statement_timeout on the same line). One unedited file from the exact Git archive of R2.2.13, sha256-checked against the
// export, the git blob at R and the grant (and its rollback's), run once with `psql -X -v ON_ERROR_STOP=1 -f` in postgres:17
// as one transaction. Gated on the grant's order: P0, the API (verified, NCMEC names absent), prod-pin moved, the web
// verified, a restore point read fresh (under 20 minutes) and the legal record re-read as exactly L11's precondition.
// Never retries. Credentials stay in memory; the log is redacted.
//   node apply2213.mjs L11
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';
import {env,BASE} from './db.mjs';
const R='c1e0562f607591bb36cc0bd63363f01a8894f86e',LIVE='4b679c6d2d87ff67f0890fc0ebfed2393c2fe747',PRIOR='3a0d981b-dddb-4acd-8ca7-8295523374ef',WEB_PRIOR='dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e';
const SRC='/home/iamnaym0ri/rora-ps-release2213/src',DIR='docs/reports/platform-sweep-2026-10/server/release-2-2-13/';
const S={file:DIR+'legal-r11-notice.sql',sha:'8087719c28f9308202440dce9667686b563b22e75ae28ad2dccf84fc129983ec',rb:DIR+'legal-r11-notice.rollback.sql',rbSha:'a839188515ca5d0cf25ba0e9180f651ed3f738de9c918c2cac4909efbb3cf990'};
const step=process.argv[2];assert.equal(step,'L11','usage: apply2213.mjs L11');
const P=n=>BASE+'/'+n;const J=n=>JSON.parse(fs.readFileSync(P(n),'utf8'));const L=n=>fs.readFileSync(P(n),'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x));
const h=b=>crypto.createHash('sha256').update(b).digest('hex');
// P0
assert.equal(J('p0/ci.json').ci.ok,true,'CI gate');assert.equal(J('p0/ci.json').ci.sha,R,'CI sha');
for(const n of ['p0/source-integrity.json','p0/restore-point.json','p0/transport-before.json','p0/envnames.json','web/verify-before.json','p0/legal-precondition.json'])assert.equal(J(n).pass,true,n);
{const rail=J('p0/rail-before.json');assert.equal(rail.automaticApiTriggers,1,'one API trigger');
 assert.ok(rail.api.active.length===1&&rail.api.active[0].id===PRIOR&&rail.api.active[0].sha===LIVE,'P0 prior');
 const pr=J('p0/prior.json').deployment;assert.ok(pr.id===PRIOR&&pr.canRollback===true,'prior canRollback');
 const wb=J('p0/web-before.json');assert.ok(wb.project.productionTarget===WEB_PRIOR,'web prior');}
// Grant order: API (step 2) -> prod-pin (step 3) -> web (step 4) -> L11 (step 5)
{const d=L('deploy/api-deploy.jsonl').at(-1);assert.ok(d.step==='PASS'&&d.health?.deployedSha===R&&d.deployment?.sha===R,'API deploy PASS on R');
 assert.equal(J('deploy/post-api.json').pass,true,'post-API checks (health, G-0, NCMEC names absent, fingerprint)');
 assert.ok(/\brefs\/heads\/prod-pin\b/.test(fs.readFileSync(P('deploy/prod-pin-push.txt'),'utf8'))&&fs.readFileSync(P('deploy/prod-pin-push.txt'),'utf8').includes(R+'\trefs/heads/prod-pin'),'prod-pin = R (ls-remote)');
 assert.equal(J('deploy/pin-final.json').pass,true,'Railway skipped the pin build; the step-2 API is the only active deployment');
 assert.equal(J('web/verification.json').pass,true,'web verified');
 assert.ok(!fs.existsSync(P('deploy/rollback.json')),'a rollback was recorded');}
{const rp=J('p0/restore-point-preL11.json');assert.equal(rp.pass,true,'pre-L11 restore point');assert.ok(Date.now()-Date.parse(rp.at)<20*60*1000,'pre-L11 restore point must be read fresh (under 20 minutes)');}
// The legal record, re-read now through the API: exactly L11's precondition
{const api=await (await fetch('https://api.rorasocial.com/rora/main/legal/catalog',{signal:AbortSignal.timeout(30000)})).json();const up=api.upcoming||{};
 assert.ok(up.terms==='terms:2026-11-07.r10:061447ce159b0e4f'&&up.privacy==='privacy:2026-11-07.r10:d9d31006a4682a3d'&&up.path==='/legal/upcoming'&&up.noticeIntervalDays===31&&Date.parse(up.publishedAt)===Date.parse('2026-10-31T15:47:40Z')&&Date.parse(up.notifiedAt)===Date.parse('2026-10-31T15:49:18Z')&&up.effectiveDate==='2026-12-02','legal record is not exactly L11\'s precondition; stop');}
const out=P('apply/apply-L11.json');fs.mkdirSync(P('apply'),{recursive:true});
assert.ok(!fs.existsSync(out),'L11 already attempted; stop for review (never retried)');
const sql=fs.readFileSync(SRC+'/'+S.file);assert.equal(h(sql),S.sha,'sha256');
assert.equal(h(execGit(['show',R+':'+S.file])),S.sha,'sha256 of the git blob at R');
assert.equal(h(fs.readFileSync(SRC+'/'+S.rb)),S.rbSha,'rollback sha256');assert.equal(h(execGit(['show',R+':'+S.rb])),S.rbSha,'rollback git blob sha256');
const text=sql.toString();
assert.ok(/^BEGIN;$/m.test(text)&&/^COMMIT;$/m.test(text)&&/^SET LOCAL lock_timeout ?= ?'5s';/m.test(text)&&(text.match(/^BEGIN;$/mg)||[]).length===1&&(text.match(/^COMMIT;$/mg)||[]).length===1,'framing (one transaction, 5 s lock timeout)');
const at=new Date().toISOString();const save=o=>fs.writeFileSync(out,JSON.stringify(o,null,2)+'\n');
save({step,at,state:'started',file:S.file,sha256:S.sha,rollbackSha256:S.rbSha});
const values=env();const dir=SRC+'/'+DIR.slice(0,-1),base=S.file.split('/').at(-1);
const r=spawnSync('docker',['run','--rm','--network','host','-e','DBURL','-v',dir+':/sql:ro','postgres:17','sh','-c','psql "$DBURL" -X -v ON_ERROR_STOP=1 -f /sql/'+base],{env:{...process.env,DBURL:values.DATABASE_URL},encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024});
let log=(r.stdout||'')+(r.stderr||'');for(const v of Object.values(values).filter(x=>x.length>12))log=log.split(v).join('[redacted]');log=log.replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted connection]');
fs.writeFileSync(P('apply/apply-L11.log'),log,{mode:0o600});
const ended=/^COMMIT$/m.test(log);const errors=(log.match(/ERROR:.*$/mg)||[]);
// The closing SELECT (the record after the update) as psql prints it: one row naming r10 terms and r11 privacy.
const closing=log.split('\n').find(l=>l.includes('privacy:2026-11-10.r11:d28d9ff3fd6170fe')&&l.includes('terms:2026-11-07.r10:061447ce159b0e4f'))||null;
const ok=r.status===0&&ended&&errors.length===0&&!!closing&&/\(1 row\)/.test(log);
const result={step,at,completedAt:new Date().toISOString(),file:S.file,sha256:S.sha,rollbackSha256:S.rbSha,exit:r.status,signal:r.signal,errorCode:r.error?.code||null,ended:'COMMIT:'+ended,errors,closingRow:closing&&closing.replace(/\s+/g,' ').trim(),commandTags:log.split('\n').filter(l=>/^(BEGIN|SET|DO|INSERT 0 \d+|UPDATE \d+|COMMIT)$/.test(l.trim())),ok};
save(result);console.log(JSON.stringify(result));
if(!ok){console.log(JSON.stringify({step:'STOP',reason:'L11_refused_or_failed'}));process.exitCode=1;}
function execGit(a){const g=spawnSync('git',a,{cwd:'/home/iamnaym0ri/rora-ps-release22/wt',maxBuffer:16*1024*1024});assert.equal(g.status,0,'git show');return g.stdout;}
