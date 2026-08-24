# Command Panel phone and tablet parity sweep

Date: 2026-08-23

## Outcome

The refined desktop Command Panel contract now holds at the representative
phone and tablet viewports:

- phone: 390 × 844;
- tablet: 834 × 1112.

The responsive layouts intentionally differ only where dimensions require it:
the phone uses a full-height safe-area plate and horizontally scrollable section
navigation, while the tablet retains the left section rail. Content, visual
hierarchy, controls, state, routing, and confirmation behavior remain shared.

## Fixed

### Phone plate height

The generic action-sheet wrapper retained its `90vh` maximum inside the
full-height phone Command Panel plate. That left a visible empty strip below the
footer even though the outer plate correctly filled the safe viewport.

The Command Panel-owned action-sheet host now removes that generic cap. The
panel fills its plate from header through footer, with the outer safe-area inset
unchanged.

### Responsive complete-row metric grids

Desktop can fit up to seven metric cards in one row. Phone and tablet inherited
that literal column count, which squeezed populated Analytics cards until labels
wrapped one letter per line.

At widths through 1023px, metric families now use two readable columns. An odd
final card spans the complete row, so no half-empty row is introduced. This
applies consistently to Overview/Insights/Analytics metrics and Diagnostics
current checks, probes, history, evidence, and telemetry fields. Time-series
points keep their separate internal horizontal scroll behavior.

### Tablet title/control collision

The History Window controls remained absolutely positioned through part of the
tablet band. At 834px, the left rail reduced the content measure enough for the
controls to overlap the Insights and Diagnostics title.

The existing compact control layout now covers the full tablet band through
1023px. History/filter controls move below the title on phone/tablet and remain
opposite the title on desktop.

## Responsive behavior verified

The permanent browser sweep renders populated telemetry rather than relying on
loading or empty states and checks:

- the panel remains contained by the viewport and fills its overlay plate;
- the shared content body keeps exactly 18px padding on all four sides;
- titles remain exactly twice the body size and use the separate title face;
- all rendered sections avoid an outer horizontal scroller;
- populated metric cards remain at least 130px wide;
- odd metric counts fill the final row;
- Analytics renders its contract-declared channel breakdown;
- accumulated history remains internally scrollable;
- Diagnostics renders good/neutral semantic states, borders, and card spacing;
- phone section navigation is horizontal and tablet navigation retains the rail;
- room and channel edit targets remain select controls with the dark palette;
- Tab completes `#que` to `#questions`;
- Enter deep-links to the selected channel and closes the panel only after the
  route changes;
- Setup invite navigation stays inside the Command Panel;
- service attachment uses the contained internal consent dialog and performs no
  write when cancelled.

## Visual evidence

Representative images are under
`rora-frontend/test-results/recipe-era/self-verse-recipe-construction/`:

- `command-panel-admin-phone-overview.png`
- `command-panel-insights-phone.png`
- `command-panel-analytics-phone.png`
- `command-panel-diagnostics-phone.png`
- `command-panel-service-consent-phone.png`
- `command-panel-admin-tablet-overview.png`
- `command-panel-insights-tablet.png`
- `command-panel-analytics-tablet.png`
- `command-panel-diagnostics-tablet.png`
- `command-panel-service-consent-tablet.png`

## Verification

- `npx playwright test tests/visual/self-verse-command-launcher.spec.ts --grep "keeps desktop visual and behavior contracts"`
  - Passed: 2/2.
  - Exercises the complete phone and tablet parity contract described above.
- `npm run build` in `rora-frontend`
  - Passed.
  - Command Panel operations contract: 18/18.
  - Command Panel freeze: 9,267/9,267.
- `node backend-logic/tests/confirmationBoundary.contract.mjs`
  - Passed: 31/31.
- `git diff --check`
  - Passed.

The Vite build retained its existing large-chunk warning; it did not produce a
build failure.

## Status classification

### Fixed

- Phone footer/plate gap.
- Unreadable desktop-density metric cards on phone and tablet.
- Incomplete responsive metric rows.
- Tablet History Window/title overlap.
- Missing permanent phone/tablet parity coverage for the refined Command Panel.

### Partially fixed

- None.

### Deferred

- None.

### Audit mismatch

- The older combined owner-launcher test contains a synthetic browser-history
  assertion that manually changes the current URL to `/app` before dispatching
  `popstate`. The app resolves that artificial route to `/main/feed`, while the
  assertion expects the original Verse URL. This is outside the responsive
  Command Panel path and was not changed in this sweep. The new viewport tests
  verify the real in-panel channel deep-link path directly on phone and tablet.

## Contract and data impact

- No database changes.
- No endpoint, service, recipe, telemetry, or request/response contract changes.
- Production changes are limited to responsive Command Panel CSS.
- The populated telemetry used by the viewport sweep is test-only fixture data.
