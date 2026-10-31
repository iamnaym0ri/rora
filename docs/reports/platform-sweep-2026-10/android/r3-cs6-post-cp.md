# CS-6: post confirmations and Command Panel uploads

PLATFORM-SWEEP r3, task `android-fix-continue`, execution `android-mvw4n57h-x60eq`, causation `d052b436-a9df-45c9-83a5-32b70406fb00`. Base `41743f16be5e5bccb4a001eff28ce96d85b1414a` (#1506). The containing commit is CLIENT-WORK.

PS-SAFE-API-912 / PS-3.26 remains **in progress**. The post-confirmation and CP sender-copy subset is **fixed-unverified**, supported by source and isolated fixtures. Criterion: owner CS-6 item-2 decision, 31 October 2026, `cs6-send-2026-10-31.3`; ASVS 5.0.0 L2 and WCAG 2.2 AA verification baseline. Canonical 912 belongs to the coordinator register; Android's 23 finding rows are unchanged.

## Changes and boundaries

Post creates and edits now use ordinary author completion only when the server explicitly reports `in_review`, automated stage and checking admission. Human, missing-stage and contradictory projections retain the existing review notice. This shared outcome reaches Main, Aesthetic phone/desktop, Reader, Atlas and Discovery Loop consumers. Native Showcase applies the same predicate. Unknown status-first Showcase recovery remains unknown. No mutation, journal, retry or audience authorization changed.

Main's feed no longer offers an appeal for the explicit machine publication hold. Human holds, quarantine and removal retain their appeal path. Main's completion labels now describe the chosen audience instead of saying others can already see the post. Both an automatically held post and a released post use the same ordinary completion display. This change does not establish recipient delivery.

CP design upload receipts say the image was uploaded, without claiming the replacement is already live. Checking/review badges and explanatory paragraphs are removed. Refused replacements retain their generic outcome. The existing server-approved visual stays until the server supplies its replacement. Recovery no longer depends on the now-hidden label: it uses the same recognized wire states and changed pending-slot/live-URL comparison. An unchanged, unknown or absent slot does not settle the saved operation or discard its draft; nothing is automatically resent.

CP resource upload rows and accepted 202 notices contain no scanner state. Internal `pending_review` outcome identifiers remain for existing receipt/recovery consumers. Refused/withdrawn outcomes, partial placements and unconfirmed requests remain distinct. The UI does not promote a private pending object, invent a byte URL, change a permission, or treat a queued receipt as a cleared scan.

Product changes: `main/contracts/postAdmission.js`, `main/contracts/editOutcome.js`, `main/sections/FeedSection.jsx`, `main/composer/MainComposerOverlay.jsx`, `blocks/features/showcase/showcaseOperations.js`, `blocks/features/commandPanelDesignPending.js`, `blocks/features/commandPanelDesignSection.jsx`, `blocks/features/commandPanelResourcesSection.jsx`, and `commands/commandOutcome.js`, all under `rora-frontend/src/`.

## Evidence

- **P2/source:** Context read first; exact source fetched and all three #1506 artifact hashes verified. Contract fixture hash `f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c`. Post projection also traced to `backend-logic/tests/modMediaSafetyReadFilter.test.mjs` and `moderationArch/moderation/readFilter.js` at already-incorporated `42359007`. No new server merge or backend edit.
- **I/C:** 113 actual-component Chromium assertions at widths 412 and 1280. Real MainComposerOverlay, CP design and CP resources; synthetic account999 and generated solid-colour image only. Automatic/released completion, human/legacy hold, one multipart send, unrelated recovery preservation, ordinary CP state, current-image preservation, lost-receipt read-first settlement with no resend, and resource read errors/terminal outcomes. Successful run: zero page exceptions, external requests or real API requests. Two of four screenshots inspected. Desktop browser fixtures do not certify phone touch or keyboard behavior.
- **C:** 177/177 tests in ten focused files, including 12 new boundary/recovery cases. Existing edit/create, owned-post deletion, media-admission, CP outcome and recovery suites carry through the change. Eighteen-file ESLint and diff whitespace check pass.
- Two existing harness cases lacked current dependencies: `closePage` needed origin/listScroll/onExit; CommandSetupPage needed CommandRefreshButton. Harnesses now supply them, retaining the original assertions. Product bodies were unchanged from base; Setup SHA `9c5cf9f2c061d0aec5837ed9e965a3c885ca0854101274d1c5b66431170cd8ba`, closePage-body SHA `402e0aea7b7302dd5a0470f2b5742940c3a04da3e96e0c084e3de08da3c9ac81`.
- Browser setup corrections: the first script expected immediate composer closure rather than its existing Done screen, and blocked a local fixture CSRF fetch. The final fixture supplies CSRF locally and exercises the actual completion screen. Initial failed attempts are not counted as passing evidence. The inherited React key-spread development warning remains; there were no page exceptions in the final run.
- **Bindings:** 348/349 match. Only `rora-frontend/src/main/sections/FeedSection.jsx` changed among bound files. The cumulative request now has 14 entries, with this one pending required hash and 13 unchanged entries. No intermediate refresh requested. `activationAllowed=false`; all three Vercel deploy guards false. **BOUND FILES FINAL: no**.
- Relay `check_go(android-build)` allowed the local serve-only fixture. The ordinary build was not repeated while the known server CP freeze baseline correction is pending. No release artifact or guard bypass. Own browser closed, owned foreground Vite stopped, and no4242 listener remains.

Exact source/evidence hashes: `evidence/cs6-post-cp/verification.json`; reproducible collector: `evidence/cs6-post-cp/verify.py`.

## Remaining work

1. Post-author media fallback/removal consumers still need the next focused chunk: normal author presentation during automatic holds, neutral unavailable bytes while allowed, and human hold/removal behavior across Main/Verse renderers. This report closes confirmations/appeal notices only; it does not claim complete post-view coverage.
2. Terminal `failed` recovery for Look Into, Verse and Hub awaits the server's #1500 R4 correction, preserving independent text holds. Main recovery carries, subject to the returned delta.
3. Server returns ONE narrow source with R1-R4, CS-INC-FREEZE and restricted CS-GROOMING-VERSE-LOCAL mappings. Incorporate only that delta once, complete consumers and the final binding request, then run the guarded ordinary build and publish one client-source from review base `3eef61b3`. Do not merge42359007 again. No candidate with known red checks.
4. Independent review, physical parity and live verification remain. Scan-on-attach and rolling rescan remain deferred until after release2. No new owner action is needed for this chunk.

MAIN UI TOUCHED: approved CS-6 automatic post-check completion and feed appeal notice; chosen-audience wording without a recipient-delivery claim. SWEEP-SOCIAL ledger delta:0. Phone actions:0. No install, call, report, account mutation, migration apply, environment change, deployment or backend/native edit. Skills: Playwright CLI, isolated browser interactions and screenshot inspection. Twelve inherited untracked entries preserved.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at the containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-post-cp.md

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-post-cp/verification.json

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
