# Round 2.2.6: focused-post landing and entry evidence

Base: `992c462c260bd11be6af0f95eaddaef9e974eea8` (#2130), fetched from `android/platform-sweep-226`. The three supplied report/evidence/request hashes match. Source: the commit containing this report. Task `android-fix-continue`, execution `android-mw69r8f7-vifcz`, causation `909b17f2-d658-4e99-898d-f23c9bc2278a`. Owner UI base `4f7304b8084ba61b65ca4c234a328036cd9e31c6` and every coordinator UI commit remain ancestors.

## Implemented, with source and fixture evidence

**A-03 / PS-UX-WEB-472 / PS-UX-IOS-750: fixed-unverified.** `src/platform/useFocusLinkLanding.js` now measures the safe inset within the focused view's runtime and aligns each scroll owner using its viewport bounds. It no longer relies on a temporary scroll margin with `scrollIntoView`. It uses immediate scrolling even under inherited smooth-scroll CSS. Existing overlay/editor deferral, user-scroll cancellation, destination cancellation and one-shot landing remain. No layout, recipe styling, focus ownership or authority changed.

The new browser fixture uses actual generic VerseNav/PostFocus at widths360/390/414, cold, profile-origin warm and nested item routes. It supplies a47px inset only on the runtime, leaves the document-root variable empty, and displaces the scrollport by74px. Against the exact preceding source, focus lands at-27px and Close at-17px at390/414, matching the shape of the iMac's recorded-26.5/-16.5 symptom. The corrected source lands at47px with Close at57px (69px at360),48px tall and hit-testable. This is a browser regression for the observed geometry, not a new native observation or a claim about the precise WebKit cause. `focus414.png` was visually inspected.

**A-04 / PS-FUNC-WEB-473: fixed-unverified.** In `src/verseNav.jsx`, query consumption now waits for the current router identity and confirms that the live route-state ref still owns the matching focus. Previously a new navigation without state rendered with the preceding focus for one effect cycle; cleanup consumed its new query before identity/focus could be restored. Three repeated navigations per entry, with and without carried state, now retain focus. A different post replaces it; internal Back closes focus in the same Verse. The existing entry authority and post read endpoints are unchanged.

**A-05: corrected evidence script.** `evidence/release225-entry/browser.cjs` checks `.vej-art svg.vej-star`. Its old expectations also predated the canonical resolver recipe contract and the owner's7Nov loader: resolved recipe metadata now wins, the unknown title is visually blank (a non-breaking space reserves its line), and a complete known-ID hint avoids the optional identity read. The fixture supplies canonical `recipeKey` and a complete known-ID font hint, and checks trimmed blank titles. No product change was needed for those stale assertions. The17 loader scenarios pass, including refusal, retry, abort, route replacement and late-response guards.

## iMac findings carried by source identity

iMac#2129 (`2578550de1b7d0d23561d3fc1eb63a6fcbf629f6`) reviewed shared client4f before Android992c was published. Both new findings are already corrected by992c; this chunk adds explicit callback regression coverage and maps them to Android's existing records:

- **PS-UX-WEB-754 → PS-FUNC-ANDROID-479, fixed-unverified:** initial SDK microphone errors and unmute errors use `callCaptureMessage`. Tests execute the real `connectRoom` and `toggleMic` callbacks with denied/restricted/busy responses; private provider text never reaches the message.
- **PS-FUNC-WEB-755 → PS-FUNC-ANDROID-478, fixed-unverified:** the obsolete CallProvider audio effect was removed. `useLiveKitRoom` owns audio routing; its effect cleanup calls `disconnectRoom`, which releases the media lifetime and calls `setCallAudioActive(false)`, including repeated cleanup without a connected room. The real teardown callback is tested; React unmount wiring is source evidence, not a new phone test.

A-02 signatures remain `RoraDevice.setIncomingRing({active:boolean,maxMs:number})` and `RoraDevice.setCallAudio({active:boolean})`. iOS `{ringing}` / `{route}` responses are compatible; absent/UNIMPLEMENTED methods are no-ops. No iOS source was edited or merged. Carry iMac's stated limitation: current iOS haptic implementation does not prove Silent/Focus suppression. Owner release checks remain necessary.

## Verification and limits

- **45/45 Node tests:** real call callbacks, native link parsing/delivery, entry identity/presentation/lifecycle and Overview seams. `evidence/release226-navigation/node.txt`.
- **48/48 new Chromium assertions:** nine safe-header cases,27 repeated navigations, nine internal Back exits, target replacement, no unexpected writes and no page errors/external requests. Exact992c negative control has27 expected failures: nine unsafe headers and18 repeated-link losses;12 positive controls pass. Missing focus prevents nine Back checks on that baseline. `focus-current.json` and `focus-before.json`.
- **59 existing landing cases covered:** six actual focus-view types × three widths × cold/warm/nested, plus five overlay/editor/user-scroll/route-exit controls.58 passed in the initial run; the Aesthetic nested390 case was interrupted while the fixture config restart occurred. That exact case passed on an isolated rerun with unchanged assertions. The initial failure and rerun are retained, not reported as a clean first run.
- **17/17 loader scenarios:** `entry.json`; no live writes, page errors or external requests. Synthetic identities and mocked HTTP only.
- **Lint:**0 errors, three pre-existing VerseNav hook warnings; exact992c comparison has the same messages. No suppression or guard change.
- A current-CLI WebKit launch lacked its expected binary; an attempt to use the older local binary produced no completed test result and was closed. No WebKit or physical-iOS pass is claimed.
- No build, APK, install, phone access, account/network change, social action, production action, migration, environment change or email. Existing native/JVM/device-fixture evidence at992c carries; it was not rerun.

## Remaining delivery work

The legal artifact check reports exactly one mismatch, `rora-frontend/src/verseNav.jsx`;356/357 bindings remain equal. The cumulative `legal-binding-request.json` records the new required LF hash and the unbound landing-helper hash. `activationAllowed=false`; no legal file was edited. **BOUND FILES FINAL: yes for A-01–A-05**, subject to an explicit narrow delta required by reviewed server contracts/legal text. No intermediate fold requested.

No reviewed2.2.6 server-source was available in this dispatch. Next: A-06 incorporate each reviewed server-source once and send the cumulative contract-request; then A-07 full unit/browser/lint, ordinary `build:mobile` with Command Panel, `assembleDebug`, and every required hosted job green on the exact client-source. This intermediate client-work uses `[skip ci]`. The final client-source does not. The owner tests both phones after the release installs;750/473/754/755 remain fixed-unverified until their required review/release evidence exists. No serious finding was deferred.

MAIN UI TOUCHED: approved Main-to-Verse linked-post landing/Close behavior only; no Main page visual edit. The owner-approved call UI stays as published at992c. SWEEP-SOCIAL ledger delta:0. Skills used: Playwright (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`); no phone skill or subagents. Inherited24 dirty/untracked entries preserved; only explicit chunk files staged.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release226-navigation.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release226-navigation/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
