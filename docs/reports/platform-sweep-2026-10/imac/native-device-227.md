# Round 2.2.7 — iPhone call and launch source check

Task `imac-fix-release`, execution `imac-mw7hotve-0b5sd`; release-findings
#2207, causation `e6e24385-ca1c-4c3d-99ec-51a8a76bcf37`.
Criterion: PLATFORM-SWEEP r4 (7 Nov 2026), Part 6 I-01/I-02/I-04/I-05,
plus the owner's 8 Nov round 2.2.7 video, iPhone muted-join, direct-answer and
cold-Feed directives. This is **C/source and isolated fixture evidence**.
No phone test, install, real call, media capture or provider request occurred.

Fetched release `f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9` from
`origin/server/platform-sweep-226-r`. Released client is `6e479c01` and native
baseline `2578550de1b7d0d23561d3fc1eb63a6fcbf629f6`. Before editing, all46
managed native files matched both pins. Shared files inspected and imported by
fixtures match exact R bytes; the managed branch's older shared files were not
used as the released client and were not changed.

## Result and boundaries

**Fixed on source: PS-FUNC-IOS-766**, a native audio-activation refusal falsely
reported as success. The only product change is in `RoraCallDevice.swift`.
An activation request while inactive/background now releases the prior route
and throws. The existing bridge translates this into `CALL_AUDIO_UNAVAILABLE`;
the existing shared wrapper returns `{active:false}`, which makes connection
setup disconnect instead of accepting an unavailable route. Successful speaker
and accessory routes and inactive cleanup retain their existing results. No
new API, permission, dependency, entitlement, background mode or binding.

**Open for Android: PS-FUNC-IOS-764 and PS-FUNC-IOS-765**, two shared call-media
boundaries detailed below. Both relate to PS-FUNC-APP-118. These do not establish
which path caused the owner's particular silent/blank call. **118 remains open**
for local/remote video and audible microphone proof on both phones. A native
route refusal fix alone does not close it.

**No native change established for 485, 119 or direct-answer routing.** Android
owns cold-Feed routing, posting island and answering directly into the call
screen. Native source inspection and the earlier install observation are not
a new physical parity pass. Existing source passes carry only at their stated
scope. Owner acceptance is not claimed.

## Feature → source → conclusion

| Assigned surface | Source checked at R / native baseline | Conclusion |
| --- | --- | --- |
| Video admission and camera toggle | `vc/lib/callDevice.js:ensureCallPermissions`; `useCallController.js:startCall/joinCall`; `useLiveKitRoom.js:toggleCamera`; native capture delegate | Video preflight requests `{audio:true,video:true}`; camera toggle requests `{audio:false,video:true}`. Voice requests no camera. Temporary tracks always stop. A denied capture returns a plain Settings message. Isolated controls exercise these paths; actual camera prompt remains unverified. |
| WKWebView gate | `RoraMediaCaptureDelegate.swift`, `RoraCallPolicy.swift`, `SceneDelegate.capacitorDidLoad`; Capacitor8.5.2 bridge | Delegate is installed after Capacitor assigns its delegate, and retained. Only the configured bundled main frame can request capture. Mic/camera/both reach the corresponding AVFoundation permissions, with a generation/document check after asynchronous answers. Foreground-inactive is allowed during an already-started system prompt; background/navigation is refused. No evidence justified widening this gate. |
| Capture setup | `Info.plist`; Capacitor8.5.2 `CAPBridgeViewController.webViewConfiguration` | Camera and microphone purpose strings are present and accurate. Inline playback is enabled and media playback does not require a user gesture in the configuration. This does not certify permission state, WebAudio running state or actual frame delivery. |
| Native audio route / muted join | `RoraCallDevice.setAudio/configureAudio/stopAudio`; bridge `setCallAudio` | playAndRecord/voiceChat, accessory-aware default speaker, no forced output override. Native never mutes a WebRTC track. Fixed the definite false-success refusal (766). Real route behavior and the owner's silent-join root cause remain unverified. |
| WebAudio at join | `useLiveKitRoom.js`, `useCallInputGain.js`, `callInputGain.js`; installed LiveKit2.17.2 source | Shared processor can replace a captured microphone with output from a suspended context (764). Native AVAudioSession activation does not resume that JavaScript graph. |
| Permission prompt lifetime | Capacitor AppPlugin8.1.1 `appStateChange`; `NativePlatformBridge.jsx:321`; `lifecycleRecovery.js`; call controller/lifetime | Any `willResignActive` maps to inactive. The shared consumer invalidates admission and disconnects media, including the transient-inactive case (765). Native gate permitting the prompt does not preserve the shared attempt. |
| Cold open / 485 | `SceneDelegate.scene(willConnectTo:)`, `TrialBridgeViewController.instanceDescriptor/viewDidLoad`, AppDelegate and Capacitor loader | Native creates a new bridge, loads its configured root and displays the start cover; no saved Profile/DM route or restoration activity is selected by native code. Cold external URLs remain forwarded through SceneDelegateProxy. Do not force `/main/feed` in native: that would compete with authenticated push/share/deep-link delivery. Android owns the default after the shared start screen. The prior installed launch at Profile is retained as evidence in `ios-release-f8b758bf.md`, not erased by this source check. |
| Answer from notification / lock screen / cold launch | `RoraNotifications.swift:329–342`, AppDelegate, SceneDelegate; `NativePlatformBridge.resolveAndOpenTap`; `IncomingCallIsland.jsx:138` | Native forwards notification responses unchanged to Capacitor. Categories have no answer action; there is no CallKit/PushKit native answer implementation. Shared island currently navigates through `/main/messages?threadId=...` before joining, and push destinations are resolved/authorized by the existing shared/server path. Android must route its answer into the call screen including connecting state. Actual notification/cold-answer presentation remains unverified; no new native answer capability is invented. |
| Posting island / 119 | Native bridge and launch/scroll integration | No native posting progress renderer or route owner; no native edit required by the current island request. |

## Shared findings for Android — fix in this round

### PS-FUNC-IOS-764 — input processing accepts a suspended context (P1)

At R, `callInputGain.js:init` builds a source/gain/destination graph and sets
`processedTrack` without checking the context state. `useCallInputGain.js`
applies it after local microphone publication. LiveKit2.17.2
`LocalAudioTrack.setProcessor` replaces the sender track with that processed
track. `Room.acquireAudioContext` tries `resume()` but continues after its bounded
wait even if still suspended; the SDK explicitly anticipates suspended contexts
on iOS. The published/unmuted flag therefore does not establish flowing audio.

The fixture runs the exact released processor with suspended and running fake
contexts. Both select the destination track, with zero resume calls and no
state check. This reproduces the missing guard; it does **not** measure sound
or execute a real browser AudioContext. The [Web Audio specification](https://www.w3.org/TR/2021/REC-webaudio-20210617/#dom-audiocontext-suspend)
states that suspended contexts do not process the live media normally. That
supports the risk, while the owner's exact device cause remains unknown.

Required correction: establish running WebAudio from the user's join/answer
gesture before using it for input; if it cannot run, retain the original mic
track or show an actionable media state. Do not silently replace it with a
non-running graph. Cover suspended/resume-pending/rejected/closed states and
cleanup, preserve user mute state and late-generation cancellation, and handle
the SDK playback-status signal. This is shared client territory.

### PS-FUNC-IOS-765 — transient inactive invalidates call admission/media (P2)

Capacitor emits `appStateChange(false)` on UIKit `willResignActive`, separately
from the `pause` event for actual background. NativePlatformBridge currently
feeds this directly to `recovery.setActive(false)`. Its `setMediaActive(false)`
reaches both call hooks: admission is invalidated and the SDK room is released.
Returning active does not restore that generation. A system permission prompt
can therefore be allowed by the native capture gate yet lose its shared call
attempt. Actual first-prompt OS event timing was not observed in this turn.

The composed fixture runs the real recovery/media/lifetime primitives: adopt
a room, emit inactive, emit active, then deliver a late publication. The room
was disconnected and the late track is stopped. React hooks were source-traced,
not mounted in that fixture. Stopping late tracks is correct; the unresolved
boundary is treating temporary permission inactivity as call departure.

Required correction: give the explicit capture preflight/toggle a bounded
lifetime that distinguishes its system prompt from actual background, account
reset, navigation, interruption and cancellation. Keep those real departure
guards and never auto-redial/reconnect. Cover approval/refusal and background
during a pending prompt. If this needs a native prompt-lifetime signal, publish
the precise contract request; do not globally suppress inactive events.

## Verification

- `audio-activation.probe.py`: exact production `setAudio` method body compiled
  with fake UIKit/session adapters. Baseline is red on **2 of11** assertions
  (inactive/background false success); corrected source is **11/11**. Active
  speaker/accessory, cleanup and thrown OS-error controls pass. No real session
  or device is used.
- `shared-boundaries.mjs`: **8 isolated cases**, including suspended/running
  gain, three capture combinations, permission denial, native refusal versus
  successful accessory contract, and the inactive/late-publication boundary.
  The two shared defects remain reproducible; this is not an all-feature pass.
- Original45 capture/ring host assertions and prior native build are carried
  from `native-device-226.md`; those unchanged policies were not retested.
- Guarded unsigned Debug build with Xcode26.3 / SDK26.2 uses a new native scratch
  tree, exact R's previously generated public assets/dependencies and the one
  native overlay. Build outcome and hashes are in `evidence/native227/build-result.json`.
  No client rebuild, signing refresh, install or distribution artifact.
- No changed native file is legally bound; `activationAllowed=false` preserved.
  Build input hashes, pre-fix identity, fixture sources/results and patch checks
  are recorded under `evidence/native227/`.

One fixture harness compile initially failed because Swift's implicit catch
variable shadowed the harness boolean; corrected before the baseline/fix runs.
That harness failure is not product evidence.

## Next handoff

Server: review the one-file native delta from2578550d and carry unchanged native
passes. Android: resolve764/765 with118, plus485 and the direct-answer directive;
preserve the current native permission gate and scoped cancellation. Coordinator:
include the native correction in the next combined R, with Android's final
call fixes. Owner performs phone checks only after the authorized release install.
This source is a native contribution, not a claim that video/mic/launch is fixed
end to end.

MAIN UI TOUCHED: none. Skills used: none applicable (code checks only).
Phone/preservation state untouched; installed release remains R f8b758bf.
SWEEP-SOCIAL delta zero; no draft/action cleanup. Five inherited untracked paths
preserved. No production action, environment change, email, archive or upload.
