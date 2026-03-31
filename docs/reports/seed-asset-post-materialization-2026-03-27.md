# Seed Asset Post Materialization Implementation

Date: 2026-03-27

## Summary

Approved, processed, `feed_eligible=true` seed assets are now wired to promote into real verse posts owned by the official Rora Aesthetic Verse subaccount, with durable linkage back to `verse_seed_assets`.

This implementation removes the last active frontend path that treated curated assets as a distinct content species when they open from legacy `seed:<uuid>` routes. Once the promoted post resolves, post focus now behaves like a normal post instead of staying stuck in seed-only mode.

## Fixed

### 1. Durable seed-asset -> real-post promotion path

Added a new migration at `backend-logic/migrations/045_seed_asset_post_promotion.sql` that:

- adds `verse_seed_assets.promoted_post_id`
- adds uniqueness/index support for promoted post linkage and promotable seed assets
- defines `public.promote_seed_asset_to_post(...)`

The RPC now accepts JS-built caption/media/hashtags/metadata payloads instead of trying to fabricate storage URLs inside SQL. This keeps media normalization in application code, where the repo already resolves Supabase media URLs safely.

### 2. Official Rora subaccount ownership

`backend-logic/verseArch/seedAssetPromotionService.js` now:

- resolves the official `rora` user
- resolves the matching verse subaccount for the target verse type
- builds the promoted media payload from the seed asset’s stored/public media
- builds provenance metadata for the created post
- creates exactly one durable real post via the promotion RPC

The created post is a normal verse post under the real Rora subaccount, not a frontend-only author shim.

### 3. Duplicate prevention and stale-link healing

Promotion is idempotent in two layers:

- database linkage via `verse_seed_assets.promoted_post_id`
- service-side guardrails in `seedAssetPromotionService.js`

If the asset is already linked, the service reuses the existing post instead of creating another one. If the linked post no longer exists, the stale link is detached and the asset can be promoted again cleanly.

### 4. Moderation sync from seed asset to promoted post

Promoted posts now stay governed by the seed asset.

`backend-logic/moderationArch/privilege/seedAssetModerationService.js` now:

- applies the seed moderation action to `moderation_subject_state`
- updates the seed asset row
- immediately syncs the promoted post state through `ensureSeedAssetPromotionState(...)`
- rolls back the seed moderation change if the promoted-post sync fails

This means clear/restore/quarantine/remove actions on `seed_asset` subjects now propagate to the visible promoted post instead of leaving the real post drifting out of sync.

### 5. Worker-side moderation sync during reprocessing

`embed-worker/rora_embed_worker.py` now loads `promoted_post_id` from `verse_seed_assets` and mirrors the worker’s moderation result onto the promoted post’s `moderation_subject_state` when a promoted post exists.

This closes the gap where a previously promoted asset could later be reprocessed into `review` or `blocked` without hiding the already-visible real post.

### 6. Feed/post-focus compatibility with legacy `seed:<uuid>` opens

The backend and frontend now converge legacy seed opens into normal post focus:

- `backend-logic/verseArch/verseService.js` already resolves `seed:<uuid>` feed-item requests through `ensureSeedAssetPromotionState(...)`, then serves the promoted numeric post through the normal post path.
- `rora-frontend/src/verseNav.jsx` no longer opens the seed-only modal for `OPEN_SEED_ASSET_FOCUS`; it now routes into normal `postFocus`.
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx` now prefers the resolved numeric post id once loaded and stops treating the view as a seed-only post once the promoted post is present.

This restores normal post behavior for:

- comments
- board saves
- related posts
- normal post focus layout
- normal post actions

### 7. Backfill tooling for existing eligible seed assets

Added `backend-logic/scripts/backfillSeedAssetPromotions.js` and exposed it via:

- `backend-logic/package.json`
- script name: `backfill:seedAssetPromotions`

This lets existing eligible seed assets be promoted in batches without one-off SQL babysitting.

### 8. Admin lineage visibility

`backend-logic/moderationArch/moderation/subjectNormalizer.js` and `backend-logic/moderationArch/privilege/seedAssetModerationService.js` now include `promoted_post_id` in normalized metadata/audit state so admin-facing lineage clearly shows which visible post came from which seed asset.

## How Promoted Post Creation Works

1. A seed asset is eligible only when:
   - `status = 'processed'`
   - `moderation_status = 'approved'`
   - `feed_eligible = true`
2. `seedAssetPromotionService.js` resolves the official Rora author context.
3. The service builds normalized post payloads:
   - caption from `caption_raw`
   - media from the resolved storage/public image
   - hashtags from `tags_raw`
   - provenance metadata stored in post metadata
4. The service calls `promote_seed_asset_to_post(...)`.
5. The RPC creates a normal verse post and stores the new `promoted_post_id` on the seed asset.
6. The service syncs moderation state and feature projection for the promoted post.

## How Duplicate Prevention Works

Duplicate promotion is prevented by:

- checking `asset.promoted_post_id` before promotion
- returning the existing post if already promoted
- a unique index on `verse_seed_assets.promoted_post_id`

If a stale link points at a missing post, the service clears the stale `promoted_post_id` before retrying promotion.

## How Moderation Sync Back To Posts Works

### Portal actions

Seed moderation actions now call `ensureSeedAssetPromotionState(...)` after the seed row is updated. That function:

- promotes the post if the asset became newly eligible
- or syncs the existing promoted post’s moderation state if the asset became ineligible/review/blocked

### Worker processing

When the Python worker finishes a seed asset job, it now mirrors the seed asset moderation outcome onto the promoted post if `promoted_post_id` exists.

This covers both:

- manual operator moderation changes
- automatic worker moderation changes during reprocessing

## How Existing Seed Assets Are Backfilled

Use:

```bash
npm --prefix backend-logic run backfill:seedAssetPromotions
```

Optional arguments are supported through the script itself, for example:

```bash
node backend-logic/scripts/backfillSeedAssetPromotions.js --verseType=aesthetics --batchSize=50 --maxBatches=100
```

The script repeatedly calls the promotion service in batches and stops when no additional promotable seed assets are returned.

## Confirmation Of User-Facing Behavior

With the current implementation:

- promoted curated assets are backed by real posts
- those posts belong to the official existing Rora verse subaccount
- normal post focus is the active open path
- comments, board saves, and related-post behavior now run through the normal post system once the promoted post resolves
- the active `@anon` fallback path is removed from the promoted-post experience because the visible post identity comes from the real Rora subaccount

## Partially Fixed

### 1. Backfill tooling is implemented but not executed in this session

The backfill script and migration are present, but I did not run the migration or the backfill against a live database in this implementation session.

### 2. Legacy seed-only endpoint/component still exist as compatibility leftovers

The active navigation path no longer uses the custom seed overlay, but the old compatibility artifacts still exist in the codebase:

- `rora-frontend/src/blocks/features/grunge/seedAssetFocusBlock.jsx`
- `backend-logic/verseArch/verseService.js` `getSeedAssetItem(...)`

They are no longer the primary UX path, but they were not deleted in this pass.

## Deferred

### 1. Hard cleanup of dead seed-only UI code

The active UX now routes through normal post focus, but I did not remove every dormant seed-only component/module in this pass. That cleanup can be done separately once you are comfortable the promotion path is stable in production.

## Audit Mismatch / Not Re-Audited In This Pass

### 1. Admin moderation queue duplication risk was not re-audited end-to-end

Because promoted posts now mirror moderation state from their source seed assets, there is a potential admin-portal review-surface question about whether both the `seed_asset` and the mirrored `post` can appear in the same privileged queue depending on queue filters. I did not re-audit the portal queue UX for that specific duplication risk in this pass.

That does not block the user-facing feed/post-focus goal, but it should be checked if the portal is expected to show only one moderation surface per promoted asset.

## Verification

Executed successfully:

- `npm --prefix backend-logic run check:syntax`
- `npm --prefix backend-logic test`
- `python -m py_compile embed-worker/rora_embed_worker.py`
- `npm --prefix rora-frontend run build`

Not executed in this session:

- live SQL migration application
- live seed promotion backfill run
- browser/live-environment smoke test against actual promoted assets
