# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE

**Phase 3, revision 2.** Task `imac-review-server`, execution
`imac-mvtyx8bg-7oxba`. Completed the exact-source delta review of server
**65d3093d641aa268ab91f2d24ea5395cd7b51c93** (#1201/message
`5eeb9d63-a39e-4a2d-b6a0-d16da7fdd79a`) against bd51af75 / #1194,
including 24dd6cee / 15057990. **Owed verdict: changes-required/server-review**,
bound to65d3093d. On retry, check whether the handoff was published; if only
publication is owed, publish it and stop. Read **server-review-65d3093d.md**
and **evidence/server-review-65d3093d/verification-results.json**.

Last published own handoff at turn start: **#1194**, changes-required on exact
bd51af75259bda440e1f469b8e3637b13f1587bf; docs/context commit
**24642749c30ab0fa6ebc1b85b7a2a6f055684e00**. Its four requests were addressed:
011 path/canonical profile screening,010 final serving checks/reveal scope,
002 recovery progression/dispatch,031 pinned Play mapping and wire fields.
Accepted subsets carry, including008/012 and the L1 pass#1181 on656d99b1.
Release1 proposal#1188 R662e3cf2 is independent; no deployment here.

Four current correction requests, all under existing canonical P1 IDs:
- **031 A, open:** ordinary unavailable/declined/error reports erase known
  minor status; routine reports clear revoked consent; an older adult report
  replaces newer minor status. Retain protective state until resolved.
- **031 B, open:** latest-per-platform installId loses Play correlation after
  an error or another active device's report. Preserve necessary associations
  for revocation, with purpose and lifetime limits.
- **031 C, open:** both completion handlers return authenticated201 when a
  known16-17 signal fails to store against an adult birthday. Preserve the
  new account but make protective state durable before unrestricted success.
- **903 D, open:** zone update failure leaves the previous valid zone trusted;
  malformed schema values are dropped and skip storage. Fix refresh/freshness.

Accepted source/fixture states:010 and002 proposed fixed-unverified;011/R-015
stays openP0 for previously disclosed remaining work.031/903 stay openP1.
Under16 dispatch confirms the already-disclosed restriction-enforcement gap;
carry it into part2b, not a fifth new review request. No new own register ID.

158 candidate regression checks pass (70Vitest+56Node+32profile),16 disposable
Postgres18.4 checks pass (07=9,08=7).11 independent reviewer fixtures reproduce
unsafe sequences (7age/correlation,2signup,2push).8 changed legal bindings
match; activationAllowed=false;3deploy guards retained. Three supplied hashes
match; migration hashes verified. No broad suite, phone, production, build or
install action. Native#1160 /6e4f6c57 remains source-reviewed in#1167.
Own branch ios/platform-sweep; five inherited untracked entries preserved.

## 2. Next step

Server: address requestsA-D in server-review-65d3093d.md together, with
sequence/failure tests and any revised disposable migration proof. Republish
one exact server-source. Carry all accepted subsets; do not rerun unchanged
05/06 deletion/takedown proofs. No new owner action needed for corrections.

Android: the wire mapping is accepted, but031 durable semantics and903 refresh
have pending corrections. No client-parity verdict is made by this task.
Native continuation: use the corrected031/903 contracts;703 E2E needs O-15
and isolated O-16, never account28. O-15 precedes a signed iPhone build with
the entitlement. ASC validation waits the owner's Round3 record; never
create/upload. Xcode26.3/SDK26.2 and release-age-checklist.md remain in force.

Release1=L1 only remains independent: owner configuration/grant, live/catalog/
D-066/deploy proof, benign phone uploads and prod-pin move remain release
steps. No readiness/acceptance inferred from this Round2 review.

## 3. Open items and register IDs

18 findings: 3P0/8P1/7P2. States: **3open,8fixed-unverified,5deferred,
1accepted-risk,1duplicate**. 700/701 moved to fixed-unverified using source
and unsigned archive proof.700 is independently source-reviewed in#1157;
701 correction independently passed in#1167. Neither is installed/ASC-validated. 703/R-016 remains openP0, native capability accepted in#1157 only. 704 is open
and authorized for Android's Main round; 717 is open with cleanup residue.

Owner Part4 decisions now recorded: 702 platform trust accepted for launch;
705/706/707/708/718 deferred unless final smoke reproduces them. 707 gets one
server read-only log correlation. 716 duplicates Android413. 715 is not a
defect: no ASC record by owner choice. 709–714 remain fixed-unverified for
live/release proof; original source passes carry. No new finding ID.

PS-3.01/.08/.09 in_progress; native metadata/checklist only. PS-U.04/PS-3.12 remain
in_progress: L1 review-pass #1162 is published under revision2;
live/phone checks remain outstanding. No PS-4 store
completion inferred from the local unsigned compile. 031/903 native work,
703 provider/E2E and final forms/signed validation remain outstanding.

Server008 deletion and011/R-015 remain canonical peer P0s. Historical APNs/
full F-WA7a/b proof, simulator UI resilience, cold-start/long-feed memory remain
bounded. Owner-deferred VO/granular CP audit is not reopened. All Phase1
cross-check and unrelated source/fixture passes carry.

## 4. Phone, preservation, build and ledger

**No phone access this turn.** No WDA startup, gesture, install, fresh device
read, OS/network/account change or social action. Last physical receipt remains
2026-10-29 04:35:59.815Z: account28;152assets=ccee4b3f; ordinary ZIP
`527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
Phone left on Feed shell/BODY/0dialogs, captured while loading; WDA/forwards
stopped and lockfree then. A future flow/install needs its own fresh read.

337 removed with one final cleared DELETE200 and native Back/reopen GET200;
no further removal. Both neutral reports remain resolved_no_action/restored:
7b819c68-2ede-4e19-b566-132a852236f9 and
6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73. Android336 already removed; never act on it.

**717 residue:** draft:showcase:1:215:new titled
`[sweep-test] iPhone media audit 20261029`; no Discard in installed client;
stagedMedia=null, no attempt, Publishdisabled. Kept, never reselected/uploaded.
Original upload `ca58256e-0edb-4d0f-9c3c-009accc9efe6` outcome UNKNOWN.
Preserve both until Android/server's decided recovery/cleanup path. All five
recovery values unchanged in prior final receipt; three old failed rows
2937/1849/1943 and Showcase row exact. Empty thread2 draft timestamp refreshed
only;0text/0files.2drafts/3oldfailedactions/0mutations. Working/durable journal
hash `a29f619e919663ba6da52fccd528d20407bd87722d1845cc7911efed90f3210b`.

Prior ios-source #1160's allowed check_go(ios-build) preceded an unsigned Release archive,
Xcode26.3/SDK26.2, exit0. Source/hash snapshot under
.b6-builds/platform-sweep-native-r2-701; no frontend build/sync.3manifests,
14types,exact2purpose corrections,152prior web assets unchanged,families[1].
App executable83ce33a935d4fcdd3d29b40f1954b1b09f3fd7726052c2178700f0d2230c33e0.
Archive Rora-native-r2-701.xcarchive is not installable/distribution proof;
no signing/provisioning/ASC pass. Build source hashes verified after archive.
No bound native file; activationAllowed=false;3deploy guards unchanged.
Prior13-type archive/report at107c8d607 is historical and retained.

## 5. What not to redo

No audit restart, historical suite reruns,337 send/report/unsend, old failed-action
retry, direct draft erase,717 reupload, production SQL/env/deploy or Main changes.
Never replay0947aa67/20dcb1ce; preserve Photo312/event1917,Video323/event1928
and the closed recovery proof. Never open parking files or print secret values.
No main push. Do not retry the historical exportArchive validation command that
requires destination=upload. Owner creates records in Round3; no upload.

Earlier evidence remains in final-findings.md, social-ledger.md and review
reports. Prior server findings pass#1138 at240c52d2; old L1 source/disposable
proofs carry. This turn changes no runtime auth/filter/notification code.
MAIN UI TOUCHED:none. Skills used:none. This turn writes review reports/evidence/context only; native files and own
register states/counts are unchanged. Social ledger bytes unchanged.
