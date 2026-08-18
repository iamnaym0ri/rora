# Showcase alternative layouts — empty-state evidence

Harness and evidence for `showcase_alternative_layouts_empty_state_enrichment_v1`.
Read-only against the production roots, over the existing mocked-network fixture
(`rora-frontend/tests/visual/showcase-polish.fixture.ts`). Nothing here runs in
CI; it is run by hand and its output is the report's evidence index.

## Running

```bash
cd docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-empty-state-evidence

# frames + geometry, one per (layout, posture, target)
rm -f ledger/geometry-after.ndjson && rm -rf frames/after
EMPTY_PHASE=after npx --prefix ../../../../../rora-frontend \
  playwright test --config playwright.config.ts showcase-empty-states.spec.ts

# composition metrics only — cheap enough to run on both revisions
rm -f ledger/metrics-after.ndjson
EMPTY_PHASE=after npx --prefix ../../../../../rora-frontend \
  playwright test --config playwright.config.ts showcase-empty-metrics.spec.ts

# Design Studio polarity: contrast + "the paint moved" across all eight presets
rm -f ledger/preset-polarity.ndjson
npx --prefix ../../../../../rora-frontend \
  playwright test --config playwright.config.ts showcase-empty-presets.spec.ts
```

`EMPTY_PHASE=before` writes the `before` set instead. The "before" run in the
report was taken by copying the seven layout sources aside, `git checkout --`-ing
them, measuring, and restoring — the image fix and the harness itself stayed in
place so both revisions were measured by the same instrument.

## Layout

| path | what |
|---|---|
| `showcase-empty-states.spec.ts` | frames + per-cell geometry for seventeen postures × seven targets |
| `showcase-empty-metrics.spec.ts` | composition metrics only (trailing dead space, fold, headings, controls) |
| `showcase-empty-presets.spec.ts` | contrast and paint-movement across all eight frozen presets |
| `frames/before`, `frames/after` | the visual before/after set |
| `frames/presets` | both layouts × eight presets on an empty wall |
| `ledger/*.ndjson` | append-only measurement rows |

## Two harness rules learned here

1. **The ledger is append-only and cleared by the runner, never by the spec.**
   Playwright restarts its worker after a failure, which re-imports the module —
   a module-scope truncate silently discards every row recorded before it.
2. **A held request can never reach `networkidle`.** The loading posture has to
   skip `waitForAppReady` and wait on the mounted surface instead.
