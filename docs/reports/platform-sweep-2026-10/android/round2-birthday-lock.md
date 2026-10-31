# Round 2: birthday lock and correction support

PLATFORM-SWEEP r2 / `android-fix-continue`, execution `android-mvu0pr42-u3nao`. Base: `7088168b3ece5ba4dec5107ec07c386a24bef1f0`, client-work #1215. This report belongs to the containing client-work commit. The five input artifact hashes match the dispatch; no new server source was consumed.

## Scope and disposition

**PS-AGE-API-902 / owner item 16-5:** the shared-client portion is implemented with source and local fixture evidence. The canonical finding remains open for server enforcement verification, independent review and installed/live proof. PS-3.14 remains in_progress. Android's existing 23 finding objects and states are unchanged; no duplicate canonical finding was added.

Pinned criteria: owner-approved Part 4 item 16-5, 29 October 2026; ASVS 5.0.0 L2 for the account boundary; WCAG 2.2 AA and the batch's 48dp Android touch-target criterion. This implementation follows the approved product decision; it makes no new claim about the current legal status of a state law.

## Implementation

- `rora-frontend/src/main/settings/SettingsPage.jsx:979`: Account settings now explains that the birthday is private and cannot be edited there, with a **Request a birthday correction** link. It displays no date and creates no birthday input. The link uses the existing information-route host, so unsaved Settings changes survive Contact and Back. Its URL is exactly `/contact#privacy-requests`, with no account or birthday value. The new control alone receives a minimum-height rule in `main.css:19233`.
- `rora-frontend/src/pages/auth/BirthdayFields.jsx:35`: registration, OAuth completion and missing-date completion explain the save lock and link to the existing support process. Privacy remains linked. Navigating for help neither submits nor restarts signup.
- `rora-frontend/src/pages/auth/BirthdayCompletion.jsx:13`: only explicit `birthdayRequired === true` presents or submits the missing-date form. A saved or unknown date state offers support. An accepted completion closes the editor; an eligibility-review refusal retains its existing restricted/support view. The form is keyed to the account and late responses are checked against the existing session generation, preventing a previous account's draft or response from being applied to another account.
- `rora-frontend/src/pages/Contact.jsx:42`: the birthday-correction instructions explicitly say a saved birthday cannot be edited by the user. Existing operator review, identity-document minimisation and restricted-account wording remain.

The existing completion request remains `POST /rora/main/auth/complete-birthday` with `{ birthDate }`, its current privacy-document header and the response `{ birthdayRequired: false }`. There is no new endpoint, field, permission, location collection or birthday storage.

Before editing, inspected `backend-logic/roraArch/services/birthdayService.js:5` and `models/authOnboardingModel.js:314` at the base. The existing handler verifies account/session identity and eligibility; its update requires both birthday representations to be absent and review not required. This is a **source trace**, not a runtime proof of all birthday-write paths or closure of server 902. No backend or migration was authored or applied.

## Verification

Evidence: [verification.json](evidence/round2-birthday-lock/verification.json), [browser output](evidence/round2-birthday-lock/browser.txt), [lint](evidence/round2-birthday-lock/eslint.json).

| Check | Result |
|---|---|
| Playwright CLI against actual shared components on local Vite | 54 checks pass; zero external or real API requests during the probe |
| Desktop and 412px Settings | Birthday row has no editor; correction link and Back preserve the unsaved name and restore focus; new phone-width target is at least 48px |
| Signup and OAuth completion | Lock copy is shown; Contact/Back preserves the birthday draft; navigation performs no signup/provider mutation; date is absent from URL and browser storage |
| Missing-date completion | Only explicit required state enables the form; one explicit save uses the unchanged payload; acknowledgement removes the editor |
| Saved/unknown/review states | Saved and unknown states cannot submit; review refusal removes the form and keeps support available |
| Account boundary | A delayed reply cannot update the replacement account; the birthday draft is cleared on account change |
| Focused ESLint | Zero errors; one pre-existing Settings hook warning, identical rule/message/location at the base. No new warning |
| Direct legal artifact integrity check | Refuses exactly six source hashes; no content mismatch or guard bypass |
| Preservation | Own findings and social ledger bytes unchanged; three Vercel deployment guards false; activationAllowed=false; original 12 untracked entries retained |

Fixture sources: `rora-frontend/tests/fixtures/platform-sweep-birthday.{html,jsx,browser.mjs}`. They use synthetic accounts 999/998 and a benign adult birthday, in memory, with no real account or provider request. The fixture is restricted to DEV and loopback; no release artifact was produced. The named browser and local server were stopped after verification. Browser layout/Back evidence does not certify touch, native keyboard behavior, A16/iPhone parity or a release bundle.

Commands: `npx --yes --package @playwright/cli playwright-cli -s=sweep902 run-code --filename tests/fixtures/platform-sweep-birthday.browser.mjs`; focused `npx eslint` on the four changed JSX product files and the fixture; direct `assertLegalArtifactIntegrity()`; `git diff --check`. `check_go(android-build)` permitted the local fixture server before it started. No ordinary build was repeated because the existing binding dependency is unresolved; no install or phone access occurred.

## Dependencies and next work

1. Server refreshes the six exact hashes in [legal-binding-request.json](evidence/round2-birthday-lock/legal-binding-request.json): four new files (SettingsPage, Contact, BirthdayCompletion, BirthdayFields) plus Register and RegisterComplete carried from #1215. Keep activation false. The guard must pass before an ordinary build and A16 install/flow proof. Updated Contact prerendering will be verified by that build.
2. Server supplies the 901/905 country/state gate shapes (including existing-account restriction, self-declared-state fallback and submission endpoint) and 057 minimum-version response contract for client 409. These shapes are absent from the consumed contract set. Existing recipe compatibility also uses `update_required`; a whole-app gate must have an unambiguous contract and cannot intercept that unrelated recipe response. No fields or endpoint were invented here.
3. 031/903 #1209 corrections, iMac native age bridge, 400 share-script/CSP origins and 717 upload reconciliation remain carried dependencies. No new review verdict or production state is inferred. 904 still needs the coordinator's determination. Apple provider/O-15 and Round3 store proofs remain open.

**MAIN UI TOUCHED:** owner-approved 902 Account-settings birthday/support row and its touch target; birthday-lock/help copy in signup, OAuth and missing-date completion; saved/unknown completion support state; Contact birthday instructions. No other Main change.

**SWEEP-SOCIAL ledger delta:** zero. No phone, owner-account, production or external social action. **Skills used:** [Playwright](C:/Users/Joshua/.codex/skills/playwright/SKILL.md), CLI with isolated local fixtures. No subagent. Context: `docs/reports/platform-sweep-2026-10/android/context.md` at the containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-birthday-lock.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-birthday-lock/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
