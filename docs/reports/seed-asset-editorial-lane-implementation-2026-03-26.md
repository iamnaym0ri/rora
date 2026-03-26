# Parallel Editorial Seed Asset System Implementation Report

Date: 2026-03-26

## Scope

This pass implemented the parallel editorial seed-asset lane described in `docs/parkingLot.md` without converting licensed/imported assets into normal `rora_posts`.

Primary implementation targets:

- schema and mirrored migrations
- fetcher + source adapters
- asset queue/model/API path
- embed worker asset processing path
- builder integration through a union source view
- frontend feed blend and dedicated editorial viewer

## Fixed

### Database and migration layer

Added mirrored migrations in:

- `supabase/migrations/20260326000038_seed_assets_editorial_lane.sql`
- `backend-logic/migrations/042_seed_assets_editorial_lane.sql`

Added:

- `public.verse_seed_assets`
- `public.verse_seed_asset_features`
- `public.verse_seed_embedding_jobs`
- `public.verse_seed_asset_events`
- `public.verse_builder_feature_sources`

Included:

- status/moderation constraints
- queue uniqueness and retry indexes
- asset feature vector indexes
- `updated_at` triggers
- RLS for public editorial reads and owner-scoped event writes

### Backend model and feed/API path

Added:

- `backend-logic/verseArch/seedAssetModel.js`
- `backend-logic/verseArch/schemas/seedAssetEventSchema.js`

Extended:

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`

Implemented:

- `GET /verses/feed/seed-item`
- `POST /verses/feed/seed-event`
- curated seed blending inside `/verses/feed` for `verseType === "aesthetics"` when the feature flag is enabled
- hide/dismiss suppression using `verse_seed_asset_events`
- additive curated-row fields such as `contentOrigin`, `seedAssetId`, attribution/license/source metadata, and viewer-state flags

Important backend behavior changes:

- post queue/tables remain post-only
- curated blend uses a seed-asset-specific scoring path
- seed assets now fall back to `top_aesthetic` and `top_aesthetics` when `aesthetic_vec` is empty, which avoids dropping otherwise-processed curated assets from filtered feed blends
- seed-event responses now return merged viewer state instead of only echoing the current event

### Fetcher and adapters

Added:

- `backend-logic/scripts/licensedAssetFetcher.js`
- `backend-logic/verseArch/seedAssets/openverseAdapter.js`
- `backend-logic/verseArch/seedAssets/pexelsAdapter.js`

Implemented:

- normalized adapter DTOs for Openverse and Pexels
- env-driven source toggles
- hotlink-first v1 behavior
- dedupe/update logic via source id + content fingerprint
- queue upsert into `verse_seed_embedding_jobs`

Notable fix made during implementation:

- the fetcher originally depended on `supabaseAdmin` before env was loaded in local execution; adding `import "dotenv/config"` to the script fixed local and scheduled-style execution

### Worker path

Extended:

- `embed-worker/rora_embed_worker.py`

Implemented:

- stale reaping for `verse_seed_embedding_jobs`
- parallel claim/process path for seed assets
- remote/hotlink image resolution with storage-key fallback
- asset feature writes into `verse_seed_asset_features`
- asset status/moderation updates
- retry vs hard-fail handling for seed asset jobs

The existing post queue and post feature writes were left intact.

### Builder integration

Extended:

- `aestheticBuilder/discoverEmergentSeeds.js`

Implemented:

- candidate loading from `verse_builder_feature_sources`
- optional inclusion of seed assets via `INCLUDE_SEED_ASSETS`
- generic `entity_type`/`entity_id` clustering instead of post-only clustering
- cluster keyword summaries derived from `aesthetic_vec` with `top_aesthetics` fallback
- seed metadata storage using `representative_source` and `sample_sources`
- reclassification split across:
  - `verse_feed_post_features`
  - `verse_seed_asset_features`

This also fixes the prior builder assumption that `top_aesthetics` was object-shaped.

### Frontend

Added:

- `rora-frontend/src/blocks/features/grunge/seedAssetFocusBlock.jsx`

Extended:

- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/verse.css`

Implemented:

- mixed feed rendering for posts and curated seed assets
- separate open path for curated items via `OPEN_SEED_ASSET_FOCUS`
- dedicated editorial viewer instead of reusing `postFocus`
- curated-card attribution treatment
- curated-card view/open/hide event routing to `/verses/feed/seed-event`
- immediate local suppression for curated hide/dismiss actions using a frontend event bridge

## Partially Fixed

### Taste-learning bridge

`POST /verses/feed/seed-event` now has an explicit taste-bridge seam, but in v1 it only logs through `seedAssetModel.logSeedAssetTasteBridge(...)`.

It does not yet write seed-asset interactions into:

- `verse_feed_events`
- `verse_feed_user_profiles`

That matches the requested v1 constraint, but it means seed signals are not yet affecting taste vectors directly.

### Pexels path

The Pexels adapter is implemented and wired behind `FETCH_SOURCE_PEXELS_ENABLED`, but it was not exercised in this pass because `PEXELS_API_KEY` is not present in the backend env.

### End-to-end runtime verification

The code path is implemented, but I did not apply the new migrations to the live database in this turn, so I did not run:

- a real asset insert into `verse_seed_assets`
- a real `verse_seed_embedding_jobs` claim/write cycle against migrated live tables
- a live `/verses/feed` response containing curated rows from migrated data

## Deferred

These were intentionally not expanded in v1:

- unlike / unsave / unhide contracts for seed assets
- reuse of `postFocus`, comments, boards, remix, or share flows for seed assets
- asset interactions flowing into the post feed-event tables
- feed deep-link/query-string restoration for `seedAssetFocus`
- migration application against the live DB

## Audit Mismatches Found During Implementation

### Fixed during this pass

- `licensedAssetFetcher.js` needed explicit env bootstrap for local execution
- builder logic was still post-only after the initial SQL/view change
- builder promotion reclassification still referenced post-only helpers
- curated feed scoring was too dependent on `aesthetic_vec` and would have under-ranked assets with only classification fields populated
- frontend feed cards and visibility logging were still post-id-only

### Still present outside this scope

- Pexels is implemented but cannot be runtime-verified without an API key
- no live migration application was performed here, so DB object creation remains pending execution

## Verification

Executed successfully:

- `npm --prefix backend-logic run check:syntax`
- `npm --prefix aestheticBuilder run check:syntax`
- `python -m py_compile embed-worker/rora_embed_worker.py`
- `npm --prefix rora-frontend run build`

Fetcher smoke:

- Openverse dry-run succeeded with:
  - `LICENSED_FETCH_ENABLED=1`
  - `DRY_RUN=1`
  - `FETCH_MAX_PER_RUN=1`
  - `FETCH_QUERY_SEEDS_JSON=["grunge"]`
  - `FETCH_SOURCE_OPENVERSE_ENABLED=1`
  - `FETCH_SOURCE_PEXELS_ENABLED=0`
- Result: one Openverse candidate normalized successfully in dry-run mode with no writes

Environment verification:

- `PEXELS_API_KEY` presence check returned `false`

Not executed:

- migration application to live DB
- live worker processing against migrated seed-asset tables
- live backend route smoke against a running local server

## Run Order Notes

Recommended rollout order:

1. apply the mirrored SQL migration in the canonical DB migration flow
2. deploy backend changes
3. deploy embed-worker changes
4. deploy builder changes
5. deploy frontend changes
6. keep curated blending disabled until the new tables exist and at least one fetch/import + worker pass has completed
7. enable:
   - `AESTHETIC_CURATED_SEEDS_ENABLED=1` or `VERSE_SEED_FEED_BLEND_ENABLED=1`
   - `LICENSED_FETCH_ENABLED=1`
   - `FETCH_SOURCE_OPENVERSE_ENABLED=1`
8. leave `FETCH_SOURCE_PEXELS_ENABLED=0` until an API key and usage decision are in place

## Notes

- No live DB schema changes were executed in this turn.
- No existing post tables were repurposed for seed assets.
- Existing user-authored post flows remain intact.
