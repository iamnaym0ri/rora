# Command Panel Diagnostics Polish — 2026-08-23

## Outcome

Diagnostics now follows the command panel's shared layout and typography contract while presenting operational data in plain language. Each major diagnostics section has a 20%-opacity boundary and internal padding; cards and disclosures use the 10%-opacity internal boundary. Repeated cards use the shared complete-row grid calculation, so the five current checks, three automatic checks, and three history families do not leave partial rows.

No backend service, route, telemetry envelope, database function, or Supabase schema was changed.

## Fixed

### Diagnostics layout

- Added consistent 16px section padding and 16px separation between diagnostics sections.
- Applied `--cmd-line-strong` (`rgba(255, 255, 255, 0.20)`) to section boundaries and `--cmd-line` (`rgba(255, 255, 255, 0.10)`) to cards, hourly rows, fields, and disclosures.
- Reused `metricGridStyle` for current measurements, automatic checks, recent history, claim evidence, and command outcomes. Counts resolve to complete rows instead of auto-fit fragments.
- Reduced command-outcome fields to the six user-relevant outcomes. Raw timing accumulators, observer counters, and duplicate lifecycle counters no longer flood the default view.
- Kept source windows, coverage caveats, percentile context, false-positive guidance, and probe targets available behind clearly labelled disclosures.

### Diagnostics language and status

- Replaced the platform-oriented intro with a one-sentence user-facing purpose.
- Added a short meaning beside every current value.
- Reworded coverage as `covered of expected check-ins`, with a decisive explanation and server count.
- Reworded probes as `Working`, `Slow`, `Not answering`, or an explicit waiting state, with one short sentence explaining the result.
- Replaced raw condition tokens and long default paragraphs with short status copy and friendly evidence labels.
- Reduced history cards to a title, the latest issue value, and a short issue label until expanded.
- Added units to the load-duration measurement.
- Added semantic value tones:
  - measured good: green;
  - measured bad or failed read: red;
  - missing, pending, not installed, or not yet observed: white.
- Preserved words and DOM state attributes alongside colour so colour is not the only status signal.

### Truthfulness mismatch

The renderer previously derived `Nothing looks wrong` from an empty `claims` array. An empty array can also mean rules were withheld because monitoring coverage was unconfirmed or because the Verse did not yet have the required 35 covered history days. The backend already distinguished these states with `claimStatus`; the UI now uses that status directly:

- `nothing_unusual` → `Checks look good`;
- `insufficient_history` → `Still learning this Verse`, including recorded/required days;
- `coverage_unattested` → `Monitoring isn't confirmed`;
- `read_failed` → `Some checks couldn't run`;
- actual claims → red issue count and concise issue copy.

This was a presentation-logic defect, not a telemetry computation defect. No backend change was needed.

### Recipe control clarity

- A control surface no longer falls back to a generic submit label such as `Save` for its heading.
- It prefers a meaningful command label and otherwise derives a readable action from the declared command id. The affected surfaces now read `Edit room` / `Edit current room` and `Edit channel` / `Edit current channel`; `Save` remains the green submit button.

### Choice menus and button intent

- Native command-panel selects and their options use a dark colour scheme, black background, and white text.
- Write/save buttons use green borders and green hover feedback across declarative controls, resources, role saving, owner notes, restorative service actions, and applicable moderation writes.
- Destructive buttons use red borders and red hover feedback across declarative actions, terminal commands, Quick Access, room/resource actions, role removal, service pause/detach, member moderation, Verse lifecycle controls, and library removal.

## Audit and verification

### Diagnostics browser surface

`npx playwright test tests/visual/command-panel-phase7-health.spec.ts`

- 3/3 passed.
- Proves five current cards share one row.
- Proves 20% section and 10% internal border values in computed CSS.
- Proves a measured zero-failure value is green.
- Proves an unrecorded dependency remains white, says `Nothing yet`, and never becomes numeric zero.
- Proves a failed diagnostics read remains red/actionable and produces no metric values.
- Proves native select/options compute to black backgrounds with white option text.

### Backend health logic

- `npm run test:command-panel-phase7`: 8/8 passed.
- `npm run test:command-panel-phase71`: 39/39 passed.
- `npm run test:command-panel-phase72`: 44/44 passed.

These suites cover reconstruction from whole-Verse rows, missing-versus-zero behavior, malformed/unavailable aggregates, heartbeat coverage, 35-day baseline gates, low-volume suppression, read/write rate alerts, current-hour coverage, stale and failed probes, dependency recovery, percentile folding, and the no-score contract. The audit found no backend computation defect requiring a deeper service change.

### Wider command-panel checks

- Focused ESLint: passed with no errors.
- `npm run test:command-panel-phase2`: 9,267/9,267 freeze checks passed; operations isolation and operations contract both passed.
- `npm run test:command-panel-phase4`: 17/17 command-panel checks and 130/130 resource checks passed.
- `npx vite build`: passed; 2,432 modules transformed.
- `git diff --check`: passed.

## Partially fixed

None in the requested scope.

## Deferred

- No production data was written and no live Supabase mutation was run; Diagnostics is a read surface and its computation paths are covered by the focused backend contracts above.
- A full authenticated owner-session mutation tour remains separate from this surface-level diagnostics verification. The requested health logic, empty states, layout, menu styling, and button intent are covered by the focused browser and contract tests.

## Audit mismatches

- The old Phase 7 browser spec still asserted the pre-user-facing provenance dump and the old `Unavailable` wording. Its fixture also modeled a version-1 health envelope while production emits version 3. The harness now models coverage, probe freshness, five current measurements, and `claimStatus`, and the assertions now verify the current user-facing contract.
