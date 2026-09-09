# Login button spacing — September 6, 2026

Status: complete.

## Implementation

Updated `rora-frontend/src/pages/auth/login-layout.css` to add 4px above and below the login page's “or” divider and increase the Google/Discord button gap from 8px to 12px. Short phone layouts receive 2px around the divider and an 8px OAuth gap, keeping the extra spacing proportional to the available height.

The selectors are scoped to login. Button dimensions, signup, password recovery, and authentication behavior are unchanged.

## Verification

- Direct Chromium checks passed at nine desktop, tablet, and phone viewport sizes, including 1920×1080, 1920×769, 1920×700, and 320×568.
- Measured divider gaps were 20px on regular desktops, 16px on compact desktops/taller narrow screens, and 9px on short phones. OAuth button gaps measured 12px or 8px as intended.
- The form and carousel midpoints remained aligned on desktop. The form stayed above the footer, the account creation link remained in view, and no global page overflow or browser errors occurred.
- Targeted whitespace verification passed.

No partial or deferred work. No audit mismatch.
