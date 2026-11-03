# Release 2.2.5: shared sheet keyboard and GIF picker

Source checkpoint for android-fix-continue / android-mw1aun3h-0u5jc.a1. Base 61dc04c42a098d625fa2b13a251028c16fd04422 (#1870). The source is the commit containing this report. This is client-work, not a release or installed artifact.

## Scope and proposed states

- W-02: shared keyboard controller implemented across Main/Verse MobileBottomSheet, existing Main share and Settings consumers, and AestheticBottomSheet. Fixture-verified; physical keyboard, drag, Back and text-size coverage remains open on both phones. PS-3.17 stays in_progress.
- W-11: Main phone GIF picker now uses the same half-sheet as the Verse picker; keyboard height does not expand it. Search cancellation and stale-response handling are implemented and fixture-verified. Physical search/selection remains open; sending belongs to W-10, which is not fixed by this chunk.
- W-10: early server contract received and hash-verified only. No new route is called yet, and no backend source was merged. No new claim for PS-3.26 delivery behavior.
- W-15/W-16/W-17 source progress from #1870 carries unchanged; server predefined-image projection is still required. Remaining 2.2.5 fixes and W-18 last remain open.

## Evidence and implementation

The old useAnchoredSheetKeyboard kept a sheet at its original location and positioned the focused control as a detached fixed toolbar. The owner now requires the entire half-sheet to ride above the keyboard at its resting height. The hook delegates to anchoredSheetKeyboard.js, a single DOM controller that combines visualViewport coordinates with the native cover without double subtraction. It freezes the surface height, moves the whole surface with CSS translate, and scrolls only the nearest internal scroll owner to reveal the field. Page coordinates, body padding and input positioning stay unchanged. An expanded surface too tall for the available viewport is clamped, with its header and input reachable. The controller restores its styles and subscriptions when removed and does not follow another overlay's focused field.

MobileBottomSheet retains that controller through its exit. AestheticBottomSheet uses the same hook, preserving its own stack, focus isolation, runtime lock, drag and Verse colors. Its card now explicitly uses border-box sizing: the fixture caught padding extending a 504px visible-height clamp to525px and the card to416px on a384px viewport; the explicit box sizing fixes that overflow. Main/Verse skins remain separate.

GifPickerModal chooses the shared sheet on phones; desktop retains the existing dialog. The common sheet keeps a48px search field and controls, with a scrollable grid. Channel Hub no longer expands to80% merely because a keyboard opened. Obsolete detached-toolbar styling was removed. Cancelling increments the request generation immediately, including during debounce and close. A delayed response that ignores AbortController can no longer replace a newer search or populate a reopened picker. Provider errors remain visible in place and a subsequent search recovers. Selection still returns the existing giphy/providerId/type envelope.

The browser checks found an entry animation replay on keyboard hide during implementation; reset now restores that animation only at final cleanup. The full affected fixture checks passed after that correction.

## Verification

- I/C: Node10/10 across anchoredSheetKeyboard.test.mjs, nativeKeyboard.reader.test.mjs and verseKeyboardBack.test.mjs. Covers native/visual overlap, iOS visual offset, browser chrome and pinch zoom, contained reveal, and keyboard-versus-layer Back ownership.
- I/C: focused ESLint zero errors, one development-fixture Fast Refresh warning. git diff --check clean.
- I/C: actual React primitives and skins in isolated Chromium at384x832 with a synthetic visualViewport. Main comments, Reader, Showcase, Main GIF and Hub GIF retained their412px half-sheet height when the visible bottom moved to512: sheet top100, input visible, contents scroll, document scroll0 and unchanged background rectangle. Visual offset20 plus height492 gives the same bottom512. Keyboard hide restores original geometry; dismissal clears inert and controller styles.
- I/C: actual Settings modal and Aesthetic primitive clamp to382px/504px where necessary, keep fields visible, scroll internally and restore sizes/locks. Late query responses, close/reopen, failed search/recovery and selected provider identity pass. Details and screenshots are in evidence/release225-keyboard/.
- I: check_go allowed the dev fixture server and ordinary build. Final npm run build PASS after Aesthetic integration: CP isolation17, operations18/18, freeze9813/9813; Vite2996 modules; private-data-plane94 text assets,0 forbidden matches. Entry index-BjiscJ2Z.js. Ordinary artifact contains no fixtureKeyboard/fixturePending/synthetic-row/mutation-stub markers. No fixture artifact was installed.
- I: assertLegalArtifactIntegrity passes all357 source bindings; activationAllowed=false. No bound product file changed. Lockfile unchanged SHA2562105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e. Three Vercel deploymentEnabled=false guards retained. No exact-head CI claim for this progress source.

These synthetic viewport checks do not certify native IME timing, touch, drag, or hardware Back. No new independent review, phone installation or owner acceptance is claimed.

## Contract provenance and next work

Fetched server #1867 exact3d0a69c030c86122562a070e5a701f20eb2cbb75. walkthrough-2026-11-03.1 contract SHA256c06d126bc885a736ff6b6b03e4c94409e2146f3843fb96f2c5eb629814a185ee; fixtures SHA25699abdbf9f268ed18ab7d0ac13b07ac0d5f2d341b4840bc248971a899493864c0. Exact copies and six verified #1870 artifact hashes are in inputs.json. Contract status is CONTRACT_ONLY_IMPLEMENTATION_PENDING, not deployed.

Next pressing chunk is W-10 provider GIF admission/consumers, then W-21 binary send and W-23 Showcase full mode. Source trace: Main and Look Into direct-message sends already carry text plus the existing GIF envelope; Channel Hub reliable composer and Look Into channel bridge download GIF bytes into ordinary file staging. The new provider-GIF stage contract must replace that path. New comment /gif routes need explicit consumers; existing comment routes strip GIFs. Preserve status-first recovery and ordinary-upload/text moderation. Use only fixtures until the assembled release is granted.

W-06 exact www origin addition in shared native.js remains queued under the owner's explicit directive, preserving route/query rejection and rora_web. The iMac native d2c298e7 work is not merged here. All other walkthrough rows remain in the package; W-18 is last after all fixes. BOUND FILES FINAL: no for the package. Cumulative legal-binding-request.json updated; no intermediate refresh requested.

## Preservation and handoff

No A16 access this turn; last observed preservation is the #1870 receipt at61dc04c4, not a fresh observation. Installed R2.2.4/APKb86fd448 and account30 remain last-known only. No build/install on a phone, social action, upload, report, account/network/accessibility change or cleanup obligation was created. SWEEP-SOCIAL ledger delta: zero. Own localhost5187 fixture server and named Playwright session are closed before handoff. Pre-existing twelve untracked paths remain untouched.

MAIN UI TOUCHED: approved W-02 whole-sheet keyboard behavior for Main sheets/share/Settings; W-11 Main phone GIF picker uses the shared bottom sheet and preserves latest search results. Verse colors and authority unchanged.

Skills used: playwright for isolated real-browser fixture validation. No phone skill or physical evidence this turn.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-keyboard.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-keyboard/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
