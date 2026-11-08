// Release 2.2.7 exact-source and legal integrity checks. Local git/file reads only; no provider or database access.
// Retarget of release-2-2-6-application/tools/source-integrity.mjs (sha256 24d6563b…) for R2.2.7 = 1813399e (product
// 7aa8fb40, release-source #2291, manifest revision 4). Changes: R, the input chain of proposal section 1, the trees of
// section 1 "Trees", the 46/47 forward/verify/rollback hashes of section 5 and the worker hashes of
// release-2-2-7-assembly/migration-hashes.txt. Checks are never weakened: each 2.2.6 check has a 2.2.7 counterpart.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {assertLegalArtifactIntegrity,readLegalRelease,inspectLegalRelease} from '/home/iamnaym0ri/rora-ps-release227/src/shared/legal/releaseGuard.mjs';
const src='/home/iamnaym0ri/rora-ps-release227/src';
const wt='/home/iamnaym0ri/rora-ps-release22/wt';
const base=wt+'/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-7-application';
const R='1813399ec330a78223034c69073ac228effcea32';
const C={live:'f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9',product:'7aa8fb40e61fa75cc2f15a431712762befeb0f30',first:'54b3f2682b84de02ed75f6e173a28b24e105e8c8',
 prev:'0265966aef150880ea7e57bd4cee3bd84b812f06',server1:'4204a891255fbe369eaf43c52a6c46fc210389a1',android:'5a0615840fdc2e9ce0605ba97aa50f62b9d56173',
 ios:'ba8ca5cab5db41c1da5a667a869930090ed8da57',productFirst:'7adcd67c56458fe8b0fc930dbcedd94287b40995',island:'4e4d2c906efcc3ad629aaf01ece095a7fb55db23',
 mapping:'2785748f25a5823d6e6cc6c8d0a0e765dd55c9a6',docs1:'4aeb6b01abd412244bbc6005b896d36ccc77afd2',r770:'8358469a9bbcf08f45221cf8a60366a81a1c4657',
 r772:'a40fa6192e36c2e03e80941b73edf30e86c68802',v1:'2548eb28b8d899a0917cda597033fc24bee7aefc'};
const SUPERSEDED_RELEASES=['54b3f2682b84de02ed75f6e173a28b24e105e8c8','0265966aef150880ea7e57bd4cee3bd84b812f06'];
const read=p=>fs.readFileSync(src+'/'+p);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{cwd:wt,encoding:'utf8',maxBuffer:64*1024*1024}).trim();
const names=(...a)=>git('diff','--name-only',...a).split('\n').filter(Boolean);
const tree=(c,p)=>{try{return git('rev-parse',c+':'+p)}catch{return null}};
const checks=[];
const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const anc=(a,b)=>{try{git('merge-base','--is-ancestor',a,b);return true}catch{return false}};
const SERVER_DOCS='docs/reports/platform-sweep-2026-10/server/';
// Commit identity and chain
check('exact checkout HEAD = R',git('rev-parse','HEAD')===R);
check('working tree has no tracked changes',names('HEAD').length===0);
check('R^ = product 7aa8fb40',git('rev-parse',R+'^')===C.product);
check('R has one parent',git('rev-list','--parents','-n','1',R).split(' ').length===2);
for(const k of ['live','first','prev','product','server1','android','productFirst','island','mapping','docs1','r770','r772','v1']) check(k+' '+C[k].slice(0,8)+' is ancestor of R',anc(C[k],R));
check('fast-forward chain 54b3f268 -> product is linear (first-parent)',git('rev-list','--first-parent','--ancestry-path',C.first+'..'+C.product).split('\n').filter(Boolean).length===git('rev-list','--ancestry-path',C.first+'..'+C.product).split('\n').filter(Boolean).length);
check('iOS source ancestry (informational: imported by path)',true,{iosIsAncestor:anc(C.ios,R)});
const docsDelta=names(C.product,R);
check('R is docs-only over product 7aa8fb40',docsDelta.length>0&&docsDelta.every(p=>p.startsWith(SERVER_DOCS)),{files:docsDelta.length});
const nonDocs=(a,b)=>names(a,b).filter(p=>!p.startsWith(SERVER_DOCS));
{const d=nonDocs(C.prev,C.product);check('since 0265966a only embed-worker changed (and server docs)',d.length>0&&d.every(p=>p.startsWith('embed-worker/')),d);}
{const d=nonDocs(C.first,C.product);
 const island=['rora-frontend/src/main/messages/notifications/IncomingCallIsland.jsx','rora-frontend/src/main/messages/notifications/incoming-call-island.css','rora-frontend/tests/fixtures/incomingCallOneLine227.browser.mjs'];
 const other=d.filter(p=>!p.startsWith('embed-worker/'));
 check('since 54b3f268 only embed-worker, the 3 island files and shared/legal/release.json changed',JSON.stringify(other.slice().sort())===JSON.stringify([...island,'shared/legal/release.json'].sort()),other);}
{const a=JSON.parse(git('show',C.first+':shared/legal/release.json')),b=JSON.parse(git('show',R+':shared/legal/release.json'));
 const changed=[...new Set([...Object.keys(a.sourceBindings||{}),...Object.keys(b.sourceBindings||{})])].filter(k=>a.sourceBindings?.[k]!==b.sourceBindings?.[k]);
 const a2={...a,sourceBindings:{...a.sourceBindings,'embed-worker/rora_embed_worker.py':b.sourceBindings['embed-worker/rora_embed_worker.py']}};
 check('release.json since 54b3f268: only the rora_embed_worker.py binding changed',JSON.stringify(changed)===JSON.stringify(['embed-worker/rora_embed_worker.py'])&&JSON.stringify(a2)===JSON.stringify(b),{changed,to:b.sourceBindings['embed-worker/rora_embed_worker.py']});}
// Component trees (proposal section 1 "Trees")
for(const p of ['backend-logic','infra','.github','scripts','rora-admin-portal','supabase','rora-frontend/ios','rora-frontend/android']) check(p+' tree = first release-source 54b3f268',tree(R,p)!==null&&tree(R,p)===tree(C.first,p),{tree:tree(R,p)});
for(const p of ['backend-logic','shared','infra','.github','scripts','rora-admin-portal','supabase','rora-frontend']) check(p+' tree = previous release-source 0265966a',tree(R,p)!==null&&tree(R,p)===tree(C.prev,p),{tree:tree(R,p)});
check('embed-worker tree differs from 0265966a (the deployed delta)',tree(R,'embed-worker')!==tree(C.prev,'embed-worker'));
check('embed-worker tree = product 7aa8fb40',tree(R,'embed-worker')===tree(C.product,'embed-worker'),{tree:tree(R,'embed-worker')});
{const want={'backend-logic':'1d02e2e24c8c3d5c8cd6183c6fda2eb6e8229e99','shared':'3669323a2e7ba9f292a8a217787bba5b0aef317e','embed-worker':'fdca2863cecf279125150b2aae9b68adbc4fe198','infra':'f4f81a22b6cf22473c495468a7701255ccfd9c0a','.github':'df12f23c2f18e500351ed2dc78a0653ee12cb762','scripts':'da2e5c608d9d4af508063c8afd51c03c7d389ce3','rora-admin-portal':'21de01d941e6cdb2e8d8971bd55ef9ce1b19522b','supabase':'6b9d0fe6616e88f8ef640f429e0ff1b6e2d04071','rora-frontend':'3ad2defc676c8a2d249bf7fb38db8326271f4831','rora-frontend/ios':'73143ac596a1883073987b950e98b67c2a9cd398','rora-frontend/android':'f401e01f654cb23d3c95353cf45c78ca41f0dbdc','rora-frontend/src':'c1b055a8603639e1587297fa731ef300d44214cc'};
 for(const [p,t] of Object.entries(want)) check(p+' tree = assembly-inputs.json',tree(R,p)===t);}
for(const p of ['infra','scripts','rora-admin-portal','supabase']) check(p+' tree = live',tree(R,p)===tree(C.live,p));
{const d=names(C.android,R,'--','rora-frontend');const want=['rora-frontend/ios/App/App/RoraCallDevice.swift','rora-frontend/src/main/messages/notifications/IncomingCallIsland.jsx','rora-frontend/src/main/messages/notifications/incoming-call-island.css','rora-frontend/tests/fixtures/incomingCallOneLine227.browser.mjs'];
 check('rora-frontend = android client-source 5a061584 except the iOS file and the 3 island files',JSON.stringify(d.slice().sort())===JSON.stringify(want.slice().sort()),d);}
check('RoraCallDevice.swift = ba8ca5ca blob e67322fa',tree(R,'rora-frontend/ios/App/App/RoraCallDevice.swift')===tree(C.ios,'rora-frontend/ios/App/App/RoraCallDevice.swift')&&tree(R,'rora-frontend/ios/App/App/RoraCallDevice.swift').startsWith('e67322fa'));
// Locks and worker requirements equal live
for(const p of ['package-lock.json','rora-frontend/package-lock.json','backend-logic/package-lock.json','rora-admin-portal/package-lock.json','embed-worker/requirements.txt']) check(p+' = live',tree(R,p)!==null&&tree(R,p)===tree(C.live,p),{blob:tree(R,p)});
// Portal dist (unchanged from live; same values as the 2.2.6 check)
check('priv-portal-dist and rora-admin-portal = live',names(C.live,R,'--','backend-logic/priv-portal-dist','rora-admin-portal').length===0);
const dist={'assets/index-YnVuOEgf.js':'0d401a05e4ba6b2b751659d6e0f85041169322dc428c35f577058b7b89f7b491','assets/index-CcOtrPp8.css':'16fb74f33a3ae710e4276c73bf6030b277ca313e0e80b1f5522314a72d9de43d','index.html':'a282916ea13d41fd0c989bb61651f1b1d4fed6b761655e3e04e8b873cbb9ef82'};
for(const [p,h] of Object.entries(dist)) check('priv-portal-dist/'+p+' sha256',hash(read('backend-logic/priv-portal-dist/'+p))===h);
check('index.html references index-YnVuOEgf.js',read('backend-logic/priv-portal-dist/index.html').toString().includes('index-YnVuOEgf.js'));
// Migrations (proposal section 5) and worker files (migration-hashes.txt)
const sql='backend-logic/scripts/sql/';
const files=[[46,'forward',sql+'PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once.sql','f68c8987b08fc5166bcf1a006b5512597ef8bc6b1713c379dddc2aad9300f089'],
 [46,'verify',sql+'PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once.verify.sql','9a900d6fa6fdb54df1cf6263feaabebe1fd4aaf137770a82f2e58fdb8b567264'],
 [46,'rollback',sql+'PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once.rollback.sql','b5a602dd15fecb7cf50f773976072cf0fff5370241c70e5e6d1a2e53dfa48216'],
 [47,'forward',sql+'PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read.sql','9ce11d0d473ccead0306766a3f074aa5e36904476290ea9da7fcd9db210a88b6'],
 [47,'verify',sql+'PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read.verify.sql','03eb24ebeee9378229ee139d8ab33dc4176f060a21740efd51c4d1946d27ff38'],
 [47,'rollback',sql+'PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read.rollback.sql','17e9b1b078c2798bb80ca9949b2e5abeb6fcfbff3aa501325f239457e50ddea6'],
 ['worker','file','embed-worker/media_policy.py','86516d17d83b99f3db6184f90aaa2cdf188deab43b00e42fa3c607085bff30ab'],
 ['worker','file','embed-worker/media_assessment.py','2e8f81ae25f043415ce5c550b7125296da3bc3b1f959cfa50aef6136a6265a0c'],
 ['worker','file','embed-worker/safety_providers.py','35141095608dbd8cb786e85aaaa27224d1233f475747d20bef5bac9ecdf746f7'],
 ['worker','file','embed-worker/media_result.py','b41864cf9cca8f09baa29c4e5d62c6a29d124c6bf253d3084dd0a2014e3cff00'],
 ['worker','file','embed-worker/rora_embed_worker.py','279a3ef63d2693c6cf22e3b02c339d39a3f8084b3bc5b0831fe0880d8d64e119']];
const hashed=[];
for(const [n,kind,p,h] of files){const a=hash(read(p));const g=hash(execFileSync('git',['show',R+':'+p],{cwd:wt,maxBuffer:16*1024*1024}));check(`${n} ${kind} ${p.split('/').pop()} sha256 (export and git)`,a===h&&g===h);hashed.push({number:n,kind,path:p,sha256:a});}
check('superseded 46 verify 95fcdf47 is not the sql/ verify',!hashed.some(x=>x.sha256.startsWith('95fcdf47')));
check('superseded 46 verify 95fcdf47 exists only as a test fixture',(()=>{const hits=git('ls-tree','-r','--name-only',R,'backend-logic').split('\n').filter(p=>p.endsWith('.sql')&&p.includes('46')).filter(p=>hash(read(p)).startsWith('95fcdf47'));return hits.length===1&&hits[0].startsWith('backend-logic/tests/fixtures/');})());
check('exactly 6 PLATFORM_SWEEP_2026-11-08 files in sql/',git('ls-tree','--name-only',R,sql).split('\n').filter(x=>x.includes('PLATFORM_SWEEP_2026-11-08')).length===6);
check('no migration numbered above 47',!git('ls-tree','--name-only',R,sql).split('\n').some(x=>/PLATFORM_SWEEP_\d{4}-\d\d-\d\d_(4[8-9]|[5-9]\d)_/.test(x)));
check('rora_embed_worker.py binding = file sha256',JSON.parse(read('shared/legal/release.json')).sourceBindings['embed-worker/rora_embed_worker.py']===hash(read('embed-worker/rora_embed_worker.py')));
// Vercel guards
const guards=['rora-frontend','rora-landing','rora-waitlist'].map(p=>({path:p+'/vercel.json',enabled:JSON.parse(read(p+'/vercel.json')).git?.deploymentEnabled}));
check('three Vercel deployment guards false',guards.length===3&&guards.every(g=>g.enabled===false),guards);
// Superseded candidates are not R
check('R is neither superseded release commit',!SUPERSEDED_RELEASES.includes(R));
// Legal
const release=assertLegalArtifactIntegrity({verifySources:true});
const {catalog}=readLegalRelease();
const legal={bound:Object.keys(release.sourceBindings||{}).length,activationAllowed:release.activationAllowed,effectiveDate:release.effectiveDate,reviewedFinalDocuments:release.requirements?.reviewedFinalDocuments,issues:inspectLegalRelease(catalog,release,{forCollection:false})};
check('assertLegalArtifactIntegrity passes (verifySources)',true);
check('357 legal bindings',legal.bound===357);
check('legal remains inactive, effective 2026-12-02',legal.activationAllowed===false&&legal.effectiveDate==='2026-12-02');
check('reviewedFinalDocuments true',legal.reviewedFinalDocuments===true);
check('only four expected readiness issues',JSON.stringify(legal.issues)===JSON.stringify(['release_prerequisites_unresolved','terms_selection_mismatch','privacy_selection_mismatch','release_evidence_incomplete']),legal.issues);
const out={at:new Date().toISOString(),release:R,commits:C,checks,hashed,legal,pass:checks.every(x=>x.pass)};
fs.mkdirSync(base+'/p0',{recursive:true});
fs.writeFileSync(base+'/p0/source-integrity.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({pass:out.pass,checks:checks.length,failed:checks.filter(x=>!x.pass),legal}));
if(!out.pass)process.exitCode=1;
