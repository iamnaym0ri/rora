# Aesthetic Mobile Messages + Post Focus Swipe Follow-Up

Date: 2026-06-03

## Scope

Polished Aesthetic Verse phone Messages, Post Focus, Composer, and the shared share sheet. This was a frontend-only pass; no backend functions, API request/response contracts, Supabase service signatures, or migrations were changed.

## Fixed

- DM chat bubbles now use the requested flipped left/right side mapping for all left-right DM message rows.
- Room chats now use Main mobile's Discord-style presentation: left-aligned avatar/name/time rows with flat message text instead of right-side bubbles.
- Messages sheets now use a shared native bottom-sheet wrapper with backdrop click-to-close and swipe-down-to-close from the top grip.
- Messages sheets now render on a solid dark panel/backdrop so underlying messages do not show through.
- Create group now uses the same bottom-sheet structure as the other Messages sheets.
- Post Focus action buttons now use `space-around` alignment.
- Post Focus expand button moved to the bottom-right corner of the media hero.
- Post Focus right-swipe now acts as a fast return to Explore, while the explicit back button still unwinds related-post history before returning to the source.
- Composer now supports right-swipe exit; dirty drafts still open the existing discard confirmation.
- Shared `ShareSheetModal` now supports swipe-down-to-close from the top header, including when rendered inside the Aesthetic phone runtime.

## Partially Fixed

- None known.

## Deferred

- None.

## Audit Mismatches

- The worktree already contains unrelated modified and untracked files. This pass intentionally touched only Aesthetic phone UI/routing/tests, the shared share sheet, and this report.
- `src/verseNav.jsx` still has existing hook dependency warnings unrelated to this pass.

## Verification

- `npx eslint src/verses/aestheticPhone/AestheticPhoneMessages.jsx src/verses/aestheticPhone/AestheticPhonePostFocus.jsx src/verses/aestheticPhone/AestheticPhoneComposer.jsx src/verseNav.jsx src/main/components/ShareSheetModal.jsx`
  - Passed with the two existing `src/verseNav.jsx` hook dependency warnings.
- `npx playwright test tests/visual/aesthetic-phone-messages-phase5.spec.ts`
  - Passed: 19 tests.
- `npx playwright test tests/visual/aesthetic-phone-post-focus-phase3.spec.ts`
  - Passed: 16 tests.
- `npx playwright test tests/visual/aesthetic-phone-composer-phase4.spec.ts`
  - Passed: 20 tests.
- `npx playwright test tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts -g "messages default|dm detail|chat composer"`
  - Passed: 3 tests.
- `git diff --check -- rora-frontend/src/verseNav.jsx rora-frontend/src/main/components/ShareSheetModal.jsx rora-frontend/src/main/main.css rora-frontend/src/verses/aestheticPhone/AestheticPhoneMessages.jsx rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx rora-frontend/src/verses/aestheticPhone/AestheticPhoneComposer.jsx rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css rora-frontend/tests/visual/aesthetic-phone-messages-phase5.spec.ts rora-frontend/tests/visual/aesthetic-phone-post-focus-phase3.spec.ts rora-frontend/tests/visual/aesthetic-phone-composer-phase4.spec.ts rora-frontend/tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts`
  - Passed.
- `npm run build`
  - Passed with existing Vite large-chunk warnings.
