# Aesthetic image backfill and related-scroll implementation

Date: 2026-09-02

## Outcome

Fixed both requested issues:

- Every active canonical Aesthetic seed now has a verified representative image.
- The desktop and tablet “More Aesthetics like this” panel now becomes the stable shell at the end of Post Focus while only its results viewport scrolls.
- The phone “More like this” treatment uses the same fixed-shell/internal-scroll contract with touch momentum and a hidden native scrollbar.

## Canonical image backfill

Added `backend-logic/scripts/backfillCanonicalAestheticImages.mjs` and the package command:

```sh
npm run backfill:canonicalAestheticImages
npm run backfill:canonicalAestheticImages -- --apply
```

The operator command is dry-run by default. It:

1. Finds active canonical rows whose `image_url` is null.
2. Selects only processed, moderation-approved, feed-eligible licensed seed assets.
3. Prefers assets already classified to that canonical.
4. Uses nearest CLIP similarity above `0.20` only when no exact classified asset exists.
5. Assigns distinct assets and URLs across the run.
6. Verifies that every URL resolves successfully with an image content type.
7. Updates only still-empty rows in a transaction.
8. Deliberately preserves `updated_at`, preventing an image repair from changing Explore freshness ranking.

### Production application

- Missing before: 95 of 100 active canonical aesthetics
- Verified selections: 95
- Exact-classification selections: 91
- Nearest-embedding selections: 4
- Distinct assets: 95
- Distinct URLs: 95
- Lowest selected similarity: `0.204196881247316`
- Updated: 95
- Missing after: 0 of 100

The four nearest-embedding fallbacks were:

- `art_studio`: `0.2383`
- `dark_academia`: `0.2657`
- `old_money`: `0.2435`
- `rust_baroque`: `0.3040`

An immediate second dry run returned “No canonical aesthetic images need backfilling,” proving idempotency.

## Post Focus related content

The related panel previously owned its heading and cards in one scrolling element, so the entire container—including the heading—moved. It now has two layers:

- `.v-postFocus-related`: sticky, height-constrained shell
- `.v-postFocus-relatedViewport`: the only vertically scrolling desktop/tablet results area

The existing scroll-reset ref now targets the internal viewport, so opening another related post resets the correct surface.

Phone keeps its device-specific two-column masonry. When results exist, the section is a viewport-height sticky shell and `.av-phone-postFocus__relatedStrip` is the momentum-enabled touch scroll surface. Empty state remains unconstrained and does not create a large blank panel.

## Verification

- `node --check scripts/backfillCanonicalAestheticImages.mjs`
- Backfill dry run before apply: 95 verified selections
- Backfill apply: 95 updated, 0 remaining
- Independent Supabase read: 100 active canonical, 100 with images, 0 without
- Immediate idempotency rerun: nothing to update
- Focused ESLint: no errors; one pre-existing React hooks warning in `postFocusBlock.jsx`
- Desktop/tablet Playwright sticky-scroll contract: 2/2 passed
- Phone Post Focus touch-layout check: 1/1 passed
- Frontend production build: passed
- Private-data-plane bundle assertion: passed

## Deployment note

The database backfill is already applied. A currently running backend process may retain its in-memory aesthetic registry for at most five minutes; subsequent refreshes read the populated URLs. Frontend layout changes still require the normal application deployment.
