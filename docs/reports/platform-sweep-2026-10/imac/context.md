# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE

**Phase3 r3 / imac-review-server `imac-mvx18wu6-un77p`: COMPLETE;
REVIEW-PASS server-review on bea6b2a7ae93dd6a493eae3ced2c55c7e90e9f21,
one handoff owed after this docs commit.** On retry check whether this execution
already posted; publish only an owed verdict, then stop. Last published review
#1601 was CHANGES-REQUIRED on 37f15ac0; this delta resolves its only blocker721.

Input#1604, causation096db16e-8ce3-4961-9d68-1fb1f68e95fa; fetched exact candidate
onserver/platform-sweep-r. Reviewed ONLY37f15ac0..bea6b2a7:5files, rollback SQL,
its proof, source report and2proof logs. Read `server-review-bea6b2a7.md` and
`evidence/server-review-bea6b2a7/` first. All5 validated artifacts match hashes.

PS-SEC-DB-721 is now fixed-unverified for release, independently accepted C/D:
ACCESS EXCLUSIVE before guard, held to COMMIT through DROP and ACL restoration.
Exact unmodified single-query rollback waits for writer, then refuses P0001;
column/value retained.16/16 candidateSQL steps pass including read committed,
repeatable read, serializable, lock timeout55P03, retained lock/late writer42703,
and lock-removed negative control. Local startup-only adapter uses cached
PostgreSQL18.4 (Docker unavailable), exact SQL/proof assertions; authorPG17 proof
separate. Both disposable clusters stopped/removed. No production application.
Rollback hash9df8429ac84dafc2e70a54d8cab35b3f7bf61c0b5943afeca6bd48adc803fc34.
Forwardfa181832 unchanged. No auth relaxation or secret introduced.

Accepted #1601 F1/F2/062/forward21/non-use proof carry; broad suites not repeated.
Client/native/worker/admin/dist/infra/.github/shared trees identical to37f15ac0;
349bindings andactivationAllowed=false carry by byte identity. CI read is recorded
in evidence/server-review-bea6b2a7/ci.json: Baseline, Security Node Suites(PG17),
Legal and tracked-source scan PASS; backend whole suite/history scan still running.
Full green CI not yet corroborated; release gate remains, source verdict passes.
PS-3.01/3.11/3.16 remain in_progress: this clears the source blocker for2.1
assembly, not live Apple login/revocation or release verification.
No phone/build/install/archive/production/user-email/social action. Five inherited
untracked entries preserved. MAIN UI TOUCHED:none. Skills used:none.

### Current native source (separate from this server review)

Current source: one native delta from reviewed
`2f5ea072a27f21cf2c1786af13b683bcd01112d2` / server pass#1442. Only
`rora-frontend/ios/App/App/PrivacyInfo.xcprivacy` changes (+13 lines): optional
TAKE IT DOWN PhoneNumber, linked=true, tracking=false, AppFunctionality; exactly
matches EmailAddress settings. Manifest SHA256
`2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee`.
All other41 native files identical; both Apple entitlements unchanged. No bound
file or shared-client edit. Main UI untouched. No skill needed.

Input release-findings#1592 (`b08e382e-f798-4b88-ac76-60f2a10aee23`), exact fetched
R85b10e22; coordinator explicitly approved only this P3 / supplemental701.
Read `release21-privacy-phone.md` and `evidence/release21-privacy-phone/` for native source.
`plutil -lint`, semantic/delta assertions and gated generic-iOS Debug compile PASS
(Xcode26.3/SDK26.2, CODE_SIGNING_ALLOWED=NO). Bundled manifest exact;3 manifests,
15 aggregate categories; family[1];42/42 native inputs exact. Two AppIntents
metadata-skip warnings, no errors. Build artifacts under
`.b6-builds/platform-sweep-release21-privacy-phone/`. No install, archive, upload,
provisioning change, Apple record or phone access. No user email or social action.
The new facet is fixed-unverified; server review#1600 passes35b27392, later combined/store build still pending;
original701 release2 installed evidence#1588/#1591 carries independently.
PS-4.04 remains in_progress. Five inherited untracked entries preserved.

### Carried release2 phone receipt (not re-inspected this turn)

Read `release2-iphone-receipt.md`, `evidence/release2-85b10e22/receipt.json`, then
`social-ledger.md` for phone preservation and installed state. Do not repeat that
build/install/upload/removal. Release2.1 compile is unsigned and NOT installed.

**Exact installed R:** `85b10e22ccc7936024b58d116487b95e304f324a`
(`server/platform-sweep-r`; fetched head9cf3b145 is a later receipt, NOT the build).
R includes server8736a8b3, clientcfb9e32d, reviewed native
`2f5ea072a27f21cf2c1786af13b683bcd01112d2`, legal v2/interim notice.
One ordinary signed Debug1.0.0(1) build and one in-place install on iPhone11/iOS27.
Xcode26.3/SDK26.2, family[1], both Apple entitlements, deep-strict signature.
All349 source bindings match; activationAllowed=false. All42 native files match
reviewed source. All154 installed web assets match. No product edits in the release2 install turn.
Normal origin https://rorasocial.com; capacitor://app.rorasocial.com.
Entry assets/index-OvvtaXrf.js.
App ZIP SHA256 `1c7189f43a6145a02d335abd4cb291f18fa1a2d658b003a964374d364c8cee9f`.
Executable `b96b96aa91b44199d0ca6161002f942cc0324026f2e4a80b6450ede10a5cac5b`.
Debug dylib `ab2cb16c18bb05d359aea2d0c036845653a2a4d4f8b34e55c334e384c74cf5a5`.
Artifact `.b6-builds/platform-sweep-release2-85b10e22/Rora-85b10e22.app.zip`.
Build is development signed; no App Store archive/distribution/validation claim.

**P2/I live image:** ONE fresh generated two-colour PNG,144×144/422bytes,
caption `[sweep-test] iPhone Release 2 20261031`, existing AestheticVerse1,
account28/persona1/Only me. POST21:51:34.112Z, HTTP20021:51:36.171Z, post3491.
Initially review, then current admission released/visible/full; own native view
renders image21:52:54.835Z. ONE native Remove21:53:42.112Z; GET404 and own list
33rows/zero matching ID/caption21:53:58.743Z. DELETE response not captured because
Inspector closed; do not claim an HTTP status or resend. No separate uploadId
exposed; media entry7cb3b02f-c5bc-4220-8e83-ac5a433cb7c2 and object
bd4f242a-0eaa-4735-8a14-62c4275e47e2 are distinct. Original input hash1fa14bb7,
server media hash9a6944ef; never conflate. All new social content reversed.
File placement and exact cleanup route setup were Inspector I, not picker proof;
publish/open/removal native P2. No live failure/match or other-account action.

**Fixed-flow receipt:** native Settings lifecycle dialog focus/Close passes onR:
outer0, feedback bottom465.05 within508 keyboard viewport, Close48×48. No text,
password, code, deletion/deactivation submitted. Unchanged largest-text and720
opt-out physical evidence carries#1548/#1580 with exact source equality.
Local704/719/720 now verified (scoped evidence; server reconciles canonical
register). No fresh live opt-out setting/probe or accessibility setting change.
MAIN UI TOUCHED:none authored. Skills:rora-iphone.

## 2. Next step

Server/coordinator assemble release2.1 from reviewedbea6b2a7. Carry F1/F2/062,
forward21/non-use proof from#1601; use corrected rollback9df8429a in proposal.
Owner grant, exact combined-R CI gate, forward application and live verification
remain separate; never execute rollback against a token-bearing production table.
Assembly still owes off-site backup, website-only backup wording and PhoneNumber
store-forms note. Separate PS-SEC-DB-063 (server P2, older rollback pattern) is
for coordinator scheduling, not part of this narrow pass. No shared client action.

Separate native35b27392/#1595 passed server#1600; incorporate PhoneNumber into
appropriate combined/store build. No shared bindings changed. Owner App Store
record/archive validation remain separate; never create/upload. Provider703
and O16 deletion/revocation proof remain separate; never delete accounts28/30.
Android#1603/391f0d4f is a separate2.2 contract checkpoint, not scope of this turn.
No owner step required for this verdict; publish one PASS then end, no wait/poll.
No user email without specific approval.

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
  implemented/compiled, independently reviewed#1600 and uninstalled. Final store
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
- serverbea6b2a7 PASS owed this execution;#1601 accepted F1/F2/062/forward carry;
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

## 4. Phone and preservation — last observed (unchanged; no access this turn)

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
