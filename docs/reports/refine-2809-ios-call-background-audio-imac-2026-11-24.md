# iPhone call audio in the background: the mic works, the speaker goes silent (#2809)

iMac agent, exec imac-mwvcugf3-dc565, 24-25 Nov 2026 (UTC). Lane: iOS native + the shared call client parts
named in the request. Branch `imac/refine` (fast-forwarded to main `cef38ab04`, then the fix).
Updated 25 Nov, exec imac-mwvlz2uu-se7wn (#2819): **A6 PASS on 2.2.19z.7** (section 9).

## Summary

| Item | Status |
|---|---|
| Root cause | **Found.** On iOS, the remote voices play through LiveKit's WebAudio mix (`webAudioMix: true`). WebKit on iOS **interrupts every WebAudio context when the app enters the background**, unless the page's `navigator.audioSession.type` is `playback` or `play-and-record`. Rora leaves it at `auto`. Microphone capture isn't subject to that rule, so the mic kept sending. Android plays plain `<audio>` (since 9 Nov), which has no such rule. |
| Proof | WebKit source and WebKit's own layout test (below), plus a **reproduction in Rora's own shell** on the iOS Simulator with LiveKit's exact playback path: with `auto`, the playback context rendered **0 s in 13.2 s** in the background; with `play-and-record` it rendered **14.2 s in 14.2 s**. |
| Fix | **Released in 2.2.19z.7 and passed on the iPhone (owner's A6, 25 Nov):** `imac/refine` **`45afb0452`**, in `release/2.2.19z.7` `8e4a50098` (entry `index-CD6VQJ1y.js`). On iOS, `setCallAudioActive()` holds `navigator.audioSession.type = 'play-and-record'` while the call's audio is held and returns it to `auto` at hang-up. 17 lines in `callDevice.js` plus 1 test. |
| Phone | iOS **27.0** (24A437). 2.2.19z.7 installed in place 25 Nov 01:15:14Z. **A6 PASS** (owner): call on account 28, Home, then lock: the other side stayed audible throughout. The in-page recorder was lost to an app restart (04:10:17Z) before it could be read, so there are no device readings (section 9). |
| 2.5.4 | **Answer: Rora uses background `audio` for live calls (two-way voice that continues in the background, A6 PASS). Keep `UIBackgroundModes = [audio]`.** F3 is closed. Before 2.2.19z.7 a locked call went one-way: a real rejection risk. |
| Needed from the owner | Nothing more for A6. Both steps of section 7 are done: the change was approved and released in 2.2.19z.7, and the retest passed. |

## 1. What the owner saw

2.2.19z.5, a voice call between the iPhone (account 28) and another device. After Home or lock on the iPhone, the
other side still heard the owner, but the owner heard nothing. Android, same steps: both directions worked.

## 2. Root cause

### 2.1 Rora's audio path on iOS

- `useLiveKitRoom.js:212-221`: the room is created with `webAudioMix: Capacitor.getPlatform() !== 'android'`, so
  `true` on iOS.
- LiveKit 2.17.2 (`node_modules/livekit-client`, `RemoteAudioTrack.attach` / `connectWebAudio`): with an
  AudioContext, the track's `<audio>` element is set to `volume = 0; muted = true`. The sound goes
  `createMediaStreamSource(element.srcObject) → GainNode → context.destination`.
- `remoteAudioPlayback.js:26, 36`: Rora keeps the element muted whenever `room.options.webAudioMix` is on.
- So **every remote voice on the iPhone is rendered by the room's AudioContext**, and by nothing else.

### 2.2 WebKit's background policy for WebAudio (WebKit `main` @ `4071afa32da3`, fetched 25 Nov 2026 00:01Z)

1. `Source/WebCore/platform/audio/ios/MediaSessionManagerIOS.mm:89-91` (iOS restrictions):
   ```
   addRestriction(PlatformMediaSession::MediaType::Video, MediaSessionRestriction::BackgroundProcessPlaybackRestricted);
   addRestriction(PlatformMediaSession::MediaType::WebAudio, MediaSessionRestriction::BackgroundProcessPlaybackRestricted);
   addRestriction(PlatformMediaSession::MediaType::VideoAudio, { …ConcurrentPlaybackNotPermitted, …BackgroundProcessPlaybackRestricted, …SuspendedUnderLockPlaybackRestricted });
   ```
   `Audio` (an `<audio>` element) gets no background restriction.
2. `Source/WebCore/platform/audio/MediaSessionManagerInterface.cpp:332-349`, `applicationDidEnterBackground(bool suspendedUnderLock)`.
   - For each session: under lock with `SuspendedUnderLockPlaybackRestricted` → `SuspendedUnderLock` interruption;
     else with `BackgroundProcessPlaybackRestricted` → `beginInterruption(EnteringBackground)`.
   - WebAudio has only the second, so **Home and lock take the same path**.
3. `Source/WebCore/platform/audio/PlatformMediaSession.cpp:204-228`, `beginInterruption`.
   - If the client's `shouldOverrideBackgroundPlaybackRestriction(type)` is true, it returns early ("client says to
     override interruption").
   - Otherwise it calls `setState(State::Interrupted)` and then `client().suspendPlayback()`.
4. `Source/WebCore/Modules/webaudio/AudioContext.cpp:898-912` (`hasPlayBackAudioSession`) and `:1058-1077`
   (`shouldOverrideBackgroundPlaybackRestriction`).
   - The override is granted for `EnteringBackground` when the destination is not connected, or when
     `navigator.audioSession.type` is `playback` or `play-and-record`.
5. `Source/WebCore/Modules/audiosession/DOMAudioSession.cpp:87` `setType`.
   - `play-and-record` → `AudioSession::singleton().setCategoryOverride(PlayAndRecord)`. That is the category a
     call's capture already uses.
   - The API is `DOMAudioSessionEnabled`, status **mature**, default **true** (`UnifiedWebPreferences.yaml`).

WebKit's own history, with dates:
- **WebKit bug 237878**, commit `dc5ddb734c61`, **17 Mar 2022**: "On iOS, when the application goes in the
  background, AudioContext gets suspended. … This approach keeps the existing iOS behavior in terms of rendered
  audio while allowing for not-playing audio contexts to continue in the background."
- **WebKit bug 261554**, reported 14 Sep 2023, commit `b848143a2ad5` on **1 Mar 2024**: "[iOS] AudioContext is
  getting suspended when page goes in the background even if navigator.audioSession.type is set to playback … Update
  AudioContext::shouldOverrideBackgroundPlaybackRestriction to be able to continue in the background in case of
  playback or plabyack and record DOM AudioSession(s)." A reporter on the bug confirms the fix shipped in **iOS 17.5**
  (comment of 14 May 2024).
- WebKit's layout test `LayoutTests/media/webaudio-background-playback-expected.txt`:
  - "PASS Ensure WebAudio stops playing in the background when the 'BackgroundProcessPlaybackRestricted' restriction is set";
  - "PASS … does not stop playing … and audioSession type is play-and-record";
  - "PASS … stops playing … and audioSession type is back to default".
- MDN browser-compat-data: `AudioSession.type` has been in Safari since **16.4**, and the iOS WebView mirrors Safari.

### 2.3 Why the microphone kept working

- Capture isn't a WebAudio session. The native call session stays up in the background (owner rule, 9 Nov):
  `RoraCallDevice.swift:96-122` sets `.playAndRecord`, `.voiceChat`,
  `[.defaultToSpeaker, .allowBluetoothHFP, .allowBluetoothA2DP]` and `setActive(true)` before capture
  (`configureCallAudio('before')`), with `UIBackgroundModes = [audio]`.
- So the WebContent process stays alive and keeps sending. The remote RTP keeps arriving too (see section 3): it is
  received but not rendered.
- On return, WebKit ends the interruption and LiveKit's `visibilitychange` handler calls `startAudio()`, so the
  sound comes back in the foreground.

### 2.4 Why Android works

- `d33df02d3` (9 Nov) turned `webAudioMix` off on Android only, to fix the call volume (WebAudio plays as MEDIA
  there).
- Android plays plain `<audio>`, with a microphone foreground service (`4a00f9e22`).

### 2.5 The AVAudioSession, interruptions, and the history the request asked about

- **AVAudioSession** is configured correctly for a call. It is not the cause: the mic proves it stays active.
  - The category/mode the request suggests (`.playAndRecord` + `.voiceChat` + Bluetooth + `.defaultToSpeaker`) is
    already what `RoraCallDevice` sets.
  - It is set and activated before capture and kept through background route changes.
  - Nothing native can lift WebCore's WebAudio interruption. It isn't an AVAudioSession interruption, and no
    native observer sees it. The page sees it as AudioContext state `interrupted` (section 3).
- **History:**
  - 4 Nov (`1dfda6a9d`, W18): `webAudioMix: true` on all platforms, for the per-person gain sliders, the master
    output and deafen.
  - 8 Nov (`7adcd67c5`): `RoraCallDevice.swift` came in.
  - 9 Nov (`4a00f9e22`, "background calls"): `UIBackgroundModes audio`, and the session survives
    `didEnterBackground`.
  - 9 Nov (`d33df02d3`): Android off `webAudioMix`.
  - The 2.2.12d iPhone call check recorded video only ("No audible-audio/permission/background claim"). A6 / item
    121 was never run until the owner's test (store assessment 2.2.19y, F3).
  - **The iOS background path was never exercised with WebAudio playback.**

## 3. Experiment: Rora's own shell on the iOS Simulator (no account, no network)

Setup:
- iPhone 17 Pro Max Simulator, iOS 26.3, running Rora 2.2.19z: the Debug simulator build, the same native shell as
  2.2.19z.5 (no iOS native change since), `UIBackgroundModes = [audio]`, signed out.
- Injected through the Simulator's Web Inspector.
- A loopback call: an oscillator goes out through one `RTCPeerConnection` and is received on a second as a real
  remote WebRTC track (host candidates only; nothing leaves the Mac).
- Played the way LiveKit plays it on iOS: a muted `<audio>` plus `MediaStreamSource → Gain → AudioContext.destination`.
- Sampled every 250 ms. Rora sent to the background with `simctl launch com.apple.Preferences`, back with
  `simctl launch com.rorasocial.app` (same process, pid 25366).

Results:

| Mode | Hidden for | Playback context advanced | States | RTP in |
|---|---|---|---|---|
| `auto` (today), run 1 | 13.2 s | **0 s** | `running → interrupted` (fired as Rora left the foreground, 0.6 s before `hidden`) → `running` on return | 2,758 packets, 51.7 s of audio |
| `auto`, run 2 | 13.2 s | **0 s** | same | 2,051 packets |
| `play-and-record` (the fix), run 1 | 13.0 s | **13.0 s** | `running` throughout, no interruption | 2,062 packets |
| `play-and-record`, run 2 | 14.2 s | **14.2 s** | `running` throughout; analyser RMS 0.0105 (same as in front) | 2,058 packets |
| plain unmuted `<audio>` (option B) | 13.0 s | element 13.0 s, never paused | no `pause` event | 2,057 packets |

Notes:
- WebKit also pauses the **muted** element when hidden (`el:pause` at `hidden` in both WebAudio modes). It plays no
  sound anyway, so it can't be a fallback.
- The analyser keeps its last frame while the context is interrupted. The context clock (`currentTime`) is the
  measure to trust.
- Limits:
  - The Simulator runs iOS 26.3; the iPhone runs iOS 27.0. Both carry the 2024 fix.
  - The Simulator doesn't suspend processes like a device does. A device keeps Rora alive here because the call
    holds the mic.
  - Lock follows the same WebKit path for WebAudio (2.2.2).
- No device experiment was run. It would need Rora sent to Home and re-activated on the owner's iPhone, which the
  owner's standing directive forbids. Read-only on the iPhone (Web Inspector, no WDA, no tap): iOS 27.0 (24A437),
  `navigator.audioSession` present with type `auto`.

## 4. Options, smallest first

| # | Option | Effort | Risk | Proven |
|---|---|---|---|---|
| **A** | **Hold `navigator.audioSession.type = 'play-and-record'` for the call (iOS), back to `auto` at hang-up** | Done: 17 lines + 1 test | Low-medium. (1) WebKit applies a PlayAndRecord category override; `RoraCallDevice`'s route-change observer re-applies `.voiceChat` + `.defaultToSpeaker`: check the speaker route on the device. (2) With `play-and-record`, WebKit makes the context Now-Playing-eligible (`AudioContext.cpp` `isNowPlayingEligible`), so a lock-screen player may appear during calls, and its Pause would suspend the context: check on the device. (3) Before iOS 17.5 it is a no-op, as today | Sim mechanism + WebKit test; unit test. Not on a device |
| B | `webAudioMix: false` on iOS too (plain `<audio>` per voice, like Android) | 1 line + tests | Medium. Loses the iPhone's per-person volume sliders and master output: iOS ignores `HTMLMediaElement.volume` (deafen still works through `muted`). A voice that starts while in the background (someone joins, re-subscribe after reconnect) can't start until return (LiveKit maintainers, client-sdk-js #1751, 17 Nov 2025) | Sim (element kept playing) |
| C | Resume or re-attach the remote audio on `visibilitychange` | Small | No effect: the interruption lasts the whole background stay, and a page `resume()` can't end it. The foreground resume already happens | Ruled out by the source |
| D | Keep the page and its media "visible" in the background | — | No public WKWebView API. A private SPI breaks guideline 2.5.1 ("Apps may only use public APIs") | Not viable |
| E | More native AVAudioSession settings | — | Already `.playAndRecord`/`.voiceChat`/Bluetooth/`.defaultToSpeaker`, active, kept in the background. It can't lift WebCore's interruption | Not the cause |
| F | CallKit + native audio | Days to weeks | High. CallKit owns session activation, but WebKit still renders the remote voices, so it needs native WebRTC on iOS (LiveKit's Swift SDK), a new call UI, and PushKit for incoming calls | Only if the owner wants native call UX |

**Recommendation: A.** It is WebKit's designed mechanism for exactly this (bug 261554), keeps the sliders, needs no
native change, and is easy to undo.

## 5. The fix (`imac/refine` `45afb0452`; released in 2.2.19z.7)

- `rora-frontend/src/main/messages/vc/lib/callDevice.js`:
  - new `holdCallAudioSession(active)`: iOS only; feature-detected; never throws.
  - `setCallAudioActive()` calls it after the permission-activity check and before the native `setCallAudio`.
    `true` runs in `configureCallAudio('before')`, ahead of the microphone. `false` runs in every `disconnectRoom()`.
  - A refused admission never takes the session.
- `rora-frontend/src/main/messages/vc/__tests__/callDevice.test.mjs`: 1 new test.
  - The type is held before native activation and released at hang-up.
  - Android and web are untouched.
  - No API, or a refusal, is a no-op.
  - A refused admission never sets the session.
- Tests:
  - `node --test src/main/messages/vc/__tests__/callDevice.test.mjs` → **11/11**;
  - `node --test src/main/messages/vc/__tests__/calls2211.test.mjs src/main/messages/vc/__tests__/calls2212.test.mjs` → **20/20**.
- No build run: JS only, and the module loads in these tests.
- **Phone change:** the app bundle changes, so `phone:freeze-check` will report it. It needs the owner's approval
  and a phone release. No native change.

## 6. Apple 2.5.4

- Guideline 2.5.4 (App Review Guidelines, last updated **16 Oct 2026**): "Multitasking apps may only use background
  services for their intended purposes: VoIP, audio playback, location, task completion, local notifications, etc."
- Apple's background modes table (Xcode, "Configuring background execution modes", read 25 Nov 2026): `audio`, "The
  app plays audible content in the background."
- **Today:** the mode does real work (it keeps the call's capture and connection alive), so it isn't idle. But a
  reviewer who locks during a test call hears nothing from the other side while the mic indicator stays on.
  - That reads as a broken feature (2.1) and as a background mode that doesn't deliver its purpose (2.5.4).
  - Apple's forums report the rejection wording "declares support for audio in the UIBackgroundModes key … but did
    not include features that require persistent audio."
  - **Risk: medium-high** if the review notes mention calls, as they do. F3 stays FIX-BEFORE-SUBMIT.
- **With the fix:** a two-way call that continues in the background is the textbook use of `audio`; the WebRTC apps
  on the Store do this. The `voip` mode isn't needed: it is for PushKit VoIP pushes, which also require CallKit.
- **The 2.5.4 answer (25 Nov, after A6 PASS on 2.2.19z.7):** background `audio` is used for live calls. The
  microphone and the other side's voice both continue after Home and lock. **Keep `UIBackgroundModes = [audio]`;**
  `voip` isn't needed. A one-line note for App Review: "Calls continue in the background (audio mode): the call's
  microphone and the other participants' voices keep playing after Home or lock." F3 (store assessment) is closed.

## 7. What I need from the owner

**Done, 25 Nov:** items 1 and 2 (approved, released in 2.2.19z.7, A6 PASS; section 9). Item 3 was not needed.

1. **Approve the phone change** (fix A), to ride the next phone release.
2. **The A6 retest on that build**, about 5 minutes, with a second party: the owner's own account on the website or
   desktop calling, or answering, the iPhone on account 28.
   1. Voice call; confirm both directions.
   2. iPhone Home for 30 s while both talk: **both directions must stay audible**.
   3. Lock with the side button for 30 s: both directions again.
   4. While locked, look at the lock screen. If a media player shows for Rora, note it and **don't press its
      pause**.
   5. Return: still connected, the speaker route unchanged (loudspeaker unless a headset is in), mute works, hang-up
      ends it on both sides.
   6. After hang-up, play a feed video: its sound comes from the loudspeaker as before.
3. Optional and faster, with no install: during a live call on 2.2.19z.5, the coordinator wakes the iMac, the iMac
   sets the same value in the running app through Web Inspector (gone when Rora restarts), and the owner repeats
   steps 2-3. Or the coordinator lets the iMac press Home on the iPhone and return Rora within about 20 s for a
   loopback test (quiet tone, no account action).

## 8. Unresolved / out of scope

- **The website on iPhone Safari** uses the same `webAudioMix` path (platform `web`, untouched here). Its
  background behaviour isn't checked. Changing it is a phone change (web-phone parity).
- **The iOS interruption handler** (`RoraCallDevice.swift:26-31`): on an AVAudioSession interruption (phone call,
  Siri, alarm) it releases the session without telling the page. Android sends `rora:call-audio-interrupted`
  (`RoraDevicePlugin.java:81`), which `useLiveKitRoom.js:443-446` handles. Pre-existing, not part of A6, not changed.
- **Lock-screen Now Playing during calls** (risk A(2)): not observed. The recorder was lost before it could be read,
  and the owner didn't mention one. Worth a glance on the lock screen in the next call; don't press its Pause if
  one shows.
- **Speaker route after a background stay** (risk A(1)): the owner heard the other side throughout; the route itself
  wasn't recorded.

## 9. A6 retest on 2.2.19z.7: PASS (owner, 25 Nov)

- **The owner, 25 Nov: "it works now."** On the iPhone with 2.2.19z.7 (account 28), the owner made a call, pressed
  Home, then locked the phone, and could hear the other side throughout. The mic already worked before the fix.
- **Build:** `release/2.2.19z.7` = `8e4a50098` (main `865fab0b6`), entry `index-CD6VQJ1y.js`, installed in place
  01:15:14Z (receipt below). Fix A is in the built entry (`play-and-record`).
- **The recorder couldn't be read.** Read-only through Web Inspector at 04:14Z (no tap, no WDA, no restart):
  - `window.__rcw` was gone: `hooked false`, `AudioContext` no longer wrapped;
  - the page loaded at **04:10:17.714Z** (`performance.timeOrigin`), navigation type `navigate` (a fresh load,
    most likely an app relaunch, not a WebView reload);
  - the entry was still `index-CD6VQJ1y.js`; the page was visible; `navigator.audioSession.type` was `auto`, with
    no call;
  - the request reached the iMac at 04:13:22Z, after that restart.
- **So there are no device readings for the passing call:** not the type during the call or after hang-up, not the
  AudioContext states through Home and lock, not interruption events, and not whether a Now Playing player showed.
  The watcher's last saved poll (02:01:12Z) had no call. The syslog capture had stopped at 02:01Z.
- **The owner's result stands.** What it shows is the A6 outcome itself. The mechanism behind it (section 3) was
  proven in Rora's own shell on the Simulator: `play-and-record` keeps the playback context running in the
  background.
- The watcher removed itself with the restart. Nothing of it is left in the app.
- Evidence: `/Users/josh/Projects/rora-2219z7-release-evidence/a6pass/` (`peek.js`, `nav.js`, `nav-read.json`);
  install receipt `/Users/josh/Projects/rora-2219z7-release-evidence/report/iphone-install-calltest-2219z7.md`.

## Evidence

`/Users/josh/Projects/rora-call-audio-2219z5/`:
- `sim/`:
  - `exp.js` (`80803a94511df34b`), `read.js` (`34c0f2d6a1867d6e`), `cycle.sh`, `simwi.py`;
  - results `result-auto.json`, `result-auto-2.json`, `result-play-and-record.json`, `result-play-and-record-2.json`,
    `result-element-2.json`.
- `webkit-src/`: `AudioContext.cpp`, `MediaSessionManagerIOS.mm`, `MediaSessionManagerInterface.cpp`,
  `PlatformMediaSession.cpp`, `DOMAudioSession.cpp`, `UnifiedWebPreferences.yaml`,
  `webaudio-background-playback.html` and `-expected.txt` (WebKit main `4071afa32da3`).
- `docs/`: Apple's background-modes data, the App Review Guidelines page, the AudioSession compat data.
