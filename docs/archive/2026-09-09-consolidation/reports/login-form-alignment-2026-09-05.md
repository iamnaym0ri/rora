# Login form alignment and action spacing — September 5, 2026

Status: complete.

## Result

The desktop login card and carousel image now share a vertical midpoint, so a horizontal line through their centers bisects both. The form grows downward while its top edge, left position, logo, and input positions remain in place.

The Log in button, separator, Google and Discord buttons, and account creation text move down together by 16px on desktop and 8px on taller narrow screens. Short phone layouts retain their compact spacing so the controls remain inside the card and above the page footer.

## Implementation

- `rora-frontend/src/pages/auth/LoginLayout.jsx` measures the natural card and carousel geometry and observes layout/content size changes. It requests the extra card height needed for alignment and removes its measurements when the desktop layout is inactive. Resize listeners and observers are cleaned up on unmount.
- `rora-frontend/src/pages/auth/login-layout.css` adds the requested growth to the card minimum height and bottom padding. A compensating bottom margin preserves the original form and logo placement. A CSS container height limit prevents overflow immediately during resizing, before new measurements arrive.
- On short desktops where the footer limits card growth, the carousel uses a smaller image viewport to preserve the shared midpoint. Compensating space keeps the headline and image top in place; the complete screenshot remains contained within the preview.
- Login action spacing uses a top margin on the submit button and an equal negative bottom margin on the account text. This moves the lower group without changing the card's natural height or input positions. It is scoped to the ordinary login form; signup and two-factor forms are unaffected.

## Verification

- Final existing Playwright run: all 12 selected login layout tests passed. These cover 11 desktop/tablet/phone sizes, mobile login/preview switching, and continuous changes in window height.
- Final direct Chromium checks: 17 viewport/resize cases passed. Desktop midpoints matched within one pixel, form top/left positions and input positions were unchanged, and all lower controls moved by the intended 16px/8px/0px offset. No clipping, global page overflow, or browser errors were observed.
- The initial continuous-resize check exposed clipping during layout changes. Immediate CSS height limits and preserving the headline position resolved this; the same check passed in the final run.
- Targeted ESLint passed for `LoginLayout.jsx`.
- Targeted whitespace verification passed.

No partial or deferred implementation work. No audit mismatch. Authentication behavior, backend contracts, and signup styling were unchanged.
