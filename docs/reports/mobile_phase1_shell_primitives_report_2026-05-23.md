# Mobile Phase 1 Shell Primitives Report

Date: 2026-05-23  
Scope: Rora frontend phone shell foundation below 600px.  
Instruction source: `docs/parking3.md`.

## Summary

Implemented Phase 1 of the mobile UI build as a phone-only shell foundation. The work adds an explicit Main phone mode below 600px, safe-area and keyboard inset infrastructure, a compact mobile topbar, a phone-styled bottom dock, a reusable mobile overlay/sheet/drawer/action primitive layer, and mobile search/inbox/composer shell handling wired to existing MainShell and MainContext state.

No backend code was edited for this implementation. No new API calls were added. Existing Auth, axios, CSRF, session, legal consent, MainContext, and MainShell ownership boundaries were preserved.

## Files Changed

Frontend shell files:

- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/components/MainInboxOverlay.jsx`
- `rora-frontend/src/main/composer/MainComposerOverlay.jsx`

Frontend CSS files:

- `rora-frontend/src/main/main.css`

Frontend mobile primitives/hooks:

- `rora-frontend/src/main/mobile/useMobileViewport.js`
- `rora-frontend/src/main/mobile/useKeyboardInset.js`
- `rora-frontend/src/main/mobile/useBodyScrollLock.js`
- `rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx`

Frontend test files:

- `rora-frontend/tests/visual/mobile-shell-phase1.spec.ts`

Docs/report files:

- `docs/reports/mobile_phase1_shell_primitives_report_2026-05-23.md`

Backend files:

- None changed by this implementation.

Note: the worktree already contained unrelated dirty backend, migration, `index.css`, and Verse Creator changes before this task. Those were not modified as part of Phase 1.

## Components And Hooks Added

- `useMobileViewport`
  - Detects Main phone mode with `(max-width: 599.98px)`.
  - Does not modify `MAIN_TABLET_MEDIA_QUERY`.

- `useKeyboardInset`
  - Uses `window.visualViewport` where available.
  - Computes native keyboard inset.
  - Exposes `keyboardOpen` and `keyboardInset`.
  - Updates `--mobile-keyboard-inset` on the Main shell root.
  - Falls back to `0px` when `visualViewport` is unavailable.

- `useBodyScrollLock`
  - Locks body/html scrolling while mobile overlays are active.
  - Restores prior inline overflow/touch-action values on cleanup.

- `MobileOverlayStack`
  - Phone overlay host with a predictable mobile layer.

- `MobileBottomSheet`
  - Reusable black/glass bottom sheet with scrim, handle, header, close button, scroll body, and safe-area support.

- `MobileDrawer`
  - Reusable phone drawer primitive with left/right support, scrim, header, and scroll body.

- `MobileActionSheet`
  - Reusable action sheet primitive with primary/destructive/cancel variants.

## CSS Strategy

All new phone CSS lives in `rora-frontend/src/main/main.css`.

The phone CSS is scoped through both:

- `@media (max-width: 599.98px)`
- `.main-shell-root.is-phone`

No Phase 1 phone CSS was added to:

- `rora-frontend/src/index.css`
- `rora-frontend/src/App.css`

Main phone tokens added:

- `--mobile-safe-top`
- `--mobile-safe-bottom`
- `--mobile-safe-left`
- `--mobile-safe-right`
- `--mobile-topbar-height`
- `--mobile-dock-height`
- `--mobile-keyboard-inset`
- `--mobile-overlay-z`
- `--mobile-dock-z`
- `--mobile-topbar-z`
- mobile black/glass/border/accent tokens

## Phone Root Marker

The Main shell root now uses:

- `.main-shell-root.is-phone`
- `data-main-phone="true"`

The marker is active only when `useMobileViewport()` matches `(max-width: 599.98px)`.

The new Playwright tests verify:

- marker active at `360x740`, `390x844`, and `430x932`
- marker inactive at `600x960`

## State Ownership Preserved

MainShell still owns:

- search open/query/results/loading state
- inbox open state and `useMainInbox`
- composer shell trigger
- top chrome and bottom dock
- section metadata
- verse settings shell state
- presence heartbeat

MainContext still owns:

- active section
- composer open state
- profile navigation
- verse browse state
- inbox focus intent

Auth still owns:

- session state
- legal consent state
- session timeout behavior

VerseNav remains untouched and continues to own `/verse/:verseName/*`.

## API Changes

None.

No new API calls were added. Mobile search, inbox, and composer use the existing MainShell state and existing code paths.

## Backend Changes

None.

No backend files were edited for this implementation.

## Confirmation

- No backend files changed by Phase 1.
- No new API calls added.
- `MAIN_TABLET_MEDIA_QUERY` was not modified.
- `index.css` and `App.css` were not used for Phase 1 phone rules.
- Existing desktop/tablet screenshots were not updated.
- Desktop/tablet snapshots were not intentionally changed.
- LegalConsentOverlay remains above mobile shell layers because the existing legal gate z-index is higher than the mobile shell z-index map and Auth suspends children while the gate is visible.

## Tests Added And Run

Command:

```bash
npx playwright test tests/visual/mobile-shell-phase1.spec.ts
```

Result:

- Passed.
- `6 passed`.

Covered:

- MainShell phone render at `360x740`
- MainShell phone render at `390x844`
- MainShell phone render at `430x932`
- no horizontal overflow checks
- phone root marker active below 600px
- phone root marker inactive at 600px
- mobile topbar visible
- mobile dock visible and safe-area variables present
- mobile search sheet opens/closes
- overlay stack locks body scroll
- inbox overlay opens/closes in mobile mode
- composer opens/closes in mobile mode
- legal gate renders above shell layer

Command:

```bash
npx eslint src/main/mobile/useMobileViewport.js src/main/mobile/useKeyboardInset.js src/main/mobile/useBodyScrollLock.js src/main/mobile/MobileOverlayPrimitives.jsx src/main/MainShell.jsx src/main/components/MainInboxOverlay.jsx src/main/composer/MainComposerOverlay.jsx tests/visual/mobile-shell-phase1.spec.ts
```

Result:

- Passed with warnings only.
- Existing warning remained in `src/main/composer/MainComposerOverlay.jsx` for a pre-existing hook dependency.
- The Playwright spec is ignored by the current ESLint config.

Command:

```bash
npm run lint
```

Result:

- Failed due to pre-existing repo lint errors outside the Phase 1 files.
- New mobile files did not appear in the lint error output.

Representative existing lint failures:

- `src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`: `verseId` undefined.
- `src/blocks/features/ownerSetupBlock.jsx`: unused `_e`.
- `src/main/sections/FeedSection.jsx`: unused share variables/functions.
- `src/main/sections/ProfileSection.jsx`: unused variables.
- `src/main/sections/VersesSection.jsx`: unused variables.
- `src/verseContext.js`: conditional hook calls.
- `vite.config.js`: `process` not defined.

Command:

```bash
npx playwright test tests/visual/main-shell.spec.ts tests/visual/tablet-layout.spec.ts
```

Result:

- Failed.
- `27 failed`.

Observed reasons:

- Multiple existing desktop/tablet snapshots are missing on this machine; Playwright reported "A snapshot doesn't exist" and wrote actual images under `test-results`.
- `main-shell-3840x2160` timed out while generating a new screenshot expectation.
- Tablet feed pagination assertion did not observe additional cards after scroll in the allotted time.
- Tablet scaling guard tests timed out while waiting for expected flex direction assertions.

No desktop/tablet snapshots were updated.

## Tests Not Run

Additional visual suites for messages/profile/verses were not run after the required desktop/tablet regression suite failed broadly due missing snapshot baselines and existing tablet test issues. Running more visual suites would not provide clean pass/fail signal until the current visual baseline setup is repaired.

## Known Risks

- This phase intentionally does not convert Feed, Messages, Verse Hub, Profile, Overview, or Verse runtime internals to mobile layouts.
- Existing section internals may still be cramped on phone until later phases convert each section.
- Browser-back overlay behavior is intentionally conservative; Escape, close buttons, scrim close, and existing overlay close behavior are supported, but Phase 1 does not push overlay history entries.
- Existing visual regression baselines are incomplete on this machine, so desktop/tablet visual protection could not be proven through snapshot passes.
- The repo has unrelated dirty backend/migration/frontend files that were present before this task.

## Phase 2 Feed Instructions

Phase 2 should build `/main/feed` phone layout on top of the Phase 1 shell instead of creating another mobile shell.

Use:

- `.main-shell-root.is-phone`
- `data-main-phone="true"`
- mobile safe-area variables
- `--mobile-topbar-height`
- `--mobile-dock-height`
- `--mobile-keyboard-inset`
- `MobileBottomSheet` for feed composer/comment/share/friends actions where appropriate
- `MobileDrawer` for friends corner or filter surfaces if a drawer is more ergonomic
- `useBodyScrollLock` only for true overlays

Phase 2 should not:

- modify `MAIN_TABLET_MEDIA_QUERY`
- add phone rules to `index.css` or `App.css`
- duplicate MainContext active section state
- add new backend endpoints unless a specific verified blocker exists
- rewrite Feed internals beyond the mobile feed slice

Recommended Phase 2 acceptance:

- feed stream scrolls cleanly at 360, 390, and 430 widths
- bottom dock does not cover feed controls
- friends corner has a phone-specific sheet/drawer
- post/comment/share actions are reachable with native keyboard open
- feed mobile tests are added beside `mobile-shell-phase1.spec.ts`
