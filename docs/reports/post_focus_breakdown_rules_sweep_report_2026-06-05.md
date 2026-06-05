# Post Focus Breakdown Rules Sweep Report - 2026-06-05

## Scope
- Read `docs/parking2.md` to recover Claude's stopped work.
- Audited the Aesthetic post-focus breakdown path across backend, desktop/tablet post focus, and phone post focus.
- Continued only the breakdown-specific repairs plus the shared sheet click-out behavior needed by the new phone breakdown overlay.

## What Claude Had Found
- The mobile phone post-focus UI had been wired with a notes/breakdown icon and a bottom-sheet overlay.
- The backend breakdown was the shared source for all UIs, so improving `getFeedItem()` would improve desktop/tablet and mobile together.
- The existing deterministic logic was misleading:
  - empty keyword vectors could produce broken-looking copy such as a `0%` lean;
  - single keyword hits normalized to `100%`, creating fake certainty;
  - raw caption hashtags could leak filler motifs like `and`, `holding`, or `showcasing`;
  - board-match percentages could be inflated by board size/feature coverage even when there was no real style overlap;
  - fallback board rows were being fabricated from aesthetic names rather than actual boards.

## Additional Sweep Findings
- Claude's backend edit was incomplete: `buildBasicBreakdown()` still referenced removed variables `primaryLabel`, `secondaryLabel`, and `primaryPct`, which could throw at runtime.
- The desktop/tablet normalizer still refilled empty `boardMatches: []` with fallback motif rows, undoing the backend honesty fix.
- The phone sheet hid the Board matches section entirely when there were no matches, which made the absence of reliable board data less clear.
- The new shared bottom sheet needed stronger click-out handling; Playwright confirmed outside clicks did not reliably close the sheet before the guard was added.
- There was no focused test coverage for the phone breakdown icon/sheet.

## Fixed
- Backend `verseService.js`
  - Added conservative keyword variants from aesthetic id/title/tag forms.
  - Removed fake numeric lean percentages from summaries.
  - Repaired the dangling variable references.
  - Filtered filler caption-derived motifs.
  - Stopped fabricating board matches when no actual board match exists.
  - Required a semantic signal before scoring a board match.
  - Reduced board-size/coverage to small tie-breakers instead of score drivers.
  - Added minimum match thresholds and rounded confidence to 5-point steps.
  - Updated match reasons and legacy text to use qualitative, rules-based wording.

- Desktop/tablet `postFocusBlock.jsx`
  - Added the same motif stopword filtering for fallback data.
  - Stopped treating top aesthetics/motifs as board matches when backend board matches are intentionally empty.
  - Updated fallback copy from "tracking closest" to tag-based language.

- Phone `AestheticPhonePostFocus.jsx` and CSS
  - Added motif stopword filtering to phone fallback view model.
  - Kept Board matches visible with an empty state.
  - Updated footer/suggestion copy to be explicit about captions, tags, and saved boards.
  - Added a capture-phase outside-click guard for open sheets.
  - Put the sheet body explicitly above the backdrop.

- Visual test coverage
  - Added a phone post-focus breakdown test that opens the notes icon, verifies summary/motifs/board matches/suggestions, closes by outside click, then closes by swipe grip.

## Partially Fixed / Deferred
- The deterministic breakdown is now honest and substantially less misleading, but it is still bounded by rule inputs: captions, hashtags, existing aesthetic vectors, existing saved-board features, and existing visual embeddings when present.
- It cannot truly understand image contents, symbolism, composition, or aesthetic nuance without a richer classifier/embedding pipeline or future AI-assisted narrative generation.
- Existing full Phase 3 phone post-focus spec still has two non-breakdown failures:
  - `post page renders author/caption/tags/action bar...` expects actions before tags, but current DOM has tags before actions.
  - `save sheet opens...` expects a DELETE for board `9101` after adding board `9102`, but current save-sheet state ends up showing `9101` unsaved and `9102` saved.

## Verification
- Passed: `node --check verseArch/verseService.js`
- Passed with warnings only: `npx eslint src/verses/aestheticPhone/AestheticPhonePostFocus.jsx src/blocks/features/grunge/postFocusBlock.jsx tests/visual/aesthetic-phone-post-focus-phase3.spec.ts`
  - Existing warnings: two hook dependency warnings in `postFocusBlock.jsx`.
  - Test file warning: ignored by current ESLint config.
- Passed: `npx playwright test tests/visual/aesthetic-phone-post-focus-phase3.spec.ts -g "breakdown sheet"`
- Full sweep result: `npx playwright test tests/visual/aesthetic-phone-post-focus-phase3.spec.ts`
  - 15 passed.
  - 2 failed, both outside the breakdown path as listed above.

## Conclusion
The post-focus breakdown logic is no longer underwhelming in the specific ways Claude identified: no broken `0%`/fake `100%` lean copy, no junk motif leakage, no fabricated board rows, and no board percentages driven mostly by board size. This is about as strong and honest as the feature should get without adding new intelligence: it now presents deterministic clues, not pretend analysis.
