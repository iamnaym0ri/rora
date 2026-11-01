# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE

Phase3 r3 / ios-release `imac-mvx4597b-nnbuh`: **R2.1 built; physical installation
pending a fresh safe stopping point.** Read release21-iphone-receipt.md and
`evidence/release21-78a8a608/` first. One BLOCKED handoff is owed after this docs commit; on retry check whether it
posted. The only remaining prerequisite is the physicalphone safe stopping point. Last completed handoff#1606 passed
serverbea6b2a7; native35b27392 passed server#1600.

Inputs#1608 release-source and#1617 deploy-verified, R
78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd, source refserver/platform-sweep-r.
Causationdc6e6285-317a-4ec4-9610-1eb59475a942; phones-available#1395.
Exact R fetched; all4 release artifacts and3 deploy artifacts hash verified.
No review repeated. Release2.2 work is context only; do not incorporate it here.

Native R tree50736967 =35b27392;42/42 files exact after sync.349bindings valid,
activationAllowed=false;3Vercel guardsfalse. Only frontend delta from installed
R85b10e22 is PrivacyInfo.xcprivacy. No product edits this turn.
Ordinary signed Debug1.0.0(1), Xcode26.3/SDK26.2 build passes. Signature deep/strict,
family[1], both Apple entitlements.15collected types across3 privacy manifests,
PhoneNumber included; manifest2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee.
All154 webassets byte-identical to prior installedR85 build. npm ci exactlock
2105a67b and ordinary mobile build pass; two inherited AppIntents warnings only.

READY ARTIFACT: `.b6-builds/platform-sweep-release21-78a8a608/Rora-78a8a608.app.zip`
sha62204098e178e3c311140f966110b68020e3a688c9620da467c648dfaee20cb1.
App00f8b4c541015c7b9638ad7c016e81017097e1c8af1dbacb5eb3915ed34c7259;
dylibc4fa43b08112d3495cf88cc45c2cadf3af3b06427b42cdcff0a9eae2ecbb9809.
Source/app/DerivedData in same task-specific build folder. Reuse on retry; do
not rebuild or repackage a different artifact. verify-build.py refuses if ZIP
already exists. signed-build.json is the hash/manifest record.

PHONE STOP: first01Nov00:51Z native screenshot was Mail. No safe stopping point;
background Rora Inspector attempt found no page. No tap/activation/install/flow/
account or storage/network change. WDA+forwards stopped. Private capture kept
only in .b6-builds. Asked owner to leave phone unlocked on RoraFeed and confirm
free; no affirmative answer yet. User asked status; answered, work continued.
No fresh account/draft read completed. Last installed/confirmed state is R85
receipt below; never represent historical preservation as today's check.
No social action, no upload or reversal this turn. No user email. No AppleID,
provider or consent tap. MAIN UI TOUCHED:none. Skill:rora-iphone.

SIGNED-OUT SCREENSHOTS COMPLETE: clean task-owned Simulator
D2629951-22D9-47A7-980A-A21B9EF6FA6C(iPhone16/iOS26.3) now shut down. Both Safari
app.rorasocial.com and exactR2.1 ordinary app show all3buttons,whiteApple/logo/
ContinuewithApple. No provider or consenttap, noAppleID/account. Screenshots
`signin-web-simulator.png` and `signin-r21-simulator.png`; artifact JSON verifies
all154simwebassets and15-typemanifest equal signedphysicalartifact. InitialSafari
2-buttonstate did notpersist; no persistentwebfinding. No physicalphone proof.
Desktopremoteautomationdisabled;settinguntouched. No uploadorstoreaction.

## 2. Next step

Owner leaves iPhone unlocked on RoraFeed and confirms it is free, then retries
this execution. Before install: skill, fresh screenshot and account28/me200,
all drafts/failed actions/pending work hash-and-shape read; compare immediately
preinstall baseline, not stale R85 hash if owner legitimately changed a draft.
check_go ios-build if starting WDA;check_go ios-install directly before install.
Use READY artifact above. No uninstall/logout/accountswitch/networkchange.
Evidence helpers are ready in release21-78a8a608; install-once.py requires
freshinitial+preinstall reads and oneattempt marker. It has not run.

Then exact installed manifest/build/asset receipt, one newly generated two-colour
image in existing AestheticVerse1, account28/persona1,Onlyme,[sweep-test]newcaption;
status-first once-onlypublish and nativeRemove, prove GET404/listabsence, ledger.
Use priorR2helpers as pattern; never replay their hardcodedpost3491. Finalaccount
and recovery hashes equal freshbefore,Feed,no keyboard/modal;stopWDA. PublishONE
installed/ios-installed boundR2.1 toserver (not ios-source). No realAppleID or
consent;703provider/revocation remains separateowner-presentO16step.

No owner answer/time passing is permission. If no safe point, preserve built
artifact and publishblocked; exact ownerstep+adminretryimacimac-mvx4597b-nnbuh.
PS-3.11/3.16/4.04 remainin_progress; screenshot portion complete; no owneracceptance/storearchive/seal.
Store record stillownercreated; nevercreate/upload. No useremail withoutspecificyes.

## 3. Open items, decisions, review state

- Local findings21:3P0/10P1/8P2;9fixed-unverified/2open/3verified/5deferred/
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
- 721 fixed-unverified/P1: corrected and independently accepted C/D atbea6b2a7; source blocker cleared, release application/receipt still separate.
- 703 OPEN: native capability signed/present; provider login and O16 deletion
  revocation proof separate. No Apple consent tap this turn. Only owner-created
  O16 disposable account on emulator/isolated browser, owner signs in; never28/30.
- 700/701 prior source/archive/installed facets carry; newPhoneNumber is now
  implemented/compiled, independently reviewed#1600 and in the READY R2.1 signed artifact; not installed. Final store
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

## 4. Historical R85 phone preservation (carried; not the current fresh read)

Final31Oct21:54:30.798Z account28/me200, MainFeed, BODY/no dialog/keyboard.
All5 rows exact before/installed/final:1draft/3failed/1old717mutation.
Working=durable SHA
`241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f`.
Push hashes exact. VoiceOver/text-size/network/account settings untouched.
Automation, runner, both forwards STOPPED; lock free. Initial postinstall route
was own profile; no owner-use evidence or consent prompt. ReturnedFeed natively.

Artifacts and private captures under `.b6-builds/platform-sweep-release2-85b10e22`.
Private screens/storage are not committed. Evidence folder has hash/shape-only
preservation, signed build/install, allasset hashes, network paths/status only,
Settings keyboard screenshot, generated PNG and one-upload/reversal receipt.
Five inherited untracked entries remain; do not clean/reset them.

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
