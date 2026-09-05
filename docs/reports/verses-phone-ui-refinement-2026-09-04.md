# Verses phone UI refinement — 2026-09-04

## Scope

Refined the phone Verses Hub, Verse Library, and owned-Verses experiences while preserving the existing Verse APIs, preview routes, creation flow, and desktop/tablet behaviors. The change also aligns the shared Verses search surface with the active Joined, Library, or Owned collection.

## Fixed

### Stable Verses identity and local titles

- Kept the global masthead as `Rora.Verses` throughout the Verses section, including Library mode and its search sheet.
- Renamed the phone navigation item from Discover to Library.
- Made `The Verse Library` the local Library heading and matched its phone typography to the desktop Browse Library UI instead of the Rora script font.
- Kept `Verse Hub` and the personalized owned-Verses heading as the other local section titles.
- Restyled the personalized owned heading in the thin display-name script, removed its gradient, and added the live `Owned Verses: N` count.

### Phone shell and segmented navigation

- Removed Verse artwork from the phone Hub shell background in every Hub mode; Verse imagery remains on cards and the dedicated preview route.
- Expanded the phone Verses section to the viewport edges and removed its outer radius.
- Rebuilt Joined, Library, Owned, and Create as one four-way pill rail with a smoothly translated active indicator.
- Replaced the previous Joined, Discover, and Owned glyphs with distinct joined-status, books/library, and owner/crown icons.
- Added reduced-motion fallbacks for the rail and section transitions.

### Verse Library layout

- Moved the template filter beside the Library title and removed the redundant `Template or recipe` metadata.
- Gave the select and native option list an explicit dark color scheme and replaced the browser arrow with a consistently aligned custom chevron.
- Strengthened shelf headings so they read as section titles.
- Aligned every phone Library shelf heading to the cards' 10px leading inset instead of the viewport edge.
- Sized horizontal cards to `95vw` with a narrow gap so the next card peeks into view as a swipe cue.
- Added per-shelf fading position dots and compact bordered previous/next controls; both swipe and button scrolling update the same active-slide state.
- Added a short, clean stage transition when changing sections.

### Card overlays and ordering

- Standardized card badges on transparent, blurred surfaces with thin white borders.
- Kept the favourite star borderless and transparent, and increased its visual size.
- Added instance-aware priority handling for self-Verses.
- Joined, Library, and Owned collections now order the default Verse first, favourites second in newest-favourited-first chronology, and all remaining Verses alphabetically.
- Added one service-owned, unified favourite-order list so chronology remains stable across predefined keys and created Verse IDs after reloads.
- Favourite changes optimistically update local Joined, Library, directory, recommendation, detail-sheet, and Owned state before the request finishes, so the card moves to the top of its favourite group the moment it is selected.
- Unfavouriting is optimistic too: the card leaves the favourite group immediately and stale settings snapshots cannot promote it again while the request is in flight.
- Kept predefined favourites key-scoped even when their rows carry database IDs, while created Verses remain instance-ID-scoped so sibling Verses from one template never share favourite state.
- Forwarded the unified chronology through the joined-list fallback loader and the shared desktop/phone priority sorter as well as the primary Hub response.
- Failed favourite requests restore the previous membership, order, card flags, and overlay state.
- Leaving a Verse removes its unified ordering token along with the existing favourite membership coordinates.

### Unified Verse likes

- Added a heart action beside the existing Favourite action on every phone Verse card, including Joined, Library, recommendation, and Owned cards.
- The heart updates optimistically, fills red with a short pop animation, and shows a matching red hero indicator only while liked. When both states are active, the heart indicator sits directly left of the favourite star; both hero icons float directly on the artwork without borders, backgrounds, or blur plates.
- Unified Hub like hydration across predefined `verse_likes` and instance-scoped `profile_verse_likes`, so liking a published Verse from somebody's Rora Main profile is reflected on that same Verse's Hub card after navigation.
- Preserved the identity boundary between an entire Verse and an ordinary post inside that Verse; post likes do not silently become Verse likes.
- Predefined and self-Verse likes both continue through the canonical recommendation-event path. Predefined like writes are now awaited before returning, ensuring the taste signal and recommendation snapshot invalidation complete reliably.
- Reused the established instance identity (`verse:{verseId}`) and profile like endpoint, avoiding duplicate likes or double-counted recommendation signals.
- Added a reduced-motion fallback for the new heart animation.

### Scoped Verses search

- Joined searches only the user's joined Verses.
- Library searches the complete discoverable Verse catalogue.
- Owned searches only the user's owned Verses.
- Each scope has matching placeholder and left-aligned guidance copy.
- Unified the query state across all three Verses scopes and eagerly synchronizes scope changes, preventing a quick tab-to-search tap from querying the previous collection.
- Empty-query synchronization no longer closes a newly opened phone search sheet.

### Preview actions and return continuity

- Added `Preview verse` to every Joined and Owned phone card overflow sheet.
- Stored the exact Joined, Library, or Owned origin in preview navigation state, including previews opened from scoped search.
- Preview back actions now restore the originating Verses view instead of defaulting to the Hub.
- Standardized the phone preview hero frame, transparent chrome, details surfaces, drawer, scrim, and persistent bottom navigation on the desktop preview's 11px glass blur strength.
- Removed the title/details-row panel chrome entirely while retaining the independently blurred details button.
- Removed phone section paint containment and named dock capture on the preview route; both were creating backdrop roots that prevented the hero frame and persistent dock from sampling the Verse artwork. The shared 11px blur token now lives at their common shell scope.

### Phone Verse creator

- Shifted the full-screen creator to a nuanced near-black surface.
- Rebuilt Set the Scene as a tall phone-shaped preview with a smaller centered inset hero so the background remains visible, plus a top-left Verse name and overlaid Enter Verse affordance.
- Consolidated Hero, Background, and Verse banner selectors into one three-way rail.
- Reduced only the description placeholder typography so the complete prompt fits at rest while user-authored overflow remains scrollable.
- Vertically aligned the creator title and close control.
- Replaced the muted zero-padded `01`/`02`/`03` markers with larger white `1`/`2`/`3` steps.

## Partially fixed

- None.

## Deferred

- None.

## Audit mismatches

- Historical settings stored predefined favourites and created-Verse favourites in separate arrays without timestamps, so their old cross-type interleaving cannot be reconstructed perfectly. Each legacy array is bootstrapped newest-first; the next favourite mutation persists one unified exact order for all subsequent actions.
- The broader settings contract currently has two unrelated baseline failures: `privacy.linkedAccountsVisibility` lacks its declared consumer, and the DM policy creation-scope assertion is already failing. Neither path was changed for this Verses work.

## Verification

- `npx playwright test tests/visual/mobile-verses-phase4.spec.ts` — 12 passed across 360×740, 390×844, and 430×932 phone layouts, including shelf controls, full-width geometry, immediate favourite/unfavourite priority order, predefined-vs-instance identity isolation, scoped search, action sheets, exact preview return, creator entry, and Verse navigation.
- Focused Library browser rerun after adding the live shelf reorder assertion — 1 passed.
- `node tests/verseFavouriteChronology.contract.mjs` — passed, covering default-first priority, newest-first predefined and instance favourites, optimistic reordering, persistence, and leave cleanup.
- `npx playwright test tests/visual/verses.spec.ts` — 11 passed across the desktop/wide-screen matrix plus preview, carousel, Library chrome, and phone search regressions.
- `npx playwright test tests/visual/verse-assembly-overlay.spec.ts` — 2 passed for desktop and phone creator geometry, visual-selector rail, mobile preview, title alignment, and idle placeholder fit.
- Targeted source ESLint — 0 errors. The existing `MainContext.jsx` Fast Refresh warning remains; Playwright TypeScript files are outside the configured ESLint file set and were reported as ignored warnings.
- `npm run build` — passed, including command-panel prebuild contracts and the private-data-plane postbuild assertion. Existing Rollup large-chunk advisories remain.
- `npx vitest run tests/verseLikeService.test.mjs` — 1 passed, covering combined predefined and profile Verse like hydration.
- Recommendation V2 integration, longitudinal, candidate, and scoring contracts — passed, covering snapshot invalidation, current profile-like taste weighting/de-duplication, candidate identity, and scoring behavior.
- `node tests/profileVerseLibrary.contract.mjs` — passed, preserving the profile Verse publication/engagement contract.
- `node --check roraArch/services/verseLikeService.js` — passed.
- `node --check roraArch/services/verseHubService.js && node --check roraArch/services/recommendationService.js && node --check roraArch/mainController.js` — passed.
- `node tests/settingsContract.contract.mjs` — 74/76 passed; the two unrelated baseline failures are recorded under Audit mismatches.
- `git diff --check` — passed.
