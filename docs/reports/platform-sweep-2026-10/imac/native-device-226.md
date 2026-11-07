# Round 2.2.6 — iOS call device and capture boundaries

Task `imac-fix`, execution `imac-mw68xwcs-vl77s`, owner request #2123
`4218fbc1-8308-452b-8c8f-d98d6aca1953`. Part 6 I-01/I-02/I-04/I-05.
Working base `1a915ab00027f2b984bfc2ece8bda0117ff5a873`; native baseline
`d2c298e715dafa0a30bcee6260f50e8eefd36601`; branch `ios/platform-sweep`.
Client used for source inspection and the build-only composition:
`4f7304b8084ba61b65ca4c234a328036cd9e31c6`, fetched from
`origin/android/platform-sweep-225-ui`. The new Android branch was not yet
published when this build was pinned. Source composition is recorded in
[evidence/native226/build-inputs.json](evidence/native226/build-inputs.json).

## Disposition

**Implemented, source/fixture evidence only:** native call vibration, accessory-
respecting speaker routing, and a WebView capture gate. New findings 752 and 753
are `fixed-unverified`, pending independent review and the owner's release check.
Shared findings 754 and 755 are `open` for Android. No shared client was edited.
No phone observations, install, social actions, archive, upload or production
changes occurred. No owner acceptance is claimed. Historical delivery #2118 and
server reconciliation #2121 are complete and were not repeated.

## Feature → code → verdict → fix (I-02)

All rows are **C/source**, not physical-phone passes. Host fixtures are explicitly
identified below. The client column refers to the pinned `4f7304b8` source.

| Feature | Code path | Verdict and implemented change / remaining limit |
| --- | --- | --- |
| Incoming ring | `RoraCallDevice.setRing`, `RoraCallPolicy.pulses`; client `IncomingCallIsland.jsx` ring effect | New iOS method `setIncomingRing({active,maxMs}) → {ringing}`. Finite Core Haptics pattern: up to 0.9 s vibration per 2 s, no audio. Unsupported hardware/failure returns false. Duplicate active calls do not extend the budget. Client A-02 still must invoke it on iOS. |
| Timeout | `RoraCallPolicy.ringDuration`, finite pattern plus main-queue timeout | Default and hard ceiling 35,000 ms; minimum 1,000 ms. The hardware pattern expires even if JS or the main queue stalls. Bounds and final pulse clipping covered by host fixtures. The Android reference accepts up to 60 s; iOS intentionally caps at the owner-required 35 s. Argument names are identical. |
| Answer / ignore | Client island effect cleanup; native `setRing(false)`, `setAudio(true)` | Island dismiss/join changes the ring session and invokes false. Native audio activation also stops ringing. `CHHapticPatternPlayer.stop` cancels the currently playing pattern, not just future ticks. No server hangup or call-state mutation. |
| Inactive / background / destruction | `RoraCallDevice` observers, `stop`, `deinit`; `SceneDelegate.callPageObservation` | Resign-active stops ring. Background, interruption-began, media-service reset, termination and deinit stop ring/audio. Reload/document replacement also stops them. Engine reset/stopped callbacks are scoped to the exact engine. No auto-resume, reconnect, unmute or camera restart. |
| Silent switch / Focus (DND) | Core Haptics, `playsHapticsOnly`, `isMutedForAudio` | No ringtone or audio is emitted. **No promise of Android-style Silent/Focus suppression.** iOS exposes no general silent-switch/DND read through the current capabilities; no private API, Focus-status entitlement or extra permission is added. Coordinator should carry this explicit platform limit to the owner's release check. Strict identical suppression would need a separate supported product/capability decision. |
| Speaker / wired / USB / Bluetooth | `RoraCallDevice.configureAudio` | `AVAudioSession.playAndRecord`, `voiceChat`, `defaultToSpeaker`, Bluetooth HFP and A2DP. No forced `.speaker` port override and no preferred-input override. Accessory selection remains with iOS. Route-change observer repairs category drift from WebRTC only while active. Actual accessory behavior remains for owner testing. |
| Audio focus | `setAudio`, `stopAudio` | Activate the session for an active call; retain prior category/mode/options, deactivate with `notifyOthersOnDeactivation`, restore on stop. Activation errors return plain `CALL_AUDIO_UNAVAILABLE`; background/interruption never auto-reactivate. Cleanup is best effort if the OS refuses a session change. No audio recording API is invoked. |
| Camera / microphone descriptions | `App/Info.plist` | Accurate strings cover taking a photo, joining a video call, enabling camera, joining voice/video and unmuting. Existing Photos strings remain. |
| WebView capture origin | `RoraMediaCaptureDelegate`, `RoraCallPolicy.captureAllowed` | Replaces Capacitor's unconditional media grant with bundled `capacitor://<configured host>` main-frame-only permission. Rejects remote/different scheme/host/port, credentials in URLs, missing frame URL and all subframes. 752 fixed on source. |
| System permission order | `RoraCaptureAuthorization`, `AVCaptureDevice` adapter | Microphone before camera for a combined request; voice asks only for microphone. Authorized proceeds, not-determined prompts, denied/restricted refuses. On async completion, re-check document URL/generation and scene. A system prompt's foreground-inactive phase is allowed; background/unattached is refused. No capture starts here: WebKit starts it only after `.grant`. |
| Other WebKit behavior | Media-only `WKUIDelegate` forwarding proxy | Other optional UI messages still forward to Capacitor. Navigation and scroll delegates stay unchanged, including B4/B5/B6 outer-scroll hold, cold URL delivery, dialogs and existing cookie strategy. No dependency patch. |
| Ask before video | Client `ensureCallCamera`, `useLiveKitRoom.connectRoom/toggleCamera`; native capture gate | Client asks before enabling camera; native denies without system permission. Permission-unavailable still reaches the native gate and cannot bypass it. Shared lifecycle fixes belong to Android. |
| Plain microphone denial | Client `useLiveKitRoom.js:220,276` | **754 open, Android:** catch blocks prefer raw `error.message`. Normalize permission denied/restricted errors to a plain Settings message for initial mic and unmute, preserving normal SDK errors and stale-room guards. Camera already has `CAMERA_OFF_MESSAGE`. |
| Provider destruction | Client `CallProvider.jsx:32–34` | **755 open, Android:** audio effect has no unmount cleanup. Add `setCallAudioActive(false)` in its cleanup, so removing the provider while foreground cannot leave the route owned. Native background/document/deinit safeguards do not substitute for React provider cleanup. |
| Background capabilities | Info.plist / App.entitlements / project settings | No background mode, PushKit, CallKit, Focus entitlement or new native package. The shared controller's foreground-only media teardown carries. Calls remain encrypted in transit and not recorded. |

## Verification

`check_go("ios-build")` allowed each build phase. Xcode 26.3 build17C529,
iPhoneOS SDK26.2; unsigned Debug for generic iOS on the Mac. This is neither a
signed distribution artifact nor an install receipt. New native files are included
in the app Sources phase. Xcode build passed. All46 native overlay hashes match the managed source and
the staged source after sync. Build output and binary hashes are in
[evidence/native226/verification.json](evidence/native226/verification.json).
The final incremental rebuild removed the deprecated Bluetooth option alias;
only Xcode's routine no-AppIntents metadata message remains.

- Host `swiftc` fixtures: **45 assertions passed**, including foreign schemes,
  foreign hosts, suffix spoofing, ports, URL credentials, subframes, missing
  configuration, combined permission order, denied/restricted/no-reprompt,
  navigation/background invalidation after a delayed system answer, voice-only
  behavior, and duration/pulse bounds.
- `plutil` validates Info.plist and the Xcode project; `git diff --check` passes.
- Ordinary `npm ci` and `npm run build:mobile` on the exact client: passed.
  Command Panel: 17 isolation files, 18/18 operation checks, 9813/9813 freeze.
  Exposure guard: 69 text assets, 9,183,086 bytes, zero forbidden findings.
- Ordinary Capacitor iOS sync passed. The Xcode Debug build passed;
  host fixtures and source inspection do not certify vibration, actual permission
  dialogs, route switching, Silent/Focus, or audible calls.

Staging corrections were local tooling only: the first extraction treated the
legal document-hash key `privacy` as a path; the first dependency launch ran before
that incomplete extraction finished; a subsequent mobile attempt found a missing
Command Panel recipe fixture dependency. The corrected extraction includes the
exact compiler/recipe dependencies and all bound files. No guard was modified,
no failed staging build installed, and no product defect is inferred from these
errors. The final ordinary mobile pipeline passed without bypasses.

## References used for native choices

- [Apple QA1754](https://developer.apple.com/library/archive/qa/qa1754/_index.html):
  `defaultToSpeaker` respects accessories; a forced speaker override can redirect
  away from them. This determines the selected routing option.
- [Apple WKUIDelegate media capture](https://developer.apple.com/documentation/webkit/wkuidelegate/webview(_:requestmediacapturepermissionfor:initiatedbyframe:type:decisionhandler:)):
  origin/frame/type decision boundary used by the gate.
- [Capacitor 8.5.2 delegation source](https://github.com/ionic-team/capacitor/blob/8.5.2/ios/Capacitor/Capacitor/WebViewDelegationHandler.swift):
  unconditional grant reproduced from the exact local dependency before editing.
- [Apple haptics-only engine](https://developer.apple.com/documentation/corehaptics/chhapticengine/playshapticsonly),
  [player stop](https://developer.apple.com/documentation/corehaptics/chhapticpatternplayer/stop(attime:)),
  [engine lifecycle](https://developer.apple.com/documentation/corehaptics/preparing-your-app-to-play-haptics):
  bounded vibration with explicit stop, no audio and no automatic restart.

## Handoff boundaries

Android: consume native method names/arguments above under A-02 and resolve754/755
alongside its device check; keep750 A-03 and473 separate. Server: independent native
delta review and eventual assembly; no backend/contract edit authored here. This
source is only the iOS native contribution; final assembly needs Android's final
client and the reviewed server. Owner testing occurs after the release install.
No changed native file has a `shared/legal/release.json` source binding; zero
binding refresh needed here, `activationAllowed=false` preserved.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: zero. Five inherited untracked
entries preserved. Skills used: none applicable (code/build work only; no phone
skill invoked). No subagents. No new production/environment/email/store action.
