# Phase 8B C6 catch-up and media acceptance: iOS track (iMac / iPhone), 2026-10-07

**Recipient:** the central coordinator, through the owner. **Brief:** `Rora-iMac-C6-Catch-Up-and-Media-Acceptance-2026-10-07.md`
(owner folder). **Status file:** `docs/mobile/product-readiness/ios-status.json`. **Evidence:**
`phase8b-c6-ios-media-acceptance-2026-10-07-evidence/` (`receipt.json`, `builds.json`, `device/`, `tooling/`). **Owner copy:**
`/Users/josh/Downloads/roraDev/2026-10-07-c6-ios-catchup/`. **Living report:** updated in place.

**Checkpoint (2026-10-08 00:31Z): `IOS_C6_READY_FOR_OWNER_WINDOW`, A1 PASS live.** The iPhone runs the C6 app source
(`301af7af`) as iOS merge **`2340e6d1`**, installed in place at 22:45:31Z with its data kept (account 28 signed in, binding
record and the stuck operation intact). The server's release receipt (relayed by the owner after the 22:23–22:37Z window;
`docs/reports/media-safety-release-2026-10-07.md` at `f68e6dfb`) establishes backend readiness. **A1 ran on the owner's
go at 00:29Z: `779e7900…` cancelled through the real route (200 `cancelled`, then 404 `operation_cancelled`), the
six-character caption back in the composer and its draft, nothing sent** (§5a). The remaining cases need the owner's hands
(pickers, camera, playback, Airplane Mode) and a slot that does not overlap Android's window.

## 1. Orientation (22:2xZ–22:40Z)

| Item | Found |
| --- | --- |
| Worktree / branch | `/Users/josh/Projects/rora-ios-p8b`, `ios/phase-8b-device-testing`, clean; 2 local docs commits not pushed (`271da5a9`, `92f0ad9d`, from the 6 Oct deployment-control pause); origin at `e514be1b` |
| Recoverable baseline | local branch `backup/ios-p8b-pre-c6-2026-10-07` = `92f0ad9d` (not pushed); no stash, no reset, other worktrees untouched |
| Android | `origin/android/phase8b-device-testing` = **`e0fbfc97`** = `301af7af` + docs/evidence only (all 20 changed paths under `docs/`) |
| Integration | `origin/server/c6-integration` = **`301af7af1c93cc6fc9a152dbb9da6d00ee80245c`** (C6 `490eeb24` + `fd6aad99`); C5 `be3ba72d` is its ancestor |
| Server | `server/media-safety-implementation` `5f9a4452…`; `server/media-safety-release` = `origin/main` = **`ae721153`** (merge of `a6c22217` + `301af7af`) |
| Guards | `git.deploymentEnabled: false` in `rora-frontend`, `rora-landing`, `rora-waitlist` `vercel.json` on HEAD, `301af7af`, `e0fbfc97` and `origin/main`; iOS's `e514be1b` files are byte-identical to the server's `745facd2` |
| Docs read | `DEVICE-HANDOFF.md`, `CLIENT-CONTRACT-C6.md`, `COVERAGE-MATRIX.md`, `RELEASE-PACKAGE.md`, `WORKER-WAKE-AND-COST.md` (release ref), `media-safety-latency-review-2026-10-07.md`, `media-safety-implementation-2026-10-07.md`, Android's report §10 at `e0fbfc97`, the iOS 5–6 Oct reports and stuck-operation evidence |
| Phone at start | `com.rorasocial.app` 1.0.0 (1) in bundle container `B16B54FB-…` (the C5 install); CoreDevice's stash of the last install = App `2ec973ae…`, NSE `dea4ed70…`, web manifest `5ea81425…` = the C5 receipt. iPhone 11 (iPhone12,1), iOS 27.0 (24A437), Developer Mode, paired; reachable over the network tunnel only until the owner connected USB (~22:48Z) |

## 2. Source adoption: merge `2340e6d1`

`2340e6d13d2eb68d3dbe0f519c780a6f262ed021` (tree `1809d69a…`) = normal merge of `e0fbfc97` into the iOS branch; no conflict;
no fast-forward was possible (the iOS line had its own merge `a835b42f` and docs). **Every non-docs file is identical to
`301af7af`.** iOS-only work kept: the three `vercel.json` guards (already identical to C6's) and the iOS reports. No native
file changed between C5 and C6; the 40 non-docs paths that did are shared JS/CSS/tests and the guards
(`evidence/c5-to-c6-nondocs-files.txt`). The old C5-based patch series was not applied again.

C6 reliable-send intent checked in source before installing: settlement by operation id (`reconcileSends` →
`peek`), `settledSendIdsRef`, per-submission journal keys `action:message:main:<thread>:<op>`, per-conversation queues
(`sendQueues.js`), typed answers, `_moderation`/`visibleAt` passthrough, and **C5's one-slot row is read as a saved
submission of its conversation** (`reliableActions.list`), so the stuck row is recovered, not orphaned.

| Check on the merged tree | Result |
| --- | --- |
| `test:mobile` (`src/platform/*.test.mjs scripts/mobile/*.test.mjs`) | **205/205**, 0 skipped (the 3 Mac-only Swift suites ran: Android's 202 + 3) |
| `test:account-state` (`src/main/contracts/*.test.mjs`) | **265/265** |
| C6 contracts | `c6MessagesPolish` 7, `sharedContentReturn` 4, `defaultTextFit` 4, `messagesSendReconcile` 7 = **22/22**; `failedSendsPersist` 18/18, `sendCopies` 15/15 |
| Media client | `mediaAdmissionClient` 14/14, `sendRefusalRelease` 5/5 |
| Legal | `backend-logic/tests/legalArtifactGuard.test.mjs` **2/2**; source bindings **306, 0 mismatched**; `activationAllowed` false (unchanged: `shared/legal` not touched by C6) |
| Mobile build gates | Command Panel phase-2 contract 18/18, `vite build`, private-data-plane bundle assertion (inside `build:mobile`) |

## 3. Installed build receipt (C6 on the iPhone)

| Item | Value |
| --- | --- |
| Source | iOS merge `2340e6d1` (app source = `301af7af`); 0 tracked changes at build |
| Build path | `rora-frontend/ios/rora-build.sh debug 00008030-000C4D5C346B402E` (unchanged since `698541d3`): web bundle, private-plane assertion, `cap sync ios`, `xcodebuild`, identity refusal checks |
| Identity | `com.rorasocial.app` 1.0.0 (1); extension `com.rorasocial.app.NotificationService`; team `9W8CN9V8NR`; Apple Development certificate; `RoraWebViewHost` `app.rorasocial.com` |
| Entitlements | **identical to C5**: app `aps-environment development`, applinks `app.rorasocial.com` + `rorasocial.com`, communication notifications, keychain groups `9W8CN9V8NR.com.rorasocial.app` and `…app.notifications`; NSE keychain group `…app.notifications`; no App Group in either target (as before) |
| Binaries (Debug, installed) | App `0b2d2782…`; NSE `2b1e57e3…`; `index.html` `885574cd…`; web manifest **159 files `3f32878d…`** (`evidence/web-manifest-c6.txt`) |
| NSE vs C5 | unsigned Mach-O byte-identical (`f4bf8f87…`), same LC_UUID and CDHash `e0460532…`: Xcode re-signed it (new signing time); **no native change** |
| Packaged web | `App.app/public` = `dist-mobile` byte for byte (+ Capacitor's `cordova.js`/`cordova_plugins.js`, identical to C5's); `capacitor.config.json` and `Info.plist` identical to C5; API origin `https://api.rorasocial.com`; the page runs at `capacitor://app.rorasocial.com` (Web Inspector); C6 strings present (`dm-media-admission-1`, "Remove from this phone", "Checking media", "Awaiting review", "Not delivered", "Pick the same file again"); no harness markers |
| Installed | **2026-10-07 22:45:31Z–22:45:37Z** by `devicectl device install app` (in place, same identity; C5 process 18958 ended by the install); bundle container `99537821-4AB3-4E74-A245-F5B8F9416C76`; nothing uninstalled, no data cleared |
| Launch | 22:46:14Z (`devicectl process launch`), process 25177 from the new bundle; Web Inspector page `capacitor://app.rorasocial.com` |
| Release archive | `c6-release-2340e6d1.xcarchive` (local): ARCHIVE SUCCEEDED, identity OK, no debug dylibs; App `8ff9ba65…`, NSE `f04f9377…`; **same web manifest** as the installed build. Apple Development: build proof, not distribution |

**Data preserved** (read-only probe 22:49:15Z, `evidence/device/c6-launch-1.json`): account **28 `iamnaym0ri`** signed in
(`/rora/main/me` in 366 ms), binding record v1 with installation id and **the same tag prefix `1fe7994b` as on C5**,
capabilities protocol 2 with extension and credential storage, notification permission granted, 2 delivered
notifications; the recovery store holds the same three rows as on 6 Oct (two empty drafts, the stuck submission);
tap journal empty; Large text, Reduce Motion off. Counts at 22:49Z: `/push/badge` 9 = messages 7 + inbox 2 (DM 2 holds 7
unread from Android's pr-9 tests), rail direct 7.

Matching source: **the A16 runs `301af7af` (pr-9), the iPhone runs `2340e6d1` (non-docs = `301af7af`), the website runs the
C6 client per the server's receipt.** Different native packages; same shared runtime source.

## 4. Server and website baseline

| Source | Value |
| --- | --- |
| Observed (read-only `GET /health`, 22:43:08Z) | `deployedSha` `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`; workers `safety_media_holds` and `moderation_media` ok |
| Observed (website, 22:43Z) | `rorasocial.com` and `app.rorasocial.com` serve `/assets/index-Bal0YWJy.js`, last-modified 22:32:54Z (was `index-u7rCeL4Q.js` in W-A) |
| Relayed release receipt (server, via the owner, ~22:55Z) | window 22:23–22:37Z; migrations 01–15 applied, 105/105 checks; video credential on `adorable-analysis` only; worker, API and dispatcher at `ae721153` (API deployment `cbf30cc4`, dispatcher `9214ec71`, worker `c5a9faa0`); website deployment `dpl_H1ZQw9r6Ko7zJHc9CN4foKKh89pi` with the C6 client; smoke: image released 2.8 s after admission / visible 5.1 s after send, video 7.7 s / 9.8 s; recipient 200/206, outsider 404; exactly once, one inbox event; automatic deploys off; rollback targets recorded by the server |
| Not part of this release | cross-user verdict cache (same-user identical-file reuse for 30 days exists); key rotation (post-test task); worker always-on; disclosure publication |

The iMac took no part in the release and did not request, copy or see any credential.

## 5. The stuck operation `779e7900…` (A1 precondition)

State after the C6 install (22:49:15Z and 22:52:47Z, sanitized): key `action:message:main:2` (C5's one-slot key), account
28, operation `779e7900…` (36 chars), created 2026-10-06T17:57:06.499Z, **attempts 6/6, state `unknown`**, endpoint
`/rora/main/messages/send`, form snapshot: `threadId` (1 char), `text` (**6 chars**), one file `attachments` 548,036 B
`video/quicktime`, digest prefix `34c278783a3c`. Identical to the 6 Oct capture. Recovery TTL: 7 days from the row's
last write, so it cannot expire before the window.

At **22:52:23.714Z** the row was rewritten once by the app itself: opening the Messages list (to reach group 209) made
the app select its most recent conversation (thread 2) behind the list, and C6's saved-submission recovery asked the
server about the operation (`GET /rora/main/actions/main_message/<op>`, read-only). The journal's new message is the
70-character "No committed result is visible yet…" that the client writes only for **404 `operation_not_found`**: the
released server holds neither a commit nor a cancellation under that id. State, attempts and snapshot unchanged; no
read mark for thread 2 (unread still 7); nothing sent. See O-1.

Not done before the owner's go (brief §9): thread 2 was never put on screen, Remove from this phone was not tapped,
nothing was sent to thread 2, storage was not edited.

## 5a. A1 executed (2026-10-08 00:29Z, owner's go "Run A1 now")

Probe `tooling/probes/a1-remove.js` (evidence `device/a1-remove.json`, `device/a1-after-state.json`). It refused to act
unless the account was 28, the C5 row was present and the live status was still `operation_not_found`; it moved only
through the app's own controls and recorded requests through a wrapper it removed (`instrumentationRestored: true`). It
was sent at 00:28:21Z while the phone was locked; Web Inspector reported no answer, the page ran it when it resumed at
00:29:06Z, and its stored result was read back at 00:29:53Z (nothing ran twice).

| Step (UTC) | Observed |
| --- | --- |
| 00:29:07.8 before | row `779e7900…` 6/6 `unknown`, text 6 chars, `video/quicktime` 548,036 B `34c278783a3c`; DM 2 draft empty; **live status 404 `operation_not_found`** |
| 00:29:08–10 open DM 2 | dock Messages → the DM 2 row (history `idx` 3, finite); one stopped row, label **"Pick the same file again to finish sending, or remove it."** (C6's label for a saved media submission whose file did not survive a restart; the handoff's "Not confirmed · Tap to retry" is what a send shows when it stops as unknown within the running session, `stoppedSendLabel`); 39 rows loaded, newest 283 |
| 00:29:11.1 actions | the row's "Message actions": **Copy text, Remove from this phone** |
| 00:29:11.5 confirm | "Confirm: Remove from this phone" |
| 00:29:12.2 cancel | `POST /rora/main/actions/main_message/779e7900…/cancel` → **200 `{state: "cancelled"}`** |
| 00:29:13.8 after | the row gone; journal row gone; **composer = the original caption (6 chars, SHA-256 equal), durable draft `draft:message:main:2` = the same**; no toast; no `/messages/send` request; newest message still 283 |
| 00:29:14.2 status | **404 `operation_cancelled`, state `cancelled`** (tombstone: the old id can never commit) |

Side effects: `POST /rora/main/messages/threads/2/read` (opening DM 2; Messages badge 7 → 0, `/push/badge` 9 → 2),
presence and realtime subscriptions. The conversation was left at 00:30:35Z (list view, pane hidden); the caption waits
in the DM 2 draft for the re-pick. **Server: please confirm no message was ever committed under `779e7900…`.**

## 6. iMac-alone device checks on C6 (no owner hands, nothing sent)

| Check | Result |
| --- | --- |
| Safe launch | **PASS** (§3) |
| DM picker list (D-010), group 209 (0 unread) via the app's own buttons | **PASS**: composer input `accept` = `image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.mov` = `attachmentAccept("chat")` in source; multiple; attach button enabled; no failed/pending status in 209 (`evidence/device/c6-composer-209.json`) |
| Navigation indices | history `idx` 0 → 1 → 2 through dock and list buttons (no injected entries; the old probes' `pushState` was not used) |
| Requests during that probe | GETs plus realtime subscriptions, presence heartbeats and `POST …/threads/209/read` (209 had 0 unread); temporary request wrapper removed (`instrumentationRestored: true`) |
| Attachment sheet | **not iMac-testable on iOS**: C6 hands the tap to iOS's own Photo Library / Take Photo / Choose File menu (`NativeFileInput` `systemChooser`), which a script click cannot open; owner window |
| Text size on C6 (00:33Z–00:35Z) | **PASS, unchanged from C4**: XXXL live 135 % (a 16 px probe draws 21.59 px, marker `1.35`, one `rora:text-scale` event); AX3 live 200 % (32 px, marker `2`); back to default with the marker removed; no horizontal overflow on any dock tab. Clipping: Feed, Overview, Profile clean at both sizes; Messages clean at 135 %, at 200 % one conversation-list preview line ends in an ellipsis (single-line previews truncate by design); the two Verse Hub card descriptions are clamped at every size (design) |
| Reduce Motion on C6 | **PASS**: profile sheet `main-reduced-motion-fade` 0.16 s, no transform, closes with a 0.16 s fade; inbox overlay transitions opacity only (0.16 s), no slide. Off: the default rise (0.32 s, transform) and slide (0.34 s) are unchanged |
| Restored | Dynamic Type Large (0.2727), Reduce Motion off; recorder listener and page variables removed (`evidence/device/c6-text-size-reduce-motion.json`) |

## 7. A1–A9 on the iPhone

Tiers: *local* (source/tests on the iMac), *old-server* (C6 against `256b58db`), *live* (released backend), *phone* (real
iPhone observation).

| Case | Local | Old-server | Live backend | Phone | State |
| --- | --- | --- | --- | --- | --- |
| A1 stuck operation | C5 row is listed and cancellable in source; tests above | not exercised (would drop locally) | status 404 `operation_not_found` → cancel 200 `cancelled` → 404 `operation_cancelled` | row removed, caption restored to composer and draft, nothing sent (00:29Z) | **PASS** (server to confirm no message under the id); the re-pick is a new submission in the window |
| A2 image delivery | contracts | — | server smoke (no phones) | — | owner window (picker) + Android/web half |
| A3 video ingestion (camera, picker, MOV) | QuickTime in `accept` | — | server smoke video | — | owner window; codec/container/orientation/duration to record |
| A4 review/refusal/failure | labels in source/tests | — | server staging fault injection | — | server-led; iPhone observes UI only |
| A5 playback and authorization | — | — | server smoke 200/206/404 | — | owner window (play, seek, save) + range fetch from the app |
| A6 durable sends | queue/journal tests | — | — | — | owner window (Airplane Mode, restart) |
| A7 side effects / push | — | — | server smoke: one inbox event | — | owner window, thread closed elsewhere, both clocks |
| A8 message 278 | — | — | reviewer queue | — | observe only (owner/server decide) |
| A9 covered surfaces | DM accept list | — | — | **D-010 accept list PASS** | owner window for uploads (profile picture etc.) with restore |

## 8. The iPhone window (needs the owner; Android's window used DM 210, so DM 2 is free)

Preconditions: DM 2 not open on the website or the A16; no other agent sending as 28 or 30. Runnable cues, tools and
expectations: **`evidence/iphone-window-cues.md`** (recorder `win-arm.js` / `win-read.js` / `win-disarm.js`, picked-file
inspector `win-media.js`, range fetch `win-range.js`; dry-run on the phone 00:39Z, parser checked on local QuickTime
`avc1`/`hvc1` and MP4 `avc1` files).

1. **A1: done** (§5a).
2. **A1 re-pick → A3 MOV:** the original video picked again in DM 2 (the caption is waiting), inspected in the page, sent
   as a **new** submission; labels and the A16's receipt with times.
3. **A2** image; **A3** camera clip; **A6** text while a video is checking, restart, Airplane Mode; **A5** play/seek/save and
   range fetch; **A7** with the iPhone in the background; **A9** only with an agreed fixture and restore.

## 9. Findings and carry-over

| Id | Finding | State |
| --- | --- | --- |
| O-1 | On the phone, loading the Messages list selects the newest conversation behind the list (`refreshThreads`, unchanged since C5). C6's saved-submission recovery keys on that selection, not on the conversation being on screen, so it loads that thread and sends one read-only status GET per visit. Read marks and the native "conversation open" key are correctly gated on on-screen. Harmless today; it means A1's status is asked whenever Messages opens. Shared code (Android); not changed here | observation |
| O-2 | My launch probe counted the tap journal's keys (2) instead of its rows (0); corrected in `tooling/probes/c6-launch.js`; the direct read showed `rows: []` | corrected |
| O-3 | My first Release archive used a relative path, which xcodebuild resolved under `ios/App`; the helper's check then failed. Moved out unused, helper re-run with an absolute path | corrected |
| F-MW2 (Android's window, server) | conversation reads drop the sender's `_moderation.admission`, so C6 shows "Awaiting review" during an automatic video check after a reload; expected on the iPhone too (same client and server) | server-owned; to be observed in the iPhone window |
| F-MW1 (Android's window, shared client) | a real-tap text send shows a second pending row for ~1 s (the journal's `tmp_saved_<op>` beside `tmp_…`; the saved-submission recovery effect, cf. O-1); fix prepared on Android's local `android/c7-mw-fixes`, not published | to be observed on iOS real taps; parity once Android publishes C7 |
| Carry | Android's 126 px return offset after a shared Verse link and the self-Verse `NaN` history hardening (Android's next batch, with F-MW1); iOS keyboard and VoiceOver, real inbox swipes (owner); Verse phase backlog | open |

## 10. Confirmations

No production migration, deployment, Railway/Vercel action, environment variable, provider or credential change from
this iMac; nothing pushed except `ios/phase-8b-device-testing` (guards present). APNs stays development; no TestFlight or
store action. No message sent from the iPhone; the stuck operation was kept intact until the owner's go and then removed only through A1 (§5a).
