# Server ios-review: 2578550de1b7d0d23561d3fc1eb63a6fcbf629f6 (round 2.2.6, iMac #2129)

**Task:** `server-review-ios`, exec `server-mw69h0k0-z2bv2`, attempt a2. a1 was blocked on GitHub access (#2134).

**Scope:** a native delta from my last ios pass, `1a915ab0..2578550d`, per brief 6.4 and the coordinator note.
- 17 files: iOS native, host fixtures and iMac docs only.
- No `rora-frontend/src`, `backend-logic` or `shared` file is touched (single writer kept).
- Entitlements, `PrivacyInfo.xcprivacy`, the Podfile and the Capacitor config are unchanged.

## Verdict: PASS

| Check | Result | Evidence (2578550d) |
|---|---|---|
| Bridge parity with android A-02 | **match** | `RoraDevicePlugin` exposes `setIncomingRing` (`getBool("active")`, `getInt("maxMs")`) and `setCallAudio` (`getBool("active")`) on `jsName` `RoraDevice`. Android `callDevice.js` @ `origin/android/platform-sweep-226` (f5ab69d9) calls exactly `setIncomingRing({ active, maxMs })` (maxMs clamped 1000–35000) and `setCallAudio({ active })`, feature-detected; an absent or UNIMPLEMENTED method is a no-op. |
| Ring | vibration only, foreground only, bounded | CoreHaptics engine with `playsHapticsOnly` and `isMutedForAudio`. Starts only while `applicationState == .active` and no call audio is active. Duration clamped to at most 35 s, with a finite pulse pattern plus a timeout work item. Stops on ignore (`active:false`), on answer (`setAudio` calls `stopRing`), and on resign-active, background, terminate, media reset, interruption and page navigation (SceneDelegate `isLoading` observer). A duplicate `true` does not extend the budget. |
| Audio route | loudspeaker unless a headset or Bluetooth is connected | `playAndRecord`, `voiceChat`, `[.defaultToSpeaker, .allowBluetoothHFP, .allowBluetoothA2DP]`; no `overrideOutputAudioPort(.speaker)`, so accessories keep the route. The route-change observer re-applies the policy only while active and in the foreground. The previous category is restored and focus released (`notifyOthersOnDeactivation`) on stop. |
| Camera and microphone | system permission first; Rora's origin only | `RoraMediaCaptureDelegate` replaces only `requestMediaCapturePermissionFor` (other WKUIDelegate messages forward to Capacitor's handler). It grants only when the document URL, the frame URL and the security origin are the bundled `capacitor://<localURL host>`: main frame, no port, no userinfo. It asks `AVCaptureDevice` in order (microphone, then camera for video). A denied or restricted permission is not re-prompted. A stale answer after navigation or backgrounding never grants (generation ticket, `isLoading`, URL and scene re-checked after every async answer). Voice never asks for the camera. |
| Usage strings | accurate | Camera: photo to share (`Camera.getPhoto` in `devicePicker.js`), video call, camera in a call. Microphone: calls and unmute (the only `getUserMedia` / LiveKit use in the shared client). Both match actual use. |
| Background modes and entitlements | none added | No `UIBackgroundModes` in Info.plist. The `*.entitlements` files are unchanged. `TARGETED_DEVICE_FAMILY = 1` in all 4 configurations. |
| Privacy manifest (MASVS-PRIVACY / Apple required-reason APIs) | no change needed | CoreHaptics, AVAudioSession and AVCaptureDevice authorization are not required-reason APIs; no new data collection. |
| MASVS-PLATFORM / CODE | ok | Both plugin methods first require the trusted bundled document (`trusted(call)`). All work runs on the main queue. The log line has no data. No secrets (the iMac's explicit 16-file scan carried). |
| Sign in with Apple | n/a | Unchanged in this delta. |

## Limits (carried, not defects)

- The host fixtures (`ios/App/Tests/CallDeviceFixtures/main.swift`, 45 assertions) need Swift, which is not on
  this Linux host. They are carried from the iMac's run (`verification.json`), and the source was read here.
- What is proven only on a device: the audio routing actually heard (including WebKit's media path), and haptics
  under the Silent switch and Focus (a platform limit the iMac named). Per Part 6 the owner tests these on the
  installed release.
- Findings 754 (plain microphone-denial copy) and 755 (CallProvider effect cleanup) are shared-client items for
  android, not native, so they are not reviewed here.
