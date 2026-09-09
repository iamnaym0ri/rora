# Phone Overview membership preview redesign — 2026-09-04

## Fixed

- Replaced the phone Overview's selected-subaccount profile card with a compact projection of the canonical Verse membership widget.
- The compact widget now uses the selected Verse hero, native Verse title treatment, visibility, membership role, default/pinned state, and the payload's `headline`/`facts` contract.
- Removed Followers/Following/profile-Post metrics from the compact widget. Its two headline metrics are now Verse members plus the selected recipe's native content type, such as Channels, Works, Entries, Drops, or Posts.
- The compact widget updates from the selected subaccount's Verse membership payload, so changing the Verse changes the hero, identity metadata, and content vocabulary together.
- Kept `Open panel`, `Enter verse`, and the relationship action menu available on the compact surface. `Open panel` still renders the full canonical membership widget in the expandable bottom sheet.
- Made the compact widget flex through all remaining Overview stage height, eliminating the large unused band between the Verse selector and the lower card while preserving the section-wide no-scroll contract.
- Added a nuanced black/grey radial-gradient fallback to Verse selector cards with no configured Verse search banner.
- Corrected the sparse-poll compatibility payload so it no longer treats missing/null values as zero or imports social-profile metrics into an unknown/self Verse.

## Partially available by design

- A rolling/sparse poll response that supplies no Verse-wide counts cannot honestly display a count. In that case the compact widget says that counts will appear when the Verse reports them; it does not fabricate `0` or reuse profile counts.

## Deferred

- None for the requested Overview redesign.

## Verification

- `npx playwright test tests/visual/mobile-overview-phase6.spec.ts` — 10/10 passed across 360×740, 390×844, and 430×932, including fitted-height, banner fallback, recipe-switching, full-panel, and action-sheet coverage.
- `npx playwright test tests/visual/mobile-logic-parity-main.spec.ts --grep "overview:"` — 1/1 passed.
- `NODE_OPTIONS='--import=dotenv/config' DOTENV_CONFIG_PATH=.env npm run test:overview-membership` — 54/54 passed.
- `npm run build` — passed, including the private-data-plane assertion. Vite retained its existing large-chunk advisory.
- `git diff --check` — passed.

## Audit mismatches outside this change

- The complete `mobile-logic-parity-main.spec.ts` run still reports two unrelated stale UI expectations: a topbar-level `Open settings` button and the old `.main-settings-toggle-switch` privacy control. The Overview case from that suite passes after being updated to target the new membership preview.
