# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE — 1 November UTC, server review

Phase3 r3 / imac-review-server `imac-mvx8s96h-ja4r8` completed the source review.
**CHANGES-REQUIRED** on exact server-source #1638
3bcc2c8017e6338ce4e90bdb91bbbb353e511a06, server/platform-sweep-22-r,
base liveR2.1 78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd.
Causation3bab45fc-a4d0-44a4-9003-af15b9a73dc7. This docs commit's one
server-review handoff is owed; after posting its sequence is on the board.
Prior phone handoff: ios-release a2 blocked at8ab8ad5e; source pass#1606 carries.
Read server-review-3bcc2c80.md + evidence/server-review-3bcc2c80/ first.

## 2. Next step

Server addresses the ONE delta verdict: PS-SAFE-API-723 (P0 incomplete/unknown
withhold list permits bytes),724(P0 moderator blur bypass),PS-SEC-API-725
(P1 room status lacks current read authority),PS-FUNC-API-726(P1 deleted Hub
receipt falsely permits resend),PS-SEC-DB-727(P2 re-withhold loses release audit).
R1-R4 block; R5/P2 is actionable but not independently release-blocking.
Review only corrections on the next assigned source; no waiting/polling.
Accepted unchanged facets: migrations22/23/24 guards/ACLs, owner-only OFF switch,
rollback races including063, optional per-owner prescreen, seven-day backup
notice wording, workerCI. D80/80 on localPG18.4; I64/64 focused +3 API repros
and fenceHTTP proof; worker6/6. Recovery suite root/unshare setup unavailable.
Final exact-head CI all required jobs green. Local dependencies reused from a
different cached lock (versions in evidence); this is not an exact-lock install.
349 source bindings all match;12 refreshed,activationAllowed=false. Client/iOS
identical toR2.1. No backend/shared-client/native changes authored. Five inherited
untracked entries preserved. No fresh iPhone, production or owner acceptance.
An exploratory import-path concern was WRONG (missing fixture env), withdrawn;
defaultDb import is proven valid. Do not turn it into a finding.

## 3. Current phone state and separate next release task

Last actual phone read/install is the historical checkpoint below: exactR2.1,
account28, original drafts/actions intact plus the uncertain Aesthetic draft.
No device action this review. IMPORTANT server#1632 authoritative outcome:
722 attempt1 NEVER reached the API (only CORS preflight);0stages/admissions/jobs,
no server write, no server cleanup. The old request to correlate it again is
superseded. Keep the draft. On the separately dispatched ios-release retry,
record attempt1 as not received/no server write in the ledger, freshly inspect
preservation and working connectivity WITHOUT changing settings, then ONE new
generated Only-me post as authorized in the latest directive. If it times out,
stop (no third attempt) and record client timing; then publish the scoped
receipt for#1608 as instructed. Never rerun install-once.py or publish-once.py.
No install needed simply because this review ran.703/O16/provider proof,
717 scoped cleanup, final store archive/validation/legal gates remain separate.

## 4. What not to redo / preservation

All old review passes and phone preservation details below remain evidence;
the latest resume above controls task/source/next action. Do not repeat completed
R2.1 installation or original uploads. No product work outside iOS territory.
No main/prod-pin push, deploy, env/productionSQL, real child-safety tests, phone
network/logout/account switch, calls or user email. No new owner step needed
for this server correction. MAIN UI TOUCHED:none. Skills:none.

## Historical phone checkpoint (superseded by resume above)

Phase3 r3 / ios-release `imac-mvx4597b-nnbuh`, retry a2: **exact R2.1 installed;
image smoke/reversal incomplete (new P1 PS-FUNC-IOS-722).** Read
release21-iphone-receipt.md and evidence/release21-78a8a608/receipt.json first.
A2 blocked handoff is owed after this docs commit; check this execution's board
messages before doing anything. A1 blocked#1624 at docs d9cdb577 is superseded
for phone availability and installation only. Prior reviews#1606/#1600 carry.

Exact R78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd, inputs#1608/#1617/#1395;
causationdc6e6285-317a-4ec4-9610-1eb59475a942; refserver/platform-sweep-r.
Fetched exactR; source and all input artifact hashes already verified in a1.
R2.2 WIP is context only: never incorporate without a new assignment.

Owner retry found unlocked idle Feed/account28, old R85 bundle URL, no prior
install marker. check_go approved WDA and ios-install with state_verified.
Saved signed Debug1.0.0(1), Xcode26.3/SDK26.2, family[1], both Apple entitlements,
ZIP62204098e178e3c311140f966110b68020e3a688c9620da467c648dfaee20cb1 reused;
ONE in-place install succeeded. No app rebuild. Current bundle URL:
file:///private/var/containers/Bundle/Application/36E85CD1-3822-4F68-9B1B-BFD6B9CF8CB9/App.app/
Actual installed manifest read through native Filesystem bridge:15types,
PhoneNumber present, SHA2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee.
All154 installed webassets match signedartifact. Native42files equal35b27392,
349bindings valid,activationAllowed=false,3Vercelguardsfalse. No product changes.

Artifact stays .b6-builds/platform-sweep-release21-78a8a608/Rora-78a8a608.app.zip.
Appsha00f8b4c541015c7b9638ad7c016e81017097e1c8af1dbacb5eb3915ed34c7259;
dylibc4fa43b08112d3495cf88cc45c2cadf3af3b06427b42cdcff0a9eae2ecbb9809.
install-attempt.json/install-receipt.json and publish-attempt.json exist.
**Never rerun install-once.py or publish-once.py.**

722: ONE native POST /verses/aesthetic/posts/create at2026-11-01T01:14:15.822378Z,
cancelled01:14:27.826468Z, noHTTPresponse/postId/uploadId. Account28/persona1,
existing AestheticVerse1,Onlyme,caption [sweep-test] iPhone R2.1 20261101.
Generated144x144 two-colour PNG hash8057b695656a84ae047134e3807b6336c5723dc2ad4b2ce7c96559934214e714.
UI Can’t reach Rora/Retry. Never pressed Retry; it builds new FormData/new
Idempotency-Key, without durable Aesthetic operation recovery (Reader-only).
2own-list reads show33rows/0captionmatches (JS200/wire304); not no-write proof.
No ID or reversal. Server-side cause unknown. Do not claim duplicate or exposure.

## Historical phone details (last physical read; see current next step above)

Server read-only correlation by account/Verse/UTC/route/caption/filehash must
return authoritative object/post/hold IDs or no-write proof before scoped
cleanup. Coordinator routes722 to server/android (check overlap with R2.2).
Any production cleanup write belongs in an owner-granted release. Retry this
execution only for missing authoritative reconciliation/cleanup/benign proof;
do not reinstall, resend, attach again or manually erase a journal row.
The required publish/reversal task cannot yet be certified; blocked fallback
holds ios-installed/release-verification until complete. No new product fix by
imac in other territories. Owner retry after recovery input, not elapsed time.

Final01Nov01:18:33.545Z Feed/account28/me200/BODY/no dialog. Original5rows and
push hashes exactly unchanged. Fresh preinstall working=durable
241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f.
Only extra row is OWN uncertain draft:aesthetic:1:1:new:caption,private,
missingFiles=[sweep-test-colours.png]. Exact row saved uncertain-draft.json.
Final working=durable892c1d37e1b2ce7abd10dbaeb795df88eb77c8328e1f621fa53b1bf9120228e3;
counts2drafts/3failedactions/1original717mutation. Keep this uncertainty intact.
Used Inspector same-origin returnFeed to avoid dirty-discard handler, then
nativeFeed tap and fresh read. Not nativeBack proof. File setup was Inspector
NativeFileInput, not nativepicker. WDA/forwards stopped; Simulator shut down.

Signed-out screenshots DONE in a1: signin-web-simulator.png (Safari live) and
signin-r21-simulator.png (ordinary exactR app), all3providerbuttons,whiteApple/
logo/ContinuewithApple. No provider/consent taps or AppleID. Don't repeat.
703 real login/revocation remains separateowner-present O16step. No phone logout,
accountswitch,networkchange,calls,useremail,storeupload,legalactivation/deploy.
MAIN UI TOUCHED:none. Skill:rora-iphone. PS-3.11/3.16/4.04 remainin_progress.
Five inherited untracked entries retained; no reset/clean. No owneracceptance.

## 3. Open items, decisions, review state

- Local findings22:3P0/11P1/8P2;9fixed-unverified/3open/3verified/5deferred/
  1accepted-risk/1duplicate. JSON is authoritative locally; canonical register
  reconciliation belongs to server/coordinator. No owner acceptance or seal.
- 704/719/720 scoped iPhone verified as above. Prior implementation/review facets
  unchanged; no broad suites rerun. 716 duplicates413.
- 717 OPEN: original ShowcaseVerse215 sweep draft/upload
  ca58256e-0edb-4d0f-9c3c-009accc9efe6 retained as non-expiring mutation.
  Server absence proof previously accepted. Last UI Check image31Oct02:17:35Z on
  olderclient returned404 without receipt; Publish/Discard disabled. This turn
  did NOT use newly live route or clean this row. Await a separate assigned
  status-first cleanup; never manual erase/reupload/blindretry.
- 722 OPEN P1: see resume; one Aesthetic create timed out, uncertain own draft retained. No retry/cleanup until server correlation.
- 721 fixed-unverified/P1: corrected and independently accepted C/D atbea6b2a7; source blocker cleared, release application/receipt still separate.
- 703 OPEN: native capability signed/present; provider login and O16 deletion
  revocation proof separate. No Apple consent tap this turn. Only owner-created
  O16 disposable account on emulator/isolated browser, owner signs in; never28/30.
- 700/701 prior source/archive/installed facets carry; newPhoneNumber is now
  installed and actual manifest bytes verified on R2.1; independently reviewed#1600. Final store
  validation remains separate.715 store registration owner-gated.702 accepted.
- 031/910 native age bridge signed; consent presentation evidenced earlier;
  complete provider/store enforcement unverified. Age/country tests mocks or
  sandbox only; no real minors.903/904 server/shared proofs carry separately.
- 705/706/707/708/718 deferred unless final smoke reproduces; none reproduced in
  this scope.707 one server log correlation remains as previously recorded.
- 911 current iPhone API-presence proof carries: iOS27 WKWebView andSafari27
  expose RTCRtpScriptTransform, sender/receiver.transform,Worker/TransformStream/
  crypto.subtle; old createEncodedStreams absent; LiveKit2.17.2 predicate true.
  No call/media/worker/key proof. Calls encrypted in transit and not recorded;
  DMs server-readable. No media inspection feature or encryption mode enabled.
- CS4/NCMEC awaits confirmed interface; deferredCS6 follows separate assignment.
  This private upload is not a recipient-delivery latency benchmark.
- 904 optionA: mutual consent teen/adult parent; either ends; no identity vendor;
  exact described method only. No real parent linking performed by iMac.
- Toolchain fixed: Sequoia15.7.9, Xcode26.3/SDK26.2. Never use SDK26.4 APIs.
  First app release no significant-change notice; later notices require a newer
  toolchain/cloud/Tahoe per release-age-checklist.md.

Review identities to carry without repeat:
- serverbea6b2a7 PASS#1606;#1601 accepted F1/F2/062/forward carry;
- native35b27392 PhoneNumber PASS#1600;
- server8736a8b3 PASS#1575; final clientcfb9e32d contract#1579/parity#1580;
- native2f5ea072 PASS#1442; productfa7b653b settings hold + earlier031 bridge;
- server7bff04a5#1539/#1557 and earlier source/disposable proofs carry unchanged;
- old R68c9945a was CI-red and never deployed; R85b10e22 supersedes it;
- release1#1247/docs86fcb07a boundR662e3cf2; server#1254 verified. Don't repeat
  that benign upload/post3488 cleanup. PS-3.12/PS-U.04 already verified.
BOUND FILES FINAL:yes;349bindings at installedR. New native manifest path is
unbound. Reviewed server37f15ac0 changes only the worker binding;349/349 valid.
No binding or shared/legal edit authored in this review.


## 5. What not to redo

No repeat R85 build/install/post3491/DELETE, R1post3488/337 cleanup, original717
upload, old failed shares2937/1849/1943, or legitimate emptythread2 draft.
Never replay0947aa67/20dcb1ce; preserve Photo312/event1917/Video323/event1928.
Never redeploy79b56524/4d2327da. No main/prod-pin push, production SQL/env/deploy,
phone logout/accountswitch/uninstall/data clear/network change/calls/video.
Never open docs/parking* or print secrets. No user email without specific yes.

**Retired harness:** the #1548 live-origin iframe fixture harness temporarily
emptied the working journal while durable original5rows survived. Normal reload
restored originals; evidence in client-parity-cc2bb412/retry-a2. Never reuse that
harness on an owner phone without separate disposable-device isolation proof.
No harness was used this release turn.

Historical detailed pointers: client-parity-cfb9e32d.md, client-parity-cc2bb412.md,
server-review-8736a8b3.md, native-settings-keyboard-a4.md,
phone-followup-911-717.md, final-findings.md, social-ledger.md and report.md.
This context supersedes their historical installed-build/next-step statements.
