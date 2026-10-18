# MAIN-B5 unit 2 — physical input, Profile native fix and development installs

Task `imac-continue-after-source`, execution `imac-mvd1mwzp-9gnfx`, attempt 4, 2026-10-18 UTC. **Consumable iOS source and findings; not ios-complete or final combined-R delivery.**

Native input now works after the owner authorized XCTest during startup. This turn found and fixed a real Profile keyboard regression, installed and observed that fix, established image/video/drag feasibility with physical input, and reproduced missing Create swipe-back on the pinned early client. No real social actions occurred.

## Exact source and installed builds

- Native fix: **`7484193f77365d8fd4d0fb435f1ebffbdd13908f`** on `ios/main-batch5`. The publication commit adds this report and evidence. Server independent review is required on that exact publication.
- Pinned original native source: `065b98d859cc4d00ec49813e21c0c140cc5fa028`; pinned client: **`6476b5b47d927c084dde2575e436c81f7ec961cb`**. Both fetched again from origin. Newer Android/server sources were not substituted or reviewed in this device turn.
- Initial installed build: R3, archive `28445749…`, container `85A64914-E123-4587-9424-39031C99C923`, entry `index-B6SM81l3.js`.

| Development install | Assembly / inputs | Archive SHA256 | Installed container |
| --- | --- | --- | --- |
| First, 01:09Z | Local `737d0c417a260efbe19804c1b09556cd0bd8d2eb`: original iOS + pinned client | `13c2eb9ff16fcbab7847161a5db2a8f976b94a5a785a6859b9992a6048c37794` | `D78561EB-8476-49B4-A0B0-CC5BBFD4298B` |
| Second, 01:19Z; remains installed | Local `93dfad8994f54f60660383c04c2018a210969b7f`: first assembly + native fix `7484193f` | `a24bb8a1d9917b17f4dc82c99c083cfa747e2a0fd1655287416af8770a4d1b31` | `269D7713-0157-4F52-A1C2-4864D84AB221` |

Both were authorized **in-place** installations of `com.rorasocial.app` 1.0.0 (1). `ios-build` and `ios-install` returned GO with fresh retry `state_verified` evidence for each stage. The first reused the already prepared artifact; it was not rebuilt. The second was a new native artifact after the measured failure, not a repeat of an uncertain installation. Both devicectl install results are in the [receipt](unit-2-physical/receipt.json). These local assemblies are development evidence, not the server's combined R.

Xcode 26.3 Debug/arm64 build passed. The second build contains the same 159 frontend assets (`index-D5maEugx.js` entry). All 193 files in the first install directory matched its verified archive; the second passed code-signature verification and retained the R3 signing certificate `f71de1df…`. Installed asset hashing ultimately confirmed **159/159, zero mismatches**. The inspector command timed out while waiting for its response; a subsequent read recovered its completed result and removed that diagnostic global. No rebuild or reinstall was repeated because of this tooling timeout.

## Preservation and device discipline

Fresh checks before automation, before and after **each install**, and after all observations showed **account 28, 32 drafts, three failed actions, zero mutations**. The dispatch's 25-draft count is historical; all 32 current drafts were protected. All **35 complete journal rows and their hashes stayed identical** throughout. Working and IndexedDB durable journals match SHA256 `d250a52e8471df1edfd527a2d28e060f5af43f11a264545b8e1303578750215f`.

The API session cookie value hash stayed `6a49eef2…`; its expiry refreshed normally. Push-state hashes are unchanged. No failed action was retried or dismissed, no temporary text was entered, and no attachments were added to a real composer. No uninstall, data clearing, logout, account switch, real send/share/report/like/join or production change occurred.

Final snapshot at **01:25:21.583Z**: `/main/feed`, focus `BODY`, no dialog, no remaining fixture or geometry probe. All fixture timers, media streams/blob URLs and listeners were removed. The exclusive device lock is released; the working WDA service is retained for later authorized checks. No shared daemon was restarted.

The owner-present directive allowed the full XCTest startup window; native WDA screenshot access then succeeded. An unrelated OS account-password alert later interrupted the first keyboard recording. Device interaction paused, and the owner explicitly replied **“outlook is gone”**. Testing resumed with an unobstructed screenshot. No credentials were entered or requested. That alert and its account identifier are excluded from published captures.

## B5-IOS-PROFILE-01 — native keyboard displacement fixed

**Trigger:** Profile → first Verse publication, “Artwork” → comments → native tap in its empty composer on the pinned client. Profile renders at `/profile/iamnaym0ri`.

**Before:** the whole outer page panned **388 points** when the keyboard opened. The header disappeared above the screen. After the unrelated alert was dismissed, the unobstructed physical observation still showed `scrollY=388`, visual viewport offset 388 and the displaced header. The problem was not just an inspector focus artifact.

**Cause:** `src/main.jsx` routes `/profile/:username` to `ProfileRouteEntry.jsx`, which renders `MainShell`. `SceneDelegate.swift` applied the B4 native hold only to `/main` and `/main/**`, so this Main surface fell outside it. Android's `useComposerReveal` already scrolls the owning DOM scroller, but could not prevent this outer WKWebView pan.

**Change:** [RoraMainScrollPolicy.swift](../../../../rora-frontend/ios/App/App/RoraMainScrollPolicy.swift) recognizes same-origin `/profile` and `/profile/:username`, as well as the existing Main paths. `SceneDelegate` uses that predicate. The actual B4 `holdMainScrollOrigin` KVO method is **byte-identical to `ce477fc6`**; keyboard insets, focus ownership and scroll restoration outside Main remain intact. Recipe `/verse/**/profile/**`, other pages, other origins, schemes and ports are excluded. No shared frontend file was edited.

**After, physical native tap on the new artifact:** across 273 geometry samples, outer `scrollY` and visual viewport offset stayed **0**. The header remained visible. The inner Profile stream moved from scrollTop 231 to 338, and the input settled at bottom **500.5** with visible viewport height **508**: a **7.5-point gap**. The native screenshot shows the caret and separation from the keyboard accessory area. Focus border computed white. The field stayed empty; no send occurred. Native accessory Done dismissed the keyboard successfully.

| Before native fix | After native fix |
| --- | --- |
| ![Profile header displaced by keyboard](unit-2-physical/profile-before-fix-keyboard.png) | ![Profile header stable and composer above keyboard](unit-2-physical/profile-fixed-keyboard.png) |

Verification: **22 Swift route-boundary fixtures passed**, full Xcode build passed, project plist lint passed, B4 KVO body equality passed, and physical before/after observations above. Legal verification reports only the four inherited readiness issues, no binding mismatch, with `activationAllowed=false`. Independent server review is pending; no owner acceptance is claimed. Landscape, external keyboard, IME and VoiceOver remain unverified.

## Pinch evidence and Android guidance

**Real R3 Aesthetic image baseline:** two simultaneous native WDA touch pointers spread from 76 to 280 points apart while the midpoint moved upward 40 points. The DOM received trusted two-touch events. Across 481 samples, page scale stayed **1**, outer offsets stayed **0**, and image width stayed **376**. There was no media zoom. Feed scrollTop changed **714 → 744** (30 points): the vertical component scrolled the feed. The previously untested top-left page-zoom symptom did **not** reproduce in this portrait image check; it is not a platform-wide certification. No live video was present in the inspected R3 feed DOM, so an actual R3 feed-video baseline remains unverified.

**Isolated physical feasibility on the final dev artifact:** a temporary DOM overlay on `/main/feed` contained a synthetic image and locally generated H.264/MP4 video (1.17 seconds), with no network calls or product data. Native two-finger input drove CSS translation/scaling around the pinch midpoint. Image, playing video and paused video each reached **3.684×**, then returned to their original **300-point width**. Page scale remained 1; outer offsets and underlying Feed scroll stayed 0. Playing video kept advancing and never paused; paused video stayed paused with **zero playback-time change**. No click events were generated. Selected native frames and full geometry traces are retained.

| Synthetic image lifted | Synthetic video lifted |
| --- | --- |
| ![Image fixture during physical pinch](unit-2-physical/fixture-image-peak.jpg) | ![Video fixture during physical pinch](unit-2-physical/fixture-video-peak.jpg) |

This proves compatibility with the native hold, **not completion of Android's product wrapper**. No extra native zoom bridge or relaxation of the hold is needed for this approach. For Android's implementation: consume two-touch moves with a non-passive handler; manage the media's gesture ownership so the feed cannot steal the vertical component; preserve the video element and play state; transform a lifted layer using the pinch midpoint; restore it on release/cancel; verify click suppression and scroll preservation on isolated product fixtures. The simple feasibility overlay is not production styling or an implementation recommendation to replace the client's design.

Remaining: actual wrapper coverage across Aesthetic, Reader, Showcase, Channel Hub and older Verse posts; real product video behavior; all page-zoom surfaces; cancellation/rotation; candidate-specific motion/performance.

## Drag and Create swipe-back

**B5-11.3:** native drag from (130,685) to (280,685), 700 ms with a 200 ms hold, reordered the isolated preview pair **A,B → B,A** using trusted pointer events and pointer capture. Underlying feed and outer offsets stayed 0. No photos, videos or files were placed in a real chat draft. Pointer-based reorder is feasible without a new iOS bridge; Android still needs to deliver/test its actual attachment preview component, cancellation and file-order preservation.

**B5-13.1:** entered Create from Joined with native taps, without entering data. An edge swipe (6,430) → (353,432), 500 ms, **did not close Create**, both with the keyboard open and closed, on exact client `6476b5b4`. The Back arrow did close it; the phone was then returned to Feed. In that source, `VersesSection.jsx` explicitly blocks the hub swipe while `creatorFlowOpen`, and the actual entry is **`VerseGenerateFlow`**, whose existing `onClose` handles Back. `VerseCreatorFlow.jsx` is not the observed phone entry. Android should attach the back gesture to the Generate flow and preserve its opener/previous hub tab. This is a finding against the pinned early client, not a review of newer Android commits.

## Requirement disposition

| IDs | Implemented / reviewed / installed and observed / remaining |
| --- | --- |
| B5-04.1 | Physical Main baseline and isolated fixtures keep page scale 1. Whole-platform coverage remains unverified. |
| B5-04.2–04.4 | Physical image/video transform feasibility and hold compatibility established. Product wrapper/all-Verse coverage pending Android candidate. No new native zoom code claimed. |
| B5-11.3 | Physical pointer reorder feasible in isolation; actual attachment UI remains unverified. |
| B5-13.1 | Physical missing swipe-back reproduced on `6476b5b4`; shared-client correction/candidate check pending. |
| B5-15.7 | Native Profile scope fix implemented and physically observed with pinned client; 7.5-point visible-viewport gap. Server independent review pending. |
| B5-17.1 | Profile whole-page keyboard jump fixed and observed. Other clipping/animation coverage remains candidate-dependent. |
| B5-P.1 | No page/feed displacement in gesture fixtures; no broad performance pass. Capture runs about 9–10 fps and cannot certify 60 fps animation; final product animations remain unverified. |
| B5-R.4 | Two in-place development installs and exact preservation receipts complete. Final combined-R install remains outstanding. |
| B5-R.5 | All current drafts/session/pending work preserved; zero real actions. |
| B5-R.6 | B5-only source and builds; native/docs changes only. |

Native share/link contribution from unit 1 is unchanged. This source does not finish Universal Links or direct cold/warm landing. It is not a review of a new backend/client publication.

## Evidence and continuation

- [Structured build/install/preservation and gesture receipt](unit-2-physical/receipt.json).
- [Before first install](unit-2-physical/preinstall-original.json), [after first install](unit-2-physical/postinstall-original.json), [before native-fix install](unit-2-physical/preinstall-profile-fix.json), [after native-fix install](unit-2-physical/postinstall-profile-fix.json), [final preservation](unit-2-physical/final-preservation.json).
- [Final installed asset result](unit-2-physical/installed-assets.json), [cleanup](unit-2-physical/cleanup.json), [session hash](unit-2-physical/session-final.json).
- [R3 image trace](unit-2-physical/r3-image-pinch.json), [fixed keyboard trace](unit-2-physical/profile-fixed-keyboard.json), [image](unit-2-physical/fixture-image-result.json), [playing video](unit-2-physical/fixture-video-result.json), [paused video](unit-2-physical/fixture-paused-result.json), [drag](unit-2-physical/fixture-drag-result.json).
- [Fixture source](unit-2-physical/gesture-fixture.js), [native two-pointer driver](unit-2-physical/pinch.py). These are diagnostic report artifacts, not bundled client code. [184-frame capture manifest](unit-2-physical/frame-manifest.json) identifies retained local full sequences; selected frames/screenshots above are committed for remote reviewers.

Android: carry these distinctions into the ledger, use the native fix in the eventual assembly, and supply the significant zoom/reorder/swipe candidate for actual component checks. Server: independently review this exact iOS publication, especially the narrow Profile route expansion and preservation of the KVO body. The currently installed expected build is now **`a24bb8a1…`, container `269D7713…`**, not R3; future preinstall inspection must compare against this receipt.

**VERSE-LANE FILES TOUCHED:** none. Only iOS native/project/fixture-test files and iMac reports/index authored. The pinned Android input's previously declared entry-point edits are inherited, not newly edited here.

**VERSE-LANE CONTACT:** none. No Verse-lane branch/worktree/commit used, no unexpected installed build, no production schema or deployment change.
