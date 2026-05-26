# Rora Mobile UI Phase 2 Feed Implementation Report

Date: 2026-05-23  
Scope: Phase 2 from `docs/parking3.md`  
Primary route: `/main/feed` on phone viewports only

## Summary

Phase 2 is implemented as a phone-only feed layer on top of the Phase 1 mobile shell primitives. The work makes `/main/feed` usable at phone widths without changing the desktop or tablet feed behavior, without adding backend calls, and without changing existing request/response contracts.

The implementation keeps the existing FeedSection data flow, packet renderers, like/comment/save/share/enter actions, Friends Corner data, and overlay contracts. Mobile behavior is activated from `useMobileViewport()` and CSS is scoped behind both `@media (max-width: 599.98px)` and `.main-shell-root.is-phone`.

## Files Changed

- `rora-frontend/src/main/sections/FeedSection.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/tests/visual/mobile-feed-phase2.spec.ts`
- `docs/reports/mobile_phase2_feed_report_2026-05-23.md`

## Fixed

### Phone Feed Stream

- Added phone detection in `FeedSection.jsx` with `useMobileViewport()`.
- Added a phone-only `is-phone-feed` section marker.
- Added `is-phone-single-column` to the joined feed grid on phones.
- Reused the existing packet list, feed loading state, feed error state, empty state, and load-more controls.
- Kept tablet behavior on the existing `MAIN_TABLET_MEDIA_QUERY` path.
- Kept desktop two-column feed rendering unchanged.

### Mobile Feed Cards

- Added a `mobileMode` prop to `JoinedVerseMediaTile`.
- Added a phone-specific card marker: `is-mobile-feed-card`.
- Retained existing card actions and handlers:
  - like
  - comments
  - save
  - share
  - enter verse
  - author/profile navigation
  - mention navigation
  - overlay open behavior
- Added phone CSS for compact author rows, verse pills, captions, media, action buttons, renderer cards, fallback cards, summary widgets, and recommendation widgets.

### Bottom-Dock-Safe Scrolling

- Made the phone feed stream an internal scroll surface.
- Added bottom padding tied to Phase 1 shell variables:
  - `--mobile-dock-height`
  - `--mobile-safe-bottom`
- Verified no horizontal overflow at `360x740`, `390x844`, and `430x932`.

### Mobile Comments Detail

- Converted tile comments into a phone-only fixed bottom sheet when open.
- Added a mobile comments header with close action and comment count.
- Added a scrim behind the active comment sheet.
- Preserved the existing comment list, reply target, composer state, and submit handler.
- Added keyboard-safe spacing using `--mobile-keyboard-inset`.

### Mobile Friends Corner

- Reused the existing Friends Corner content and data source.
- Kept the permanent Friends Corner aside hidden on phones.
- Added a phone header button that opens Friends Corner in `MobileBottomSheet`.
- Reused existing friend expansion, unseen state, friend post loading, friend post open behavior, and friend activity rows.
- Locks body scroll while the phone Friends Corner sheet is open through `useBodyScrollLock()`.
- Closes the mobile Friends Corner sheet after opening a friend post from the sheet.

### Empty, Loading, and Error States

- Phone feed empty/loading/error states now inherit phone-only sizing and dock-safe spacing.
- Friends Corner empty/loading/error states remain driven by the existing friends state.
- The new visual spec covers the feed empty state explicitly.

### Visual Coverage

Added `rora-frontend/tests/visual/mobile-feed-phase2.spec.ts` covering:

- phone feed layout at `360x740`
- phone feed layout at `390x844`
- phone feed layout at `430x932`
- one-column grid enforcement
- internal feed scrolling
- media/card width safety
- no horizontal overflow
- action row visibility above the bottom dock
- comments sheet visibility and composer viewport safety
- Friends Corner mobile sheet open/close
- feed empty state above the bottom dock

## Guardrails Preserved

- Did not modify backend code.
- Did not add or change API calls.
- Did not change Supabase contracts.
- Did not change `MAIN_TABLET_MEDIA_QUERY`.
- Did not add phone rules to `rora-frontend/src/index.css` or `rora-frontend/src/App.css`.
- Did not update desktop or tablet snapshots.
- Did not intentionally alter PC or tablet layouts.
- Phone CSS is scoped with:
  - `@media (max-width: 599.98px)`
  - `.main-shell-root.is-phone`

## Verification

Passed:

```bash
npx playwright test tests/visual/mobile-feed-phase2.spec.ts
```

Result:

```text
5 passed (1.8m)
```

Passed:

```bash
npx playwright test tests/visual/mobile-shell-phase1.spec.ts
```

Result:

```text
6 passed (1.9m)
```

Passed:

```bash
git diff --check -- rora-frontend/src/main/sections/FeedSection.jsx rora-frontend/src/main/main.css rora-frontend/tests/visual/mobile-feed-phase2.spec.ts
```

Result: no whitespace errors.

Not fully passing:

```bash
npx eslint src/main/sections/FeedSection.jsx tests/visual/mobile-feed-phase2.spec.ts
```

Result:

```text
src/main/sections/FeedSection.jsx
  1047:10  error  'shareTargetsError' is assigned a value but never used
  1048:10  error  'sharingFriendId' is assigned a value but never used
  1416:9   error  'loadShareTargets' is assigned a value but never used
  1644:9   error  'sharePacketToFriend' is assigned a value but never used

tests/visual/mobile-feed-phase2.spec.ts
  warning  File ignored because no matching configuration was supplied
```

These lint errors are existing unrelated FeedSection share-target dead code. They were not changed for Phase 2 because the phase instructions were mobile UI focused and asked not to change unrelated systems.

## Deferred

- Desktop/tablet visual snapshot refresh remains deferred. Phase 2 intentionally did not update any desktop or tablet snapshots.
- The existing FeedSection share-target lint cleanup remains deferred because it is outside the mobile feed UI scope.
- Hardware-device keyboard validation is still recommended later. The implementation is wired to Phase 1 keyboard inset variables and is covered by viewport-safe Playwright checks, but real iOS/Android keyboard behavior should be verified during device QA.

## Audit Mismatch Items

- ESLint ignores the new Playwright visual spec because the current ESLint configuration does not include that test file pattern. The test still runs and passes through Playwright.
- Repo worktree contains many pre-existing unrelated backend, migration, documentation, and frontend changes. Phase 2 changes were limited to the feed/mobile files listed above.

## Next Phase Notes

- Reuse `isPhoneFeedLayout`, `MobileBottomSheet`, and `useBodyScrollLock` patterns for later route-specific phone panels.
- Continue keeping phone CSS inside `main.css` with `.main-shell-root.is-phone` and the phone media query.
- Keep route-specific Playwright specs focused on the three required phone viewports and no-horizontal-overflow assertions.
