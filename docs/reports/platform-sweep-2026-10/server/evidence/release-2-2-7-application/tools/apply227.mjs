// Release 2.2.7 operator application (retarget of release-2-2-6-application/tools/apply226.mjs 2b00df80…: the same
// guarded psql method). One approved, unedited file per call, from the exact Git archive of R2.2.7, sha256-checked (and
// its rollback's sha256), in the fixed order 46 -> 46v -> (verify227 46) -> 47 -> 47v -> (verify227 47). Never retries:
// a step that was attempted once is refused. Credentials stay in memory; the log is redacted.
// Changes from apply226: the steps and hashes (proposal section 5); the verify steps' framing (the 46/47 verify scripts
// open with BEGIN TRANSACTION READ ONLY and end with ROLLBACK, with no lock timeout and no COMMIT); the P0 gates add
// the Railway prior/trigger reads and the fresh pre-46 restore point.
//   node apply227.mjs <46|46v|47|47v>
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';
import {env,BASE} from './db.mjs';
const R='1813399ec330a78223034c69073ac228effcea32',LIVE='f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9',PRIOR='bb003461-1c4b-4507-8c35-89141bb5d0a9';
const SRC='/home/iamnaym0ri/rora-ps-release227/src';
const SQL='backend-logic/scripts/sql/',M46=SQL+'PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once',M47=SQL+'PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read';
const STEPS={
 '46':{file:M46+'.sql',sha:'f68c8987b08fc5166bcf1a006b5512597ef8bc6b1713c379dddc2aad9300f089',rb:M46+'.rollback.sql',rbSha:'b5a602dd15fecb7cf50f773976072cf0fff5370241c70e5e6d1a2e53dfa48216',end:'COMMIT',after:[]},
 '46v':{file:M46+'.verify.sql',sha:'9a900d6fa6fdb54df1cf6263feaabebe1fd4aaf137770a82f2e58fdb8b567264',end:'ROLLBACK',after:['46'],verify:true,notices:['NOTICE:  migration_46_verify_passed']},
 '47':{file:M47+'.sql',sha:'9ce11d0d473ccead0306766a3f074aa5e36904476290ea9da7fcd9db210a88b6',rb:M47+'.rollback.sql',rbSha:'17e9b1b078c2798bb80ca9949b2e5abeb6fcfbff3aa501325f239457e50ddea6',end:'COMMIT',after:['46','46v']},
 '47v':{file:M47+'.verify.sql',sha:'03eb24ebeee9378229ee139d8ab33dc4176f060a21740efd51c4d1946d27ff38',end:'ROLLBACK',after:['46','46v','47'],verify:true,notices:['NOTICE:  migration_47_verify_passed']},
};
const SUPERSEDED=['95fcdf47c9fc76e943feed2e5b6696c47ae24f51558fea66425a302ae022c521'];
const step=process.argv[2];const S=STEPS[step];assert.ok(S,'usage: apply227.mjs <46|46v|47|47v>');
const P=n=>BASE+'/'+n;const J=n=>JSON.parse(fs.readFileSync(P(n),'utf8'));
const h=b=>crypto.createHash('sha256').update(b).digest('hex');
// P0 gates (fresh, this session)
assert.equal(J('p0/ci.json').ci.ok,true,'CI gate');assert.equal(J('p0/ci.json').ci.sha,R,'CI sha');
for(const n of ['p0/source-integrity.json','p0/catalog.json','p0/restore-point.json','p0/transport-before.json'])assert.equal(J(n).pass,true,n);
{const rail=J('p0/rail-before.json');assert.equal(rail.automaticApiTriggers,1,'exactly one API trigger');
 assert.ok(rail.api.active.length===1&&rail.api.active[0].id===PRIOR&&rail.api.active[0].sha===LIVE&&rail.api.active[0].status==='SUCCESS','active API is the P0 prior on live');
 const pr=J('p0/prior.json').deployment;assert.ok(pr.id===PRIOR&&pr.sha===LIVE&&pr.canRollback===true,'prior canRollback');
 assert.equal(J('p0/envnames.json').pass,true,'variable names');}
{const rp=J('p0/restore-point-pre46.json');assert.equal(rp.pass,true,'pre-46 restore point');
 if(step==='46')assert.ok(Date.now()-Date.parse(rp.at)<20*60*1000,'pre-46 restore point must be read fresh (under 20 minutes) before 46');}
// Order: every earlier step succeeded; a forward step is also catalog/D-066 verified (verify227) before the next forward step.
for(const a of S.after){const r=J('apply/apply-'+a+'.json');assert.equal(r.ok,true,'earlier step '+a+' not ok');}
if(step==='47')assert.equal(J('apply/verify-46.json').pass,true,'46 catalog/D-066 not verified');
const out=P('apply/apply-'+step+'.json');fs.mkdirSync(P('apply'),{recursive:true});
assert.ok(!fs.existsSync(out),'step '+step+' already attempted; stop for review');
const sql=fs.readFileSync(SRC+'/'+S.file);assert.equal(h(sql),S.sha,'sha256');assert.ok(!SUPERSEDED.includes(h(sql)),'superseded file');
assert.equal(h(execGit(['show',R+':'+S.file])),S.sha,'sha256 of the git blob at R');
if(S.rb)assert.equal(h(fs.readFileSync(SRC+'/'+S.rb)),S.rbSha,'rollback sha256');
const text=sql.toString();
if(S.verify)assert.ok(/^BEGIN TRANSACTION READ ONLY;$/m.test(text)&&/^ROLLBACK;$/m.test(text)&&!/^\s*COMMIT\b/mi.test(text)&&!/\b(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|GRANT|REVOKE|TRUNCATE)\b/i.test(text.replace(/--.*$/mg,'').replace(/\$\$[\s\S]*?\$\$/g,'')),'verify framing (read-only transaction; no statement outside the DO block)');
else assert.ok(/^BEGIN;$/m.test(text)&&/^COMMIT;$/m.test(text)&&/^SET LOCAL lock_timeout = '5s';$/m.test(text),'framing');
const at=new Date().toISOString();const save=o=>fs.writeFileSync(out,JSON.stringify(o,null,2)+'\n');
save({step,at,state:'started',file:S.file,sha256:S.sha,rollbackSha256:S.rbSha||null});
const values=env();const dir=SRC+'/'+S.file.split('/').slice(0,-1).join('/'),base=S.file.split('/').at(-1);
const r=spawnSync('docker',['run','--rm','--network','host','-e','DBURL','-v',dir+':/sql:ro','postgres:17','sh','-c','psql "$DBURL" -X -v ON_ERROR_STOP=1 -f /sql/'+base],{env:{...process.env,DBURL:values.DATABASE_URL},encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024});
let log=(r.stdout||'')+(r.stderr||'');for(const v of Object.values(values).filter(x=>x.length>12))log=log.split(v).join('[redacted]');log=log.replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted connection]');
fs.writeFileSync(P('apply/apply-'+step+'.log'),log,{mode:0o600});
const ended=new RegExp('^'+S.end+'$','m').test(log);const errors=(log.match(/ERROR:.*$/mg)||[]);
const notices=S.notices?S.notices.map(n=>({notice:n,present:log.includes(n)})):undefined;
const allNotices=(log.match(/NOTICE:.*$/mg)||[]);const warnings=(log.match(/WARNING:.*$/mg)||[]);
const ok=r.status===0&&ended&&errors.length===0&&(!notices||notices.every(n=>n.present));
const result={step,at,completedAt:new Date().toISOString(),file:S.file,sha256:S.sha,rollbackSha256:S.rbSha||null,exit:r.status,signal:r.signal,errorCode:r.error?.code||null,ended:S.end+':'+ended,errors,notices,allNotices,warnings,ok};
save(result);console.log(JSON.stringify(result));
if(!ok){console.log(JSON.stringify({step:'STOP',reason:'migration_refused_or_failed_verification'}));process.exitCode=1;}
function execGit(a){const g=spawnSync('git',a,{cwd:'/home/iamnaym0ri/rora-ps-release22/wt',maxBuffer:16*1024*1024});assert.equal(g.status,0,'git show');return g.stdout;}
