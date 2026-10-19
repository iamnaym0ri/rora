# MAIN-B5 iPhone installation of combined R 28f1646a

**Installed in place, with preservation and the requested physical smoke checks passing.** This receipt binds to `28f1646a64f980bfbb9711d3cdc1727168102e94` on `server/main-batch5-r`, not to a development assembly. Account 28, all 32 drafts and three failed actions (35 recovery rows), the session cookie, push hashes, and working/durable journals are unchanged. The phone was returned to Main Feed. This is installation and observation evidence, not owner acceptance.

Machine: Mortons-iMac, Xcode 26.3; physical iPhone 11, iOS 27.0. Execution `imac-mve7slt6-g43gm`, task `ios-release`. [Machine-readable receipt](receipt.json).

## Exact source, authorization and artifact

- Fetched R from origin and created a clean detached checkout at `.b5-builds/release-28f1646a`. No source substitutions, merges or product edits in this turn. The managed report branch remains `ios/main-batch5`.
- `rora-frontend/src` = `985f658f4c55384f293a57a5fbf69e1b59533869`, identical to reviewed client `3a2c4c5351943f94bf9ce0d60541ce6c08c7e766` (#385). `rora-frontend/ios` = `6c7be40ee44919b8ca6ec4d12883579ff8276e11`, identical to native `ec19d603937fae926b34d98ffd03e721540610bd` (#352 complete, #358 independently reviewed). [Tree receipt](evidence/source-trees.json).
- Server deploy-verified #391 and standing phones-available #318 authorize this release. A fresh read of `/health` returned `status: ok` and exact R. Both relay gates, `ios-build` and `ios-install`, returned GO. Fresh native screenshots and state checks showed an unlocked phone, idle app, no focused composer and no dialogs before installation.
- Built with `npm ci`, `npm run build:mobile`, Capacitor iOS sync and Xcode `Debug` for arm64 iPhoneOS, using the established release-channel public build settings. This preserves Web Inspector access for the required preservation checks. The artifact is a ZIP of the signed `.app`, **not an App Store export or optimized Release `.xcarchive`**. [Build commands](evidence/build.sh), [build log](evidence/xcode-build.log), [verification](evidence/verify-build.py), [build receipt](evidence/build.json).
- Mobile private-data-plane guard: 67 text assets, 8,037,817 bytes, zero forbidden findings. Xcode BUILD SUCCEEDED. The build checkout remained clean for tracked files. Existing bundle-size/font-resolution warnings did not fail the build.
- Archive `Rora-B5-R-28f1646a.app.zip` SHA-256: **`324dab3c8661637b3d8b3edc18be2de29bffaac47bca95ae7808d5f4ed3689b7`**. Local archive retained in `.b5-builds/release-28f-evidence/`. Receipt URI: `receipt://imac/28f1646a64f980bfbb9711d3cdc1727168102e94/App.app`.
- Certificate SHA-256: **`f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`**, unchanged from R3 and the reviewed development builds. `codesign --verify --deep --strict` passed. App/extension bundle IDs, team `9W8CN9V8NR`, APS development, communication notification entitlement, notification keychain group and webview host passed. Signed Associated Domains contain exactly `applinks:rorasocial.com` and `applinks:app.rorasocial.com`.
- One `devicectl device install app` operation, at 19:30Z. New installed container **`C7F56E01-1C50-4464-9401-B92C60A880CA`**, confirmed by a second app inventory. [Install receipt](evidence/install.json), [installed Rora inventory](evidence/installed-rora.json).
- Installed web assets: **159/159 byte hashes match**, zero mismatches. Entry `index-dX3aYcOV.js` is also the previous reviewed client's entry because its source is unchanged; the exact R build/install receipt and new container establish this installation. [Manifest](evidence/web-manifest.json), [installed hash result](evidence/assets-completed.json).

## Fresh preservation boundaries

| Boundary | Time (UTC, 2026-10-18) | Account | Drafts / actions / mutations | Journal and rows |
|---|---|---|---|---|
| Immediate pre-install | 19:30:07.611 | 28 | 32 / 3 / 0 | All 35 rows match prior reviewed build |
| After install | 19:30:51.806 | 28 | 32 / 3 / 0 | Identical |
| After smoke and cleanup | 19:37:50.882 | 28 | 32 / 3 / 0 | Identical |

Working and durable journal SHA-256 throughout: `d250a52e8471df1edfd527a2d28e060f5af43f11a264545b8e1303578750215f`. Every row's value/hash and identity match, including the three existing failed actions. Cookie values and push hashes match before/after; the authenticated `/rora/main/me` read remains account 28. No recovery retry was invoked. Hash-only snapshots contain no draft text or cookie values: [before](evidence/preinstall.json), [after installation](evidence/postinstall.json), [final](evidence/final.json), [session before](evidence/session-preinstall.json), [session final](evidence/session-final.json).

The expected previously installed development build was confirmed before replacement: archive `4fabffa6…`, container `1F9F3CBA…`, entry `index-dX3aYcOV.js`. No unexpected Verse-lane build was present. There was no uninstall, storage clearing, logout, account switch, production change, or real send/share/report/join/like. No text was entered.

## Physical smoke on installed R

Input was native WebDriverAgent/XCTest tap, swipe and simultaneous two-finger input under the exclusive device lock. Inspector scripts only established fixture/scroll setup and recorded passive geometry. **322 native frames** were captured and hashed; selected frames are committed, with the full recordings retained locally. [Frame manifest](evidence/frame-manifest.json).

| Check | Observation on R | Evidence |
|---|---|---|
| Joined Aesthetic image | Width 376 → 1385.263 → 376 points; lifted/dimmed and returned. Page scale stayed 1, outer scroll 0, feed scroll 801. Return measured 244 ms after `gestureend`; no stuck overlay. | [Trace](evidence/image-trace.json), [native input](evidence/image-native.json), [after](evidence/image-after.png) |
| Paused video | Same 3.684× enlargement and return, 276 ms after `gestureend`. Stayed paused at time 0 throughout; native controls restored, inline presentation, zero zoom nodes afterward. | [Trace](evidence/video-paused-trace.json), [native input](evidence/video-paused-native.json), [after](evidence/video-paused-after.png) |
| Playing video | A normal native Play tap started playback. Playing state persisted through pinch and return (270 ms); native controls restored, inline presentation, zero zoom nodes. Page scale/outer/feed unchanged. | [Trace](evidence/video-playing-trace.json), [native input](evidence/video-playing-native.json), [after](evidence/video-playing-after.png) |
| In-app Main-post link | Native tap on the temporary link button reached `/profile/iamnaym0ri?post=72`; focused card ID 72. All 366 uncovered samples showed only that destination; no error/intermediate page. | [Trace](evidence/main-link.json), [native screenshot](evidence/main-link.png) |
| Profile link sanity | The same installed in-app event path reached `/profile/iamnaym0ri`. | [Trace](evidence/profile-link.json) |
| Profile outer hold | Native vertical swipes advanced Profile's DOM scroll areas while `scrollY=0`, viewport top 0 and scale 1. The header remained in place. | [Native scroll result](evidence/profile-scroll.json), [field reveal](evidence/field-reveal.json) |
| Profile keyboard | Native tap focused an empty Profile Verse comment textarea. Bottom 500.5, visible viewport height 508: **7.5-point gap**; white border; scale 1 and outer scroll 0. Dismissed using native keyboard accessory Done. | [Geometry](evidence/keyboard-focused.json), [native screenshot](evidence/keyboard-focused.png), [trace](evidence/keyboard-trace.json) |

No current Joined-feed video was present. Video checks use the established isolated local H.264 clip attached inside the installed product's actual Joined-feed zoom wrapper; no post or upload was created. This proves installed gesture/control integration, not production media delivery for every Verse type. Ordinary Pause, scrub and fullscreen were independently verified on the identical reviewed client/native source in [#385 evidence](../reviews/client-3a2c4c53/review.md); this release smoke repeats paused/playing pinch and normal Play, rather than the entire earlier matrix.

The in-app link button dispatches the installed `rora:oauth-return` handler. It is **not** an external OS Universal Link tap. External cold/warm Universal Links are reserved for the owner after W1; association caching may lag. The live AASA/domain evidence is server #391, separate from phone observation.

Two inspector RPCs timed out while their scripts completed on-device (asset hashing and video fixture creation). Read-back confirmed 159 matching assets and exactly one paused fixture before continuing; neither install nor fixture creation was repeated. Their original outputs are retained. The first keyboard probe ran before native scrolling brought the field into view and returned no-visible-field; that setup failure is retained and is not counted as keyboard proof. The successful native focus/keyboard capture is separate.

## Per-ID status for the iMac scope

Implementation and independent review carry from the exact inputs and prior reports; “observed” below refers specifically to this installed R unless marked carried. No row claims owner acceptance or Android delivery.

| ID | Implemented / independently reviewed | Installed observation / remaining limit |
|---|---|---|
| B5-04.1 | Yes, preserved viewport/native policy | Scale 1 in tested gestures and keyboard; every app surface not exhaustively tested |
| B5-04.2 | Yes; C1/client pass #385 | Physical Joined image passes |
| B5-04.3 | Yes; C1/client pass #385 | Physical paused/playing local video in installed wrapper passes; live video delivery not exercised |
| B5-04.4 | Shared wrapper + unchanged native hold reviewed | Tested Aesthetic image and product video wrapper; every Verse family not physically sampled |
| B5-09.13 | Native share bridge implemented; server #358 review pass | Installed; native external share sheet not invoked in this smoke |
| B5-09.14 | Native app handoff implemented; server #358 review pass | Installed; installed/uninstalled social-app matrix remains unobserved here |
| B5-09.16 | Two-domain entitlements and shared routing reviewed | Signed entitlements verified; external Universal Link taps await owner |
| B5-09.17 | Client C2 closed, exact source reviewed | Exact in-app Main post 72 observed; external cold/warm landing awaits owner |
| B5-10.1 | Shared/native share integration reviewed | In-app Profile link passes; full external/internal share outcomes not exercised |
| B5-11.3 | Implemented; five-item physical picker/reorder pass carried from #379 | Installed identical client source; not repeated in bounded release smoke; no send |
| B5-13.1 | Implemented; real Create header/edge swipe pass carried | Installed identical source; not repeated in this bounded smoke |
| B5-15.7 | Shared reveal/native Profile hold implemented and reviewed | Physical keyboard gap 7.5 points and outer hold pass on R |
| B5-17.1 | Scoped corrections reviewed | No new clipping/stuck zoom in the smoke; not a universal UI certification |
| B5-P.1 | Scoped animation/input changes reviewed | Normal returns 244–276 ms, no viewport/feed jump; no global performance benchmark |
| B5-R.1 | Exact client/server/native reviews carried | R tree identity verified; backend review #374 and native review #358 remain separate evidence |
| B5-R.4 | iPhone delivery completed | Exactly R installed in place; server must reconcile with Android's receipt |
| B5-R.5 | Preservation boundary enforced | All 35 rows/session/push preserved; zero real actions |
| B5-R.6 | Coexistence respected | B5 R only; no Verse-lane source, checkout or installed-build contact |

Diagnostics/fixture removed, no zoom/probe nodes, final path `/main/feed`, focus BODY, zero dialogs, lock holder null. [Cleanup](evidence/cleanup.json), [final native screenshot](evidence/final.png), [released lock](evidence/final-lock.json).

Remaining release evidence belongs in server reconciliation: Android installation of the same R; owner's external Universal Link observations; prior ledger limitations for actual mutation outcomes, every Verse family, and the native discussion-edit receipt gap. No new release-blocking failure was found in this scoped smoke.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none.
