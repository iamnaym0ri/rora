# Login and create-account control sizing — 2026-09-05

## Completed

The homepage Google, Discord, and Log in buttons now match the input fields' 16px corner radius. Their height is reduced from 44px to 40px, with 6px vertical padding. On screens narrower than 900px and no taller than 700px, the buttons are 36px high with 5px vertical padding, down from 40px.

Create-account inputs and birthday selectors now use the same 16px corners. Its primary, secondary, and social sign-up buttons match the homepage's 16px radius and 40px/36px responsive height. Existing button widths and horizontal padding are retained. Password visibility controls and text links retain their existing styling.

Only `rora-frontend/src/pages/auth/login-layout.css` and `rora-frontend/src/pages/auth/signup-layout.css` were edited for these requests. A comparison of the signup stylesheet against a copy taken immediately before editing confirms that its changes are limited to control radius, minimum height, and vertical padding. Signup copy, colors, form fields, page/card styling, validation, and authentication logic were not changed.

## Verification

- Browser checks passed for all three homepage buttons at 1920×950, 834×1194, 390×844, and 320×568: computed radius is 16px, height is 40px or 36px as appropriate, keyboard focus works, provider colors are preserved, and the document does not overflow.
- Eight signup layout checks passed across desktop, tablet, phone, and small-phone sizes, including account, profile, and birthday steps: inputs/selects resolve to 16px corners, action buttons resolve to the matching height and radius, and there is no document overflow.
- Four existing signup browser tests passed with exit 0: the full email signup flow at 320px, 834px, and 1440px, plus social signup completion at 320px. Requests were mocked; these checks did not create real accounts or send verification emails.
- Reviewed the final desktop homepage and small-phone account screenshots.

Evidence: [homepage measurements](assets/homepage-buttons-2026-09-05/verification.json), [signup measurements](assets/signup-control-sizing-2026-09-05/verification.json), [homepage screenshot](assets/homepage-buttons-2026-09-05/homepage-1920.png), and [small-phone signup screenshot](assets/signup-control-sizing-2026-09-05/account-320.png).

## Status

All requested sizing changes are complete. No partially implemented, deferred, or audit-mismatch items were identified for this change.
