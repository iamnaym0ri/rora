> **Historical first-pass narrative.** The completion pass supersedes the decisions, implementation status and release actions below. See the [current completion report](../../../reports/legal-completion-2026-09-06/completion-report.md), [individual dispositions](../../../reports/legal-completion-2026-09-06/remediation-register.md) and [owner decisions](../../../reports/legal-completion-2026-09-06/owner-decisions.md). The earlier baseline/evidence and original patch remain preserved. Generated drafts and maps in this folder now contain the completion candidate.

# Verification record

All checks below use local source, generated artifacts and mocked/synthetic flows. No production account, deletion, database migration, provider configuration, paid inference, mailbox or deployment was changed.

| Check | Result | Scope |
|---|---|---|
| Task-start evidence hashes | 117 of 119 matched original recon | Differences were the replaced research brief and landing refinement report; product source remained matched. See `baseline/evidence-checkpoint.json`. |
| Draft/linkage/package validation | Passed | 14 Privacy/21 Terms sections, 151 paragraphs, 446 sentence IDs, 32 flows, 127 old claims, 20 findings plus L-01, 22 browser families, 13 retention rules, 25 recipients, 38 explicit unresolved fields. All referenced source paths and archive hashes resolve. |
| Existing legal-page browser suite | 22 passed | Public routes, mobile/desktop/print, accessibility, signup/OAuth/settings return state, acceptance failure behavior, and Contact across viewports. |
| New legal-update browser suite | 5 passed, including final rerun | Complete draft navigation and keyboard/mobile/print; no API activity or acceptance in preview; anonymous history; gated history/help without bypassing account access; failed/successful logout. |
| Existing signup redesign suite | 34 passed after the notice layout correction | Email, OAuth, returning users, narrow screens, errors, old drafts, birthday re-entry after refresh, and legal reading. Tests retain existing assertions; no weakening or snapshot update. |
| Birthday pure/mocked tests | 32 passed across three files | `birthdayPolicy`, `birthdayCompletion`, `signupBirthday`; no `.env`-backed database execution. |
| Representative auth screenshots | Signup and social completion passed at 1440×900; existing login mismatch reproduced | Isolated task-start source produces the same login snapshot failure. No baseline images regenerated. |
| Targeted ESLint | Passed, no errors or warnings | All added/modified JS/JSX files. An initial development-entry warning was removed by separating its component from the entry. |
| Frontend `npm run build` | Passed | Includes the existing prebuild Command Panel isolation/contract/freeze gates and postbuild private-data-plane bundle assertion. Existing chunk-size/dynamic-import warnings remain. |
| Production content boundary | Passed | Default bundle excludes `legal-review.html`, all internal decision tokens and draft-only notices; four public archives contain no unresolved fields. Canonical policy bodies and backend versions match their task-start snapshots. |
| Source diff whitespace | Passed | Scoped `git diff --check`; precise before/after source hashes and a task-only patch are generated in the package. |

## Corrected local regression

The first combined browser run passed all 22 legal-page and all 5 new legal-update tests, but six signup checks failed: five small-screen fit assertions after adding a new visible DOB paragraph, and one strict link selector after duplicating the Privacy link. The final notice uses existing signup introductory text, preserves the existing compact layout, retains the full accessible DOB hint and uses existing footer legal links. All 34 signup checks then passed without editing those tests or regenerating snapshots.

## Screenshot evidence and existing mismatch

The proposed desktop reader was visually inspected: branded black layout, readable type, scrollable contents/body, explicit draft status and no acceptance controls. Playwright also captured mobile pages and checked width, keyboard focus, full print sections and accessibility. Captures are retained in `verification/screenshots/`.

The 1440×900 login screenshot differs in pre-existing card width, button spacing and height. This task did not modify the login page or its layout stylesheet. A separate temporary frontend copy restored all task-start source snapshots, omitted environment files, used installed dependencies and ran the original mocked login screenshot test on its own port. **The same failure reproduced before these changes: 35,729 pixels differed from the saved expected image.** See `verification/baseline-reproduction.json` and `verification/baseline-login.log`; the former also records the current and restored-source actual image hashes. No current user files were replaced and no snapshots were updated. Port 4174 was already occupied, so the comparison used an independently selected free port without stopping or reusing the existing process.

## Commands and retained output

The smallest relevant suites were used: `npx playwright test tests/visual/legal-update.spec.ts tests/visual/legal-pages.spec.ts tests/visual/signup-redesign.spec.ts --workers=1`; the corrected signup suite; then the new legal suite plus the three relevant 1440×900 auth screenshots. The latter intentionally checks an untouched login screen as a regression comparison. Pure/mocked checks ran with `npx vitest run tests/birthdayPolicy.test.mjs tests/birthdayCompletion.test.mjs tests/signupBirthday.test.mjs` in `backend-logic`. Build used the existing `npm run build`, not a bypass around pre/post gates.

Retained logs: `verification/signup-tests.log`, `verification/final-browser.log`, `verification/birthday-tests.log`, `verification/build.log`, `verification/lint.log` and `verification/baseline-login.log`. Structural results are in `verification/package-checks.json` and `coverage-verification.json`. The initial legal-page pass is also recorded in this task’s tool transcript; its output was not redirected to a file.

These checks establish local implementation and report integrity. They do not establish deployed content, a legally valid assent history, production erasure, provider permissions, operational monitoring or publication readiness. Backend finding closures and the actual shown-version protocol remain the release gates described in the package.
