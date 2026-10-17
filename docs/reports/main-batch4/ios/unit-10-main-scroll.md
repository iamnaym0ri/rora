# MAIN-B4 iOS unit 10 — native root containment and focus-entry dependency

Task `imac-fix-release`, execution `imac-mvbygv9g-j45be`, responding to release findings #242 on combined R `2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49`. Native parent `b8f740f730c9faab530022020c72885cf1cb57c2`. Publication commit is pinned by the relay handoff.

## Result and scope

**Partially implemented B4-R-IOS-01:** `SceneDelegate.swift` now disables the outer WKWebView scroll view while its actual URL is on the configured local origin at `/main` or a child route. It captures the previous scroll-enabled value once and restores it on leaving Main. The URL observation is controller-owned with a weak closure; its lifetime ends with the controller. Existing Capacitor delegates, keyboard inset policy, native settings and signing remain intact. No contentOffset/scrollTop writes, recurring reset, injected touch cancellation or cosmetic cover were added.

**This native flag alone does not fix automatic initial focus scrolling.** Android must consume the shared focus-entry finding below. Overall IOS-01 and sections 1/12 remain open until both components are installed together and physically checked. The native part is ready for independent review; no further native source change is currently proposed.

## Why the correction has two parts

The [installed R observations](release-2ccb0ec0-resume.md) distinguish direct empty-composer focus (Reader303/work3452: document offset388) from Edit and sampled Reply (offset0). Create address/multiline focus still pans214–319. These are prior actual iPhone observations, not new device evidence this turn.

R's Capacitor8.5.2 defaults `scrollingEnabled` to true; `CAPBridgeViewController.prepareWebView` assigns it to the outer scroll view. CSS root overflow containment and `contentInset: never` therefore leave the native scroll view enabled. The new policy scopes this native restriction to Main rather than changing all Verse/website scrolling.

Primary-source inspection explains the remaining distinction. WebKit's selection-reveal and scroll-to-rect paths check `isScrollEnabled`, but `_zoomToFocusRect` calls its zoom/scroll helper with `honorScrollability:NO`. Separately, `_zoomToRevealFocusedElement` exits when the focused-element information has `preventScroll`. This supports a focus-path explanation; it is not proof that the inspected upstream revision is byte-identical to iOS27.0's private WebKit binary. Sources: [WKWebViewIOS.mm](https://github.com/WebKit/WebKit/blob/0e521b183ed437235361ed67a459abe6d72cd393/Source/WebKit/UIProcess/API/ios/WKWebViewIOS.mm#L1735), [focus invocation](https://github.com/WebKit/WebKit/blob/0e521b183ed437235361ed67a459abe6d72cd393/Source/WebKit/UIProcess/API/ios/WKWebViewIOS.mm#L1936), [preventScroll check](https://github.com/WebKit/WebKit/blob/0e521b183ed437235361ed67a459abe6d72cd393/Source/WebKit/UIProcess/ios/WKContentViewInteraction.mm#L2984). Pinned raw-source hashes are in the verification receipt; no upstream source was copied into the repository.

WebKit keeps the client's scroll-enabled flag separate from its internal flag, combining the two rather than overwriting the client's choice. The outer scroll restriction does not remove DOM input handlers or selection recognizers, but inner scrolling and selection still require device regression checks. [WKScrollView.mm](https://github.com/WebKit/WebKit/blob/0e521b183ed437235361ed67a459abe6d72cd393/Source/WebKit/UIProcess/ios/WKScrollView.mm#L488). The observed WKWebView URL is a public KVO-compliant property. [Apple URL documentation](https://developer.apple.com/documentation/webkit/wkwebview/url).

## Shared finding for Android — B4-R-IOS-01-S

Exact R source:

- `src/components/discussion/useCommentController.js:362,369`: Reply/Edit call `input.current.focus({preventScroll:true})`. This matches the passing installed entry paths.
- `src/main/feed/MainCommentsSheet.jsx:82`: `CommentsComposer` textarea has no corresponding handling for direct native focus entry.
- `src/pages/VerseGenerateFlow.jsx:166,617,634,701`: initial focus requests prevention, but subsequent native taps into name/address/description are ordinary browser focus transitions. `useFormFieldReveal` already owns the legitimate inner-form reveal.

Implement a bounded iOS/Main editable-entry strategy that establishes `preventScroll` before WebKit's default focus/reveal, including initial direct composer focus and switching Create fields with the keyboard open. Calling `focus` after the same field is already focused is not an adequate correction. Preserve trusted keyboard opening, caret placement, selection/long press, IME and the existing inner-form reveal. Do not cancel every touch, repeatedly reset offsets or change Android's correct behavior. Check ordinary/reply/edit entry paths and nested Profile comments; existing Edit/Reply handling must remain intact. Shared files are unchanged in this iOS publication.

## Section 8 native readiness

Reviewed exact R `NativeFileInput.jsx`, attachment rules/release gate, Main/native staged actions and `messageNormalize.js` preview lifecycle. iOS uses WebKit's system file input, preserving `multiple` and browser `File` objects; it does not pass these selections through the Android chooser or a Swift/base64 bridge. No separate iOS-native byte cap needs raising. Cancel does not replace the parent selection. Existing account-generation checks and HEIC rejection remain.

The released client limit is exactly **50,000,000 bytes/file**, chat/native count3 (150,000,000 selected bytes), Hub count1. Per-file request allowance is51,048,576 bytes; upload timeout240s and safe-read timeout30s. R's production gate remains false. Main/native preparation validates all sources before reading bytes, then hashes sequentially; each hash uses a full-file ArrayBuffer. File previews use object URLs and cleanup revokes them. This avoids a new base64/native copy path but does **not** prove peak memory or decoder capacity on iPhone. WebCrypto, WebKit and image/video decoding may retain additional buffers.

The prior installed two-file JPEG/MOV picker, cancellation-preservation and local-play evidence carries from the linked release receipt. The initial black MOV frame remains Android's IOS-02 finding. No new local picker or phone observation occurred here.

Independent local checks:

- Existing exact-R attachment rules/Main/native actions suites: **42/42 PASS**. All HTTP transports are isolated fixtures. Initial invocation failed to resolve a combined filename argument before tests ran; the original output and successful rerun are both retained.
- Actual local Node `File` with50,000,000 synthetic bytes: released acceptance and SHA-256 description pass;50,000,001 refused without reading its arrayBuffer; Hub PDF-shaped declared type accepted at N, count3/1 retained and production gate remains false. No upload or decode occurred. This is a source boundary/hash check, not media validity or iPhone memory evidence.
- Swift frontend parse and whitespace check pass. SceneDelegate has no entry in the current legal source bindings; the manifest is unchanged and activation remains false.

## Verification limits and next delivery

`check_go("ios-build")` returned **denied** because `imac-fix-release.allowed_side_effects` is empty. No binary build, type-check/link, install, device action or production action followed; only source parsing and isolated tests ran. The denial holds build verification for the authorized next combined-R release task, not a request for wider permission.

Server: review the native delta and retain its shared dependency. Android: implement IOS-01-S alongside IOS-02/03 and the gated50MB follow-up, then publish the exact candidate. The native contribution can be declared complete in the subsequent relay task; source review must not certify the combined behavior early.

At the next combined install, verify actual touch/keyboard: native empty composer with document0; half/full Edit boundary; lower-left Reply swipes; background/focus isolation; empty caret; middle/range selection and IME; internal comments/form scrolling; keyboard Done/close/reopen; Create first/lower/multiline field transitions; Main exit/reentry restoring native scroll ownership. For50MB, inspect safe local selection/preview/cancel/removal at and above N and a multi-file selection without sending, plus memory responsiveness. Provider/worker/Cloudflare capacity remains server/operator evidence. Existing drafts/pending operations and phone availability terms still govern installation.

Evidence: [verification](unit-10-main-scroll/verification.json), [42-test output](unit-10-main-scroll/attachment-tests-rerun.txt), [initial invocation failure](unit-10-main-scroll/attachment-tests.txt), [large-file local result](unit-10-main-scroll/large-file-check.txt). No owner acceptance is claimed.
