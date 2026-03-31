# Aesthetic Verse pipeline verification

This report answers one question:

Is the Aesthetic Verse self-growing pipeline really assembled now, and if not, what exactly is still in the way?

Inspection basis for this pass:

- Confirmed from code:
  - [licensedAssetFetcher.js](/c:/Users/Joshua/projects/rora/backend-logic/scripts/licensedAssetFetcher.js)
  - [seedFetchStateModel.js](/c:/Users/Joshua/projects/rora/backend-logic/verseArch/seedFetchStateModel.js)
  - [rora_embed_worker.py](/c:/Users/Joshua/projects/rora/embed-worker/rora_embed_worker.py)
  - [seedAssetModerationService.js](/c:/Users/Joshua/projects/rora/backend-logic/moderationArch/privilege/seedAssetModerationService.js)
  - [privilegeRouter.js](/c:/Users/Joshua/projects/rora/backend-logic/moderationArch/privilege/privilegeRouter.js)
  - [subjectNormalizer.js](/c:/Users/Joshua/projects/rora/backend-logic/moderationArch/moderation/subjectNormalizer.js)
  - [seedAssetPromotionService.js](/c:/Users/Joshua/projects/rora/backend-logic/verseArch/seedAssetPromotionService.js)
  - [verseService.js](/c:/Users/Joshua/projects/rora/backend-logic/verseArch/verseService.js)
  - [discoverEmergentSeeds.js](/c:/Users/Joshua/projects/rora/aestheticBuilder/discoverEmergentSeeds.js)
  - [feedBlock.jsx](/c:/Users/Joshua/projects/rora/rora-frontend/src/blocks/features/feedBlock.jsx)
  - [postFocusBlock.jsx](/c:/Users/Joshua/projects/rora/rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx)
  - [aestheticDiscovery.jsx](/c:/Users/Joshua/projects/rora/rora-frontend/src/blocks/features/aestheticDiscovery.jsx)
- Confirmed from live data:
  - `verse_seed_assets`
  - `verse_seed_embedding_jobs`
  - `verse_seed_asset_features`
  - `moderation_subject_state`
  - `verse_aesthetic_builder_runs`
  - `verse_aesthetics_seed`
  - `verse_seed_fetch_state`
  - `verse_builder_feature_sources`
  - live constraint definition for `moderation_subject_state_subject_type_check`

## 1. Daily fetcher status

- Fixed / functioning in code:
  - The daily ingestion target exists at [licensedAssetFetcher.js](/c:/Users/Joshua/projects/rora/backend-logic/scripts/licensedAssetFetcher.js).
  - The backend package exposes it as the intended runnable target via `npm run fetch:licensedAssets` in [package.json](/c:/Users/Joshua/projects/rora/backend-logic/package.json).
  - It is Pexels-backed, reads `PEXELS_API_KEY`, supports `LICENSED_FETCH_ENABLED`, and wakes the worker through `EMBED_WORKER_URL` or `RORA_EMBED_WORKER_URL`.
  - It writes seed rows into `verse_seed_assets` with:
    - `status = 'queued'`
    - `feed_eligible = false`
    - `moderation_status = 'approved'`
  - It also enqueues `verse_seed_embedding_jobs`.
- Fixed / functioning novelty behavior:
  - Rotation is real, not just aspirational.
  - The fetcher persists branch state in [seedFetchStateModel.js](/c:/Users/Joshua/projects/rora/backend-logic/verseArch/seedFetchStateModel.js) via `verse_seed_fetch_state`.
  - It tracks per-family/per-query-variant:
    - `last_page`
    - `last_run_at`
    - `duplicate_streak`
    - `cooldown_until`
    - `times_used`
    - `last_result_count`
  - It rotates family branches, pages through results, and cools down duplicate-heavy or exhausted branches instead of hammering the same query forever.
- Partially fixed:
  - This is operational rotation and duplicate pressure relief, not deep semantic novelty. It avoids obvious repetition, but it is still source/result-shape driven, not taste-evolution aware.
  - Dedupe is a mix of source identity and content fingerprint logic. It is solid enough for ingestion hygiene, but it is not a guarantee of long-horizon novelty by itself.
- Confirmed from live data:
  - `verse_seed_fetch_state` has `15` active state rows for Aesthetic Verse.
  - Latest recorded fetch-state activity is `2026-03-28T00:02:54.231Z`.
  - That is strong evidence the fetcher is actually running recently in production, not just present in code.
- Blocker status:
  - The fetcher itself is assembled and plausibly live.
  - Its main dependency blocker is downstream: new rows still rely on a worker/moderation path that is currently failing for fresh seed moderation-state writes.

## 2. Worker status

- Fixed / functioning in code:
  - The worker consumes `verse_seed_embedding_jobs` in [rora_embed_worker.py](/c:/Users/Joshua/projects/rora/embed-worker/rora_embed_worker.py).
  - It computes seed embeddings and writes into `verse_seed_asset_features`.
  - It updates seed asset status and moderation state.
  - It auto-flips processed approved assets into `feed_eligible = true`.
  - It keeps review and blocked assets feed-ineligible.
  - The JSON logging formatter now safely handles UUID-bearing structured log payloads instead of crashing the logger.
- Confirmed from live data:
  - `verse_seed_embedding_jobs` currently shows:
    - `done = 60`
    - `pending = 14`
    - `processing = 6`
  - `verse_seed_asset_features` currently has `72` rows.
  - `verse_seed_assets` currently shows:
    - `49` processed approved feed-eligible assets
    - `9` processed review feed-ineligible assets
    - `18` queued approved feed-ineligible assets
    - `1` queued review feed-ineligible asset
    - `1` processing approved feed-ineligible asset
    - `2` error blocked feed-ineligible assets
- Audit mismatch:
  - The code expects to write `subject_type = 'seed_asset'` rows into `moderation_subject_state`.
  - The live database still rejects that.
  - Live `pending` job errors currently show:
    - `CheckViolation: new row for relation "moderation_subject_state" violates check constraint "moderation_subject_state_subject_type_check"`
  - The live constraint still only allows:
    - `post`
    - `comment`
    - `main_dm_message`
    - `verse_dm_message`
    - `verse_chat_message`
    - `user_profile`
    - `verse_profile`
  - It does not allow `seed_asset`.
- Partially fixed:
  - Older seed assets have clearly processed successfully.
  - New seed assets are not reliably draining because the live moderation-state write is still blocked.
  - The presence of `2` `error + blocked` rows means live data still contains legacy-state outcomes that do not match the intended newer `processed + blocked + feed_eligible=false` shape.
- Blocker status:
  - The worker is not healthy end to end in the live environment.
  - It works for already-processed backlog, but the current queue is not draining cleanly because the live DB constraint blocks the seed moderation write path.

## 3. Moderation/admin control plane status

- Fixed / functioning in code:
  - `seed_asset` is implemented as a first-class moderation subject in:
    - [subjectNormalizer.js](/c:/Users/Joshua/projects/rora/backend-logic/moderationArch/moderation/subjectNormalizer.js)
    - [seedAssetModerationService.js](/c:/Users/Joshua/projects/rora/backend-logic/moderationArch/privilege/seedAssetModerationService.js)
    - [privilegeRouter.js](/c:/Users/Joshua/projects/rora/backend-logic/moderationArch/privilege/privilegeRouter.js)
  - Portal actions are wired to sync seed assets and promoted posts.
  - `soft-hide` is explicitly rejected for seed assets.
  - The router still retains the normal moderation surfaces for existing content species, so this extension was added alongside the existing control plane instead of replacing it.
- Confirmed from live data:
  - `moderation_subject_state` contains working rows for existing moderation subject types:
    - `post = 116`
    - `comment = 46`
    - `verse_dm_message = 38`
    - `verse_chat_message = 24`
    - `main_dm_message = 5`
    - `user_profile = 3`
  - `moderation_subject_state` contains `0` live rows for `seed_asset`.
  - All `80` seed assets are currently missing a corresponding `seed_asset` moderation subject-state row.
- Audit mismatch:
  - The portal-side seed moderation implementation exists in code, but the live DB constraint means the privileged moderation queue cannot be coherent for seed assets yet.
  - In practical terms:
    - flagged/reviewable seed assets cannot show up through the intended `moderation_subject_state` path
    - seed moderation currently remains split between code intent and live data reality
- Fixed / functioning for non-seed moderation:
  - Existing post/comment/message moderation surfaces still have live data and were not displaced by this work.
  - Promoted seed assets also have working `post` moderation state once they become real posts.
- Blocker status:
  - Seed asset moderation is not actually live-coherent yet, even though the code is.
  - This is a major blocker because it breaks the promise that human admins can review and overturn flagged seed assets from the privileged portal.

## 4. Promotion-to-real-post status

- Fixed / functioning in code:
  - Approved processed eligible seed assets are promoted through [seedAssetPromotionService.js](/c:/Users/Joshua/projects/rora/backend-logic/verseArch/seedAssetPromotionService.js).
  - Promotion creates real `rora_posts` rows under the official Rora identity.
  - The feed service runs a promotion pass from [verseService.js](/c:/Users/Joshua/projects/rora/backend-logic/verseArch/verseService.js) before serving the Aesthetic Verse feed.
  - `/verses/feed/item` can resolve `seed:<uuid>` ids into the promoted real post path.
  - Durable linkage back to the source seed asset is present through `promoted_post_id` and promotion metadata.
- Confirmed from live data:
  - `49` assets are currently promotable.
  - `49` assets are currently promoted.
  - `0` promotable assets are missing a promoted post.
  - `0` promoted rows are dangling.
  - `0` promoted rows are attached to the wrong identity.
  - Live promoted posts are materialized under the official Rora user and Rora aesthetics subaccount.
- Fixed / functioning moderation sync:
  - Promoted post moderation integrity is healthy for the live promoted set.
  - Earlier verification showed no missing or mismatched promoted-post `moderation_subject_state` rows for these real posts.
- Partially fixed:
  - The real-post path works for the already-promoted cohort.
  - New promotions depend on the worker continuing to process assets into eligible state.
  - Because the worker is currently blocked for fresh seed moderation-state writes, the promotion pipeline is healthy for backlog already through the gate, but not fully healthy for the newest inflow.
- Blocker status:
  - Promotion-to-real-post is the strongest working section of the machine right now.
  - The remaining blocker is upstream, not in the promotion service itself.

## 5. Feed UX status

- Fixed / functioning:
  - Once a curated seed asset is promoted, it can resolve through the normal post item path.
  - This is the main reason the already-promoted cohort can behave like actual feed posts instead of a separate content species.
  - The explicit `@anon` failure mode is not what the current code is aiming toward anymore; Rora identity fields are present for seed-like payloads.
- Partially fixed:
  - The frontend and verse service still retain visible seed-only branches:
    - `toSeedAssetFeedItem(...)` in [verseService.js](/c:/Users/Joshua/projects/rora/backend-logic/verseArch/verseService.js)
    - `/verses/feed/seed-item`
    - `SeedAssetFocusBlock`
    - `OPEN_SEED_ASSET_FOCUS`
    - seed-specific normalization and handling in [feedBlock.jsx](/c:/Users/Joshua/projects/rora/rora-frontend/src/blocks/features/feedBlock.jsx) and [postFocusBlock.jsx](/c:/Users/Joshua/projects/rora/rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx)
  - The feed card path still knows how to treat seed-like items as `entityKind = 'seed_asset'` and suppresses the normal author-open interaction for them.
  - That means the UX parity goal is not truly clean yet. The happy path is better, but the codebase still contains divergence hooks that can reintroduce non-post behavior if old or seed-shaped payloads are used.
- Likely but not yet fully verified:
  - The current promoted cohort should render like normal posts because the feed serves normal posts after promotion.
  - I did not run a live browser pass against populated Aesthetic Verse data in this verification turn, so visual parity is code-confirmed more than UI-confirmed.
- Deferred / caveat:
  - The old dedicated seed focus block still exists. It looks increasingly like a legacy branch rather than the intended active path, but it is still present and therefore still risk-bearing.
- Blocker status:
  - Feed UX is improved, but not fully de-risked.
  - It is not the top operational blocker, but it is still not as clean as “absolutely the same as real posts” implies.

## 6. Weekly builder status

- Fixed / functioning in code:
  - The real weekly builder target is [discoverEmergentSeeds.js](/c:/Users/Joshua/projects/rora/aestheticBuilder/discoverEmergentSeeds.js).
  - The service entrypoint is `npm start` in [aestheticBuilder/package.json](/c:/Users/Joshua/projects/rora/aestheticBuilder/package.json).
  - It does the expected sequence:
    - pulls unclassified rows from `verse_builder_feature_sources`
    - clusters by vector similarity
    - mints emergent aesthetics
    - rotates out stale emergents
    - promotes stable emergents to canonical
    - reclassifies member sources after promotion
    - records run summaries in `verse_aesthetic_builder_runs`
  - Seed asset inclusion is supported behind `INCLUDE_SEED_ASSETS=1`.
- Current configured thresholds:
  - `WINDOW_HOURS = 336`
  - `MAX_CANDIDATES = 2000`
  - `MIN_CLUSTER_SIZE = 20`
  - `MIN_EMERGENT_P10 = 0.30`
  - `MIN_EMERGENT_MEAN = 0.0`
  - `NOVELTY_MAX_CANON_SIM = 0.45`
  - `NEIGHBORS_K = 30`
  - `LINK_SIM_THRESH = 0.34`
  - `MAX_CLUSTERS = 25`
  - `PROMOTE_MIN_SIZE = 30`
  - `PROMOTE_MIN_RUNS = 2`
  - `PROMOTE_MIN_P10 = 0.30`
  - `PROMOTE_CANON_DUP_SIM = 0.48`
- Judgment on thresholds:
  - They are defensible for quality control.
  - They are not absurdly strict in abstract terms.
  - They are moderately strict relative to the current live seed-source volume.
  - Live Aesthetic Verse currently has `49` approved feed-eligible seed sources and `43` approved feed-eligible unclassified embedded seed sources. That is enough to support experimentation, but not enough to make the promotion gates feel loose.
  - If the builder were running weekly, it could probably mint emergents, but canonical promotion would still need repeated healthy runs and enough cohesive volume.
- Audit mismatch:
  - Live `verse_aesthetic_builder_runs` currently has `0` rows.
  - That means there is no live evidence the weekly builder cron is actually running and completing.
  - Because the run-summary insert is already implemented in code, zero rows strongly suggests one of:
    - the service is not scheduled
    - the service is not deployed correctly
    - the service is failing before it reaches summary persistence
    - the wrong environment or database is attached
- Partially fixed:
  - The builder logic exists and is substantial.
  - The self-growing loop is not operationally verified live because the builder currently leaves no run history at all.
- Blocker status:
  - This is a major blocker.
  - Without live builder runs, the system is not actually self-growing, even if the builder logic is present.

## 7. Discovery status

- Fixed / functioning in code:
  - Discovery is DB-backed on the healthy path.
  - The backend refreshes its aesthetics registry cache and serves discovery from the active registry in [verseService.js](/c:/Users/Joshua/projects/rora/backend-logic/verseArch/verseService.js).
  - The frontend discovery rail consumes the API in [aestheticDiscovery.jsx](/c:/Users/Joshua/projects/rora/rora-frontend/src/blocks/features/aestheticDiscovery.jsx).
  - If the builder promotes new canonicals into the active registry, discovery should pick them up through the normal API path.
- Confirmed from live data:
  - The live `verse_aesthetics_seed` registry currently contains only `6` active canonical rows for Aesthetic Verse.
  - There are no live active emergent rows right now.
  - That lines up with the absence of recorded builder runs.
- Caveats:
  - Backend canonical refresh is cached, so there is a short refresh lag rather than instant appearance.
  - The frontend still has a static fallback discovery list. If the API fails, new canonicals will not appear through that fallback path.
- Blocker status:
  - Discovery itself is not the main problem.
  - If the builder were healthy, discovery should be able to surface new canonicals.
  - The current blocker is upstream: no live builder output is reaching discovery.

## 8. Remaining blockers

- Audit mismatch:
  - The live DB still rejects `subject_type = 'seed_asset'` in `moderation_subject_state`.
  - This is currently the most urgent blocker because it:
    - stalls new worker moderation-state writes
    - leaves fresh seed jobs pending
    - prevents flagged seed assets from entering the privileged moderation queue through the intended control plane
- Audit mismatch:
  - The weekly builder has no live run history at all.
  - The code exists, but the self-growing cron is not evidenced as operational.
- Partially fixed:
  - Promotion-to-real-post is healthy for the already-promoted cohort, but it depends on the worker continuing to process new assets cleanly.
  - Right now that upstream flow is impaired.
- Partially fixed:
  - Feed UX still contains seed-only legacy branches and focus paths.
  - The main promoted-post path is much better, but the codebase is not yet fully free of alternate seed rendering behavior.
- Partially fixed:
  - Live data still contains `error + blocked` seed rows, which means the newer intended “blocked but still stored as processed moderation subject” model is not the full historical reality yet.
- Deferred / caveat:
  - Discovery has a static frontend fallback list, so API failure would still hide new canonicals from the intended discovery UX.
- Unverified environment dependency:
  - `INCLUDE_SEED_ASSETS=1` is supported in the builder code, but because the builder has zero recorded live runs, I cannot confirm that the weekly deployed service is actually running with this enabled.

## 9. Final verdict

Not yet truly functioning

Why:

- Large parts of the machine are real and working:
  - the fetcher is present and appears live
  - the worker has processed a meaningful backlog
  - approved eligible assets are being promoted into real posts under Rora
  - the discovery API is structurally ready for DB-backed canonicals
- But the pipeline is not yet self-growing in live operation because two critical links are still broken:
  - new seed moderation-state writes are blocked by a live DB constraint that still excludes `seed_asset`
  - the weekly builder has no recorded live runs, so the emergent-to-canonical growth loop is not evidenced as running at all
- That means the system currently looks more complete than it operationally is.
- The correct summary is:
  - ingestion exists
  - partial processing exists
  - real-post materialization exists
  - automated long-term growth and admin-review coherence are not yet fully live
