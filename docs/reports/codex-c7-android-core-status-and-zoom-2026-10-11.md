# C7 Android — core testing status and app zoom policy

## Answer to the owner

**No: the important testing is not all finished, even with TalkBack and enlarged text excluded.** Core messaging/media, several recovery cases, reconnect, normal inbox use and available inline Edit/Cancel paths have concrete passes. The remaining functional checks below must stay open. A pass is carried at its recorded scope and source; this report does not restart a measured window.

| Functional area | Current evidence | What remains |
| --- | --- | --- |
| Installation, account/session and actual drafts | PASS on pr-14/R4 installation and subsequent clean boundary | No fresh pending-operation migration claim: none existed |
| Incoming photo/video notification, one tap, correct thread and media | CLOSED: photo312 and video323/event1928; video playback/seek PASS | Do not replay; banner/sound/vibration were not separately certified |
| Send ownership, text while media checks, no duplicate accepted copies | PASS in scoped R2 cases319–322 | Carry by unchanged logic; no new measured send requested |
| Strict preparation/attempt persistence, same-ID recovery/reselection, lost response | PASS for exercised instrumented R2 boundaries | Post-dispatch interruption and some deletion/timeout boundaries remain physical gaps; isolated checks do not replace phone evidence |
| Failed/repeated cancellation/removal feedback | PASS for real local abort after server cancellation, truthful retry feedback and no replay | Exact acknowledged-deletion-to-stop timing, late completion and other state variants are not all physically closed; account boundary cases belong to C7-S |
| Cold offline startup and transient reconnect | PASS within R2 recorded scope | Carry unchanged runtime proof; the R4 setup retries do not add a new broad startup pass |
| Automatic latest scrolling, Jump/Back and late media after repair | Source review/tests PASS; physical acceptance OPEN | Check corrected latest-on-open/arrival, manual return to bottom, late growth, older-reader takeover and immediate Jump/Back stability on the agreed build; both motion paths remain relevant |
| Normal inbox filters, list/section swipes and available row readability | PASS on R4 with owner | Latest header/one-row polish is source-only; real record Mark Read/Dismiss/Accept/Decline activation and representative invitation coverage remain open |
| Main DM and legacy Look Into Edit/Cancel visibility | PASS on R4 with owner and unchanged content | Native Look Into renderer lacks a fixture; this window did not exercise Save. Keyboard-open starting paths close/reopen the IME through the menu, not continuous IME proof |
| Camera/picker | NOT_RUN physically | Permission/cancel/capture/return/selection, preserving drafts; source confirms local preparation until explicit send |
| Export to an actual destination and reopen | PARTIAL | Download/share preparation PASS; destination persistence/open NOT_RUN. The A16 had no local save target and Photos required an unconfigured external account; no export upload occurred |
| Counterpart call | NOT_RUN in the remaining C7 queue | Explicit owner-relayed iPhone counterpart cue and both available devices |
| Server-led account/session/moderation cases A4/A8/A9 | RESERVED / NOT_RUN by Android | Coordinator/server-led C7-S; no independent account changes or privileged actions |

TalkBack and enlarged-text acceptance are deferred per the owner's priority, not included as blockers in the core list above. They are not reclassified as passing. The coordinator can prioritize the remaining cases against the actual beta feature scope; “all important testing passed” would be inaccurate today.

Evidence sources: [R2 physical ledger](codex-c7-android-r2-window-2026-10-09.md), [independent export/camera disposition](codex-c7-android-independent-r2-2026-10-10.md), [R4 installation](codex-c7-android-install-r4-2026-10-10.md), [R4 owner pass and header polish](codex-c7-android-r4-pass1-and-header-polish-2026-10-11.md). Historical pause/dependency statements in older reports remain history; this report reconciles their results with the later R4 work.

## Zoom change — published successor, not installed

The owner requested disabling zoom inside the app. Implemented on `android/c7-inbox-header-row`:

- Final proposed C: `233e00c47cd90f2b9936176c47b56907a5d6ef57`.
- Frontend tree: `1b3396484a3ed399fc8a663796d5d90e06a1df57`.
- Supersedes proposal `2844af36be5f39931c4ae00f0ea473a16e1b0c7f` for the next exact-source review; all its header/Look Into corrections are retained unchanged.
- Additional delta: `rora-frontend/capacitor.config.ts` explicitly sets `zoomEnabled:false`; `rora-frontend/vite.mobile.config.mjs` adds `minimum-scale=1.0, maximum-scale=1.0, user-scalable=no` to the bundled app's viewport while preserving `viewport-fit=cover`.
- Shared Android/iOS packaging policy. No Swift/Java, DOM event interception, scrolling hook, native keyboard handler, storage, backend or website source change. The website's original viewport remains unchanged; phone system text/magnification settings are not changed.

Capacitor already defaults native zoom to false. The explicit configuration records the policy; the app-only viewport lock is the additional behavior. This is supported by both the installed dependency source and [Capacitor's configuration documentation](https://capacitorjs.com/docs/config). Locally, Android's bridge disables built-in zoom for false; iOS registers its scroll delegate and disables pinch when zoom begins. Those are source observations, not a claim to have retested either installed binary.

## Verification and limits

`zoom-policy-20261011/verification.json` exercises the actual Capacitor configuration loader and actual mobile Vite HTML transform without building/installing an APK or contacting production. A disposable mobile Chromium document uses the resulting viewport. Raw two-contact CDP input zooms the unrestricted website control from1 to1.7891; the bundled viewport remains1. Double-tap also remains1. A normal button tap activates and a one-finger vertical swipe scrolls235px. The source website HTML remains byte-identical.

The initial synthetic pinch helper did not zoom even the unrestricted control, so that capture is explicitly invalid as gesture proof. A second attempt established the raw pinch result but its synthetic scroll helper did not move the document. Replacing both synthetic helpers with raw touch sequences produced the final valid comparison. Their scripts/dispositions are retained; no app defect is inferred from those harness limitations.

This is a **browser model and packaging/configuration PASS**, not physical Android or WKWebView certification. No broad baseline suite was repeated. Previous header checks carry because their runtime/test files are byte-identical to2844af36. Native review/install acceptance remains tied to a later coordinated combined candidate. Small affected check: pinch/double-tap on Main/inbox/editor, normal scrolling/swiping/button activation, and keyboard focus without unwanted page scaling on both installed platforms. No send is necessary for this check.

## Current installed identity and cleanup

Android remains **pr-14/R4**, account30:

- R `f68cfcbfa0cc1cd392928c4f02184bbca8de5451`.
- Installed C `41d97a3a574d97d79fa651478e250cd389ee4be3`.
- Combined frontend `6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f`.
- APK `174878807df74f495d36c5c7982cedd112921b2ec91b7b04e4402fd6fb206000`.
- Signer `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`.

No phone access occurred in this source-only task. The last physical boundary remains the published R4 cleanup: account/session/drafts retained, zero actions, no editor/attachment/instrumentation/forward, original settings restored and Home parked. No native/server collector, measured send, upload, new fixture, account change, build/install, deployment, production environment change or Fable integration occurred. Disposable browser contexts closed after verification. Historical operations0947aa67/20dcb1ce were not replayed.

The previous physical receipt stays unchanged. Latest proposal: `docs/mobile/product-readiness/c7-2026-10-08/android-ui-polish-source.json`; core status: `android-core-status.json`. Prior2844af36 proposal receipt is archived. Evidence: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/zoom-policy-20261011/`.
