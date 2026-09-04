# Messages phone UI follow-up — 2026-09-04

## Scope

Follow-up refinement of the phone Messages list, Look Into target chooser, message-row selection, list/thread transitions, and the phone inbox height cap. No API, persistence, routing contract, or backend behavior was changed.

## Fixed

### DMs / Look Into rail

- Increased the segmented rail from `82%` to `84%` width, capped at `362px`.
- Increased the outer radius from `12px` to `14px`.
- Increased the active pill and button radii from `8px` to `10px`.
- Preserved the existing sliding active-pill transition.

### Look Into target selection

- Kept the target chooser mounted for its complete 300 ms closing phase instead of removing it immediately.
- The chooser now mounts collapsed, opens on a painted animation frame, and transitions its grid height, opacity, offset, and margin.
- Closing through the toggle, click-out, or Escape uses the same animated path.
- Phone rows still remain on the list until a user/channel target is explicitly selected; only an option click opens the conversation.

### Message selection and actions

- Removed the perceived tap delay by resolving a clean tap on `touchend` rather than waiting for the browser-generated click.
- Added actual synthetic-click suppression so the delayed click cannot immediately reverse the selected state.
- Preserved vertical scrolling, long-press actions, and horizontal swipe-to-reply axis locking.
- Changed the selected-row ellipsis control to a near-transparent black surface with a 12 px backdrop blur and no shadow.
- Increased in-thread avatars from `36px` to `38px` while keeping sender and receiver message bodies aligned.

### Phone Messages geometry and motion

- Removed horizontal stage inset for the phone Messages section only.
- Made the section, layout, and core span the full device width.
- Removed the section, list-pane, core, and conversation-pane outer border radii.
- Increased DM-list avatars from `44px` to `46px`.
- Added directional list/thread entry motion and a lighter rail-content transition.
- Added reduced-motion overrides for the new animations and chooser transitions.

### Inbox

- Increased the phone inbox maximum height from `60dvh` to `64dvh` and matched the runtime measurement cap to the same `0.64` viewport ratio.
- Content-fit shrinking remains unchanged.

## Partially fixed

- None.

## Deferred

- None.

## Audit mismatches

- None found in the requested phone Messages paths.

## Verification

- `npx playwright test tests/visual/mobile-messages-phase3.spec.ts tests/visual/mobile-feed-ui-refinement.spec.ts` — 13 passed.
- Focused follow-up rerun for 390 px list geometry, message tap/actions, Look Into dropdown motion, and inbox height — 4 passed.
- `npx playwright test tests/visual/look-into-native-communication.spec.ts` — 1 passed.
- Targeted source ESLint — 0 errors. The two Playwright files are outside the configured ESLint file set and were reported as ignored warnings.
- `npx vite build` — passed. Existing Rollup large-chunk advisories remain.
- `git diff --check` — passed.
