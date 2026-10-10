import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const evidence='docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/install-r4';
const report='docs/reports/codex-c7-android-install-r4-2026-10-10.md';
const receipt='docs/mobile/product-readiness/c7-2026-10-08/android-install.json';
const read=path=>JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
const get=name=>read(`${evidence}/${name}.json`);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(...args)=>execFileSync('git',args,{maxBuffer:64*1024*1024});
const str=(...args)=>git(...args).toString().trim();
const R='f68cfcbfa0cc1cd392928c4f02184bbca8de5451', C='41d97a3a574d97d79fa651478e250cd389ee4be3';
const frontend='6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f', root='62fbfeed7dca34eb1b90fd0923f07b6536627c3a';
const source=get('source-verification'), build=get('build-receipt'), install=get('install-receipt');
const before=get('before-install'), immediate=get('immediate-before-install'), after=get('after-install'), cleanup=get('cleanup');
const prior=get('prior-android-install-r3'), candidate=get('server-candidate');
const currentRef='origin/server/c7-main-media-closure';
const current={atUtc:new Date().toISOString(),ref:currentRef,head:str('rev-parse',currentRef)};
for(const name of ['server-candidate','server-candidate-control']) {
 const bytes=git('show',`${currentRef}:docs/mobile/product-readiness/c7-2026-10-08/${name}.json`);
 const data=JSON.parse(bytes); assert.equal(data.R,R);assert.equal(data.C,C);assert.equal(data.frontend_tree,frontend);assert.equal(data.root_tree,root);
 if(name==='server-candidate'){assert.equal(data.candidate_revision,4);assert.equal(data.superseded,false);assert.equal(data.candidate_status,'current');}
 else {assert.equal(data.current_candidate_revision,4);assert.equal(data.candidate_superseded,false);assert.equal(data.device_installation_hold.active,false);}
 writeFileSync(`${evidence}/${name}-at-publication.json`,bytes);current[name]={sha256:hash(bytes),R,C,revision:4};
}
assert.equal(str('-C','C:/rw/c7r4','rev-parse','HEAD'),R);
assert.equal(str('-C','C:/rw/c7r4','rev-parse','HEAD^{tree}'),root);
assert.equal(str('-C','C:/rw/c7r4','rev-parse','HEAD:rora-frontend'),frontend);
assert.equal(str('-C','C:/rw/c7r4','status','--porcelain'),'');
assert.equal(build.sourceSha,R);assert.equal(build.frontendTree,frontend);assert.equal(install.sourceSha,R);
assert.equal(build.tag,'pr-14');assert.equal(install.installed,true);assert.equal(install.signerMatched,true);
assert.equal(install.previousApkSha256,prior.installation.apk_sha256);
assert.equal(build.artifact.signerSha256,prior.installation.signer_sha256);
assert.deepEqual(install.artifact,build.artifact);assert.equal(hash(readFileSync(build.artifact.path)),build.artifact.sha256);
assert.equal(build.assets.apkMatchesSynced,true);
assert.equal(before.identity.status,200);assert.equal(before.identity.accountId,30);
assert.equal(after.identity.status,200);assert.equal(after.identity.accountId,30);
assert.equal(before.package.firstInstallTime,after.package.firstInstallTime);
assert.deepEqual(before.session,immediate.session);assert.deepEqual(immediate.session,after.session);
for(const point of [before.final,immediate.initial,after.initial,after.final]) {
 assert.equal(point.legacy.actionRows,0);assert.equal(point.durable.data.actionRows,0);
 assert.equal(point.durable.data.draftRows,2);
 assert.equal(point.durable.data.rawSha256,before.final.durable.data.rawSha256);
 assert.deepEqual(point.durable.data.rowMetadata,before.final.durable.data.rowMetadata);
 assert.equal(point.conversationOpen,false);
}
// The initial cold-start sample may precede React's shell mount. The completed
// preflight must show the loaded shell; retain the early sample as observed.
for(const point of [before.final,immediate.initial,after.final]) assert.equal(point.shell,true);
for(const capture of [before,immediate,after]) {
 assert.equal(capture.messageSendObserved,false);assert.equal(capture.operationRequestObserved,false);assert.deepEqual(capture.errors,[]);
 assert.deepEqual(capture.safety.instrumentation,[]);assert.equal(capture.safety.editorOpen,false);assert.equal(capture.safety.attachmentCount,0);
 assert.equal(capture.safety.fetchNative,true);assert.equal(capture.safety.idbTransactionNative,true);
 assert.equal(capture.temporaryForwardRemoved,true);
}
assert.equal(after.final.platform,'android');assert.equal(after.final.native,true);
assert.equal(hash(readFileSync(`C:/rw/c7r4/rora-frontend/android/app/src/main/assets/public${after.entry.path}`)),after.entry.sha256);
assert.equal(cleanup.result,'CLEAN');assert.equal(cleanup.settingsUnchanged,true);assert.equal(cleanup.permissionsUnchanged,true);assert.equal(cleanup.phoneParkedHome,true);
assert.equal(cleanup.adbForwardList,'');assert.deepEqual(cleanup.matchingHostCollectors,[]);
const verification={atUtc:new Date().toISOString(),status:'PASS',R,C,revision:4,frontendTree:frontend,rootTree:root,build:'pr-14',artifact:build.artifact,installedAtUtc:install.installedAtUtc,account:30,accountRetained:true,sessionHashMatched:true,firstInstallTimePreserved:true,draftRows:2,draftMetadataExactMatch:true,draftValuesSha256:after.final.durable.data.draftValuesSha256,journalRawSha256:after.final.durable.data.rawSha256,pendingActions:0,hydration:'Existing strict IndexedDB journal initialized with identical original rows',pendingActionMigration:'NOT_APPLICABLE_NONE_EXISTED',entry:after.entry,earlyOrObservedSend:false,operationRequest:false,runtimeExceptions:0,shellLoaded:true,settingsUnchanged:true,permissionsUnchanged:true,phoneParkedHome:true,physicalAcceptance:'NOT_RUN_ON_R4; separate coordinated cue required',backgroundCheckLimit:before.backgroundContinuity.scope};
writeFileSync(`${evidence}/preflight-verification.json`,JSON.stringify(verification,null,2)+'\n');
writeFileSync(`${evidence}/current-before-publication.json`,JSON.stringify(current,null,2)+'\n');
const out={schema:'rora-c7-android-install/1',batch:'RORA-C7-20261008',status:'C7_ANDROID_INSTALLED',candidate_status:'current_at_installation_and_publication',candidate_revision:4,superseded:false,recorded_at_utc:verification.atUtc,R,C,r_sha:R,c_sha:C,frontend_tree:frontend,client_frontend_tree:source.reviewPublication&&candidate.client_frontend_tree,root_tree:root,frontend_application_runtime_exact_C:true,frontend_test_only_differences:source.testOnlyDifferences,
 supersedes:{candidate_revision:3,R:prior.R,build_identifier:'pr-13',scope:'Android installation only; historical evidence retained',preserved_receipt:`${evidence}/prior-android-install-r3.json`},
 candidate_receipt:{path:'docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json',ref:currentRef,ref_head:current.head,verified_current_at_utc:current.atUtc},
 candidate_control:{status:'R4_READY_EXACT_R_DEVICE_HANDOFF_AUTHORIZED',current_installation_hold:false,historical_R3_hold_overridden:true,snapshot:`${evidence}/server-candidate-control-at-publication.json`},
 matching_ios_review:candidate.ios_review,publish_branch:'android/phase8b-device-testing',build_identifier:'pr-14',
 build_worktree:{path:'C:/rw/c7r4',head:R,root_tree:root,frontend_tree:frontend,runtime_clean:true,detached:true,complete_checkout:true},
 build,installation:{...install,build_identifier:'pr-14',installed_at_utc:install.installedAtUtc,source_sha:R,package:build.artifact.package,activity:'com.rorasocial.trial.MainActivity',device:'Samsung Galaxy A16 SM-A166U',os:'Android 16 / API 36',method:'adb -s R5GL54K932P install -r',uninstalled:false,app_data_cleared:false,signer_matched_before_install:true,installed_apk_pulled_and_hash_matched:true,apk_sha256:build.artifact.sha256,signer_sha256:build.artifact.signerSha256,web_manifest_sha256:build.assets.apkDigest,web_files:build.assets.apkFiles},
 data_preservation:{preserved:true,credentials_or_draft_contents_exported:false,account_before:30,account_after:30,session_preserved:true,first_install_time_preserved:true,first_install_time_device_local:after.package.firstInstallTime,draft_rows_before:2,draft_rows_preserved:2,draft_values_hash_matched:true,draft_values_sha256:verification.draftValuesSha256,journal_raw_sha256_before:before.final.durable.data.rawSha256,journal_raw_sha256_after:verification.journalRawSha256,recovery_action_rows_before:0,recovery_action_rows_after:0,pending_action_migration:'NOT_APPLICABLE_NONE_EXISTED',evidence_before:`${evidence}/immediate-before-install.json`,evidence_after:`${evidence}/after-install.json`},
 safe_boundary:{status:'PASS',before_foreground:'Fresh zero-action working copy, unchanged journal-file modification times since prior durable read, same process/entry, matching raw hash and no instrumentation. Fresh durable read obtained after foreground and again immediately before replacement.',background_idb_probe:'TIMEOUT_WHILE_SUSPENDED; retained in background-safety.json; not a product failure or a fresh durability claim',before_replacement:'Fresh IndexedDB read, zero actions, account30, parked Main profile, no conversation/editor/attachment/instrumentation',owner_physical_action_required:false,active_measurement_window:false,collector:false},
 preflight:{status:'PASS',account_retained:true,shell_loaded:true,strict_journal_hydrated:true,drafts_preserved:true,unexpected_recovery_send_observed:false,operation_request_observed:false,runtime_exceptions:0,entry:after.entry,temporary_instrumentation_removed:true,temporary_instrumentation_installed:false,settings_unchanged:true,permissions_unchanged:true,adb_forward_removed:true,phone_parked_home:true,evidence:`${evidence}/preflight-verification.json`},
 current_blockers:{installation:[],physical_acceptance_pending:true,production_release_authorized:false},
 physical_acceptance:{status:'NOT_RUN_ON_R4',affected_reruns:candidate.physical_acceptance.affected_reruns,limitations:candidate.physical_acceptance.limits,unrun_independent:['Export destination/file opening','TalkBack device-versus-app isolation and real focus/speech/activation','Camera/picker physical paths']},
 carried_closed_cases:['Photo312 / operation7cd04a94 / event1917','Video323 / operationef83ce92 / event1928','Scoped recovery/cancellation/reconnect and server correlations retained by original evidence'],
 source_findings:[{id:'ANDROID-INBOX-LARGE-TEXT',status:'SOURCE_FIXED_REVIEWED_INSTALLED_R4; PHYSICAL_PENDING'},{id:'INBOX-ROW-FOOTER-LARGE-TEXT-STRESS',status:'SOURCE_FIXED_REVIEWED_INSTALLED_R4; PHYSICAL_PENDING'},{id:'INBOX-ROW-NESTED-KEYBOARD-ACTIVATION',status:'SOURCE_FIXED_REVIEWED_INSTALLED_R4; PHYSICAL_PENDING'}],
 remaining_findings:[{id:'TALKBACK_PHYSICAL_USABILITY',status:'R2_FAIL_UNRESOLVED_DEVICE_VERSUS_APP; NO_NEW_CHECK_THIS_CUE'}],
 production_changes:false,live_window_started:false,test_send:false,upload:false,fixture_mutation:false,report,evidence};
writeFileSync(receipt,JSON.stringify(out,null,2)+'\n');
const md=`# Android C7 revision4 installation and preflight

**PASS — pr-14 / exact combined R4 installed in place at ${install.installedAtUtc}.** Account30, signer, session, original drafts and journal are preserved. This receipt certifies installation and non-interfering preflight; affected physical acceptance and production release remain separate gates.

## Exact identities

| Item | Value |
| --- | --- |
| Batch / revision / build | RORA-C7-20261008 / 4 / pr-14 |
| Combined R | \`${R}\` |
| Client C | \`${C}\` |
| Combined frontend | \`${frontend}\` |
| Client frontend | \`${candidate.client_frontend_tree}\` |
| Root tree | \`${root}\` |
| Matching iMac PASS | \`${source.reviewPublication}\` |
| Current server publication verified | \`${current.head}\` |
| Previous Android build | pr-13 / R3 \`${prior.R}\` |
| APK SHA-256 | \`${build.artifact.sha256}\` |
| APK bytes | ${build.artifact.bytes} |
| Existing signer SHA-256 | \`${build.artifact.signerSha256}\` |
| Device / package | Galaxy A16 SM-A166U / Android16 API36 / com.rorasocial.app |
| Complete isolated checkout | C:/rw/c7r4 |
| APK | C:/rw/c7-artifacts/pr-14/app-debug.apk |

## Source and build

Fetched the server and iMac refs at entry. Verified current, non-superseded revision4 candidate and control, all full source/tree pins, matching exact-C iMac PASS, and explicit R4 installation authority. Historical R3 holds in build source are preserved historical documents; the current publication authorizes this exact R4 transition. At the completed-installation handoff boundary, fetched the server once again: identities/control remain current.

Built the complete detached R checkout, with HEAD, HEAD^{tree}, HEAD:rora-frontend and clean working tree verified before and after. R differs from C inside the frontend only by the documented savedSubmissionsLive.test.mjs contract correction. Against installed R3, the only application-source changes are MainInboxItem.jsx and main.css. Shared scrolling/native-keyboard modules, Android/iOS trees, backend, worker, shared tree and dependency manifests are unchanged. Deployment guards remain disabled. No source was substituted.

Repaired build.ps1 used explicit source root, full expected SHA, fresh pr-14 tag and artifact destination. Reused the existing dependency junction and ignored Google configuration with matching hash. Build, Capacitor sync, Gradle debug assembly (287 tasks), package/debug profile, signer and all159 packaged/synced web files passed. The private-data-plane bundle assertion found0 forbidden findings. Expected bundle-size/font-reference/deprecation warnings did not fail the build. No unrelated baseline suite was repeated.

Server validation is carried as published PASS_EXECUTION_AND_APPLICABLE_EVIDENCE:7 executed CSS-sensitive contracts plus justified unchanged checks, exact-C Android/iMac evidence and final-source comparison. Android independently verified the complete checkout and R/C runtime equivalence. iMac's root-rem enlargement, Option-Tab adaptation, excluded CDP drag and reconstruction limits remain attached to the review; they are not native text-size/touch acceptance or an entirely passing unmodified suite.

## Safe device boundary and data preservation

ADB was already authorized; Rora was backgrounded at Android Home. No missing owner physical prerequisite required an instruction. Before foreground, a synchronous snapshot showed the original two draft rows, zero working actions, unchanged entry and the same app process as the prior verified R3 preflight. No editor/attachment or known test instrumentation was active; fetch and IndexedDB transaction methods were native.

The first read-only CDP IndexedDB request timed out while the WebView was suspended. That failed probe is retained. Before permitting foreground, an explicit continuity check required the working journal hash to equal the prior verified durable record, the same process/entry, and every journal database file's modification time to precede that durable read. This is a bounded unchanged-state safety check, **not a fresh background IndexedDB read, a localStorage durability acknowledgement or a force-stop proof**. No file contents, draft text or credentials were exported.

After safe foreground, a fresh actual IndexedDB read confirmed the same two drafts and zero actions. Authenticated /me returned200/account30. A second fresh durable/working read immediately before replacement again showed zero actions, matching draft hashes, no conversation/editor/attachment or instrumentation. No network reconnection/settings change was needed.

The install helper first pulled pr-13 and verified its recorded hash and matching existing debug signer. Explicit adb install -r then installed pr-14, pulled the resulting APK and matched its hash to the built artifact. No uninstall, storage clear, account switch, rollback or repeat R3 installation occurred.

## Actual preflight results

- **PASS:** native Android Main shell initializes; /me200/account30.
- **PASS:** session fingerprint and original first-install time (${after.package.firstInstallTime}, device local) unchanged.
- **PASS:** strict IndexedDB journal initializes/hydrates; original two draft key/value hashes and raw journal hash match before/after.
- Draft-values SHA-256: \`${verification.draftValuesSha256}\`.
- Raw journal SHA-256: \`${verification.journalRawSha256}\`.
- **PASS:** zero action rows before/after; no observed or early recorded message send/operation request; no captured runtime exceptions.
- **PASS:** loaded entry \`${after.entry.path}\`, SHA-256 \`${after.entry.sha256}\`, matches packaged/synced exact-R assets.
- **NOT APPLICABLE:** pending-action migration; none existed and none was manufactured. Historical actual draft migration remains its original R2 proof.
- **PASS:** settings and TalkBack/Photos permissions unchanged; font1.0, TalkBackoff, network settings retained. No preflight hooks were installed, connections/ADB forwards closed, no matching host collector, phone returned to Android Home.

The first immediate Home activity read raced the launcher transition; a subsequent read confirmed Home without another input. This was an observation timing issue, not a startup or cleanup failure. Preflight observed ordinary authenticated reads/lifecycle traffic only within this cue; no test send, upload, invitation/read/dismiss action or fixture mutation was initiated.

## Current gate and remaining work

There is **no Android R4 build/install/preflight blocker**. Fresh Android receipt is ready for reconciliation with iPhone. This report does not certify iPhone installation or production R4 deployment. No acceptance/message window, collector or production release was started.

Affected physical reruns remain queued: real normal/enlarged inbox filter/footer/header/list access; ordinary touch and available accessibility/keyboard activation, nested controls versus root-row Open/selection; previously queued latest/reentry/late-media/Back/Verse/early-Jump behavior and Android inline-editor Save/Cancel visibility across its three consumers. Real state-changing inbox controls need the separately authorized fixture/window. Source fixes are installed and reviewed, but physical passes are not inferred.

Independent R2 unresolved TalkBack device-versus-app usability, export destination/opening and unrun camera/picker paths remain explicit. Preserve Photo312, Video323/event1928 and closed recovery/cancellation/correlation proofs. Never replay0947aa67 or20dcb1ce. Installation receipts from R1/R2/R3 remain historical and do not certify R4 acceptance. Overall beta readiness is not asserted.

## Published records

- \`${receipt}\` — new Android-specific revision4 artifact/install/preflight receipt.
- \`${evidence}/prior-android-install-r3.json\` — prior receipt archived byte-for-byte; earlier evidence untouched.
- \`${evidence}/\` — source/control/review snapshots, build/install receipts and logs, safe-boundary metadata, failed background probe, before/after hashes, cleanup and verification.
- manifest.json records published Git-blob hashes for the evidence files, avoiding checkout line-ending ambiguity.
`;
writeFileSync(report,md);
process.stdout.write(JSON.stringify({status:'PASS',receipt,report,build:'pr-14',R,C,apk:build.artifact.sha256,installedAtUtc:install.installedAtUtc},null,2)+'\n');
