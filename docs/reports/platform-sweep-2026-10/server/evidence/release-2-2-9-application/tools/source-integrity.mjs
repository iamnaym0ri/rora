// Release 2.2.9 exact-source and legal integrity checks. Local git/file reads only; no provider or database access.
// Retarget of release-2-2-8-application/tools/source-integrity.mjs (33e4ec16…) for R2.2.9 = 4b679c6d (product bd44b3e7,
// release-source #2334, manifest revision 4). Changes: R, the input chain of proposal section 0, the grant's exact
// allowed delta over live dd94c0f1 (the two service files, the tests, release.json with 2 bindings, server docs); no
// migration files in this release (none added; 48-50 unchanged).
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {assertLegalArtifactIntegrity,readLegalRelease,inspectLegalRelease} from '/home/iamnaym0ri/rora-ps-release229/src/shared/legal/releaseGuard.mjs';
const src='/home/iamnaym0ri/rora-ps-release229/src';
const wt='/home/iamnaym0ri/rora-ps-release22/wt';
const base=wt+'/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-9-application';
const R='4b679c6d2d87ff67f0890fc0ebfed2393c2fe747';
const C={live:'dd94c0f1dc834523c0decbea4075178ecac20318',product:'bd44b3e76fe75e3ae2eb1d429fcb806795952c93',client:'2537407b8d0573a6d02376ddb93d2c96f0bdfb76',prev:'1813399ec330a78223034c69073ac228effcea32'};
const read=p=>fs.readFileSync(src+'/'+p);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{cwd:wt,encoding:'utf8',maxBuffer:64*1024*1024}).trim();
const names=(...a)=>git('diff','--name-only',...a).split('\n').filter(Boolean);
const tree=(c,p)=>{try{return git('rev-parse',c+':'+p)}catch{return null}};
const checks=[];const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const anc=(a,b)=>{try{git('merge-base','--is-ancestor',a,b);return true}catch{return false}};
const SERVER_DOCS='docs/reports/platform-sweep-2026-10/server/';
const inputs=JSON.parse(read(SERVER_DOCS+'evidence/release-2-2-9-assembly/assembly-inputs.json'));
check('exact checkout HEAD = R',git('rev-parse','HEAD')===R);
check('working tree has no tracked changes',names('HEAD').length===0);
check('R^ = product bd44b3e7',git('rev-parse',R+'^')===C.product);
check('product^ = live dd94c0f1 (a direct child)',git('rev-parse',C.product+'^')===C.live);
check('R and product each have one parent',git('rev-list','--parents','-n','1',R).split(' ').length===2&&git('rev-list','--parents','-n','1',C.product).split(' ').length===2);
check('live dd94c0f1 is an ancestor of R (prod-pin fast-forwards)',anc(C.live,R));
check('assembly-inputs.json names product and live',inputs.product===C.product&&inputs.live===C.live);
const docsDelta=names(C.product,R);
check('R is docs-only over the product (server docs)',docsDelta.length>0&&docsDelta.every(p=>p.startsWith(SERVER_DOCS)),{files:docsDelta});
const ALLOWED=['backend-logic/verseArch/verseService.js','backend-logic/verseArch/verseModel.js','shared/legal/release.json'];
const delta=names(C.live,R),code=delta.filter(p=>!p.startsWith(SERVER_DOCS));
check('R differs from live only in the two service files, tests, release.json and server docs (grant step 1)',code.every(p=>ALLOWED.includes(p)||/^backend-logic\/tests\//.test(p))&&ALLOWED.every(p=>code.includes(p)),{code});
check('the code delta = assembly-inputs.json changedVsLiveOutsideDocs',JSON.stringify(code.slice().sort())===JSON.stringify(inputs.changedVsLiveOutsideDocs.slice().sort()));
for(const p of ['rora-frontend','embed-worker','rora-admin-portal','backend-logic/priv-portal-dist','rora-frontend/ios','rora-frontend/android','infra','scripts','.github','supabase','backend-logic/scripts/sql']) check(p+' tree = live dd94c0f1',tree(R,p)!==null&&tree(R,p)===tree(C.live,p));
check('rora-frontend = android client-source 2537407b',tree(R,'rora-frontend')===tree(C.client,'rora-frontend'));
for(const p of ['package-lock.json','rora-frontend/package-lock.json','backend-logic/package-lock.json','rora-admin-portal/package-lock.json','embed-worker/requirements.txt']) check(p+' = live',tree(R,p)!==null&&tree(R,p)===tree(C.live,p)&&inputs.lockfilesEqualLive[p]===true);
const dist={'assets/index-YnVuOEgf.js':'0d401a05e4ba6b2b751659d6e0f85041169322dc428c35f577058b7b89f7b491','assets/index-CcOtrPp8.css':'16fb74f33a3ae710e4276c73bf6030b277ca313e0e80b1f5522314a72d9de43d','index.html':'a282916ea13d41fd0c989bb61651f1b1d4fed6b761655e3e04e8b873cbb9ef82'};
for(const [p,h] of Object.entries(dist)) check('priv-portal-dist/'+p+' sha256 (= the committed dist, unchanged)',hash(read('backend-logic/priv-portal-dist/'+p))===h);
check('no SQL file added or changed',names(C.live,R,'--','backend-logic/scripts/sql','supabase').length===0);
const guards=['rora-frontend','rora-landing','rora-waitlist'].map(p=>({path:p+'/vercel.json',enabled:JSON.parse(read(p+'/vercel.json')).git?.deploymentEnabled}));
check('three Vercel deployment guards false',guards.every(g=>g.enabled===false),guards);
const release=assertLegalArtifactIntegrity({verifySources:true});
const {catalog}=readLegalRelease();
const legal={bound:Object.keys(release.sourceBindings||{}).length,activationAllowed:release.activationAllowed,effectiveDate:release.effectiveDate,issues:inspectLegalRelease(catalog,release,{forCollection:false})};
{const a=JSON.parse(git('show',C.live+':shared/legal/release.json')),b=release;
 const changed=[...new Set([...Object.keys(a.sourceBindings||{}),...Object.keys(b.sourceBindings||{})])].filter(k=>a.sourceBindings?.[k]!==b.sourceBindings?.[k]);
 const strip=o=>({...o,sourceBindings:undefined});
 check('release.json since live: exactly 2 bindings changed (verseService.js, verseModel.js), nothing else',JSON.stringify(changed.slice().sort())===JSON.stringify(['backend-logic/verseArch/verseModel.js','backend-logic/verseArch/verseService.js'])&&JSON.stringify(strip(a))===JSON.stringify(strip(b)),{changed});
 for(const k of changed) check('binding '+k+' = file sha256',b.sourceBindings[k]===hash(read(k)));}
check('assertLegalArtifactIntegrity passes (verifySources)',true);
check('357 legal bindings',legal.bound===357&&inputs.legal.bindings===357);
check('legal remains inactive, effective 2026-12-02',legal.activationAllowed===false&&inputs.legal.activationAllowed===false&&legal.effectiveDate==='2026-12-02');
check('only four expected readiness issues',JSON.stringify(legal.issues)===JSON.stringify(['release_prerequisites_unresolved','terms_selection_mismatch','privacy_selection_mismatch','release_evidence_incomplete']),legal.issues);
const out={at:new Date().toISOString(),release:R,commits:C,checks,legal,pass:checks.every(x=>x.pass)};
fs.mkdirSync(base+'/p0',{recursive:true});
fs.writeFileSync(base+'/p0/source-integrity.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({pass:out.pass,checks:checks.length,failed:checks.filter(x=>!x.pass),legal}));
if(!out.pass)process.exitCode=1;
