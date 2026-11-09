// Release 2.2.8 exact-source and legal integrity checks. Local git/file reads only; no provider or database access.
// Retarget of release-2-2-7-application/tools/source-integrity.mjs (sha256 75d1a5f8…, at 6fccd605) for R2.2.8 = dd94c0f1
// (product 2537407b, release-source #2325, manifest revision 4). Changes: R, the input chain of proposal section 1, the
// trees of section 1 "Trees" / assembly-inputs.json, the 48/49/50 forward/verify/rollback hashes of section 5 and
// migration-hashes.txt. 2.2.7's worker hash checks become "embed-worker tree = live" (no worker deploy). Checks are never
// weakened: each 2.2.7 check has a 2.2.8 counterpart.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {assertLegalArtifactIntegrity,readLegalRelease,inspectLegalRelease} from '/home/iamnaym0ri/rora-ps-release228/src/shared/legal/releaseGuard.mjs';
const src='/home/iamnaym0ri/rora-ps-release228/src';
const wt='/home/iamnaym0ri/rora-ps-release22/wt';
const base=wt+'/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-8-application';
const R='dd94c0f1dc834523c0decbea4075178ecac20318';
const C={live:'1813399ec330a78223034c69073ac228effcea32',product:'2537407b8d0573a6d02376ddb93d2c96f0bdfb76',
 server:'1d87fca820350e6139d3f0ea96f25d1ffcab1e48',server778:'e76f4696a30adc56173ca382cba89ae12d34dee7',server1:'7aff4fd2d266b57e9ccf953d9ac18d20fe514174',
 androidFold:'b18d4d5e005403c67dade7a522470d5b98f129bf',merge:'ef83b7cad45c6f2c4220c6bd21aa9478545f00d6',ios:'2d4721aaaa56fd947dd87da5f6c5c4cc36a46224'};
const NOT_RELEASES=[C.server,C.server778,C.server1,C.androidFold,C.merge,C.product];
const read=p=>fs.readFileSync(src+'/'+p);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{cwd:wt,encoding:'utf8',maxBuffer:64*1024*1024}).trim();
const names=(...a)=>git('diff','--name-only',...a).split('\n').filter(Boolean);
const tree=(c,p)=>{try{return git('rev-parse',c+':'+p)}catch{return null}};
const checks=[];
const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const anc=(a,b)=>{try{git('merge-base','--is-ancestor',a,b);return true}catch{return false}};
const SERVER_DOCS='docs/reports/platform-sweep-2026-10/server/';
const inputs=JSON.parse(read(SERVER_DOCS+'evidence/release-2-2-8-assembly/assembly-inputs.json'));
// Commit identity and chain
check('exact checkout HEAD = R',git('rev-parse','HEAD')===R);
check('working tree has no tracked changes',names('HEAD').length===0);
check('R^ = product 2537407b',git('rev-parse',R+'^')===C.product);
check('R has one parent',git('rev-list','--parents','-n','1',R).split(' ').length===2);
check('assembly-inputs.json names product 2537407b',inputs.product===C.product&&inputs.inputs.client_source_final===C.product&&inputs.inputs.server_source_final===C.server&&inputs.inputs['live_R2.2.7_prod_pin']===C.live);
for(const k of ['live','server','server778','server1','androidFold','merge','product']) check(k+' '+C[k].slice(0,8)+' is ancestor of R',anc(C[k],R));
check('live 1813399e fast-forwards to R (prod-pin move is a fast-forward)',anc(C.live,R));
check('iOS ios/platform-sweep head 2d4721aa fetched (informational ancestry)',git('rev-parse',C.ios+'^{commit}')===C.ios,{iosIsAncestor:anc(C.ios,R)});
const docsDelta=names(C.product,R);
check('R is docs-only over product 2537407b (server docs)',docsDelta.length>0&&docsDelta.every(p=>p.startsWith(SERVER_DOCS)),{files:docsDelta});
// Changed paths live -> product outside docs = assembly-inputs.json exactly
{const d=names(C.live,C.product).filter(p=>!p.startsWith('docs/'));
 check('changed paths live -> product outside docs = assembly-inputs.json list',JSON.stringify(d.slice().sort())===JSON.stringify(inputs.changed_paths_R_to_product_outside_docs.slice().sort()),{count:d.length});
 check('no embed-worker, portal, native, lockfile or infra path among them',!d.some(p=>/^(embed-worker|rora-admin-portal|backend-logic\/priv-portal-dist|rora-frontend\/ios|rora-frontend\/android|infra|supabase|scripts)\//.test(p)||/package-lock\.json$|requirements\.txt$/.test(p)));}
// Component trees (proposal section 1 "Trees")
for(const p of ['backend-logic','shared','infra','scripts','.github']) check(p+' tree = server-source 1d87fca8',tree(R,p)!==null&&tree(R,p)===tree(C.server,p),{tree:tree(R,p)});
check('server docs of the product = 1d87fca8',tree(C.product,SERVER_DOCS.slice(0,-1))===tree(C.server,SERVER_DOCS.slice(0,-1)));
check('rora-frontend tree = android b18d4d5e',tree(R,'rora-frontend')!==null&&tree(R,'rora-frontend')===tree(C.androidFold,'rora-frontend'),{tree:tree(R,'rora-frontend')});
for(const p of ['embed-worker','rora-admin-portal','backend-logic/priv-portal-dist','rora-frontend/ios','rora-frontend/android','supabase','infra','scripts']) check(p+' tree = live 1813399e',tree(R,p)!==null&&tree(R,p)===tree(C.live,p),{tree:tree(R,p)});
check('rora-frontend/ios tree = ios/platform-sweep 2d4721aa',tree(R,'rora-frontend/ios')===tree(C.ios,'rora-frontend/ios'));
for(const [k,v] of Object.entries(inputs.trees)) check('assembly-inputs.json trees: '+k,v===true);
for(const [k,v] of Object.entries(inputs.ancestry)) check('assembly-inputs.json ancestry: '+k,v===true);
// Locks and worker requirements equal live
for(const p of ['package-lock.json','rora-frontend/package-lock.json','backend-logic/package-lock.json','rora-admin-portal/package-lock.json','embed-worker/requirements.txt']) check(p+' = live',tree(R,p)!==null&&tree(R,p)===tree(C.live,p)&&inputs.lockfiles_equal_R[p]===true,{blob:tree(R,p)});
// Portal dist (unchanged from live; same values as the 2.2.6 and 2.2.7 checks)
check('priv-portal-dist and rora-admin-portal = live (no diff)',names(C.live,R,'--','backend-logic/priv-portal-dist','rora-admin-portal').length===0);
const dist={'assets/index-YnVuOEgf.js':'0d401a05e4ba6b2b751659d6e0f85041169322dc428c35f577058b7b89f7b491','assets/index-CcOtrPp8.css':'16fb74f33a3ae710e4276c73bf6030b277ca313e0e80b1f5522314a72d9de43d','index.html':'a282916ea13d41fd0c989bb61651f1b1d4fed6b761655e3e04e8b873cbb9ef82'};
for(const [p,h] of Object.entries(dist)) check('priv-portal-dist/'+p+' sha256',hash(read('backend-logic/priv-portal-dist/'+p))===h);
check('index.html references index-YnVuOEgf.js',read('backend-logic/priv-portal-dist/index.html').toString().includes('index-YnVuOEgf.js'));
// Migrations (proposal section 5 = migration-hashes.txt)
const sql='backend-logic/scripts/sql/';
const files=[[48,'forward','PLATFORM_SWEEP_2026-11-09_48_post_like_functions.sql','160c9db4efa09a10f468da14d48539467e7769b98efd68f315df1d40e6c0024d'],
 [48,'verify','PLATFORM_SWEEP_2026-11-09_48_post_like_functions.verify.sql','631042d063436726f98d6815b5642c0161fde77cd49ea4f2ce5c59a1a43c7723'],
 [48,'rollback','PLATFORM_SWEEP_2026-11-09_48_post_like_functions.rollback.sql','d4b9b2aac871aed44f39e1816a473c71c875b515f99c925273ddfaa01df63af9'],
 [50,'forward','PLATFORM_SWEEP_2026-11-09_50_seed_promotion_with_likes.sql','2fc27f177f46f23db74120452891bee79c1ac1b3a55116da10739dd0d78a4617'],
 [50,'verify','PLATFORM_SWEEP_2026-11-09_50_seed_promotion_with_likes.verify.sql','41a659bf5b641188c01b188e035992e04142e3e97f000b4e268d21c1066ac7ef'],
 [50,'rollback','PLATFORM_SWEEP_2026-11-09_50_seed_promotion_with_likes.rollback.sql','e52888e4a787c98985da21d21032eafca085980c45d593aa32227606c74deb78'],
 [49,'forward','PLATFORM_SWEEP_2026-11-09_49_seed_like_carryover.sql','54af962f9eda01398645c39e717acd4d0bd2fdda7c9c55d7755110025e8eec45'],
 [49,'verify','PLATFORM_SWEEP_2026-11-09_49_seed_like_carryover.verify.sql','fd4d6b838c83532bc86b669d344ef5fa91fc89dafaba05bd2e4556cc63353246'],
 [49,'rollback','PLATFORM_SWEEP_2026-11-09_49_seed_like_carryover.rollback.sql','ceebb012462c7d91eb470e734ecca239ee2b65595de8bd7158c7858d5900b197']];
const hashed=[];
const mh=Object.fromEntries(read(SERVER_DOCS+'evidence/release-2-2-8-assembly/migration-hashes.txt').toString().trim().split('\n').map(l=>l.trim().split(/\s+/)).map(([h,p])=>[p,h]));
for(const [n,kind,f,h] of files){const p=sql+f;const a=hash(read(p));const g=hash(execFileSync('git',['show',R+':'+p],{cwd:wt,maxBuffer:16*1024*1024}));check(`${n} ${kind} ${f} sha256 (export, git and migration-hashes.txt)`,a===h&&g===h&&mh[p]===h);hashed.push({number:n,kind,path:p,sha256:a});}
check('migration-hashes.txt lists exactly these 9 files',Object.keys(mh).length===9);
check('exactly 9 PLATFORM_SWEEP_2026-11-09 files in sql/',git('ls-tree','--name-only',R,sql).split('\n').filter(x=>x.includes('PLATFORM_SWEEP_2026-11-09')).length===9);
check('no migration numbered above 50',!git('ls-tree','--name-only',R,sql).split('\n').some(x=>/PLATFORM_SWEEP_\d{4}-\d\d-\d\d_(5[1-9]|[6-9]\d)_/.test(x)));
check('the 46/47 files are unchanged from live',names(C.live,R,'--',sql+'PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once.sql',sql+'PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read.sql').length===0);
// Vercel guards
const guards=['rora-frontend','rora-landing','rora-waitlist'].map(p=>({path:p+'/vercel.json',enabled:JSON.parse(read(p+'/vercel.json')).git?.deploymentEnabled}));
check('three Vercel deployment guards false',guards.length===3&&guards.every(g=>g.enabled===false),guards);
// Reviewed inputs are not releases
check('R is none of the reviewed inputs (7aff4fd2, e76f4696, 1d87fca8, b18d4d5e, ef83b7ca, 2537407b)',!NOT_RELEASES.includes(R));
// Legal
const release=assertLegalArtifactIntegrity({verifySources:true});
const {catalog}=readLegalRelease();
const legal={bound:Object.keys(release.sourceBindings||{}).length,activationAllowed:release.activationAllowed,effectiveDate:release.effectiveDate,reviewedFinalDocuments:release.requirements?.reviewedFinalDocuments,issues:inspectLegalRelease(catalog,release,{forCollection:false})};
{const a=JSON.parse(git('show',C.live+':shared/legal/release.json')),b=release;
 const changed=[...new Set([...Object.keys(a.sourceBindings||{}),...Object.keys(b.sourceBindings||{})])].filter(k=>a.sourceBindings?.[k]!==b.sourceBindings?.[k]);
 const strip=o=>({...o,sourceBindings:undefined});
 check('release.json since live: only source bindings of changed paths changed, nothing else',changed.length>0&&changed.every(k=>inputs.changed_paths_R_to_product_outside_docs.includes(k)&&k in b.sourceBindings)&&JSON.stringify(strip(a))===JSON.stringify(strip(b)),{changed});}
check('assertLegalArtifactIntegrity passes (verifySources)',true);
check('357 legal bindings',legal.bound===357&&inputs.legal.bindings===357);
check('legal remains inactive, effective 2026-12-02',legal.activationAllowed===false&&inputs.legal.activationAllowed===false&&legal.effectiveDate==='2026-12-02');
check('reviewedFinalDocuments true',legal.reviewedFinalDocuments===true);
check('only four expected readiness issues',JSON.stringify(legal.issues)===JSON.stringify(['release_prerequisites_unresolved','terms_selection_mismatch','privacy_selection_mismatch','release_evidence_incomplete']),legal.issues);
const out={at:new Date().toISOString(),release:R,commits:C,checks,hashed,legal,pass:checks.every(x=>x.pass)};
fs.mkdirSync(base+'/p0',{recursive:true});
fs.writeFileSync(base+'/p0/source-integrity.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({pass:out.pass,checks:checks.length,failed:checks.filter(x=>!x.pass),legal}));
if(!out.pass)process.exitCode=1;
