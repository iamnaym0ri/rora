# Aesthetic Verse blocker removal pass

## Scope

This pass targeted exactly two verified blockers from the live Aesthetic Verse pipeline:

1. `seed_asset` moderation-state writes were still blocked by the live `moderation_subject_state` subject-type constraint.
2. The weekly builder could skip `verse_aesthetic_builder_runs` summary persistence on early-return and failure paths.

This was a surgical blocker-removal pass. It did not redesign moderation architecture, builder clustering logic, or feed behavior.

## Fixed

### 1. Live-safe seed asset moderation-state constraint hotfix

File:

- [048_seed_asset_subject_type_constraint_hotfix.sql](/c:/Users/Joshua/projects/rora/backend-logic/migrations/048_seed_asset_subject_type_constraint_hotfix.sql)

What it does:

- Rebuilds the `moderation_subject_state` subject-type check to explicitly allow:
  - `post`
  - `comment`
  - `seed_asset`
  - `main_dm_message`
  - `verse_dm_message`
  - `verse_chat_message`
  - `user_profile`
  - `verse_profile`
- Backfills or repairs `moderation_subject_state` rows for all existing `verse_seed_assets`.
- Uses `ON CONFLICT (subject_type, subject_id)` so it is safe for mixed existing/live state.

Why this fixes blocker 1:

- The live code path already expected `subject_type = 'seed_asset'`.
- The contracts already included `seed_asset`.
- The worker already wrote `seed_asset`.
- The root cause was the live schema still enforcing the older allowlist.
- This migration repairs the live schema mismatch and backfills the missing moderation rows needed by the privileged review pipeline.

### 2. Worker visibility log for seed moderation sync

File:

- [rora_embed_worker.py](/c:/Users/Joshua/projects/rora/embed-worker/rora_embed_worker.py)

What changed:

- After a successful `seed_asset` moderation-state upsert, the worker now logs:
  - `asset_id`
  - `verse_type`
  - `moderation_status`
  - `visibility_state`
  - `decision_state`

Why:

- Manual verification now has a clear success marker in worker logs.
- If post-deploy runs still fail, the absence of this log line helps localize the failure stage immediately.

### 3. Builder run-summary persistence hardened into finalization

File:

- [discoverEmergentSeeds.js](/c:/Users/Joshua/projects/rora/aestheticBuilder/discoverEmergentSeeds.js)

What changed:

- Added a dedicated run-summary context object created at run start.
- Added explicit summary fields for:
  - `candidatesProcessed`
  - `clustersFormed`
  - `emergentsCreated`
  - `emergentsPromoted`
  - `emergentsRotated`
  - `durationMs`
  - `status`
  - `errorMessage`
- Moved summary persistence into the finalization path so it runs even when the builder exits early.
- Added summary statuses for non-happy-path runs:
  - `no_candidates`
  - `no_clusters`
  - `completed`
  - `failed`
- Changed the run-summary write to `INSERT ... ON CONFLICT (run_id) DO UPDATE`, making persistence idempotent for the same run id.
- Added a fallback summary write path that retries with a fresh DB client if the primary run client cannot persist the summary.
- Added logs for:
  - summary persistence attempt
  - summary persistence success
  - summary persistence fallback-client usage
  - summary persistence failure

Why this fixes blocker 2:

- Before this patch, summary persistence only lived at the tail of the happy path.
- These code paths could bypass it:
  - not enough candidates
  - no clusters passing filters
  - thrown exception before tail write
- After this patch, attempted runs leave a summary trail unless the database itself is fully unreachable.

## Root causes

### Root cause for blocker 1

- The codebase was already updated for `seed_asset`, and [044_seed_asset_moderation_portal_sync.sql](/c:/Users/Joshua/projects/rora/backend-logic/migrations/044_seed_asset_moderation_portal_sync.sql) already contained the intended constraint logic.
- The live database still had the older `moderation_subject_state_subject_type_check` allowlist and therefore rejected `seed_asset`.
- Result:
  - worker seed moderation-state writes failed with check violations
  - pending seed jobs accumulated
  - seed assets were schema-blocked from the privileged moderation queue path

### Root cause for blocker 2

- The builder did have a summary insert path, but only on the successful tail path.
- It returned early on:
  - not enough candidates
  - no meaningful clusters
- It also skipped summary persistence on exceptions thrown before the final insert block.
- Result:
  - no-op and pre-tail failure runs could leave no row at all in `verse_aesthetic_builder_runs`
  - the run table could stay empty even if the cron was executing

## Partially fixed

- Builder run-summary persistence is now structurally hardened, but I did not manually trigger a live deployed builder run from this session.
- The seed moderation blocker is fixed in code and migration form, but the live environment still requires the new migration to be applied before the worker can stop failing on the old constraint.

## Deferred

- This pass did not remove the older seed-specific frontend branches. That was not part of the blocker-removal scope here.
- This pass did not redesign builder thresholds or clustering strategy. It only made summary persistence reliable.

## Audit mismatch

- The repo already contained an earlier migration intended to allow `seed_asset`, but live schema evidence showed that the environment still had the pre-seed allowlist.
- This new migration exists specifically to repair that environment mismatch in a forward-safe way.

## Files changed

- [048_seed_asset_subject_type_constraint_hotfix.sql](/c:/Users/Joshua/projects/rora/backend-logic/migrations/048_seed_asset_subject_type_constraint_hotfix.sql)
- [discoverEmergentSeeds.js](/c:/Users/Joshua/projects/rora/aestheticBuilder/discoverEmergentSeeds.js)
- [rora_embed_worker.py](/c:/Users/Joshua/projects/rora/embed-worker/rora_embed_worker.py)
- [aesthetic-verse-blocker-removal-pass-2026-03-27.md](/c:/Users/Joshua/projects/rora/docs/reports/aesthetic-verse-blocker-removal-pass-2026-03-27.md)

## Verification run in this session

Executed:

- `npm --prefix aestheticBuilder run check:syntax`
- `npm --prefix backend-logic run check:syntax`
- `python -m py_compile embed-worker/rora_embed_worker.py`

All passed.

Not executed in this session:

- live application of migration `048_seed_asset_subject_type_constraint_hotfix.sql`
- live worker drain after applying the migration
- live manual builder run against the deployed environment

## Manual verification steps after deploy

### Blocker 1: seed asset moderation-state path

1. Apply the new migration:

```powershell
048_seed_asset_subject_type_constraint_hotfix.sql
```

2. Re-trigger the worker or drain queued jobs through the worker `/process` endpoint.

3. Confirm the worker no longer emits the old check-violation error.

4. Confirm successful seed moderation sync logs appear:

Expected worker log pattern:

- `Seed asset moderation state synced`

5. Verify rows now exist in `moderation_subject_state`:

```sql
select count(*) as seed_asset_subject_rows
from public.moderation_subject_state
where subject_type = 'seed_asset';
```

6. Verify pending job errors are no longer the subject-type check failure:

```sql
select status, count(*) as count
from public.verse_seed_embedding_jobs
group by status
order by status;
```

Optional spot-check:

```sql
select status, last_error
from public.verse_seed_embedding_jobs
where status in ('pending', 'processing')
order by updated_at desc
limit 10;
```

### Blocker 2: builder run summaries

1. Manually trigger the builder with the same environment the cron uses.

Example local trigger:

```powershell
npm --prefix aestheticBuilder start -- --verseType=aesthetics
```

If seed assets are meant to participate:

```powershell
$env:INCLUDE_SEED_ASSETS = "1"
npm --prefix aestheticBuilder start -- --verseType=aesthetics
```

2. Watch logs for:

- `Attempting builder run summary persistence`
- `Builder run summary persisted`

3. Confirm a row appears in the run table:

```sql
select run_id, verse_type, candidates_processed, clusters_formed,
       emergents_created, emergents_promoted, emergents_rotated,
       duration_ms, status, error_message, created_at
from public.verse_aesthetic_builder_runs
order by created_at desc
limit 10;
```

4. Verify no-op runs still create rows.

You should now see statuses like:

- `no_candidates`
- `no_clusters`
- `completed`
- `failed`

instead of silent absence.
