# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE

**Phase 3, revision 3. Review execution `imac-mvvl860d-l414u` completed;
verdict CHANGES-REQUIRED on exact server-source
`1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318` (#1401).** Causation
`19d36733-f7b3-4365-bf50-12f2d4dad8ca`. Read `server-review-1bc24f8a.md`
and `evidence/server-review-1bc24f8a/verification.json`. Review/docs base and
unchanged native source `2d7e8fe071bdf5f6afd8c60d158a1d6030a81107`; branch
`ios/platform-sweep`. Current docs source is the commit holding this context.
No peer product merged. On retry check this execution's single publication;
publish only an owed verdict, do not repeat completed tests.
Last preceding handoff: native ios-work **#1403** at2d7e8fe07. Prior server
review **#1392** on69f930c6. Current review sequence is assigned at publication.
Last FULL server PASS remains#1311/eeb1531515f5dc205f9dce9e617fa4d8968caf42.
Client parity#1352 changes-required7f1d6b11 carries; no new installed candidate.

**Review scope:**30-path delta69f930c6..1bc24f8a, including34f267ff/#1394.
Accepted012 outstanding-work keyset/counts/portalcontinuation; allstoredhash
paging + explicit50000limit; migration06 refuses oldpartialhashclosure;
unique-keyfinderreads. Accepted904/#238 keyset(created_at,id), timestamp ties,
rowcaps, timezoneoffsets, permissions. R1/R2/R4 from#1392 and earlier accepted
Round2 facets carry. Parentcontractstays.5; passnextCursorunchanged.

**One remaining R3 group, PS-SAFE-API-012:**
A BLOCKING: takedownCopyRemoval.js:133 skips reference verification whenever
first.pages<=1 (nonempty pages only). If a prior row leaves before the next
page, remaining rows shift behind its offset; nextreadempty falsely implies
complete. DefaultPAGE500/noAPIcap proof:5objects,samehash,100posts*5refs plus
lastpost9999=501refs. Afterfirst500,post1000's5refsdeleted;nextoffset500empty.
Only2refreads;finderlists100posts,omitslive9999,scanLimitedfalse.100subjectsfit
200batch;99removed/1gone =>complete. Actualplan/settlements/record through
migration06 closesremoved. Onehashfullycounted,sohashguardcan'tdetectskippedref.
Fixreader: verify evenone-nonempty-page/emptyprobe orstablecursor/snapshot;
changedsetmustreconcileorfailclosed. No newmigration implied.
B LOWERIMPACT: takedownRequestService.js:152-171 open-notice offsetlist.
3notices/rowcap1;Aclosedbetweencalls,Bstillopen shiftsbehindoffset1;response
A,C withtruncatedfalse. Nextstable refresh recoversB. Useimmutable(due_at,
reference)keyset ortruthfulincompleteness. FixA/Btogether,keepacceptedfacets.
No owneraction/newcanonicalID.012partial/openP0;904/#238fixed-unverifiedsource.

**This review's proof:**I44candidate(18routes+22copy+4cursor),4independent
REPROassertions;D14takedown+19parentlinks;SQLextension16=14candidate+2false-
closureREPROs (tinycaseanddefault500case). PassingREPROdemonstratesdefect.
All5inputhashes/2725blobs exact;349/349combinedbindingswithAndroidbe9a22ce;
activationAllowedfalse. PG18.4localadapter+candidatepgRestSubset,notproduction/
livePostgREST/authorPG17. Allclustersstopped. Cacheddeps,noinstall. Initial
open-listfixturecwdwrong/no testfound,correctedlogretained. Author3564Vitest/
10portalMountcarry,notrerun. No phone/build/production/socialaction;skillsnone.

Migration06 SHA daa0e427622be4a50a4150163b7348714c4e270883d5d53b7c556f04948de8ee,
rollback3adaea7980839804dbe0281af3d228257088d1736ecd8a8b2379f79138f56c2d.
Sensitive/liveunapplied;12/13unchanged. Prior liveprerequisites,functiondefs,
catalog/RLS/grants/D-066stillgrantwork. No migrationauthoredbyreview.

**Native carry from #1403 / 2d7e8fe07:031 native subset +910 supporting subset.** Added
`RoraAgeSignalsPlugin.swift`, `RoraAgeSignalPolicy.swift`, declared-age-range
entitlement/capability, one SceneDelegate registration and Swift fixtures.
Trusted bundled origin and foreground/modal/overlap gates; requests16/18 on
SDK26; returns `{signal}` to existing Android-owned shared adapter. Nullable
bounds/provenance retained only for shared results. Declined/unavailable/error
carry no age; consent unknown. No birthday/AppleID/logging/cache/network here.
Age-feature regional eligibility is NOT used as request availability. SDK26.2
has notAvailable/invalidRequest errors; future errors yield generic error with
no age. No26.4API. Shared-client generation/enforcement remain unchanged.
Native source fixed-unverified; canonical031/910 are not closed.

**Native proof carried, not rerun:**I64Swiftchecks +14/14 exact Android normalizer interop;
plutil project/entitlements pass. Guarded unsigned Release archive succeeded
Xcode26.3(17C529)/SDK26.2, executable SHA
4692713e1c1b69356f8724c6de1ec98a27df85672f7b4002754121184ae5cc85.
42native snapshot files exact;152ordinary ccee4b3f assets and3privacy manifests
unchanged;family[1],minimumOS15,DeclaredAgeRange weak linked. Archive is
`.b6-builds/platform-sweep-native-r3-age/Rora-native-r3-age.xcarchive`;
not signed/installed/store-validated. Only AppIntents metadata warnings.
No D/P2/live proof. Evidence `evidence/native-r3-age/` includes input/source
hashes, archive receipt, synthetic signals, copied exact peer normalizer and
re-runnable interop harness. No dependency install. Binding refresh set EMPTY;
activationAllowed=false and3Vercel guardsfalse. No Main change.

**911 and phone stop:**installedRoraWKWebView/Safari feature detection remains
UNKNOWN. Prepared `encoded-transform-probe.js`, not executed. CachedLiveKit
2.17.2 checks RTCRtpScriptTransform OR sender.createEncodedStreams; no call or
media attempted, no encryption setting enabled. iPhone LOCKED: Xcode refused
WDA startup. No freshpreservation/tap/WI/flow/install. Stopped only this task's
startup processes, then `iphone stop`; runner/WDA/8100/9100 allabsent. Skills:
rora-iphone. Ledgerdelta0.704/717 physical follow-up remains open.
Owner action goes through ios-work (directive191), not blocked/adminretry.

**Native contract carry:**age-signal-2026-10-29.2 SHA
 d30b8188a0e6313b0a70d61439cddd83b74a382c72b19f4047ff7a0838700341 unchanged
sinceeeb15315;Androidbe9a22cealreadyregistersRoraAgeSignals/read. No contract
change/native merge inthisreview. Currentparentcontract.5 has #238documented
withoutwireversionchange;349combinedbindingsmatchsameAndroidtree.

**Owner decisions to retain:**904 optionA teen invites adult parent,bothconfirm,
eitherends;parent may loosen defaults inside legalrails;restoreonend;noidentity
vendor. Age/country testingmock/sandboxonly,neverrealminors.703SIWAafterO15;
O16disposable deletion onlyowner'sisolatedemulator/browser,never28/30. Toolchain
Xcode26.3/SDK26.2 onSequoia15.7.9;no26.4. Firstrelease no significant-change
notice;laternotices newer toolchain/cloud/Tahoe per release-age-checklist.md.
Ownercreatesstore recordsRound3;nevercreate/upload. Part5addendumnowinforce:
calls encrypted in transit and not recorded; no extra encryption guarantee
for calls/DMs, no recording/transcription/compositing/moderation of callmedia;
DMsserverreadable. Work906-912 onlyasdispatched. No install before releasegrant.

**Release1 complete:**ios-installed#1247/docs86fcb07a boundR662e3cf2;
server#1254/d87aef96 verified. Never repeat upload/remove/install. PS-3.12 and
PS-U.04 remainverified. Release2/store/seal andowneracceptance remainopen.

## 2. Next step

Publish this execution's ONE changes-required/server-review on1bc24f8a, then
stop. Server correctsA/B in the remaining012R3read-boundarygroup andpublishes
ONEsource;carryacceptedstoredhash/workreads,migrationguard,#238,R1/R2/R4 and
olderfacets. Noowneractionforcodecorrection. CoordinatororderswithCS1work.
Android thenincorporates correctedreviewedsourceONCE (stillbackend eeb15315),
contract.5/profile.7/shareCSP,exactlockfile,check_goordinarybuild andonebuildable
client-source. Eightbindingrequesthashesalreadymatch349combinedbindings;no
intermediaterefresh. Thenseparatecontractreview/iMacparity/bothphysicalproofs,
ownergrant. Priorclientpass#1362 appliesonly7f1d6b11. No installbeforegrant.

Unchanged ownerstep from#1403: unlockiPhone, leaveRoraMainFeedatsafestopping
point,confirmdonetocoordinator;approveUIAutomationonphoneifprompted. Never
requestpasscodeintext. Coordinatorholdsphysicalturn;noadminretry/repeatedinput.
Nextauthorizedphonework: freshaccount28/session/drafts/failed/pending/build
preservation,then911feature-onlyprobeininstalledRoraandcurrentSafari;nocalls/
media.704/717needreviewedclient,notoldccee4b3f.031/910nativebridge awaits
signedentitlement/provisioningandprovider/mock/sandboxproof;903physicalpending;
703O15/O16;700/701carry. Onlyowner'sisolatedO16accountusedfordeletion.

Release2stillneedsreviewedcombinedsources,portalbuild,ownergrantedmigrations/
liveverification,finalversionfloors/storeURLs/bothphones.025dependency,036O4
restore,origin/env/legal/providerfacts,GitHubCIcredential,prod-pinserver/owner
stepscarry. No productiondeploy/envchange/migrationapplythroughthisreview.

## 3. Open items and register IDs

18 findings:3P0/8P1/7P2. States unchanged:3open,8fixed-unverified,5deferred,
1accepted-risk,1duplicate.700/701 source+unsigned archive proofs remain
fixed-unverified;independent native reviews#1157/#1167 carry.703/R-016 is
openP0 (capability source accepted only).704 open for Android Main round.
717 openP1: exact old SERVER residue is now resolved by server READ ONLY
receipt at35a36bb9 (registry0,Resource0,Work refs0,stagedByAccount0);local draft
remains. Its status recovery is now accepted on source2c34e54a; local draft/client
proof remains. Owner decision stays fix,owner_decision_needed=false.

702 platform trust accepted.705/706/707/708/718 deferred unless final smoke
reproduces;707 gets one server log correlation.716 duplicates Android413.
715 records owner-deferred App Store registration, not a defect.709–714 retain their last local fixed-unverified register states; server#1254
now proposes verified from release1 reconciliation (carry the receipt, no new
phone action). Source passes and benign upload evidence carry. No real match test.

PS-3.01/.08/.09/.11/.13 remain in_progress as applicable;PS-3.18 stays implemented on source;
PS-3.14 implemented subsets carry (901 now accepted on source);
PS-3.12/PS-U.04 verified by server#1254. No store/seal completion inferred.031 native bridge now implemented on source; signed Apple responses UNKNOWN,
903 school window unverified;014 non-push consumers reviewed on source,904 R1/R2/R4 accepted on69f930c6 source;012 durable/hash reads now accepted on1bc24f8a; changing-offset reference/open-list group remains as above.904/#238 accepted onsource.
008/011 remain canonical peer P0s;011 source corrections now accepted, live verification pending. All unchanged Phase1 cross-checks carry.

## 4. Phone, preservation, build and ledger

**Prior r3 native task #1403 found the phone locked; this review made no phone attempt; no fresh preservation or UI access. WDA/forwards stopped. No phone access in earlier server reviews69f930c6/cd266dfe/bc7626fe/ef6d8c8a or client review7f1d6b11.** Last physical receipt release1-iphone-receipt.md:
ordinary app1.0.0(1),152/152ccee4b3f assets;ZIP
527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a.
R662e3cf2 client/native equal; no new build/install. Account28/persona1.
Last fresh preservation29Oct23:58:49Z→30Oct00:05:08Z: original five recovery
rows exact,2drafts/3oldfailed/0mutations;working/durable journal
`a29f619e919663ba6da52fccd528d20407bd87722d1845cc7911efed90f3210b`.
Push installation hint(v,id) refreshed through ordinary app reload;other push
hashes including owner unchanged. Returned Feed/BODY/0dialogs;WDA/forwards
stopped,lockfree. Future flow/install needs a new preservation read.

One benign AestheticVerse1/Only me post3488 published30Oct00:00:34.399Z,
image rendered,admission released. Media object8b2ec316-9d51-4ba5-bf81-571552876a5f.
Health ready/scans1/holds0→ready/scans2/holds0(global counters). Native Remove
00:04:01.675Z→20000:04:02.991Z;GET404 and own-profile0matches00:04:15.765Z.
All reversed. Receipt evidence/release1-attempt3/receipt.json sha256
55bd32ccc5ff23697dd8a6255ceb8e38bd07f184b022129c69bd614909379b94.
Never repeat delete. Prior failed attempt evidence retained;no resend.

337 removed;neutral reports7b819c68-2ede-4e19-b566-132a852236f9 and
6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73 resolved_no_action/restored.
Android owns336;do not touch.717 local draft:showcase:1:215:new,
`[sweep-test] iPhone media audit 20261029`,stagedMedia=null,no saved attempt,
Publishdisabled,no Discard in installed client. Uploadca58256e-0edb-4d0f-9c3c-009accc9efe6
not resent. Its server absence is now evidenced;Android still owns local cleanup.
Old failed rows2937/1849/1943 unchanged;empty thread2 draft0text/0files.

Prior ios-source#1160 unsigned Release archive,Xcode26.3/SDK26.2,exit0;
.b6-builds/platform-sweep-native-r2-701,3manifests/14types/2purpose corrections,
152ordinary assets,family[1]. Executable
83ce33a935d4fcdd3d29b40f1954b1b09f3fd7726052c2178700f0d2230c33e0.
Rora-native-r2-701.xcarchive is NOT installed/distribution/ASC proof.

## 5. What not to redo

No audit restart,historical suites,337/3488 send/delete,old failed-action retry,
direct draft erase,717 reupload,production SQL/env/deploy or Main changes.
Never replay0947aa67/20dcb1ce;preserve Photo312/event1917,Video323/event1928,
closed recovery. Never open parking files or print secrets. No main/prod-pin push.
No exportArchive destination=upload. Owner creates store records in Round3.
Five inherited untracked entries remain. Three Vercel deployment guards false.

Earlier context:final-findings.md,social-ledger.md,review reports. Server findings
pass#1138 at240c52d2;L1 source/disposable review passes carry. Phone receipt does
not certify a live block/match path or native picker/deep link. No owner acceptance
or batch completion claim. Only server seal-verified can complete the batch.
