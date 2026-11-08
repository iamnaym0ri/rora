# Server ios-review of ba8ca5ca (round 2.2.7, PS-FUNC-IOS-766)

Task `server-review-ios` / exec `server-mw7ib51c-joqva`, causation `7af72f9a-5eda-4ef3-85c9-d99e1ee911b4` (iMac #2211).
Source **`ba8ca5cab5db41c1da5a667a869930090ed8da57`** (`ios/platform-sweep`), reviewed as a delta from my last native
pass on `2578550d`. Read-only: no build, install, production action or email.

**Verdict: REVIEW-PASS.**

## Delta

The whole native delta from `2578550d` is `rora-frontend/ios/App/App/RoraCallDevice.swift`, +8/−1:
- `:6` adds a private `RoraCallAudioError.inactive`.
- `:106-111`: `setAudio(active: true)` while `applicationState != .active` now calls `stopAudio()` and **throws**,
  instead of returning `"system"`.
- The bridge (`:155-156`, unchanged) maps the throw to `CALL_AUDIO_UNAVAILABLE`. The shared client maps that to
  `{active:false}` (`callDevice.js:42`), and `connectRoom` then tears down with `CALL_AUDIO_MESSAGE`
  (`useLiveKitRoom.js:241-245`).

**Correctness:**
- Before this change, an inactive activation answered `"system"`, which is also a valid accessory route. The client
  therefore believed the voiceChat session was active when it was not: a false success, in the class of the iPhone
  muted join (PS-FUNC-APP-121).
- After it, the refusal is definite and nothing is left half-configured: `stopAudio` restores the previous category
  and deactivates.
- `setAudio(false)`, the active path, `configureAudio`, the route-change observer and `trusted(call)` are unchanged.
- **Unchanged:** `PrivacyInfo.xcprivacy`, the entitlements, `Info.plist` and the Xcode project (empty diff). No new
  permission, data type or logging (MASVS-PLATFORM, MASVS-PRIVACY: no change).

## The coordinator's question

Can `setAudio(true)` run while the app is `.inactive` because of a Rora permission prompt (after the mic or camera
prompt, on answer, on a camera toggle)?

**No. The call order in R (`f8b758bf`, the shared client this native code ships with) proves it:**
1. The only caller of `setCallAudio(true)` is `useLiveKitRoom.connectRoom` (`useLiveKitRoom.js:241`).
   `toggleCamera` (`:296-318`) and `toggleMic` never call it.
2. Start (`useCallController.startCall`) and answer (`joinCall`) run their preflight `ensureCallPermissions` (the
   only prompts) FIRST. Every one then awaits at least `POST /calls/create` or `POST /calls/join`, then the token POST
   (`acquireTokenAndConnect`), then LiveKit `room.connect`, before `connectRoom` reaches capture and `setAudio`.
3. The in-room captures (`setMicrophoneEnabled`, `setCameraEnabled`) happen after the preflight granted them.
   `RoraMediaCaptureDelegate` answers `.authorized` through `RoraCaptureAuthorization` without a system prompt, so no
   Rora prompt can be on screen at `setAudio`.
4. Any `.inactive` (willResignActive) already reaches the shared client as `appStateChange isActive:false`
   (`NativePlatformBridge.jsx:321` → `recovery.setActive`). The shared call media disconnects on it (the iMac's
   PS-FUNC-IOS-765). So by the time an inactive `setAudio(true)` could run, the room's lifetime is already
   invalidated, and `connectRoom` returns `interrupted` at its `valid()` checks (`:239`, `:242`), not the audio
   teardown.

So the new throw adds no failure window. Inactivity is already terminal for a call because of 765 (shared, android).

## Carried condition (not blocking this delta)

**For 765, cross-role.** When android makes transient inactivity non-terminal (the 765 fix), `setAudio(true)` would
become reachable in a transient `.inactive` window. One of these must then hold:
- the shared client calls `setCallAudio(true)` only after `appStateChange isActive:true` (bounded, then a definite
  refusal); or
- imac changes `setAudio(true)` to a bounded wait for `didBecomeActive` instead of throwing.

The 765 fix must name which one. Today a non-Rora transient inactivity at that exact moment (Control Center, a system
alert) ends the join with `CALL_AUDIO_MESSAGE` ("Close any other call"). That is truthful but with imperfect wording,
and it was already terminal through 765. P3, for android with 765.

## Evidence considered

- The iMac report `native-device-227.md` (sha256 `b1d72504…`, verified).
- The exact `setAudio` Swift fixture: baseline 9/11 (the two inactive/background refusals), corrected 11/11.
- A guarded unsigned Debug build PASS; 46 native overlay hashes exact.
- Hosted CI is not claimed by the iMac. The combined release still needs every required job green.
- 764 (a suspended WebAudio input) and 765 remain open for android, with 118 and 485.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta 0. Skills used: none.
