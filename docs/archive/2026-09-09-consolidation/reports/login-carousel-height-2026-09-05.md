# Login carousel height increase — 2026-09-05

## Implemented

Changed `.login-carousel-viewport` in `rora-frontend/src/pages/auth/login-layout.css` from a 2:1 aspect ratio to 16:9. At the same width, its preferred height is 12.5% taller. The existing flexible height constraint still allows it to shrink when needed to fit a short viewport.

The full screenshots retain their proportions with `object-fit: contain`. The metadata remains above the carousel, and the indicator row retains its 4px gap below the container. The shared sizing applies to desktop and the tablet/phone Explore Rora view.

## Verification

The existing login layout checks passed: **12 tests, exit 0**. These cover eleven desktop/tablet/phone sizes from 320×568 through 2560×1080, plus continuous desktop height changes. They verify that the page does not overflow, the carousel is contained, and the footer remains visible.

Command: `npx playwright test tests/visual/login-landing.spec.ts --grep 'login landing fits|homepage continuously'`.

All seven existing Linux desktop login screenshot baselines were refreshed. Six passed in the initial snapshot run; the 3840×2160 case timed out waiting for `networkidle` in the shared readiness helper, before screenshot comparison. The isolated rerun passed and exited 0 in 7.9 seconds without a code change. This intermittent readiness timeout remains a test harness limitation.

Reviewed the [desktop](assets/login-carousel-height-2026-09-05/desktop.png) and [small-phone](assets/login-carousel-height-2026-09-05/phone.png) screenshots. A [tablet screenshot](assets/login-carousel-height-2026-09-05/tablet.png) is also saved.

## Scope

No other product behavior or backend code changed. No requested height adjustment is deferred.
