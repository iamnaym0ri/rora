// Release 2.2.6 exact-source and legal integrity checks. Local git/file reads only; no provider or database access.
// Retargeted from release-2-2-5-application/tools/source-integrity.mjs (sha256 recorded in tool-hashes.json).
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {assertLegalArtifactIntegrity,readLegalRelease,inspectLegalRelease} from '/home/iamnaym0ri/rora-ps-release226/src/shared/legal/releaseGuard.mjs';
const src='/home/iamnaym0ri/rora-ps-release226/src';
const wt='/home/iamnaym0ri/rora-ps-release22/wt';
const base=wt+'/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-6-application';
const R='72e9a81484bae10470af3b4e66e1ee09fc643559';
const C={live:'868614a3c9e0fd38f6a840324501eeb134aa8393',server:'42eb6073803435c399c5a82dd0dc7f47a39cb5ec',client:'6e479c01b10db7c0daae4db4b29c202fe7481ef8',ios:'2578550de1b7d0d23561d3fc1eb63a6fcbf629f6',productIos:'afe55ad9be4c7da28eef8979a0b4c984bf1cf0be',legal:'16d75ba32e6afb93a96f7ee5c25c6620c4d2c9b5',dist:'18b689d18c79d1d21af2b5160ede53ffaac6a532'};
const read=p=>fs.readFileSync(src+'/'+p);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{cwd:wt,encoding:'utf8',maxBuffer:64*1024*1024}).trim();
const names=(...a)=>git('diff','--name-only',...a).split('\n').filter(Boolean);
const tree=(c,p)=>{try{return git('rev-parse',c+':'+p)}catch{return null}};
const checks=[];
const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const anc=(a,b)=>{try{git('merge-base','--is-ancestor',a,b);return true}catch{return false}};
// Commit identity and chain
check('exact checkout HEAD = R',git('rev-parse','HEAD')===R);
check('working tree has no tracked changes',names('HEAD').length===0);
for(const k of ['live','server','client']) check(k+' is ancestor of R',anc(C[k],R));
check('iOS source ancestry (informational: imported by path)',true,{iosIsAncestor:anc(C.ios,R)});
check('R^ = portal dist commit',git('rev-parse',R+'^')===C.dist);
check('dist^ = legal commit',git('rev-parse',C.dist+'^')===C.legal);
check('legal^ = iOS-by-path commit',git('rev-parse',C.legal+'^')===C.productIos);
check('iOS-by-path^ = client-source',git('rev-parse',C.productIos+'^')===C.client);
for(const c of [R,C.dist,C.legal,C.productIos]) check(c.slice(0,8)+' has one parent',git('rev-list','--parents','-n','1',c).split(' ').length===2);
const docsDelta=names(C.dist,R);
check('R is docs-only over 18b689d1',docsDelta.length>0&&docsDelta.every(p=>p.startsWith('docs/reports/platform-sweep-2026-10/server/')),{files:docsDelta.length});
const expectedProductDelta=['backend-logic/priv-portal-dist/assets/index-YnVuOEgf.js','backend-logic/priv-portal-dist/index.html','rora-frontend/ios/App/App.xcodeproj/project.pbxproj','rora-frontend/ios/App/App/Info.plist','rora-frontend/ios/App/App/RoraCallDevice.swift','rora-frontend/ios/App/App/RoraCallPolicy.swift','rora-frontend/ios/App/App/RoraMediaCaptureDelegate.swift','rora-frontend/ios/App/App/SceneDelegate.swift','rora-frontend/ios/App/Tests/CallDeviceFixtures/main.swift','shared/legal/release.json'];
const productDelta=names(C.client,C.dist);
check('client-source -> 18b689d1 delta is exactly the 10 release files',JSON.stringify(productDelta.slice().sort())===JSON.stringify(expectedProductDelta.slice().sort()),productDelta);
// Component trees
for(const p of ['rora-admin-portal','infra','.github','embed-worker']) check(p+' tree = server-source',tree(R,p)!==null&&tree(R,p)===tree(C.server,p),{tree:tree(R,p)});
check('backend-logic (except dist) = server-source',names(C.server,R,'--','backend-logic',':(exclude)backend-logic/priv-portal-dist').length===0);
const sharedDelta=names(C.server,R,'--','shared');
check('shared differs from server-source only in release.json',JSON.stringify(sharedDelta)===JSON.stringify(['shared/legal/release.json']),sharedDelta);
{const a=JSON.parse(git('show',C.server+':shared/legal/release.json')),b=JSON.parse(git('show',R+':shared/legal/release.json'));
 const before=a.requirements?.reviewedFinalDocuments,after=b.requirements?.reviewedFinalDocuments;a.requirements.reviewedFinalDocuments=after;
 check('release.json: only reviewedFinalDocuments false -> true',before===false&&after===true&&JSON.stringify(a)===JSON.stringify(b),{before,after});}
check('rora-frontend (except ios) = client-source',names(C.client,R,'--','rora-frontend',':(exclude)rora-frontend/ios').length===0);
check('rora-frontend/android = client-source',tree(R,'rora-frontend/android')===tree(C.client,'rora-frontend/android'));
check('rora-frontend/ios = iOS source exactly',tree(R,'rora-frontend/ios')!==null&&tree(R,'rora-frontend/ios')===tree(C.ios,'rora-frontend/ios'),{tree:tree(R,'rora-frontend/ios')});
for(const p of ['scripts','rora-landing','rora-waitlist']) check(p+' tree = server-source',tree(R,p)===tree(C.server,p));
check('embed-worker tree = live (worker not redeployed)',tree(R,'embed-worker')===tree(C.live,'embed-worker'));
// Locks equal live
for(const p of ['rora-frontend/package-lock.json','backend-logic/package-lock.json','rora-admin-portal/package-lock.json']) check(p+' = live',tree(R,p)===tree(C.live,p),{blob:tree(R,p)});
// Portal dist
const dist={'assets/index-YnVuOEgf.js':'0d401a05e4ba6b2b751659d6e0f85041169322dc428c35f577058b7b89f7b491','assets/index-CcOtrPp8.css':'16fb74f33a3ae710e4276c73bf6030b277ca313e0e80b1f5522314a72d9de43d','index.html':'a282916ea13d41fd0c989bb61651f1b1d4fed6b761655e3e04e8b873cbb9ef82'};
for(const [p,h] of Object.entries(dist)) check('priv-portal-dist/'+p+' sha256',hash(read('backend-logic/priv-portal-dist/'+p))===h);
check('index.html references index-YnVuOEgf.js',read('backend-logic/priv-portal-dist/index.html').toString().includes('index-YnVuOEgf.js'));
// Migrations and L10
const sql='backend-logic/scripts/sql/';
const files=[[43,'forward',sql+'PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.sql','6dbad947f60b8a40620af5e7cf33c54728221e3c614b2d26ba2320654e2406c6'],
 [43,'verify',sql+'PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.verify.sql','babab905d24cd7188155d6cb449707447fee6220ed92e55baa4d4c55823be784'],
 [43,'rollback',sql+'PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.rollback.sql','cba3dd0e091955228e07c012c38af498c0d0bd9627053e3111592f9df606470e'],
 [44,'forward',sql+'PLATFORM_SWEEP_2026-11-07_44_ncmec_report_state.sql','dcd7c7a6ea8b9731712189aa14ff3f31777bbb5df869797c4ff43156c3efc3f1'],
 [44,'rollback',sql+'PLATFORM_SWEEP_2026-11-07_44_ncmec_report_state.rollback.sql','effb65f3fa17f13bec4193bacfaa6de2d00dfbc27654ad746f31e358fccdcb26'],
 [45,'forward',sql+'PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.sql','ea0750fee13516aacbc6763962fc672ed22a5ca912f9fae60c10584ab33404c1'],
 [45,'rollback',sql+'PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.rollback.sql','8c35c5d0338bb2e44b34c044824ffdf3785d59725e6283af776a4349190fb63d'],
 ['L10','forward','docs/reports/platform-sweep-2026-10/server/release-2-2-6/legal-r10-notice.sql','1315ee2434df655fc42c72593917791313e549bb102b8f4ce98bb49529e94f25'],
 ['L10','rollback','docs/reports/platform-sweep-2026-10/server/release-2-2-6/legal-r10-notice.rollback.sql','bfd6e6bc19ee794cb17060521a89ecbe353cb166f35e1cf4ec791655bb3ca7f3']];
const hashed=[];
for(const [n,kind,p,h] of files){const a=hash(read(p));const g=hash(execFileSync('git',['show',R+':'+p],{cwd:wt,maxBuffer:16*1024*1024}));check(`${n} ${kind} sha256 (export and git)`,a===h&&g===h);hashed.push({number:n,kind,path:p,sha256:a});}
check('no other 2026-11-07 migration files',git('ls-tree','--name-only',R,sql).split('\n').filter(x=>x.includes('PLATFORM_SWEEP_2026-11-07')).length===7);
check('no migration numbered above 45',!git('ls-tree','--name-only',R,sql).split('\n').some(x=>/PLATFORM_SWEEP_\d{4}-\d\d-\d\d_(4[6-9]|[5-9]\d)_/.test(x)));
// Vercel guards
const guards=['rora-frontend','rora-landing','rora-waitlist'].map(p=>({path:p+'/vercel.json',enabled:JSON.parse(read(p+'/vercel.json')).git?.deploymentEnabled}));
check('three Vercel deployment guards false',guards.length===3&&guards.every(g=>g.enabled===false),guards);
// Legal
const release=assertLegalArtifactIntegrity({verifySources:true});
const {catalog}=readLegalRelease();
const legal={bound:Object.keys(release.sourceBindings||{}).length,activationAllowed:release.activationAllowed,effectiveDate:release.effectiveDate,reviewedFinalDocuments:release.requirements?.reviewedFinalDocuments,issues:inspectLegalRelease(catalog,release,{forCollection:false})};
check('assertLegalArtifactIntegrity passes',true);
check('357 legal bindings',legal.bound===357);
check('legal remains inactive, effective 2026-12-02',legal.activationAllowed===false&&legal.effectiveDate==='2026-12-02');
check('reviewedFinalDocuments true',legal.reviewedFinalDocuments===true);
check('only four expected readiness issues',JSON.stringify(legal.issues)===JSON.stringify(['release_prerequisites_unresolved','terms_selection_mismatch','privacy_selection_mismatch','release_evidence_incomplete']),legal.issues);
const out={at:new Date().toISOString(),release:R,commits:C,checks,hashed,legal,pass:checks.every(x=>x.pass)};
fs.mkdirSync(base+'/p0',{recursive:true});
fs.writeFileSync(base+'/p0/source-integrity.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({pass:out.pass,checks:checks.length,failed:checks.filter(x=>!x.pass),legal}));
if(!out.pass)process.exitCode=1;
