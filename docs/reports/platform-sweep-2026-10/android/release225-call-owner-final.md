# W18: owner UI refinement complete; live integration remains

Source is the containing commit on `android/platform-sweep`, based on `a3b7a4b24ea3aec4fe4bd6cfad655af1ae4c2494`. This is client-work, pushed with `[skip ci]`. The owner requested final checks and explicitly authorized the coordinator handoff after the direct refinement session. The earlier prohibition on relay handoffs is superseded by that request.

## Final changes

The Calling indicator now uses three 6px circular dots, vertically centered beside the text, retaining the staggered wave and reduced-motion behavior. The selected duration is 30 seconds of ringing followed by 60 seconds waiting unanswered, for a total of 90 seconds. This is the owner's requested 20–30 second range followed by one minute; it is not presented as a verified Discord specification. It supersedes iteration7's 60-second total.

The preview ends in the originating DM or group conversation. Its card shows the caller and elapsed call duration; active cards retain Join. Previously answered calls cannot expire merely because one person remains. Both explicit hang-up and unanswered expiry were exercised. The clock and chat rows are preview fixtures pending the authoritative server integration below.

Actual shared `VcRoomOverlay` now wires its own-user output slider to a room-scoped master volume. Other-user sliders and local mute affect only the selected LiveKit identity. Master and participant settings each default to 75%; effective playback is their product. Zero remains zero. Deafen overrides every output and preserves the selected levels when disabled. Minimize/restore retains settings, and new subscriptions and reconnects inherit them. Leaving the room disposes tracks/listeners and prevents late promises from changing a subsequent call.

`useLiveKitRoom` enables LiveKit's existing Web Audio mixer so volume changes use its gain nodes on mobile, rather than relying solely on HTML media volume. HTML elements remain muted when Web Audio handles playback, avoiding duplicate output. Suspended-context status continues to expose Enable audio even if HTML play resolves. Gain failures detach that playback and display an in-place error. This changes local playback only; it neither changes another person's microphone nor adds media processing on the server. E2EE remains OFF.

All earlier owner refinements remain in source: shared physics and gestures, voice/video layouts, camera visibility per viewer, fallback media, draggable minimized island, profile and menu sheets, red mute/deafen states, defaults, editable title presentation, and call-list presentation. The physical install contains the isolated debug preview; simulated controls do not establish live feature completion.

## Verification

- `node --test rora-frontend/src/main/messages/vc/__tests__/*.test.mjs`: **57 passed, 0 failed**. Includes gain isolation, mute/deafen, reconnect, cleanup, autoplay status, timing boundaries and prior call behaviors.
- **20 Chromium checks passed**, with zero page errors or external requests in the recorded runs. Ten exercise actual VcRoomOverlay, actual LiveKit RemoteAudioTrack and generated oscillator tones in a fixture Room. Readbacks confirm gain values, muted duplicate HTML paths, per-person isolation, whole-call output, deafen and minimize/restore. Ten exercise actual preview presentation with a controlled clock: centered dots, the 30/60-second phases, DM/group return and caller/duration, and an answered call returning to one participant.
- Scoped ESLint: **0 errors, 1 inherited Fast Refresh warning** in CallParticipantStatus.jsx.
- Intact ordinary `npm run build`: **exit 0**, Command Panel isolation17, operations18/18, freeze9813/9813, Vite3058 modules, private-data-plane bundle assertion0 forbidden findings. The log contains nonfatal `vite:dep-scan` outdated-request diagnostics while the existing public-document transform server closes, plus chunk/import warnings. No guard or configuration was weakened. The resulting ordinary bundle was not installed.
- Isolated preview Vite and incremental Gradle debug builds passed. All builds/install had `check_go` approval. One initial malformed action string was rejected before a build; the exact allowed `android-build` action was then approved. One Gradle invocation did not run because log redirection had the wrong relative path; the corrected invocation was approved and succeeded. No install was repeated.
- A16 native taps/read-only inspection/screenshots confirm the centered dots, waiting phase, unanswered DM return with `@Alex started a call / Lasted 1m 30s`, and manual group hang-up returning to its card. Accelerated scenario controls set the clock near the transition; they do not prove a production server timeout. Browser tests cover the entire interval using a controlled clock.

Installed APK SHA-256: `e438cbbbb15c808f6f02ee26cf8632bebcf12ac7ab28e7c11fb5193727f225bb`, confirmed against the device. Package `com.rorasocial.app`, version1.0.0/build2, debug. **154 retained ordinary assets and 4 new preview assets** match APK bytes. The ordinary assets remain the prior guarded27dd7845 bundle. The generated-tone browser fixture is not in the installed preview entry.

Account30 `mr.jj`, six drafts, zero actions and zero mutations were unchanged before and after install. Durable/working journal hash: `750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a`. The A16 is left in the one-person audio preview, microphone-on and camera-off simulated states, sparkle background on. The answered fixture latch avoids an unattended timeout while the owner inspects it. Lock released at02:32:58Z; no forwards, keyboard or dialogs remain.

## Integration still required

**UI refinement is complete; live calling is not release-verified.** The coordinator should resume integration and assign the following within the existing ownership boundaries:

1. **Server:** publish authoritative ringing/waiting/answered/ended state and timestamps. Unanswered DM and group calls ring30s, then wait60s, then end if never answered. Joining must cancel unanswered expiry atomically; reconnects, app suspension and multiple clients must not restart or duplicate it. Previously answered calls retain normal leave/end rules. Publish the authorized durable DM/group call-history projection with caller identity, start/end time, active/ended status and join eligibility. Do not implement history as a fabricated client chat message or send user email.
2. **Client:** consume those contracts; route every confirmed end to the originating conversation and render the existing CallTimelineCard from authoritative data. Preserve current uncertain-exit recovery and do not claim an end before confirmation. Existing MessagesSection termination disconnects locally and checks the server receipt, but the refined lifecycle/history presentation is currently fixture-only.
3. **Remaining prior adapters:** shared title updates and late-join hydration; authorized Main profile/banner/friendship/DM navigation and exact return state; call lifetime and minimized island across Main navigation; microphone input gain. These remain separate from the implemented remote playback sliders. Message eligibility must use current server authority, including the owner's minor rule of accounts the teen follows, rather than guessing mutual friendship.
4. Complete integration source review, final combined guarded build and exact-head all-green hosted CI, then authorized provider/device parity and release work. No real calls, microphone/camera capture, provider sessions or production writes occurred here. iOS Web Audio routing/background behavior still needs its physical check.

Carry iMac #2009 separately: PS-FUNC-IOS-722 text-only create recovery and PS-UX-IOS-742 author presentation. Its uncertain account28 post needs server read-only reconciliation before any repeat/cleanup. Those are not W18 defects and were not modified in this turn.

## Register and handoff

PS-FUNC-WEB-459 remains `fixed-unverified`, now with actual SDK playback fixture evidence through minimize/restore. PS-UX-WEB-460 remains carried; the old grid Full controls were removed by the owner's later design. PS-3.25 and PS-3.11 remain `in_progress`: UI/source and an installed preview are not a live release.

MAIN UI TOUCHED: owner-approved W18 shared call overlay, playback and preview only. SWEEP-SOCIAL ledger delta: zero actions, nothing to reverse. Skills used: rora-android-phone and Playwright. All24 requested bound entries and all357 manifest bindings match; cumulative unbound hashes updated. BOUND FILES FINAL: no, because integration remains. `activationAllowed=false`; all three Vercel deploy guards remain false. No backend, iOS, contracts, legal bindings, lockfile, deployment or production environment change. Sixteen inherited untracked entries preserved. Own browser and Vite server closed.

Evidence: `docs/reports/platform-sweep-2026-10/android/evidence/release225-call-owner-final/` (verification.json, browser JSON/scripts, focused tests/lint/build logs, APK proof, preservation and native screenshots).

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit. The exact pushed source and relay message sequence are provided by the handoff.
