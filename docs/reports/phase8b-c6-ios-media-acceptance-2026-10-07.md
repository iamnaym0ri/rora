> Current C7 continuation: [Codex C7 iOS report](codex-c7-ios-main-media-closure-2026-10-08.md). This C6 report is historical evidence.

# Phase 8B C6 catch-up and media acceptance: iOS track (iMac / iPhone), 2026-10-07

**Recipient:** the central coordinator, through the owner. **Brief:** `Rora-iMac-C6-Catch-Up-and-Media-Acceptance-2026-10-07.md`
(owner folder). **Status file:** `docs/mobile/product-readiness/ios-status.json`. **Evidence:**
`phase8b-c6-ios-media-acceptance-2026-10-07-evidence/` (`receipt.json`, `builds.json`, `device/`, `tooling/`). **Owner copy:**
`/Users/josh/Downloads/roraDev/2026-10-07-c6-ios-catchup/`. **Living report:** updated in place.

**Checkpoint (2026-10-08 05:2xZ): `IOS_C6_MEDIA_ACCEPTANCE_PARTIAL`.** The iPhone runs the C6 app source (`301af7af`)
as iOS merge **`2340e6d1`**, installed in place at 22:45:31Z with its data kept. The server's release receipt
(`docs/reports/media-safety-release-2026-10-07.md` at `f68e6dfb`) establishes backend readiness. Live on the real iPhone
against production `ae721153`: **A1 PASS** (`779e7900…` cancelled through the real route, caption restored, nothing sent;
§5a); **A2, A3, A5, A6, A7 run with the owner** (§5b): photos and QuickTime/MP4 videos admitted, held, released once and
playable; text never waits behind media; restart and offline lose nothing and duplicate nothing; one notification per
message after release. Two **shared defects found and fixed** for Android on the iOS branch (`8ad79de3`, `36ccf3da`, §5c):
the re-pick after a restart lost the picked file on the iPhone, and a delivered re-pick could come back as a stopped row.
Both fixes are **proven on the iPhone in test build T2** (now installed; the A16 stays on pr-9 = `301af7af` until Android's
next candidate carries them). Remaining: Android's adoption; A4/A8 (server/reviewer); A9; the website's playback of
iPhone video; server correlation of push timings.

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

## 5b. iPhone media window with the owner (2026-10-08 01:07Z–04:56Z, DM 2, iPhone 28 → A16 30 and back)

Recorder `tooling/probes/win-arm.js` (requests with ids, admission fields and Idempotency-Key prefixes; row labels every
250 ms; picked files inspected in the page; no message text), removed at 04:56Z with every patched function native again.
Times are the iPhone's clock unless "server"; Android measured the server about 1.5–2 s ahead. Evidence:
`device/window/`. Bodies of media-only messages are the client's 12-character `[attachment]`.

**What the iPhone uploads.** The web view's picker hands over a **QuickTime (`qt  `) H.264 (`avc1`) 480×360 file with a 90°
rotation matrix, AAC audio and four Apple metadata (`mebx`) tracks**, from Photos and from the camera alike (moov after
mdat). No HEVC reaches the server from the iPhone, and the resolution is the picker's medium export, far below the
camera's (a product limit to note, not a contract failure). Photos arrive as JPEG and are re-encoded smaller before upload
(75,623 → 56,517 B). A Photos MP4 kept its container (9.4 MB).

| Case | Message | Observed | Result |
| --- | --- | --- | --- |
| A1 re-pick → A3 MOV | 296 | caption + QuickTime 674,398 B (bytes differ from 6 Oct's 548,036 B pick, so "same file" cannot be shown by digest; a new submission either way); 201 `checking` in 1.9 s → "Sending…" → "Checking media…" at 2.5 s → released **15.6 s** after admission (server) → player at +19.6 s; iPhone 360×480 portrait, sound, seek, Save OK (owner); A16: arrived once, upright (owner) | **PASS** |
| A2 photo | 297 | JPEG; 201 in 1.5 s; released **2.8 s** after admission; shown 6.1 s after the tap; "Checking media…" flashed (the client lags the server's clock, as on Android) | **PASS** |
| A3 camera | 298 | QuickTime 638,058 B, 5.96 s, same shape as above; released **11.6 s** after admission; **"Awaiting review" shown 02:29:04–02:29:12 during the automatic check (Android's F-MW2, server: reads drop the sender's admission)**; A16: once, upright (owner) | **PASS**, F-MW2 reproduced |
| A6 text during check | 299 | sent 9.7 s after the clip, while it was checked; 201 in 1.0 s, delivered at once; a second unsent row showed for <1 s (Android's F-MW1) | **PASS**, F-MW1 seen |
| A6 restart after send | 300, 301 | Rora ended from the iMac 4.5 s / 4 s after release (my first attempt inside the check failed on a tooling error); relaunch: journal empty, each message once, nothing resent | **PASS** (restart after release) |
| A6 restart during upload | (305) | Rora ended 3 s into a 9.4 MB upload (operation `de56f886`); relaunch: journal row `sending`, 1 attempt; DM 2: one stopped row "Pick the same file again to finish sending, or remove it."; status check 404 `operation_not_found` (never committed) | **PASS** up to the re-pick |
| A6 re-pick | 305 | **first try: the picker opened, a video was chosen, nothing arrived (F-I1, §5c)**; with a diagnostic holding the input: change at 04:05:17, the same 9,414,345-byte file verified, **POST under the same Idempotency-Key `de56f886`** → 201 (305), released 24.2 s after admission, journal cleared, once on the server | **FAIL on the shipped build** (fixed, §5c) |
| A6 offline | 306 | Airplane Mode: the send failed at the network (status 0) under operation `3f280dd7`, **two pending rows for the ~44 s offline (F-MW1, much more visible offline)**; reconnect: status 404 → POST under the same operation → 201 once (306) | **PASS** (no loss, no duplicate), F-MW1 seen |
| Screening reuse (same user, identical bytes) | 301, 302 | QuickTime 674,398 B: new 15.6 s (296) → reuse **4.1 s** (301); MP4 9,414,263 B: new 22.0 s (300) → reuse **3.8 s** (302) and 4.3 s (303) | measured |
| A5 range (iPhone) | 296, 308 | authorized `Range: bytes=0-1023` → **206**, 1,024 bytes, `video/quicktime` / `video/mp4`; anonymous → **404**; `Content-Range` not readable from the page (not exposed to cross-origin script; the server's smoke recorded it) | **PASS** |
| A7 push to the iPhone (A16 sends, Rora in background) | 307, 308 | photo 307 (JPEG 527,887 B) released 5.0 s after admission: **one alert with banner**; video 308 (MP4 11.6 MB) released 23.8 s after admission: **one notification, no banner: a quiet update by design** (contract v2 runs: first of a run alerts, later ones in the same unread conversation within 10 minutes are `passive`, priority 5); both enriched with mr.jj's name; none before its media was viewable (owner); the tap opened DM 2 (warm, same process) | **PASS**; exact push times for the server to correlate |
| A5 iPhone as recipient | 308 | 1080×1920 portrait, 5.24 s, sound and seek OK (owner); range 206 / anonymous 404 | **PASS** |

Server copies: one each for 296–306 (the iPhone) and 307–308 (the A16); no duplicates; journal and unsent store empty at
the end. Extra test sends caused by my tooling (302, 303 and the owner's 304, copies of the same test video) are labelled
here so the server can ignore them.

## 5c. Shared defects found in the window, fixed for Android (`8ad79de3`, `36ccf3da` on Android `fd1aac72`)

**F-I1: the re-pick after a restart lost the picked file on the iPhone.** `repickFilesFor` created a detached
`<input type=file>` held only by its own handler; iOS WebKit collected it while the picker prepared a video, so `change`
never reached Rora and the row stayed "Pick the same file again…". Reproduced in the real app view with a temporary
two-button harness (no network, removed): **detached 3 of 3 lost** (including the owner's first natural try), **attached 2 of
2 delivered** (04:14–04:17Z, `device/window/repick-test-1.json`). Fix `8ad79de3`: the input is appended hidden before
`click()` and removed on `change` or `cancel`.

**F-I2: a delivered re-pick could come back as a stopped row.** The recovery effect used the render's journal snapshot;
when the resumed send was answered before that effect ran, the job had left the queue and the journal, so the send counted
as a leftover and its stopped row was added again beside the delivered message, for good (Chromium and WebKit with quick
answers; on the iPhone the 10 s upload hid it). Fix `36ccf3da`: the effect reads each journal row live and leaves one that
is gone or has moved on to the next render. Related to, but not the same as, Android's F-MW1 (a new send's row before its
job is queued); both are in this effect.

| Proof | Result |
| --- | --- |
| Contracts `repickAttached` 3/3, `savedSubmissionsLive` 3/3 | each fails 2/3 on `301af7af` |
| Playwright `tests/visual/messages-repick-attached.spec.ts` | **2/2 Chromium, 2/2 WebKit**: input attached and hidden while the chooser is open; the same file resumes the **same** Idempotency-Key; the input leaves the document; no stale row; a different file is refused ("Attach the same files again to send this") and nothing is sent |
| Negative controls | on `301af7af`: case 1 fails (input detached), both engines; with `8ad79de3` alone: case 1 fails on the stale row, both engines |
| Suites on the fix | `test:account-state` 271/271, `test:mobile` 205/205, legal bindings 306/0, legal guard 2/2 |
| Device (T2, no diagnostics) | **PASS**: test build T2 (iOS `f52d048f`: C6 + `8ad79de3` + `36ccf3da`; App `9e6e77d0…`, NSE `2b1e57e3…` unchanged, web manifest 159 files `fee54164…`) installed in place 05:14:53–05:15:07Z (bundle `42E164D3-…`, account 28 and binding kept). Rora ended 3 s into a 9.4 MB upload (05:50:12–15Z; operation `337c7e89…`, journal `sending`/1); relaunched page with **no instrumentation**; the owner's single re-pick sent at once: operation status **200 `committed`, message 309**, the only new copy; no stale row; journal empty; the hidden input removed (`device/window/t2-*.json`). Shipped C6 on the same flow: 0/1 natural, 0/2 detached in the harness |

Publication: both commits are on `origin/ios/phase-8b-device-testing` (merge `eea19e8e`), each with Android `fd1aac72` as
parent, so Android can take them as they are (`ios-status.json` `sharedChangesForAndroid`). Parity is not claimed until
Android's next candidate carries them and both phones install it.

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
| A2 image delivery | contracts | — | server smoke; 297 released 2.8 s, 307 5.0 s after admission | 297 iPhone → A16 and 307 A16 → iPhone, once each (§5b) | **PASS** |
| A3 video ingestion (camera, picker, MOV) | QuickTime in `accept` | — | QuickTime admitted (296, 298, 301), MP4 (300, 302–305); released 11.6–24.2 s new, 3.8–4.5 s on same-user reuse | picker and camera both give QuickTime H.264 480×360 + 90° rotation, AAC; plays upright on iPhone and A16 (owner) | **PASS**; F-MW2 seen (server) |
| A4 review/refusal/failure | labels in source/tests | — | server staging fault injection | — | server-led; iPhone observes UI only |
| A5 playback and authorization | — | — | range 206 authorized, 404 anonymous (296, 308) | iPhone plays its own MOV and the A16's MP4 upright, sound, seek, Save (owner); A16 plays the iPhone's MOV upright (owner) | **PASS** on both phones; the website's playback of iPhone video still to check |
| A6 durable sends | queue/journal tests; repick fix tests | — | same operation resumed after restart (`de56f886`, `337c7e89`) and after offline (`3f280dd7`) | text during check, restart after send, restart during upload, offline: nothing lost or duplicated; **re-pick lost the file on shipped C6 (F-I1)**, works on T2; F-MW1 duplicate rows | **PASS on T2**; the shipped C6 re-pick fails until Android adopts `8ad79de3` |
| A7 side effects / push | — | — | push times for 307/308 to be correlated by the server | one notification per message, none before the media was viewable; first alerts, second is a quiet update (design); tap opens DM 2 | **PASS on the phone**; server correlation pending |
| A8 message 278 | — | — | reviewer queue | — | observe only (owner/server decide) |
| A9 covered surfaces | DM accept list | — | — | **D-010 accept list PASS** | not run (needs agreed fixtures and restore for profile/banner/Verse surfaces) |

## 8. What remains, and who acts

| Item | Needs | Next step |
| --- | --- | --- |
| Device proof of `8ad79de3` + `36ccf3da` | — | **done 05:50Z on T2** (§5c); the iPhone keeps T2 until the next shared candidate |
| Android adoption | Android | take `8ad79de3`, `36ccf3da` (parent `fd1aac72`) into the next candidate with its F-MW1 fix; the iPhone consumes that candidate (merge, build, install, recheck) |
| F-MW2 | server | conversation reads keep the sender's `_moderation.admission` (Android's brief has code pointers) |
| A7 timings | server | correlate push jobs for 307/308 with release (`visibleAt` 04:34:51.367Z, 04:36:32.764Z) and the iPhone's alert/quiet update |
| A1 confirmation | server | no message ever committed under `779e7900…` |
| A5 website | owner | play an iPhone MOV (296 or 298) on the website as mr.jj: orientation, seek |
| A4, A8 | server / reviewer | staging fault injection; 278 through the held-media queue (iPhone observes only) |
| A9 | owner + agreed fixtures | profile picture/banner, Verse persona, board cover etc. with restore |
| Main carry-over | owner windows | iOS keyboard and VoiceOver, real inbox swipes; Android's 126 px return offset; Verse phase backlog |

## 9. Findings and carry-over

| Id | Finding | State |
| --- | --- | --- |
| O-1 | On the phone, loading the Messages list selects the newest conversation behind the list (`refreshThreads`, unchanged since C5). C6's saved-submission recovery keys on that selection, not on the conversation being on screen, so it loads that thread and sends one read-only status GET per visit. Read marks and the native "conversation open" key are correctly gated on on-screen. Harmless today; it means A1's status is asked whenever Messages opens. Shared code (Android); not changed here | observation |
| O-2 | My launch probe counted the tap journal's keys (2) instead of its rows (0); corrected in `tooling/probes/c6-launch.js`; the direct read showed `rows: []` | corrected |
| O-3 | My first Release archive used a relative path, which xcodebuild resolved under `ios/App`; the helper's check then failed. Moved out unused, helper re-run with an absolute path | corrected |
| F-MW2 (Android's window, server) | conversation reads drop the sender's `_moderation.admission`, so C6 shows "Awaiting review" during an automatic video check | **reproduced on the iPhone** (298, 02:29:04–12Z); server-owned |
| F-MW1 (Android's window, shared client) | a real-tap text send shows a second pending row (the journal's `tmp_saved_<op>` beside `tmp_…`) | **reproduced on the iPhone**: <1 s online (299), **the whole ~44 s offline** (306); Android's prepared fix (`android/c7-mw-fixes`, unpublished) |
| F-I1 (iOS, shared client) | re-pick after a restart: the detached input is collected by iOS WebKit and the pick is lost | **fixed `8ad79de3`** (for Android); **proven on the iPhone in T2** |
| F-I2 (shared client) | a delivered re-pick can come back as a stopped row (recovery effect's stale snapshot) | **fixed `36ccf3da`** (for Android); Chromium/WebKit proven; no stale row on T2 |
| P-1 (iOS product limit) | the web view's picker uploads 480×360 H.264 for every video (camera and Photos) | for the owner: a native picker/export setting would be needed for higher quality |
| Carry | Android's 126 px return offset after a shared Verse link and the self-Verse `NaN` history hardening (Android's next batch, with F-MW1); iOS keyboard and VoiceOver, real inbox swipes (owner); Verse phase backlog | open |

## 10. Confirmations

No production migration, deployment, Railway/Vercel action, environment variable, provider or credential change from
this iMac; nothing pushed except `ios/phase-8b-device-testing` (guards present). APNs stays development; no TestFlight or
store action. No message sent from the iPhone; the stuck operation was kept intact until the owner's go and then removed only through A1 (§5a).
