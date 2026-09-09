# Auth input feedback and homepage overflow — September 5, 2026

Follow-up: [legal reader and return navigation](legal-reader-navigation-2026-09-05.md) adds the contact page and preserves the originating screen when reading policies.

This follow-up covers the pink signup login link, single input focus treatment, live password strength, inline field validation, and homepage sizing/positioning. It builds on [the signup and birthday redesign](signup-birthday-redesign-2026-09-05.md).

## Fixed

- Signup’s **Log in** link now uses the homepage **Create an account** link’s exact pink and hover colors. The general white-link rule excludes this link so it cannot override the accent.
- Focused signup inputs and birthday selects use a single white border. The extra outline and box shadow are removed. Invalid fields retain one red border even while focused; keyboard focus indicators on buttons and links remain visible.
- The password field shows a compact four-segment strength meter while typing. A text label communicates Weak, Fair, Good, or Strong, and the meter exposes its value to assistive technology. It replaces the existing hint instead of adding another row. Field errors take precedence over the strength meter.
- Empty or invalid email, password, confirmation, verification code, username, birthday, and consent submissions now display plain red errors adjacent to their fields. `noValidate` lets the existing/custom submit handlers run rather than having browser validation intercept the submission. Each invalid control has `aria-invalid`; field errors have IDs, accessible descriptions, and alert semantics. The first invalid control receives focus after a local validation failure.
- Empty confirmation is explicitly rejected even when both password fields are blank. Invalid credential submissions do not call signup/start. Correcting a field clears its error; submitting valid credentials uses the existing API payload.
- Both email signup and social profile completion validate missing birthday and consent together. Existing birthday and username policies remain in force. Returning-user birthday completion uses the same inline validation behavior.
- At short phone heights, spacing contracts when errors appear, including enough room for a wrapped password mismatch message at 320 × 568.

## Homepage sizing

The old page had only a minimum viewport height, allowing the carousel’s intrinsic aspect ratio to make the whole document taller. The height-specific overrides also missed wide windows between breakpoints.

The homepage now has an explicit small-viewport height. Its main grid and right-hand flex column have bounded available height. The image viewport shrinks as needed while the copy, caption, controls, and footer retain their space. Images still use `object-fit: contain`. This fixes the source of the overflow rather than simply hiding an oversized right panel.

Root minimum heights are scoped for both auth shells so a larger `100vh` root does not override the mobile `100svh` layout. Short landscape windows allow internal scrolling in the login panel to keep the full form reachable, while the document and footer remain stationary. Normal tested portrait, tablet, and desktop sizes need no internal login scrolling.

Asymmetric desktop padding moves the whole right section left and increases right-edge clearance. At 1920 pixels wide, its right edge moves from approximately 1887 to 1843 pixels: about 77 pixels of clearance, previously 33.

Measured before/after document heights:

| Viewport | Before | After |
| --- | ---: | ---: |
| 1920 × 950 | 1033 px | 950 px |
| 1920 × 900 | 972 px | 900 px |
| 2560 × 1080 | 1091 px | 1080 px |
| 1366 × 768 | 768 px | 768 px |

## Verification

- Targeted ESLint on the changed auth components and validation helpers: passed.
- Production `npm run build`, including command-panel contract checks and the private-data-plane bundle assertion: passed. Vite still reports the existing large-chunk warning.
- Seven Linux homepage screenshot baselines refreshed successfully, from 1366 × 768 through 3840 × 2160.
- `npx playwright test tests/visual/signup-redesign.spec.ts tests/visual/login-landing.spec.ts --output=/tmp/rora-auth-feedback-final-artifacts`: **48 passed**. Coverage includes desktop/tablet/phone layout, email and social signup through automatic login, returning-user birthday completion, legal links, carousel interactions and fallback, field errors and correction, matching pink link colors, single focus borders, and password strength updates without network calls or password persistence. Axe WCAG A/AA checks pass for tested login, preview, signup, error, and strength states.
- The resize regression exercises a 1920-pixel-wide window at heights 975, 925, 901, 899, 825, 769, 750, and 700. It asserts no document overflow or clipped/overflowing normal panels. A separate 844 × 390 landscape test confirms the full form stays reachable within its internal panel.
- Blank and invalid credential errors fit at 320 × 568, 390 × 844, and 1440 × 1000. Signup completion also passes at 375 × 667, 834 × 1194, and 1024 × 768.
- An initial run caught a 2-pixel overflow when the mismatch error wrapped at 320 × 568. Reducing the error-state logo gap fixed it. A strength test example was also corrected to exercise the intended category. The final full suite above passed after both corrections.

Homepage screenshots: [desktop at 1920 × 900](assets/auth-feedback-2026-09-05/homepage-1920x900.png), [phone](assets/auth-feedback-2026-09-05/homepage-phone.png), [tablet preview](assets/auth-feedback-2026-09-05/homepage-tablet-preview.png).

Signup screenshots: [desktop](assets/auth-feedback-2026-09-05/signup-desktop.png), [inline errors on a small phone](assets/auth-feedback-2026-09-05/signup-errors-small-phone.png), [phone errors](assets/auth-feedback-2026-09-05/signup-errors-phone.png), [password strength and single focus border](assets/auth-feedback-2026-09-05/signup-password-strength.png).

Logs: `/tmp/rora-auth-feedback-final-tests.log`, `/tmp/rora-auth-feedback-final-build.log`, `/tmp/rora-auth-feedback-snapshots.log`.

## Scope and limitations

- Password strength is a lightweight local heuristic using length, character variety, common predictable words, and repetition. It is guidance, not a breach check or a guarantee. It adds no network requests, password persistence, or new password acceptance policy.
- This follow-up changes frontend code only. It does not deploy the app or alter the database. The earlier birthday database work is documented separately in the linked report.
- API calls in browser checks are mocked, including account creation and returning-user completion. No test creates a live account or sends verification email.
- Browser checks cover the specified viewport sizes and resize ranges. Arbitrarily small windows and enlarged text may require the internal login-panel scroll fallback; controls must stay reachable.
- Existing unrelated workspace edits, brand screenshot changes, and backend changes are preserved.
