# Reader phone investigation — evidence index

All evidence is **browser + source**. No phone, account, production data, draft or action was used.

| Item | What it is |
| --- | --- |
| `captures/` | 86 PNGs (DPR 2) from `rora-frontend/tests/visual/verse-reader-investigation.spec.ts` against the repo's fixture harness (`reader-stabilization.fixture.ts`, real `readerArchiveBlock` runtime, synthetic content incl. a 36-work dense archive, multi-page and book-length prose). Names: `<layout>-<phone>-<role>-<step>.png`; layout `ink` / `room` / `broad`; phone `p390` 390×844, `p414` 414×896, `p375` 375×667, `a360` 360×780; engine Chromium mobile emulation (`isMobile`, `hasTouch`) unless the name contains `webkit` (desktop WebKit). `*-strip-diagnostic.png` are unconstrained full-length renders of the archive column (not how a phone shows it). |
| `measurements.ndjson` | One JSON record per measurement: `arrival` (chrome/dock/puck rects, scroller and content heights, offsets of featured/works/first work, row height, overflow, visible controls), `journey-deep-work`, `journey-history`, `journey-panel-back`, `journey-unstamped-back`, `owner-reading`, `focus`, `index-sheet`, `reading` (WebKit), `command-launcher`. Summarise with `tools/summ.py <file> <kind>`. |
| `annotated/A1–A6` | Current-state boards with numbered callouts: arrival, open-from-deep-list, reading surface, owner density, Command Panel, states. |
| `annotated/B1–B4` | Before → proposed boards: arrival, reading, discussion/keyboard (proposed only; the current composer did not render in the owner fixture), Command Panel. |
| `prototype-captures/` | The prototype (`../prototype/index.html`) walked by `tools/proto-walk.mjs`: arrivals, deep-list → work → discussion → Back, owner → Manage → Appearance → Save → Back, member Verse menu, empty, failure, Focus. |
| `tools/` | `annotate.mjs`, `annotate-ba.mjs` (board renderers), `proto-walk.mjs` (prototype journey walk and measurements), `summ.py` (ledger summariser). They reference the Verse clone's `node_modules` by absolute path. |

## Reproduce

```sh
export PATH="$HOME/.cache/rora-audit-toolchain/node-v22.23.3-darwin-x64/bin:$PATH"
cd /Users/josh/Projects/rora-verse-reader/rora-frontend
npx playwright test tests/visual/verse-reader-investigation.spec.ts --fully-parallel --workers=4          # Chromium mobile
npx playwright test tests/visual/verse-reader-investigation.spec.ts --browser=webkit -g "WebKit cross-check"
```

Server provenance: the repo's `playwright.config.ts` sets `reuseExistingServer: true`. Nothing listened on port 4173 before or after these runs, and Playwright never stops a reused server, so the runs used a server it started from this clone. Future runs should use a strict-port config.

## Harness limits (read before citing)

- `env(safe-area-inset-*)` is 0; no WKWebView/Android WebView; no keyboard, IME insets, Dynamic Type, screen reader, hardware Back or real touch physics.
- `waitForAppReady` disables animations.
- Fixture artefacts, **not** product findings: telemetry is not mocked (Command Panel "Couldn't load this — Telemetry…" block); the member fixture shows the viewer as curator; Broadsheet's lead discussion total (5) does not match the returned comments; the owner fixture rendered no discussion composer (cause not determined).
- The works-failure state uses a synthetic 503; real failure classes may present differently.

Measured at base `ce477fc694f2805db541b2a8eec67dae869cd584` (Reader code = R3 `410590b8`), 2026-10-18 04:48–05:00Z.
