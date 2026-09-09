# Login form size — September 5, 2026

Status: complete.

## Implementation

In `rora-frontend/src/pages/auth/login-layout.css`, increased the login form content width cap from 440px to 460px and the card minimum height from 540px to 560px. The form remains centered in the left panel. Existing compact height overrides and available-width limits still apply on smaller screens.

This is a two-declaration CSS change scoped to login. Signup styling, input and button heights, the logo, carousel, footer, and authentication behavior are unchanged.

## Verification

- Existing Playwright checks: 12 passed, covering 11 desktop, tablet, and phone viewports from 320×568 to 2560×1080, plus a continuous window-height resize check.
- Checks confirmed no global horizontal or vertical overflow, the footer remained visible, the desktop form remained centered, and the preview stayed within its panel. Mobile login/preview switching retained entered values.
- Visually inspected the resulting 1366×768 screenshot; the enlarged card and all controls fit above the footer.
- Targeted `git diff --check` passed.

No partial or deferred work. No audit mismatch. No backend changes or deployment were required.
