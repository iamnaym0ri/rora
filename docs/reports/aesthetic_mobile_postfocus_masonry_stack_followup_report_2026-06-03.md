# Aesthetic Mobile Post Focus Masonry + Stack Follow-Up

Date: 2026-06-03

## Scope

Polished the Aesthetic Verse phone UI around feed cards, composer publishing, and Post Focus navigation. This pass was frontend-only and did not change backend request/response contracts or Supabase service signatures.

## Fixed

- Feed media tiles now place both engagement pills at the top right: likes and comments share the same compact stat group, leaving captions cleaner and reducing bottom overlap risk.
- The create-post publish button is centered in its header slot on phone.
- Post Focus now scrolls as a full page instead of trapping scrolling inside the related-post area. The hero and detail drawer participate in one page scroll, closer to the Pinterest-style interaction requested.
- Related posts in Post Focus now use a compact two-column masonry layout with tighter gaps and varied aspect ratios instead of a sparse strip/grid.
- Opening a related post from Post Focus now pushes the current post onto a small phone-only post stack. The back button unwinds through previous focused posts before returning to the original feed/explore source.
- Right-swipe on Post Focus now invokes the same back behavior as the back button, while avoiding accidental triggers during horizontal gallery swipes or sheet/viewer interactions.
- Post Focus route transitions were smoothed with a lighter rise/scale animation, remounting on post id change, and scroll reset on focused-post changes.
- Shell scroll reset was adjusted so returning from Post Focus can preserve feed scroll instead of being immediately reset by the generic tab-change effect.

## Partially Fixed

- None known in this pass.

## Deferred

- None.

## Audit Mismatches

- The worktree contains many unrelated pre-existing modified and untracked files. This pass only intentionally touched Aesthetic phone UI/routing/test/report files and did not revert unrelated work.
- `verseNav.jsx` already carries existing hook dependency warnings outside the focused Post Focus changes. They remain unchanged.

## Verification

- `npx eslint src/verses/aestheticPhone/AestheticPhonePostFocus.jsx src/verses/aestheticPhone/AestheticPhoneFeed.jsx src/verses/aestheticPhone/AestheticPhoneShell.jsx src/verseNav.jsx`
  - Passed.
  - Existing warnings remain in `src/verseNav.jsx` for hook dependency arrays.
- `npx playwright test tests/visual/aesthetic-phone-post-focus-phase3.spec.ts`
  - Passed: 16 tests.
- `npx playwright test tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts`
  - Passed: 9 tests.
- `git diff --check -- rora-frontend/src/verseNav.jsx rora-frontend/src/verses/aestheticPhone/AestheticPhoneFeed.jsx rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx rora-frontend/src/verses/aestheticPhone/AestheticPhoneShell.jsx rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css rora-frontend/tests/visual/aesthetic-phone-post-focus-phase3.spec.ts`
  - Passed.
- `npm run build`
  - Passed.
  - Existing Vite large-chunk warnings remain.
