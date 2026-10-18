# MAIN-B5 iMac unit 1 — native share and link scaffolding

Native implementation commit: [`22aff13bda4c04c6ab44bb073c82d0f8015dd77e`](https://github.com/iamnaym0ri/rora/commit/22aff13bda4c04c6ab44bb073c82d0f8015dd77e), on `ios/main-batch5`, branched directly from `ce477fc694f2805db541b2a8eec67dae869cd584`.

The share bridge is consumable by Android and ready for server review. This is **ios-source**, not ios-complete, an install receipt, or batch completion. [JS contract, server inputs and direct-landing plan](native-share-contract.md).

## Baseline and preservation

- Managed checkout was clean on local B4 `42b1dd56`. Fetched origin and created the B5 branch from the required baseline; left B4's two local commits and the previous build worktrees alone.
- Read the B4 final report and exact R3 iPhone receipt at `origin/ios/main-batch4` `46501459d`. The receipt pins archive SHA256 `284457496b67aece721c403a4f2d2fa0946a569a5c532a6e5b25684555390110`.
- Fresh CoreDevice read at 23:36:52Z: `com.rorasocial.app`, version 1.0.0 (1), installed container **`85A64914-E123-4587-9424-39031C99C923`**, exactly matching that R3 install. This establishes no intervening replacement visible in the installed-app inventory; the native binary/archive was not freshly pulled.
- **Fresh session/drafts not inspected.** CoreDevice is connected through the network, but USB Web Inspector returned `NoDeviceConnectedError` and WDA was unreachable. The idempotent WDA start launched nothing (`started: {}`); no daemon was restarted. Device lock released. Account 28 and 25 drafts are carried from the R3 receipt, not claimed as a fresh observation.
- No navigation, tap, keyboard input, app launch, clipboard write, social action, installation, logout, storage clear or production change. No iPhone capture was made. [Machine-readable baseline](unit-1/baseline.json).
- Read standing availability #318: development and final in-place installs are allowed after fresh readiness/preservation. No install attempted while that inspection was unavailable.

## Changes and requirement state

| Requirement | Result in this source | Still required |
| --- | --- | --- |
| B5-09.13 | `RoraShare.share` opens a native URL share sheet, with cancellation/completion/error outcomes and a presentation guard. | Shared-client wiring; independent review; actual sheet/cancel observation. |
| B5-09.14 | `copyLink` and `openApp`; fixed app candidates, all five query schemes, encoded X composer, HTTPS fallback. Copy → toast → open sequencing is documented for Android. | Shared-client sequence and toasts; actual installed/absent-app observations. |
| B5-09.16 | Audited and retained existing Associated Domains and cold/warm native forwarding; exact server inputs listed. | Server origin/routes/AASA, operator hosting, final entitlement alignment and physical association proof. |
| B5-09.17 | B5-IOS-LINK-01 and direct landing plan supplied to Android. | Client routing/reveal correction and frame-by-frame cold/warm evidence. |
| B5-10.1 | Same API accepts canonical profile URLs. | Shared profile overlay and server contract; installed observation. |
| B5-04.1 / B5-04.4 | B4 outer-scroll hold preserved byte-for-byte. Source feasibility guidance below. | Page-zoom policy integration and physical two-finger verification. |
| B5-R.1 | This source is ready for server's exact-commit review. | No independent review pass claimed. |
| B5-R.4 | Read-only R3 installed container baseline obtained. | Fresh account/draft/session evidence and final combined-R delivery. |
| B5-R.5 / B5-R.6 | Preservation/coexistence boundaries followed; baseline-only ancestry. | Continued compliance through later development and release. |

The new files are `RoraSharePolicy.swift`, `RoraSharePlugin.swift` and isolated Foundation fixtures. Xcode includes the two runtime files. `SceneDelegate.swift` changes by **one plugin-registration line only**; its scroll KVO, keyboard insets, focus, launch cover, text scaling and OAuth remain identical. Info.plist adds only the five query schemes. No backend, shared React, Android or Verse implementation was changed.

## Source feasibility findings for unit 2

**B5-IOS-ZOOM-01:** The KVO hold resets the native WKWebView outer `contentOffset` to its rest origin only on local `/main` routes. It does not manipulate DOM transforms, inner overflow scrollports or video state. A media-specific CSS transform implementation should therefore keep this hold intact and scale/pan the media itself, with a fixed dim layer and a pinch-centroid transform. This is a source inference, **not** a device pass. Do not implement media zoom by changing WKWebView's outer content offset or native zoom scale; that is the source of the B4 top-left concern.

Several inherited shared CSS selectors explicitly include `pinch-zoom` (`main.css` examples around lines 14464, 24822, 31133, 31354). The current native policy disables outer scrolling, not its pinch recognizer. B5-04.1 needs a deliberate page-zoom check while the shared media gesture gets its own pinch behavior. Pointer/touch cancellation, single-finger scrolling, accidental tap/like suppression, preserving video playback, and returning the same media to its original geometry all need real input. No assertion that these CSS selectors alone reproduce unwanted page zoom is made.

**B5-IOS-KEYBOARD-01:** For Profile comments (B5-15.7), keep the outer origin held. Reveal the input using the containing Profile DOM scrollport and the existing visual-viewport/keyboard inset mechanism, preserving the requested small gap. B4 already proves that keyboard insets and inner DOM reveal can work with the hold, but Profile placement on B5 still needs physical keyboard evidence. No iOS-only keyboard adjustment is justified by the evidence gathered in this turn.

Unit 2 will cover zoom/images/videos, attachment reorder, Create swipe back, Profile focus and relevant animation checks when the shared implementation and touch connection are available. There is no need to consume the one owner-gesture wake for routine taps; USB reconnection is a device-tool prerequisite if the same condition persists.

## Verification

Build gate `check_go("ios-build")` returned `go: true` before compiler work.

- Swift Foundation fixture executable: **37 checks pass**, covering unsafe origins/schemes/credentials/ports/control bytes, oversized URLs, post/profile links, target allowlist, TikTok variants, and nested X query encoding including `+`, `&`, `=` and `%`. [Output](unit-1/policy-tests.txt).
- Real iOS SDK `swiftc -typecheck`, target `arm64-apple-ios15.0`, across every App Swift file plus shared notification sources: **exit 0**. Used the existing B4 Capacitor 8.5.2 compiled framework read-only. This is a compiler check, **not a full Xcode app build, signed artifact or device test**. [Compiler output](unit-1/ios-typecheck.txt) is empty on success.
- `plutil -lint`: Xcode project, Info.plist and App.entitlements pass. Query scheme declarations match every native candidate. `git diff --check` passes.
- Programmatically removed only the added registration line and compared `SceneDelegate.swift` to baseline: byte-identical.
- `scripts/checkLegalRelease.mjs`: only the four inherited readiness issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`); no source mismatch. None of the touched paths is a source binding; `activationAllowed=false` unchanged.
- [Structured verification](unit-1/verification.json). No iPhone bridge invocation, clipboard change, external app launch or actual share occurred.

## Unresolved and handoff

Android: integrate the native API for post/profile external sharing; implement B5-IOS-LINK-01 using existing auth/legal/modal mechanisms. Server: independently review this exact ios-source and supply the five link-contract inputs. The domain/AASA deployment and final association proof stay open. The USB/touch limitation prevents physical evidence in this unit; it does not prevent consuming the source.

Implemented, independently reviewed, installed/observed and owner accepted are separate states. Only the native source and the checks above are complete. No owner acceptance claimed.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. No Verse branch/worktree was used or built; installed Rora container matches the B4 R3 receipt. Existing B4 dependency artifacts were read only for native compilation/Capacitor behavior.
