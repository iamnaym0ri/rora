import {readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const dir='docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r4-core-finish-20261011';
const receiptPath='docs/mobile/product-readiness/c7-2026-10-08/android-core-status.json';
const report='docs/reports/codex-c7-android-core-finish-2026-10-11.md';
const parse=p=>JSON.parse(readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const read=n=>parse(`${dir}/${n}.json`);
const before=read('boundary-confirmed'),after=read('cleanup-complete');
const norm=r=>[...r].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));
assert.equal(after.result,'PASS_CLEAN_PARKED');assert.equal(after.identity.accountId,30);assert.equal(after.state.actions,0);
assert.deepEqual(norm(after.state.drafts),norm(before.before.drafts));assert.deepEqual(after.settings,before.settings);
assert.equal(after.capturePermission,before.permissions.find(x=>x.startsWith('android.permission.CAMERA:')));
assert.equal(read('external-camera-cleanup').temporaryCaptureCount,0);
const mutations=[];
for(const file of readdirSync(dir).filter(x=>x.endsWith('.json'))){const j=parse(`${dir}/${file}`);for(const row of j.mutations||[])mutations.push({evidence:file,...row});}
const allowed=p=>/^\/rora\/main\/(presence\/heartbeat|push\/installations|messages\/threads\/\d+\/read|verses\/event)$/.test(p)||p==='/rora/realtime/v1/subscriptions';
assert.ok(mutations.every(x=>allowed(x.path)),'Unexpected observed write');
const dest=read('export-destination');assert.equal(dest.bytes,346789);assert.equal(dest.sha256,'7c1d56da068969a1093c9748b215d63eb4115dbcf8ba8fd194e4f5d2da1702c1');
assert.equal(read('owner-observations').export323.result,'PASS_DESTINATION_FILE_OPEN_AND_OWNER_PLAYBACK');
for(const n of ['camera-remove','picker-selected-cleanup','scroll-back-native-hit','scroll-jump-normal','scroll-jump-reduced'])assert.match(read(n).result,/^PASS/);
const archive='docs/mobile/product-readiness/c7-2026-10-08/history/android-core-status-before-local-finish-20261011.json';
assert.ok(!existsSync(archive));writeFileSync(archive,readFileSync(receiptPath));
const prior=parse(receiptPath);
const receipt={...prior,atUtc:new Date().toISOString(),status:'LOCAL_CORE_GROUP_COMPLETE_COORDINATED_CASES_REMAIN',report,
 new_device_actions:true,collectors:false,production_changes:false,source_changes:false,
 new_passes:[
  {case:'CAMERA',result:'PASS_CAPTURE_CANCEL_RETURN_REMOVE',permission_prompt:'NOT_RUN_EXISTING_GRANT',process_death:'NOT_RUN'},
  {case:'PICKER',result:'PASS_GALLERY_SELECTION_RETURN_REMOVE_AND_BOTH_PICKER_CANCELS',document_provider_selection:'NOT_RUN'},
  {case:'EXPORT323',result:'PASS_DESTINATION_HASH_AND_OWNER_PLAYBACK',destination:'C:/Users/Joshua/Documents/63.mp4',bytes:dest.bytes,sha256:dest.sha256},
  {case:'R_BACK',result:'PASS_EXISTING_CONTENT',thread:2,message:23,anchor_delta_px:0},
  {case:'R_JUMP_NORMAL',result:'PASS_EXISTING_CONTENT_NATIVE_TAP',final_gap_px:read('scroll-jump-normal').verdict.finalDistance},
  {case:'R_JUMP_REDUCED',result:'PASS_EXISTING_CONTENT_NATIVE_TAP_WEBVIEW_MEDIA_OVERRIDE',os_preference_certified:false,final_gap_px:read('scroll-jump-reduced').verdict.finalDistance},
  {case:'LATEST_ON_OPEN',result:'PASS_EXISTING_CONTENT',gap_px:read('scroll-back').onOpen.distance}
 ],
 open_core_cases:[
  'fresh-arrival and late-media scrolling, manual return-to-bottom followed by incoming layout, older-reader takeover under those arrivals',
  'remaining physical post-dispatch/deletion-ack/timeout-late-completion recovery boundaries with fresh operations and server correlation',
  'counterpart calls with explicit owner-relayed iPhone cue',
  'live inbox mutations and missing native Look Into/invitation fixtures',
  'C7-S server-led account/session/moderation cases',
  'narrow camera first-permission/denial/process-death and document-provider selection coverage',
  'proposed UI/zoom exact-source review, combined candidate, affected physical acceptance'
 ],
 cleanup:{result:after.result,evidence:`${dir}/cleanup-complete.json`,account:30,actions:0,drafts:3,original_draft_hashes_preserved:true,settings_restored:true,temporary_hooks:[],forward_list:after.forwardList,export_cache_files:0,camera_cache_files:0,parked:'Feed then Android Home',usb_stall_resolved_by_owner_reconnect:true},
 evidence_manifest:`${dir}/manifest.json`,prior_receipt:archive,
 next_dependencies:['Named remaining Android recovery/arrival window and fresh SERVER_WATCH_READY before correlated sends','Explicit iPhone counterpart availability/call cue','Matching review and coherent combined candidate for unchanged233e00c4 proposal']};
writeFileSync(receiptPath,JSON.stringify(receipt,null,2)+'\n');
const summary={atUtc:new Date().toISOString(),checks:'PASS_RECEIPT_EVIDENCE_CONSISTENCY',observedMutationPaths:[...new Set(mutations.map(x=>x.path))],noObservedSendUploadEditOrCancellationRequests:true,observationLimit:'CDP attached intervals; not a continuous server/native collector',exportHashMatched:true,ownerPlaybackConfirmed:true,accountDraftsSettingsPreserved:true};
writeFileSync(`${dir}/verification.json`,JSON.stringify(summary,null,2)+'\n');
const files=[...readdirSync(dir).filter(x=>x!=='manifest.json').map(x=>`${dir}/${x}`),report,receiptPath,archive];
const entries=files.map(path=>({path,sha256:createHash('sha256').update(readFileSync(path)).digest('hex'),gitBlob:execFileSync('git',['hash-object','--path',path,path],{encoding:'utf8'}).trim()}));
writeFileSync(`${dir}/manifest.json`,JSON.stringify({schema:'rora-c7-evidence-manifest/1',atUtc:new Date().toISOString(),scope:'R4 core local completion evidence; file hashes plus normalized Git blobs',entries},null,2)+'\n');
process.stdout.write(JSON.stringify({result:summary.checks,files:entries.length,report,receipt:receiptPath})+'\n');
