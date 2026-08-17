# Showcase alternative layouts — fidelity evidence (audit + realignment)

Date: 2026-08-16
Recipe: `gallery_showcase.showcase_wall/1`
Layouts: `showcase.layout.promenade.v1`, `showcase.layout.cabinet.v1`

This directory now holds **both** passes:

1. the independent fidelity **audit** (read-only) — `production-before/`,
   `ledger/*-before.*`, `ledger/mismatch-ledger.json`;
2. the design-fidelity **realignment** that closed it — `production-after/`,
   `ledger/*-after.*`.

`spec/` is the shared design authority for both. Every capture harness here is
evidence tooling and is outside the production bundle.

| Measure | Before | After |
|---|---|---|
| frames whose scroll owner is not `overflow-y: auto` | 138 / 138 | **0 / 138** |
| frames losing content to a hidden axis | 84 / 138 | **0 / 138** |
| total unreachable pixels | 149 498 | **0** |
| setup ↔ identity collisions | 20 frames | **0** |
| `h1` presence differing from the design | 24 frames | **3** (the Promenade loading board, where production is the more complete) |
| Design Studio coordinates reaching both roots | 2 / 13 | **13 / 13** |

## What is here

| Path | What it is |
|---|---|
| `production-before/`, `production-after/` | the two production sides; `spec/` is the design authority for both |
| `capture-design-spec.mjs` | Drives the two approved standalone artifacts (`docs/parking.html`, `docs/parking2.html`) through their own harness at **scale 1**, annotations off, and records one screenshot + one geometry row per (layout, state, target). |
| `showcase-fidelity.spec.ts` | Mounts the **real** `ShowcaseHost` and the registry-selected production roots over the existing mocked-network fixture at the **same** states and targets, and records the matching screenshot + geometry row. |
| `playwright.config.ts` | Isolated config on port `4193`, `actionTimeout: 9s` so a destination the fixture cannot reach fails fast instead of consuming the whole test timeout. |
| `capture-presets.spec.ts` + `playwright.presets.config.ts` | Applies each frozen preset's **real** projected `--swz-*` set to `.sw` exactly as `showcasePresentationStyle` does, for both alternative roots and the canonical Home Rail control, and measures the computed paint and contrast of the chrome each blueprint role names. Port `4194`. |
| `compare.mjs` | Joins the two ledgers on `(layout, state, target)` and writes `ledger/matched-state-comparison.json`. |
| `spec/` | Design-authority renders. |
| `production/` | Current production renders. |
| `ledger/spec-geometry.ndjson` | Design geometry, typography, scroll-ownership and heading ledger. |
| `ledger/production-geometry.ndjson` | Same fields for production, plus scroll-owner metrics, setup-bubble placement and the identity-collision measurement. |
| `ledger/matched-state-comparison.json` | The machine-readable comparison join the report cites. |
| `ledger/preset-polarity.ndjson` | Per-preset computed paint, font and contrast for both roots plus the canonical control. |
| `ledger/mismatch-ledger.json` | The mismatch ledger in machine-readable form (29 entries, F0→N/A). |

## Matched-state rule

Every comparison holds layout id, viewport, viewer relationship, Work count,
Featured state, Series facet, setup progress, Materials data, media mix,
discussion state and appearance preset constant across the two sides. Empty is
only ever compared with empty (`emptyOwner`) and populated only with populated.
The owner's two reported screenshots correspond to the `emptyOwner` state.

## Targets

`1440×900`, `1280×800`, `1024×768`, `768×1024`, `390×844`, `320×720`, and the
blueprint's 200 %-zoom equivalent `720×450` CSS viewport.

`emptyOwner`, `setupPartial` and `wall` are captured at all seven targets; the
remaining sixteen states are captured at `1440`, `768` and `390`.

## Reproduction

From the repository root:

```bash
node docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-fidelity-evidence/capture-design-spec.mjs
npx --prefix rora-frontend playwright test \
  --config docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-fidelity-evidence/playwright.config.ts
npx --prefix rora-frontend playwright test \
  --config docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-fidelity-evidence/playwright.presets.config.ts
node docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-fidelity-evidence/compare.mjs
```

## Environment

| | |
|---|---|
| Repository HEAD at capture | `e24a4a8c85c49638c55ef51db08abacbf12127d4` (branch `main`) |
| Playwright | 1.58.2, bundled Chromium `chromium-1208`, headless |
| Device scale factor | 1 (design side pinned explicitly) |
| Node | repository default (`rora-frontend` toolchain) |
| Frontend server | `vite dev` on `127.0.0.1:4193` (geometry) / `:4194` (presets) |
| Rows captured | 138 design + 138 production + 9 preset frames |

## Deliberate scope limits

- **No pixel-difference overlays.** The two compositions differ structurally, not
  by antialiasing, so a global similarity percentage would be noise. The brief's
  own rule — structural ratios, typography roles, content order, interaction and
  responsive topology over pixel similarity — is followed instead, and every
  claim is anchored to a measured field or a named selector.
- **The semantic record is a heading and control inventory**, not a full
  accessibility tree dump: per frame the ledgers hold every `h1`/`h2`, every
  visible button label, the `main` count, the scroll-owner metrics, the
  setup-bubble placement and its hit-test stack. Where a finding needed more
  (focus order, dialog trap, coarse-pointer sizing) it was read from source and
  is cited as such in the report.
- `denied`, `loading` and `fatal` are captured by degrading the mocked HTTP
  boundary; the fixture never reaches a real endpoint in any state.

The design artifacts are opened over `file://`; they are fully self-contained
(fonts, React and every module are inlined in the bundle). The production side
uses the existing `rora-frontend/tests/visual/showcase-polish.fixture` mocked
HTTP boundary — no application data is written, no Verse is created, bound,
sealed or deleted, and no production database is contacted.
