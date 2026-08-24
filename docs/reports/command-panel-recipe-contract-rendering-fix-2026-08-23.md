# Command Panel recipe-contract rendering fix

Date: 2026-08-23

## Outcome

The Analytics surface no longer renders concepts a recipe does not declare. In
particular, Reader still renders its valid Verse totals, but it no longer renders
the `Broken down by channel` section or copy explaining that Reader has no
channels.

The renderer is now dimension-generic. A future declared metric dimension can
render without adding a recipe branch to the Command Panel, and an undeclared
dimension produces no section at all.

## Picture evidence reproduced

The supplied Reader screenshot showed two distinct states:

- `Verse totals` was valid and contained Reader metrics such as Topics and Works.
- `Broken down by channel` was structurally impossible, even though its empty
  message correctly said Reader had no channels.

The defect was the existence of the second card, not the wording inside it.

## Architecture audit

The existing architecture was correct until the final UI decision:

1. Recipes declare Command Panel capabilities in
   `diversityCatalog.cjs`, including `metricDimensions`.
2. `buildCommandPanelCapabilities` validates and normalizes that declaration,
   and the compiler emits it under `manifest.runtime.commandPanel.capabilities`.
3. The operational telemetry vocabulary consumes the same canonical recipe
   declaration. Only `channel_hub` declares the `channel` dimension; Reader and
   the other five recipes declare no metric dimension.
4. The telemetry service returns the declared dimension list, labels, applicable
   metrics, and live coordinate labels as data. A Reader response contains
   `dimensions: []` and no sliced rows.
5. The shared Analytics component receives that response without needing to
   know the recipe key.

This is the requested contract-driven model in substance: recipes declare what
exists, the backend supplies values within those declarations, and the shared
panel renders the declaration. It does not require a Reader-specific condition.

## Root cause

The old shared renderer always mounted a channel-breakdown card. When the
`channel` dimension was absent, it changed only the card body to a
`channel-stats-not-applicable` message.

That conflated two different rules:

- A declared measurement with no current value needs an empty/unavailable state.
- An undeclared concept must not create UI structure.

A Phase 4 source contract had also frozen the wrong behavior by explicitly
requiring `channel-stats-not-applicable`.

## Fixed

- Added `declaredMetricBreakdowns`, a pure resolver that creates breakdown
  sections only from declared dimensions and admits only sliced rows whose
  coordinate kind matches that declaration.
- Replaced the hard-coded channel renderer with a declaration-driven loop.
- Preserved a real empty state for a declared dimension that has no recorded
  values yet.
- Removed recipe/channel absence copy from the production renderer.
- Kept Verse-wide totals separate from sliced values.
- Updated telemetry and catalog comments to describe structural omission.
- Replaced the stale Phase 4 expectation with assertions that undeclared
  structure is omitted, stale sliced rows cannot invent a section, and the
  shared renderer contains no literal channel-coordinate branch.
- Added a route-level Playwright regression using the real Reader runtime and
  real Command Panel.
- Deliberately regenerated the Command Panel freeze after the Analytics
  destination gained the new declaration resolver import.

## Verification

- `node backend-logic/tests/commandPanelPhase4.contract.mjs`
  - Passed: 18/18.
- `node backend-logic/tests/analyticsCoordinatesContract.mjs`
  - Passed: 43/43.
  - Confirms only Channel Hub declares a dimension and Reader returns no
    dimension or sliced rows.
- `npx playwright test tests/visual/command-panel-recipe-contract-rendering.spec.ts`
  - Passed: 1/1.
  - Confirms Reader totals render and all channel-breakdown UI is absent.
- `npm run build` in `rora-frontend`
  - Passed.
  - Includes Command Panel operations contract 18/18 and freeze 9,267/9,267.
- `git diff --check`
  - Passed.

The Vite build retained its pre-existing large-chunk warning; it did not produce
a build error.

## Status classification

### Fixed

- Reader no longer exposes a channel concept in Analytics.
- All recipes without a declared metric dimension use the same omission rule.
- Channel Hub continues to be eligible for its declared breakdown.
- The renderer is recipe-neutral and dimension-driven.

### Partially fixed

- None for this request.

### Deferred

- None.

### Audit mismatch

- The Phase 4 test expected an explicit not-applicable channel card. That
  expectation contradicted the recipe contract and the supplied UI requirement;
  it was corrected deliberately.

## Data and contract impact

- No database migration or production data write was needed.
- No HTTP request or response shape changed.
- Existing telemetry value states remain intact; this change affects only
  whether undeclared UI structure is mounted.
