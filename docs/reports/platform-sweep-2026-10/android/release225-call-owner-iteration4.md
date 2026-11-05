# W18 owner iteration 4: menu, call list and roster transitions

Base:4bea38061361cab95045d794196b4bd2ed716d86. Source: this containing commit, android/platform-sweep, [skip ci]. Direct owner design iteration; no relay handoff and no full test suite during refinement.

## Implemented in the shared UI and isolated preview

- Own profile half sheet now has four labeled action rows: Mute/Unmute, Deafen/Undeafen, Camera toggle and Hang up. Existing sliders remain above the rows; the body scrolls. There is no duplicate controls island in the sheet.
- Speaking text removed from both full and floating participant islands. Speaking remains visible through green borders. Header gradient removed. Full-call participant island is fixed top-right, independent of the floating call's remembered corner. Only the minimized call island/portrait is draggable between the four corners.
- Fifth action now opens a hamburger Menu half sheet: output volume, input sensitivity, sparkle-background switch and Call list. Both sheet pages share the existing downward-dismiss gesture and retain focus handling/keyboard escape. Call list uses the same CheckCheck icon/stroke as Main for explicitly supplied friendship, usernames and miniature camera/microphone/deafen states. Muted/deafened badges sit bottom-right on voice avatars, island avatars and list avatars; deafened takes precedence when both apply.
- The profile-navigation callback leaves the list page and scroll offset saved in the mounted scene. The preview's profile Back/popstate returns to that open list. Actual Main routing and authoritative friendship/profile data remain adapter work, as in earlier iterations; no server permissions inferred or changed.
- Voice roster changes preserve surviving positions/velocities instead of resetting the well. New people fade in and settle from the edge; remaining people settle into the vacated space. Video tiles retain their resize/reorder animation and new tiles fade in. All relevant animations honor reduced motion.
- Owner clarification: a new participant with camera off joins the island, NOT a video tile. Existing camera-off tiles retain their PFP fallback as previously requested. Island width animates over340ms, with participant position animation and arrival fades; up to4 visible avatars before horizontal scrolling. Width targets44/80/116/152px by count (installed4-person width152px observed). Never enables a camera for a joiner.
- Video waiting shows the existing PFP fallback with a small Connecting video indicator; ready video fades over it. Unavailable video retains fallback; waiting is bounded before Video unavailable copy. Preview simulates a short initial camera wait and explicit failure, without capturing media.

## Build and installed observation

Final APK SHA256:851d661ba1667894402754dc9b0a0af51975dd31cdb6198d6908e6344165806e. Vite isolated preview1714 modules and Gradle277tasks succeeded.154 ordinary app assets and4 preview assets match the APK exactly. The earlier d2ed0c26 package was NOT installed: owner clarification arrived before install, so the island animation was included in the final851d661b package. Exactly one in-place install this iteration. check_go allowed both preview/package builds and the install. No ordinary rebuild/capsync/production action.

Native A16 interactions plus read-only WebView observations: menu sliders and switch/list; own labeled rows;4-person list with one explicit friend and muted/deafened states; open David's profile and Back restored Call list; camera waiting then available simulated feed;2-person/4-person island shrink/grow with one camera still filling the screen; minimized island dragged bottom-left and returning to full call restored fixed top-right; no speaking captions; computed header background image none. Screenshots menu.png/list.png/self-rows.png/video-island.png. These are bounded installed-preview observations, not full automated tests, live calls, timing/performance certification or final UX acceptance.

## Preservation and open integration

Fresh prebuild, preinstall and postinstall preservation values identical: account30 mr.jj,6drafts,0actions,0mutations, journal/working hash750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a. Installed APK hash verified exact. Preview left4people/0cameras with Call settings open. Own lock released00:35:00Z; no forwards. No real microphone/camera/call/social action, logout, clearing, uninstall or account switch.

Still isolated debug preview, not real-call completion. Sliders are simulated; real volume/input-gain, profile/banner/friendship/Main navigation/DM adapters, shared title transport and persistent call ownership across Main navigation remain pending. Full tests/lint/hosted CI and live integration are deferred until the owner finishes design. No backend, iOS, contract, legal binding, deployment guard or production environment edits.24 bound entries unchanged; cumulative unbound hashes current; activationAllowed=false; BOUND FILES FINAL:no. MAIN UI TOUCHED: owner-approved W18 only. SWEEP-SOCIAL ledger delta0. Skills:rora-android-phone.16 inherited untracked entries preserved.

Evidence folder: docs/reports/platform-sweep-2026-10/android/evidence/release225-call-owner-iteration4/.
