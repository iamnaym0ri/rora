// Local exact-source and legal integrity checks; no provider or database writes.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {assertLegalArtifactIntegrity,readLegalRelease,inspectLegalRelease} from '/home/iamnaym0ri/rora-ps-release225/src/shared/legal/releaseGuard.mjs';
const src='/home/iamnaym0ri/rora-ps-release225/src';
const wt='/home/iamnaym0ri/rora-ps-release22/wt';
const base=wt+'/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application';
const R='9f9cb21075d0e6c768a476b542d782cb301e5328';
const read=p=>fs.readFileSync(src+'/'+p);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{cwd:wt,encoding:'utf8'}).trim();
const assembly=JSON.parse(read('docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-release-assembly/assembly-inputs.json'));
const manifestPath='docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-assembly/migration-manifest.json';
const manifest=JSON.parse(read(manifestPath));
const checks=[];
const check=(label,pass,details)=>checks.push({label,pass,...(details?{details}:{})});
check('exact checkout',git('rev-parse','HEAD')===R);
for(const key of ['base','server','client','ios']) {let ok=true;try{git('merge-base','--is-ancestor',assembly[key],R)}catch{ok=false}check(key+' ancestry',ok);}
check('reviewed product tree',git('rev-parse',assembly.client+'^{tree}')===assembly.combinedTree);
const approvedBase='ddfbe34e8a03efd6bb8284e139cfc19375f7c678';
check('approved addendum directly on release base',git('rev-parse',R+'^')===approvedBase);
check('working product matches approved head',git('diff','--name-only',R).split('\n').filter(Boolean).every(p=>p.startsWith('docs/reports/platform-sweep-2026-10/server/')));
const delta=git('diff','--name-only',assembly.client,approvedBase).split('\n').filter(Boolean);
check('only server documentation above product',delta.every(p=>p.startsWith('docs/reports/platform-sweep-2026-10/server/')),delta);
for(const c of assembly.components) check(c.path+' tree',git('rev-parse',approvedBase+':'+c.path)===c.object&&git('rev-parse',c.source+':'+c.path)===c.object);
for(const c of assembly.locks) check(c.path+' sha256',hash(read(c.path))===c.sha256);
check('migration manifest sha256',hash(read(manifestPath))===assembly.migrationManifestSha256);
const hashed=[];
for(const [path,expected] of [['backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.sql','49dc62b64fa67d3699821eb466f6289566598500b8bc5379b69f27751f673cf7'],['backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.rollback.sql','7c3a5dd167328303084e3df86511dadc7d8b5093a46992a67926c7ba53f0eaaa']]){check(path+' sha256',hash(read(path))===expected);hashed.push({number:41,path,sha256:hash(read(path))});}
const addendumFiles=git('diff','--name-only',approvedBase,R).split('\n').filter(Boolean);
for(const path of addendumFiles)if(fs.existsSync(src+'/'+path))check('exact approved export '+path,hash(read(path))===hash(execFileSync('git',['show',R+':'+path],{cwd:wt,maxBuffer:16*1024*1024})));
for(const m of manifest.migrations)for(const entry of [m.sql,m.rollback,m.proof,...(m.carriedProofLogs||[])])if(entry?.sha256){const actual=hash(read(entry.path));check(entry.path+' sha256',actual===entry.sha256);hashed.push({number:m.number,path:entry.path,sha256:actual});}
const guards=['rora-frontend','rora-landing','rora-waitlist'].map(p=>({path:p+'/vercel.json',enabled:JSON.parse(read(p+'/vercel.json')).git?.deploymentEnabled}));
check('three Vercel deployment guards false',guards.length===3&&guards.every(g=>g.enabled===false),guards);
const release=assertLegalArtifactIntegrity({verifySources:true});
const {catalog}=readLegalRelease();
const legal={bound:Object.keys(release.sourceBindings||{}).length,activationAllowed:release.activationAllowed,effectiveDate:release.effectiveDate,issues:inspectLegalRelease(catalog,release,{forCollection:false})};
check('357 legal bindings',legal.bound===357);
check('legal remains inactive',legal.activationAllowed===false&&legal.effectiveDate==='2026-12-02');
check('only four expected readiness issues',JSON.stringify(legal.issues)===JSON.stringify(['release_prerequisites_unresolved','terms_selection_mismatch','privacy_selection_mismatch','release_evidence_incomplete']));
const out={at:new Date().toISOString(),release:R,checks,hashed,legal,pass:checks.every(x=>x.pass)};
fs.writeFileSync(base+'/p0/source-integrity.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({pass:out.pass,checks:checks.length,failed:checks.filter(x=>!x.pass),legal}));
if(!out.pass)process.exitCode=1;
