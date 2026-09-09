# Three-step signup and password strength — 2026-09-05

## Completed behavior

Signup now has three stages: **Account → Verify email → Profile**. The Account form collects email, password, confirmation, and birthday. Missing, invalid, future, or underage birthdays are rejected before an email verification code is requested. Profile contains the username, optional display name/backer key, legal agreement, and final account-creation action. Successful completion still signs the user in automatically.

Google and Discord completion collect birthday in Account, then go to Profile; the provider handles verification. The final Profile form includes an Edit birthday action that returns to Account without clearing the entered profile or agreement.

Resumed email signup drafts return to Account to recollect birthday, then resume their existing verification/profile stage and token. Old fourth-step drafts map to the final Profile stage. Birthdays remain in memory rather than being added to browser draft storage. A refresh restoration issue exposed by the new tests was fixed by capturing the original draft before persistence effects can overwrite it. This applies to both email and social completion.

Birthday rejection from the final server endpoint also returns users to Account with the error visible and profile details preserved. The existing returning-user birthday requirement remains in place.

The password strength indicator now reserves **Strong** for passwords with more than eight characters, at least one capital letter, at least one decimal digit, and at least one punctuation or symbol character. Whitespace and accented lowercase letters do not count as special characters. Existing checks for short, common, or repeated passwords still rate those Weak. This changes local strength feedback, not the server's password acceptance policy.

## UI and implementation

- Updated `Register.jsx`, `RegisterComplete.jsx`, and `SignupProgress.jsx` to remove the fourth stage and preserve navigation/error recovery.
- Added a compact Account presentation to `BirthdayFields.jsx`: three date selectors with the age/privacy note beside the legend and the full descriptive hint retained for assistive technology.
- Updated `signup-layout.css` to use a three-part progress rail and fit the birthday fields at smaller viewport heights. Short screens place password and confirmation side by side; very short screens condense spacing further when errors are shown. The three progress labels remain visible; the redundant step-count text stays available to assistive technology in the tightest error layout.
- Preserved the rounded inputs, shorter buttons, black form, Galaxy background, white text, and footer links.
- Updated `passwordStrength.js` and added boundary/character-class tests in `tests/unit/passwordStrength.test.mjs`.

The backend contracts were checked before editing: `/auth/signup/start` accepts email/password, and the existing email/social completion endpoints validate and persist `birthDate`. Their payload shapes and server implementation were preserved. No database change or real signup was needed.

## Verification

- **34 unique signup browser checks passed across the main run and targeted correction runs.** The initial 33-case run passed 28 and exposed five layout/draft-restoration failures. After fixing those issues, all seven targeted checks passed, including all five previously failing cases. A new social-profile refresh test also passed. Coverage includes email/social completion and returning-user birthday entry at six viewport sizes, inline errors, age validation, accessibility, old drafts, and birthday corrections.
- **Three policy-navigation checks passed:** initial signup state, social birthday/consent state, and the returning-user birthday gate survive reading policy/contact pages.
- **Seven desktop signup screenshot checks passed**, and their Linux baselines were refreshed. The signup snapshot now waits for the new Account controls and fonts directly, rather than global network inactivity.
- **14 password-strength unit checks passed**, including the eight/nine-character boundary, each missing required character type, whitespace, Unicode letters, and predictable passwords.
- The browser strength/focus/accessibility check passed with the new rating rules. Strength updates send no requests and do not persist the password in draft storage.
- Targeted ESLint and `git diff --check` passed. The final `npm run build` exited 0, including prebuild contract checks and the postbuild private-data-plane bundle assertion. Vite still reports its existing large JavaScript chunk warning.

Browser requests were mocked; no real account, email, or OAuth authorization was created during verification.

Visual evidence: [desktop Account](assets/signup-three-steps-2026-09-05/desktop-account.png), [tablet Account](assets/signup-three-steps-2026-09-05/tablet-account.png), [small-phone Account](assets/signup-three-steps-2026-09-05/small-phone-account.png), [final Profile](assets/signup-three-steps-2026-09-05/small-phone-profile.png), [inline errors](assets/signup-three-steps-2026-09-05/small-phone-errors.png), and [strength indicator](assets/signup-three-steps-2026-09-05/password-strength.png).

## Status

All requested signup-flow and strength-indicator changes are implemented. No partially fixed or deferred product items remain. Deployment and real-provider/live-account testing were not part of this change.
