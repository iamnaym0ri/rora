// Release 2.2.6 operator application (retarget of release-2-2-5-canonical-erasure-application/apply42.mjs: the same
// guarded psql method). One approved, unedited file per call, from the exact Git archive, sha256-checked (and its
// rollback's sha256), in the fixed order 43 -> 43v -> 44 -> 45 -> (after the web) L10. Never retries: a step that was
// attempted once is refused. Credentials stay in memory; the log is redacted.
//   node apply226.mjs <43|43v|44|45|L10>
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';
import {env,BASE} from './db.mjs';
const SRC='/home/iamnaym0ri/rora-ps-release226/src';
const SQL='backend-logic/scripts/sql/',L10='docs/reports/platform-sweep-2026-10/server/release-2-2-6/';
const STEPS={
 '43':{file:SQL+'PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.sql',sha:'6dbad947f60b8a40620af5e7cf33c54728221e3c614b2d26ba2320654e2406c6',rb:SQL+'PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.rollback.sql',rbSha:'fe5c5d52d92f6395cbaf37006204d02797ab20ef8333d9e2ef58e32031b40826',end:'COMMIT',after:[]},
 '43v':{file:SQL+'PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.verify.sql',sha:'fbeb077794dcad68ea3889b4b9c31d974d036cd50029ff1122f79b816c379d65',end:'ROLLBACK',after:['43'],
  notices:['NOTICE:  migration_43_verify_roles: anon,authenticated,authenticator; delete protection: present','NOTICE:  migration_43_verify_passed']},
 '44':{file:SQL+'PLATFORM_SWEEP_2026-11-07_44_ncmec_report_state.sql',sha:'dcd7c7a6ea8b9731712189aa14ff3f31777bbb5df869797c4ff43156c3efc3f1',rb:SQL+'PLATFORM_SWEEP_2026-11-07_44_ncmec_report_state.rollback.sql',rbSha:'effb65f3fa17f13bec4193bacfaa6de2d00dfbc27654ad746f31e358fccdcb26',end:'COMMIT',after:['43','43v']},
 '45':{file:SQL+'PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.sql',sha:'ea0750fee13516aacbc6763962fc672ed22a5ca912f9fae60c10584ab33404c1',rb:SQL+'PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.rollback.sql',rbSha:'8c35c5d0338bb2e44b34c044824ffdf3785d59725e6283af776a4349190fb63d',end:'COMMIT',after:['43','43v','44']},
 'L10':{file:L10+'legal-r10-notice.sql',sha:'1315ee2434df655fc42c72593917791313e549bb102b8f4ce98bb49529e94f25',rb:L10+'legal-r10-notice.rollback.sql',rbSha:'bfd6e6bc19ee794cb17060521a89ecbe353cb166f35e1cf4ec791655bb3ca7f3',end:'COMMIT',after:['43','43v','44','45']},
};
const step=process.argv[2];const S=STEPS[step];assert.ok(S,'usage: apply226.mjs <43|43v|44|45|L10>');
const P=n=>BASE+'/'+n;const J=n=>JSON.parse(fs.readFileSync(P(n),'utf8'));
const h=b=>crypto.createHash('sha256').update(b).digest('hex');
// P0 gates (fresh, this session)
assert.equal(J('p0/ci.json').ci.ok,true,'CI gate');assert.equal(J('p0/ci.json').ci.sha,'f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9');
for(const n of ['p0/source-integrity.json','p0/catalog.json','p0/restore-point.json','p0/transport-before.json'])assert.equal(J(n).pass,true,n);
// Order: every earlier step succeeded and was verified
// 43v runs right after 43's apply; its catalog/D-066 receipt (verify-43.json) follows it and gates 44.
for(const a of S.after){const r=J('apply/apply-'+a+'.json');assert.equal(r.ok,true,'earlier step '+a+' not ok');if(a!=='43v'&&step!=='43v')assert.equal(J('apply/verify-'+a+'.json').pass,true,'earlier step '+a+' not verified');}
if(step==='L10')assert.equal(J('deploy/web-verified.json').pass,true,'L10 runs after the verified web deploy');
const out=P('apply/apply-'+step+'.json');fs.mkdirSync(P('apply'),{recursive:true});
assert.ok(!fs.existsSync(out),'step '+step+' already attempted; stop for review');
const sql=fs.readFileSync(SRC+'/'+S.file);assert.equal(h(sql),S.sha,'forward sha256');
if(S.rb)assert.equal(h(fs.readFileSync(SRC+'/'+S.rb)),S.rbSha,'rollback sha256');
const text=sql.toString();assert.ok(/^BEGIN;$/m.test(text)&&new RegExp('^'+S.end+';$','m').test(text)&&/^SET LOCAL lock_timeout ?= ?'5s';/m.test(text),'framing'); // L10 writes lock_timeout='5s' (no spaces) plus a statement_timeout on the same line
const at=new Date().toISOString();const save=o=>fs.writeFileSync(out,JSON.stringify(o,null,2)+'\n');
save({step,at,state:'started',file:S.file,sha256:S.sha,rollbackSha256:S.rbSha||null});
const values=env();const dir=SRC+'/'+S.file.split('/').slice(0,-1).join('/'),base=S.file.split('/').at(-1);
const r=spawnSync('docker',['run','--rm','--network','host','-e','DBURL','-v',dir+':/sql:ro','postgres:17','sh','-c','psql "$DBURL" -X -v ON_ERROR_STOP=1 -f /sql/'+base],{env:{...process.env,DBURL:values.DATABASE_URL},encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024});
let log=(r.stdout||'')+(r.stderr||'');for(const v of Object.values(values).filter(x=>x.length>12))log=log.split(v).join('[redacted]');log=log.replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted connection]');
fs.writeFileSync(P('apply/apply-'+step+'.log'),log,{mode:0o600});
const ended=new RegExp('^'+S.end+'$','m').test(log);const errors=(log.match(/ERROR:.*$/mg)||[]);
const notices=S.notices?S.notices.map(n=>({notice:n,present:log.includes(n)})):undefined;
const ok=r.status===0&&ended&&errors.length===0&&(!notices||notices.every(n=>n.present));
const result={step,at,completedAt:new Date().toISOString(),file:S.file,sha256:S.sha,rollbackSha256:S.rbSha||null,exit:r.status,signal:r.signal,errorCode:r.error?.code||null,ended:S.end+':'+ended,errors,notices,ok};
save(result);console.log(JSON.stringify(result));
if(!ok){console.log(JSON.stringify({step:'STOP',reason:'migration_refused_or_failed_verification'}));process.exitCode=1;}
