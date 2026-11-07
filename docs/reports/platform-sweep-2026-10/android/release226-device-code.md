# Round 2.2.6: Android device code and shared iOS bridge

Implemented A-01/A-02 on `android/platform-sweep-226`, from fetched owner UI base `4f7304b8084ba61b65ca4c234a328036cd9e31c6`. The commit containing this report is the exact source. Owner kickoff #2123 / execution `android-mw68xvue-kblz9`. Owner UI commits are preserved. No reviewed 2.2.6 server-source was an input to this chunk.

The result is source/fixture verified, **not installed, physically observed or owner accepted**. Part 6 reserves phone testing to the owner after release. No phone connection, tap, capture, install, account operation, production write, deploy, variable change or user email occurred.

## Feature → code path → verdict → fix

Paths are relative to `rora-frontend/`. Java paths are under `android/app/src/main/java/com/rorasocial/trial/`; VC paths are under `src/main/messages/vc/`.

| Feature | Code path | Source verdict / original defect | Fix and evidence |
|---|---|---|---|
| Ring vibration | `RoraDevicePlugin.java:100` → `startIncomingRing` | Pattern `{0,900,1100}`, ringtone usage, no sound retained | VIBRATE declaration present; native compilation passes. Hardware feel remains owner testing. |
| Silent and DND | `RoraDevicePlugin.java:122` | Changing policy during a ring did not stop it; UNKNOWN allowed vibration | Require foreground, known unrestricted filter and non-silent ringer. Recheck while vibrating; no DND access or override. PS-477. |
| Ring timeout | Native `setIncomingRing`; `vc/lib/incomingRing.js` | Default 35 s but native accepted 60 s; poll gaps could restart | Hard cap 35 s in both bridge/native. One ring per session; server deadline may shorten it. Node tests cover duplicate poll, gap, expiry and resume. PS-477. |
| Answer / ignore / pause / destroy | `notifications/IncomingCallIsland.jsx`; plugin lifecycle | A late callback could restart vibration after pause | Immediate stop on pick-up/ignore; busy/joined call suppresses it. Native foreground gate and pause/destroy cancellation; JS OS lifecycle and visibility gates. PS-477. |
| Manifest | `android/app/src/main/AndroidManifest.xml` | CAMERA, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS already present | Retained. Legacy BLUETOOTH through API 30 added for SCO routing only; no discovery, API 31+ permission or background service added. |
| Microphone before voice; camera + microphone before video | `vc/hooks/useCallController.js:280,356`; `vc/lib/callDevice.js` | Native microphone first requested after server admission; camera used separate plugin prompt | Native WebView preflight before create/join: audio only for voice, audio + video for video. Immediately stop temporary tracks. Browser retains SDK/browser prompt. Denied native preflight sends no call POST. PS-479. |
| WebView media grant | `RoraWebChromeClient.java:58`; `CallCapturePolicy.java`; `MainActivity.java` | Capacitor 8.5.2 granted all requested resources without request-origin filtering | Preserve base pickers/dialogs, override capture only. Require packaged `https://localhost` request + top document, explicit audio/video and system permission. Serialized OS prompt; canceled/stopped/retargeted requests cannot grant. Foreign origin rejected even with prior OS permission. 3 JVM policy tests. PS-476. |
| Denial / late permission | `vc/lib/callDevice.js`; `vc/hooks/useLiveKitRoom.js` | Raw provider text; successful late camera permission could activate a departed room | Plain microphone/camera/both-off messages. Permission recheck before SDK toggles; serialized media lock and lifetime check before publishing. Exact-base negative proves one late publication; corrected source proves zero. PS-479. |
| Speaker / wired / Bluetooth / USB / hearing aid | `CallAudioRouter.java`; native `setCallAudio`; `useLiveKitRoom.js:241` | One-time route, no hotplug handling or personal-device selection; prior speaker preference could remain | Prefer current/available personal communication device, listen for changes, release speaker preference for output-only personal devices. Legacy SCO on API 24–30. Route after SDK capture, which may reset it. No extra mic mute/volume changes. PS-478. |
| Route release | `CallAudioRouter.stop`; plugin pause/destroy; `useLiveKitRoom.disconnectRoom` | Provider effect lacked unmount cleanup; native lifecycle only stopped vibration | Release route and device callback on stop/pause/destroy. Media owner calls inactive on departure/unmount. Route failure stops local room with plain copy. PS-478. |
| Audio focus | Chromium `AudioFocusDelegate` / `AudioManagerAndroid`; LiveKit WebAudio | Existing Chromium owner confirmed in source | Retain WebView focus and communication-mode ownership; a second native focus requester can suspend the same WebView. Installed OS interruption behavior remains owner testing. |
| Background | `platform/lifecycleRecovery.js:9` → `mediaLifecycle` → call controller / room hook | Existing foreground-only media policy disconnects and invalidates admission | Preserve it. Also recheck lifetime after permission and media errors before next capture. No background service, auto-rejoin, end-for-all or durable-intent discard. Browser fixture proves release and no late capture. |
| iOS bridge | `vc/lib/callDevice.js` | Android-only native dispatch | Identical methods/arguments on Android and iOS. Missing method or Capacitor UNIMPLEMENTED is a no-op; actual route rejection is failure. Node fixture covers both. A-02; iMac owns native implementation. |

## Exact shared signatures for iMac

- `RoraDevice.setIncomingRing({ active: boolean, maxMs: number })`: default/hard maximum 35000 ms, foreground vibration only; false stops. Optional `{ringing: boolean}` response is unused by JS.
- `RoraDevice.setCallAudio({ active: boolean })`: true after SDK capture selects loudspeaker unless a personal device is connected; false releases. Existing `{route: string}` response stays compatible. Android also returns `{active: boolean}`. Explicit active:false on activation, or a non-UNIMPLEMENTED rejection, stops local media. An absent implementation is a no-op.
- Native routing failure may emit window event `rora:call-audio-interrupted`; JS releases its local room. iMac does not need this event for method compatibility.
- Permission preflight uses standard `navigator.mediaDevices.getUserMedia`, before admission. iMac's origin/system-permission gate must support audio-only and combined capture; no new native permission-plugin method required.

## Verification

- Focused actual callback/Node suites: **82/82**, including carried call intent, status-first, exit, report and deafen checks.
- Guarded Java compilation PASS, then guarded `:app:testDebugUnitTest`: **8/8**, 134 tasks. Provisional compile identity has no Firebase client: this is code/JVM proof, not an APK/release or push proof. No signing/install.
- Chromium device checks **8/8**, actual controller and room hook with synthetic permissions/provider/HTTP. Existing call adapter regression **13/13**. Zero external requests or real capture.
- Exact `4f7304b8` camera callback negative control: expected failure, one publication after departure. Corrected callback: zero.
- Scoped ESLint **0 errors / 0 warnings**; whitespace check passes. Initial source-function fixture needed the new permission dependency; assertions retained. Reusing an isolated browser profile encountered a preserved unknown fixture call intent; final device suite used a fresh isolated profile. Neither was a production failure.
- Native ring/audio behavior is source plus compile evidence. JVM tests cover capture policy, not hardware vibration, OS dialogs, focus, Bluetooth quality or hotplug. Those remain for the owner's installed release check.
- Full unit/browser/lint, ordinary build:mobile with Command Panel, assembleDebug and required hosted CI remain A-07 after A-03–A-06. This is client-work, not client-source.

## Register and next work

New PS-SEC-ANDROID-476 and PS-FUNC-ANDROID-477/478/479 are fixed-unverified. PS-3.01 / PS-3.25 stay in_progress. Historical 474/475 observations carry from `cac35b01`; inherited owner UI source documents their source fixes, without a new observation.

Next: A-03 PS-UX-IOS-750 / PS-UX-WEB-472 safe areas; A-04 PS-FUNC-WEB-473 repeated focus; A-05 entry SVG assertion; then reviewed server incorporation once per source and candidate gates. No serious new finding deferred here.

Cumulative legal-binding-request.json rebased to owner UI manifest: 25 carried hashes, zero current mismatch, activationAllowed=false. **BOUND FILES FINAL: no** (A-03/A-04 may edit bound files). No intermediate refresh requested; no legal binding edited.

**MAIN UI TOUCHED:** approved call permission/error behavior and incoming vibration lifecycle; approved visual designs unchanged. **SWEEP-SOCIAL delta:** 0, no reversals owed. Two inherited content-identical test status entries and all old untracked paths preserved. No backend/iOS/legal product edits. Deploy guards remain false; intermediate push uses [skip ci].

**Skills:** Playwright, `C:/Users/Joshua/.codex/skills/playwright/SKILL.md`, for isolated fixture browser checks. No phone skill or subagents.

## Primary references

- [Android PermissionRequest](https://developer.android.com/reference/android/webkit/PermissionRequest): explicit known resources, no blanket grant.
- [Android AudioManager](https://developer.android.com/reference/android/media/AudioManager#setCommunicationDevice(android.media.AudioDeviceInfo)): route selection and lifecycle release.
- [Android audio focus](https://developer.android.com/media/optimize/audio-focus): foreground restrictions and focus ownership.
- [Chromium AudioFocusDelegate](https://chromium.googlesource.com/chromium/src/+/master/content/public/android/java/src/org/chromium/content/browser/AudioFocusDelegate.java) and [AudioManagerAndroid](https://chromium.googlesource.com/chromium/src/media/+/master/base/android/java/src/org/chromium/media/AudioManagerAndroid.java): focus and communication-mode ownership. Public source reads do not certify a freshly inspected A16 WebView binary.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release226-device-code.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release226-device/
