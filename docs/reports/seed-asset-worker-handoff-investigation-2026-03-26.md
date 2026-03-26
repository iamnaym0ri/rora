# Seed asset worker handoff investigation

## 1. What is currently working

- The licensed asset cron/fetcher successfully writes imported asset rows into `verse_seed_assets`.
- The same cron successfully writes queue rows into `verse_seed_embedding_jobs`.
- The queue rows are structurally valid enough for the worker claim path:
  - live `verse_seed_assets.status`: `queued = 20`
  - live `verse_seed_embedding_jobs.status`: `pending = 20`
  - live `verse_seed_asset_features`: `0` rows
- The fetcher code confirms this flow:
  - it inserts/updates `verse_seed_assets` in `backend-logic/scripts/licensedAssetFetcher.js`
  - it upserts `verse_seed_embedding_jobs` via `upsertSeedEmbeddingJob(...)` in `backend-logic/verseArch/seedAssetModel.js`

In other words, ingestion and queue creation are working.

## 2. What is failing

The missing step is the automatic handoff from queue creation to worker execution.

The seed jobs are being created, but nothing is waking the Python worker to run `POST /process`, and the worker is not polling automatically by default.

That is why the live queue rows remain:

- `status = pending`
- `claimed_at = null`
- `claimed_by = null`

The worker has not touched them at all.

## 3. Fetcher findings

- `backend-logic/scripts/licensedAssetFetcher.js` only:
  - fetches remote asset metadata
  - inserts/updates `verse_seed_assets`
  - upserts `verse_seed_embedding_jobs`
- It does **not** attempt to wake the worker after queueing.
- There is no code path in the fetcher that:
  - reads `EMBED_WORKER_URL`
  - reads `EMBED_WORKER_TOKEN`
  - calls `/process`
  - calls any helper equivalent to `triggerEmbedWorkerProcess(...)`

This is not subtle. The wake call is absent.

Contrast:

- normal post creation in `backend-logic/verseArch/verseService.js` explicitly does:
  - `await verseModel.upsertEmbeddingJob(...)`
  - `triggerEmbedWorkerProcess({ maxJobs: 25, maxSeconds: 60, traceId })`
- the seed asset fetcher does the first half only

Required env vars for the fetcher as currently written:

- DB/storage access:
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
- source config:
  - `LICENSED_FETCH_ENABLED`
  - `FETCH_QUERY_SEEDS_JSON`
  - `FETCH_SOURCE_OPENVERSE_ENABLED`
  - `FETCH_SOURCE_PEXELS_ENABLED`
  - `PEXELS_API_KEY` if Pexels is enabled

Required env vars for worker waking if the fetcher were to do it:

- `EMBED_WORKER_URL`
- `EMBED_WORKER_TOKEN`

Current local/backend env evidence:

- `EMBED_WORKER_URL`: missing
- `EMBED_WORKER_TOKEN`: missing

Silent failure risk:

- there is no silent worker-wake failure in the fetcher because no wake call exists at all
- per-asset DB persistence failures are caught and logged, but that is separate from the handoff problem

## 4. Worker findings

Runtime mode:

- The worker is explicitly described in code as:
  - `Option B: HTTP-triggered processor (scale-to-zero friendly)`
- `RUN_POLLER` exists, but defaults to `false`
- when run directly with `RUN_POLLER=false`, the file logs:
  - `RUN_POLLER is false; start with uvicorn to use the HTTP API`

That means the intended default mode is:

- expose FastAPI
- wait for someone to hit `POST /process`

Seed job support:

- yes, the worker code does support `verse_seed_embedding_jobs`
- `/process` first claims post jobs, then separately claims seed jobs
- seed claim SQL:
  - `from verse_seed_embedding_jobs`
  - `where status = 'pending'`
  - `and available_at <= now()`
- on claim it sets:
  - `status = 'processing'`
  - `attempt_count = attempt_count + 1`
  - `claimed_at = now()`
  - `claimed_by = WORKER_ID`
- it then calls `process_seed_asset_job(...)`
- on success it writes:
  - `verse_seed_asset_features`
  - `verse_seed_assets.status = 'processed'`
  - `verse_seed_embedding_jobs.status = 'done'`

So the worker code path for seed jobs is present and aligned.

## 5. Queue/status alignment findings

The critical status alignment is **not** broken.

Important distinction:

- `verse_seed_assets.status` is the asset lifecycle
  - live value currently: `queued`
- `verse_seed_embedding_jobs.status` is the worker queue lifecycle
  - live value currently: `pending`

The worker claims from `verse_seed_embedding_jobs.status = 'pending'`.

Live DB confirms:

- assets are `queued`
- jobs are `pending`
- jobs have `claimed_at = null`
- jobs have `claimed_by = null`

Conclusion:

- there is **no** fetcher-vs-worker mismatch on the actual queue status
- the observed `queued` state is coming from the asset table, not the queue table
- the worker is reading the correct table and the correct queue status

So this is **not** a `queued` vs `pending` bug.

## 6. Most likely root cause

The most likely root cause is:

- **the fetcher never triggers the worker after queueing**

and that combines with:

- **the worker is HTTP-triggered by default**
- **poller mode is disabled by default**
- **the current backend env does not even have `EMBED_WORKER_URL` configured**

Why this matches the real symptom:

- cron succeeded
- rows exist
- queue rows are valid and still `pending`
- no rows were ever claimed
- worker remains asleep

That is exactly what you would expect when:

1. jobs are inserted into the queue
2. nobody calls `POST /process`
3. no poller is running

## 7. Secondary contributing issues

These are not the primary cause of the current “sleeping worker” symptom, but they will matter next:

- Live seed asset rows/jobs are using `verse_type = 'aesthetic'`
- Live canonical seeds in `verse_aesthetics_seed` use `verse_type = 'aesthetics'`

That mismatch will likely affect canonical matching/classification after the worker wakeup issue is fixed.

Also:

- `EMBED_WORKER_URL` and `EMBED_WORKER_TOKEN` are absent from the current backend env I inspected
- so even if a wake helper were added right now in this environment, it would still need env wiring

Unverified from repo/runtime:

- whether the currently deployed worker service is running the newest seed-job code

But that is not needed to explain the present symptom, because the handoff fails before the worker is ever invoked.

## 8. Exact fix recommendation

Do not use a vague “check the worker” fix.

The exact change needed is:

- add an explicit post-enqueue worker wake call to `backend-logic/scripts/licensedAssetFetcher.js`
- use the same pattern already used in `backend-logic/verseArch/verseService.js`
  - call `POST ${EMBED_WORKER_URL}/process?max_jobs=...&max_seconds=...`
  - send `Authorization: Bearer ${EMBED_WORKER_TOKEN}` when configured
- provide the cron/backend service with:
  - `EMBED_WORKER_URL`
  - `EMBED_WORKER_TOKEN`

If you prefer an always-on worker instead of event-driven wakeups, the alternative is:

- run the worker with `RUN_POLLER=1` in a non-sleeping service

But that is a different runtime model than the current code’s default design.

Given the current architecture, the correct fix is:

- **fetcher-triggered wake call + env wiring**

## 9. Minimal verification plan

After the fix, verify in this order:

1. Run the licensed asset cron once.
2. Confirm cron logs show:
   - asset rows inserted/updated
   - queue rows upserted
   - worker `/process` call attempted
   - worker `/process` call succeeded
3. Confirm live DB queue movement:
   - `verse_seed_embedding_jobs.status` changes from `pending` to `processing` to `done`
   - `claimed_at` and `claimed_by` become non-null during processing
4. Confirm asset movement:
   - `verse_seed_assets.status` changes from `queued` to `processing` to `processed`
   - `processed_at` becomes non-null
5. Confirm feature output:
   - rows appear in `verse_seed_asset_features`
6. Confirm worker logs show:
   - `Seed jobs claimed`
   - `Processing seed job`
   - batch completion with `done > 0`

If those happen, the handoff is fixed.
