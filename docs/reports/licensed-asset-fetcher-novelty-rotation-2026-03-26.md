# Licensed Asset Fetcher Novelty Rotation Upgrade

Date: 2026-03-26

## Scope

This pass upgrades the licensed asset cron path only. It does not touch post creation, post embeddings, curated feed rendering, or unrelated worker logic.

Implemented goals:

- worker wake stays in the fetcher and now fires only when this run actually queued seed embedding work
- ingestion is Pexels-only for this pass
- query selection now comes from a broad aesthetic family registry instead of a shallow fixed seed list
- fetch progression is novelty-aware across families, variants, and pages
- fetch-state persistence is added through a dedicated table
- verse type is normalized to `aesthetics`
- logs now expose family selection, variant/page progression, cooldowns, and wake status

## Files Changed

- `backend-logic/scripts/licensedAssetFetcher.js`
- `backend-logic/verseArch/seedAssetModel.js`
- `backend-logic/verseArch/seedAssets/pexelsAdapter.js`
- `backend-logic/verseArch/seedAssets/pexelsSeedRegistry.js`
- `backend-logic/verseArch/seedFetchStateModel.js`
- `backend-logic/migrations/043_seed_fetch_state.sql`
- `supabase/migrations/20260326000039_seed_fetch_state.sql`

## Fixed

### 1. Worker wake behavior

The fetcher now attempts to wake the embed worker only when this run actually queued seed embedding jobs.

Behavior:

- if `jobsQueued === 0`, no wake call is made
- if `jobsQueued > 0`, the fetcher calls `POST {EMBED_WORKER_URL}/process`
- auth uses `Authorization: Bearer {EMBED_WORKER_TOKEN}` when present
- wake failures are logged as warnings and do not crash the cron

This is narrower and more correct than waking on any pre-existing pending backlog.

### 2. Pexels-only execution

The fetcher no longer uses the Openverse adapter in this pass.

Behavior:

- `FETCH_SOURCE_PEXELS_ENABLED` controls whether the cron runs
- `FETCH_SOURCE_OPENVERSE_ENABLED` is ignored with a warning if turned on
- missing `PEXELS_API_KEY` now exits early with a clear warning instead of burning attempt slots

### 3. Broad aesthetic family registry

A new registry file now defines a broad family set with multiple query variants per family.

Examples included:

- grunge
- goth
- scene
- cybercore
- y2k
- dark academia
- light academia
- egirl
- emo
- punk
- soft girl
- coquette
- streetwear
- cottagecore
- fairycore
- vaporwave
- synthwave
- techwear
- old money
- cyberpunk fashion
- underground club fashion

The registry is easy to extend by adding another `family(...)` entry with more query variants.

### 4. Persistent fetch state

A new table is introduced:

- `public.verse_seed_fetch_state`

Persisted fields:

- `source_platform`
- `verse_type`
- `family_key`
- `query_variant`
- `last_page`
- `last_run_at`
- `duplicate_streak`
- `cooldown_until`
- `times_used`
- `last_result_count`
- timestamps

Unique key:

- `(source_platform, verse_type, family_key, query_variant)`

This lets the cron continue from prior progress instead of restarting at page 1 for the same query branch.

### 5. Rotation algorithm

Each run now works like this:

1. Load persisted fetch state for `pexels + aesthetics`
2. Order families by novelty preference:
   - available variants first
   - never-used variants first
   - least recently used first
   - lower historical usage and duplicate pressure first
3. Select an initial family set using `FETCH_FAMILIES_PER_RUN`
4. Within each selected family, pick query variants by:
   - not on cooldown
   - unused this run first
   - least recently used first
   - least used first
   - lowest duplicate streak first
5. Fetch the stored page for that variant
6. Preserve dedupe during insert/update logic
7. Advance page after the attempt
8. If the branch is duplicate-heavy or exhausted, increment streak and eventually apply cooldown
9. Expand to more families if the current selected set is exhausted before the run finishes

This makes repeated runs walk the search space instead of hammering the same first page.

### 6. Duplicate-heavy fallback

The cron now treats a branch as poor/duplicate-heavy when:

- no results were returned
- no new inserts were produced
- or duplicate-like results dominate the page

When that happens:

- `duplicate_streak` increments
- the page still advances
- if the streak limit is reached, or the branch is exhausted, the variant is cooled down and reset to page 1

### 7. Diversity constraints

The cron now applies a per-run soft insert cap per family.

Effect:

- it prefers breadth across multiple family buckets before letting one family dominate the run
- if all under-cap families are exhausted, it can continue with over-cap families rather than dead-ending the run

### 8. Verse type normalization

The fetch path stays normalized to:

- `verse_type = 'aesthetics'`

The legacy repair helper now also covers the new fetch-state table.

### 9. Logging improvements

The fetcher now logs:

- selected initial families
- family-set expansion events
- family key, query variant, and page for each attempt
- discovered, inserted, updated, skipped, duplicate-heavy state, next page, and cooldown per attempt
- final run stats including `jobsQueued`, `workerWakeAttempted`, and `workerWakeOk`

## What Now Happens Across Runs

### Run 1

- loads mostly empty fetch state
- picks the least-used family set from the registry
- chooses unused variants in those families
- starts from page 1 for each selected variant
- stores the next page and usage timestamps

### Run 2

- sees the family/variant/page state from run 1
- prefers families and variants that were not used recently or not used at all
- resumes prior variants from later pages instead of restarting at page 1
- cools down poor branches when they stay duplicate-heavy

### Run 3

- continues broadening into less recently used families
- keeps moving across later pages where branches are still productive
- rotates away from variants currently on cooldown

## New Env And Config Used

- `FETCH_MAX_PER_RUN`
- `FETCH_FAMILIES_PER_RUN`
- `FETCH_VARIANTS_PER_RUN`
- `FETCH_DUPLICATE_STREAK_LIMIT`
- `FETCH_VARIANT_COOLDOWN_HOURS`
- `FETCH_MAX_PAGE_PER_VARIANT`
- `FETCH_MAX_ATTEMPTS_PER_RUN`
- `FETCH_WAKE_MAX_JOBS`
- `FETCH_WAKE_MAX_SECONDS`
- `FETCH_SOURCE_PEXELS_ENABLED`
- `FETCH_SOURCE_OPENVERSE_ENABLED`
- `PEXELS_API_KEY`
- `PEXELS_BASE_URL`
- `EMBED_WORKER_URL`
- `EMBED_WORKER_TOKEN`

## Partially Fixed

### 1. Fetch-state persistence is implemented in code and migrations, but not yet active in the currently reachable DB

Verification showed the current DB still does not have `public.verse_seed_fetch_state` in the schema cache.

Impact:

- the cron code now handles that safely by warning once and continuing from default in-memory state
- novelty progression becomes fully persistent only after the new migration is applied

### 2. End-to-end live Pexels fetch was not completed in this environment

The current backend env available to this run did not expose `PEXELS_API_KEY`.

Impact:

- syntax and startup behavior were verified
- a real Pexels page fetch could not be exercised from this environment

## Deferred

- no additional Openverse work was added
- no curated feed or frontend changes were made in this pass
- no worker changes were needed beyond the existing `/process` wake contract

## Audit Mismatch Notes

- local verification showed the new fetch-state migration has not been applied to the live/readable DB yet
- local verification also showed `PEXELS_API_KEY` missing in the backend env used for testing

Both are deployment/runtime mismatches, not code-path defects in this change.

## Verification

Completed:

- `npm --prefix backend-logic run check:syntax`
- `node --check backend-logic/verseArch/seedFetchStateModel.js`
- `node --check backend-logic/verseArch/seedAssets/pexelsSeedRegistry.js`
- dry-run startup smoke from `backend-logic/`

Dry-run result:

- fetcher started successfully
- config parsing worked
- Pexels-only guard worked
- missing `PEXELS_API_KEY` now exits early with a clear warning

## Rollout Order

1. Apply `supabase/migrations/20260326000039_seed_fetch_state.sql`
2. Apply `backend-logic/migrations/043_seed_fetch_state.sql` wherever that mirror is used operationally
3. Ensure `PEXELS_API_KEY`, `EMBED_WORKER_URL`, and `EMBED_WORKER_TOKEN` are set in the cron runtime
4. Run one dry cron pass
5. Run one real cron pass
6. Confirm:
   - `verse_seed_fetch_state` rows are being written
   - family/variant/page logs are rotating over time
   - `jobsQueued > 0` triggers worker wake
   - `verse_seed_embedding_jobs` begin processing automatically after enqueue
