# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE

**Phase 3, revision 2.** Task `imac-review-server`, execution
`imac-mvtxmmpn-e67dj`. Completed the exact-source delta review of server
**bd51af75259bda440e1f469b8e3637b13f1587bf** (#1189/message
`adc1d018-e039-4916-8fda-646488f87277`) against fa6070fd / #1168.
**Owed verdict: changes-required/server-review**, bound to bd51af75.
On retry, check whether this handoff was published; if only publication is
owed, publish it and stop. Read **server-review-bd51af75.md** and
**evidence/server-review-bd51af75/verification-results.json**.

Last published own handoff at turn start: **#1181**, review-pass on exact
656d99b1 (L1 identity carry), docs commit
**7c17734462192be1e6c781cb0b9b0369cfec993e**. That pass remains valid.
Release1 proposal #1188 is R662e3cf2, server-only; nothing here deploys it.

Current findings to server, by canonical ID (no duplicate own register rows):
- **011/R-015 stays open P0:** profile..bio passes the new gate but normalizes
  to profile.bio in the writer; the canonical Channel Hub profile/me save
  accepts the canary unscreened. Preserve revision and retained receipt rules.
- **010 proposed open P1:** blur response skips final authority recheck;
  original response recheck misses a newly required blur/root reveal. Also
  reset portal reveal state on subject/admission/revision navigation (source).
- **002 proposed open P2:** repeated bounded ticks starve later missing jobs;
  a requeue failure prevents the existing-job worker dispatch.
- **031 stays open P1:** wire contract lacks Play installId correlation; pin
  SDK and status mapping (current official 0.0.4 docs, old verified/supervised
  guidance is unversioned). This is a contract correction before integration.
- **903 stays open:** policy fixtures pass; implementation and coordinator
  statutory-window confirmation remain.

Accepted #1168 corrections: forwarding source text, staged Look Into gate,
receipt probes, opaque term IDs, takedown clock, 011/012 open statuses, migration
06 sensitivity label. Standard profile settings and identity error refusal
pass. Prior008/012 intake and disposable SQL proof carry. Migration06 changes
comments only.12 bindings verified, activationAllowed=false,3guards retained.
161 candidate Vitest checks +18 media checks pass.6 isolated reviewer
reproductions confirm the defects; one schema probe confirms missing installId.
No broad suite, production, phone, build or install action.

Native source **#1160 / 6e4f6c5708ca08b6eea7a35ef070f8fe662fcaf2** has server
review-pass **#1167** (701 corrections;700/native703 acceptance carries).
Own branch ios/platform-sweep, base1023f9a1; five inherited untracked entries
preserved. This turn writes only reports, fixtures/evidence and context.

## 2. Next step

Server: address the coherent delta findings in server-review-bd51af75.md and
publish a new exact server-source. Carry all accepted subsets; don't rerun the
unchanged deletion/takedown SQL proofs.002/010 need implementation, so proposed
states revert to open.011/012 already remain open. No new owner action needed
for these review corrections.

Android: current Round2 client work is context only, not client-parity input.
Coordinate 031 contract before implementing its bridge; Google revocation
mapping is a public API fact, console configuration is separate.
Native continuation: implement iOS031/903 after the corrected contract is
consumable;703 E2E needs O-15 and isolated O-16, never account28. O-15 precedes
a signed iPhone build carrying the entitlement. ASC validation waits the owner's
Round3 record; never create/upload. Xcode26.3/SDK26.2 decision and
release-age-checklist.md remain in force.

Release1=L1 only remains independent: owner configuration/grant, live/catalog/
D-066/deploy proof, benign phone uploads and prod-pin move are release steps.
Do not infer readiness or acceptance from this Round2 source review.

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
