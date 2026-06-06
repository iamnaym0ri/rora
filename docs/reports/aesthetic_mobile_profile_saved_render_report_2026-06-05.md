# Aesthetic Mobile Profile And Saved Rendering Report - 2026-06-05

## Scope

Investigated why Aesthetic Verse mobile profile posts and saved posts appeared not to render in production. Focused on the mobile profile UI, profile post endpoint, board saves, and production-backed Aesthetic data.

## Production Findings

- Not a global profile-post delivery outage:
  - Production-backed handler check for `subAccId=22` returned profile `200`, `postsCount=1300`, and renderable post media from `/verses/users/subacc/:id/posts`.
  - The sampled viewer profile `subAccId=213` returned profile `200` but `postsCount=0`, no boards, and no saved posts. That is a real empty state, not a render failure.
- Not a global board-save delivery outage:
  - Production-backed `/verses/boards` for `subAccId=1` returned boards with preview items and renderable media.
  - `subAccId=23` has an empty board, so saved content is correctly empty there.
- Actual saved-tab weakness:
  - Mobile profile previously derived `Saved` only from `/verses/boards` preview `items`.
  - That made saved posts incomplete and fragile: no true saved-post collection, preview-limited results, and empty UI whenever board previews were absent or sparse.

## Fixed

- Added `verseModel.listSubAccountSavedPosts` in `backend-logic/verseArch/verseModel.js`.
  - Reads profile-owned `verse_boards`.
  - Walks `verse_board_items`.
  - Fetches the referenced `rora_posts`.
  - Dedupes posts and preserves `boardTitle`, `boardId`, and `savedAt`.
- Added `getSubAccountSavedPosts` in `backend-logic/verseArch/verseService.js`.
  - Reuses profile privacy checks.
  - Includes private boards only for the profile owner.
  - Filters returned posts through existing private-account visibility logic.
- Registered additive route:
  - `GET /verses/users/subacc/:subAccId/saved`
- Updated `AestheticPhoneProfile.jsx`.
  - Loads saved posts from the new endpoint.
  - Keeps board-preview saved rows as a rollout fallback.
  - Separates saved loading/error state from boards loading/error.
- Added/updated Playwright mocks and a focused saved-tab test.

## Partially Fixed / Deferred

- Profile posts for a user with no authored Aesthetic posts still render as an empty state. Production check showed this is real data absence for the sampled viewer, not a backend failure.
- The new saved endpoint currently returns an initial page only; mobile profile has no saved-tab infinite scroll yet.

## Audit Mismatch

- The old mobile saved tab label implied a saved-post grid, but the implementation only sampled board previews. The new endpoint aligns the UI with the product meaning: posts saved into Aesthetic boards.

## Verification

- `node --check verseArch/verseModel.js`
- `node --check verseArch/verseService.js`
- `node --check verseArch/verseController.js`
- `npx eslint src/verses/aestheticPhone/AestheticPhoneProfile.jsx tests/visual/aesthetic-phone-you-phase6.spec.ts tests/visual/aestheticPhonePhase7Mock.ts tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts`
  - No errors; TS visual spec files are outside the ESLint config and were reported as ignored warnings.
- Production-backed handler check:
  - `subAccId=1` saved endpoint returned 4 saved posts with media and board labels.
  - `subAccId=23` and sampled `subAccId=213` correctly returned zero saved posts.
- `npx playwright test tests/visual/aesthetic-phone-you-phase6.spec.ts --grep "Profile saved tab|profile route renders real You profile"`
  - 4 passed.
- `npx playwright test tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts --grep "feed author tags"`
  - 1 passed.
- `git diff --check` on touched files passed.
