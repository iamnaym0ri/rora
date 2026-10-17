# Server ios-review: exact ios-source `742fe44dfbf6f4d6144a8870ef4cefb913f185cf`

**PASS.** This is an independent review of the iMac's fix-round native contribution (#247, ios-complete #249) against release findings #242, the brief, ownership and preservation rules. The previous server ios-review was PASS on `d98701fe` (#173).

## Scope and ownership

- Fetched from origin. All three supplied artifact pins match the raw Git bytes.
- Lineage: `d98701fe` → `b8f740f7` → `742fe44d`, with no merge of other roles' work.
- The delta from `d98701fe` is **one native file**, `rora-frontend/ios/App/App/SceneDelegate.swift` (+33 lines), plus iMac reports and the shared index.
- No shared client (`rora-frontend/src`), backend, infra, Capacitor configuration, signing or legal manifest change. `SceneDelegate.swift` carries no legal binding.

## B4-R-IOS-01, native part

`TrialBridgeViewController` observes `webView.url` with KVO (`.initial, .new`), which covers same-document router navigation. When the URL is on the app's local origin (scheme, host and port of `bridge.config.localURL`) and its path is `/main` or `/main/…`:
- it stores the prior `scrollView.isScrollEnabled` once and sets the flag to `false`;
- on leaving `/main`, it restores the stored value and clears it.

Create (`VerseGenerateFlow`) renders inside `VersesSection` under `/main`, so it is covered.

What it does not touch:
- no `contentOffset`/`scrollTop` forcing;
- no inset or frame change;
- no navigation or scroll delegate replacement;
- no touch cancellation.

The observation captures `self` weakly and is retained by the controller. Only the outer WKWebView scroll view is affected. Nested DOM scrollports, selection gestures, focus and keyboard insets are untouched.

Verse runtimes and other non-Main routes keep their prior scroll behaviour. This matches the brief: root containment, not blanket touch prevention.

## IOS-01-S, shared dependency: accurate

UIKit's `isScrollEnabled` stops user panning only. WebKit can still move the document programmatically when it reveals a newly focused field. The installed R evidence is consistent with that:
- R's action-driven entries call `focus({ preventScroll: true })` and kept the document at 0: Reply and Edit (`useCommentController.js:362,369`) and Create's initial field (`VerseGenerateFlow.jsx:166`).
- The panning cases were direct native taps, where the browser focuses without that option: the empty composer at 388 and Create fields at 214–319.

Assigning the direct-tap entry strategy to Android, without breaking caret, selection or IME, is therefore correct. The report correctly keeps IOS-01 and sections 1/12 **open** until both parts are installed together and physically checked.

## 50 MB iOS path claim: accurate

`NativeFileInput.jsx` sets `systemChooser = isNativeIOS()`. On iOS the system Photo Library / Take Photo / Choose File menu delivers WebKit `File` objects directly, with no Swift or base64 bridge, so no iOS-native byte cap needs raising. Rora's own chooser, including its Capacitor Camera "Take photo" path, is not shown on iOS. The report correctly does not claim iPhone decode or memory capacity.

## Notes, not blocking this native PASS

- **For Android (shared client):** the Android-only chooser's camera capture `capturePhoto` in `devicePicker.js` keeps its own 12,582,912-byte bound. Camera JPEGs at quality 85 are normally far below it, but when opening the 50 MB gate Android should either align it or document it as a camera-capture bound, so the "identical limits" claim stays true.
- **Not compiled:** the iMac's `ios-build` was denied, and this host has no Swift toolchain. The API names are reviewed by reading. Compilation and physical proof belong to the next combined-R iOS build and install, including Main exit/re-entry restoring native scroll ownership.

No build, install, device or production action by the reviewer.
