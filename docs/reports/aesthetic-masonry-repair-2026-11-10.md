# Aesthetic masonry repair — 10 Nov 2026

## Correction

The owner reported a broken feed after the previous stagger change. That change went beyond the intended visual adjustment by replacing CSS columns with measured absolute positioning. The custom positioning, resize/mutation observers, coordinate writes and explicit list-height management have all been removed.

The feed again uses normal CSS columns, capped at three on desktop and two on iPad. Cards remain in document flow, fit their media, and avoid splitting across columns. The existing feed component continues to own scrolling, pagination and post interactions.

The visual adjustment is now CSS only: a mix of portrait, square and landscape card ratios. A seven-card cycle avoids the previous four-card pattern lining up into identical rows on common 24/48-post pages. Compact mode retains square tiles. No forced column offsets or JavaScript layout calculations remain.

## Scope

- `src/largeScreen/aesthetic/MasonryFeed.jsx`: reduced to a CSS-scoping wrapper.
- `src/largeScreen/aesthetic/masonry-feed.css`: restored CSS-column flow and added varied tile ratios; removed absolute positions and explicit coordinates/heights.
- Existing desktop/tablet entry gates remain unchanged. The tablet post viewer and phone renderers keep their existing components.
- Updated the focused browser tests to check normal flow, pagination and accessible posts, instead of asserting custom offset coordinates.
- Clarified the tablet exception wording in `PHONE-FREEZE.md`; marked the previous stagger report superseded.

No backend, native shell, dependency, phone component, freeze reference, production environment or deployment changes were made. No commit or push was made. Earlier workspace edits were preserved.

## Verification

- Initial repair browser run: **9 passed**. Desktop and iPad portrait/landscape loaded page one (12 posts), scrolled to request page two, rendered all 24 posts without overlaps, reached the final post, resized/rotated, and opened posts with the keyboard. Cards remained inside the list's natural bounds and were not absolutely positioned.
- Phone comparisons: exact existing PNG matches for iPhone and Android in portrait and landscape. No new presentation modules loaded on phones, including the Aesthetic check for a phone requesting a wide desktop site.
- Final varied-height browser checks: **PASS** on iPad portrait/landscape (`masonry-final.log`) and desktop (`desktop-final.log`, focused rerun after correcting an older desktop CSS rule's precedence). These additionally check visibly different opening card heights across columns. Desktop opening heights measured approximately 447px, 358px and 477px.
- ESLint: **PASS**, zero errors/warnings. `git diff --check`: **PASS**.
- Final `phone:freeze-check`: **PASS** after the final CSS change. App: 152 byte-identical files (`cacdad7a943aa6d5`); web-phone reference: 192 byte-identical files (`ee650808577419f7`). Native shells and locked dependencies unchanged.
- Final `phone:freeze-gate`: **PASS**. Five desktop output files loaded on desktop; none requested at the checked phone/tablet sizes. The Aesthetic browser tests separately cover the tablet/shared presentation modules and phone exclusions.

Browser verification uses local mocked data with external requests blocked. It verifies rendering and interaction mechanics; it does not claim a diagnosis of the owner's exact unreported symptom or a test on a physical iPad.

## Evidence

[/home/iamnaym0ri/rora-maintenance/2026-11-10-aesthetic-masonry-repair](/home/iamnaym0ri/rora-maintenance/2026-11-10-aesthetic-masonry-repair)

- `browser-tests.log`, `masonry-final.log`, `desktop-final.log`: repair and final visual checks.
- `masonry-desktop.png`, `masonry-ipad-portrait.png`, `masonry-ipad-landscape.png`: final captures.
- `masonry-*.json`: card geometry and pagination cursors.
- Phone `*-before.png` / `*-after.png`: unchanged phone references and captures.
- `freeze-check.log`, `freeze-gate.log`, `lint.log`: validation output.
- `before/`: previous custom-positioning implementation retained outside the repository for reference.
