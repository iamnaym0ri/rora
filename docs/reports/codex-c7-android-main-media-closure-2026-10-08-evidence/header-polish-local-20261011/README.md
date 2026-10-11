# Local header/strip verification

Source: `2844af36be5f39931c4ae00f0ea473a16e1b0c7f`; frontend `faf9cc8331982dd89b5889543abd4ab12eb54105`. Base: `41d97a3a574d97d79fa651478e250cd389ee4be3`.

This is desktop Chromium rendering the real React components with mocked APIs at phone viewport sizes. No physical phone or WebKit acceptance is claimed. External HTTP/WebSocket traffic was blocked in the affected fixtures. The raw results record tool versions, assertions, timings and geometry. Screenshot names distinguish initial positive layout, corrected Look Into handler assertion, and original-C negative comparison.

- `initial-run.json`: 12 inbox cases pass. The extra Look Into case passes header geometry, then hits a harness assertion expecting a new `details` view. The real handler opens a bottom sheet.
- `look-into-positive.json`: intermediate d33dd8d0 passes complete glyph bounds and the corrected sheet assertion, but visual review finds four-line wrapping at320px.
- `look-into-final.json`: final2844af36 passes the added line-count bound, full-name visibility, info open/close and Enter Verse navigation. Fixture uses two lines at320 and one at384/412. `narrow-refinement.patch` retains the additional small delta; inbox CSS is unchanged from the12-pass run.
- `old-css-negative.json`: two expected failures after substituting only original-C `main.css` into the isolated frontend. Two-row strip and truncated full-name bounds are detected. Corrected CSS restored byte-for-byte in a finally block; `verification.json` confirms it matches the published source.
- `runtime.patch`: complete runtime delta; tests are also changed in source as listed in `verification.json`.

To reproduce the positive run, use a complete source checkout with its dependencies. Copy this directory's `playwright.config.ts` to `.c7-header.config.ts` in `rora-frontend` (its relative test paths assume that location). Port4186 must be free; server reuse is deliberately disabled. Run from that frontend:

```powershell
node node_modules/@playwright/test/cli.js test --config .c7-header.config.ts inbox-large-text.spec.ts mobile-messages-phase3.spec.ts --grep 'inbox|single-row|look into waits'
```

Output belongs in ignored `output/playwright/`. The original-C comparison must use a disposable checkout or save/restore the corrected CSS explicitly. Do not change any installed phone or application storage. Full failed traces remain locally in `C:/rw/c7header/rora-frontend/output/playwright/`; the published JSON retains their error text and their local paths, not the trace archives themselves.

Only the control labels are intentionally capped. The updated inbox test independently confirms ordinary content still enlarges under its browser model. This replaces the previous assertion that the filter labels themselves must grow. It does not disable system enlargement globally.
