# Round 2.2.7: canonical call answering, owner post logs and receipt gap

Task android-incorporate-server / android-mw7kquft-vjk28; input #2230, causation757639b9-c4ae-43ef-ac0a-8733d467e9fe. Exact client parent be555c7b17ef662b760436465f507c4b91362fdf (#2232). This containing merge adds fetched server3bbac40da93789b631ed4b9cf3172bb4903d8c20 ONCE. The server's cumulative delta includes the .1 call-answer contract, .3 post-outcome log contract, migration46 verifier and worker mapping; the latest verify-only delta was not mistaken for the entire unmerged input.

## Implemented and fixture-verified

**490/118, shared client.** In-app island and timeline Answer both open the global full call scene immediately, read canonical /calls/state under the current account, validate scope/thread/session, then choose OS camera/microphone preflight from canonical video before joining and requesting a token. Stale video hints no longer force the wrong camera state. Incoming actions carry their originating account and are dropped after a switch. The legacy Messages navigation-state autojoin was removed: opening a conversation, a historical route state or a DM notification is never consent to answer. Existing explicit Video/Voice controls can choose local capture, and microphone mute/camera-off choices prevail on reconnect.

Typed400 call_ended,403 call_not_allowed and404 call_unknown terminate admission without token/retry. A lost join response keeps the pinned session and its intended media state. The call screen offers explicit Try again; it reads state first, rechecks permissions, repeats the same idempotent join only if still joinable, then requests a token. Known joined reconnects read state but do not duplicate join. End still uses the existing authoritative recovery and returns to the original surface; the end card remains the server history projection. Permission denial never joins. Earlier prompt lifetime, unity gains, native permission grant and video-tile evidence carries.

The coordinator's scope decision is recorded: **PS-FEAT-CALL-PUSH is backlog**, pending owner decision. No notification, lock-screen Answer, FCM, PushKit or CallKit feature was added. 490 is proposed fixed-unverified for the authorized in-app scope; phones remain unverified.

**487, owner Verse Logs.** The existing Activity view now links to Post problems. Its reader uses kind=post_outcomes, limit25 and opaque nextCursor, deduplicates by entry.id, and displays only the server's generic summary/date. No detector details or operation metadata appear. Available empty and unavailable data render differently. HTTP401/403/404 erase prior rows; account, Verse or component departure aborts the read and rejects a late page. Ordinary members and moderators cannot start this UI read; the API remains authoritative for current ownership. All prior Activity/Technical activity remains available. Proposed fixed-unverified at source/fixture scope. The merged migration46 is not applied here or claimed deployed.

**492/119, safety correction and remaining gap.** The old recovery path accepted published slots without a canonical post receipt, deleted the frozen journal and matching draft, and announced completion while a local post row could later expire. The new guard retains the operation/draft and persistent posting error until it can settle the exact post identity. Explicit retry only checks those same stages; it never creates a replacement. A saved acknowledged canonical receipt now works on reload without requiring another stage read. Known success still adopts its post ID and displays Posted. This is partial: final recovery needs the server contract below.

## Required server contract

release227-post-receipt-request.json is the narrow blocking request R227-492-CANONICAL-POST. Existing .3 author.stagedMedia says to reconcile the author's posts, but the available projections cannot correlate an operation exactly:

- backend-logic/shared/composerStagedMedia.js composerStageStatus returns only published/reconciliationRequired, not a consuming post ID.
- backend-logic/verseArch/verseModel.js listSubAccountPosts selects the post ID, content/media/counts/date, not composer operation or slot identity. Caption, filename, newest-row or signed-link matching is unsafe, especially with identical concurrent submissions.
- Migration26 already records composer_stage_consumers(stage_id,parent_table,parent_id). The server owns any narrowly authorized projection of that exact relationship.

Requested fixtures cover same-content concurrent creates, multiple files, reload/lost response, wrong account/Verse/persona, normal author-held post, removed/deleted/inaccessible committed parent, and legacy missing consumer evidence. A minimal committed-unavailable answer must never allow replay. Keep scan state invisible. Android did not add a backend endpoint, change authority, query production or apply a migration.

The request also asks the server to identify the existing metadata-only logging boundary for local unknown transport errors, if one exists. Server failure/refusal logging is incorporated; client media/text must never be sent to logs, and an ambiguous transport result must never become an owner log claiming nothing was posted. No invented logger or telemetry endpoint was added.

## Evidence

All evidence is source/isolated fixture (C/I); no physical, installed, live or owner-accepted result (P2/D/O) is asserted.

| Check | Result |
|---|---|
| Focused platform/recovery/log contract Node suite |626 passed,0 failed/skipped; contract-incorporation-node.txt|
| All call Node suites |104 passed,0 failed/skipped; call-contract-delta.txt|
| Exact-parent negative controls |3 call failures (canonical video on both answer paths, stale-account action) and1 published-stage guard failure reproduced on be555c7b; current assertions pass|
| Actual React call controller/provider/browser |8 native permission cases +22 call cases pass, including video tiles, lost join explicit status-first retry and true background/account/navigation cancellation; call-contract-browser.json|
| Actual React owner logs/browser |5 scenarios pass: keyset/overlap/end, unavailable vs empty, generic wording, authority loss and late account/Verse response; logs-contract-browser.json|
| Actual React Aesthetic composer/island/focus/browser |6 scenarios pass, including published/lost response: persistent error, no Posted, draft/journal retained, status-only Try again; posting-canonical-browser.json|
| Browser safety |0 external requests/page errors; mocked permission/HTTP/SDK, benign generated pixels only; no real capture, RTC or social action|
| Incoming real server contract tests |4 Vitest files/25 tests pass: callAnswer490, verseLogs487, aestheticStagedCreate117, versePostOutcomeLog122; server-contract-tests.txt|
| Scoped lint |12 files,0 errors,0 warnings; contract-incorporation-lint.json|

The first call-browser rerun caught test assumptions tied to the old late overlay: camera controls now exist during connecting, so the test waits for actual connected state before asserting media. The retry trace can contain the existing read-only state poll alongside the explicit state read; the assertion checks a state read before the single retry join and the token afterward. Final checks pass without suppressions. No production behavior was waived.

check_go(android-build) allowed the owned serve-only fixture Vite at127.0.0.1:5246. Its PID38256/parent35356 command identity was verified and stopped. No ordinary/release build, Android compilation or phone install occurred this turn. Final full suites, guarded mobile/Command Panel/assembleDebug and every exact-head hosted job remain required after492 and final bindings. Prior unrelated passes carry; this is NOT client-source.

## Preservation and handoff

The39 inherited status rows were preserved. The previously content-identical composerStageRecovery.test.mjs is now intentionally updated to reject the unsafe old expectation that published-without-identity clears a draft; all38 unrelated untracked rows remain. No reset/clean, other checkout or shared daemon change. Incoming backend/admin/shared/iOS/worker/workflow bytes are exactly the fetched server tree; no Android-authored changes in those territories.

BOUND FILES FINAL: no. Five cumulative binding mismatches (axios.jsx,main.jsx,AestheticPhonePostFocus.jsx,composerStages.js,useComposerStages.js) remain intentional intermediate work;352/357 match,activationAllowed=false. Updated request hashes are recorded, but no intermediate binding refresh is requested. Three Vercel deploy guards stay false.

MAIN UI TOUCHED: owner-approved8Nov in-app call answer/connecting/retry and removal of stale autojoin; existing global image posting recovery guard. Verse Logs is within the approved owner post-problem flow. SWEEP-SOCIAL ledger delta0. Skills-used: Playwright. No phone, production, deploy, environment or email action. Historical A16 Rf8b758bf/account30 preservation and protected records carry; no owner acceptance inferred.

Proposed states:487/490 fixed-unverified at source/fixture scope;492 remains partial/open. PS-3.11/25/26 in_progress. Next: server supplies492 exact author receipt/logging contract; android integrates it, completes remaining recovery/refusal-edit/logging work, requests final bindings and runs all final gates. Native766 ba8ca5ca remains the reviewed assembly input.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md at this containing merge commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release227-contract-incorporation.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release227-post-receipt-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release227-client/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
