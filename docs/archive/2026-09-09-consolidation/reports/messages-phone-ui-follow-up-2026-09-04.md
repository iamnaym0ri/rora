# Messages phone UI follow-up — 2026-09-04

## Scope

Follow-up refinement of the phone Messages list, Look Into target chooser, message-row selection, list/thread transitions, Main search guidance, and the phone inbox layout. No API, persistence, routing contract, or backend behavior was changed.

## Fixed

### DMs / Look Into rail

- Increased the segmented rail from `82%` to `92%` width, capped at `400px`.
- Replaced the `DMs` label with `Direct messages` and added a live count of the conversations in the DM rail.
- Changed the outer container, active highlight, and both buttons to fully pill-shaped `999px` radii.
- Preserved the existing sliding active-pill transition.

### Look Into target selection

- Kept the target chooser mounted for its complete 300 ms closing phase instead of removing it immediately.
- The chooser now mounts collapsed, opens on a painted animation frame, and transitions its grid height, opacity, offset, and margin.
- Closing through the toggle, click-out, or Escape uses the same animated path.
- Phone rows still remain on the list until a user/channel target is explicitly selected; only an option click opens the conversation.

### Message selection and actions

- Removed the perceived tap delay by resolving a clean tap on `touchend` rather than waiting for the browser-generated click.
- Added actual synthetic-click suppression so the delayed click cannot immediately reverse the selected state.
- Limited that suppression to non-interactive row content. A newly revealed ellipsis, its native details toggle, and its menu actions now remain clickable during the suppression window.
- Excluded native `summary` / `details` action controls from the row touch gesture itself. This removes the remaining race where tapping the ellipsis on an attachment or image message deselected the row before its options could open.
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

- Moved `Mark all read` into the header action group beside select, refresh, and close on phone.
- Expanded the filter rail to the full available toolbar width and redistributed its filter buttons with more breathing room.
- Increased the phone inbox maximum height from `60dvh` to `72dvh`, matched the runtime measurement cap to `0.72`, and raised the phone list viewport cap so three complete notifications remain visible.
- Content-fit shrinking remains unchanged.

### Mobile search guidance

- Replaced the idle users-search guidance with `Search for users in Rora Main.`
- Left-aligned the guidance at the content edge rather than indenting it beneath the search icon.

## Partially fixed

- None.

## Deferred

- None.

## Audit mismatches

- None found in the requested phone Messages paths.

## Verification

- `npx playwright test tests/visual/mobile-messages-phase3.spec.ts tests/visual/mobile-feed-ui-refinement.spec.ts` — 13 passed.
- Focused follow-up rerun for 390 px list geometry, message tap/actions, Look Into dropdown motion, and inbox height — 4 passed.
- Focused second-pass rerun for pill rail/count, live ellipsis actions, search guidance, and the expanded inbox — 4 passed.
- Complete phone Messages regression after the media-message ellipsis fix — 9 passed, including a touch-selected image row whose options menu is checked for open state, stacking, and viewport clipping.
- `npx playwright test tests/visual/look-into-native-communication.spec.ts` — 1 passed.
- Targeted source ESLint — 0 errors. The two Playwright files are outside the configured ESLint file set and were reported as ignored warnings.
- `npx vite build` — passed. Existing Rollup large-chunk advisories remain.
- `git diff --check` — passed.
