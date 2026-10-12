import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const dir = new URL('./', import.meta.url);
const git = (...args) => execFileSync('git', args, {encoding:'utf8',maxBuffer:8*1024*1024}).trim();
const json = (name, data) => writeFileSync(new URL(name,dir), JSON.stringify(data,null,2)+'\n');
const C='b4ebb0e42bbcc9f11955b65dedf21989d805a4e6', accepted='15059d79291afc6a5e003e063382d9356162c30a', R6='e2f197d765429027857ca5ad7f6e08b3dc7d7ec7';
const ios=git('rev-parse','origin/ios/phase-8b-device-testing'), server=git('rev-parse','origin/server/c7-main-media-closure');
for(const [remote,path,name] of [
  [ios,'docs/reports/codex-c7-ios-return-latency-2026-10-12.md','ios-update039.md'],
  [ios,'docs/reports/codex-c7-ios-return-latency-accepted-2026-10-12.md','ios-update040.md'],
  [ios,'docs/reports/codex-c7-ios-r6-corrected-journeys-2026-10-12.md','ios-update038.md'],
  [ios,'docs/mobile/product-readiness/c7-2026-10-08/ios-install.json','ios-install-reviewed.json'],
  [ios,'docs/mobile/product-readiness/c7-2026-10-08/ios-return-latency-journey.json','ios-acceptance-reviewed.json'],
  [server,'docs/mobile/product-readiness/c7-2026-10-08/findings-ledger.json','server-ledger-reviewed.json'],
])writeFileSync(new URL(name,dir),git('show',remote+':'+path)+'\n');
const source={recordedAtUtc:new Date().toISOString(),C,branch:'android/c7-return-consolidated',frontend:git('rev-parse',C+':rora-frontend'),root:git('rev-parse',C+'^{tree}'),parent:git('rev-parse',C+'^'),acceptedIphoneSource:accepted,combinedBase:R6,iosPublication:ios,serverPublication:server,
  deltaFromAccepted:git('diff','--name-only',accepted,C).split('\n'),deltaFromR6:git('diff','--name-only',R6,C).split('\n'),
  acceptedMemoryAndContractUnchanged:git('diff',accepted,C,'--','rora-frontend/src/main/messages/lib/conversationMemory.js','rora-frontend/src/main/contracts/conversationReturn.test.mjs')==='',
  inheritedRuntimeUnchanged:git('diff',R6,C,'--','backend-logic','admin-frontend','shared','rora-frontend/android','rora-frontend/ios','rora-frontend/src/main/messages/hooks','rora-frontend/src/platform','rora-frontend/src/main/messages/lib/videoFullscreen.js','rora-frontend/src/main/messages/components/LookIntoNativeConversation.jsx')==='',
  retainedServerContractBlob:git('rev-parse',C+':rora-frontend/src/main/contracts/savedSubmissionsLive.test.mjs'),
  serverContractUnchanged:git('diff',R6,C,'--','rora-frontend/src/main/contracts/savedSubmissionsLive.test.mjs')==='',
  completeTrackedPaths:git('ls-tree','-r','--name-only',C).split('\n').length,
  installedAndroid:'pr-17 / R6 unchanged',installedIphone:accepted,
  successorReview:'Required only for additional Android guard delta; accepted iMac repair independently reviewed here',
};
if(source.parent!==accepted||!source.acceptedMemoryAndContractUnchanged||!source.inheritedRuntimeUnchanged||!source.serverContractUnchanged)throw Error('Source lineage mismatch');
json('source.json',source);
writeFileSync(new URL('delta-from-accepted.patch',dir),git('diff',accepted,C)+'\n');
writeFileSync(new URL('delta-from-r6.patch',dir),git('diff',R6,C)+'\n');
for(const name of ['native','native-denied-final']){
 const raw=readFileSync('C:/rw/c7-artifacts/return-review-'+name+'.txt','utf8').replace(/\r\n/g,'\n');
 const result=JSON.parse(raw.split('### Result\n')[1].split('\n')[0]);
 if(!result.pass)throw Error(name+' browser case failed');json('browser-'+name+'.json',result);
}
const browser=[200,403,404,500,'native','native-denied-final'].map(s=>JSON.parse(readFileSync(new URL('browser-'+s+'.json',dir),'utf8')));
if(browser.some(r=>!r.pass))throw Error('Browser failure');
json('verification.json',{atUtc:new Date().toISOString(),source:C,focusedContracts:{pass:40,fail:0},acceptedSourceNegative:{pass:9,fail:6,expected:true,scope:'Actual callback extraction, controlled transport/setters; not full session logout UX'},chromium:{pass:browser.length,fail:0,cases:browser.map(r=>r.status||r.label)},actualBrowserNegative:'Stale older success re-enables composer after newer403 on accepted15059; preserved',lint:'PASS',physical:'NOT_RUN_NEW_SOURCE',productionTraffic:false,
 probeLimits:['Author fixtures reused; Android independently executes and adds failure/gating coverage','Initial React fiber inspection read an alternate fiber; invalid observation retained, final evidence uses rendered disabled state','One reused-page native denial attempt saw already-handled route; isolated fresh browser passed','No physical device, native WebKit or session-switch UX result inferred','No new storage; synthetic message text absent from router/local/session storage']});
json('findings-reconciliation.json',{atUtc:new Date().toISOString(),serverLedgerAt:server,updates:['038','039','040'],dispositions:[
 {id:'ANDROID-R5-FULLSCREEN-BACK',status:'CLOSED_SCOPED_R6_CONTROLLER_PASS_CARRIED'},
 {id:'C7-R5-LOOKINTO-VERSE-RETURN',status:'ANDROID_LEGACY_AND_IPHONE_WORK_SCOPED_PASS; other renderer/overflow cases explicit NOT_RUN'},
 {id:'IOS-R5-COLD-LAUNCH-LANDSCAPE',status:'CLOSED_SCOPED_R6_OWNER_PASS_UPDATE038'},
 {id:'IOS-R5-FULLSCREEN-VIDEO-POSITION',status:'CLOSED_PERSISTENT_DISPLACEMENT_SCOPED_UPDATE038; transient133ms correction/pre-entry limitation retained'},
 {id:'IOS-R6-LOOKINTO-RETURN-LATENCY',status:'CLOSED_SCOPED_OWNER_ACCEPTANCE_UPDATE040_ON15059; Android successor relevant journey pending'},
 {id:'C7-LOOKINTO-VERSE-LABEL-PRECEDENCE',status:'SEPARATE_UX_POLICY_UNCHANGED; identity mapping CLOSED'},
 {id:'C7-LOOKINTO-RETURN-STALE-REFRESH',status:'FIXED_SOURCE_B4EBB0E4_FOCUSED_PASS; independent successor review/installation pending'},
 ],notClosed:['Missing native Android fixtures','iPhone legacy/channel and overflowing-work anchor/pagination/Jump coverage','Other deferred accessibility/live-operation/account/call/recovery obligations','Website release held; no overall beta PASS'],centralLedgerOwner:'Server; this is an evidence reconciliation, not an overwritten server ledger'});
process.stdout.write(JSON.stringify(source,null,2)+'\n');
