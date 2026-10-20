# MAIN-B5 round 2: Android release fixes A1/A2 and owner extras

Status: corrected client candidate; implemented and observed on Android development build. Independent iMac review/application and a newly assembled release remain pending. No owner acceptance claimed.

## Binding and changes

Task `android-fix-release`, execution `android-mvfy96oc-ik2ms`, server finding #460 (`3631b48d-a30b-4ef7-8ae5-cb466afd751e`). Exact R `52412cee98a93b871658fb7da05a26f795028267` and report commit `ba2d33db9bddbfad89914f9793c9e047568710ef` were fetched. The final-report blob matches supplied SHA-256 `8c2cc9ed26b8c66aeb8c6846cc9cb988f8d8b7aca5c9fc336a6b4aac50af38ee`.

Implementation and installed source: **`16b5e43252dd23c8af4f1cc2e466d2314215798e`**, on `android/main-batch5`, following `c306dffa6` and owner extras `13be50d32`. The publication commit adds only reports/ledger/index; its application trees equal the installed commit.

- **A1 / B5-2.06.2:** `ShareSheetModal.jsx` now subscribes to the existing Android native IME overlap as well as visualViewport. Android deliberately retains its full-height WebView; changing global resize would regress existing behaviour. Only the profile sheet is bounded to the unobscured viewport. It keeps its three-row list and Send visible while the keyboard remains up, including focus transitions, then resets on dismissal. `data-field-reveal="contained"` prevents the generic field revealer from adding a second scroll adjustment. iOS retains its visualViewport path.
- **A2 / B5-2.11.2 / B5-2.12.2:** Main's phone share-sheet override incorrectly lowered layer 3200 to 250, below the centred post's 1900. `main.css` now preserves 3200. This shared rule covers every renderer family without recipe edits. The child owns focus and makes the centre inert; closing it restores the centre.
- **E1, carried owner extras:** right-aligned circular thin-white-border centred X; smooth centre entry, exit and content-height transition with reduced-motion support; Saved ellipsis with Save/Unsave/Report. These remain byte-unchanged from `13be50d32`. The saved-state action retains status-first reconciliation and the existing report rules.

No backend, iOS-native, Android-native, legal-binding, deployment or environment source change. `activationAllowed=false`; legal readiness still reports its four inherited prerequisite/selection/evidence issues, with no source mismatch. Copy-before-open on both phones remains shared JS `platform/sharePolicy.js:performExternalShare`, called by `externalShare.js`, including X's composer. Its previous evidence is carried; this delta changes no share delivery policy.

## Verification

- **25 isolated Chromium assertions passed**: actual ShareSheetModal with the Android event contract and iOS viewport simulation; exactly three 56px rows; visible Send; inner list scroll without body/sheet movement; blur while IME remains; hide reset. Actual nested shares from Reader, Showcase, Aesthetic, Channel Hub, Collection Atlas, Discovery Loop and legacy Tech all pass hit testing, focus/inert ownership and parent restoration.
- **21 owner-extras regression assertions passed**: Reader/media Saved ellipsis, report form opening without writes, viewer-specific Save/Unsave, lost-acknowledgement read-only recovery, circular X geometry, intermediate opening/height frames, animated close/Escape, reduced motion. Mutations occurred only in local isolated mocks.
- Targeted ESLint: zero errors/warnings. `git diff --check` passed.
- Authorized mobile build: Vite **2828 modules**; private-data-plane guard **67 text assets / 8,086,375 bytes / zero forbidden findings**. Capacitor Android sync and Gradle assembleDebug **277 tasks** passed (27 executed). Existing chunk-size/deprecation warnings remain.
- [Browser results](release-fix-evidence/browser-results.json), [owner regression results](release-fix-evidence/owner-extras-results.json), [runnable fixture check](release-fix-evidence/browser-check.js), [build/asset manifest](release-fix-evidence/build-verify.json), [device receipt](release-fix-evidence/receipt.json).

The browser keyboard checks are simulations; the Samsung result below is native evidence. They do not certify iPhone touch.

## One in-place development install and preservation

Both `android-build` and `android-install` received GO. Phone baseline was freshly inspected, and its APK pulled: it matched previously installed R's `6ad6e481…`. Candidate installed **once**, `adb install -r`, without uninstall, clearing storage, logout or account switch.

| Item | Result |
| --- | --- |
| Source | `16b5e43252dd23c8af4f1cc2e466d2314215798e` |
| APK SHA-256 | `0562f1918de0bed43ace1fc182ed4990691705b205b94f619607b51379429322` |
| Package/version | `com.rorasocial.app`, 1.0.0 / versionCode 2 |
| Signer SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Installed APK | Pulled after installation; hash equals built APK |
| Web assets | 160/160 APK public assets equal synced files; all dist-mobile files equal; loaded entry `index-NQALGmRe.js` |
| Before / final | 2026-10-20 00:46:12Z / 01:10:42Z |
| Account / drafts / actions / mutations | 30 / 15 / 0 / 0 before and after |
| Whole rows and storage | Exact equality, including push storage |
| Session / push cookies | Unchanged; XSRF cookie rotated during launch, recorded separately |
| Journal and working hashes | Both `5e762f3b2387ec260851e800f0a891045b10c68970b34859c5834c72b6e44dda` throughout |

The historical 16-versus-15 discrepancy predates the previous release install. This turn preserves all 15 actual drafts; it does not restore or delete owner data. iPhone remains on original R from #457, account28 31 drafts + 3 failed actions, journal `c88680ff…`, as reconciled by #460. The Android dev installation is **not** a replacement combined-R release receipt.

## Native Samsung observations

- **A1 PASS:** native focus/type `a` into the empty profile-share search. Screenshot shows the real Samsung keyboard, exactly three complete result rows and Send. Native cover 358px, visible bottom474, Send bottom464.811. A native swipe moves list scroll 0→109.156; sheet top24/bottom474 and outer body scroll331.022 stay fixed. Temporary query deleted; native Back restores height832.
- **A2 PASS:** native Saved Reader tile tap, then Share. Screenshot shows the share sheet above the Reader; hit-test confirms top sheet, centre inert and focus inside sheet. Native Back closes only the share; centre remains active. Same rule passes all seven renderer families in isolated checks; those other families were not separately exercised on this phone.
- **E1 observed:** native Saved ellipsis opens Report/Unsave without opening the centre or performing either action. Native centre has a 40×40 circular white X with zero icon-centre offset (thin border rasterizes to0.711 CSSpx on this device). Native open/close sequence captured in `centre-open-close.mp4`; intermediate resizing/reduced-motion assertions are isolated evidence, not a physical frame-time certification.
- **L1 partial:** permitted Samsung Notes UI path, with a temporary local note. Warm taps of `https://rorasocial.com/s/profile/rora`, `/s/verse-post/3449`, and `https://app.rorasocial.com/s/verse/303` directly foreground Rora, landing on `/profile/rora`, `/main/feed?sharedPost=3449` with the Reader loaded, and `/main/my-liblary/preview`. No chat send, join or share mutation. The custom `roratrial://link/s/profile/rora` remains plain text in Samsung Notes, so it was not tapped. Main `/s/post`, custom-scheme, cold and chat-app taps remain unverified and carried to the owner/coordinator. Prior App Links domain verification is carried from R; the rejected adb VIEW command was **not retried**.

The note was the only note created in the previously empty local Notes library; its own Delete→Move to Trash confirmation was used after testing. Temporary profile and launcher search text was cleared. Final phone is on HOME, no keyboard, exclusive lock released, no adb forward. Owned fixture browser and Vite process stopped. One helper null-target failure had left this execution's port9222 forward because phone.mjs calls process.exit inside its callback; source/process inspection established ownership, then that orphan was removed. Helper repair is outside this task; no shared tool was edited.

Screenshots, recordings, full row hashes and app artifacts remain local under `C:/rw/main-b4/output/main-b5-r2-fix-release/`. [Private evidence manifest](release-fix-evidence/private-evidence-manifest.json) records their hashes without publishing member content.

## Handoff and remaining delivery

**Coordinator: the owner explicitly requests iMac review/application of E1 extras on iPhone before the server's final checks.** Send this exact corrected candidate for bounded review of owner extras plus A1/A2. Carry the prior passing client/server/native evidence outside this delta. After review, the server assembles a new combined R and follows the website-only release proposal/deployment-verification path; both phones then install that exact R. No backend fix is requested. Independent review, iPhone verification, final release delivery, remaining L1 taps and owner acceptance are still pending.

VERSE-LANE FILES TOUCHED: none in this correction or owner-extras delta; Main wrapper and CSS only. Prior combined-R inventory is unchanged.
VERSE-LANE CONTACT: none; no Verse branches/worktrees/commits used; expected B5 R found on phone before install.
