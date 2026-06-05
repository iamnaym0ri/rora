# Aesthetic Mobile Profile, Post Focus, and Activity Polish Report

Date: 2026-06-03

## Scope

Polished the Aesthetic Verse mobile profile/post viewing flow and activity notifications based on the latest UX pass:

- Profile grid post taps should open a vertical, Instagram-like post feed instead of Post Focus.
- The vertical profile post feed must have a working back button.
- Feed/Activity Post Focus should return to the previous screen, not always Feed.
- Post Focus related posts should render vertically in a Pinterest-like masonry layout.
- Comments should open cleanly from the profile post comment icon.
- Post Focus media/post switching should reset smoothly.
- Activity notifications should be time grouped and show actor profile pictures where available.

## Fixed

- Added a profile-local vertical post viewer in `rora-frontend/src/verses/aestheticPhone/AestheticPhoneProfile.jsx`.
  - Profile Posts, Boards, and Saved grid taps now open an in-profile vertical feed.
  - The tapped item is promoted to the first visible item so the open action feels immediate.
  - The viewer uses native vertical scrolling and per-post horizontal media snapping.
  - The viewer has a visible back button and Escape/history handling.

- Fixed the profile vertical viewer back button hit target in `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`.
  - The Aesthetic phone topbar was still above the fixed viewer because the viewer is mounted inside `.av-phone-content`.
  - `.av-phone-content:has(.av-phone-profile-post-viewer)` now raises the content stack while the viewer is mounted, so the viewer owns touch/click handling.

- Polished profile post comments in `AestheticPhoneProfile.jsx` and `verse-aesthetic-phone.css`.
  - The inline comment icon now opens and closes comments.
  - Comment loading/error/empty states are local to each post.
  - The comments section uses a small native-feeling open animation.

- Updated Post Focus return behavior in `rora-frontend/src/verseNav.jsx`.
  - Opening Post Focus now records the current phone route/tab as `postFocusReturnTo`.
  - Closing Post Focus returns to that previous route, including Activity, instead of forcing `/feed`.
  - Existing return state is preserved when switching between related posts while already inside Post Focus.

- Polished Post Focus switching in `rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx`.
  - Media index and gallery scroll reset when the active post changes.
  - Related post IDs are normalized across `id`, `postId`, and `post_id`.
  - The route open animation helps post transitions feel less abrupt.

- Converted Post Focus related posts to a vertical masonry layout.
  - `data-role="related-masonry"` marks the related section for visual coverage.
  - CSS uses a two-column vertical grid with varied card heights to match the Pinterest-like expectation.

- Cleaned Activity notification rows in `rora-frontend/src/verses/aestheticPhone/AestheticPhoneActivity.jsx`.
  - Existing time grouping is preserved.
  - Rows now prefer actor/subaccount profile pictures before falling back to post media or an initial.
  - Row/thumb styling was tightened for cleaner notification cards.

- Extended `rora-frontend/tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts`.
  - Added coverage for profile tab counts, profile vertical viewer scroll, comment icon opening, and viewer back behavior.
  - Added coverage for Activity -> Post Focus -> back returning to Activity.
  - Added coverage for related masonry shape and actor profile image display.

## Partially Fixed

- None.

## Deferred

- No backend/API changes were made.
- No Supabase migrations were needed.
- No unrelated Main mobile UI files were modified by this polish pass.

## Audit Mismatches / Existing Risk

- `rora-frontend/src/verseNav.jsx` still reports two broad `react-hooks/exhaustive-deps` warnings in the surrounding navigation handler/effect. They are not new errors from this pass.
- The repository worktree contains many pre-existing modified and untracked files, including the Aesthetic phone implementation directory. This report only covers the files listed above.

## Verification

- `npm run test:visual -- tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts`
  - Result after final stack fix: `19 passed`.
  - Earlier in the pass, this suite exposed the profile viewer stack issue as `18 passed, 1 failed`; after the CSS stack fix, the full suite was rerun cleanly.

- `npm run test:visual -- tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts -g "profile post tabs show counts and grid opens vertical native post feed"`
  - Result after final stack fix: `1 passed`.

- `npx eslint src/verses/aestheticPhone/AestheticPhoneProfile.jsx src/verses/aestheticPhone/AestheticPhonePostFocus.jsx src/verses/aestheticPhone/AestheticPhoneActivity.jsx src/verseNav.jsx`
  - Result: `0 errors, 2 warnings`.
  - Warnings are the existing broad hook dependency warnings in `verseNav.jsx`.
