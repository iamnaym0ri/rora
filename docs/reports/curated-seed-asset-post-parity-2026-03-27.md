# Curated Seed Asset Post-Parity Implementation

Date: 2026-03-27

## Summary

Curated seed assets in Aesthetic Verse were still traveling through a special editorial path even after the earlier normalization work:

- the feed card still had a dedicated seed-only render branch
- the feed still dispatched curated clicks into `OPEN_SEED_ASSET_FOCUS`
- the navigation layer still mounted the custom `seedAssetFocus` modal
- the normal post-focus route only understood numeric post ids, so curated assets could not reuse `/verses/feed/item`
- source metadata was still embedded in the special curated presentation instead of being demoted to a secondary surface

This implementation moves curated seed assets onto the normal post/feed path.

From the user perspective, curated assets now:

- render through the same feed card structure as normal posts
- show Rora identity instead of `@anon`
- open through the normal post-focus route
- use the same post-focus shell instead of the editorial modal
- keep source/license/creator data in a secondary post-focus area instead of dominating the card

## Root Cause

The weird rendering came from a split data contract:

1. The backend normalized curated assets as feed rows, but still treated them as a special editorial species with a separate viewer endpoint and no support in the normal `/verses/feed/item` route.
2. The frontend feed recognized curated assets and sent them into a dedicated feed-card render branch with special styling and curated-only metadata.
3. Clicks on curated assets never entered normal post focus. They always dispatched `OPEN_SEED_ASSET_FOCUS`, which mounted the seed-only modal.
4. When curated rows were incomplete, the post-like fallbacks were weak enough that identity could degrade toward missing-author behavior, which is why `@anon` showed up before normalization locked the author fields to `Rora / @rora`.

## Fixed

### 1. Curated assets now normalize as post-like feed objects

Changed:

- [backend-logic/verseArch/verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js)
- [rora-frontend/src/blocks/features/feedBlock.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\feedBlock.jsx)

What changed:

- curated ids remain stable as `seed:<uuid>`
- curated rows now carry post-like defaults:
  - `createdAt`
  - `likeCount`
  - `commentCount`
  - `saveCount`
  - `viewCount`
  - `author`
  - `media`
  - `text`
- seed media selection still prefers the real image path over brittle thumbnail-first fallback
- feed rendering now sees curated assets as post-like rows instead of a special promo species

### 2. In-feed author identity is now Rora instead of anonymous fallback

Changed:

- [backend-logic/verseArch/verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js)
- [rora-frontend/src/blocks/features/feedBlock.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\feedBlock.jsx)

What changed:

- backend seed normalization now forces author identity to `Rora / @rora`
- frontend feed cards now render the post author label from the normalized author object
- curated assets now show `Rora · @rora` in the normal feed meta slot
- `@anon` is gone from curated seed cards

### 3. Curated assets no longer use the custom editorial modal

Changed:

- [rora-frontend/src/blocks/features/feedBlock.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\feedBlock.jsx)
- [rora-frontend/src/verseNav.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\verseNav.jsx)

What changed:

- feed card clicks for curated assets now emit `OPEN_POST_FOCUS`
- legacy `OPEN_SEED_ASSET_FOCUS` is now rerouted into normal post focus instead of mounting `seedAssetFocus`
- this removes the user-facing editorial-seed modal path from the active navigation flow

### 4. Normal post focus now supports curated seed assets through the normal route

Changed:

- [backend-logic/verseArch/seedAssetModel.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\seedAssetModel.js)
- [backend-logic/verseArch/verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js)
- [rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx)
- [rora-frontend/src/verseNav.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\verseNav.jsx)

What changed:

- `/verses/feed/item` now accepts curated ids in `seed:<uuid>` form
- the backend resolves curated assets through the same route contract used by normal post focus
- seed asset viewer state and event counts now flow into the post-focus payload
- `PostFocusBlock` now has a small internal seed adapter so it can render curated assets in the same shell as normal posts

### 5. Source metadata is demoted to a secondary post-focus area

Changed:

- [rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx)

What changed:

- the main feed card no longer foregrounds source metadata
- post focus now shows a secondary `Source details` section for:
  - source platform
  - creator
  - license
  - credit text
  - original-source link

This keeps source data accessible without making the feed card feel like a stock listing or ad unit.

### 6. Special feed styling was removed from the active curated path

Changed:

- [rora-frontend/src/blocks/features/feedBlock.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\feedBlock.jsx)
- [rora-frontend/src/verse.css](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css)

What changed:

- the feed no longer appends the special `origin-editorial_seed` card class
- curated-only feed card CSS for the old editorial presentation was removed from the active stylesheet path
- curated assets now use the normal feed card structure and rhythm

## Partially Fixed

### 1. The old seed-focus component still exists in the codebase

Status:

- user-facing behavior is fixed
- dead code remains

Details:

- [rora-frontend/src/blocks/features/grunge/seedAssetFocusBlock.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\seedAssetFocusBlock.jsx)
- [rora-frontend/src/blocks/blockPayload.js](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\blockPayload.js)

The old component is no longer on the active feed/navigation path because `OPEN_SEED_ASSET_FOCUS` now routes into post focus, but the component and block mapping were not deleted in this pass.

## Deferred

### 1. Full action-parity for curated assets inside post focus

Status:

- post focus shell parity is implemented
- action parity is intentionally limited

Details:

- curated assets reuse the normal post-focus shell
- curated assets do not expose board-save/comments flows as if they were normal user posts
- the seed adapter keeps the focus experience stable and non-broken rather than pretending unsupported actions exist

This was the correct tradeoff for the current request because the goal was normal rendering/focus behavior, not inventing fake comment or board-save systems for imported seed assets.

## Audit Mismatch

No audit or security contract mismatch was introduced in this change set.

The backend contract change is additive:

- `/verses/feed/item` still supports normal numeric post ids
- it now also accepts curated `seed:<uuid>` ids for post-focus parity

## Files Changed

- [backend-logic/verseArch/seedAssetModel.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\seedAssetModel.js)
- [backend-logic/verseArch/verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js)
- [rora-frontend/src/blocks/features/feedBlock.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\feedBlock.jsx)
- [rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx)
- [rora-frontend/src/verseNav.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\verseNav.jsx)
- [rora-frontend/src/verse.css](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css)

## Verification

Ran:

- `npm --prefix backend-logic run check:syntax`
- `npm --prefix rora-frontend run build`

Results:

- backend syntax check passed
- frontend production build passed

Not run:

- no live browser smoke test against populated curated seed data
- no automated UI integration test for clicking curated items into post focus

## Outcome

Confirmed by implementation:

- curated assets now render through the normal feed card path
- curated assets now open through the normal post-focus route
- the custom central editorial-seed overlay is removed from the active user flow
- source metadata is secondary instead of dominating the card
- `@anon` is gone from curated asset author display because curated rows are normalized to `Rora / @rora`
