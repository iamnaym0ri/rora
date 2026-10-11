# C7 Android — remaining core functional checks

## Active scope and identities

Owner requested finishing the important functional tests, excluding broader TalkBack/enlarged-text work. This report records the resumed safe checks; it does not claim all beta acceptance complete.

Installed and unchanged: **pr-14 / R4**, account30. R `f68cfcbfa0cc1cd392928c4f02184bbca8de5451`; C `41d97a3a574d97d79fa651478e250cd389ee4be3`; combined frontend `6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f`. Entry `/assets/index-Cta_PeuW.js` and the previously recorded session hash verified. No rebuild, installation, deployment, account switch or historical-operation replay.

Proposed UI/zoom source remains `233e00c47cd90f2b9936176c47b56907a5d6ef57`, frontend `1b3396484a3ed399fc8a663796d5d90e06a1df57`, on `android/c7-inbox-header-row`. It is not installed. Prior source/header proof and completed messaging/notification cases carry at their recorded scope.

## Progress ledger

| Case | Current disposition | Evidence / limits |
| --- | --- | --- |
| Safe boundary | PASS | Account30, exact R4 entry/session, zero durable actions, three unchanged draft hashes, no hooks/editor/attachment. Original settings retained. |
| Attachment chooser cancel | PASS | Normal visible Attach button and Cancel; no draft change. |
| Camera cancel | PASS | Native Samsung camera opened through Rora; Android Back returned with zero attachment and unchanged drafts. |
| Camera capture/return/removal | PASS | Owner took one harmless photo and confirmed the correct unsent attachment with no error. One attachment returned; UI removal restored all original draft hashes. No Send. Existing camera permission was already granted. |
| First camera permission request / denial | NOT_RUN | Existing grant preserved; no claim of a new permission prompt. |
| File-picker and photo-picker cancellation | PASS | Both ordinary chooser routes opened system activities and returned on Back without draft changes. |
| Photo-picker selection/return/removal | PASS | Owner selected one harmless photo. One unsent attachment returned without error; UI removal restored all original draft hashes. |
| Corrected Back on existing content | PASS, scoped | Existing thread2/shared message23;196 rows, same reading anchor and exactly0px offset change after real Verse navigation and Android Back. `scroll-back-native-hit.json`. |
| Early Jump, normal motion | PASS, scoped | Native ADB tap about1,075ms after Back; reached bottom within the two-second bound (first observed1,144.7ms after observer start), final gap0.0664px. `scroll-jump-normal.json`. |
| Early Jump, reduced motion | PASS with explicit instrumentation limit | Native ADB tap about904ms after Back; first bottom249.1ms after observer start, final gap0.1338px. Actual animator setting did not select the CSS query; this uses a CDP media-query override on the installed WebView. Android OS reduced-motion preference behavior remains uncertified. `scroll-jump-reduced.json`. |
| Latest on opening an existing conversation | PASS, scoped | First thread2 open had40 rows and bottom gap0.3777px. New incoming rows, manual bottom reentry followed by arrival, and controlled late-media growth remain unrun in this group. |
| Actual export destination and reopen | PASS | Rora Save file → Share or save a copy → Android Bluetooth → this Windows computer. Received `C:/Users/Joshua/Documents/63.mp4`;346,789 bytes; SHA256 `7c1d56da068969a1093c9748b215d63eb4115dbcf8ba8fd194e4f5d2da1702c1`. Owner: “Correct video; plays normally.” This is destination/file/open proof, not a repeat of closed video323 notification/delivery acceptance. |
| Fresh-send recovery edges / calls / live inbox actions | OPEN / COORDINATED | Fresh measured sends need current server watcher readiness. Calls require an owner-relayed counterpart cue. No collector or live mutation window has started here. |
| Server-led account/session/moderation | C7-S | No independent account changes or privileged actions. |

## Boundary and harness limitations

The first read-only IndexedDB probe timed out while Android had Rora suspended in the background. Rora was brought forward with Wi-Fi/data temporarily disabled, and the existing journal was then verified before reconnecting. No pending action existed. The first reconnect identity attempt ran before connectivity was ready; a subsequent harness URL was also corrected from `/me` to the established `/rora/main/me`. These failed setup captures are retained, not classified as app failures. The final correct endpoint returned HTTP200/account30.

The camera-confirm helper expected a native confirmation screen, but Rora was already foreground when the owner replied “Taken.” It performed no tap. The subsequent actual app snapshot found exactly one unsent attachment and no error; the owner confirmed it. No separate automatic-versus-owner camera confirmation behavior is inferred.

The scrolling setup initially assigned scrollTop without a fresh reader gesture, so the intended latest/older-page anchor protections held the view. Correct setup supplies a real touch takeover before each older-page request. A second setup issue tried the geometric center of a card taller than the viewport; corrected input used its visible, hit-tested intersection. These incomplete captures are retained. The measured successful navigation/Back/Jump uses actual ADB touch/key input; history loading/fixture positioning uses explicitly documented setup assistance. No scroll-hook replacement or injected incoming content was used. Both successful Jump taps occurred within the hook's two-second restoration interval; sampling includes controller/input overhead and is not pure animation duration.

Export setup corrected a controller selector (`summary`, not `button`, for Message actions) and scoped Save file to message323. The Bluetooth picker adds direction marks around the local computer name; comparison strips those marks while still requiring the exact authorized computer. Windows accepted the file without a new passkey pairing. Its Location field is read-only: the controller's attempted custom path change failed, and Finish saved into the default Documents folder. That actual file was located and independently hashed; an existing Downloads copy was not substituted. Documents creation03:15:10.5673479 UTC and modification03:15:12.7992193 UTC belong to this transfer. The new copy was opened through Windows' normal video association and the owner confirmed playback. No Google Photos login/upload or cloud transfer occurred. The standard receiver workflow is documented by [Microsoft](https://support.microsoft.com/en-us/windows/hardware/bluetooth/send-and-receive-files-over-bluetooth-in-windows).

An automatic tool-policy check rejected one combined file-verification/open/cleanup command. Verification, receipt writing, normal video opening and closing the task-opened Settings window succeeded as separate narrowly scoped steps. The unused empty proposed destination directory was left alone; no file deletion was needed. This was a tooling rejection, not an application or artifact mismatch.

The USB transport subsequently stopped answering shell commands while ADB still listed the device. One host-side reconnect released the blocked read-only commands; owner unplug/replug restored service. App PID27954 remained the same. No app restart, uninstall, data clearing or build change was used to repair USB. Final cleanup also corrected a harness assumption: the phone intentionally hides its dock within a conversation. The normal Back-to-conversations control exposed Feed, then Android Home parked the app.

Device observations use brief CDP attachments and ADB input. API records cover those attached intervals, not a continuous server collector. Observed writes are ordinary thread-read, presence, push-registration, subscription and Verse-navigation event traffic. The Verse event endpoint was checked against `MessagesSection.jsx`/`verseEvents.js`: normal shared-content navigation emits the enter event. No message send, upload, cancellation or edit-save request was observed. The camera/file-selection source remains local until explicit submission; `saveToGallery:false` and app-owned temporary-capture cleanup preserve the user's library.

## Evidence and resumption

Evidence folder: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r4-core-finish-20261011/`.

## Cleanup and carry-forward

`cleanup-complete.json` is the successful final boundary, superseding the incomplete cleanup attempts without deleting them. Account30 and session retained; three original draft hashes match independent of row order; zero pending actions, attachments and editors; no temporary hooks; native fetch and IndexedDB transaction methods; media-query override removed; animator setting restored to its original absence; all nine recorded settings restored; original camera permission and Bluetooth-on state preserved. App-owned export and temporary camera caches are empty. App left on Feed, then Home; task ADB forwarding removed. Windows receiver exited after Finish and the task-opened Bluetooth Settings window was closed. The received video stays in Documents. No native/server collector is running from this work.

`source-scope.json` verifies the exact R4 checkout/frontend and six camera/picker/export/Main files. Those files are byte-identical to accepted R2 client and the current233e00c4 proposal. This supports carrying their functional passes at this scope. It does not certify unrelated proposal CSS or the new packaged viewport. No runtime source change was made in this continuation.

At the single handoff fetch: server `9fad1fca452c40032d72746ee0e268f8faf1f519`, iOS `0ca07eb70eceed88e8cb309d2c19cd7698643143`. Server control remains current, non-superseded R4. No newer combined candidate or matching review for233e00c4 was inferred. The published server control still describes the older limited inbox/edit window; this report separately records the owner's later direct instruction to finish safe local functional checks. It grants no new measured-send/collector/deployment window.

## What the coordinator needs next

**Important testing is still not all complete.** Accessibility is excluded from this core status by owner preference. These are concrete remaining dependencies, not requests to repeat the closed cases:

1. Arrange a named Android recovery/arrival window and relay fresh **SERVER_WATCH_READY** for account30↔54/thread210 before any fresh correlated send. Remaining work is post-dispatch interruption/reconciliation, acknowledged deletion→force-stop→restart, applicable timeout/late completion/cancellation-state boundaries, and corrected latest/older-reader/manual-reentry behavior during genuinely new arrivals/late layout. Keep the existing strict-completion measurement distinctions. Use fresh IDs and harmless fixtures only. No production fault injection.
2. Relay explicit iPhone counterpart availability/cue for the remaining call checks, after agreeing owner attention. No call has been started here. iPhone owns its own acceptance results.
3. Assign the still-unrun live inbox read/dismiss/invitation actions and missing native Look Into fixtures to an appropriate window. Do not infer their usability from focus-only/layout evidence. First-use camera permission/denial, document-provider selection (separate from photo selection), and camera process-death restoration remain narrower physical gaps; normal camera/picker functionality has the passes above.
4. Keep A4/A8/A9 and privileged/account/session cases in server-led C7-S. Never replay0947aa67/20dcb1ce; Photo312 and Video323/event1928 remain closed. Carry scoped R2 recovery/ownership/cancellation/reconnect and R4 inbox/Edit-Cancel proof.
5. Route the unchanged proposed233e00c4 UI/zoom source for exact-source iMac review and the next coherent combined candidate. Its header/Look Into/one-row polish and app zoom lock remain source-only. Existing conditional exact-R installation authorization still requires matching source/control/signing and a safe device boundary. No build, replacement installation or deployment is cued by this report.

Coordinator receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-core-status.json`. The prior core-status receipt is archived; R4 installation and earlier physical receipts remain unchanged. All successful and incomplete local captures are retained in this evidence folder, with controller failures distinguished from product results.
