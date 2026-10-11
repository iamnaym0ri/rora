// Documentation-only metadata. Never builds, installs, contacts the API or changes refs.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const C='ae96171b9248c3e730eb6c267ce483c2c55ed524';
const base='afe687f6a2f644bf8d8d277c134998f3ec97de11';
const R='73e1f01db954f3ff482d79ee545d76d8c688e412';
const server='0d58d6450b96115670b8263619ea077fea0126bb';
const ios='607ecc758e981f948143b937e71c416f84b7c9f2';
const physical='b0e8b60aa9028d4bd4ba8a1e2f9c9e30e13ccc13';
const docPath='docs/mobile/product-readiness/c7-2026-10-08/';
const report='docs/reports/codex-c7-android-journey-repair-2026-10-11.md';
const dir=new URL('./',import.meta.url);
const write=(name,data)=>writeFileSync(new URL(name,dir),JSON.stringify(data,null,2)+'\n');
const blob=(ref,path)=>git('rev-parse',`${ref}:${path}`);
const receipt=(ref,name)=>{
 const path=docPath+name,b=execFileSync('git',['show',`${ref}:${path}`],{cwd:root});
 const v=JSON.parse(b);return {publication:ref,path,blob:blob(ref,path),sha256:sha(b),status:v.status,R:v.R,C:v.C,revision:v.candidate_revision??v.current_candidate_revision,frontend:v.frontend_tree??v.combined_frontend_tree,superseded:v.superseded??v.candidate_superseded};
};
const changed=git('diff','--name-only',base,C).split('\n');
const unchanged=[
 'rora-frontend/src/main/messages/hooks/useMessageScroll.js',
 'rora-frontend/src/platform/nativeKeyboard.js',
 'rora-frontend/src/platform/durableRecoveryStorage.js',
 'rora-frontend/src/platform/reliableActions.js',
 'rora-frontend/src/verseNav.jsx',
 'rora-frontend/src/verses/aestheticPhone/AestheticPhoneMessages.jsx',
 'rora-frontend/android','rora-frontend/ios','backend-logic',
].map(path=>({path,base:blob(base,path),proposed:blob(C,path),equal:blob(base,path)===blob(C,path)}));
if(unchanged.some(v=>!v.equal))throw Error('Unexpected runtime delta');
const parentDelta=git('diff','--name-only',base,R,'--','rora-frontend').split('\n');
const controls=['server-candidate.json','server-candidate-control.json','coordinator-device-handoff.json'].map(p=>receipt(server,p));
if(controls.slice(0,2).some(v=>v.R!==R||v.C!==base||v.superseded))throw Error('Current control mismatch');
const proposed={C,frontend_tree:blob(C,'rora-frontend'),root_tree:git('rev-parse',`${C}^{tree}`),base_C:base,branch:'android/c7-journey-repair'};
const patch=execFileSync('git',['diff','--binary',base,C],{cwd:root});
writeFileSync(new URL('client-repair.patch',dir),patch);
const verification={at_utc:new Date().toISOString(),proposed,changed:changed.map(path=>({path,blob:blob(C,path),sha256:sha(execFileSync('git',['show',`${C}:${path}`],{cwd:root}))})),unchanged,
 accepted_C_to_R5_frontend_difference:parentDelta,current_control:controls,ios_install_publication:receipt(ios,'ios-install.json'),
 prior_android_install:receipt(physical,'android-install.json'),prior_android_physical:receipt(physical,'android-r5-physical.json'),
 patch_sha256:sha(patch),source_diff_check:'PASS (runtime/test delta; raw evidence logs and patch context retain whitespace)',cleanup:{cli_session:'c7journey closed',own_vite_pid:27172,own_ports:[47831,47832],own_ports_listening:false,phone_changed:false,production_collectors_started:0,device_installation_performed:false}};
write('source-verification.json',verification);
const out={schema:'rora-c7-android-journey-repair-source/1',recorded_at_utc:new Date().toISOString(),batch:'RORA-C7-20261008',status:'SOURCE_FIXED_FOCUSED_CHECKS_PASS_REVIEW_AND_PHYSICAL_PENDING',...proposed,
 source_proposal_only:true,supersedes_installed_candidate:false,proposed_successor_of:base,
 installed:{build:'pr-15',revision:5,R,C:base,frontend_tree:'6c1ef2825fad1a171e7ba5045f145ecfc80eb62a',root_tree:'e5e09ad760ffc5973eda6542b2f5c6df4bce6743',account:30,drafts_preserved:3,changed_this_work:false,last_successful_safe_boundary_utc:'2026-10-11T20:23:41.069Z',later_background_inspection:'INCOMPLETE; not fresh zero pending proof'},
 findings:[{id:'ANDROID-R5-FULLSCREEN-BACK',status:'SOURCE_FIXED_PHYSICAL_PENDING',reach:'Android Capacitor Back event; standard DOM fullscreen'},
 {id:'C7-R5-LOOKINTO-VERSE-RETURN',status:'SOURCE_FIXED_PHYSICAL_PENDING',reach:'Shared MessagesSection; legacy fixture verified; native renderer physical coverage pending',identity_mapping:'Real account30/Verse1/thread50a596f5 mapping pending owner/server; not proved wrong-thread'}],
 tests:{node:{pass:28,fail:0},old_bridge_negative:{expected_failures:4,unaffected_passes:2},browser_fullscreen:'PASS, instrumented desktop video/helper',look_into_matrix:{pass:4,fail:0},rendered_reply_target:'PASS supplemental probe',old_look_into:'Expected failure: Main dms/list, no anchor',adjacent_app_cases:{distinct_passes:6,initial_test_sync_failure:1,test_wait_corrected:true},physical_successor_cases:'NOT_RUN'},
 changed_files:changed,report,evidence:'docs/reports/codex-c7-journey-repair-2026-10-11-evidence/',
 review:{matching_review:null,required:'Exact-source iMac review before combined candidate; no installation cue'},
 affected_reruns:['Android existing video fullscreen system Back, rapid Back, on-screen exit and ordinary layer Back','Legacy Look Into Enter Verse, history detail/inbox/Main return and explicit Exit; exact thread/peer, selected target, older reading, next Back','Adjacent existing Main profile/shared-post return, late layout/Jump, composer/Edit-Cancel; native channel/work only with valid fixture'],
 closed_evidence_preserved:['Photo312/event1917','Video323/event1928','Scoped recovery/cardinality/cancellation proofs'],never_replay:['0947aa67','20dcb1ce'],
 deployments_triggered:0,builds_installed:0,collectors_started:0,Fable_excluded:true};
const dest=new URL('../../../'+docPath,import.meta.url);mkdirSync(dest,{recursive:true});writeFileSync(new URL('android-journey-repair-source.json',dest),JSON.stringify(out,null,2)+'\n');
// Git publishes LF text. Hash those same bytes, not Windows CRLF working copies.
for(const name of readdirSync(dir).filter(n=>n!=='evidence-manifest.json'&&!n.endsWith('.zip'))) {
 const p=new URL(name,dir);writeFileSync(p,readFileSync(p,'utf8').replace(/\r\n/g,'\n'));
}
const files=readdirSync(dir).filter(n=>n!=='evidence-manifest.json').map(name=>({name,sha256:sha(readFileSync(new URL(name,dir)))}));
write('evidence-manifest.json',{source:C,text_storage:'LF, matching published Git blobs; log content and patch context whitespace retained',files});
process.stdout.write(JSON.stringify({proposed,changed_files:changed.length,unchanged_paths:unchanged.length,evidence_files:files.length})+'\n');
