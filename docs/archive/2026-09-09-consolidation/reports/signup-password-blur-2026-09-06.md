# Signup confirmation feedback and birthday hints — September 6, 2026

Status: complete.

## Implementation

- Added an optional input blur handler to `rora-frontend/src/pages/auth/SignupPasswordField.jsx`.
- Updated `rora-frontend/src/pages/Register.jsx` to start checking password confirmation when either password field loses focus after a confirmation value has been entered. An untouched empty confirmation is left quiet until submission. Once checked, the feedback stays synchronized with both values, retaining the red mismatch message during incorrect edits and clearing it immediately when the values match. Editing the original password also rechecks the pair. Starting signup over resets the interaction state.
- Extracted the existing exact comparison into `passwordConfirmationError` in `rora-frontend/src/pages/auth/signupValidation.js`, shared by blur feedback and submit validation. Matching remains case-sensitive and does not trim passwords.
- Removed the upfront age threshold from the email and social signup introductions in `Register.jsx` and `RegisterComplete.jsx`. `BirthdayFields.jsx` now displays “Not public” and provides a birthday/privacy hint without an age threshold, including its accessible description.

Birthday eligibility checks, underage rejection, required legal consent, and server contracts were retained. Confirmed that the currently selected Terms document in `shared/legal/catalog.json` still contains the minimum-age requirement. No legal document or backend change was made.

## Verification

Six targeted Playwright checks passed:

- New blur/revalidation regression coverage at 320×568 and 1440×1000: untouched input behavior, initial mismatch on blur, repeated incorrect edits, immediate correction, changes to the original password, case and trailing-space mismatches, empty confirmation after interaction, red inline feedback, responsive fit, and no validation POST requests.
- Existing small-phone inline-error/accessibility and correction check.
- Existing email and social setup checks, including the updated privacy-only hints, missing birthday validation, required Terms/Privacy consent, and completion through automatic login using mocked APIs.
- Existing invalid/underage birthday rejection before requesting an email code.

Targeted ESLint and whitespace checks passed. No partial or deferred work. No audit mismatch.
