# MAIN-B5 — bounded client re-review of 3a2c4c53

2026-10-18. Task `imac-review-client`, execution `imac-mve57vhq-dw6xy`.

**REVIEW PASS on exact client `3a2c4c5351943f94bf9ce0d60541ce6c08c7e766`, with native `ec19d603937fae926b34d98ffd03e721540610bd`.** C1 and C2 from #379/#381 are closed by source review, isolated regressions and the physical checks below. No native prerequisite or new native implementation. This verdict covers the authorized delta from `1a594295`; other #379 passes and explicit limits carry unchanged.

## C1 / ZOOM-01 closed — shared client, B5-04.3/04.4/17.1/P.1

`useFeedMediaZoom.js` leaves a single contact to native controls and claims zoom only for two contacts inside the media. It restores the original controls attribute on completion/cancellation, handles pointer and lifecycle cancellation, and recovers a lost sequence on a fresh touch or the one-shot four-second inactivity timeout. The same media node and decoder remain in use. The timeout also ends an intentionally motionless four-second pinch, as documented by Android; it did not fire in the ordinary physical gestures below.

Real XCTest/WDA input exercised the same paused control-area coordinates that failed before, followed by playing pinch and ordinary controls. The unchanged local H.264 fixture was mounted inside the **installed product Joined-feed wrapper**, using its shipped handler. It was not an uploaded post; the live feed had no video. Web Inspector supplied only fixture setup and passive measurements. The original fixture and native pinch input remain in `../../unit-3-device/video-fixture.js` and `../../unit-2-physical/pinch.py`.

- Paused pinch: **376 → 1385.3 → 376 points**, paused time remained **0**, inline throughout. Controls restored at probe time 3169 ms; all zoom nodes were gone at 3433 ms, following the gesture-end at 3148 ms. The return did not wait for the four-second watchdog.
- Native central Play tap started playback. Playing pinch again reached **1385.3 points**, returned to **376**, stayed playing in every measured sample and progressed through the loop. Controls restored at 3143 ms; zoom nodes were gone at 3386 ms.
- Native Pause tap stopped at **2.2533 s**. Scrub interaction first sought to zero; a native swipe from the visible slider thumb then sought **0 → 3.318 s** while remaining paused. Initial coordinate/tap attempts are retained separately, not counted as the successful forward scrub.
- Native fullscreen button opened the system player (`webkitPresentationMode=fullscreen`); native close returned to inline, paused, controls enabled and zero zoom nodes.
- Page scale stayed **1**, outer scroll **0**, feed offset **801** for both pinch traces. No stuck dim/zoom remained. The native B4/Profile outer-scroll hold is unchanged.

Evidence: [gesture traces/summary](evidence/gestures.json), [paused return](evidence/paused-after.png), [ordinary controls](evidence/controls-after.png), [scrub result](evidence/scrub-drag-after.json), [fullscreen native capture](evidence/fullscreen-controls.png), [inline return](evidence/inline-return.json). This closes the specific control-ownership regression; it is not all-Verse or universal frame-rate certification.

## C2 / LINK-02 closed — shared client, B5-09.16/09.17

`readLinkedMainPost.js` now reads the authorized `/rora/main/profile/:id/posts` contract with `limit/before`, verifies profile/author/publication and unavailable state, follows empty scan pages, bounds eight pages/eighteen seconds, and aborts stale reads. `ProfileSection.jsx` keeps that typed post separate from aggregate Verse-library and saved packets. A matching numeric Verse ID cannot satisfy readiness; background aggregate paging is suppressed during post focus.

On the installed candidate, a **native tap** on a temporary in-app link button delivered `https://rorasocial.com/s/post/72` to the installed `rora:oauth-return` owner. It landed at **`/profile/iamnaym0ri?post=72`** with visible focused post card **72**, its image and caption, and no error. The cover cleared after the correct card rendered. All **420 uncovered samples** showed the exact destination/card; the native frame recording and screenshot agree. The already-liked heart was existing state; no social control was tapped.

This is an in-app bridge-event check, **not** an OS Universal Link/cold-launch/live-AASA test. Paging, collisions, denied/missing/withheld cases and retry are proven only in isolated fixtures, not manufactured against the owner's data. [Link summary](evidence/links-summary.json), [raw Main-link trace](evidence/main-link.json), [native destination screenshot](evidence/main-link-after.png).

## Bounded regression checks and carried evidence

Actual Joined-feed image pinch again measured **376 → 1385.3 → 376**, page scale 1, outer 0, feed 801. Positioning the feed before the gesture was JS setup; the pinch itself was native. The Profile link regression also passed: all **401 uncovered samples** showed `/profile/iamnaym0ri`, with no error or incorrect focused post. [Profile trace](evidence/profile-link.json).

Independent reruns: **20/20 Node tests** for typed Main-post reads and native-link ownership; **19/19 isolated Chromium tests** for the real Profile/zoom hook, collisions, paging, denied/missing/retry and control ownership. External requests/mutations are blocked in those browser fixtures. [Node log](evidence/node-tests.txt), [browser log](evidence/browser-tests.txt). Source evidence does not replace the separate physical observations above.

All other [#379 passes and limitations](../client-b6cead55/review.md) carry unchanged, including the five native-picked image/video previews and reorder, layout-only pending grid, earlier Create swipe and 7.5-point Profile keyboard gap. No repeat attachment/keyboard/Create test is claimed here. Discussion-edit receipt gaps remain partial. Successful Verse-post content still needs packet deployment; external cold/warm links remain owner checks after W1. Installed social-app handoff, all-family motion/performance, final combined-R installs and owner acceptance are not certified by this review.

## Build, install and preservation

Fetched exact inputs from origin; all three #383 artifact hashes match. A new isolated development assembly **`4f843634a3901c044e5f97596b4f6705d16d838f`** combines exactly client 3a2c4c53 and native ec19d603. Only the documentation index conflicted during merge; both sections were retained. Frontend `src` tree **985f658f4c55384f293a57a5fbf69e1b59533869**, native tree **6c7be40ee44919b8ca6ec4d12883579ff8276e11** match their inputs. Development checkout remains clean.

Both `ios-build` and `ios-install` returned GO after fresh readiness/preservation. Xcode Debug arm64 and strict codesign passed; original signing certificate **f71de1df…** and both Associated Domains were preserved. The certificate extraction helper initially used the wrong optional-argument spelling; correcting that inspection command required no rebuild or install. [Build receipt](evidence/build.json).

Archive SHA256 **`4fabffa61446124778d0726bbd389c2dd9acf069a7fba3eca755cd9516cf8658`**. Installed **once in place**, container **`1F9F3CBA-054C-48E2-BE70-A20C3156C601`**, entry **`index-dX3aYcOV.js`**. All **159/159 assets match**. The first inspector asset request timed out, but its completed page result was recovered; installation was not repeated. [Install](evidence/install.json), [asset result](evidence/installed-assets-recovered.json).

Fresh before, immediate preinstall, after and final snapshots preserve **account 28, 32 drafts, three failed actions, zero mutations**: all **35 recovery rows identical**, working and durable journal **d250a52e8471df1edfd527a2d28e060f5af43f11a264545b8e1303578750215f**, unchanged API cookie value hashes and push hashes. Final inspection **18:25:48Z**: Feed, BODY focus, zero dialogs; all fixture/probe nodes and active diagnostics removed. Device lock released. [Final receipt](receipt.json), [cleanup](evidence/cleanup.json), [final state](evidence/final.json).

353 native frames are hashed in [frame manifest](evidence/frame-manifest.json); raw captures/build logs/archive are retained locally under `.b5-builds/client-3a2-evidence/`, with selected captures and log hashes published here. No uninstall, data clear, logout, account switch, real send/share/report/comment/like/join or production action occurred. This is an authorized development install; final combined-R delivery remains pending.

VERSE-LANE FILES TOUCHED: none; iMac reports/index only. Inherited client entry points retain their prior declarations.
VERSE-LANE CONTACT: none. No Verse branch/worktree/commit or unexpected installed build used.
