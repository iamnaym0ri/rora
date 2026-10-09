# C7-A R2 — Android physical window

## Current disposition

**PAUSED BY OWNER at approximately22:17 UTC: coordinator unavailable.** No testing or development resumes automatically. Incoming video PASS. Core recovery cases PASS with the coverage limits below. R-JUMP FAIL on installed R2; source correction verified and awaiting coordinated review/candidate acceptance. Remaining physical actions are recorded explicitly rather than included in those passes.

Android remains **pr-12**, R **1605270d40847ee95a9d9c869b7c0fa3496cd683**, C **caf423b2f4fd4d6ab202467500c793b26f311a9c**, candidate revision **2**, combined frontend **21f1ab9f43597c8418f3456e8425e307145f4cd1**. APK SHA-256 **2662c7b8ef3f7987fdd8ab810c8c43ec9ea2fe2005b1ec480d582800c4747173**; signer **2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556**. No build/install occurred in this window. API/main production remains compatible R1; no production settings or deployment changed.

Owner cued START C7-A R2. The server collector covered accounts30↔54/thread210 from **21:36:14.468 to22:06:14.469 UTC**, stopping at its deadline without restart. Android's incoming-video capture was ready **21:55:04.840**, ended **22:00:04.473**, and retained its notification before expiry. Later read-only correlation, tap and playback used that accepted message; no duplicate fixture was requested or sent.

Evidence folder: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r2-window-1/`. The similarly named older `c7-a-20261009-r2` folder contains R1 evidence and is not used as R2 certification. The previous installation receipt remains unchanged.

## Case ledger

| Case | Result on pr-12/R2 | Evidence and limits |
| --- | --- | --- |
| R-MIG startup/draft migration | **PASS for actual drafts/startup; pending-action migration NOT_RUN** | Carry the completed installation proof: account30, unchanged session and two actual drafts migrated; no pending actions existed. No historical action was manufactured. |
| R-PREP strict preparation/abrupt stop/reselection | **PASS, instrumented** | `preparation-run.json`, `preparation-reselection.json`, `checkpoint-timing-analysis.json`: original534e3158 recovered, wrong photo rejected, original photo accepted once as319. Callback held after actual strict transaction completion. |
| R-ATTEMPT attempt checkpoint/recovery | **PASS for pre-dispatch boundary** | `attempt-run.json`: original2698d2b2 persisted as sending/attempt1, recovered unknown with same snapshot; no message POST before stop. This is not a post-dispatch kill. Original-file reselection is covered separately by R-PREP. |
| R-REPLY accepted send/lost response | **PASS, instrumented** | `lost-response.json`: only successful response for73c885e3/message320 was dropped on Android; one POST, successful same-operation receipt lookup, one accepted copy and one UI row. |
| R-REMOVE failed/repeated removal and cancelled feedback | **PASS for exercised cancellation/abort/UI; remaining subcases NOT_RUN physically** | `removal.json`, `removal-resume.json`, `lost-response.json`: one server tombstone, no acceptance; real local deletion aborted, truthful actionable feedback retained through repeated confirmation, retry-send absent, no unhandled rejection. Restart completed local cancelled cleanup with no replay. Timed deletion acknowledgement was not captured. Timeout/late completion, unattempted/accepted/unknown variants and account boundaries retain their prior isolated evidence, not a new phone pass. |
| R-OWN media ownership/text alongside media | **PASS** | `media-text.json`: video321 and text322 each one row/copy; text visible while video checking; fresh thread refresh displayed Checking media before video release. |
| Live review label | **PASS with limit** | `verse-back-run.json`: existing message278 displayed Awaiting review. Fresh privileged human-hold/moderation scenarios remain C7-S. |
| R-COLD offline startup/transient reconnect | **PASS** | `offline-startup-verified.json`: cold offline screen, no sign-out; restored connection led to shell/account30 without Retry or foreground workaround, about10.9s after reconnect. Session unchanged; original network settings restored. |
| R-BACK Verse return | **PASS for measured anchor; dedicated late-media physical coverage PARTIAL** | `verse-back-run.json`:196 rows, anchor22 offset−275 and scrollTop3509 restored with delta0. Source tests cover controlled late-media growth and user takeover; do not overstate the native sample as every delayed-media timing. |
| R-JUMP early Jump | **FAIL overall** | `jump-normal.json` PASS; reduced-motion WebView override failed twice (`jump-reduced-webview.json`, `jump-reduced-trace.json`), ending337.6px above bottom. Android OS reduced-motion selection not certified. |
| Automatic latest scrolling | **Source checks PASS; revised physical rerun pending** | Owner requested explicit coverage. Two source browser cases prove open-at-latest, incoming arrival, late dimensions and preserving an older reader, in both motion modes. This does not change the installed R-JUMP failure. |
| R-EDIT keyboard/edit layout | **PARTIAL / INVESTIGATION PAUSED** | Jump exclusion and unchanged Cancel path pass. Owner reported hidden Save/Cancel after the first helper's extra field scrolling. Corrected normal-autofocus capture (`edit-actual-focus-verified.json`) places both buttons at y328.48–356.83, inside the chat body ending404.29 and above the keyboard starting474; owner confirmation was pending when PAUSE arrived. Do not yet classify this as a confirmed runtime defect. No keyboard source fix was made. Initial `edit-layout.json` PASS checks were insufficient for full physical visibility. |
| Incoming video323 | **PASS** | Accepted operationef83ce92/event1928, one native notification key, owner observation, one tap, correct thread/video, decoded720×1560 MP4, advancing playback, successful seek and HTTP206. See detailed correlation below. |
| Incoming photo312 | **PASS carried, closed** | Historical op7cd04a94/event1917 retained; not repeated. Banner/sound/vibration not separately certified. |
| Camera, accessibility sizing/TalkBack, counterpart call, destination export | **NOT_RUN / PAUSED** | Practical owner actions remain separate; no claim of full beta acceptance. Calls require explicit owner-relayed counterpart cue. |
| A4/A8/A9, privileged moderation and exact-session/account changes | **NOT_RUN / C7-S** | Outside this window's Android ownership. |

## Exact fresh operations and server correlation

| Case | Operation | Message | Server UTC / outcome |
| --- | --- | --- | --- |
| R-PREP |534e3158-9da1-4f95-897e-438b301e9901 |319 |created21:42:41.366; receipt21:42:41.392521; released21:42:45.930897; one acceptance/receipt, event1924 |
| R-ATTEMPT / R-REMOVE |2698d2b2-cc89-4caa-b4f0-aeb9390d6f09 |none |cancelled21:45:10.436486; one tombstone, zero messages/receipts |
| R-REPLY |73c885e3-c54b-4ef3-bc7b-3ad283ffe362 |320 |created21:46:49.927; receipt21:46:49.953721; one acceptance/receipt, event1925 |
| R-OWN video |58ba8c2f… |321 |created21:47:30.321; receipt21:47:30.348100; released21:47:32.876911; one acceptance/receipt, event1927 |
| R-OWN text |db37a665… |322 |created/visible21:47:31.380; receipt21:47:31.407327; one acceptance/receipt, event1926 |
| Incoming video |ef83ce92… |323 |created21:58:58.199; receipt21:58:58.225567; released21:59:13.625176; FCM accepted21:59:20.973193; one message/receipt/provider delivery, event1928 |

The owner supplied the server's read-only reports in `docs/parking3.md`; a frozen copy is `owner-relayed-server-correlations.md`. At the handoff boundary, server ref **2e63a10e** contained the first four correlations and the Jump finding. The latest video result is separately preserved in `video-server-owner-relay.json`. The linked historical Codex task was read as requested; it concerned a separate architecture audit, so the current local parking3 report and explicit owner relay are the applicable evidence.

Server cardinality proves retained accepted copies, not HTTP request count or native display. Android's own network/UI evidence supplies those separate observations. The server reported no active native installation for recipient54 in outgoing cases319–322; those cases do not establish a notification success or failure for that recipient.

## Strict checkpoint measurement

Actual installed app transactions reported strict durability and transaction **complete**. Instrumentation held only the application completion callback at the selected pending/sending boundary. The controller then requested force-stop immediately; no fixed persistence sleep was inserted. Same-operation snapshots recovered after relaunch.

| Boundary | Host stop request–return UTC | Best browser–host offset / half-RTT uncertainty | Complete→emit / adjusted emit→controller | Controller→stop request / command duration |
| --- | --- | --- | --- | --- |
| preparation, pending/attempt0 |21:41:12.249–21:41:12.462 |−1277.5ms ±1.5ms |0.2ms /5.4ms |0ms at recorded resolution /212.781ms |
| sending, attempt1 |21:43:48.843–21:43:48.975 |−1274ms ±1ms |0ms /1ms |0ms at recorded resolution /131.959ms |

Five clock samples per boundary and raw browser/controller timestamps are retained. The package PID was absent after each command. This proves these instrumented process-stop recovery cases, not ungated continuation, hardware power-loss survival or storage-eviction immunity. Device DOM clocks, host capture clocks and server timestamps must not be subtracted without the stated offset. Request success occurred24.3ms and2ms before completion respectively and was not treated as acknowledgement.

R-REMOVE specifically retained a durable cancelled marker and visible actionable row after aborting the real final transaction. The harness field named `working` actually read the legacy localStorage mirror, not the action module's in-memory representation. Its null value caused one bad harness assertion; it is not proof of recurrence of IOS-REVIEW-DELETE-CHECKPOINT. On reopen Main intentionally completed cancelled cleanup before a new observer attached. That absence and no replay are evidenced, but an exact final-delete completion→kill measurement remains unrun.

## Incoming video sequence

The owner initially saw outgoing video321 on the website while the intended incoming attachment remained unsent. Android clarified before proceeding; the owner explicitly confirmed no Send had been pressed. Both watchers were still ready when the single incoming send was cued again. The resulting new message is323, not321.

- Native capture: baseline0; new notification at **21:59:23.519**, update under the same key at **21:59:26.496**. One key `0|com.rorasocial.app|2|d5d1c5dd4bc28f7181c6bc08074fa8f7|10315`; channel `rora_notifications`.
- Safe native identity inspection found **rora.e=1928, n=1, quiet=false**. The owner saw the generic “Rora sent you one new notification.” No banner, sound or vibration claim is made.
- Recipient metadata GET at22:06:59 confirmed323/54→30/thread210/video MP4, full visibility; it did not foreground the app or post read credit. Session fingerprint matched entry.
- Owner tapped once. Native observer saw foreground22:07:53.821, query thread210 at22:07:57.269, selected thread210 at22:07:58.702, message row22:07:59.863 and video readyState3 at22:08:02.780. Owner confirmed the correct video.
- Real player tap at22:08:36.587 yielded advancing playback0→2.422s; decoded720×1560, duration6.481733s, no media error. A scoped seek to60% completed at3.889039s. Media response206 carried bytes32768–346788/346789, `video/mp4`. Playback was paused afterward.

## Source repair and unaffected evidence

Proposed scrolling source **8d7dac39fa3d1f184936b67b1d6423c270127b42**, frontend **0189f23b7545fe5ba32315900edc5c7eac4e9595**, owned branch `android/c7-reconnect-fix`. The companion [source report](codex-c7-latest-scroll-2026-10-09.md) records the mechanism, small runtime diff, red reproducer,16 affected browser passes,13 contracts and hook lint. It retains the previous successful journal, cancellation, early-Jump and reading-anchor fixes. No modified tree is labelled R2 or installed as pr-12.

Revised physical acceptance is required for latest/late-media scrolling, immediate Jump in both motion modes, older-reading user takeover, Back restoration, older paging and edit exclusion. Carry unaffected recovery/media/server passes at their actual scope. Matching iMac review and coordinator/server candidate assembly remain dependencies for replacement installation. Historical operations0947aa67 and20dcb1ce were never replayed.

## Harness corrections and remaining cleanup

Preserved unsuccessful captures distinguish test defects from product defects: initial wrong identity endpoint; premature/offscreen recovery/menu interactions; stale test caption preventing a second setup; mistaken cancelled-row expectation after automatic cleanup; legacy-mirror interpretation; offline-title encoding and shell selector; initial active reading hold overriding programmatic setup; unsupported Android motion-setting assumption; and initial notification-background DOM-presence assertion. No failed capture was deleted or overwritten to obtain a pass.

Owner PAUSE cleanup completed **22:18:39.098 UTC**, recorded in `pause-cleanup.json`. The unchanged test edit was cancelled; videos paused; app backgrounded. No remaining temporary observer was found; CDP Fetch interception and media override were cleared, and the temporary forward removed. No held callback was released. No send occurred during cleanup. The legacy and durable stores each contain the original two account30 drafts with identical key/value hashes and zero actions. Session fingerprint remains identical; entry asset remains `/assets/index-B8u4Z57v.js`. Network settings are wifi1/data1. Original animator setting was absent and was restored by deleting only the temporary key, not setting the string `null`. No account switch or storage clearing occurred.

The notification and tap watchers ended. The server's deadline stop at22:06:14.469 was relayed; no automatic restart is allowed. The scrolling proposal was already pushed before PAUSE: runtime source8d7dac39, documentation/evidence head **979b99b16377640bb4a935dcef8480352f695415** on `android/c7-reconnect-fix`. No additional runtime work occurred after PAUSE. The primary guarded Android branch holds this window's evidence and pause receipt. Resume from [the pause handoff](codex-c7-android-pause-handoff-2026-10-09.md), not from an old readiness cue or an outstanding async question.
