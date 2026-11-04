# W18 owner iteration 3 — compact islands, self controls and sparkles

Base: 5742f0881b330ce0b71cb59bf34e37b795338286. Source: containing commit on android/platform-sweep, [skip ci]. This combines the owner's three successive requests during one direct iteration. No relay handoff; full tests deferred until design completion.

## Implemented

- Participant island now starts at the very top right in the title/time row. Avatars are32px, island max154px, timer10px. Header reserves space and preserves title/time baseline alignment. Floating portrait video is144px wide (previously192px). The shared dock drags to all four corners; placement survives minimizing/restoring in the preview. Bottom positions clear the controls/navigation.
- Speaking caption is9px, one line, with ellipsis for overflow. Complete text remains in the DOM and title. It never wraps.
- Call profile dismissal reuses Rora's sheet gesture hook on the grip/header and identity area. Scroll body and sliders retain their own gestures. Blue WebView tap highlighting is transparent throughout the call/preview; deliberate keyboard focus remains visible.
- Own profile shows output volume plus a second input-volume/sensitivity slider, and circular Mute, Deafen, Camera toggle, Sparkle and Hang up controls in a glass island. Other participants retain their existing volume/profile/message actions. No peer mute or messaging permission changes.
- Fifth action in the main control island toggles Rora's existing Galaxy background in voice mode. It uses the existing passive page-level touch/pointer interaction, so avatar touches also reach the reactive background. No duplicate shader or app-wide background changes. Toggle remains selected across video mode, but Galaxy renders only in voice mode.
- Physics uses filtered pointer following, softer gravity/damping, gradual contact correction and continuous low-speed restitution to reduce collisions' jolts while retaining momentum transfer. Video tiles animate from their prior position/size to the new layout with a340ms easing; interrupted animations cancel cleanly. Reduced motion disables layout animation and retains the existing static Galaxy behavior.
- Camera off/unavailable retains the centered PFP fallback. The default PFP now has a plain black background; custom PFPs retain their blurred background. Failed avatar loads also use the black fallback. Available video still overlays either fallback.

## Installed checks and refinement

Three in-place debug installs followed the evolving requests: 2f87d46b (header/self controls), 6d87c70c (sparkle/motion/default-avatar additions and dock fix), and final aeefe8a11c0eb36b2e434df4a5e03d269f61230838b2b2f494b947f1d0ff788d (one-line caption). Installed final package hash matches artifact-caption.json. Final Vite preview1712 modules and Gradle277tasks succeeded. All154 prior guarded ordinary assets and4 current preview assets are byte-exact; ordinary app not rebuilt. check_go allowed each build/install. An initial Gradle command did not execute because its log redirection path was invalid; the corrected path build succeeded.

Native A16 taps/drags plus read-only WebView receipts and screenshots show: self sheet/two sliders/actions; swipe-down closes it; Galaxy canvas behind avatars and fifth action visible; top-row island; all four dock corners; minimized portrait video and its bottom-left drag; three-tile swap; camera-off default PFP on black; final caption9px/nowrap. Installed touch-highlight computed value is transparent. A first native island drag exposed implicit pointer capture moving from the avatar button to its dock: the old button's bubbled lost-capture event cancelled the drag. The handler now distinguishes the target; all four corners passed afterward. These are preview observations, not a full gesture/physics/performance/provider suite.

One ADB input command transiently lost the daemon connection; fresh observation proved the screen had not minimized, so that tap was retried only after rereading. No manual daemon restart. The intervening feed-toggle evidence is correctly named feed-hidden, not mini-video.

## Preservation and limits

Before/after every install, account30 mr.jj remains signed in with6drafts/0actions/0mutations; complete preservation values and every row hash match. Journal/working SHA256750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a. Final preview left foreground at FOUR people/NO cameras with sparkles ON. Lock released23:43:15Z; no forwards retained. No real calls, device microphone/camera use, social action, account switch, uninstall, data clearing, production action or production environment change.

Still an isolated debug UI preview. Sliders simulate values; actual microphone gain/sensitivity and playback volume adapters remain to be implemented before real-call completion. Real profile/banner/DM navigation, shared title transport to everyone including late joins, and persistent call ownership through navigation remain pending from iteration2. No backend contract or server authority was changed. Full tests/lint/hosted CI and final integration validation remain deferred by the owner. No release claim.

24 bound entries and source bytes unchanged, cumulative unbound hash inventory updated, activationAllowed=false, BOUND FILES FINAL:no. Three deployment guards remain false. MAIN UI TOUCHED: owner-approved W18 call UI only. SWEEP-SOCIAL ledger delta0. Skills: rora-android-phone.16 inherited untracked entries preserved. No relay handoff.

Evidence: evidence/release225-call-owner-iteration3/. Final install: artifact-caption.json, preview-build-caption.txt, gradle-build-caption.txt, preinstall-caption-preservation.json, postinstall-caption-preservation.json, caption-read.json, caption-header.png and final-opened.json. Other screenshots/gesture receipts describe the preceding build with identical behavior except the final caption typography. Initial capture-transfer counterexample: corner-initial.json; corrected proofs: corner-bottom-left/right.json, corner-top-left/right.json and mini-drag.json.
