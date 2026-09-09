# Phone Overview Verse search-banner correction — 2026-09-04

## Scope

Correct the artwork and tag placement on the Verse-origin subaccount cards in phone Overview.

## Fixed

### Canonical Verse search artwork

- Overview cards now use the universal Verse search-image slot, stored as `builder_config.showcase.browseAnimationUrl`.
- Removed `heroImageUrl`, `backgroundImageUrl`, and template hero-image fallbacks from this card path. A missing search image now stays on the neutral card bed instead of silently showing the wrong kind of Verse artwork.
- Added compatibility reads for `searchImageUrl` / `search_image_url` and the predefined metadata registry's resolved `visuals.searchGifUrl`.
- Added the founder-Verse GIFs to the local fallback metadata as search artwork, rather than relying on their unrelated hero/background positions.

### Overview payload availability

- Extended the existing membership payload identity with optional `browseAnimationUrl`, sourced directly from the Verse's builder showcase configuration.
- The field is additive and flows through the existing Overview poll/media projection; no new endpoint or query was introduced.
- Added a backend contract proving that the search image remains distinct from both hero and background images.

### Tag placement

- Moved the Default, Pinned, Favourite, Liked, and unread tag cluster from the upper-left to the upper-right.
- The cluster remains wrapped, blurred, and constrained within the card on narrow phones.

## Partially fixed

- None.

## Deferred

- None.

## Audit mismatch

- The shared browse resolver already understood `browseAnimationUrl`, but did not read the predefined metadata registry's resolved `visuals.searchGifUrl`. This meant some founder Verse searches could fall through to hero artwork. The resolver now recognizes the resolved search-GIF slot.

## Verification

- `npx eslint src/main/sections/OverviewSection.jsx src/main/utils/verseVisuals.js`
- `NODE_OPTIONS='--import=dotenv/config' DOTENV_CONFIG_PATH=.env npm run test:overview-membership` — 54/54 passed
- `npx playwright test tests/visual/mobile-overview-phase6.spec.ts --grep "overview-cockpit-phone"` — 3 passed across 360×740, 390×844, and 430×932
- The browser test supplies different hero and search URLs and asserts that only the search URL paints the Overview card. It also measures the tag cluster against the card's top and right edges.
- `npm run build` — production build and private-data-plane postbuild assertion passed
- `git diff --check`

The production build retains its existing large-chunk advisory; it does not fail the build and is unrelated to this correction.
