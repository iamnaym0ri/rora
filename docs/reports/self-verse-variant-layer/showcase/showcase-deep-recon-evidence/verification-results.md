# Showcase deep recon verification results

Date: 2026-08-07  
Git head: `5bc6ef1b4caf5bcc91bd9ee9a7c723d627d00acf`

No pre-existing assertions were edited. Temporary recon probes were removed after their result was captured.

## Contract and build floor

| Verification | Result |
|---|---:|
| `node tests/showcaseMetadataContract.mjs` | 106/106 pass |
| `node tests/showcaseBackendWiringContract.mjs` | 8/8 pass |
| `node tests/showcaseCatalogCompilerContract.mjs` | 63/63 pass |
| `node tests/showcaseWorkAdapterContract.mjs` | 37/37 pass |
| `node tests/showcaseCommandsContract.mjs` | 45/45 pass |
| `node tests/resourcePacksContract.mjs` | 56/56 pass |
| `node tests/verseResourcesContract.mjs` | 128/128 pass |
| `node tests/verseResourcePrivateStorageContract.mjs` | 27/27 pass |
| `node tests/verseResourceModerationContract.mjs` | 23/23 pass |
| `npm run build` in `rora-frontend` | pass, existing Vite chunk warning |
| `npx playwright test tests/visual/showcase-phase5.spec.ts tests/visual/showcase-phase6.spec.ts` | 29/29 pass, mocked network, 4.2m |

Build size observations:

- main CSS 1,455.94 kB / 218.28 kB gzip;
- vendor JS 982.56 kB / 271.42 kB gzip;
- main JS 2,707.45 kB / 701.99 kB gzip;
- Design Studio runtime lazy chunk approximately 200 kB.

## Disposable automated accessibility probe

A temporary Playwright + Axe 4.12.1 spec mounted the real compiled Showcase renderer with mocked API data. The one-test harness passed. Scanned states:

- Wall desktop 1440;
- Composer desktop 1440;
- Work Detail desktop 1440;
- Wall tablet 820.

Unique detected violation classes:

| Axe rule | Impact | Evidence summary |
|---|---|---|
| `button-name` | critical | five tablet spine navigation buttons lack discernible names |
| `nested-interactive` | serious | featured hero focusable parent contains focusable action buttons |
| `color-contrast` | serious | spine/caption microcopy measured about 2.77:1 |

The probe was deleted after capture; no test assertion or product file remains changed.

## Disposable keyboard journey probe

A temporary Playwright test drove only keyboard actions through the real renderer fixture. The harness passed and emitted this behavioral ledger:

| Journey | Result |
|---|---|
| Works spine navigation with Enter | pass |
| Work card open with Enter | pass |
| Back with Enter | pass, but focus restoration fails |
| New Work with Enter | pass; Title autofocuses |
| Visible/focusable file inputs | 0 |
| Cancel Composer | pass, but focus restoration fails |
| Material filter ArrowRight | fails to move tabs |
| Text Material open with Enter | pass |
| Escape note overlay | fails to close |

The temporary test was removed after capture.

## Disposable exact-width probe

The existing Phase 6 device-matrix test was temporarily extended and restored without changing its assertions.

| Viewport | Result |
|---|---|
| 768×1024 | pass: no document/element overflow or collapsed controls |
| 720×450 (200% desktop zoom equivalent) | pass: no document/element overflow or collapsed controls |
| 320×700 | fail: `.sw-set` right edge 340; nested counter right edge 324 |

The failing trace and temporary screenshots were removed after recording the numeric result.

## Safe production reads

Read-only Supabase SELECTs inspected only recipe identity, lifecycle, aggregate counts, safe type/visibility categories, setup keys, and registry/binding state. The recon did not call `/verses/feed` because that GET inserts impressions and may backfill features. It did not read private Resource bodies, signed URLs, exact storage keys, or user content titles.

See `production-read-only-summary.json` for the sanitized result.
