# C7 Android execution cue sheet

Prepared after C7_CLIENT_READY. No live window or collector is active. This is a runbook, not a result.

## 1. Candidate and installation (independent of deployment)

Read `origin/server/c7-main-media-closure:docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json` once at the phase boundary. Require current/non-superseded status, full R and C, candidate revision and supersedes. C must be `f489267a4a880f18618bd6e473f41e50339fa352`; R's frontend tree must equal `14320df2d48c44f0146a0b50c8f455eda3e13c1e`. Inspect actual diffs, ancestry and three deployment guards. A docs head is not a new runtime candidate. If a replacement differs, assess the runtime diff and document a fresh equivalence decision or rebuild; never reuse an old install receipt silently.

Create an isolated worktree at exact R. Use the existing dependency/toolchain setup and ignored Google-services config. Check for an unused pr tag (pr-10 expected); build with explicit `-SourceRoot`, `-ExpectedSha`, `-Tag`, `-ArtifactRoot`. Build helper verifies junction target equivalence, source cleanliness, APK signer and web manifest. Run separate `install.ps1 -BuildReceipt <receipt> -ExpectedSha <full R> -Serial R5GL54K932P -Install`. Preserve signer `2883ac87…1556`, package `com.rorasocial.app`, version 1.0.0(2), namespace/activity and data. No uninstall or clear.

Launch and safe preflight: USB authorization; installed APK hash/size/signature and web manifest; account 30; normal app startup and online state; route shell; no stale diagnostic collectors. Do not open/send a participant test thread in preflight. Record installed R/revision, actual branch head, artifact, data/session result, and limitations in `android-install.json`. This install is authorized before deployment; F-MW2 live behavior is still unverified.

## 2. One owner cue to begin: C7_LIVE + START C7-A

Read the live receipt and pin R/revision, actual API/dispatcher/worker versions and website asset. Relay through owner: A16 mr.jj **30**, website @rora **54**, iPhone iamnaym0ri **28**; direct threads **210** (30/54), **2** (30/28), group **209**. Account 78 and server-only fixtures remain untouched. Record UTC and sampled clock offsets before interpreting latency.

1. **A7 Android recipient:** close recipient threads elsewhere; A16 goes Home. Use controlled photo then short video from the existing RoraTest8B fixtures. Start the audited watcher with a new output and stop path, explicit serial, `--window=C7-A --minutes=10 --every=500`. Wait for its `C7_A_ANDROID_WATCHER_READY` record, then relay readiness. Owner website sends to 210 and captures composer acceptance plus message ID/operation prefix. Server correlates admission/release/delivery/push. No acceptance means investigate that send immediately. Existing notification baseline is excluded; quiet update within the established run can be correct. Check recipient visibility and playback only after release evidence.
2. **Combined recovery/F-MW1:** real taps, not DOM clicks; one ordinary text online, one offline then reconnect; one row and one accepted operation. Restart/re-pick only a fresh agreed harmless fixture, preserve operation identity and caption. Same file resumes; different file refuses. Never recreate the cancelled iPhone operation. Recheck “Checking media…” across sender response, refresh and preview; a true human hold must retain its review label.
3. **Scoped device residuals:** cold offline launch then reconnect; normal shared Verse navigation/Back with before/after row ID, offset and loaded count (no history injection); one bounded empty/loading inbox swipe. Restore Wi-Fi/data after the offline segment. Real text entry and taps for edit UI/down-button screenshot.
4. **Main manual block:** owner observes TalkBack focus/activation on launcher → menu → Exit Verse and inbox actions; one agreed A16↔iPhone call with answer/audio/end; genuine camera capture/return after process death and picker cancel/deny/allow; private video seek and actual exported file existence/opening. Cancelling a share sheet is not export evidence. Bundle physical interactions and subjective sound/lock-screen observations into this block.
5. **A4/A8/A9:** server supplies identified fixtures and authorized reviewer outcomes in its named window. Do not manufacture privilege or replace profile/Verse assets without the agreed original/restore inventory. Website Android-video playback is @rora54/210. iPhone MOV playback as mr.jj30/2 remains a separately controlled iMac step with account restoration.

## 3. Collector control and PAUSE/END

`mw-push-watch.mjs` now requires output/serial/window/stop-file, defaults to 10 minutes, rejects over 90 minutes or invalid poll rates, times out individual ADB calls, publishes readiness only after a first successful poll, excludes pre-existing records and writes a final stop reason. `--dry-run` performs no device action. Syntax, default dry run and five invalid limit cases were verified locally; live collector/push behavior is not yet tested.

On PAUSE or END create the exact stop file supplied to this run (or interrupt with SIGINT); stop signals and the file are checked at each bounded poll, then a final receipt is saved. Cancel every collector/restart watcher and record its end. No automatic restart or replay. Restore temporary settings, close CDP sockets, remove only task-created ADB forwards and record completed/failed/unexecuted cases. Escalate unexpected traffic or a request storm immediately through the owner.

## 4. Script audit and limits

- `wa-shared-verse-return.mjs` uses normal app navigation and hardware Back, no `pushState` call. It reads a thread and therefore runs only inside the window. Its legacy programmatic pagination should be replaced during execution by real swipes where timing matters; the new browser regression already uses wheel input to cancel initial smooth scroll. Do not describe a DOM-click Send as F-MW1 proof.
- `cdp.mjs` defaults to launch and port 9222, and `close()` only closes the socket. Track/remove any forward explicitly; do not reuse a listener from another tool. Orientation's ephemeral forward was removed. No native notification-binding “status” probe is assumed read-only.
- No old watcher was restarted. No raw private text, captions, tokens or full operation IDs belong in receipts. Use synthetic cue, message/thread IDs, prefixes, lengths, timestamps and hashes. Do not open mailboxes to inspect old share drafts.

Main/media closure still requires the server evidence for A1/A7, live F-MW2, combined phone recovery, A4/A8/A9 and remaining Main cases. The Verse inventory is prepared separately; broad Verse mutations and store work remain later gates.
