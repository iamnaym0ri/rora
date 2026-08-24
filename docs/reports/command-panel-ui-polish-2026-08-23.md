# Command Panel UI Polish — 2026-08-23

## Outcome

The Command Panel now has a permanent 18px content inset, a consistent title/body/metadata type hierarchy, complete metric-card rows, framed Analytics and Insights sections, a regular Over Time grid, a first-class Verse Logs destination, and visibly separated operational controls with semantic button states.

No existing request/response payload, Supabase table, service signature, authorization decision, moderation rule, or audit write path changed. The only backend production change is the compiler’s declarative registration of the new embedded `logs` section.

## Fixed

### Shared body spacing and typography

- Confirmed the existing Verse Home content gutter was 18px and promoted it to `--cmd-content-inset` on the shared scrolling body.
- New or existing section content can no longer touch the body wall unless it deliberately escapes the shared body.
- Titles use Space Grotesk with a 28px token computed as exactly twice the 14px Inter body token.
- Primary body copy is white Inter; metadata, labels, subtitles, and timestamps are smaller muted JetBrains Mono.
- Renamed `Things you can do` to `Quick Access`.

### Complete metric rows

- Added a shared complete-row calculation used by Verse Home, Insights, Analytics totals, and channel breakdowns.
- Counts up to seven use one shrinking row. Larger counts choose the widest column count up to seven that divides the cards evenly.
- Prime counts that cannot form complete rows remain one internally scrollable row instead of producing an orphan final line.
- `not_applicable` cards are removed before the column count is calculated, so hidden cards cannot leave a visual hole.
- The seven Verse Home cards, including last activity, now occupy one line at the desktop panel width.

### Insights and Over Time

- Moved the History Window picker and Refresh action opposite the Insights title.
- Replaced the former auto-fit/display-contents Over Time layout with explicit metric-family sections.
- Each history family has a 20%-opacity outer boundary, internal chart cards use the 10%-opacity line, and the layout is an aligned two-column grid.
- An odd final chart spans the full row instead of leaving half a row empty.
- Reduced chart-card and history-family headings to 16px so the graphs no longer compete with section titles.
- Every bar-series viewport owns horizontal scrolling and uses fixed minimum point widths, allowing retained points to accumulate without widening the panel or collapsing labels.

### Verse Logs

- Moved `What you and your moderators have done` out of Insights into a new owner-gated `Verse Logs` rail section.
- Registered the section in the compiler and frontend fallback contract.
- Added a stored-manifest compatibility insertion beside Insights, so existing Verses receive Verse Logs without a manifest rewrite.
- Kept the existing owner/settings capability gate and owner-authorized `/admin/audit` read boundary.
- Updated the copy to state the data boundary accurately: this is a recorded control-audit stream, not runtime error logging or a complete member/event log.

### Analytics

- Replaced the crude `Show 7d` control with the same friendly History Window picker used by Insights.
- Positioned the picker opposite the Analytics title.
- Added separate 20%-opacity section frames for `Verse totals` and `Broken down by channel`.
- Retained 10%-opacity borders for the metric cards inside each section.
- Applied complete-row behavior independently to totals and channel slices.

### Borders, Recipe Controls, and buttons

- Set the shared internal border token to `rgba(255,255,255,0.10)` and the shared external/section token to `rgba(255,255,255,0.20)`.
- Applied the stronger token to the shell boundaries, header, rail, section headline, footer, metric sections, Analytics blocks, history families, audit section, Quick Access, control groups, and audience cards.
- Operational control groups now contain separated 10%-border control-surface cards with 16px group gaps, internal row framing, and divided action footers.
- Neutral buttons now have visible boundaries and hover/pressed feedback.
- Save/create/write submits and primary write actions use a green border and green hover state.
- Archive/delete/destructive actions use a red border and red hover state.
- Resource primary/danger actions use the same semantic write/destructive treatment.

## Partially fixed

- `Verse Logs` presents every entry supplied by the existing owner-control audit endpoint, including its recorded control successes and detected changes. It cannot display general application/runtime errors or unrecorded Verse events because that endpoint does not supply them.

## Deferred

- A complete Verse event log would require an explicit backend event contract that merges or projects runtime errors, ordinary Verse events, and the two existing audit streams. That is a data/retention/security feature, not UI polish, and was not inferred or implemented here.

## Audit mismatches observed

- The existing owner Playwright flow fails before opening the panel: its browser-back guard expects `/verse/command-launcher-proof/feed`, while the mocked runtime reaches `/main/feed`.
- The existing Channel Hub launcher flow expects a Y position of 104–132px, while the current runtime places the launcher higher. This is unrelated to panel body rendering.
- Temporary visual-only telemetry/audit mocks and bypasses were used to inspect all requested desktop states, then fully removed. The final visual test diff only updates the owner section count from 10 to 11.

## Verification

- `npm run test:command-panel-phase2` — passed: operations contract 16/16 and freeze 9,267/9,267.
- `npm run test:command-panel-phase4` — passed: Phase 4 contract 17/17 and Verse Resources contract 130/130.
- `npm run build` — passed: Vite transformed 2,432 modules.
- Targeted ESLint over all changed frontend modules — passed with zero errors; the Playwright spec is intentionally outside the ESLint config.
- Deterministic desktop visual inspection at 1440×900 — passed for Verse Home, Insights, Over Time, Verse Logs, Recipe Controls, and Analytics.
- Complete-row contract examples — passed for 7→7×1, 8→4×2, 14→7×2, 15→5×3, and prime 11→11×1 scrollable.
- `git diff --check` — passed.

## Intentional freeze update

- Added `Verse Logs` to the frozen section inventory and embedded destination behavior.
- Moved the `/verses/:id/admin/audit` destination analysis from Insights into Verse Logs.
- Recorded the new complete-row helper imports for Overview, Insights, and Analytics.
- Regeneration changed only those intentional inventory/destination facts; dynamic templates, intent surface, and matrix summary did not change.

## Files changed

- `backend-logic/verseArch/templateCompiler/commandPanelContract.cjs`
- `backend-logic/tests/commandPanelPhase4.contract.mjs`
- `backend-logic/tests/commandPanelFreeze/destinations.mjs`
- `backend-logic/tests/commandPanelFreeze/frozen/command-inventory.json`
- `backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/commandPanelControlSurface.jsx`
- `rora-frontend/src/blocks/features/commandPanelInsightsSection.jsx`
- `rora-frontend/src/blocks/features/commandPanelMetricGrid.js`
- `rora-frontend/src/blocks/features/commandPanelTelemetrySections.jsx`
- `rora-frontend/src/blocks/features/commandPanelWindowPicker.jsx`
- `rora-frontend/src/commands/commandPanelContract.js`
- `rora-frontend/src/verse-channel-hub.css`
- `rora-frontend/tests/visual/self-verse-command-launcher.spec.ts`
