# W18 owner iteration 1 — preview installed

Base: e37680a189804e9c1be59b396e135b99bd7d7a95. Product source: accca549b61e5b4357725eea33186389280ba3bc. Direct owner design session; owner unpaused the build gate on 4 Nov and explicitly requested continuation; no relay handoff. Owner requests each iteration installed and pushed [skip ci], with full tests deferred until the design is finished.

## Implemented in the shared scene / isolated debug preview

- One-person, cameras-off default. Rora's existing /brand/default-avatar.png replaces initials when no picture is available; name remains below. Speaking border is green.
- Compact island uses Main phone dock's 999px radius, blur18, translucent background, edge and shadow. Circular 48px buttons replace tall labelled controls.
- Click title to edit, white checkmark inside the input, running elapsed timer alongside. Owner confirmed title edits must be shared with everyone in the real call.
- Profile tap opens a half-height sheet with static identity/post content, interactive simulated Connections/Activity deck and Go to profile.
- Drag gain reduced to .62; spring coefficient62/damping14 for slower movement and return. Reduced-motion behavior retained.
- Swipe left on empty call space minimizes to a simulated workspace; floating top-right circle contains up to two avatars and speaker label. Tap restores the call. Dragging an avatar does not trigger the whole-screen swipe.

## Still required before real-call completion

This is a UI design checkpoint. The isolated preview has no network or device-media access. Its profiles, connections/activity, navigation and title update are simulated. Production profile fetching/read-only projection with the existing interactive activity deck, title delivery to everyone (including late joins), and a call owner that survives navigation are NOT implemented in this checkpoint. The current MessagesSection owns and disconnects the provider room when its route unmounts. Do not claim that a real call can yet survive arbitrary navigation. No backend contract was invented or changed. The new reusable UI components are ready for those adapters.

## Build and installation

The previous paused build denial was resolved by the owner. Fresh check_go calls allowed android-build and android-install. Vite isolated debug preview compiled successfully (1638 modules); Gradle assembleDebug succeeded (277 tasks,9 executed). Full tests/lint remain deferred by owner. No guard was bypassed or disabled. Ordinary web app was not rebuilt: all154 prior guarded ordinary assets are byte-identical in the APK; the4 new preview assets are byte-identical to this preview build. No Capacitor sync or release build was needed.

Installed ONCE in place with adb install -r. APK SHA25665d4b0d77a237f87129d42500064abdcd7736c2e851b0f614dbb7f7fed866598; installed package hash matches. Debug signing-certificate SHA2562883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556 unchanged. Version1.0.0/build2. No ordinary real-call integration claim: only the separate debug preview contains this revision's UI bundle.

## Evidence / preservation

Source diff inspection and git diff --check: clean. Installed launch observed: isolated https://call-preview.invalid/call-ui-preview.html, voice mode, one Alex avatar120px, no cameras, green speaking border, compact island and running timer. Read-only DOM inspection and screenshot one-person.png; not a gesture/functional-suite claim. Owner will exercise interactions. Full tests/lint and provider integration validation remain deferred.

Preinstall account30 mr.jj,6drafts,0actions,0mutations; working and durable journal750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a. Postinstall full preservation object (account,route,counts,every row hash and both journals) exact. Evidence: resume-preservation.json, preinstall-preservation.json, postinstall-preservation.json, artifact.json, preview-build.txt, gradle-build.txt, opened.json, one-person.png in evidence/release225-call-owner-iteration1/. Updated preview left foreground for owner; own phone lock released, no forwards. No real call, media capture, social action, production action, backend/iOS/legal edit or production env change.16 inherited untracked entries preserved. Three deployment guards remain false. Skills: rora-android-phone. MAIN UI TOUCHED: approved W18 shared call scene only. Social ledger delta0. Bound-file bytes unchanged; cumulative unbound hashes current; activationAllowed=false. No relay handoff.
