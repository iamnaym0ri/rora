# Android release 2.2.2 installation and live proof

2 November 2026 UTC. Task `android-release`, execution `android-mvytkypp-qekhk`. Inputs: release-source #1757, deploy-verified #1760, standing phones-available #1395 and the coordinator's release instructions. Source **a69e98682a25c5ad6f5e21218ba994c8e9228e5b**, `server/platform-sweep-22-r`. Its frontend equals reviewed candidate **65c5bb7a531aeea579dd32947528dc7ada789c1c**. This turn changes reports only on `android/platform-sweep`; twelve inherited untracked entries remain untouched.

**Installed successfully in place.** Four generated-image flows staged at pick and stored before Create/Send; each own post/message was deleted once. The Reader resource was also removed through its owner controls. R221-A2 passed: deleting the focused Aesthetic post closed its preview without a manual Close. **Full #286/066 acceptance is still limited by the display findings and server correlation below.** This receipt is not a release-verified verdict or owner acceptance.

## Build and identity

Fetched both exact source references. `evidence/release222-installed/inputs.json` records all six supplied artifacts and their matching SHA-256 values. Built a source snapshot under `C:/rw/main-b4/output/release222-installed/source`; all **5148/5148** selected Git blobs matched R before generation. The archive's expanded Windows `gradlew.bat` was replaced with its exact Git bytes before verification. No product edit, fixture overlay, guard bypass or dependency update.

`check_go("android-build")` and `check_go("android-install")` both returned GO for this execution. Node22.23.4/npm10.9.9, JDK21, ordinary release-profile mobile build with development signing. Approved origins: API `https://api.rorasocial.com`, Android site `https://app.rorasocial.com`, link host `rorasocial.com`.

- Exact-lock `npm ci`: backend301 packages and frontend287. Frontend lock SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`; backend `c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`.
- Ordinary `build:mobile`: isolation17 clean, operations18/18, freeze9813/9813, Vite legal guard,2988 modules, private-plane69 text assets/0 forbidden findings. Legal bindings352 match; activationAllowed=false. Capacitor sync and Gradle assembleDebug succeeded. Inherited font/chunk/compiler warnings remain.
- APK **18,538,517 bytes**, SHA-256 **128471d1960ad7402dac670f6ece570ce6a040ef1b469fc9efe27c48fe795140**. Package `com.rorasocial.app`, version1.0.0/build2, target36/min24.
- Development signing certificate SHA-256 **2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556**, identical to the predecessor. This is not the release-signed Play artifact.
- 154/154 packaged web assets match dist-mobile; zero source maps, forbidden files or artifact issues; all4 native libraries pass the recorded16KB checks. Loaded entry `/assets/index-DtzxccYt.js`.
- ONE `adb install -r`, successful at05:40:22UTC. Pulled installed APK equals the built hash. Predecessor pulled hash `9a64668356749d07fe5c1897a2b3311bcf979117acb3fe9358c390a3ecd7dd7c` equals R2.2.1's receipt.

Artifact: `C:/rw/main-b4/output/release222-installed/rora-a69e9868-debug.apk`. Install URI: `receipt://android/a69e98682a25c5ad6f5e21218ba994c8e9228e5b/rora-a69e9868-debug.apk`. Build log hashes, screenshot hashes and local raw-action receipt are indexed in `raw-evidence-index.json`; APK structure in `artifact.json`.

## Preservation and phone terms

Fresh05:30:32 observation: A16 at Home, unlocked, idle, no keyboard/call UI, forward or lock. Acquired own lock05:30:42.974, launched Rora by intent. Account30 confirmed; no account switch. Fresh05:40:05 preinstall read preserved5drafts/0actions/0mutations. Afterinstall05:40:34 all5 complete row hashes equal. Session and push cookie hashes preserved; startup CSRF refreshed.

Final06:09:43 read: account30, **all five original rows still byte-for-byte equal**,8drafts/0actions/0mutations, journal and mirror `8f843a7edc0db08fbe4974aa6c11d9031449d6135c5aff6160f8dc2458861cbd`. Push storage and session unchanged. Three added draft records are described under A4 below; do not claim exact journal restoration or zero local test residue.

Final06:09:57: Home, keyboard hidden, Rora background, no lock or adb forward. Phone reports Android17/SM-A166U. No uninstall, data clear, logout, network/account/accessibility change, call/video, report, relationship mutation, user email or store action. Native gestures used fresh targets; a few covered/offscreen targets were refused before input, and an own diagnostic forward was removed after a harness refusal. JavaScript only inspected; no handler invocation, synthetic input or storage mutation. Ordinary presence, read, feed-view and audit activity was left intact.

## Live proofs and reversal

Times below are observed host UTC on2November. Server created/released timestamps use a different clock and are identified separately. Pick-to-stored and HTTP durations are measured, not time estimates. Recipient-device visibility was not observed. Full IDs, endpoints and timings are in `timings.json` and per-flow receipts.

| Flow / existing surface | Native pick → stage stored | Create/Send response | Result and deletion |
|---|---|---|---|
| Aesthetic Only me, Verse1/persona12 |05:43:09.590→05:43:12.325;2735ms |05:43:33.293;1113ms request |Post3501; DELETE20005:45:37.998; absence05:45:56 |
| Look Into, Aesthetic thread50a596f5-9edb-40b9-8550-f450a7908417, persona12→1 (accounts30→28) |05:49:13.428→05:49:16.591;3163ms |05:49:39.682;1161ms request |Messaged7847118-a9c8-479b-99fe-b9d0375c7d59; DELETE20005:53:06.708; state absent05:53:26 |
| Aesthetic native room main/id2, persona12 |05:55:47.235→05:55:50.015;2780ms |05:56:15.178;1047ms request |Message236decfd-e8a3-43b3-8f0c-ddb68e3749cd; DELETE20005:57:30.064; absent05:57:45.713 |
| Owned BroadR Reader, Verse313/persona414, Private |06:01:26.077→06:01:29.355;3278ms |06:01:30.586;1193ms request |Work3502; DELETE20006:02:46.074; archive absent06:03:04. Resource separately deleted below |

**Aesthetic:** Stage `4e001e16-b5cd-491b-911f-798d37892b5a/0`; uploaded PNG hash `3485cd8ed589fa5f083f649b324b6d2cdaca7e2844c15c7f3f04f64054ab29d5`. The stored response precedes the single Create by19.855s. Create returned private3501/media `2fdc713d-85d4-415a-8807-b34979d46d21`, automated checking. Composer closed with no review notice, scan label or Done. Initial feed did not include the new post; profile card existed05:44:14, its viewer showed Image unavailable. A later feed-item focus rendered the generated image05:45:13. This is **not** proof of immediate author-visible completion (A1 below). Exact canonical release time needs server correlation. The one Remove confirmation deleted3501; focus closed itself to Feed with no stale preview/query. R221-A2 is physically observed fixed.

**Look Into:** Stage `54aa67a1-9abf-4f1f-ad41-26e1e06158e0/0`; source hash `82fa27592bdd3014f5acfc867984c1b2ef5a6078515d62d9a19eb6c3e3e1e6ef`. Status-first stored at Send; the operation send used stagedAttachments and returned committed, with **no second upload**. Sender projection released/full05:49:55.584; native reopen retained released/full and no scan label. Local blob preview was still available, so this is not a cold remote-byte or recipient proof. Account mapping carried from server release-receipt-1 and iMac release1 receipt; only owner28 selected, no other persona. Delete reversed the own message. A cached rail preview can retain tagged text even though message state is absent. **Server must correlate L2 prescreen reuse** for this exact stage/hash/send; the HTTP response does not expose cache-hit proof.

**Native room:** Stage `a4a1eec0-dfce-4dc7-b365-294d17c8bd4b/0`, hash `bb780ea450c6e4f17f14636a4870f1b708e517d51722bcbb9a8b0a1438c78627`. Status stored before the keyed room send, response operation matches. No second upload endpoint call. Message initially checking/automated; released/full by05:56:29.600, generated image visible without scan state. One owned Delete confirmation removed it. Unknown/retry/replacement guarantees carry fixture evidence; no live fault injection. The retained original retry seed is A4 below.

**Reader:** File operation `56935d33-95a1-4ef6-8a3c-b8706249e69d`; resource `46b2756c-a178-5375-88db-97596f84b2bf`; source hash `f0bc464f4034fc3a75bec04fdb8ec3b1837a1ea504953bc00c52ed146436c757`. Native Publish was tapped while attachment staging completed; the client waited for stored before the actual Create, which started38ms after the stage response. Returned private3502 with `review.reason=awaiting_attached_file`, `review.stage=human`, admission awaiting_review. No review notice/Done. Work route selected, but Content and identity covered it (A3). Closing CP exposed the normal private work. Phone does not independently certify every list's pre-publish invisibility; private staging/late Create is observed and authority/list fixtures carry. Deleted work3502 once. Its resource remained unused in the owner library, so separately chose **Remove from library** for this exact fixture: DELETE20006:08:21.222, status deleted, removed_from_library; no fixture resource row/detail at06:08:47. Response retained historical resource release timestamp **06:01:36.194Z (server)**. No other resource touched.

All texts started `[sweep-test]`; generated PNGs contained shapes/text only. Their exact Downloads files were SHA-256 checked, removed and absence-proven06:09:34–35. Local evidence copies remain. Ledger contains each action and reversal. Server-owned retention, moderation/audit records and upload-operation rows are not deleted through administrative access.

Main post: account30's available Main surface exposes Verse activity rather than a Main post composer. No Main post was manufactured; the reviewed Main composer staging fixture carries. PS-FUNC-WEB-068 remains fixture-proven as instructed; no real network fault/retry simulation. Existing source tests and independent reviews #1754/#1755 carry by exact client identity; no historical suites repeated.

## Unresolved observations and limits

| Reference | Evidence / implication | Disposition |
|---|---|---|
| R222-A1 |Fresh Only-me Create closed to Feed without3501;05:43:47 state/DOM absent. Own profile card appeared on navigation. |Immediate author-normal post proof incomplete against #286; blocks an unqualified #286 pass. Server/client follow-up through release-findings; no fix in install task. |
| R222-A2 |Own profile viewer for3501 showed Image unavailable; later feed-item focus displayed the generated image. |New media-path observation, cause not inferred. Supply media ID/time to server; source/client follow-up needed. This is separate from the **passed R221-A2** deletion-focus fix. |
| R222-A3 |Reader Create selectedwork3502 but CP Content and identity covered it until manually closed. |No scan-state leak, but immediate visible-work return path not proven; client follow-up required before claiming full #286 Reader UX. |
| R222-A4 |After room deletion, durable draft key room-operation:{channelKey:main,room_id:2,verseId:1,verseType:aesthetics}:original:236decfd… retains fields/content/stagedMedia and one source descriptor. Two other new envelopes are empty. |0pending actions; no direct storage clearing. Source useRoomFailureRemoval.jsx:104 saves this retry seed; no successful-delete cleanup established. Report as local cleanup residue for coordinator/client follow-up; legitimate drafts untouched. |
| Correlation |Look Into stored reference reuse proven, internal prescreen cache hit and exact post/room release timestamps not exposed. |Server read-only correlation requested for IDs/times above; do not mark912/#290 fully verified solely from Android receipt. |

No new register IDs allocated in this install task. These named observations are proposed release findings for reconciliation, not owner acceptance or a product patch. Server may group them with iPhone findings. PS-3.11 and PS-3.26 move forward with Android installed/live evidence but remain in_progress. All unrelated store, age, legal activation, SIWA, TalkBack deferral and seal gates carry unchanged.

## Evidence and handoff

P2: actual source carried from final candidate65c5bb7a. I: guarded build, artifact/source identity and receipt assertions. C: reviews#1754/#1755 and release#1757/#1760 carry. D: no Android database verification. O: native A16 actions/screenshots, passive network, read-only state and cleanup. `verification.json` intentionally reports success only for its asserted subset; it lists remaining limits.

MAIN UI TOUCHED: none authored; observed the already-approved Look Into staging flow. No new Main appearance or behavior change. Skills used: rora-android-phone (`C:/Users/Joshua/.codex/skills/rora-android-phone/SKILL.md`); its no-social default is superseded only by this batch's explicit SWEEP-SOCIAL grant.

Next: server reconciles this receipt with iPhone's same-R receipt, correlates the listed operations/prescreen/release/cleanup, and reports the named findings without claiming complete UX closure. Context file in this documentation commit is the fresh-session entry point. No owner step is needed to finish this Android installation.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release222-installed.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release222-installed/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/social-ledger.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
C:/rw/main-b4/output/release222-installed/rora-a69e9868-debug.apk
