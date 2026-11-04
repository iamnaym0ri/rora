# W18 owner iteration 2 — call layout, profile and camera fallback

Base: dae09c223a77bd332687eb5dead4ac3f02110fd3. Source: containing commit on android/platform-sweep, pushed with [skip ci]. Direct owner iteration; no relay handoff. Full tests are deferred until the owner finishes the design.

## Implemented in the shared scene and isolated debug preview

- Increased control spacing, with End at the far right. Title editor is 20% shorter; title and elapsed time share a baseline. Time uses hours/minutes/seconds without wrapping at 24 hours.
- Replaced the previous Main-profile peek with a call-specific half sheet: large avatar, name/handle, darkened banner backdrop, volume slider, and icon actions for mute, profile and message. Message availability is an explicit adapter input; no friendship or teen permission is inferred by this view.
- Replaced individual fixed-slot springs with a shared central attraction and equal-mass disk collision simulation. Free avatars move toward the center while another is held away; release velocity and contact impulses allow momentum transfer. Reduced-motion positioning is retained. The feel and edge cases await owner exercise and final tests.
- Plain back chevron minimizes. The floating glass island shows up to four avatars across, camera badges, green speaking rings and centered handle-based talking captions. A camera avatar opens a portrait video above the remaining island; another camera switches it, and an ordinary avatar or island background collapses it.
- Full-call video uses the same participant island with local feed visibility choices. Layouts are one full tile, two stacked tiles, three with two upper tiles and a wide lower tile, and four in a grid. Initial placement is randomized; tile dragging swaps placement. Tile taps open the call profile; old fullscreen controls are removed.
- Camera rendering follows the owner's clarification: live track when available; centered PFP on a blurred PFP background when camera is off or playback/track availability fails. An already-open tile remains when its camera turns off. Hiding the tile via the island is a separate local layout choice. Rora's default PFP is used when needed.

## Installed verification

Both check_go build/install checks allowed the actions. Vite isolated preview compiled successfully (1640 modules); final Gradle assembleDebug succeeded (277 tasks, 3 executed). The APK contains 154 byte-identical prior guarded ordinary assets and 4 exact preview assets. The ordinary app bundle was not rebuilt or replaced with this design preview. No guard changed, Capacitor sync, release build, hosted CI, or full suite was run.

First preview APK1605f5391d1d4f84722c0286f9b2a008a8fdc870044bcf789b0558abbf39539a was installed in place and inspected. Its profile sheet's final action was too close to the Android navigation bar; a narrow spacing correction was compiled and installed in place. Final installed APK SHA256: 982d37e47f9dd0c9013744b2b0116ae716728f05b868f9074e40a9d854e653c7. Installed-package hash matches. Version1.0.0/build2, package com.rorasocial.app. Debug signer was verified on the first package and the build signing setup was unchanged.

Installed native taps and read-only WebView inspection captured four-person voice, call profile, three-video layout, camera-off retained tile/PFP fallback, and minimized portrait video. Final screenshot call-profile-final.png verifies all three actions above Android navigation. Final preview is left foreground at four people/no cameras, profile closed. Evidence is screenshot/installed simulated preview, not a real-call or physical-camera proof. Full gesture, collision, accessibility, provider and regression tests remain deferred.

## Preservation and pending integration

Fresh preservation before and after each installation: account30 mr.jj, 6 drafts, 0 actions, 0 mutations. Entire preservation value, including every draft row and working/durable journal hashes, is identical. Journal SHA256750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a. Own phone lock released at23:06:22Z; no forwards retained. No account switch, logout, data clear, uninstall, real calls, device camera/microphone capture, social action or production write.

This remains a UI design checkpoint. Preview participants, banners and camera pictures are generated fixtures; camera pictures simulate a feed. Volume/mute changes and profile/message destinations are simulated. Actual track volume control, authorized Main profile/banner/DM adapters, shared title transport for everyone including late joins, and persistent call ownership across navigation still require integration and validation. Current MessagesSection disconnects its provider room on route unmount. No server contract was invented; teen message authority remains server-owned (people the teen follows). No backend or iOS files changed.

Bound file bytes and 24 bound entries unchanged; cumulative unbound hashes updated; activationAllowed=false, BOUND FILES FINAL:no. Three Vercel deployment guards remain false. MAIN UI TOUCHED: owner-approved W18 shared call scene only. SWEEP-SOCIAL ledger delta0. Skills used: rora-android-phone. Sixteen inherited untracked entries preserved. No relay handoff during the direct owner session.

Evidence: evidence/release225-call-owner-iteration2/ contains artifact-final.json, both build logs, preservation reads, installed DOM receipts and screenshots. Earlier screenshots in that directory precede the final spacing correction; call-profile-final.png and final-opened.json describe the final install.
