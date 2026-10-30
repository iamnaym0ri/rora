# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE

**Phase 3 revision 2. imac-review-server, execution imac-mvvgqgu2-uaeb7,
completed; verdict CHANGES-REQUIRED on exact server source
`ef6d8c8a41a8a14381ee11d22f2653947babc42b`.** Input #1369, message
`d71224c3-ebab-402d-b44b-c12bf8c06de1`. Read `server-review-ef6d8c8a.md` and
`evidence/server-review-ef6d8c8a/verification.json` at this documentation
commit. On retry check for the owed verdict before doing any work again.
Current branch ios/platform-sweep; this turn's documentation base is
`cabe932ff3c7bf0094eed9008c5c0e773ff698c1`. No peer source was merged.

Last published iMac verdict before this turn: **#1352**, client-parity
CHANGES-REQUIRED on `7f1d6b11372b9754d3654a72270c2ae6a95df90b`, docs cabe932ff.
Last server-review PASS: **#1311**, exact
`eeb1531515f5dc205f9dce9e617fa4d8968caf42`, docs afd4c765. That pass carries;
this source is a 120-path delta (95 named server-territory paths, 2 root scanner
configs, 23 reports), reviewed in one pass, without phone or production access.

**Required server corrections, all reproduced:**
- R1 / PS-AGE-API-904: controls commit then apply outside the authority/revision
  lock. Public profile survives null-unlock + end, delayed apply after end,
  parent-account cascade; older apply overwrites newer private control.
- R2 / 904: data erasure precedes receipt and final authority lock. A record
  outage leaves erased data + absent operation; ending after authority read
  still permits erasure before the final 409. Need one atomic mutation/receipt.
- R3 / PS-SAFE-API-012: named item success closes notice with failed/manual or
  truncated copies. 201 copies -> 200 removed, outstanding 0, truncated true;
  retry is 409 closed. Needs durable continuation and truthful completion.
- R4 / 904: known reached time limit becomes null/allowed when usage refresh
  fails. Keep exits open; non-exempt content must not silently bypass policy.
No new canonical finding IDs. 904 partially fixed;012 openP0. No owner step.

**Evidence:** 97 focused Vitest;61 disposable SQL checks (18 links,15 controls,
9 takedown,19 audit-role);11 CI gate cases + history-scanner fixture all pass.
Reviewer SQL:2setup checks+7defect reproductions;2further takedown reproductions.
Actual PostgreSQL18.4/pgRestSubset, not Docker17/PostgREST. Audit HBA/port-only
adapter retained after initial Docker harness stop. Parent settings writer is
an injected SQL callback, as in the author proof; actual services/migrations
run. No native/client edit. Source blobs2782exact. Author whole-suite3530/3530
and Linux recovery17/17 carry as author evidence, not independently rerun.

**Accepted facets:**011profile refusal contract.7;014 nonpush consumers;
400shareCSP;056safeURLs;034scrubbed tracker;041maintenance alerts;048count-only
role;055/021/037CI+scanner+release gate. Source-only;904dependents need fixes.
No whole-source pass. Current source's4migration hashes (06/12/13/14) and
rollback proofs in integrity.json. All sensitive, apply at owner-granted R2;
live catalog/D-066 still required. No migration authored/applied live here.

**Binding/contract state:** fetched exact Android dcef355086aa84f4c830f3c55e61d3a92f11d4a2.
Server folded its cumulative8file request;all8hashes verified. Combined
serveref6d8c8a+Androiddcef3550 bindings349/349,activationAllowed=false.
This closes the source-side binding dependency from#1352, not client parity.
Parent-link contract.3,minor-mode.1,held-text.7 are source inputs;904 contract
needs R1-R4 reconciliation. Android is sole shared-client writer; do not edit it.

**Owner decisions to retain:**30Oct904 optionA=teen invites adult parent,both
confirm,either ends;parent may loosen Rora defaults within legal rails;restore
on end;no identity documents/vendor. Synthetic age/country signals only,never
real minors.703enableSIWA;O-15provider setup,O-16disposable deletion proof only
in owner's isolated emulator/browser,never28/30. Xcode26.3/iOSSDK26.2 on
Sequoia15.7.9;no26.4API. First release needs no significant-change notice;
later notices need newer toolchain/cloud/Tahoe and release-age-checklist.md.
Owner creates store records in Round3;never create/upload through this task.

**Release1 complete:** own ios-installed#1247/docs86fcb07a boundR662e3cf2;
server#1254/d87aef96 verified. Never repeat upload/remove/install. PS-3.12 and
PS-U.04 stay verified. Release2/store/seal and owner acceptance remain open.

## 2. Next step

Publish this review's single changes-required/server-review handoff, then stop.
Server corrects R1-R4 together, adds boundary proofs,refreshes only changed
bindings/migration proposal hashes,then new exact server-source for delta review.
No need to re-review accepted unchanged011/ops facets or rerun historical suites.

Android incorporates consumable server source and finishes904/014 screens,
profile.7/shareCSP;folds next cumulative bindings with its next client-source.
Prior client#1348 had102focused checks but ordinary build stopped on6bindings;
no artifact/install/physical pass. Server client-contract PASS#1362 applies
only to exact7f1d6b11,not laterdelta. After buildable source: resolve exact-lockfile
dependencies,check_go ordinary build, freshaccount28 preservation,in-place
install,physical keyboard/outer-scroll,safe-area,Back/return,VoiceOver/textsize.
Never certify new client by opening old installedccee4b3f.

Native continuation (separately dispatched) still needs031Declared Age Range
bridge and903proof;shared adapter correctly reports absent bridge unavailable.
703E2E needsO-15/O-16.700/701source/unsigned archive proofs carry. Release2
needs reviewed combined sources,portal build,owner-granted migrations/live
verification,final floors/storeURLs and both-phone proof.025dependency step,
036O-4restore,originlock/env/legal/provider facts,GitHubCIcredential and
prod-pin move are server/owner gates. No production operation authorized here.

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
PS-3.12/PS-U.04 verified by server#1254. No store/seal completion inferred.031 Apple facts UNKNOWN(O-15),
903 school window unverified;014 non-push consumers reviewed on source,904corrections remain.
008/011 remain canonical peer P0s;011 source corrections now accepted, live verification pending. All unchanged Phase1 cross-checks carry.

## 4. Phone, preservation, build and ledger

**No phone access in server reviewef6d8c8a or client review7f1d6b11.** Last physical receipt release1-iphone-receipt.md:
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
