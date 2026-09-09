# Runtime, Worker, and Data-Access Recon

Date: 2026-09-01
Mode: read-only recon
Production mutation: none

This report answers the questions in `docs/parking2.md` from repository code, git history, live Railway metadata/logs, and read-only database queries. Secret values and credential-bearing URLs are intentionally omitted. Confidence labels mean:

- **PROVEN** — directly observed in code and/or current live state.
- **STRONG EVIDENCE** — multiple sources agree, but a current physical-catalog or request-path observation was unavailable.
- **UNCERTAIN** — the available evidence does not support a definitive answer.

The worktree was already heavily modified before this recon. In particular, the local embedding worker and builder are newer than their live deployments, and Recommendation V2 is untracked and not deployed. This report distinguishes those states throughout.

## Executive Summary

The operator's scraper-to-builder model is substantially correct, with one important refinement: coordination is both database-driven and HTTP-triggered. `scrapper` writes asset and queue rows through Supabase PostgREST, then calls `adorable-analysis` at `/process` to wake it. The Python worker claims the queue with direct PostgreSQL, generates 512-dimensional OpenCLIP vectors, writes vector/features rows with direct PostgreSQL, and the weekly builder scans a derived feature-source view with pgvector distance queries. Builder does not consume a queue.

The live pipeline is currently impaired at its direct-PostgreSQL stages. The scraper is still adding and queuing assets, but recent `adorable-analysis` wakes fail with PostgreSQL authentication errors, leaving 150 seed jobs pending. Builder is also `CRASHED`, with live SQLSTATE `28P01` password-authentication failures. This is a credential/configuration failure, not evidence that builder logic is obsolete.

`verse rec worker` is a separate daily aggregation cron. It does not create vectors and does not serve Self-Verse or Discovery Loop. It reconciles `verse_hub_events` into two Verse Hub V1 aggregate tables; the deployed recommendation service reads both. It is therefore active and required for the current live V1 output, although an untracked Recommendation V2 path does not use those aggregates. It is not safe to decommission until that newer path is deployed, the V1 consumer is removed, and its response-contract impact is audited.

There are two distinct vector domains:

1. The established Aesthetic domain: global feed/seed vectors, canonical/emergent aesthetics, Aesthetic feed RPCs, the embedding worker, and builder.
2. The newer Self-Verse domain: verse/recipe-scoped target vectors and clusters, with separate jobs and KNN RPCs.

The new Self-Verse producer path is not operationally complete in live production: the current database has two pending feature jobs but zero target features and zero clusters. Its processor is exposed through a manager-only endpoint and a manual script, but no scheduled Railway processor was found. Discovery Loop ranking is default-off and no visible live route integration was found.

Current disposition:

| Item | Disposition | Evidence summary |
|---|---|---|
| `rora` | `ACTIVE_REQUIRED` | Main API; broad Supabase, session PostgreSQL, and Railway Redis access. |
| `scrapper` | `ACTIVE_REQUIRED`, producer healthy | Daily Pexels ingestion succeeds; worker wake currently fails downstream. |
| `adorable-analysis` | `ACTIVE_BROKEN` | Current queue/vector worker; PostgreSQL auth failures since 2026-08-30. |
| `builder` | `ACTIVE_BROKEN` | Unique emergent-aesthetic builder; SQLSTATE `28P01`; no replacement found. |
| `verse rec worker` | `ACTIVE_REQUIRED` for live V1 | Daily aggregate producer with a proven deployed consumer. |
| Self-Verse media processor | `DORMANT/INCOMPLETE` | Jobs exist; no scheduled runtime found; zero produced features/clusters. |
| Discovery Loop ranker | `DORMANT/GATED` | Default-off; no production route integration found. |
| `function-bun` | likely dead | Hello-world service; no database or application consumer found. |

Implementation-status accounting required by repository policy:

- **Fixed:** none; fixes were prohibited by the recon brief.
- **Partially fixed:** none.
- **Deferred:** credential repair, deployment synchronization, endpoint cutover, worker cleanup, and role hardening.
- **Audit mismatches:** local/live code drift for the worker and builder; untracked Recommendation V2 is absent from live; worker heartbeats exist only in newer local code; the Self-Verse feature schema exists without an active producer; prior documentation that the builder source view was absent is contradicted by the current live Data API.

## Runtime Inventory

| Runtime | Entry point / command | Execution model | Actual data clients | Primary role |
|---|---|---|---|---|
| `rora` | `backend-logic/server.js`; `node server.js` | Long-lived HTTP API plus in-process schedulers | `@supabase/supabase-js`, `connect-pg-simple`/`pg`, Redis | API, Auth/Data API/RPC/Storage access, sessions, realtime/rate-limit bus |
| `Redis` | Managed Railway Redis | Long-lived | Redis protocol | Railway-local rate limiting and cross-instance realtime bus |
| `adorable-analysis` | `embed-worker/rora_embed_worker.py`; Uvicorn | Scale-to-zero HTTP worker | Psycopg 3 direct PostgreSQL; optional Supabase URL only for Storage URL construction | OpenCLIP embedding, aesthetic classification, queue processing, moderation scans |
| `builder` | `aestheticBuilder/discoverEmergentSeeds.js`; `npm start` | Weekly cron | Node `pg.Client` | Cluster unlabelled vectors; create/promote/rotate aesthetic seeds |
| `scrapper` | `backend-logic/scripts/licensedAssetFetcher.js`; `npm run fetch:licensedAssets` | Daily cron | Shared Supabase client; optional Storage; HTTP to worker | Fetch licensed Pexels assets, persist metadata, enqueue embedding work |
| `verse rec worker` | `backend-logic/scripts/computeDailyStats.js`; `npm run compute:verseStats` | Daily cron | Shared Supabase client | Reconcile Verse Hub V1 global/pair aggregates |
| Self-Verse media processor | `scripts/processSelfVerseFeatureJobs.js` or manager route | Manual/manager-triggered; no live dedicated service found | Supabase model + HTTP to embedding worker | Produce verse/recipe-scoped feature and cluster rows |
| `function-bun` | Bun hello-world start command | Scale-to-zero HTTP service | None found | No Rora function/consumer found |
| Production gateway bridge | Standby bridge runtime | Long-lived, private | HTTP tunnel | Railway-private HTTP/Supabase gateway route to Tailnet target |
| Production PG bridge | Standby bridge runtime | Long-lived, private | TCP tunnel | Railway-private PostgreSQL route to Tailnet Supavisor target |
| Candidate gateway/PG bridges | Certification bridges | Long-lived, private | HTTP/TCP tunnel | Duplicate, VPS-shaped certified candidates; not used by apps |
| `rora-vps-probe` | Idle probe command | Long-lived idle | Credentials present, no active client | Certification-only residue |
| `rora-tail-probe` | Idle probe command | Long-lived idle | None relevant | Marked decommissioned but still deployed |

Additional logical background jobs run inside `rora` rather than as separately cut-over services. They inherit the `rora` Supabase/Redis endpoint: retention and taste-checkpoint cleanup, tripwire cleanup, variant-layer work, moderation and interpretation schedulers, resident observation, automation, and realtime distribution. No additional independent database endpoint was found for them.

No live Spotify poller service was found in the inspected Railway project, despite repository/manifest material. Its production status is **UNCERTAIN**; it is not part of the proven live atomic set unless another project or scheduler is later identified.

## Current Database Connections

### Current live topology

```mermaid
flowchart LR
  subgraph R[Railway application plane]
    API[rora]
    SCR[scrapper]
    REC[verse rec worker]
    EMB[adorable-analysis]
    BLD[builder]
    REDIS[(Railway Redis)]
    FB[function-bun]
    PROD[production bridges\nold private target]
    CAND[candidate bridges\ncertified VPS target]
  end

  MSHTTP[Managed Supabase\nHTTPS gateway]
  MSPG[Managed Supabase\nconnection pooler]

  API -->|SUPABASE_URL| MSHTTP
  API -->|DATABASE_URL :5432 session-mode| MSPG
  API -->|REDIS_URL| REDIS
  SCR -->|SUPABASE_URL| MSHTTP
  SCR -->|HTTPS /process wake| EMB
  REC -->|SUPABASE_URL| MSHTTP
  EMB -.->|DATABASE_URL :6543\ncurrently auth-failing| MSPG
  BLD -.->|DATABASE_URL :6543\ncurrently auth-failing| MSPG
  FB -->|no DB use found| FB

  PROD -. no application references .-> API
  CAND -. no application references .-> API
```

| Runtime | `SUPABASE_URL` use today | `DATABASE_URL` use today | Redis | Other service calls |
|---|---|---|---|---|
| `rora` | Broad PostgREST/RPC/Auth/Storage through shared clients | `connect-pg-simple` session table only | Rate limits/realtime | Calls embedding endpoints for Self-Verse features |
| `scrapper` | PostgREST writes; Storage only if mirroring enabled | None | None | Calls worker `/process` after ingestion |
| `adorable-analysis` | Optional; only builds public Storage object URL when an object key is supplied | All queue claims, vector reads/writes, and moderation SQL | None | External model libraries; optional Google Vision |
| `builder` | None | All reads/writes, including pgvector KNN | None | Optional naming HTTP API, not configured live |
| `verse rec worker` | PostgREST reads/writes | None | None | None |
| Self-Verse media processor | Through the `rora` shared client | None in the backend processor | Inherits API process only | Calls worker stateless `/embed/text` and `/embed/image` |
| `function-bun` | None found | None found | None | None found |

The currently supplied managed endpoints are actively used, except:

- `RUN_POLLER` on `adorable-analysis` does not activate polling under Uvicorn because the poller is only entered in the module's `__main__` block.
- Live `adorable-analysis` has no `SUPABASE_URL`; that does not explain queue-claim failure because queue processing uses `DATABASE_URL`.
- Several scraper variables are stale or ineffective; details appear under Dead / Duplicate Infrastructure.

## Private Data Plane Interfaces

The locked private design already provides the correct surfaces; no third database bridge is needed:

| Access pattern | Correct route after cutover | Applicable runtimes |
|---|---|---|
| PostgREST, RPC, Auth, Storage gateway | Railway-private gateway bridge → Tailscale → OVH gateway `:8000` | `rora`, `scrapper`, `verse rec worker` |
| Direct SQL and pgvector | Railway-private PG bridge → Tailscale → OVH Supavisor transaction mode `:6543` | `rora` session store, `adorable-analysis`, `builder` |
| Cache/event bus | Railway-local Redis | `rora`; no OVH cutover |
| Stateless embedding HTTP | Existing authenticated worker HTTP endpoint | `scrapper` wake and Self-Verse embedding adapter |
| Browser | Rora API only | Browser must receive no Supabase/PostgreSQL/Storage/Tailscale endpoint |

Raw PostgreSQL `:5432` remains unpublished. The future `DATABASE_URL` shape must use a tenant-qualified Supavisor database role at the private PG bridge `:6543`; a plain `postgres` username is not the expected transaction-pool identity.

The production-named gateway and PG bridges still point at the old, non-VPS private target. Separate candidate bridges point at the certified VPS target. None of the inspected application services currently references either bridge. Retargeting, environment changes, and candidate deletion were explicitly outside this recon.

## Scrapper Pipeline

The service is named `scrapper` in Railway and the source file uses the conventional spelling “fetcher.” Its current implementation is Pexels-only.

### Proven flow

1. `licensedAssetFetcher.js` loads the Pexels aesthetic-family registry and calls the Pexels adapter.
2. It normalizes licensing/source metadata and checks the existing source/fingerprint state.
3. It inserts or updates `verse_seed_assets` through Supabase PostgREST.
4. For each new or changed asset it upserts one `verse_seed_embedding_jobs` row on `asset_id`.
5. It updates `verse_seed_fetch_state` for pagination/cooldown/retry continuity.
6. When the fetch pass ends it sends an authenticated HTTP `POST` to `adorable-analysis` `/process`.

The database queue is authoritative; the HTTP call is a wake-up optimization. If the worker call fails, jobs remain pending for a later wake.

### URLs versus mirrored binaries

By default, the scraper stores the external Pexels image and thumbnail URLs. Binary mirroring only occurs when `FETCH_MIRROR_BINARIES_DEFAULT` is enabled and licensing allows it, in which case the scraper downloads the object and uses the shared Storage uploader before persisting its object/public URL. That flag is absent in the inspected live environment, so the current live behavior is external-URL storage rather than binary mirroring.

`FETCH_SOURCE_OPENVERSE_ENABLED` is read, but the current script logs that Openverse is ignored. An Openverse adapter exists in the repository but is not part of this production fetch pass.

### Failure and retry behavior

- Source duplication/fingerprint checks make unchanged assets a no-op.
- Queue upsert on `asset_id` makes requeue idempotent.
- Fetch-state rows preserve page/cooldown progress across daily runs.
- Worker jobs retain status, attempt count, and `available_at`; failed seed processing is delayed/requeued until retry policy is exhausted.
- The latest live scraper run successfully inserted/updated assets and then received HTTP 500 from the worker wake. This is a downstream database-auth failure, not a Pexels or scraper PostgREST failure.

The correct cutover path is `SUPABASE_URL` → private gateway bridge → OVH `:8000`, with the matching self-hosted service-role credential. Its worker URL/token do not change merely because the database authority changes.

## Embedding Worker

`adorable-analysis` is the Python embedding/vector processor. It is not merely an analysis API.

### Inputs and triggers

- `POST /process`: called by the scraper and other operators; claims database queues.
- `POST /embed/text` and `POST /embed/image`: stateless embedding endpoints used by the Self-Verse adapter.
- `POST /moderation/scan-media`: moderation scanning in the newer worktree.
- A poller exists in source, but the live Uvicorn command does not execute the `__main__` branch; the live service is HTTP-triggered and scale-to-zero.

### Model and writes

The default local model is OpenCLIP `ViT-B-32` with `laion2b_s34b_b79k`, producing normalized 512-dimensional embeddings. Google Vision safe-search is optional. Queue processing uses Psycopg 3 and direct SQL:

- `verse_embedding_jobs` → `verse_feed_post_features`
- `verse_seed_embedding_jobs` + `verse_seed_assets` → `verse_seed_asset_features`, asset status/moderation fields, and moderation subject state
- `moderation_media_jobs` → moderation state in the newer local revision
- `platform_process_runs` heartbeat rows in the newer local revision

Claims use a single CTE with `FOR UPDATE SKIP LOCKED`, changing pending work to processing inside a transaction. Most work then uses short-lived autocommit connections. pgvector classification is direct SQL with the cosine-distance `<=>` operator and `vector(512)` casts.

### Live state and deployment drift

The live service runs commit `50e9299d6f98877d6bb9ce5a446a749b8c7f82e7` from 2026-07-09. The current worktree worker is materially newer. Its primary post/seed queue and vector behavior already exists in the deployed revision, but newer moderation/heartbeat hardening does not.

Live evidence shows:

- 2026-08-28: a successful batch claimed and completed 25 seed jobs with no errors.
- 2026-08-30 through 2026-09-01: `/process` attempts fail while reaping or claiming work because PostgreSQL rejects authentication.
- Current seed-job state: 150 pending, 0 processing, 3,030 done, 0 error.
- Current asset state: 150 queued, 3,028 processed, 2 error.
- Latest vector feature production is 2026-08-29.
- `platform_process_runs` has zero rows, consistent with the older deployed revision rather than proof that the current heartbeat code is broken.

### Supavisor transaction-mode compatibility

The worker does not use `SET`-dependent session state, `LISTEN/NOTIFY`, temporary tables, session advisory locks, or cross-request connection affinity. Its claim is one transactional CTE; its pgvector work is ordinary SQL. Those behaviors are compatible with the locked private PG bridge to Supavisor transaction mode.

There is one qualification: Psycopg 3 automatically prepares frequently repeated statements after its threshold, and the code does not pass `prepare_threshold=None`. Supabase's transaction-pool guidance says prepared statements should be disabled for this mode, and Psycopg documents the default auto-prepare behavior. Most worker connections execute a given statement only once, and the worker previously succeeded against managed Supavisor `:6543`, so the main queue path has strong empirical compatibility. A loop such as media scanning could repeat a statement enough times on one connection to expose a latent incompatibility. Sources: [Supabase prepared-statements guidance](https://supabase.com/docs/guides/troubleshooting/disabling-prepared-statements-qL8lEL) and [Psycopg prepared-statements documentation](https://www.psycopg.org/psycopg3/docs/advanced/prepare.html).

Conclusion: **STRONG EVIDENCE** the worker should use the same private PG bridge `:6543`, but transaction-pool compatibility should not be called fully certified until auto-prepare behavior is tested or deliberately configured in a later implementation pass.

## Vector Storage

The Aesthetic and Self-Verse vector systems share pgvector and a 512-dimensional embedding convention, but they are separate data domains with separate scope, queues, writers, and consumers.

### Vector/aesthetic pipeline

```mermaid
flowchart LR
  PEX[Pexels API] --> SCR[scrapper]
  SCR -->|PostgREST insert/update| ASSET[(verse_seed_assets)]
  SCR -->|PostgREST upsert| JOB[(verse_seed_embedding_jobs)]
  SCR -->|authenticated POST /process| EMB[adorable-analysis]
  JOB -->|Psycopg claim\nSKIP LOCKED| EMB
  ASSET --> EMB
  MODEL[OpenCLIP ViT-B-32\n512-D normalized vectors] --> EMB
  EMB -->|direct PG vector writes| FEAT[(verse_seed_asset_features)]
  POSTJOB[(verse_embedding_jobs)] --> EMB
  EMB --> POSTFEAT[(verse_feed_post_features)]
  FEAT --> VIEW[(verse_builder_feature_sources view)]
  POSTFEAT --> VIEW
  VIEW -->|weekly scan; <=> KNN| BLD[builder]
  BLD --> SEEDS[(verse_aesthetics_seed\ncanonical + emergent vectors)]
  SEEDS -->|classification input| EMB
  POSTFEAT --> FEED[Aesthetic feed/explore/search]
  SEEDS --> FEED
```

The diagram corrects a simplistic “service chain” reading: the scraper does not stream assets through the worker to builder. It persists assets/jobs first, wakes the worker over HTTP, and builder later scans a view. The database is the durable handoff at both boundaries.

### Aesthetic/global vector domain

| Relation / interface | Vector or feature data | Writer | Consumer |
|---|---|---|---|
| `verse_embedding_jobs` | Post embedding/label jobs | Rora Aesthetic post paths | Embedding worker |
| `verse_feed_post_features` | `img_emb`, `txt_emb` (512-D); `aesthetic_vec`; top aesthetic fields | Embedding worker; some backend metadata paths | Aesthetic feed, explore, search, recommendation, taste paths; builder view |
| `verse_feed_user_profiles` | `taste_emb` | `upsert_feed_user_taste_emb` RPC/backend | Aesthetic personalization |
| `verse_seed_assets` | Asset/source state | Scraper | Worker and builder view |
| `verse_seed_embedding_jobs` | Seed work queue | Scraper | Embedding worker |
| `verse_seed_asset_features` | Image/text vectors and aesthetic classification | Embedding worker | Builder view |
| `verse_builder_feature_sources` | Union/projection of eligible post and seed feature sources | View | Builder |
| `verse_aesthetics_seed` | `seed_emb` (512-D), `seed_vec`, canonical/emergent state | Builder/canonical management | Worker classification and Aesthetic backend |
| `aesthetic_knn_post_ids` | Cosine KNN RPC | Database function | Aesthetic backend |
| `aesthetic_related_post_ids` | Related-post KNN RPC | Database function | Aesthetic backend |
| `upsert_feed_user_taste_emb` | Taste-vector write RPC | Database function | Aesthetic backend |

Live relation counts observed through the read-only Data API:

| Relation | Rows / status |
|---|---:|
| `verse_seed_assets` | 3,180 |
| `verse_seed_embedding_jobs` | 3,180 total; 150 pending, 3,030 done |
| `verse_seed_asset_features` | 3,059 |
| `verse_embedding_jobs` | 66 total; 35 done, 31 error, 0 pending |
| `verse_feed_post_features` | 3,009 |
| `verse_aesthetics_seed` | 124 total; 100 active canonical, 1 active emergent |
| `verse_aesthetic_builder_runs` | 26 |
| `verse_builder_feature_sources` | 5,933 |

Physical index verification was limited because the direct read-only catalog connection could not route over the local environment's IPv6 path and the live worker/builder database credentials currently fail. Source evidence says the canonical seed table uses an IVFFlat cosine index (`lists=100`) and the Self-Verse migration refers to an existing `verse_feed_post_features_img_emb_hnsw` index. Treat those two legacy index-presence claims as **STRONG EVIDENCE**, not a fresh physical-catalog proof. Vector dimensions and `<=>` queries are **PROVEN** from executable code.

### Self-Verse vector domain

| Relation / interface | Role | Current live evidence |
|---|---|---|
| `self_verse_target_feature_jobs` | Verse/recipe-scoped feature queue | 2 pending |
| `self_verse_target_features.embedding` | 512-D target vector; partial ready HNSW cosine index | 0 rows |
| `self_verse_media_clusters.centroid` | 512-D local cluster centroid; partial active HNSW cosine index | 0 rows |
| `self_verse_similar_targets` | Scoped KNN RPC | Present |
| `self_verse_related_targets` | Scoped related-target RPC | Present |
| `self_verse_signal_events` | Verse-local behavioral events | Separate non-vector signal domain |
| `self_verse_interest_profiles` | Verse-local interest profile | Separate non-vector signal domain |
| `self_verse_target_signal_stats` | Per-target behavioral aggregates | Separate non-vector signal domain |

The backend processor calls the same worker's stateless embedding endpoints and then writes the vectors itself through Supabase. The Python `/process` queue processor does not claim `self_verse_target_feature_jobs`. Self-Verse clusters are local to verse/recipe/feature-kind/model scope and explicitly do not write `verse_aesthetics_seed`.

## Builder

Classification: **`ACTIVE_BROKEN`**.

The builder exists to discover aesthetic groupings not covered by the canonical catalogue. The current worktree:

1. Reads recent unclassified vector sources from `verse_builder_feature_sources`.
2. Performs pgvector cosine-neighbor queries with `<=>`.
3. Builds clusters in process and evaluates cohesion and novelty against `verse_aesthetics_seed`.
4. Inserts/updates emergent or canonical seed rows, rotates/promotes candidates, and reclassifies contributing post features.
5. Records the run in `verse_aesthetic_builder_runs`.

It does not consume a job table. It is a weekly derived-data scan using a direct Node `pg.Client`. It has no Supabase client, RPC, Storage, or Redis dependency. Its optional naming HTTP API is not configured live.

### Live crash reason

The live service is `CRASHED`. Its weekly cron is `0 0 * * 1`, root directory is `aestheticBuilder`, and start command resolves to `npm start` → `node discoverEmergentSeeds.js`. Recent logs show SQLSTATE `28P01`: password authentication failed for its PostgreSQL user. A second attempt to persist the failed run summary also failed for the same reason.

That is a proven credential/configuration failure. It is not a transient JavaScript exception and not a pgvector incompatibility diagnosis.

The database still contains 26 builder-run records. The latest successful record, 2026-08-27, completed after processing 364 candidates and creating one emergent cluster; the preceding completed run processed 389 and promoted one. This demonstrates meaningful recent output before authentication broke.

### Requirement and replacement check

No service replaces its global emergent-aesthetic function. Self-Verse media clustering is verse/recipe-scoped, default conservative, and never writes global aesthetic seeds. Rora can continue serving existing seeds and features while builder is down, so it is not request-path critical; however, ongoing emergent discovery, promotion, rotation, and reclassification stop.

The local builder is materially newer than the live deployment (`ee65f3e2…`, deployed 2026-03-31). The deployed version still uses the same direct-PG architecture and core relations, but local hardening must not be attributed to production.

`verse_aesthetic_builder_runs` has no live feature consumer found. It is an operational/audit ledger written by builder and referenced by exposure/hardening material, not a recommendation input.

## Verse Recommendation Worker

Classification: **`ACTIVE_REQUIRED` for the deployed Verse Hub V1 recommendation path; modernization/decommission candidate only after consumer removal**.

The service runs `backend-logic/scripts/computeDailyStats.js` daily at `0 0 * * *`. Its deployed source matches the current deployed `rora` revision (`87aaf188eaa48bfa8f18e886a0f554dba5de7ad8`). It uses only the shared Supabase client and service-role credential:

- Reads the last seven days of `verse_hub_events`, capped at 50,000 events.
- Recomputes/upserts daily impression, click, enter, join, dismiss, and like aggregates into `verse_global_stats_daily`.
- Groups user/day enter, join, and like activity into pair co-occurrence aggregates in `verse_pair_stats_daily`.
- Uses no direct PostgreSQL, Redis, external API/model, Storage, Realtime, or job queue.

Request ingestion also incrementally updates global daily stats, making the cron a reconciliation producer for global figures. The cron remains the primary producer found for pair statistics.

### Proven consumer

The deployed V1 recommendation service calls `verseEventModel.getGlobalStatsByWindow()` and `getPairStatsByWindow()`. It uses the first for momentum/trending contribution and the second for co-occurrence similarity/likely-next contribution in the recommendation snapshot. Therefore these are not write-only tables.

Live logs on 2026-09-01 show successful completion with six global rows and two pair rows; preceding days also completed. Current table counts are 160 global daily rows and 16 pair daily rows.

### Relationship to newer recommendation systems

It does **not** belong to the Self-Verse or Discovery Loop architecture:

- Self-Verse uses verse-local signals, interest profiles, target stats, and scoped media vectors.
- Discovery Loop's ranker consumes those Self-Verse domains when enabled.
- Aesthetic feed recommendation uses `verse_feed_post_features`, `aesthetic_vec`, aesthetic seeds, and vector RPCs.
- Verse rec worker serves the cross-Verse Verse Hub V1 snapshot.

The worktree contains untracked Recommendation V2 model/service files. V2 reads verses, memberships, likes, posts, and raw `verse_hub_events`, and maintains a separate taste-profile/checkpoint path. It does not read the two daily worker tables. However, these files are absent from the live deployment commit, and the locally modified wrapper still invokes the V1 snapshot for compatibility. V2 is therefore evidence of intended supersession, not a live replacement.

The service fits the brief's choices as **A today** and potentially **B later**. It is not C, D, or E: it does not duplicate Self-Verse, its output has a live consumer, and it is not safely decommissionable now.

## Producer -> Consumer Graph

| Producer | Output | Consumer | Live feature / outcome | Proof result |
|---|---|---|---|---|
| `rora` event ingestion | `verse_hub_events` | Verse rec worker; untracked V2 model | V1 aggregates; future V2 activity | Consumer proven |
| Verse rec worker | `verse_global_stats_daily` | Deployed V1 recommendation service | Momentum/trending snapshot | Consumer proven |
| Verse rec worker | `verse_pair_stats_daily` | Deployed V1 recommendation service | Co-occurrence/likely-next snapshot | Consumer proven |
| Scrapper | `verse_seed_assets` | Embedding worker; builder view | Licensed seed corpus | Consumer proven |
| Scrapper | `verse_seed_embedding_jobs` | Embedding worker `/process` | Durable seed embedding queue | Consumer proven, currently auth-blocked |
| Embedding worker | `verse_seed_asset_features` | `verse_builder_feature_sources` → builder | Seed vectors for discovery | Consumer proven, current production stalled |
| Embedding worker | `verse_feed_post_features` | Aesthetic backend and builder view | Aesthetic feed/search/taste and builder candidates | Consumer proven |
| Builder | `verse_aesthetics_seed` | Embedding worker classifier; Aesthetic backend | Canonical/emergent labels and seeds | Consumer proven |
| Builder | `verse_aesthetic_builder_runs` | No live feature consumer found | Operational audit history only | No feature consumer found |
| New local embedding worker | `platform_process_runs` | Resident observer/control-plane code | Worker heartbeat visibility | Producer absent live; table empty |
| Self-Verse signal service | Signal events/profiles/target stats | Discovery Loop ranker | Local behavioral ranking, when enabled | Consumer exists in code but visible integration is gated/off |
| Self-Verse feature queue writers | `self_verse_target_feature_jobs` | Manual/manager-triggered backend processor | Intended scoped vector production | Consumer code exists; no scheduled live runtime found |
| Self-Verse media processor | Target features/clusters | Discovery Loop ranker + scoped KNN RPC callers | Intended local semantic ranking | Expected output absent live |

Two asymmetric gaps matter:

- **Producer without a feature consumer:** builder-run ledger has no live feature consumer; that is acceptable for an audit ledger, not proof builder itself is unused.
- **Consumer/code without an operating producer:** Self-Verse ranking can use feature/cluster data, but the live database has pending jobs and no produced vectors/clusters, and no scheduler was found.

## Live Railway State

This is a read-only snapshot of the production environment in the inspected Railway project. Endpoint values are reduced to class/shape.

| Service | State | Schedule / start | Domains | DB endpoint class | Code/env finding |
|---|---|---|---|---|---|
| `rora` | `SUCCESS` | `node server.js` | 2 public; sleep off | Managed Supabase HTTPS + managed pooler `:5432`; Railway Redis private | Uses all three endpoint classes |
| `Redis` | `SUCCESS` | Managed Redis | Private only | Railway-local | Used by `rora` |
| `adorable-analysis` | `SLEEPING` | Uvicorn; HTTP-triggered | 1 public; sleep on | Managed Supabase pooler `:6543` | Uses direct DB; current auth failure; no live `SUPABASE_URL` |
| `builder` | `CRASHED` | Weekly `0 0 * * 1`; `npm start` | None | Managed Supabase pooler `:6543` | Uses DB; SQLSTATE `28P01` |
| `scrapper` | `SUCCESS` | Daily cron; licensed-asset script | None | Managed Supabase HTTPS | Uses gateway and worker HTTP; live ingestion succeeds |
| `verse rec worker` | `SUCCESS` | Daily `0 0 * * *`; daily-stats script | None | Managed Supabase HTTPS | Uses gateway; latest batch succeeded |
| `function-bun` | `SLEEPING` | Bun hello-world | 1 public | None | No DB env/client found |
| Production gateway bridge | `SUCCESS` | Private bridge | No public domain | Old private/Tailnet target | Not referenced by app envs |
| Production PG bridge | `SUCCESS` | Private bridge | No public domain | Old private/Tailnet target `:6543` | Not referenced by app envs |
| Candidate gateway bridge | `SUCCESS` | Private bridge | No public domain | Certified VPS-shaped target `:8000` | Not referenced by app envs |
| Candidate PG bridge | `SUCCESS` | Private bridge | No public domain | Certified VPS-shaped target `:6543` | Not referenced by app envs |
| `rora-vps-probe` | `SUCCESS` | Idle sleep | None | Candidate credentials copied in | Certification residue; overprivileged |
| `rora-tail-probe` | `SUCCESS` | Idle sleep | None | None relevant | Environment marks it decommissioned |

Important non-secret environment-name inventory:

- `rora`: `SUPABASE_URL`, service-role key, anon key, JWT/auth settings, `DATABASE_URL`, `REDIS_URL`, embedding worker URL/token.
- `scrapper`: `SUPABASE_URL`, service-role key, Pexels key, worker URL/token, fetch controls.
- `verse rec worker`: `SUPABASE_URL`, service-role key.
- `adorable-analysis`: `DATABASE_URL`, worker auth token, OpenCLIP settings, Google Vision settings, `RUN_POLLER`.
- `builder`: `DATABASE_URL`; no live naming API settings found.

No application runtime currently points to the candidate VPS bridge or the production-named private bridge. All proven database-using application services remain on managed Supabase endpoint classes.

## Post-Cutover Connectivity Map

```mermaid
flowchart LR
  Browser[Browser / Vercel] -->|api.rorasocial.com only| API[rora]

  subgraph Railway[Railway application plane]
    API
    SCR[scrapper]
    REC[verse rec worker]
    EMB[adorable-analysis]
    BLD[builder]
    REDIS[(Railway Redis)]
    GW[production gateway bridge\nprivate :8080]
    PG[production PG bridge\nprivate :6543]
  end

  API -->|SUPABASE_URL| GW
  SCR -->|SUPABASE_URL| GW
  REC -->|SUPABASE_URL| GW
  API -->|DATABASE_URL| PG
  EMB -->|DATABASE_URL| PG
  BLD -->|DATABASE_URL| PG
  API -->|REDIS_URL unchanged| REDIS
  SCR -->|authenticated /process| EMB
  API -->|stateless embed endpoints| EMB

  GW --> TS[Tailscale private transport]
  PG --> TS
  TS --> OVHGW[OVH Supabase gateway :8000]
  TS --> SUP[OVH Supavisor transaction :6543]
  OVHGW --> DATA[(OVH private data plane)]
  SUP --> DATA
```

| Runtime | Environment to switch | Destination | Why | Atomic requirement |
|---|---|---|---|---|
| `rora` | `SUPABASE_URL` + matching self-hosted service-role/anon/JWT-auth continuity; `DATABASE_URL` | Gateway bridge + PG bridge | Main Data API/Auth/Storage/RPC and session store | Mandatory |
| `scrapper` | `SUPABASE_URL` + matching service-role credential | Gateway bridge | Asset, fetch-state, and queue writes; optional Storage | Mandatory |
| `verse rec worker` | `SUPABASE_URL` + matching service-role credential | Gateway bridge | Reads events and writes aggregates | Mandatory, unless paused throughout window |
| `adorable-analysis` | `DATABASE_URL`; supply/switch `SUPABASE_URL` if Storage object-key URL construction is required | PG bridge; gateway origin as applicable | Claims jobs and writes vectors directly | Mandatory before any post-cutover wake |
| `builder` | `DATABASE_URL` | PG bridge | Reads vector view and writes aesthetic seeds/runs | Must be switched before it is allowed to run; can remain stopped during window |
| Redis | No change | Railway-local Redis | Not in OVH data plane | Can remain |
| Self-Verse processor | Inherits `rora` gateway; worker HTTP URL remains | Gateway through `rora`, stateless worker HTTP | Backend owns its feature writes | Covered by `rora` switch |
| `function-bun` | None | No DB path | No data client found | Outside set |

## Atomic Cutover Set

The database-writing set is one consistency group even though the services use two protocols:

```text
Gateway writers: rora + scrapper + verse rec worker
Direct-PG consumers/writers: adorable-analysis + builder + rora session store
Unchanged side plane: Railway Redis
```

They share overlapping production state:

- `rora`/scrapper can enqueue work that `adorable-analysis` must claim from the same authority.
- The worker writes features that builder and Rora must read from the same authority.
- Builder writes aesthetic seeds used by worker classification and Rora.
- `rora` writes Verse Hub events that the recommendation cron aggregates.
- The session store must not silently remain on the managed database after application data moves.

A partial switch creates split brain, not merely delayed replication. Examples include jobs queued on OVH while the worker polls managed Supabase, vectors written to managed Supabase while Rora reads OVH, and recommendations recomputed from a different event history.

Safe lag exceptions are narrow:

- Redis does not switch.
- Builder can remain stopped during cutover, but its endpoint must be updated before its next run.
- Verse rec worker may remain paused during the window, but must not run against managed Supabase after Rora begins writing OVH events.
- `function-bun` and idle probes are not in the data consistency set.

The existing standby manifest already models the application writers as an atomic group. Actual switching, draining, and resumption require a separate authorized change window.

## Credential / Permission Shape

| Runtime | Current credential | Required capability | Future hardening opportunity |
|---|---|---|---|
| `rora` | Supabase service role + anon/JWT/auth material + direct DB login + Redis credential | Broad trusted backend Data API/RPC/Auth/Storage; session-table SQL; Redis | Separate/narrow session DB role; retain broad backend gateway role only where necessary |
| `scrapper` | Supabase service role | Read/write seed assets, fetch state, embedding jobs; optional Storage object write | Narrow scraper gateway role/policies |
| `verse rec worker` | Supabase service role | Read `verse_hub_events`; write only two aggregate tables | Narrow aggregation role; current service role is substantially overprivileged |
| `adorable-analysis` | Direct pooled DB login | Claim/update embedding/moderation queues; read assets/seeds; write vector/features/moderation state | Narrow worker DB role; explicit transaction-pool compatibility control |
| `builder` | Direct pooled DB login | Read builder view/seeds; write seeds/features/run ledger | Narrow builder DB role |
| Self-Verse processor | `rora`'s trusted Supabase client | Scoped job/feature/cluster CRUD and KNN RPCs | Dedicated job runtime/role if separated later |
| Redis | Redis credential | Cache/event bus only | Keep isolated from database credentials |
| Bridges | Tailscale/transport auth | Forward private HTTP/TCP only | No application service-role or DB credential should be embedded in bridge logic |
| `function-bun` | No DB credential found | None | Remove rather than credential it if confirmed dead |
| `rora-vps-probe` | Copied broad app/database credentials | No ongoing capability required while idle | Remove credentials/service in authorized cleanup |

Credential values were not printed or copied by this report. “Service role” describes capability, not a recommendation to expose that credential to browsers; browsers must continue to use the Rora API only.

## Dead / Duplicate Infrastructure

| Finding | Classification | Confidence | Impact |
|---|---|---|---|
| `function-bun` is a hello-world service with no Rora consumer or DB client | Likely dead | Strong evidence | Low direct data risk; needless public runtime |
| `rora-tail-probe` says `DECOMMISSIONED` but remains running | Dead residue | Proven | Low workload; inventory noise |
| Candidate gateway/PG bridges and VPS probe duplicate production-named bridge roles | Temporary duplicate certification infrastructure | Proven | Confusion and credential exposure; retain until authorized production decision |
| `rora-vps-probe` holds broad copied credentials while only sleeping | Overprivileged residue | Proven | Material credential blast radius |
| `verse_aesthetic_builder_runs` has no live feature reader | Audit-only output, not necessarily dead | Strong evidence | Do not confuse with builder obsolescence |
| `platform_process_runs` is empty while local worker code writes heartbeats | Deployment mismatch / absent live producer | Proven | Observer cannot receive intended worker heartbeat evidence |
| Self-Verse feature queue has pending jobs, zero features/clusters, no scheduled processor found | Orphaned operational queue path | Strong evidence | Discovery semantic lane has no live vector memory |
| Discovery Loop ranker is default-off and no production route import was found | Gated/dormant subsystem | Strong evidence | Newer ranking does not replace V1 today |
| `FETCH_SOURCE_OPENVERSE_ENABLED` is accepted but ignored | Ineffective environment control | Proven | Operator may believe a source is active when it is not |
| Live `FETCH_DEFAULT_FEED_ELIGABLE` and `FETCH_QUERY_SEEDS_JSON` have no source reference | Unused environment variables | Proven | Configuration drift; spelling also suspicious |
| `RUN_POLLER` under the live Uvicorn command cannot enter the module `__main__` poller | Ineffective environment control | Proven | Worker stays HTTP-trigger-only |
| Live worker lacks `SUPABASE_URL` expected by newer source/standby manifest | Deployment/config drift | Proven | Storage object-key fallback can fail; unrelated to DB auth error |
| Production bridges still target the old private host while separate candidate bridges target the certified VPS | Duplicate transition topology | Proven | Cutover target ambiguity; apps use neither today |
| No live Spotify poller service in inspected project | Missing/unknown runtime | Uncertain | Recheck other projects/schedulers before final atomic inventory |

`verse rec worker` is explicitly not in the dead list. Builder is explicitly not superseded. The candidate bridges should not be deleted merely because they are duplicate; earlier certification/cleanup evidence says they are being retained pending an authorized final production routing decision.

## Risks

1. **Current pipeline backlog:** scraper production continues while the direct-PG worker cannot authenticate, growing pending seed work.
2. **Builder stagnation:** global emergent aesthetics stop evolving while the service is crashed.
3. **Split-brain cutover:** gateway and direct-PG users switched at different times would operate on different job, vector, session, and recommendation histories.
4. **Deployment drift:** testing the local worker/builder does not certify their older live revisions, and deploying current worktree content could include unrelated changes.
5. **Supavisor auto-prepare edge:** worker behavior is transaction-pool-friendly, but Psycopg's default prepare threshold is not explicitly disabled.
6. **Dormant Self-Verse semantics:** tables/RPCs and consumer code may create a false impression of live ranking capability while no feature rows exist.
7. **V1 premature retirement:** removing Verse rec worker now would leave its deployed consumers stale or empty even though untracked V2 source exists locally.
8. **Overprivilege:** service-role use by narrow cron jobs and full credentials on an idle probe enlarge the blast radius.
9. **Index-certification gap:** physical legacy index presence was not freshly queried; source and observed query behavior are strong but not catalog proof.
10. **Storage-origin drift:** a worker without `SUPABASE_URL` can process external URLs, but cannot construct a public Storage URL from an object key alone.

## Recommendations

These are decision inputs for later authorized work, not changes made by this recon:

1. Treat `rora`, scraper, recommendation cron, embedding worker, and builder as one database cutover group; pause/drain scheduled producers and worker wakes for the change window.
2. Repair and redeploy the worker/builder credentials or switch them during the final cutover rather than allowing queues to continue accumulating against a broken managed endpoint.
3. Before enabling the private Supavisor route, run a focused read/write worker certification that includes repeated Psycopg statements and pgvector operations; decide explicitly whether to disable auto-prepare.
4. Decide whether to deploy the current worker/builder revisions independently from the connection cutover. Do not conflate code-drift reconciliation with endpoint changes.
5. Keep Verse rec worker until Recommendation V2 is tracked, deployed, the V1 consumer/output contract is removed or replaced, and live comparison proves parity.
6. Either schedule/operate the Self-Verse media processor or intentionally retire its pending queue and disabled ranker in a later scoped pass; do not advertise it as a live replacement meanwhile.
7. After a stable production cutover, perform a separately authorized cleanup of idle probes, candidate bridge duplication, `function-bun`, and unused variables.
8. Narrow the scraper, recommendation cron, worker, and builder credentials after functional parity is established. Endpoint cutover should not be coupled to a privilege redesign unless a separate plan calls for it.
9. Re-run a read-only physical catalog/index inventory from inside the final PG bridge once credentials work.

## Verdict

### Q1. How does each worker talk to the database today? — **PROVEN**

`rora`, scraper, and Verse rec worker use managed Supabase HTTP surfaces; `rora` additionally uses a managed direct PostgreSQL URL for `connect-pg-simple` sessions and Railway Redis. `adorable-analysis` uses Psycopg 3 direct to the managed transaction pooler. Builder uses Node `pg` direct to the managed transaction pooler. Self-Verse feature processing runs through the backend's Supabase client and calls the embedding worker only for stateless vectors. `function-bun` has no DB use found.

### Q2. How should each worker talk to OVH after cutover? — **PROVEN**

All Supabase HTTP clients (`rora`, scraper, Verse rec worker) go through the Railway-private gateway bridge to OVH `:8000`. All direct SQL clients (`rora` session store, embedding worker, builder) go through the Railway-private PG bridge to OVH Supavisor transaction mode `:6543`. Redis stays Railway-local. Browser access remains backend-only.

### Q3. Does scraper → embedding worker → vector DB → builder work as believed? — **PROVEN**, with current failure

Architecturally yes: Pexels → scraper → asset/job rows → worker wake/queue claim → 512-D vectors → builder view → weekly builder → aesthetic seeds. The durable coordination is through database tables and a view; scraper also wakes the worker over HTTP, and builder scans rather than consuming a queue. Operationally it is currently broken after the scraper stage because worker and builder direct-PG authentication fails.

### Q4. Which tables/queues form that pipeline? — **PROVEN**

`verse_seed_assets`, `verse_seed_fetch_state`, `verse_seed_embedding_jobs`, `verse_seed_asset_features`, `verse_embedding_jobs`, `verse_feed_post_features`, `verse_builder_feature_sources`, `verse_aesthetics_seed`, and `verse_aesthetic_builder_runs`. Moderation-state tables are adjacent outputs, not the core aesthetic handoff.

### Q5. Is builder still required, and why is it crashed? — **PROVEN**

It is required for continued global emergent-aesthetic discovery, promotion, rotation, and reclassification; no replacement performs that role. Existing Rora request paths can continue with old seeds while it is down. It is crashed because its PostgreSQL credential is rejected with SQLSTATE `28P01`, a configuration/credential failure.

### Q6. Is `verse rec worker` still required in current Self-Verse / Discovery architecture? — **PROVEN**

It is not part of Self-Verse/Discovery at all. It remains required by the current deployed Verse Hub V1 recommendation architecture because that service reads both output tables. It may become unnecessary after V2 is tracked/deployed and V1 compatibility consumption is removed, but that condition is not met.

### Q7. Which services must switch atomically? — **PROVEN**

`rora`, scraper, Verse rec worker, embedding worker, and builder are one data-authority set. Builder and the cron may be paused, but their endpoints must be switched before resumption. Redis does not switch. Self-Verse's backend processor inherits `rora`; `function-bun` and probes are outside the set.

### Q8. Which services should be considered for later decommission? — **STRONG EVIDENCE**

`function-bun`, `rora-tail-probe`, and eventually the temporary candidate bridge/probe set are cleanup candidates. Candidate bridges should be removed only after the production bridge decision/cutover. Verse rec worker is a conditional future candidate, not a current one. Builder is not a decommission candidate. The absence of a separately deployed Spotify poller remains **UNCERTAIN** and should be rechecked outside this Railway project before final cleanup.

## Evidence Index

### Repository code

- `backend-logic/package.json:44,55` — Verse stats and licensed-asset commands.
- `backend-logic/shared/db.js:18-68` — required Supabase URL and shared service client.
- `backend-logic/shared/supabaseAdmin.js:1-8` — admin client construction.
- `backend-logic/shared/mediaUpload.js` — Storage upload/public URL helper.
- `backend-logic/server.js:205-249,308-330,652-690` — direct PostgreSQL session store and Railway Redis uses.
- `backend-logic/scripts/licensedAssetFetcher.js:300-340,390-460,548-583,615-940` — worker wake, optional Storage mirroring, Pexels-only flow, asset/job writes.
- `backend-logic/verseArch/seedAssetModel.js:21-168` — asset, embedding-job, and fetch-state PostgREST relations.
- `embed-worker/rora_embed_worker.py:64-75,393-451,519-871,1070-1425,1528-1532,1960-1990` — configuration, HTTP endpoints, queue claims, direct vector writes, Storage URL construction, poller behavior.
- `aestheticBuilder/discoverEmergentSeeds.js:52-59,287-457,729-770,850-890,1017-1265` — direct PG, vector scans, seed writes, run ledger.
- `backend-logic/scripts/computeDailyStats.js:1-160` — Verse Hub aggregate producer.
- `backend-logic/roraArch/models/verseEventModel.js:42-265` — raw event and daily-stat reads/writes.
- `backend-logic/roraArch/services/recommendationService.js:340-380` — deployed V1 aggregate consumers; local file also contains uncommitted V2 integration.
- `backend-logic/roraArch/models/recommendationV2Model.js` and `services/recommendationV2Service.js` — untracked V2 path, absent from live git revision.
- `backend-logic/scripts/sql/2026-07-08_self_verse_media_features.sql:92-392` — separate Self-Verse vector schema, HNSW indexes, and KNN RPCs.
- `backend-logic/verseArch/selfVerseMediaFeatures/` — Self-Verse job processor, Supabase model, and stateless worker adapter.
- `backend-logic/verseArch/discoveryLoop/discoveryLoopRankingService.js:1-40,377-390` — separate signal/vector dependencies and default-off gate.
- `backend-logic/verseArch/selfVerseSignals/selfVerseSignalModel.js:27-29` — separate signal relations.
- `backend-logic/scripts/sql/2026-08-21_public_schema_exposure_hardening.sql:150-285` — builder-view composition/exposure evidence.
- `infra/standby/runtime-failover-manifest.yaml` — intended endpoint classes and atomic writer group.

### Git/deployment evidence

- Current `rora`, scraper, and Verse rec deployment revision: `87aaf188eaa48bfa8f18e886a0f554dba5de7ad8` (2026-08-26).
- Live embedding worker revision: `50e9299d6f98877d6bb9ce5a446a749b8c7f82e7` (2026-07-09); local file has substantial later changes.
- Live builder revision: `ee65f3e2…` (2026-03-31); local file has substantial later changes.
- Recommendation V2 files are untracked and absent from the live revision tree.
- Verse daily-stat worker history reaches the original Verse recommendation implementation in March 2026; its current deployed consumer remains present.

### Live read-only evidence

- Railway GraphQL service/deployment/domain/environment metadata for the production project, queried without mutation on 2026-09-01.
- Railway logs for scraper, embedding worker, builder, and Verse rec worker, queried without restart/redeploy.
- Managed Supabase Data API counts/status/timestamps, queried with read-only selects on 2026-09-01.
- Direct read-only `pg_catalog` inspection was attempted but unavailable over the local endpoint's IPv6 route; no database mutation or alternate credential was attempted.

### Verification performed

- Required-report check: all 19 mandated top-level sections, three Mermaid diagrams, and eight confidence-labelled verdict answers are present.
- `node --check backend-logic/scripts/licensedAssetFetcher.js` — passed.
- `node --check backend-logic/scripts/computeDailyStats.js` — passed.
- `node --check aestheticBuilder/discoverEmergentSeeds.js` — passed.
- In-memory Python `compile()` of `embed-worker/rora_embed_worker.py` — passed without writing bytecode.
- `selfVerseMediaFeatureFoundationContract.mjs` — 73/73 passed.
- `selfVerseMediaFeatureServiceContract.mjs` — 35 checks passed using test-only placeholder Supabase environment values; no network/database request was made.
- `discoveryLoopRankingServiceContract.mjs` — 18 checks passed using test-only placeholder Supabase environment values; no network/database request was made.
- `recommendationV2Integration.contract.mjs` — passed.

The two service-level contract tests initially failed at module startup because no local `SUPABASE_URL` was exported. They passed when re-run with non-routable test-only placeholders, consistent with their in-memory/no-network design. No production credential was used by these tests.

### Supporting infrastructure reports

- `docs/reports/infrastructure/vps-direct-tailnet-bind-certification.md` — certified candidate private gateway/PG paths.
- `docs/reports/infrastructure/post-certification-cleanup-report.md` — retained candidate state and cleanup boundary.
- `Rora Vault/00 Generated/database-schema.md` — generated relation context; current live Data API took precedence where they differed.

No service was restarted, redeployed, deleted, or reconfigured. No database row, schema, migration, Tailnet policy, Cloudflare setting, Vercel setting, or endpoint target was changed.
