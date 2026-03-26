# Seed Asset Worker Wake Fix

Date: 2026-03-26

## Fixed

- Added an explicit worker wake call in `backend-logic/scripts/licensedAssetFetcher.js`
  - after the fetcher finishes queue work, it now counts pending seed jobs and calls the worker `/process` endpoint when pending jobs exist
  - it uses:
    - `EMBED_WORKER_URL` or `RORA_EMBED_WORKER_URL`
    - `EMBED_WORKER_TOKEN`
  - it logs both success and failure through the existing backend logger

- Normalized seed `verse_type` writes to `aesthetics`
  - added `normalizeSeedVerseType(...)` in `backend-logic/verseArch/seedAssetModel.js`
  - seed asset inserts now normalize `verse_seed_assets.verse_type`
  - seed job upserts now normalize `verse_seed_embedding_jobs.verse_type`
  - seed event inserts now normalize `verse_seed_asset_events.verse_type`
  - seed feature-source and suppression queries now normalize incoming verse type filters

- Added a legacy repair path for singular `aesthetic`
  - added `repairLegacySeedVerseTypes(...)` in `backend-logic/verseArch/seedAssetModel.js`
  - the fetcher now runs a best-effort repair for existing seed tables before its import pass
  - this is intended to fix already-queued singular-form rows on the next real cron run

## Partially Fixed

- The automatic wake path is implemented in code, but I did not run a non-dry fetcher invocation against the live DB in this pass
- The legacy verse-type repair logic is implemented, but I did not execute it against live rows in this pass

## Deferred

- No separate one-off backfill script was added for already-written live singular rows
- No worker-side verse-type normalization was added, because the fetcher-side repair + normalized writes address the source of truth more cleanly

## Audit Notes

- The worker wake helper was added in the fetcher rather than exporting/reusing the internal backend `triggerEmbedWorkerProcess(...)` helper from `verseService.js`
  - this keeps the change localized to the cron path

## Verification

Executed:

- `npm --prefix backend-logic run check:syntax`
- dry-run fetcher smoke:
  - `LICENSED_FETCH_ENABLED=1`
  - `DRY_RUN=1`
  - `FETCH_MAX_PER_RUN=1`
  - `FETCH_QUERY_SEEDS_JSON=["grunge"]`
  - `FETCH_SOURCE_OPENVERSE_ENABLED=1`
  - `FETCH_SOURCE_PEXELS_ENABLED=0`

Observed in the dry-run log:

- `inputVerseType` logged as `aesthetics`
- normalized `verseType` logged as `aesthetics`
- fetcher completed successfully with no write attempt in dry-run mode

Not executed:

- live non-dry fetcher run
- live worker `/process` wake from cron
- live DB repair/update of existing singular rows
