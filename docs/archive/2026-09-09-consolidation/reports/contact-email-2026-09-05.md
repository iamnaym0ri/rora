# Contact email update — September 5, 2026

Status: complete.

## Implementation

Changed the displayed contact address and its `mailto:` destination to `rora-contact@rorasocial.com` on the Contact us, Privacy Policy, and Terms of Service pages. Updated the existing legal navigation and login landing test expectations to match.

Files changed:

- `rora-frontend/src/pages/Contact.jsx`
- `rora-frontend/src/pages/PrivacyPolicy.jsx`
- `rora-frontend/src/pages/TermsOfService.jsx`
- `rora-frontend/tests/visual/legal-pages.spec.ts`
- `rora-frontend/tests/visual/login-landing.spec.ts`

## Verification

- Chromium checked `/contact`, `/privacy#contact`, and `/terms#contact` at 1440px and 390px widths. All six page checks passed: the new address was visible, the email link targeted the new address, and there was no horizontal page overflow.
- Targeted ESLint passed for all three changed product pages.
- A repository search found no remaining occurrences of the previous address outside historical reports, generated output, dependencies, and environment files.

No partial or deferred implementation work. No audit mismatch. Verification covered the rendered address and email link; mailbox delivery was not tested. Backend configuration and existing historical reports were unchanged.
