# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE

**Phase 3, revision 2.** Task `imac-fix`, execution `imac-mvtu1hxr-0edvm`.
Owner fix-plan #1146 (`c712203f-6675-49eb-982e-263a3f04224d`) authorizes the
Part 4 fix plan. Native metadata set completed; publish **ios-source** from
this commit. Read **native-r2-metadata.md**, **release-age-checklist.md**, and
evidence/native-r2/{build-inputs,source-verification,archive-verification}.json.
If retrying after this source was published, do not rebuild or repeat edits.

Last completed own handoff **#1140**, source
`d093fd9f8a28faf7b696fd75aeba4947238a5a80`, is this turn's base. Android
crosscheck-ios **#1142** passed it; Phase 1 is closed. Current handoff sequence
is assigned on publication; its context and artifacts are at its source commit.
Branch `ios/platform-sweep`; original sweep base
`1023f9a1f3dbc62a0d32963a267a15183f731a7f`. Five inherited untracked entries
remain untouched except a new self-contained directory beneath .b6-builds.

## 2. Next step

Server: independent **ios-review** of this exact source. Four native files:
iPhone-only App/extension in both configurations, remove iPad orientations,
four evidenced privacy collection types, app Apple sign-in entitlement/capability.
No Swift/shared-client/backend/dependency change. SceneDelegate outer-scroll
hold, signing settings and original entitlements remain intact.

Continue native 16-1/031 and 903 once server/Android's consumable common age
signal and device-timezone contracts are supplied. Current SDK supports age
bounds/provenance/declined and 26.2 eligibility; it lacks newer 26.4 significant
update methods. Checklist records the supported-API decision and required proof.
No age bridge, quiet-hours suppression or significant-update API shipped yet.
Do not treat declined/unavailable as an adult or client data as attestation.

O-15 enables Apple provider/App ID setup; then prove signed profile/capability,
shared-client visibility and iPhone parity with preserved session. O-16
deletion/token revocation only on owner-created account in authorized isolated
browser/emulator signed in by OWNER; never owner phones/accounts28/30.
Round 3 owner creates ASC record, then Validate App. Never create, accept
automatic record creation or upload. No provider values requested in messages.

**Part 4 supersedes old timing:** Round 1 releases L1 first, then benign phone
upload proofs; final Round 3 combines reviewed server/client/native sources.
Prior review **#1103**, exact `656d99b1`, carries by identity without retesting.
No revision-2 server-source was in this fix task's validated input. A separate
review task may carry it with structured server-review. Do not republish an
ios-source as a server-review or review an unpinned later commit.

## 3. Open items and register IDs

18 findings: 3P0/8P1/7P2. States: **3open,8fixed-unverified,5deferred,
1accepted-risk,1duplicate**. 700/701 moved to fixed-unverified using source
and unsigned archive proof; neither is installed/ASC-validated or independently
reviewed yet. 703/R-016 remains open P0, native capability only. 704 is open
and authorized for Android's Main round; 717 is open with cleanup residue.

Owner Part4 decisions now recorded: 702 platform trust accepted for launch;
705/706/707/708/718 deferred unless final smoke reproduces them. 707 gets one
server read-only log correlation. 716 duplicates Android413. 715 is not a
defect: no ASC record by owner choice. 709–714 remain fixed-unverified for
live/release proof; original source passes carry. No new finding ID.

PS-3.01/.08/.09 in_progress; native metadata/checklist only. PS-2.02 remains
in_progress globally; this role consumed the decided plan. No PS-4 store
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

This turn's check_go(ios-build) allowed a local unsigned **Release archive**,
Xcode26.3/SDK26.2, exit0. Isolated source snapshot with hash receipt, prior152
web assets byte-identical, same dependencies. No frontend build/sync. Both built
families=[1];3privacy manifests/13aggregate categories. App executable
`46a6ebefc7506416cd5cb6fb3832c8d2da6b8fbdfb1c2a3d5000ef1337286cfa`.
Archive `.b6-builds/platform-sweep-native-r2/Rora-native-r2.xcarchive`;
not an installable/release artifact, no signing/provisioning/ASC pass. Source
has no legal binding intersection; activationAllowed=false;3deploy guards intact.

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
MAIN UI TOUCHED:none. Skills used:none. Only own iOS source and reports written.
