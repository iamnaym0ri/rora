# Profile preview, mutual-friends privacy, and responsive parity

Date: 2026-08-25  
Scope: Rora Main profile Verse cards, Verse preview return routing, profile friend projection, and desktop/tablet/phone parity.

## Fixed

### Verse-card interaction affordances

- Removed the hover response from the non-interactive Verse card and its hero media.
- Kept interaction feedback on actual controls only:
  - Like, comment, and share icons use a small transform on hover/focus.
  - Preview Verse uses a bordered/background/raise affordance.
  - The owner ellipsis keeps its own control-level feedback.
- Hover-only rules are gated behind fine-pointer media queries, preventing sticky hover states on touch devices. Active and keyboard focus states remain available.

### Origin-aware preview return

- Profile Verse preview navigation now records a validated profile origin containing:
  - the originating profile route,
  - Verse ID,
  - profile content scroller position,
  - originating card offset within that scroller.
- Exit Preview and the responsive back controls resolve that origin instead of always opening Verse Library.
- Returning to Profile reloads additional Verse-library pages when necessary and restores the exact card/scroll position.
- Verse Library remains the fallback for library-origin previews, missing origin state, or an invalid/external origin path.
- Phone swipe-back from preview uses the same origin resolver.

### Mutual-friends privacy boundary

- Profile friend rows are now projected server-side before enrichment:
  - owners receive their own friend list,
  - authenticated visitors receive only the intersection of their friend IDs and the profile owner's friend IDs,
  - guests receive no friend rows.
- User/profile/presence enrichment runs only for the projected IDs. This prevents a hidden full list from reaching the browser payload.
- Projection is applied to the username resolver, authenticated profile aggregate, and public aggregate.
- Projection fails closed when the viewer's friend-list query cannot be completed.
- Existing friend-list UI is retained, with data-accurate labels (`Mutual Friends`, `Mutual friends`, and the empty state) for other users.

### Responsive parity

- Desktop continues to use the existing right rail, now backed by mutual-friend data for other profiles.
- Tablet exposes the same projected rows through the existing edge drawer.
- Phone exposes the same projected rows through the existing More action and bottom sheet, including a zero-mutuals empty state.
- Touch layouts do not inherit desktop hover behavior.
- Tablet/phone preview back controls are origin-aware and label profile returns correctly.

## Audit mismatch fixed

The live profile audit exposed an existing query mismatch: `fetchProfileVerseLibrary` selected `verses.created_at`, but that column does not exist in the current `verses` schema. The profile endpoint consequently returned 500 before Verse cards could render.

The profile post timestamp now comes from `profile_verse_publications.created_at`, which is the creation timestamp for the profile publication being rendered. The corresponding contract assertion was updated to prevent the invalid Verse-table selection from returning.

No database migration was required or applied.

## Verification

- `node tests/profilePreviewReturnAndMutualFriends.contract.mjs` — passed.
- `node tests/profileVerseLibrary.contract.mjs` — passed.
- `node --check roraArch/mainController.js` — passed.
- `node --check roraArch/contracts/profilePrivacy.js` — passed.
- `node --check roraArch/services/profileVerseLibraryService.js` — passed.
- Targeted frontend ESLint for the changed JSX/utility files — passed with no errors.
- `npx playwright test tests/visual/profile-preview-mutual-friends.spec.ts --reporter=line` — 3 passed:
  - inert card hover, control feedback, and exact profile/card preview return,
  - tablet mutual-friends drawer,
  - phone mutual-friends sheet.
- `npx vite build --mode recon --outDir dist-recon` — passed (existing large-chunk warning only).
- `git diff --check` — passed.

## Partially verified

The first live-data browser pass successfully exposed and confirmed the profile timestamp query mismatch above. A later clean-server live rerun was interrupted by a transient DNS/connect timeout to the configured Supabase host. To keep the responsive and navigation results deterministic, final UI verification used Playwright API fixtures plus the real frontend routing/components. The server projection itself is covered by the pure contract test and syntax checks.

## Deferred / unchanged

- No unrelated profile header, activity, connector, Verse-library, or friends-list styling was redesigned.
- No database schema or migration changes were made.
- No changes were made to friendship creation/removal, profile-visibility decisions, or friend-activity privacy; this pass changes only the friend rows allowed into profile payloads and their presentation labels.
