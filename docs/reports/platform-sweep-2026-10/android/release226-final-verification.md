# Round 2.2.6 client verification

Execution: android-fix-continue / android-mw6hcdyj-oqog4. Input: client-work #2173, ab7d8c46e739ed93d9c5dc60c75b8a4d8d93ac97. The full browser run and owner-a5 reconciliation are complete. Candidate f1243f8ef4991109ee9fc2d772e5ca292f3db24a was pushed without [skip ci]. Its hosted Security Node gate is red, so client-source is NOT published. This following documentation checkpoint requests the server-owned correction. Browser failures are disclosed below, not counted as passes.

## Source and preservation

The reviewed server b6efd66366ff46a530fce2b16cbb3d2073958bab was already merged in ab7. No new backend, admin, contract, legal-binding or iOS edits were made. The owner UI base 4f7304b8084ba61b65ca4c234a328036cd9e31c6 remains an ancestor. Inherited dirty files were preserved.

No phone access, installation, real call or media capture, social action, production write, deploy, production environment change or user email occurred. Social-ledger delta: zero. Account 30, account 28 and the named preserved records were not touched. The Android artifact below is development-signed and was not installed.

## Verification already completed

- Unit: 308 tracked frontend Node test files; 2,770 passed, four existing platform skips, zero failures. Raw chunks, file inventory and totals are in `evidence/release226-final/node-*`.
- Lint: 1,928 JavaScript files, zero errors and 137 warnings, including the final reconciliation helpers and Router fixture entries.
- Legal: 357 bindings match; `activationAllowed=false`. No bound file changed in this execution.
- Guarded ordinary `build:mobile`: Command Panel isolation 17, operations 18, freeze 9,813 checks; private-plane output check passed. No guard was changed.
- Guarded Android copy, `assembleDebug` and `testDebugUnitTest`: 298 tasks, eight JVM tests passed. APK SHA-256 `60d1e243bc7416a95d304e8d439dd798da067a59603f657180a87b4829b80bba`; 25,117,029 bytes; all 152 packaged web files match `dist-mobile`. The hash was rechecked after the fixture edits. No production build input changed after these checks, so those build results carry. This is a development artifact, not a release artifact or installation receipt.

## Browser execution and isolation

The complete default Chromium collection contains 3,261 cases in 190 files. Execution runs in an isolated `git archive` copy inside this managed worktree because historical tests write screenshots and reports beside their source. The copy contains only tracked inputs and explicit test-runner additions, with dependency junctions. Product files initially matched ab7; working-tree CRLF differences were recorded separately. Subsequent fixture-only corrections are listed below and copied explicitly to the archive.

The task-owned Vite servers have no API proxy: port 4173 serves ordinary app fixtures and 4175 serves the existing focus fixture through its owning `focusParity.vite.mjs` configuration. Chromium uses a local HTTP/CONNECT proxy that forwards only to those ports and denies every other destination. External and alternate-loopback negative controls returned 403; the alternate-loopback canary received zero requests. Denied font requests are environmental limits, not evidence of production access. No real API or social action occurred.

The six-worker run preserves assertions and retries. A module warm-up precedes test deadlines; trace recording is off to avoid recording the entire development module graph thousands of times. Two earlier startup/concurrency attempts were discarded. The default collection includes cases that require separate fixture or phone configurations: their owning focus server, twenty-second focus timeout, and Channel Hub/Showcase/Aesthetic keyboard mobile capabilities are now assigned explicitly. No test is removed from the collection.

At that configuration transition, 1,236 cases had executed; 86 were selected for repetition under the correct suite configuration or corrected mocks. The 1,150 retained cases include eleven explicitly corrected reruns. The resumed collection contains exactly 2,111 remaining cases, preserving the 3,261-case total. `suite-mapping-transition.json` records every repeated case. Collection, partial execution and retries are never added together as extra passing cases.

The full run finished with 3,261 unique records: 2,348 passed, 592 failed, 305 timed out, and 16 were skipped after earlier serial-suite failures. Thus 3,245 cases were attempted. A later snapshot-path correction preserved 1,237 completed cases and executed the remaining 2,024; both transition files preserve the provenance. These are initial results, not the final disposition. The original 897 failures/timeouts were selected for candidate and baseline comparison. The owner narrowed reconciliation in attempt a5 after preserving 149 candidate rows and 126 baseline rows. One three-worker baseline run executed 60 remaining cases across 17 named touched-area specs, plus the fastest original candidate failure from each of 96 other specs with no baseline record. Touched-area cases are classified individually, including one final baseline timeout retry. Other red representatives establish a named spec-level inherited-failure inference; passing representatives require expansion on both sources. No full suite is restarted. The final inventory distinguishes sampled inferences from per-case reproduction. The completed phase records are copied into this report's evidence folder; original archives remain preserved under `rora-frontend/.cache/`.

The owner-a5 reconciliation of all 897 original failed/timed-out cases is complete: 7 recovered on the candidate, 2 fixture timing defects repaired and verified on both sources with failing negative controls, 275 reproduced as baseline failures, and 613 classified by the owner-approved red representative of their spec. Zero candidate-only or unresolved cases remain under that protocol. This is not an all-green browser suite: inherited failures and the 16 original serial skips remain explicit.

The preserved interrupted runs contain 149 candidate and 126 baseline rows. Follow-up execution contains 156 sampled baseline cases, 2 expanded baseline cases, 13 one-time baseline timeout retries, and 6 remaining candidate confirmations. Each phase validates its exact selection and prohibits duplicate cases. The complete per-spec counts and observed assertion/wait causes are in [browser-spec-inventory.md](evidence/release226-final/browser-spec-inventory.md); raw errors and per-case classification are in browser-comparison.json. The baseline is exact 4f7304b8 product source, with the same test files and four disclosed Router fixture corrections.

The original full-run proxy recorded 2,344,412 local forwards and 959 denied requests, with zero external upstream requests. Fonts and unrelated browser background requests were denied; they were not silently treated as successful requests.

## Fixture defects repaired (PS-FUNC-WEB-482, partial)

1. Four Channel Hub fixture entry points mounted router-dependent production components without a Router. Direct browser probes recorded `useLocation() may be used only in the context of a <Router> component.` The presentation, Switchboard, composer and context harness entries now provide `BrowserRouter`. All four render without that error. These entries are test-only and are not production build inputs. The active suite initially recorded timeouts before this correction; corrected reruns must replace those outcomes explicitly, never silently.
2. The Post Focus Back test used obsolete `phone-postFocus` / `Back` selectors, then silently fell back to browser history. It now clicks the actual `phone-post-focus` / `Close post` control. The corrected case passes on ab7 and on owner UI base 4f7304b8.
3. The settings layout test's broad `**/verses/settings**` interceptor returned JSON for a Vite JavaScript module. Its fake subaccount also lacked the authenticated user ID, and its settings response lacked the required `ok:true`. The fixture now matches the endpoint pathname, uses the matching account ID and supplies the existing response contract. The full settings layout case passes with unchanged geometry assertions.
4. Four other specs/helpers had the same overbroad settings interceptor; their endpoint matchers are corrected. Affected completed cases are repeated, with original failures preserved.
5. The deletion-checkpoint fake cancellation response omitted HTTP status 200, so the production adapter correctly treated it as unknown and never reached the intended deletion fault. The mock now supplies the existing status contract. Two old copy assertions now check the current "already received" wording. All eleven actual IndexedDB/browser cases pass, including aborted writes, late acknowledgements, concurrency and account reset. No production recovery logic changed.

6. Two candidate confirmations exposed timing defects in unchanged fixture/product paths: the inline-editor test sampled a still-moving native keyboard smooth reveal (13px), and the onboarding test included cold Vite module loading in its seven-second server-wait timer (7,031ms). The editor now requires a stable reveal before recording its position; the onboarding timer starts at the actual request. Original two-pixel and seven-second limits remain. Both corrected tests pass on candidate and baseline; archive-only negative controls (100px drift and an eight-second onboarding wait) fail those bounds. Original failures and repair/negative records are preserved. No product behavior changed.

Earlier 482 Node and Windows-path repairs carry forward. Broad browser execution has exposed additional historical test debt; 482 is not a claim that every archived fixture now passes.

## Exact-head CI stop: PS-FUNC-INFRA-484

[Security Node Suites](https://github.com/iamnaym0ri/rora/actions/runs/42413999925/job/128528026958) fails the first disposable PostgreSQL17 proof at backend-logic/tests/childSafetyL1Evidence.pgproof.mjs:189. The sealed facts correctly include the round226 matchDetails array, but the old exact fixture expectation omits it. The producer is matchHandling.js:386. Backend/admin/shared bytes equal reviewed b6efd663. Android has not edited those files. Later PostgreSQL proofs were not reached, so the server must execute the whole chain after correction. This is a test-contract mismatch, not evidence of a production leak.

The required gate remains closed. release226-ci-contract-request.json contains the exact request; no owner permission or new contract/binding shape is needed. Server publishes the correction, then Android incorporates and completes exact-head CI without repeating unchanged local/browser proof. The original candidate and every failed CI result remain preserved.

## Open findings and limits

PS-UX-WEB-483 is a newly recorded P2 Main light-theme contrast defect. The Default badge measures 2.66:1, unread text 1:1, and the enabled Send glyph 1.42:1 on both ab7 and owner UI base 4f7304b8. The original disabled-button measurement is excluded as proof of a WCAG violation. `release226-main-contrast-proposal.md` contains a narrow CSS proposal that passes both targeted pixel-contrast checks in an isolated fixture. Main styling was not changed under the standing Main UI freeze; no risk acceptance or deferral is inferred.

Other browser failures are named by spec, count and observed assertion in the linked inventory. Matching failures were reproduced on 4f7304b8 for the old Aesthetic heading/palette/glass expectations, legacy room send/error expectations and two deletion-checkpoint cases. A reproduction establishes that a failure is inherited; it does not establish that the product behavior is correct.

No WebKit, physical-phone, live-system or owner-acceptance claim is made. All ten required hosted jobs on the final combined client commit must be green; the server-only legal-binding exception does not apply. Publication uses android/platform-sweep-226 and the same-commit guarded CI ref android/platform-sweep-226-r, because the unchanged backend workflow requires a **-r push. This follows the existing release225 source-check pattern; no workflow or deployment guard changes. The exact-head receipt is supplied in the handoff after CI completes.

MAIN UI TOUCHED in this execution: none in product code; test fixtures and the unshipped contrast proposal only. Earlier approved round changes remain documented in `release226-candidate-progress.md`.

Skills: Playwright (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`) and gh-fix-ci (`C:/Users/Joshua/.codex/skills/gh-fix-ci/SKILL.md`). GitHub CLI is unavailable; authenticated read-only Actions API fallback fetched the exact job log without exposing credentials. No sub-agents.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release226-final-verification.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release226-final/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release226-main-contrast-proposal.md
