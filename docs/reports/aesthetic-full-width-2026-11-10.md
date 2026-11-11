# Aesthetic desktop width and masonry columns — 10 Nov 2026

## Result

The Aesthetic desktop layout now fills the viewport, retaining its existing 20px content gutters. Its masonry feed has a maximum of three columns, including on ultrawide screens. Narrower feed regions can use fewer columns through the existing 220px preferred column width.

Tablet rendering already fills the viewport and uses two masonry columns at the tested tablet sizes. No tablet or phone source was changed. Tablet screenshots and all four phone screenshots remain identical to their references.

## Cause and implementation

The restored desktop stylesheet inherited a `1720px` maximum width. At 1920px this left 100px unused on each side; at 2560px it left 420px on each side. Adaptive display scaling also scaled that cap on larger displays. A separate media rule increased the desktop masonry feed to four columns at 1800px.

Only production file changed in this task: `rora-frontend/src/desktop/aesthetic/aesthetic-desktop.css`.

- Removed the unused `--al-content-max` token and set the scoped layout grid's `max-width` to `none`.
- Removed the four-column override and an adjacent empty media rule. The existing three-column masonry rule remains responsive.
- Kept all styling inside the existing desktop Aesthetic scope and left the loading gates unchanged.

Extended `rora-frontend/tests/visual/aesthetic-desktop-port.spec.ts` with viewport-edge, horizontal-overflow and masonry-column checks across nine desktop/tablet sizes. It also checks block multicolumn flow and `break-inside: avoid` on cards.

## Browser verification

Eight focused Playwright tests passed, including the nine-size layout matrix, desktop CSS scope, desktop-to-phone resizing, wide-site phone protection, and four exact phone screenshot comparisons. Requests used local API fixtures and blocked external hosts; these were browser-emulated sizes, not physical-device testing.

| Viewport | Mode | Grid width before → after | Masonry column limit after |
|---|---|---|---|
| 1280×900 | desktop | 1280 → 1280 | 3 |
| 1440×900 | desktop | 1440 → 1440 | 3 |
| 1920×1080 | desktop | 1720 → 1920 | 3 |
| 2560×1080 | desktop | 1720 → 2560 | 3 |
| 3440×1440 | desktop, scaled | 2293.27 → 3440 | 3 |
| 3840×2160 | desktop, scaled | 3440 → 3840 | 3 |
| 820×1180 | touch tablet | 820 → 820 | 2 |
| 1180×820 | touch tablet | 1180 → 1180 | 2 |
| 1366×1024 | touch tablet | 1366 → 1366 | 2 |

All nine grids reach both viewport edges with no horizontal page overflow. All three tablet PNGs are byte-identical before/after. iPhone 390×844 and 844×390, plus Android 412×915 and 915×412, match the existing reference PNGs exactly. Phone references were copied unchanged from the earlier Aesthetic port evidence; none were re-recorded.

The initial width regression test reproduced the cap before the fix. Its first audit attempt hit the former 45-second test timeout; the nine-context test now has a 120-second allowance and completes in approximately 65 seconds.

## Freeze and local verification

- `phone:freeze-check`: PASS. App bundle: 152 byte-identical files (`cacdad7a943aa6d5`); native shells and locked dependencies unchanged. Web-phone/tablet reference: 192 byte-identical files (`ee650808577419f7`).
- `phone:freeze-gate`: PASS. Five desktop output files loaded at desktop size; none were requested at phone or tablet sizes.
- `git diff --check`: PASS.
- Local Vite returned HTTP 200 for `/verse/aesthetics/feed` on port 5173; changes are available through the existing Windows/Tailscale URL, `http://100.70.158.44:5173/`.

No backend, native shell, phone layout, shared component, dependency, environment, deployment or freeze-reference edits were made. Existing workspace changes were preserved. No commit or push was made.

## Evidence

Evidence directory: [/home/iamnaym0ri/rora-maintenance/2026-11-10-aesthetic-width](/home/iamnaym0ri/rora-maintenance/2026-11-10-aesthetic-width)

- `desktop-width.patch`: exact production CSS diff for this task.
- `before/width-measurements.json` and `after/width-measurements.json`: viewport, surface/grid/topbar geometry and final computed masonry styles.
- `before/width-*.png`, `after/width-*.png`: desktop and tablet captures.
- `phone-pixel-comparison.json`, `tablet-pixel-comparison.json`: matching PNG SHA-256 values.
- `browser-tests.log`, `before/browser-tests.log`, `freeze-check.log`, `freeze-gate.log`: verification output.
