// Release 2.2.13 exact-source and legal integrity checks. Local git/file reads only; no provider or database access.
// Retarget of release-2-2-9-application/tools/source-integrity.mjs (243de6b0…) for R2.2.13 = c1e0562f (server-source
// 17f1aea1 + the owner-confirmed r11 flag commit a1a7fe9e + one docs commit; release-source #2382, manifest revision 4).
// Changes: R and its chain (proposal "Assembly" and section 0), the delta over live 4b679c6d (proposal section 1 =
// assembly-inputs.json changedVsLiveOutsideDocs), the L11 file and its rollback, the r11 catalog document, and the legal
// flag reviewedFinalDocuments=true. Every 2.2.9 check that applies keeps a counterpart.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {assertLegalArtifactIntegrity,readLegalRelease,inspectLegalRelease} from '/home/iamnaym0ri/rora-ps-release2213/src/shared/legal/releaseGuard.mjs';
const src='/home/iamnaym0ri/rora-ps-release2213/src';
const wt='/home/iamnaym0ri/rora-ps-release22/wt';
const base=wt+'/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-13-application';
const R='c1e0562f607591bb36cc0bd63363f01a8894f86e';
const C={live:'4b679c6d2d87ff67f0890fc0ebfed2393c2fe747',flag:'a1a7fe9e68e4b9a29563ea9fab1d19a6acf13370',server:'17f1aea16cd4dfcb7eca9b00d20f5b6139bd3dbc',
 candidate:'b2c2bd95bce1ae3a76b5e4a0fef67649bf3c112e',d782:'4322fbc4',r11:'ca52807d16dd0fc2e294c2b443a4675d415a5523',ncmec:'4eed3a5fca6aced1cedeb9d91324f7053853d2c6',calls:'f5b4c195afc0db3b2cf9ce757cca710ed30e6662'};
const read=p=>fs.readFileSync(src+'/'+p);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{cwd:wt,encoding:'utf8',maxBuffer:64*1024*1024}).trim();
const names=(...a)=>git('diff','--name-only',...a).split('\n').filter(Boolean);
const tree=(c,p)=>{try{return git('rev-parse',c+':'+p)}catch{return null}};
const checks=[];const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const anc=(a,b)=>{try{git('merge-base','--is-ancestor',a,b);return true}catch{return false}};
const DOCS='docs/reports/platform-sweep-2026-10/server/';
const inputs=JSON.parse(read(DOCS+'evidence/release-2-2-13-assembly/assembly-inputs.json'));
check('exact checkout HEAD = R',git('rev-parse','HEAD')===R);
check('working tree has no tracked changes',names('HEAD').length===0);
check('R^ = the r11 flag commit a1a7fe9e, whose parent is server-source 17f1aea1',git('rev-parse',R+'^')===C.flag&&git('rev-parse',C.flag+'^')===C.server);
check('assembly-inputs.json names live, server-source, flag commit and candidate',inputs.live===C.live&&inputs.reviewedServerSource===C.server&&inputs.releaseCandidateCommitBeforeDocs===C.flag&&inputs.candidate===C.candidate);
for(const k of ['live','server','candidate','d782','r11','ncmec','calls']) check(k+' '+C[k].slice(0,8)+' is ancestor of R',anc(C[k],R));
{const d=names(C.flag,R);check('R is docs-only over a1a7fe9e (server docs)',d.length>0&&d.every(p=>p.startsWith(DOCS)),{files:d});}
{const d=names(C.server,C.flag).filter(p=>!p.startsWith('docs/'));check('a1a7fe9e over 17f1aea1 outside docs = release.json and legalR11Correction.test.mjs only (= changedVsReviewedSourceOutsideDocs)',JSON.stringify(d.sort())===JSON.stringify(inputs.changedVsReviewedSourceOutsideDocs.slice().sort()),d);}
{const a=JSON.parse(git('show',C.server+':shared/legal/release.json')),b=JSON.parse(git('show',C.flag+':shared/legal/release.json'));
 const ka=JSON.stringify({...a,requirements:{...a.requirements,reviewedFinalDocuments:null}}),kb=JSON.stringify({...b,requirements:{...b.requirements,reviewedFinalDocuments:null}});
 check('the flag commit changes release.json only in reviewedFinalDocuments (false -> true)',ka===kb&&a.requirements?.reviewedFinalDocuments!==true&&b.requirements?.reviewedFinalDocuments===true);}
const code=names(C.live,R).filter(p=>!p.startsWith('docs/'));
check('R vs live 4b679c6d outside docs = assembly-inputs.json changedVsLiveOutsideDocs (proposal section 1)',JSON.stringify(code.slice().sort())===JSON.stringify(inputs.changedVsLiveOutsideDocs.slice().sort()),{count:code.length});
check('every changed path is in a proposal section 1 area (reporter, test-run script, backend tests, rora-frontend src/tests/android/ios, shared/legal catalog/release)',code.every(p=>p==='backend-logic/mediaArch/knownContent/reporters/ncmecCyberTipline.js'||p==='backend-logic/scripts/ncmecTestRun.mjs'||/^backend-logic\/tests\//.test(p)||/^rora-frontend\/(src|tests|android|ios)\//.test(p)||p==='shared/legal/catalog.json'||p==='shared/legal/release.json'));
check('no SQL migration and no supabase change',names(C.live,R,'--','backend-logic/scripts/sql','supabase').length===0&&!code.some(p=>/\.sql$/.test(p)));
for(const p of ['embed-worker','rora-admin-portal','backend-logic/priv-portal-dist','infra','scripts','.github','supabase','backend-logic/scripts/sql']) check(p+' tree = live 4b679c6d',tree(R,p)!==null&&tree(R,p)===tree(C.live,p));
for(const p of ['rora-frontend/ios','rora-frontend/android']) check(p+' tree = candidate b2c2bd95',tree(R,p)===tree(C.candidate,p));
{const d=names(C.candidate,R,'--','rora-frontend');check('rora-frontend = candidate b2c2bd95 except the UpcomingPolicy.test.mjs r11 pin',JSON.stringify(d)===JSON.stringify(['rora-frontend/src/pages/legal/UpcomingPolicy.test.mjs']),d);}
for(const p of ['package-lock.json','rora-frontend/package-lock.json','backend-logic/package-lock.json','rora-admin-portal/package-lock.json','embed-worker/requirements.txt']) check(p+' = live',tree(R,p)!==null&&tree(R,p)===tree(C.live,p)&&inputs.lockfilesEqualLive[p]===true);
const dist={'assets/index-YnVuOEgf.js':'0d401a05e4ba6b2b751659d6e0f85041169322dc428c35f577058b7b89f7b491','assets/index-CcOtrPp8.css':'16fb74f33a3ae710e4276c73bf6030b277ca313e0e80b1f5522314a72d9de43d','index.html':'a282916ea13d41fd0c989bb61651f1b1d4fed6b761655e3e04e8b873cbb9ef82'};
for(const [p,h] of Object.entries(dist)) check('priv-portal-dist/'+p+' sha256 (= the committed dist, unchanged)',hash(read('backend-logic/priv-portal-dist/'+p))===h);
// L11 (grant step 5)
const L11=DOCS+'release-2-2-13/legal-r11-notice.sql',L11RB=DOCS+'release-2-2-13/legal-r11-notice.rollback.sql';
const hashed=[[L11,'8087719c28f9308202440dce9667686b563b22e75ae28ad2dccf84fc129983ec'],[L11RB,'a839188515ca5d0cf25ba0e9180f651ed3f738de9c918c2cac4909efbb3cf990']].map(([p,h])=>{const a=hash(read(p)),g=hash(execFileSync('git',['show',R+':'+p],{cwd:wt,maxBuffer:16*1024*1024}));check(p.split('/').pop()+' sha256 (export and git) = the grant',a===h&&g===h);return {path:p,sha256:a};});
// Vercel guards
const guards=['rora-frontend','rora-landing','rora-waitlist'].map(p=>({path:p+'/vercel.json',enabled:JSON.parse(read(p+'/vercel.json')).git?.deploymentEnabled}));
check('three Vercel deployment guards false',guards.every(g=>g.enabled===false),guards);
// Legal
const release=assertLegalArtifactIntegrity({verifySources:true});
const {catalog}=readLegalRelease();
const legal={bound:Object.keys(release.sourceBindings||{}).length,activationAllowed:release.activationAllowed,effectiveDate:release.effectiveDate,reviewedFinalDocuments:release.requirements?.reviewedFinalDocuments,intendedSelection:release.intendedSelection??null,issues:inspectLegalRelease(catalog,release,{forCollection:false})};
check('assertLegalArtifactIntegrity passes (verifySources)',true);
check('357 legal bindings',legal.bound===357&&inputs.legal.bindings===357);
check('legal remains inactive, effective 2026-12-02',legal.activationAllowed===false&&inputs.legal.activationAllowed===false&&legal.effectiveDate==='2026-12-02');
check('reviewedFinalDocuments true (owner confirmed r11, 10 Nov)',legal.reviewedFinalDocuments===true);
check('only the four expected pre-activation issues',JSON.stringify(legal.issues)===JSON.stringify(['release_prerequisites_unresolved','terms_selection_mismatch','privacy_selection_mismatch','release_evidence_incomplete']),legal.issues);
{const doc=catalog.documents?.['privacy:2026-11-10.r11:d28d9ff3fd6170fe'];
 check('catalog: r11 privacy document present, sha256 d28d9ff3…893a, effective 2026-12-02; catalog upcoming = r10 terms + r11 privacy',doc&&doc.sha256==='d28d9ff3fd6170fed64232cb1f815f30fd63336fd36542c43134bfb331f6893a'&&doc.version==='2026-11-10.r11'&&doc.effectiveDate==='2026-12-02'&&catalog.upcoming?.terms==='terms:2026-11-07.r10:061447ce159b0e4f'&&catalog.upcoming?.privacy==='privacy:2026-11-10.r11:d28d9ff3fd6170fe');}
const out={at:new Date().toISOString(),release:R,commits:C,checks,hashed,legal,pass:checks.every(x=>x.pass)};
fs.mkdirSync(base+'/p0',{recursive:true});
fs.writeFileSync(base+'/p0/source-integrity.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({pass:out.pass,checks:checks.length,failed:checks.filter(x=>!x.pass),legal:{...legal,intendedSelection:undefined}}));
if(!out.pass)process.exitCode=1;
