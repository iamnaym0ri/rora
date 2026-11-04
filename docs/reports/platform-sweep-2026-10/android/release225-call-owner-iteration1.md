# W18 owner iteration 1 — source checkpoint, not installed

Base: e37680a189804e9c1be59b396e135b99bd7d7a95. Direct owner design session; Android board paused; no relay handoff. Owner requests each iteration installed and pushed [skip ci], with full tests deferred until the design is finished.

## Implemented in the shared scene / isolated debug preview

- One-person, cameras-off default. Rora's existing /brand/default-avatar.png replaces initials when no picture is available; name remains below. Speaking border is green.
- Compact island uses Main phone dock's 999px radius, blur18, translucent background, edge and shadow. Circular 48px buttons replace tall labelled controls.
- Click title to edit, white checkmark inside the input, running elapsed timer alongside. Owner confirmed title edits must be shared with everyone in the real call.
- Profile tap opens a half-height sheet with static identity/post content, interactive simulated Connections/Activity deck and Go to profile.
- Drag gain reduced to .62; spring coefficient62/damping14 for slower movement and return. Reduced-motion behavior retained.
- Swipe left on empty call space minimizes to a simulated workspace; floating top-right circle contains up to two avatars and speaker label. Tap restores the call. Dragging an avatar does not trigger the whole-screen swipe.

## Still required before real-call completion

This is a UI design checkpoint. The isolated preview has no network or device-media access. Its profiles, connections/activity, navigation and title update are simulated. Production profile fetching/read-only projection with the existing interactive activity deck, title delivery to everyone (including late joins), and a call owner that survives navigation are NOT implemented in this checkpoint. The current MessagesSection owns and disconnects the provider room when its route unmounts. Do not claim that a real call can yet survive arbitrary navigation. No backend contract was invented or changed. The new reusable UI components are ready for those adapters.

## Build/install stop

rora_relay.check_go(android-build) returned go=false: "owner pause is in effect; checkpoint and end your turn". No build or install was attempted after this denial. Direct manual build/install access needs to be enabled while automatic dispatch remains paused. This is a tooling gate, not a request to reapprove the design changes. No gate was bypassed.

## Evidence / preservation

Source diff inspection and git diff --check: clean. Full tests/lint and runtime verification deferred by owner; preview has not been compiled or run for this revision. No fixed/verified claim.

A16 prior APK remains bd56054120edb61bd8c551a7776a4151078138c276f430f47496d9a9477cdfda (version1.0.0/build2). Fresh read before the denied build: account30 mr.jj,6drafts,0actions,0mutations; working and durable journal750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a unchanged. Evidence: evidence/release225-call-owner-iteration1/before-preservation.json. Existing preview reopened for owner; own phone lock released. No real call, media capture, social action, production action, backend/iOS/legal edit or env change. 16 inherited untracked entries preserved. Three deployment guards remain false. Skills: rora-android-phone. MAIN UI TOUCHED: approved W18 shared call scene only. Social ledger delta0. Bound-file bytes unchanged; cumulative unbound hashes updated; activationAllowed=false. No relay handoff.
