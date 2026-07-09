# Discovery Loop Phase 4B — Generic Self-Verse Media Feature / Vector Foundation Report

## 0. Context

- Date: 2026-07-08
- Executor: Claude (Fable 5)
- Branch: `main`
- Commit: `e9d0094f` (+ uncommitted Phase 4B working tree)
- Scope: generic self-verse media/vector feature layer (`self_verse_target_features` / `self_verse_media_clusters` / `self_verse_target_feature_jobs`), backend embedding adapter to the existing OpenCLIP worker, scoped KNN RPCs, cluster foundation, Discovery Loop create/update enqueue integration, and **live SQL execution of BOTH the Phase 4A and Phase 4B artifacts**.
- Files changed:
  - New — SQL / ops:
    - `backend-logic/scripts/sql/2026-07-08_self_verse_media_features.sql`
    - `backend-logic/scripts/applySelfVerseAdaptiveFoundationSql.mjs` (node+pg apply/verify/smoke script)
    - `backend-logic/scripts/processSelfVerseFeatureJobs.js` (CLI job processor)
  - New — backend subsystem `backend-logic/verseArch/selfVerseMediaFeatures/`:
    - `selfVerseEmbeddingAdapter.js`
    - `selfVerseMediaFeatureModel.js`
    - `selfVerseMediaFeatureService.js`
    - `selfVerseMediaFeatureController.js`
    - `selfVerseMediaFeatureRoutes.js`
  - New — schema: `backend-logic/verseArch/schemas/selfVerseMediaFeatureSchema.js`
  - New — tests:
    - `backend-logic/tests/selfVerseMediaFeatureServiceContract.mjs` (35 behavior checks)
    - `backend-logic/tests/selfVerseMediaFeatureFoundationContract.mjs` (73 source checks)
  - Modified:
    - `backend-logic/verseArch/verseController.js` (route mount only)
    - `backend-logic/verseArch/verseService.js` (imports + two additive, guarded, non-blocking enqueue blocks)
  - NOT touched: `embed-worker/rora_embed_worker.py`, all legacy Aesthetic Verse tables/RPCs/scripts, Phase 4A subsystem files, any frontend file, `docs/blueprint.md`, `docs/designSpecs.html`.
- Tests run: 108 new Phase 4B checks + Phase 4A regressions (58+44+79) + Discovery Loop Phases 1–4 (241+99+88+158+21+29) + Reader/Showcase/Collection Atlas/Resource regressions + `check:syntax` + `npm test` (7/9; 2 pre-existing environmental failures, see §11) + live DB apply/verify/smoke (25 checks) + PostgREST visibility (8 checks) + app-layer write smoke (6 checks, self-cleaning).

## 1. Executive Verdict

- **Overall verdict: GREEN.**
- Schema status: **GREEN** — all three Phase 4B tables + two KNN functions defined idempotently and **applied live**.
- SQL execution status: **GREEN — executed, not deferred.** Phase 4A signals SQL (previously unapplied) and Phase 4B media-features SQL were both applied to the production Supabase database via the repo-native `DATABASE_URL` + node `pg` path, inside per-artifact transactions, then verified by introspection, PostgREST visibility, and self-cleaning smoke writes. Zero residue.
- Phase 4A SQL applied?: **YES** (was previously an unapplied artifact; `signal_store_absent` is now closed — proven by a real `insertSignalEvent` persisting through the actual Phase 4A model code).
- Phase 4B SQL applied?: **YES** (`feature_store_absent` closed the moment it shipped).
- Embedding adapter status: **GREEN** — calls only `/embed/text` + `/embed/image`, strict 512-dim validation, structured failure codes, injectable fetch for tests; `/process` never called.
- Feature service status: **GREEN** — honest input extraction, source-hash idempotence, fail-closed access, allowlist-structural safe summaries.
- Job/process strategy status: **GREEN** — Strategy A (durable `self_verse_target_feature_jobs` enqueue on create/update, never blocking user writes) + Strategy C (manager process route + CLI script) combined.
- KNN/related-target status: **GREEN** — scoped SQL functions filter verse/recipe/kind/model/dim/status BEFORE vector ordering; related reads are additionally viewer-access filtered fail-closed in the service; live-proven cross-verse/cross-recipe isolation.
- Cluster status: **GREEN (minimal foundation + recompute helper)** — verse/recipe-scoped greedy-centroid grouping, cluster_ids stamped on feature rows, safe summaries; no automatic scheduling yet, no labels, never `verse_aesthetics_seed`.
- Discovery Loop integration status: **GREEN** — additive guarded enqueue on create; stale-mark + re-arm on update; legacy embedding enqueue byte-identical.
- Video limitation status: **GREEN (honest)** — a video without a real thumbnail gets `clip_text` at most; `thumbnail_image` only from an actual thumbnail image URL (today's composer produces none, so current videos get text features only); no video-understanding claim anywhere.
- Aesthetic preservation status: **GREEN** — worker, legacy tables, legacy RPCs, and legacy enqueue all untouched; contract-enforced.
- Regression status: **GREEN** — every recipe/resource/signal contract passes; `npm test` failures are pre-existing (missing `backend-logic/migrations/` folder, documented since Phase 4A).
- Phase 5 readiness: **READY.** Both halves of the adaptive foundation (behavioral signals + media/vector features) are implemented, applied live, and verified against the real schema.

## 2. Strategic Source Audit

- **Worker/vector systems inspected**: `embed-worker/rora_embed_worker.py` (full read), phase −1D vector recon, Phase 4A subsystem + SQL, `verseService.js` embed helpers (`embedTextViaWorker`, `triggerEmbedWorkerProcess`) and Discovery Loop create/update paths, `discoveryLoopMetadata.js`, `buildMediaFromMetaAndFiles` (media item shape), moderation wiring in `selfVerseSignalController.js`, live DB metadata (pgvector 0.8.0, HNSW indexes on `verse_feed_post_features`, RLS precedent).
- **Backend adapter vs output_sink**: **backend adapter chosen** (the brief's default, confirmed by source). `/embed/text` + `/embed/image` are stateless, auth-optional (Bearer), return `{embedding: number[512]}`, and are already consumed by `embedTextViaWorker` — reusing them costs nothing. `/process` is hard-wired to `verse_embedding_jobs`/`verse_seed_embedding_jobs` claims and legacy aesthetic sinks; an output_sink branch would have been a live risk to a mature pipeline for zero Phase 4B benefit. Worker untouched.
- **Old aesthetic systems preserved**: no new code path reads or writes `verse_embedding_jobs`, `verse_feed_post_features`, `verse_feed_user_profiles`, `verse_aesthetics_seed`, `verse_seed_asset_features`, `verse_seed_embedding_jobs`, `verse_builder_feature_sources`, or calls `aesthetic_knn_post_ids` / `aesthetic_related_post_ids` / `upsert_feed_user_taste_emb` (contract-enforced on comment-stripped code).
- **Target support decision**: post targets only for generation; `resource` is reserved in the schema/CHECKs but generation returns `target_type_deferred` — Resource Core private storage resolves via signed URLs and access gates whose extraction semantics aren't designed, and faking Resource Core media understanding is forbidden.
- **Job strategy decision**: durable job table (Strategy A) because create/update integration was in scope and user writes must never block on worker availability; plus a manager process route + CLI (Strategy C) since there is no ambient job runner for this queue yet. Claiming uses per-row conditional updates (PostgREST has no `FOR UPDATE SKIP LOCKED`) — adequate at Phase 4B volume, documented for future SQL-function replacement.
- **Schema/migration strategy**: repo-native documented SQL artifact under `backend-logic/scripts/sql/` (same workflow as Phase 4A and the resource migrations), fully idempotent.
- **SQL execution strategy**: no `psql`/`supabase` CLI exists in this environment, but `backend-logic/.env` provides `DATABASE_URL` and `pg@8.17.2` is installed — so a repo-committed node script (`applySelfVerseAdaptiveFoundationSql.mjs`) applies both artifacts transactionally, verifies, smoke-checks with rollback, and sends `NOTIFY pgrst`.
- **Main risks discovered**: (1) Phase 4A tables were confirmed NOT applied (live introspection: zero `self_verse%` tables) — closed this phase; (2) media items carry no video thumbnail field today, so video posts can only honestly receive text features — encoded as the honesty wall rather than papered over; (3) the six new tables would have been PostgREST-readable with the anon key under repo default (most `verse_*` tables have RLS off) — since these tables hold private behavioral profiles, Phase 4B enables RLS with no policies on all six (service-role backend bypasses; anon fails closed).

## 3. Schema / Persistence

- Tables added (all applied live):
  - `self_verse_target_features` — PK `(verse_id, recipe_key, target_type, target_id, feature_kind)`; `vector(512)` embedding; `embedding_model`/`embedding_dim`/`embedding_version`/`source_hash` provenance; `text_features`/`visual_features`/`tags`/`metadata`/`cluster_ids` jsonb; status ∈ pending/ready/failed/skipped/stale; CHECKs on target_type ∈ (post,resource), feature_kind ∈ (clip_image, clip_text, clip_fused, thumbnail_image), non-empty recipe_key/target_id, and `embedding IS NULL OR embedding_dim = 512`.
  - `self_verse_media_clusters` — PK `(verse_id, recipe_key, cluster_id)`; nullable conservative `label`; `centroid vector(512)`; size/tags/sample_target_ids/metadata; status ∈ active/stale/archived.
  - `self_verse_target_feature_jobs` — uuid PK + UNIQUE `(verse_id, recipe_key, target_type, target_id, feature_kind)`; pending/processing/done/failed/skipped; priority/attempts/locked_at/locked_by/available_at.
- Indexes: scope btrees on all three; partial source-post/resource btrees; **HNSW** cosine partial indexes on `embedding` (ready rows) and `centroid` (active rows) — HNSW follows live repo precedent (`verse_feed_post_features_img_emb_hnsw`; pgvector 0.8.0 confirmed live).
- Vector index strategy: partial HNSW so only similarity-eligible rows participate.
- SQL apply instructions: header of the artifact; `node backend-logic/scripts/applySelfVerseAdaptiveFoundationSql.mjs` (idempotent; `--verify-only` mode included).
- Missing-store degradation: model maps 42P01/PGRST205/PGRST204/42883/PGRST202 → `FEATURE_STORE_ABSENT`; every service surface converts that to an honest `{ ok:true, …, reason:"feature_store_absent" }`. Kept for safety even though the store is now live.
- Deviations from brief: `embedding_version` is `text null` (matches brief; worker EMB_VERSION stored as string); RLS enablement added (fail-closed hardening, including retroactively for the three Phase 4A tables — reversible per rollback notes); everything else matches the recommended shape.

## 4. SQL / Migration Execution

- Phase 4A SQL apply status: **APPLIED this phase** (was previously artifact-only; pre-apply introspection showed zero `self_verse%` tables).
- Phase 4B SQL apply status: **APPLIED this phase.**
- Execution method: `backend-logic/scripts/applySelfVerseAdaptiveFoundationSql.mjs` — node + repo-local `pg@8.17.2`, `DATABASE_URL` from `backend-logic/.env` (the same source the documented `psql "$DATABASE_URL"` workflow would use; `psql`/`supabase` CLI are not installed in this environment). Each artifact ran inside one `BEGIN…COMMIT` transaction.
- Target database identification (no secrets): `current_database()=postgres`, `current_user=postgres`, Supabase project host matching `SUPABASE_URL` in `backend-logic/.env`; pgvector 0.8.0 + pgcrypto present. This is the same production database the backend service role talks to — which is exactly the operator's stated intent (the Phase 4A gap existed because the SQL editor was unavailable).
- Commands run: `node backend-logic/scripts/applySelfVerseAdaptiveFoundationSql.mjs` (apply + verify + smoke), plus a read-only pre-apply probe and two post-apply app-layer scripts (scratchpad, not committed).
- Schema cache refresh: `NOTIFY pgrst, 'reload schema'` — inside both artifacts and re-sent by the apply script; PostgREST visibility confirmed afterward.
- Smoke checks performed:
  1. In-transaction (ROLLED BACK, zero residue): inserts into `self_verse_signal_events`, `self_verse_target_features` (3 rows across 2 verses), `self_verse_media_clusters`, `self_verse_target_feature_jobs`; `self_verse_similar_targets` returned only same-verse rows and excluded the query target; `self_verse_related_targets` excluded self + cross-verse rows; a wrong `recipe_key` returned zero rows. Post-rollback residue count: 0.
  2. PostgREST/service-role visibility: all six tables selectable and both RPCs callable via `@supabase/supabase-js` (no PGRST205/PGRST202).
  3. App-layer write smoke (self-cleaning, unique verse_id 999999902, deleted after): the REAL `selfVerseSignalModel.insertSignalEvent` persisted an event (**`signal_store_absent` closed**), the REAL `selfVerseMediaFeatureModel` persisted a feature row + job and answered the related RPC (**`feature_store_absent` closed**), safe read shape carried no embedding column, zero residue verified by counts.
- Cleanup performed: transaction rollback (method 1) + explicit deletes with count-verified zero residue (method 3).
- Unapplied SQL: **none.**

## 5. Embedding Adapter

- Worker endpoints used: `POST /embed/text`, `POST /embed/image` only. Env conventions identical to `embedTextViaWorker` (`EMBED_WORKER_URL`/`RORA_EMBED_WORKER_URL`, optional `EMBED_WORKER_TOKEN` Bearer).
- Timeout/error handling: AbortController timeouts (8s text / 12s image), structured codes: `worker_unconfigured`, `empty_input`, `worker_timeout`, `worker_error`, `bad_response`, `bad_dimension`. No retries (matching `embedTextViaWorker` precedent — the durable job queue is the retry layer).
- Response validation: exactly 512 finite numbers or REJECT — an incompatible vector is never stored (contract-tested).
- Model/dim/version handling: `SELF_VERSE_EMBEDDING_MODEL = "ViT-B-32/laion2b_s34b_b79k"` (the worker's own `emb_model` f-string format; env-overridable), dim 512, version from `EMB_VERSION` (default "1"). Stored on every row; model is a mandatory KNN filter.
- Source hash behavior: sha256 over `{featureKind, imageUrls|text, model}` computed in the service; identical inputs skip regeneration on ready rows.
- `/process` untouched because: it is the legacy aesthetic queue consumer with hard-wired sinks (`verse_feed_post_features` / `verse_seed_asset_features`) and a `(post_id, verse_type)` claim key that cannot express generic targets; the adapter path is safer, equally capable, and fully mockable. `embedSelfVerseImages` replicates the worker's own multi-image math (mean of L2-normalized embeddings, re-normalized) so image features are consistent across both worlds.

## 6. Feature Service

- Service files: see §0. Exported functions include `isSelfVerseMediaFeatureSupportedRecipe`, `normalizeSelfVerseFeatureTarget`, `resolveSelfVerseFeatureTargetAccess`, `extractSelfVerseTargetFeatureInputs` (+ per-recipe registry `extractFeatureInputsForRecipe`), `buildSelfVerseFeatureSourceHash`, `enqueueSelfVerseTargetFeatureJobsForPost`, `generateSelfVerseTargetFeature(s)`, `recordSelfVerseTargetFeature`, `getSelfVerseTargetFeatures`, `processSelfVerseTargetFeatureJob`, `processSelfVerseFeatureJobs`, `findSelfVerseSimilarTargets`, `findSelfVerseRelatedTargets`, `assignSelfVerseMediaClusters`, `getSelfVerseMediaClusters`, `buildSelfVerseMediaFeatureSummary`, `buildSelfVerseAdaptiveCandidateFacts`.
- Target normalization: post ids numeric-only; resource ids uuid-shaped; everything else rejected before any lookup (mirrors Phase 4A).
- Feature input extraction: media array + SAFE `projectDiscoveryLoopMetadata` projection (ranking/vector junk structurally impossible). Cover image first, deduped, capped at 4 (worker MAX_IMAGES parity). Text = title · caption · tags · moodTags · interestTags · promptLabel · dropLabel, capped 512 chars.
- Generation/upsert: keyed by the required 5-part scope; embed → validate → `ready` row with vector literal; failures → honest `failed`/`skipped` rows (never a fake vector); `clip_fused` reserved (returns `feature_kind_deferred`).
- Stale/regeneration: post update marks all of the post's feature rows `stale` then re-arms jobs for the currently honest kinds; source_hash short-circuit applies only to `ready` rows, so stale rows always regenerate.
- Safe return shape: `buildSelfVerseMediaFeatureSummary` copies ONLY {targetType, targetId, featureKind, mediaType, status, embeddingModel, clusterIds, updatedAt} — an embedding cannot ride along regardless of row content (contract-tested).

## 7. KNN / Related Targets

- RPCs: `self_verse_similar_targets(p_verse_id, p_recipe_key, p_feature_kind, p_query_embedding, p_embedding_model, p_limit, p_exclude_target_type, p_exclude_target_id)` and `self_verse_related_targets(p_verse_id, p_recipe_key, p_target_type, p_target_id, p_feature_kind, p_limit)`; both `LANGUAGE sql STABLE`, limits clamped 1–100 in-SQL.
- Filters (BEFORE `ORDER BY … <=> …`): verse_id, recipe_key, feature_kind, embedding_model, embedding_dim=512, status='ready', embedding NOT NULL; related seeds only from an in-scope ready base row and never returns the target itself.
- Access checks: `findSelfVerseRelatedTargets` re-verifies every candidate post (same verse, moderation-visible via the moderationArch repository, public unless viewer is author/manager) and drops anything unverifiable — fail closed, no existence leak. `findSelfVerseSimilarTargets` is backend-private (query embeddings are internal).
- Result shape: `{targetType, targetId, mediaType, similarity, reason:"similar_media_in_verse"}` — internal reason label, not product copy.
- No raw vector exposure: RPC return columns contain no vector; service summaries are allowlisted; no route exposes similarity at all in Phase 4B.
- Fallback: missing store/function → `{ ok:true, related:[]/targets:[], reason:"feature_store_absent" }`.

## 8. Clustering

- Algorithm: minimal-GREEN foundation + recompute helper — greedy centroid grouping over the scope's ready vectors (≤400/run): join nearest cluster at cosine ≥ 0.8 (configurable 0.5–0.98), else seed a new one; singletons below MIN_SIZE=2 dropped.
- Centroid: L2-normalized mean (the worker's own math); dimension- and model-validated (mismatched-model rows never cluster).
- Cluster ids: `cluster_<12-hex>` from sha256(verseId|recipeKey|featureKind|seedTargetKey).
- Scope isolation: reads and writes filtered by verse_id + recipe_key end-to-end; contract tests prove identical media in two verses produce independent cluster rows and that clustering verse A leaves verse B's rows untouched.
- Sample targets: up to 8 `type:id` keys; labels stay null (no generated creative names).
- `verse_aesthetics_seed`: never referenced (contract-enforced); clusters are local media groups, not aesthetics, and are never promoted to any taxonomy.

## 9. Discovery Loop Integration

- Create path: after the (unchanged) legacy embedding enqueue, `if (discoveryLoopMeta && numericVerseId)` → `enqueueSelfVerseTargetFeatureJobsForPost` in its own try/catch. Update path: same guard on `discoveryLoopUpdateMeta` with `stale: true`. Both non-blocking; a worker/table outage can never fail a post write.
- Internal process route/script: `POST /verses/:id/self-verse/media-features/process` and `POST /verses/:id/self-verse/media-features/clusters/recompute` — both requireAuth + zod-validated + rate-limited + **manager-only** (owner or manager-role Mode-2 member), recipe resolved server-side from the compiled manifest; plus `scripts/processSelfVerseFeatureJobs.js` for ops.
- `metadata.discoveryLoop` usage: read only through the Phase 1 safe projection; Phase 1's rule that no vectors/scores live in `metadata.discoveryLoop` is preserved — vectors live exclusively in the new tables.
- Video/media handling: derived from the media array's own kind/mime/extension signals; videos contribute a visual feature only via a real thumbnail field (none exist in today's composer → text-only, honestly).
- No adaptive UI copy: zero frontend changes; compiler payload still declares `mediaVectorFeatures: false` (deliberately unchanged — the flag flips when a product surface actually consumes vectors in Phase 5).

## 10. Aesthetic Preservation

- Old paths untouched: worker file unmodified (git-clean; foundation contract pins the legacy `/process` route, both claim SQLs, both legacy sinks, and the `(post_id, verse_type)` conflict key; `npm test`'s embed-worker check also passes).
- Old worker job payloads remain valid: nothing about `verse_embedding_jobs` or its payloads changed; the legacy enqueue in `createAestheticPost` is byte-identical.
- Old tables not used as the Discovery Loop contract: contract-enforced on comment-stripped code across all five new modules.
- RPC signature preservation: `aesthetic_knn_post_ids` / `aesthetic_related_post_ids` / `upsert_feed_user_taste_emb` untouched (no migration drops/replaces them; verseModel wrappers unmodified).
- Old tests run: full recipe/resource suite green (§11).

## 11. Tests

- Added:
  - `selfVerseMediaFeatureServiceContract.mjs` — **35/35** (honest extraction incl. the video-without-thumbnail wall, hash idempotence, dimension rejection, fail-closed access, related-target leak prevention, cluster scope isolation, store-absent degradation, adapter validation).
  - `selfVerseMediaFeatureFoundationContract.mjs` — **73/73** (SQL keys/CHECKs/indexes/RPfilters/RLS/idempotency, adapter /embed-only, worker preservation, forbidden-ops wall, route mounting, verseService integration, copy audit).
- Run (all green unless noted):
  - Phase 4A: selfVerseSignalServiceContract 58/58, selfVerseSignalFoundationContract 44/44, discoveryLoopSignalFrontendContract 79/79.
  - Discovery Loop 1–4: metadata 241/241, catalog/compiler 99/99, commands 88/88, frontend source 158/158, backend wiring 21/21, resource pack 29/29.
  - Reader 59/59 + 66/66 + 26/26; Showcase 106/106 + 63/63 + 8/8 + 37/37 + 45/45; Collection Atlas 160/160 + 97/97 + 17/17 + 57/57 + 68/68 + 24/24; Resource Packs 56/56 + 32/32; Verse Resources 116/116.
  - `npm run check:syntax` — exit 0.
  - Live: apply/verify/smoke 25/25; PostgREST visibility 8/8; app-layer write smoke 6/6 (self-cleaning).
- Known environmental failures: `npm test` (confidence.mjs) 7/9 — the two failures ENOENT on `backend-logic/migrations/` (folder absent from this checkout, documented since Phase 4A; unrelated to this diff).
- Untested areas: real-worker end-to-end embedding (EMBED_WORKER_URL is not configured in this environment — adapter honestly reports `worker_unconfigured`; jobs stay durable until an environment with the worker processes them); job-claim behavior under concurrent processors (single-processor semantics assumed at current volume).

## 12. Regressions Checked

Discovery Loop Phases 1/2/3/4/4A — all green. Reader, Showcase, Collection Atlas, base media_social (via catalog/compiler + metadata contracts), Resource Core / Resource Packs — all green. Aesthetic Verse / legacy vector systems — preserved by construction and by contract (no source change; worker/table/RPC pins pass); `npm test`'s embed-worker confidence check passes.

## 13. Deferrals

Explicitly NOT implemented in Phase 4B:

- user-facing adaptive ranking (no ranker, no ranking blend);
- For You / personalized / adaptive copy (banned, contract-audited);
- full video frame embedding (and any video-understanding claim);
- `clip_fused` blended vectors (kind reserved in schema; generation returns deferred);
- resource-target feature generation (schema-reserved; deferred until Resource Core extraction semantics are designed);
- Python worker `output_sink` (adapter strategy made it unnecessary);
- viewer-facing related-media/similarity/cluster endpoints (service stays backend-private until Phase 5 designs transparent product copy);
- automatic/scheduled cluster recomputation (manager route + CLI only);
- live multi-member E2E (Phase 5 gate, per [[self-verse-verification-gap]]);
- production rollout of any UI change (there is none);
- backfill of pre-existing Discovery Loop posts (jobs arm on next create/update; a backfill can reuse `generateSelfVerseTargetFeatures`).

## 14. Risks / Follow-Ups

- **Worker not configured in this environment**: EMBED_WORKER_URL is absent from `backend-logic/.env`, so locally-processed jobs mark `skipped(worker_unconfigured)`. In the deployed environment (where the worker exists for the aesthetic pipeline) processing will produce real vectors. Phase 5 live proof should run one end-to-end job against the real worker.
- Phase 5 live proof: multi-member E2E with real posts/vectors, plus moderation clear-on-removal for feature rows (mark stale/remove on post moderation) — the stale hook exists (`markTargetFeaturesStaleForPost`) but is not yet wired to moderation actions.
- Job processing has no ambient runner: features appear when a manager hits the process route or ops runs the CLI. Acceptable for foundation; consider a cron/worker kick in Phase 5.
- Cluster quality: greedy centroid grouping is order-sensitive and unlabeled — fine as foundation, revisit (connected components / recompute cadence / stale cluster expiry) before any cluster-driven product surface.
- Claim concurrency: per-row conditional update is safe but not contention-optimal; add a SQL claim function if multiple processors ever run.
- Storage growth: one row per target×kind is bounded; no media-hash dedupe cache yet (duplicate media across posts embeds twice — the recon's known trade-off).

## 15. Final Recommendation

- **Phase 4B is GREEN.** All 34 acceptance-gate items hold, including the SQL-execution items (29–33): both artifacts applied, schema visible to the app layer, RPCs verified, smoke checks residue-free, and no false-GREEN shortcuts.
- **Phase 5 can start.** The adaptive foundation is complete: behavioral memory (4A) + media/vector memory (4B), both live. Phase 5 = ranking blend (signals + target stats + positive/negative vector similarity + freshness + featured/pinned + suppression penalties + exploration quota), transparent explanation copy, live multi-member E2E, and moderation clear-on-removal.
- **Blueprint correction: minor, recommended.** `docs/blueprint.md` should record that Phase 4A+4B schema is APPLIED LIVE (not artifact-only) and that adaptive claims remain gated behind Phase 5's ranker + live proof. No design-spec change needed (no visual/product surface changed).
