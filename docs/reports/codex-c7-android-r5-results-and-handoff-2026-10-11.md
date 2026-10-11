# Android R5 physical results and coordinator handoff — 2026-10-11

## Disposition

**The authorized Android no-send subset is complete at a safe handoff: 14 scoped PASS, 2 FAIL, 6 NOT_RUN groups. This is not overall beta acceptance.** Both new failures are preserved for coordinator triage. No runtime patch, build, replacement installation or deployment was performed during this window.

The owner confirmed portrait behavior, clean return from native presentations, the inbox header/six filters, actual pinch suppression, and visible Save/Cancel in Main DM and legacy Look Into. Cold offline/Retry/reconnect passed autonomously. Account30, the existing session/signer and all three draft values remain preserved; durable pending actions are zero. The A16 is on Home, with Rora last parked on Main Feed. **Android needs no further owner phone action for this subset; iPhone may take its authorized turn through the owner.**

Coordinator priorities:

1. Triage **ANDROID-R5-FULLSCREEN-BACK**: one system Back navigates out of the conversation while the video remains the DOM fullscreen element.
2. Triage **C7-R5-LOOKINTO-VERSE-RETURN**: returning from Enter Verse loses the original Look Into conversation context and lands on Main's DM list. A displayed-name mismatch is separately unresolved, not proved wrong-thread navigation.
3. Agree any repair/review/candidate cycle before replacing pr-15. Arrange the separately coordinated remaining messaging/recovery/call/live inbox cases and missing fixtures. No such window starts from this report.

Machine receipt: [android-r5-physical.json](../mobile/product-readiness/c7-2026-10-08/android-r5-physical.json). Existing [installation receipt](../mobile/product-readiness/c7-2026-10-08/android-install.json) and [installation report](codex-c7-android-install-r5-2026-10-11.md) remain separate and unchanged. This report supersedes the earlier physical progress/wait record.

## Exact installed identity

| Item | Identity |
| --- | --- |
| Batch / revision / build | RORA-C7-20261008 / 5 / **pr-15** |
| Combined R | `73e1f01db954f3ff482d79ee545d76d8c688e412` |
| Client C | `afe687f6a2f644bf8d8d277c134998f3ec97de11` |
| Combined frontend | `6c1ef2825fad1a171e7ba5045f145ecfc80eb62a` |
| Combined root | `e5e09ad760ffc5973eda6542b2f5c6df4bce6743` |
| Matching iMac source review | `df84b5df1fe92b206a8ed593990f905a09188851` |
| APK SHA256 | `af1e7e59651b5a946c01f0d9eef3dcda199e18ede7034993d897efa64cca71d6` |
| Existing signer SHA256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Loaded module | `/assets/index-a83THYVN.js` |
| Device | Samsung Galaxy A16 SM-A166U, Android16/API36, account30 |

Debug signer limits remain: this does not certify distribution signing. Exact installation/artifact/native-byte proof remains in `install-r5/`; no rebuild or repeated baseline suite was needed here.

At this handoff, one fetch obtained server publication `b789bd4fb3dee27d521d69ce8648deb0f139fb10`; iMac remained `df84b5df1fe92b206a8ed593990f905a09188851`. Candidate/control/handoff were inspected; R5 identities remain unchanged and current. Server platform-progress fields awaiting platform receipts are that publication's reconciliation state, not evidence this device remained R4. `handoff-control-check.json` records receipt blob hashes/pins. Documentation tips were not built.

## Window and method

Device window: **2026-10-11 20:02:52.979–20:23:41.069 UTC**. The earlier preparation/install wait is superseded by this completed window. The owner explicitly requested completing all available authorized checks before reporting next dependencies.

Actual settings: fontScale1.0, accessibility off, viewport384×832 CSS px, DPR2.8125, auto-rotate enabled. Owner rotation, visual observations and pinch are separate from controller ADB taps/swipes, CDP geometry, read-only IndexedDB snapshots and screenshots. No mock layout is labelled physical acceptance. No journal/fetch monkeypatch or recovery fault injection was used.

`E/` below means [r5-physical-20261011](codex-c7-android-main-media-closure-2026-10-08-evidence/r5-physical-20261011/). `owner-observations.json` transcribes exact responses; final transcription times are not claimed as independently measured observation times. Original case timestamps remain in each JSON.

## Case results

| Case | Result | Evidence / exact scope |
| --- | --- | --- |
| Sideways cold launch, both directions, background/resume | **PASS** | `sideways-cold-launch.json`, `sideways-left.json/png`, `sideways-right-resume.json/png`. Owner held top left for cold launch, then top right; portrait384×832 with auto-rotate1. Owner: “Yes, stays portrait and usable.” |
| Native camera / picker / share cancellation | **PASS** | `native-presentations.json`, `share-cancel.json`. Samsung camera, Android picker and share chooser cancelled; clean portrait return without attachment. File and photo commands both resolved to Photo Picker; DocumentsUI not separately certified. Owner: “Yes, clean and usable.” External activity orientation is outside MainActivity's lock guarantee. |
| Existing video fullscreen portrait | **PASS** | `fullscreen-confirm-entered.png/json`: video323 expanded to384×832 portrait. Paused presentation, not fresh playback/delivery certification. |
| Fullscreen system Back | **FAIL** | `fullscreen-confirm.json`, entered/first-back PNGs. Detail below. On-screen exit-button behavior not certified by this Back case. |
| Inbox initial header / all six filters | **PASS** | `inbox-initial-clean.json`, `inbox-initial-screen.png`. Font1.0; six filters initially visible in one row; owner: “Yes, aligned and all six visible.” |
| All six safe filter activations | **PASS** | `inbox-tab-{all,unread,requests,content,mentions,social}.json`: actual coordinate taps, correct selected sections. No live row/action opened. |
| Inbox list, swipes, close/reopen | **PASS** | `inbox-last-row.json`, `inbox-swipe-next/previous/dismiss.json`, `inbox-reopened.json`. Last footer bottom533.9 within list bottom554.7; All→Unread→All; dismissal/reopen. |
| Existing inbox row layout | **PASS, fixture-limited** | Conversation210/2/209, activity19/8/7/2 and friend-request1829/36/21 rows in `inbox-tab-all.json` and last-row evidence. Metadata/footer bounds clear in tested layout. Friend requests are not invitation fixtures. |
| Invitation rows / live nested actions | **NOT_RUN** | No representative invitation fixture; live Read/Dismiss/Accept/Decline excluded. Bounds/focus do not certify mutation activation. |
| Look Into existing name / Info controls | **PASS, fixture-limited** | `lookinto-header.json`, `lookinto-header-screen-complete.png`. Name`iamnaym0ri` fits (client/scroll width101); Info32×32; Enter Verse94.9×32; clear hit targets. Info opens/closes. |
| Extreme long-name header | **NOT_RUN** | No such fixture manufactured. Existing-name pass does not certify all long names. |
| Look Into Enter Verse return | **FAIL** | `lookinto-header.json`, `verse-return-confirm.json`, `verse-return-exit.json` and PNGs. Enter works; original Look Into return context is lost. |
| Look Into composer focus/dismiss | **PASS** | `verse-return-confirm.json`: actual focus/keyboard and Back dismissal, no typing/send/draft change. |
| Main DM Edit/Cancel | **PASS, exact modes below** | `main-edit-closed-native.json`, `main-edit-open.json`, `main-cancel-closed/open.json`. Owner visibility; Cancel preserves message320. |
| Legacy Look Into Edit/Cancel | **PASS, exact modes below** | `lookinto-edit-closed/open.json`, `lookinto-cancel-closed/open.json`. Owner visibility and unchanged original text after Cancel. |
| Native Look Into / continuous IME tighter scroller | **NOT_RUN** | No native channel/work fixture. Normal action menu closes IME before Edit; open-start is not continuously open IME. |
| Pinch / double-tap / ordinary interactions | **PASS** | `zoom.json`: owner actual pinch “Yes, stayed the same size”; ADB double-tap137ms apart on non-action title; scale1 before/after. Safe taps/swipes and real keyboard focus worked. |
| Cold offline / icon / Retry / reconnect | **PASS** | `offline-retry.json`, `offline-screen.png`. Actual durable zero before disconnect/reconnect. Offline Retry truthful; restored network/Retry returns `/me200`, account30, same3 drafts,0 actions. |
| Production503/rate-limit variants | **NOT_RUN on phone** | Existing authorized source/mock proof retained; no production outage manufactured. |
| TalkBack / enlarged text | **NOT_RUN / deferred** | Owner's core-functional priority retained. Earlier findings remain recorded, not waived. |
| Fresh arrivals, recovery faults, calls, Save, live inbox actions | **NOT_RUN here** | Separately coordinated scope/fixtures. No server/native notification collector. |
| Cleanup/data/settings | **PASS** | `cleanup.json`; details below. |

## Inline editors: exact renderer and entry coverage

**Main DM:** account30's already-read message320/thread210. Ordinary closed-keyboard entry used app autofocus, without post-entry scroll/refocus. Keyboard top474 CSS px; action bottom380.66, visible/hittable within scroller. Owner: **“Yes, both fully visible.”** Controller tapped Cancel; original text SHA matched. Keyboard-open-start also passed geometry/cancellation, but its menu closed the IME (358→0→358); continuous IME remains untested.

**Legacy Look Into:** Verse1, read thread`50a596f5-9edb-40b9-8550-f450a7908417`, owned message`6db3a320-5ea8-471b-9bb9-e5a105a10a74`, self subaccount12 under retained main account30. Fresh inventory recorded unread0. Closed-start autofocus gave action bottom388.38 above keyboard top474; owner: **“Yes, both fully visible.”** Closed/open-start Cancels preserved text hash`c96f9aff39bbd75e9c64eb33d6e3bc90a69982d4aef60007aa4a76ef8757652f`. Same IME menu limitation.

**Native LookIntoNativeConversation:** missing fixture, NOT_RUN. Do not infer all three editors passed. Save was never pressed. The R2 action-row obstruction is closed for these tested R5 ordinary paths with owner visual proof.

## Failure 1 — ANDROID-R5-FULLSCREEN-BACK

Reproducer: already-read thread210/video323 → real video fullscreen control → Android Back once.

`fullscreen-confirm.json` records fullscreen expansion from230.4×499.2 to384×832. Entered screenshot confirms it. One Back changes phoneView`thread`→`list` while `document.fullscreenElement` remains VIDEO; hidden video becomes0×0. Screenshot shows the conversation list. A second Back navigates `/profile/mr.jj` and clears fullscreen. Cleanup required no restart.

This is **Back priority/state cleanup**, not a claim a visually fullscreen video remained stuck over the list. Portrait passes independently. Inline playback and the fullscreen on-screen exit button were not re-certified by this case.

Source lead: `rora-frontend/src/platform/NativePlatformBridge.jsx` handles registered dismissals, modal escape and history without first consuming fullscreen. Its R4/R5 blob is identical: `af49633c0e88d72eb8ba2b1291738da8a20d0a29`. Newly observed Android evidence, **not a demonstrated R5 regression**. Capacitor custom-view behavior was inspected as context; no complete native cause proof or patch is claimed. Other platforms remain untested.

Affected repair proof: fullscreen enter/Back returns same thread with fullscreen cleared; on-screen fullscreen exit; next Back closes only conversation; portrait and native presentation cleanup remain valid. No send needed.

## Failure 2 — C7-R5-LOOKINTO-VERSE-RETURN

Reproducer: existing read legacy Look Into fixture → Enter Verse → canonical Aesthetics Messages/detail settles → Back out of detail and Verse.

`verse-return-confirm.json`: initial Main history index1, rail`lookInto`, phoneView`thread`, title`iamnaym0ri`, no `messageThreadReturn`. Settled detail `/verse/aesthetics/messages`, index3. First Back closes detail to Verse inbox at index2, retaining thread query. Subsequent Back (`verse-return-exit.json`) returns `/main/messages`, index1, **rail`dms`, phoneView`list`**. Original Look Into conversation is lost.

Evidence-label correction: confirmation helper's generic result says “RETURNS_LIST,” but its first-Back fields still show Verse. Subsequent exit evidence records Main list. These are **distinct Back steps**. Earlier `lookinto-header.json` pressed Back before full canonicalization and is not the sole proof.

Screenshots show Look Into title`iamnaym0ri` versus Verse detail title`missMakim4`. **Destination thread identity was not separately captured.** This needs label/identity mapping review; it does not yet prove wrong-thread navigation. This narrows the earlier progress comment describing a different conversation. No send occurred; ordinary Verse entry/read calls accompanied the authorized navigation.

Source lead: `MessagesSection.jsx` has `rememberConversationReturn`, but `enterVerseMessaging` does not call it. File identical R4/R5: `0a5436c8af51530c5780fc639351bbeff4254963`. `verseNav.jsx` consumes the query, canonicalizes and dispatches OPEN_DM_THREAD, explaining the additional detail history step. Missing return snapshot is a concrete repair lead; no source changed here. Shared handler suggests browser/iOS reach, **not physical proof there**.

Affected repair proof: exact target identity across Enter Verse; natural detail/Back sequence returns same Look Into thread/reading position; next Back closes correct rail; existing profile/shared-post return and late-media/explicit Jump remain intact. Native channel/work needs its own fixture, not inferred legacy coverage.

## Preservation, cleanup and network accounting

`resume-boundary.json` and `cleanup.json` contain completed read-only IndexedDB transactions. All3 draft key/value hash pairs match after sorting; normal focus reordered rows without content loss. Third-draft provenance was already resolved. No historical action was manufactured for migration coverage.

Cleanup: `/me200`, account30, same session fingerprint and pr-15 entry,0 actions,0 attachments, no editor/IME/fullscreen, native fetch/IDB transaction functions, no C7/R2–R5 hooks. Per-case CDP/ADB forwards removed; final forward list empty. No native/server collector ran. App last Main Feed; phone Home.

Wi-Fi/data were1 before offline check and restored1. Settings match the **fresh resumed-window baseline**: font1.0, accessibility0, user_rotation0, accelerometer_rotation1. Owner enabled auto-rotate before resumption; earlier install/wait baseline was0. Retaining fresh owner-selected1 is intentional. No permission/signer change. Camera/picker cancellations left no composer attachment; share reused fixture download and selected no destination.

`bounded-network-summary.json` records ordinary presence/realtime/push-binding, already-read thread210/Look Into reads, Verse event/enter and Verse DM read. **Not a zero-network claim or continuous server audit.** No new message/upload/Edit Save/live inbox control/call/account switch/moderation/production action was exercised. No new server correlation is needed.

## Evidence limits and carried proof

- Setup failures retained: helper saw hidden selected thread; programmatic prepositioning opposed by latest-message hold; screenshot buffer exhaustion. Actual-swipe ordinary edit entry and corrected16MB capture produced positives. No runtime patch obtained those results.
- `finding-interpretation.json` separates setup errors, raw result-label limits and product findings. `finding-source-comparison.json` records R4/R5 blobs; unchanged source is not a retrospective physical PASS.
- Original observation-pending labels in case evidence are resolved by the separate owner ledger, not silently rewritten.
- Photo312/event1917, Video323/event1928, scoped recovery/cardinality/cancellation/reconnect remain closed without replay. Never replay0947aa67 or20dcb1ce.
- [R4 physical/Edit report](codex-c7-android-r4-pass1-and-header-polish-2026-10-11.md), [core functional/export report](codex-c7-android-core-status-and-zoom-2026-10-11.md), `android-physical-pass1.json` and `android-core-status.json` retain exact source/scope. Capture/picker selection and actual export destination/opening were not needlessly repeated. Existing-conversation scrolling does not close fresh-arrival/manual-reentry/late-growth. CDP reduced motion does not certify Android OS preference.

## Publication and next steps

This report, `android-r5-physical.json`, `E/window-state.json`, bounded evidence/helpers and a Git-blob-byte manifest are published on guarded `android/phase8b-device-testing`. Installation receipts, earlier source proposals, other branches and all worktrees are preserved. This publication contains **no application runtime delta**.

Coordinator should relay the two findings to iMac/server and decide the repair/acceptance scope. Installation/preflight PASS remains valid for installed bytes; these failures prevent calling the entire R5 affected subset PASS. Broader accessibility, missing fixtures, measured messaging/recovery faults, calls and live inbox actions remain explicit dependencies. Android is safely handed off for iPhone's authorized turn.
