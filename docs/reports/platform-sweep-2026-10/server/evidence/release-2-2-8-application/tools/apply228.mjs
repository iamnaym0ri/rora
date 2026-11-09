// Release 2.2.8 operator application (retarget of release-2-2-7-application/tools/apply227.mjs dc6b5b3d…: the same
// guarded psql method). One approved, unedited file per call, from the exact Git archive of R2.2.8, sha256-checked
// against the export, the git blob at R and the proposal (and its rollback's sha256), in the grant's fixed order
// 48 -> 48v -> (verify228 48) -> 50 -> 50v -> (verify228 50) -> [API, web] -> 49 -> 49v -> (verify228 49).
// Never retries: a step that was attempted once is refused. Credentials stay in memory; the log is redacted.
// Changes from apply227: the steps and hashes (proposal section 5); the expected notices (48v/50v exact; 49 and 49v
// carry their counts, which are captured; psql's 'psql:<file>:<line>: ' prefix is allowed, corrected after the first
// 48v evaluation, see apply/apply-48v.pattern-miss.json); 49 is gated on the grant's step 5 (steps 1-4 passed, nothing rolled back,
// the restore point named in the receipt first).
//   node apply228.mjs <48|48v|50|50v|49|49v>
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';
import {env,BASE} from './db.mjs';
const R='dd94c0f1dc834523c0decbea4075178ecac20318',LIVE='1813399ec330a78223034c69073ac228effcea32',PRIOR='3c80867a-7a34-48ec-bb5a-b327c2c5cc7c',WEB_PRIOR='dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h';
const SRC='/home/iamnaym0ri/rora-ps-release228/src';
const RECEIPT='/home/iamnaym0ri/rora-ps-release22/wt/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-8-application.md';
const SQL='backend-logic/scripts/sql/',M48=SQL+'PLATFORM_SWEEP_2026-11-09_48_post_like_functions',M50=SQL+'PLATFORM_SWEEP_2026-11-09_50_seed_promotion_with_likes',M49=SQL+'PLATFORM_SWEEP_2026-11-09_49_seed_like_carryover';
const STEPS={
 '48':{file:M48+'.sql',sha:'160c9db4efa09a10f468da14d48539467e7769b98efd68f315df1d40e6c0024d',rb:M48+'.rollback.sql',rbSha:'d4b9b2aac871aed44f39e1816a473c71c875b515f99c925273ddfaa01df63af9',end:'COMMIT',after:[]},
 '48v':{file:M48+'.verify.sql',sha:'631042d063436726f98d6815b5642c0161fde77cd49ea4f2ce5c59a1a43c7723',end:'ROLLBACK',after:['48'],verify:true,notice:/^(?:psql:\S+ )?NOTICE:  migration_48_verify_passed$/m},
 '50':{file:M50+'.sql',sha:'2fc27f177f46f23db74120452891bee79c1ac1b3a55116da10739dd0d78a4617',rb:M50+'.rollback.sql',rbSha:'e52888e4a787c98985da21d21032eafca085980c45d593aa32227606c74deb78',end:'COMMIT',after:['48','48v']},
 '50v':{file:M50+'.verify.sql',sha:'41a659bf5b641188c01b188e035992e04142e3e97f000b4e268d21c1066ac7ef',end:'ROLLBACK',after:['48','48v','50'],verify:true,notice:/^(?:psql:\S+ )?NOTICE:  migration_50_verify_passed$/m},
 '49':{file:M49+'.sql',sha:'54af962f9eda01398645c39e717acd4d0bd2fdda7c9c55d7755110025e8eec45',rb:M49+'.rollback.sql',rbSha:'ceebb012462c7d91eb470e734ecca239ee2b65595de8bd7158c7858d5900b197',end:'COMMIT',after:['48','48v','50','50v'],notice:/^(?:psql:\S+ )?NOTICE:  migration_49 assets=(\d+) likes_inserted=(\d+)$/m},
 '49v':{file:M49+'.verify.sql',sha:'fd4d6b838c83532bc86b669d344ef5fa91fc89dafaba05bd2e4556cc63353246',end:'ROLLBACK',after:['48','48v','50','50v','49'],verify:true,notice:/^(?:psql:\S+ )?NOTICE:  migration_49_verify_passed carried_likes_with_marker=(\d+)$/m},
};
const step=process.argv[2];const S=STEPS[step];assert.ok(S,'usage: apply228.mjs <48|48v|50|50v|49|49v>');
const P=n=>BASE+'/'+n;const J=n=>JSON.parse(fs.readFileSync(P(n),'utf8'));const L=n=>fs.readFileSync(P(n),'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x));
const h=b=>crypto.createHash('sha256').update(b).digest('hex');
// P0 gates (fresh, this session)
assert.equal(J('p0/ci.json').ci.ok,true,'CI gate');assert.equal(J('p0/ci.json').ci.sha,R,'CI sha');
for(const n of ['p0/source-integrity.json','p0/catalog.json','p0/restore-point.json','p0/transport-before.json','p0/envnames.json','web/verify-before.json'])assert.equal(J(n).pass,true,n);
{const rail=J('p0/rail-before.json');assert.equal(rail.automaticApiTriggers,1,'exactly one API trigger');
 assert.ok(rail.api.active.length===1&&rail.api.active[0].id===PRIOR&&rail.api.active[0].sha===LIVE&&rail.api.active[0].status==='SUCCESS','active API is the P0 prior on live');
 const pr=J('p0/prior.json').deployment;assert.ok(pr.id===PRIOR&&pr.sha===LIVE&&pr.canRollback===true,'prior canRollback');
 const wb=J('p0/web-before.json');assert.ok(wb.project.productionTarget===WEB_PRIOR&&wb.production.sha===LIVE&&Object.values(wb.hosts).every(x=>x.deploymentId===WEB_PRIOR),'web prior on all hosts');}
{const rp=J('p0/restore-point-pre48.json');assert.equal(rp.pass,true,'pre-48 restore point');
 if(step==='48')assert.ok(Date.now()-Date.parse(rp.at)<20*60*1000,'pre-48 restore point must be read fresh (under 20 minutes) before 48');}
// Order: every earlier step succeeded; a forward step is also catalog/D-066 verified (verify228) before the next one.
for(const a of S.after){const r=J('apply/apply-'+a+'.json');assert.equal(r.ok,true,'earlier step '+a+' not ok');}
if(step==='50')assert.equal(J('apply/verify-48.json').pass,true,'48 catalog/D-066 not verified');
if(step==='49'){
 // Grant step 5: only if steps 1-4 passed and nothing was rolled back; the restore point is named in the receipt first.
 assert.equal(J('apply/verify-50.json').pass,true,'50 catalog/D-066 not verified');
 const d=L('deploy/api-deploy.jsonl').at(-1);assert.ok(d.step==='PASS'&&d.health?.deployedSha===R&&d.deployment?.sha===R,'API deploy PASS on R');
 for(const n of ['deploy/transport-after-api.json','web/verification.json','deploy/health-after-api.json'])assert.equal(J(n).pass,true,n);
 assert.equal(J('deploy/api-prior-after.json').deployment.canRollback,true,'API rollback target');
 assert.ok(!fs.existsSync(P('deploy/rollback.json')),'a rollback was recorded');
 const point=J('p0/restore-point-pre48.json').local.name;assert.ok(fs.existsSync(RECEIPT)&&fs.readFileSync(RECEIPT,'utf8').includes(point),'the receipt must name the restore point before 49');
}
const out=P('apply/apply-'+step+'.json');fs.mkdirSync(P('apply'),{recursive:true});
assert.ok(!fs.existsSync(out),'step '+step+' already attempted; stop for review');
const sql=fs.readFileSync(SRC+'/'+S.file);assert.equal(h(sql),S.sha,'sha256');
assert.equal(h(execGit(['show',R+':'+S.file])),S.sha,'sha256 of the git blob at R');
if(S.rb){assert.equal(h(fs.readFileSync(SRC+'/'+S.rb)),S.rbSha,'rollback sha256');assert.equal(h(execGit(['show',R+':'+S.rb])),S.rbSha,'rollback git blob sha256');}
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
const allNotices=(log.match(/NOTICE:.*$/mg)||[]);const warnings=(log.match(/WARNING:.*$/mg)||[]);
const m=S.notice?log.match(S.notice):null;
const mN=m?m[0].slice(m[0].indexOf('NOTICE:')):null; // psql prefixes a NOTICE with 'psql:<file>:<line>: '
const notice=S.notice?{pattern:String(S.notice),present:!!m,line:mN,last:allNotices.at(-1)??null,isLast:!!m&&allNotices.at(-1)===mN}:undefined;
const counts=step==='49'&&m?{assets:Number(m[1]),likes_inserted:Number(m[2])}:step==='49v'&&m?{carried_likes_with_marker:Number(m[1])}:undefined;
const ok=r.status===0&&ended&&errors.length===0&&(!notice||(notice.present&&notice.isLast));
const result={step,at,completedAt:new Date().toISOString(),file:S.file,sha256:S.sha,rollbackSha256:S.rbSha||null,exit:r.status,signal:r.signal,errorCode:r.error?.code||null,ended:S.end+':'+ended,errors,notice,counts,allNotices,warnings,ok};
save(result);console.log(JSON.stringify(result));
if(!ok){console.log(JSON.stringify({step:'STOP',reason:'migration_refused_or_failed_verification'}));process.exitCode=1;}
function execGit(a){const g=spawnSync('git',a,{cwd:'/home/iamnaym0ri/rora-ps-release22/wt',maxBuffer:16*1024*1024});assert.equal(g.status,0,'git show');return g.stdout;}
