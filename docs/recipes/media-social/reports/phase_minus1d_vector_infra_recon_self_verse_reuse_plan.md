# Discovery Loop Phase -1D Vector Infrastructure Recon + Self-Verse Reuse Plan

## 0. Context

- Date: 2026-07-07
- Executor: Codex
- Branch / commit: `main` / `e9d0094f`
- Scope: read-only architecture recon for reusing the existing aesthetic vector, embedding, KNN, and clustering infrastructure as a generic self-verse media-feature layer for `media_social.discovery_loop`.
- Files inspected:
  - `docs/parking3.md`
  - `docs/recipes/media-social/discovery-loop/draft_recipe_definition.md`
  - `docs/recipes/media-social/reports/phase_minus1a_media_social_archetype_recon.md`
  - `docs/recipes/media-social/reports/phase_minus1b_discovery_loop_deep_recon.md`
  - `embed-worker/rora_embed_worker.py`
  - `aestheticBuilder/discoverEmergentSeeds.js`
  - `aestheticBuilder/expand_canonicals.py`
  - `backend-logic/verseArch/verseService.js`
  - `backend-logic/verseArch/verseModel.js`
  - `backend-logic/verseArch/shared/verseContentSubstrate.js`
  - `backend-logic/verseArch/shared/verseInstanceRef.js`
  - `backend-logic/verseArch/seedAssetModel.js`
  - `backend-logic/verseArch/seedAssetPromotionService.js`
  - `backend-logic/verseArch/schemas/feedEventSchema.js`
  - `backend-logic/verseArch/aestheticTrackerConfig.js`
  - `backend-logic/verseArch/aestheticTrackerEngine.js`
  - `backend-logic/roraArch/services/feedInstancePlan.js`
  - `backend-logic/roraArch/services/contentDeliveryService.js`
  - `backend-logic/roraArch/services/feedInteractionService.js`
  - `backend-logic/roraArch/services/recommendationService.js`
  - `backend-logic/roraArch/services/recommendationConfig.js`
  - `backend-logic/verseArch/controlPlane/roraSupportCatalog.js`
  - `backend-logic/scripts/reque_embed_jobs.js`
  - `backend-logic/scripts/reapStaleEmbedJobs.js`
  - `backend-logic/scripts/reclassifyExpandedCanonicals.js`
  - `backend-logic/scripts/primeSeedEmb.js`
  - `Rora Vault/00 Generated/database-schema.md`
  - `Rora Vault/00 Generated/worker-map.md`
  - `rora-frontend/src/blocks/features/aestheticDiscovery.jsx`
  - `rora-frontend/src/blocks/features/feedBlock.jsx`
  - `rora-frontend/src/blocks/features/exploreBlock.jsx`
  - `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx`
  - `rora-frontend/src/blocks/features/overlays/aestheticTrackerOverlay.jsx`
  - `rora-frontend/src/Verse.jsx`
  - `rora-frontend/src/verseNav.jsx`
- Live metadata inspected: read-only Postgres metadata query for `pg_proc` definitions of `aesthetic_knn_post_ids`, `aesthetic_related_post_ids`, and `upsert_feed_user_taste_emb`; read-only `pg_indexes` query for relevant vector/profile/job tables.
- Files changed:
  - `docs/recipes/media-social/reports/phase_minus1d_vector_infra_recon_self_verse_reuse_plan.md`
- Tests run:
  - No application tests. This was a documentation-only recon.
  - Verification performed through source inspection with `rg`, `nl`, generated schema docs, and read-only live DB metadata queries.

## 1. Executive Verdict

- Current vector system maturity: usable and real for the Aesthetic Verse. It has OpenCLIP image/text embeddings, pgvector storage, HNSW/ivfflat vector indexes, KNN RPCs, query embedding, user taste embeddings, seed asset embeddings, and an emergent aesthetic clustering pipeline.
- Aesthetic-specific pieces: current write targets, KNN RPCs, profile tables, clustering outputs, seed/canonical labels, tracker identity, and frontend copy are all oriented around `verse_type` and aesthetic labels.
- Reusable pieces: OpenCLIP extraction, image preprocessing, caption text embedding, model/version fields, queue claim pattern, stale job reaping, pgvector cosine distance, HNSW/ivfflat indexing, KNN query shape, centroid clustering math, feature projection conventions, and moderation/safety hooks.
- Self-verse readiness: not ready to reuse directly for Discovery Loop adaptive claims. The infrastructure is technically valuable, but the persistence/routing model is not instance-native enough.
- Recommended architecture: Option B + Option D. Add new generic self-verse target-feature and cluster tables, plus an adapter/routing service that reuses the existing worker/model/KNN logic while leaving the aesthetic path untouched.
- Biggest blockers: current vector/profile/KNN keying is `verse_type` first; current worker writes only aesthetic legacy targets; clustering mints aesthetic seeds; video embeddings are absent; current generic media embedding support is declared as future in the control-plane catalog.
- Recommended next step: revise the Discovery Loop blueprint before Phase 0 so adaptive claims are gated behind `signals + profiles + target stats + reusable media/vector features`.

## 2. Current Vector / Embedding System Map

Current post flow:

```txt
verse post/media/caption
-> createAestheticPost queues verse_embedding_jobs
-> worker /process claims pending jobs
-> optional Google Vision safety scan
-> OpenCLIP image and caption embedding
-> pgvector write into verse_feed_post_features
-> canonical aesthetic lookup against verse_aesthetics_seed
-> aesthetic feed/search/tracker/ranking reads feature rows
-> frontend shows feed, discovery rows, tracker, related posts, board matches
```

Source evidence:

- `createAestheticPost` queues `verseModel.upsertEmbeddingJob({ postId, verseType, payload: { media, caption } })` and wakes the worker through `triggerEmbedWorkerProcess` in `backend-logic/verseArch/verseService.js:12265`.
- `upsertEmbeddingJob` writes `verse_embedding_jobs` on conflict `(post_id, verse_type)` in `backend-logic/verseArch/verseModel.js:1478`.
- Worker `/process` claims `verse_embedding_jobs`, computes embeddings, classifies against canonical aesthetics, and upserts `verse_feed_post_features` in `embed-worker/rora_embed_worker.py:392`, `embed-worker/rora_embed_worker.py:607`, and `embed-worker/rora_embed_worker.py:910`.
- The feed path fetches features for the post candidate pool and uses either query/taste embeddings or keyword fallback for scoring in `backend-logic/verseArch/verseService.js:9988` and `backend-logic/verseArch/verseService.js:10135`.
- Search queries use `/embed/text`, cache query embeddings in search history metadata, and can blend query embeddings into user taste in `backend-logic/verseArch/verseService.js:9938` and `backend-logic/verseArch/verseService.js:11972`.

Current seed asset flow:

```txt
verse_seed_assets row
-> verse_seed_embedding_jobs
-> worker /process claims seed jobs after post jobs
-> image/caption embedding
-> verse_seed_asset_features
-> optional promotion to rora_posts
-> feature projection into verse_feed_post_features
```

Source evidence:

- Seed jobs are upserted into `verse_seed_embedding_jobs` on `asset_id` in `backend-logic/verseArch/seedAssetModel.js:120`.
- Worker claims and processes seed jobs after normal post jobs in `embed-worker/rora_embed_worker.py:664`.
- Seed asset embeddings are written to `verse_seed_asset_features` in `embed-worker/rora_embed_worker.py:1007`.
- Promotion can project seed features into `verse_feed_post_features` or queue a normal embedding job as fallback in `backend-logic/verseArch/seedAssetPromotionService.js:256`.

Current clustering flow:

```txt
verse_builder_feature_sources
where top_aesthetic is null
-> pgvector neighbor query
-> union-find connected components
-> centroid vector
-> novelty/cohesion gates
-> upsert emergent row in verse_aesthetics_seed
-> optional promotion to canonical aesthetic
-> reclassify source features
```

Source evidence:

- The clustering plan is documented in `aestheticBuilder/discoverEmergentSeeds.js:5`.
- Candidate and neighbor SQL reads `verse_builder_feature_sources` by `verse_type`, unclassified `top_aesthetic is null`, and `img_emb` in `aestheticBuilder/discoverEmergentSeeds.js:248`.
- It uses pgvector cosine distance through `<=>` in `aestheticBuilder/discoverEmergentSeeds.js:269`.
- It computes normalized centroids and writes emergent seeds to `verse_aesthetics_seed` in `aestheticBuilder/discoverEmergentSeeds.js:848` and `aestheticBuilder/discoverEmergentSeeds.js:1047`.

## 3. Current Tables / Schemas / RPCs

| Object | Purpose | Current keying | Model / dimension | Aesthetic assumptions | Self-verse reuse potential | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| `verse_embedding_jobs` | Post embedding queue | `post_id + verse_type` unique | payload only | job sink is `verse_feed_post_features` | Reuse claim/reap pattern only | Cannot address `verse_id`, `recipe_key`, target type, or multiple feature kinds |
| `verse_feed_post_features` | Post image/text embeddings and aesthetic labels | PK `post_id + verse_type` | `img_emb`, `txt_emb`, `emb_model`, `emb_version`; live RPC casts `vector(512)` | `aesthetic_vec`, `top_aesthetic`, `top_aesthetics`, `top_aesthetic_sim` | Reuse vector/index/RPC shape, not table | KNN by `verse_type` can cross self-verse instances |
| `verse_feed_user_profiles` | Long-term user taste | PK `subaccount_id + verse_type` | `taste_emb` as `vector(512)` via RPC | `taste_vec` is aesthetic keyword space | Reuse blending math, not table | No `verse_id`, `recipe_key`, or explicit profile target scope |
| `verse_feed_events` | Feed interactions | `subaccount_id`, `verse_type`, optional `post_id` | none | events feed aesthetic taste | Inspiration only | No `verse_id`; generic schema strips some fields per prior recon |
| `verse_feed_impressions` | Impression penalty | `user_id`, `post_id` | none | feed-intelligence tripwire | Inspiration only | No `verse_id` or recipe scope |
| `verse_search_history` | Search query cache/history | `sub_acc_id + verse_type + query_norm` unique live index | `query_emb` and metadata `query_emb`; `vector(512)` in generated schema | search seed returns aesthetic feed seed | Reuse query embedding cache pattern | No recipe/verse instance scope beyond subaccount |
| `verse_aesthetics_seed` | Canonical/emergent aesthetic seeds | `verse_type + seed_key` unique | `seed_emb` `vector(512)`, `seed_vec` jsonb | aesthetic labels, seed tags, canonical/emergent kinds | Reuse centroid/canonical lookup pattern only | Outputs are product taxonomy, not generic media clusters |
| `verse_seed_asset_features` | Seed asset embeddings | `asset_id` primary key | `img_emb`, `txt_emb`, model/version | top aesthetics | Reuse asset feature pattern | Asset table defaults to `aesthetics`; not recipe-generic |
| `verse_seed_embedding_jobs` | Seed asset queue | `asset_id` unique | payload only | seed asset/aesthetic pipeline | Reuse queue/backoff pattern | One job per asset; no generic target kind |
| `verse_builder_feature_sources` | Builder/clustering feature source | `entity_type`, `entity_id`, `verse_type` | `img_emb`, `txt_emb`, aesthetic labels | feeds aesthetic emergent discovery | Reuse as concept/view pattern | Not instance-native; clustering reads unclassified aesthetic pool |

Generated schema evidence:

- `verse_embedding_jobs` columns and `(post_id, verse_type)` uniqueness are in `Rora Vault/00 Generated/database-schema.md:1958`.
- `verse_feed_post_features` includes `aesthetic_vec`, `top_aesthetics`, `img_emb`, `txt_emb`, `emb_model`, `emb_version`, and `top_aesthetic_sim` in `Rora Vault/00 Generated/database-schema.md:2052`.
- `verse_feed_user_profiles` includes `taste_vec`, `taste_emb`, and `last_taste_update_at` in `Rora Vault/00 Generated/database-schema.md:2101`.
- `verse_aesthetics_seed` includes `verse_type`, `seed_key`, `seed_vec`, `seed_emb`, `kind`, and `is_active` in `Rora Vault/00 Generated/database-schema.md:1585`.
- `verse_seed_asset_features` and `verse_seed_embedding_jobs` are in `Rora Vault/00 Generated/database-schema.md:2390` and `Rora Vault/00 Generated/database-schema.md:2476`.

Live DB metadata confirmed:

- `aesthetic_knn_post_ids(p_verse_type text, p_query text, p_limit integer default 200)` returns `post_id`, `img_sim`, `txt_sim`; it filters `verse_feed_post_features.verse_type = p_verse_type`, requires `img_emb is not null`, orders by `img_emb <=> p_query::vector(512)`.
- `aesthetic_related_post_ids(p_verse_type text, p_post_id bigint, p_limit integer default 24)` loads a base `img_emb` from `verse_feed_post_features` and returns nearest posts in the same `verse_type`.
- `upsert_feed_user_taste_emb(p_subaccount_id bigint, p_verse_type text, p_taste_emb text)` upserts `taste_emb = p_taste_emb::vector(512)` on conflict `(subaccount_id, verse_type)`.
- Relevant live indexes include HNSW indexes on `verse_feed_post_features.img_emb` and `txt_emb`, HNSW indexes on `verse_seed_asset_features.img_emb` and `txt_emb`, an ivfflat cosine index on `verse_aesthetics_seed.seed_emb`, and btree indexes for `verse_type`, job status, and search history.

## 4. Worker / Pipeline Behavior

- Python worker location: `embed-worker/rora_embed_worker.py`.
- Worker type: FastAPI service. Generated worker map identifies it as an OpenCLIP/Google Vision embedding worker in `Rora Vault/00 Generated/worker-map.md:13`.
- Model: defaults to `ViT-B-32` with `laion2b_s34b_b79k` pretrained weights in `embed-worker/rora_embed_worker.py:67`. Canonical builder scripts use the same model and `EMBED_DIM = 512` in `aestheticBuilder/expand_canonicals.py:60`.
- Public embedding endpoints:
  - `/embed/text` returns a normalized text embedding in `embed-worker/rora_embed_worker.py:342`.
  - `/embed/image` fetches an image URL and returns a normalized image embedding in `embed-worker/rora_embed_worker.py:365`.
- Queue endpoint: `/process` reaps stale jobs, claims post jobs, then claims seed jobs in `embed-worker/rora_embed_worker.py:392`.
- Post inputs: job `payload.media` plus `payload.caption`.
- Post media extraction: `extract_candidate_image_urls` accepts list items, prefers a cover item, skips items whose `kind` is present and not `"image"`, and caps at `MAX_IMAGES` in `embed-worker/rora_embed_worker.py:1493`.
- Post output: averaged image embedding, caption text embedding, `emb_model`, and `emb_version` in `embed-worker/rora_embed_worker.py:1532`.
- Seed asset inputs: `image_url`, `thumb_url`, `storage_object_key`, and `caption_raw` in `embed-worker/rora_embed_worker.py:1213`.
- Seed asset output: image/text embeddings plus model/version in `embed-worker/rora_embed_worker.py:1240`.
- Classification: top-k canonical lookup uses `(1 - (seed_emb <=> query::vector(512)))` over `verse_aesthetics_seed` for `verse_type`, `kind = 'canonical'`, and active rows in `embed-worker/rora_embed_worker.py:897`.
- Error/retry behavior:
  - Post jobs are marked `error` on processing failure in `embed-worker/rora_embed_worker.py:649`.
  - Worker reaps `processing` post and seed jobs older than the threshold back to `pending` in `embed-worker/rora_embed_worker.py:1081`.
  - Seed jobs have `MAX_SEED_ASSET_RETRIES`, backoff, and eventual asset error handling in `embed-worker/rora_embed_worker.py:683`.
  - Normal post jobs have stale-job recovery but no explicit max-attempt retry loop in the worker path inspected.
- Safety behavior: optional Google Vision SafeSearch can quarantine/remove posts or seed assets before/while embedding in `embed-worker/rora_embed_worker.py:224` and `embed-worker/rora_embed_worker.py:459`.
- Current write targets:
  - Post jobs write `verse_feed_post_features`.
  - Seed jobs write `verse_seed_asset_features`.
  - Worker does not have a generic output sink today.

## 5. Clustering / Cosine Similarity Behavior

- Similarity metric: cosine distance through pgvector `<=>`; similarity is represented as `1 - distance`.
- Objects clustered today: unclassified builder feature sources, primarily image embeddings where `top_aesthetic is null`.
- Features clustered today: `img_emb` only in `discoverEmergentSeeds`; text embeddings are not the clustering primitive there.
- Algorithm:
  - load candidate rows from `verse_builder_feature_sources`;
  - for each candidate, run a nearest-neighbor query;
  - union candidates above `LINK_SIM_THRESH`;
  - filter connected components by `MIN_CLUSTER_SIZE`;
  - compute normalized centroid from normalized member vectors;
  - score cohesion (`p10`, mean) and novelty vs nearest canonical seed;
  - write `kind = 'emergent'` row in `verse_aesthetics_seed`;
  - promote stable emergents to canonical if thresholds pass.
- Persistence: clusters persist as rows in `verse_aesthetics_seed`, not as a generic `clusters` table.
- Scope: `verse_type`, not `verse_id`. The default is `aesthetics` in `aestheticBuilder/discoverEmergentSeeds.js:55`.
- Labels: aesthetic-specific. Emergent outputs are seeds/canonicals with `seed_key`, `seed_tags`, `title`, and `subtitle`.
- User profiles: clustering output feeds aesthetic discovery/tracker indirectly through active canonical/emergent aesthetics; user profiles classify `taste_emb` against canonical seed embeddings in `backend-logic/verseArch/verseService.js:2494`.
- Can this clustering be reused generically? The math and flow can. The implementation cannot be reused directly because it writes aesthetic seeds, uses `top_aesthetic`, filters by `verse_type`, and promotes media clusters into the aesthetic taxonomy.

Required generalization:

- Replace `verse_type` filter with `verse_id + recipe_key`.
- Replace `top_aesthetic is null` with generic `cluster_ids` / `cluster_status` / `feature_kind` gates.
- Persist clusters in `self_verse_media_clusters` or equivalent, not `verse_aesthetics_seed`.
- Keep labels optional and recipe-native. Discovery Loop clusters should be prompt/tag/media groups, not global aesthetics.
- Do not promote generic media clusters into canonical aesthetics.

## 6. Current Feed / Taste Usage

Vectors currently affect:

- Feed ranking:
  - `getFeed` resolves query embedding from seed/search/taste, loads feature rows, and scores posts with embedding similarity when dimensions match in `backend-logic/verseArch/verseService.js:9988` and `backend-logic/verseArch/verseService.js:10135`.
  - Score blend is `0.60 * similarity + 0.24 * recency + 0.12 * popularity + boosts/penalties` in `backend-logic/verseArch/verseService.js:10161`.
- Feed filtering:
  - Aesthetic discovery mode can filter by CLIP similarity with a hard floor and keep fraction in `backend-logic/verseArch/verseService.js:10061`.
- Taste profiles:
  - `logFeedEvent` and `applyTasteSignalFromPostInteraction` blend `taste_vec` and `taste_emb` from interacted post embeddings in `backend-logic/verseArch/verseService.js:10369` and `backend-logic/verseArch/verseService.js:10841`.
  - `upsert_feed_user_taste_emb` stores the taste embedding through an RPC that conflicts on `subaccount_id, verse_type`.
- Search:
  - `submitSearch` computes and caches query embeddings, then optionally blends them into taste in `backend-logic/verseArch/verseService.js:11972`.
- Discovery rail / Explore:
  - `getAestheticExplore` reads user taste, feature rows, recent events, DB emergent seeds, and farthest-first embedding seeds in `backend-logic/verseArch/verseService.js:13053`.
  - `getAestheticDiscovery` ranks active canonical/emergent aesthetics using taste and interaction signals in `backend-logic/verseArch/verseService.js:13232`.
- Related posts / board match:
  - `aestheticRelatedPostIds` exists as a KNN RPC wrapper in `backend-logic/verseArch/verseModel.js:1513`.
  - The post focus breakdown uses embedding similarity for board matches and returns user-facing visual-style explanations in `backend-logic/verseArch/verseService.js:11155`.
- Frontend:
  - Search UI expects backend-built vector seeds in `rora-frontend/src/blocks/features/aestheticDiscovery.jsx:348`.
  - Explore UI calls clusters "Auto-named style clusters" in `rora-frontend/src/blocks/features/exploreBlock.jsx:361`.
  - Post focus copy sanitizes CLIP/vector terms into "visual style read" and "style signal" in `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:121`.
  - Tracker UI is explicitly a "taste mirror" in `rora-frontend/src/blocks/features/overlays/aestheticTrackerOverlay.jsx:1248`.

Non-vector recommender:

- `backend-logic/roraArch/services/recommendationService.js` is a verse recommendation engine, not the media-vector system. It scores `taste_vector + co_occurrence_similarity + social + momentum + explore` in `backend-logic/roraArch/services/recommendationService.js:1` and uses tag/co-occurrence features in `backend-logic/roraArch/services/recommendationService.js:400`.

## 7. Aesthetic-Specific vs Reusable Classification

| Component | Current purpose | Aesthetic-specific? | Reusable? | Adapter needed? | Risk |
| --- | --- | ---: | ---: | ---: | --- |
| OpenCLIP model loading | Shared image/text embedding | Low | High | Yes | Dimension/model version must be explicit |
| `/embed/text` and `/embed/image` endpoints | Direct embedding extraction | Low | High | Thin auth/client adapter | Throughput/timeout if used synchronously |
| `/process` queue consumer | Claim jobs and write features | High | Medium | Yes | Current sink is hard-coded legacy aesthetic tables |
| `verse_embedding_jobs` | Post queue | Medium | Low | Prefer new generic queue | Conflict key lacks target/recipe/feature kind |
| `verse_feed_post_features.img_emb/txt_emb` | Stored media embeddings | Medium | Medium as legacy source | Yes | Table mixes media features with aesthetic labels |
| `verse_feed_post_features.aesthetic_vec/top_aesthetic` | Aesthetic classification | High | No | No | Imports aesthetic taxonomy into Discovery Loop |
| `verse_feed_user_profiles.taste_emb/taste_vec` | User taste state | High | Math only | Yes | No recipe scope; taste should remain instance-native |
| `aesthetic_knn_post_ids` RPC | KNN by `verse_type` | High | Query pattern only | Yes | Cross-verse contamination if reused directly |
| `aesthetic_related_post_ids` RPC | Similar posts by `verse_type` | High | Query pattern only | Yes | Same as above |
| `upsert_feed_user_taste_emb` RPC | Taste embedding upsert | High | Upsert pattern only | Yes | Conflict key is old profile scope |
| HNSW / ivfflat vector indexes | Fast cosine lookup | Low | High | Yes | Need matching generic indexes |
| `discoverEmergentSeeds` union-find clustering | Emergent aesthetic creation | High | Algorithm only | Yes | Would mint aesthetics, not generic media clusters |
| `verse_aesthetics_seed` | Canonical/emergent aesthetic taxonomy | High | No | No | Product taxonomy leakage |
| `verse_builder_feature_sources` | Feature source view/table for builder | Medium | Concept only | Yes | `verse_type` and aesthetic label assumptions |
| Query embedding cache in `verse_search_history` | Search seed reuse | Medium | Pattern only | Yes | No `verse_id + recipe_key` |
| Safety scan hooks | Media moderation support | Low | High | Yes | Must preserve moderation semantics |
| Frontend aesthetic discovery/tracker copy | Product UI | High | No | No | Wrong product language for Discovery Loop |

## 8. Instance Isolation Analysis

Current self-verse isolation support:

- Post pools are already instance-native in the shared content substrate. Self-verse reads use the V2 RPC with `p_verse_id_filter` in `backend-logic/verseArch/shared/verseContentSubstrate.js:133`.
- Main joined-verse feed planning explicitly scopes self-verse posts by `rora_posts.verse_id`, not `verse_type = aesthetic_club`, in `backend-logic/roraArch/services/feedInstancePlan.js:1`.
- Content delivery applies that plan to `rora_posts.verse_id` / predefined `verse_type` OR filters in `backend-logic/roraArch/services/contentDeliveryService.js:91`.

Where isolation does not carry through:

- Feature rows are keyed by `post_id + verse_type`, not `verse_id`.
- KNN RPCs filter by `p_verse_type`, not `p_verse_id`.
- Profile rows are keyed by `subaccount_id + verse_type`, not `verse_id + recipe_key + viewer`.
- Feed events have `subaccount_id` and `verse_type`, but no `verse_id`.
- Some interaction services still resolve subaccounts by `verse_type` only. `feedInteractionService.resolveSubaccount` selects by `user_id + versetype` and `limit(1)` in `backend-logic/roraArch/services/feedInteractionService.js:29`, and likes/comments call it with `postMeta.verse_type` in `backend-logic/roraArch/services/feedInteractionService.js:178` and `backend-logic/roraArch/services/feedInteractionService.js:289`.

Question answers:

- Does it support self-verse instance isolation today? Partially for post pools, not for vector/KNN/profile infrastructure as a reusable layer.
- Can two self-verses with the same archetype keep different embeddings/profiles? Embeddings are per post and can be content-global, but KNN/profile services do not explicitly scope by `verse_id + recipe_key`. Profiles may be distinct if the correct self-verse subaccount is resolved, but services that resolve by `verse_type` risk ambiguity.
- Can one user have different taste profiles in two different self-verses? Mechanically yes if each self-verse has a different `subaccount_id` and every caller passes `verseId`. Architecturally this is too fragile because the table does not encode `verse_id` or recipe scope.
- Can one post's vector be reused safely without globalizing taste? Yes if treated as a media feature detached from taste. Current table stores media embeddings next to aesthetic labels, so Discovery Loop should not read it as a generic feature contract.
- Are vectors global media features or bound to aesthetic taste? Raw `img_emb` and `txt_emb` are media features. `taste_emb`, `aesthetic_vec`, `top_aesthetic`, `seed_vec`, and tracker identities are aesthetic taste state.
- What would break if Discovery Loop reused this system directly? Similarity queries would filter by template/verse type, profiles would lack recipe isolation, clustering would create aesthetics, and UI/analytics would inherit aesthetic language and labels.
- Where is cross-verse contamination possible? Any `p_verse_type` KNN over self-verse posts sharing the same template key; any versetype-only subaccount resolution; any profile/event reuse without `verse_id + recipe_key`; any cluster run over shared `verse_type`.
- Where is aesthetic verse behavior coupled too tightly? Worker classification, `verse_feed_post_features` labels, `verse_aesthetics_seed`, tracker classification, Explore/Discovery seed ranking, and post focus explanations.

## 9. Video / Multimodal Support

Truth from source:

- Image: supported. Worker fetches image URLs and embeds with OpenCLIP image encoder.
- GIF: not explicitly supported. If a GIF is passed as an image URL and Pillow can open it, the worker may embed the decoded image, but there is no GIF-specific handling or animation/frame logic.
- Video thumbnail: not supported unless a video post also supplies an image-like thumbnail as a media item with `kind: "image"` or no non-image `kind`.
- Video frames: not supported.
- Video embedding: not supported.
- Text/caption embedding: supported through OpenCLIP text encoder.
- Multimodal embedding: partially supported because image and text embeddings share CLIP space and both are stored, but there is no fused mixed embedding field or video/audio embedding.
- Post media metadata: consumed for image URL extraction only; video-specific metadata is not embedded.
- Resource images/files: seed assets support image/thumb/storage object embedding. Generic Resource Core file embeddings are not implemented.
- Externally linked media previews: only if represented as fetchable image URLs.

Discovery Loop MVP handling:

- Embed post cover images and explicit thumbnails first.
- For video, embed a thumbnail/frame still only when a real thumbnail/frame URL exists.
- Use `metadata.discoveryLoop.mediaType`, caption, tags, prompt labels, and counters for video ranking until frame extraction exists.
- Do not claim "video content understanding" if only thumbnails/captions are embedded.
- Add separate queue support later for `feature_kind = video_thumbnail`, then `video_frame`.
- Keep full video embeddings deferred until cost, storage, and moderation implications are designed.

## 10. Recommended Generic Self-Verse Media Feature Architecture

### Option A - Extend existing aesthetic vector tables

Pros:

- Least immediate schema work.
- Could reuse current worker output and KNN RPCs.

Cons:

- High aesthetic regression risk.
- Current keys are `post_id + verse_type`, not `verse_id + recipe_key + target`.
- Current rows mix media embeddings with aesthetic labels.
- KNN by `verse_type` is unsafe for self-verses sharing a template.
- Discovery Loop would inherit aesthetic taxonomy and hidden assumptions.

Verdict: do not use.

### Option B - New generic target-feature tables, reuse worker/model/RPC logic

Pros:

- Clean self-verse isolation.
- Preserves aesthetic behavior.
- Reuses extraction model, vector dimensions, job claim patterns, and pgvector index strategy.
- Lets future recipes share infrastructure without sharing taste profiles.

Cons:

- Requires migrations and a new service contract.
- Requires backfill/routing decisions.
- Requires new KNN/RPC equivalents.

Verdict: recommended.

### Option C - Add `verse_id` / `recipe_key` columns to existing tables

Pros:

- Evolves current table names.
- Could reduce duplicated embedding rows for posts.

Cons:

- High migration/backfill complexity.
- Current conflict keys and RPCs must change.
- Old aesthetic assumptions would remain in the table.
- Higher regression risk than a compatibility boundary.

Verdict: not recommended for this phase.

### Option D - Adapter service preserving old aesthetic path while routing self-verse jobs to generic tables

Pros:

- Lowest aesthetic regression risk.
- Allows old jobs to keep old payloads and writes.
- Centralizes routing for future media recipes.
- Lets Discovery Loop use shared extraction without sharing taste.

Cons:

- Requires careful payload versioning.
- Requires clear output sink selection.
- May need a new generic queue if current job table conflicts are too narrow.

Verdict: recommended with Option B.

Final recommendation: implement Option B + Option D.

## 11. Proposed Schema / Service Contract

Use `vector(512)` initially because all inspected OpenCLIP paths and live RPCs operate on 512-dimensional vectors. Store `embedding_dim` and `embedding_model` anyway so a future model migration can coexist safely.

### Table: `self_verse_target_features`

```sql
create table self_verse_target_features (
  verse_id bigint not null,
  recipe_key text not null,
  recipe_instance_id uuid null,

  target_type text not null,
  target_id text not null,

  source_post_id bigint null,
  source_resource_id uuid null,

  media_type text null,
  feature_kind text not null,
  embedding vector(512) null,
  embedding_model text not null,
  embedding_dim int not null default 512,
  embedding_version int not null default 1,
  embedding_updated_at timestamptz null,

  text_features jsonb not null default '{}',
  visual_features jsonb not null default '{}',
  tags jsonb not null default '[]',

  cluster_ids jsonb not null default '[]',
  status text not null default 'ready',
  error text null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (verse_id, recipe_key, target_type, target_id, feature_kind)
);
```

Recommended indexes:

```sql
create index self_verse_target_features_scope_idx
  on self_verse_target_features (verse_id, recipe_key, feature_kind, status, updated_at desc);

create index self_verse_target_features_post_idx
  on self_verse_target_features (source_post_id)
  where source_post_id is not null;

create index self_verse_target_features_embedding_hnsw
  on self_verse_target_features
  using hnsw (embedding vector_cosine_ops)
  where embedding is not null and status = 'ready';
```

### Table: `self_verse_media_clusters`

```sql
create table self_verse_media_clusters (
  verse_id bigint not null,
  recipe_key text not null,
  cluster_id text not null,

  label text null,
  centroid vector(512) null,
  embedding_model text not null,
  embedding_dim int not null default 512,
  size int not null default 0,
  feature_kind text not null default 'image',
  tags jsonb not null default '[]',
  sample_target_ids jsonb not null default '[]',
  meta jsonb not null default '{}',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (verse_id, recipe_key, cluster_id)
);
```

Recommended indexes:

```sql
create index self_verse_media_clusters_scope_idx
  on self_verse_media_clusters (verse_id, recipe_key, feature_kind, updated_at desc);

create index self_verse_media_clusters_centroid_hnsw
  on self_verse_media_clusters
  using hnsw (centroid vector_cosine_ops)
  where centroid is not null;
```

### Optional Table: `self_verse_target_feature_jobs`

Use a new generic queue if extending `verse_embedding_jobs` would require changing its legacy conflict key.

```sql
create table self_verse_target_feature_jobs (
  id uuid primary key default gen_random_uuid(),
  verse_id bigint not null,
  recipe_key text not null,
  recipe_instance_id uuid null,
  target_type text not null,
  target_id text not null,
  feature_kind text not null,
  payload jsonb not null default '{}',
  status text not null default 'pending',
  priority int not null default 100,
  attempts int not null default 0,
  locked_at timestamptz null,
  locked_by text null,
  available_at timestamptz not null default now(),
  last_error text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (verse_id, recipe_key, target_type, target_id, feature_kind)
);
```

### Service boundary

```txt
mediaFeatureService.enqueueTargetFeatureJob()
mediaFeatureService.recordTargetFeature()
mediaFeatureService.getTargetFeatures()
mediaFeatureService.findSimilarTargets()
mediaFeatureService.findRelatedTargets()
mediaFeatureService.assignSelfVerseClusters()
mediaFeatureService.getSelfVerseClusters()
mediaFeatureService.buildViewerSimilarityFeatures()
```

### Worker compatibility requirements

- Legacy jobs must continue to work with current payloads and current outputs.
- Add an output-sink branch rather than rewriting old behavior:

```txt
output_sink: aesthetic_legacy | self_verse_generic
```

- Generic job payload should include:

```txt
verse_id
recipe_key
recipe_instance_id
target_type
target_id
source_post_id
source_resource_id
feature_kind
media
caption
tags
output_sink
```

- If modifying the worker is too risky, build a backend adapter that calls `/embed/image` and `/embed/text` and writes `self_verse_target_features`. This is slower for bulk jobs but keeps legacy `/process` untouched.

### RPC / query contract

Generic KNN equivalents should filter by `verse_id + recipe_key + feature_kind + status` before ordering by vector distance:

```txt
self_verse_similar_targets(
  p_verse_id bigint,
  p_recipe_key text,
  p_feature_kind text,
  p_query text,
  p_limit int
)

self_verse_related_targets(
  p_verse_id bigint,
  p_recipe_key text,
  p_target_type text,
  p_target_id text,
  p_feature_kind text,
  p_limit int
)
```

### Migration notes

- New migration files are justified here because this is a durable platform feature layer, not a small one-off Supabase patch.
- Keep old tables intact.
- Do not backfill all old aesthetic data into generic tables in the first migration.
- For Discovery Loop, backfill only posts in target self-verses and only after recipe contract is stable.

## 12. Ranking Integration Plan

Discovery Loop candidate pool:

- Only posts inside current `verse_id`.
- Only posts compatible with `recipe_key = 'discovery_loop'`.
- Only visible posts after moderation, privacy, membership, block, and hidden/not-interested filters.
- Exclude removed/quarantined content before ranking.
- Respect owner featured/pinned rules before algorithmic exploration.

Feature groups:

- Behavioral affinity:
  - impressions
  - views/opens
  - dwell/watch
  - likes
  - comments
  - saves
  - shares
  - skips
  - hides/not-interested
  - prompt interactions
  - creator/member affinity
- Media/vector features:
  - image embedding similarity
  - video thumbnail/frame similarity when available
  - caption/tag/prompt text embedding similarity
  - cluster membership
  - nearest-neighbor similarity to positive history
  - negative similarity to hidden/not-interested history
- Recipe features:
  - prompt key/label
  - media type
  - tags/interest tags
  - freshness
  - community stats
  - exploration quota

Recommended scoring concept:

```txt
final_score =
  behavioral_affinity
  + positive_vector_similarity
  - negative_vector_similarity
  + prompt_tag_affinity
  + creator_affinity
  + community_quality
  + freshness
  + owner_featured_or_pinned_boost
  + exploration_quota_adjustment
  - moderation_or_viewer_suppression_penalties
```

Current vector infra can provide:

- Similar-post lookup: yes for aesthetic `verse_type`; needs generic `verse_id + recipe_key` equivalent.
- Cluster membership: yes for aesthetic seeds; needs generic media clusters.
- Nearest-neighbor query: yes by pgvector; needs new RPCs.
- Centroid/profile vector: centroid logic exists in clustering; taste profile embedding exists; needs generic per-viewer profile persistence.
- Vector averages from liked posts: implemented conceptually through `blendEmb`; needs generic positive profile builder.
- Negative similarity from hidden/not-interested posts: `blendEmb` can handle negative alpha, but Discovery Loop needs durable negative events/profile fields.
- Per-verse cluster membership: no, not today.
- Per-viewer profile vector: yes only as aesthetic `taste_emb`; not recipe-native.

Safe explanation copy examples:

- "Similar to posts you saved in this loop."
- "Popular in this prompt."
- "Fresh from members you interact with."
- "Exploring a different visual cluster."
- "Shown because you opened similar image posts."

Avoid:

- "For You" unless signal/profile/vector foundations are live.
- "Understands your video taste" until video frame/thumbnail support exists.
- Any explanation that exposes another user's private actions.

## 13. Aesthetic Preservation Plan

No-regression rules:

- Do not change `verse_feed_post_features`, `verse_feed_user_profiles`, `verse_embedding_jobs`, `verse_seed_asset_features`, `verse_seed_embedding_jobs`, or `verse_aesthetics_seed` behavior for aesthetic jobs during Discovery Loop foundation work.
- Keep current worker legacy payloads and outputs valid.
- Keep `aesthetic_knn_post_ids`, `aesthetic_related_post_ids`, and `upsert_feed_user_taste_emb` signatures stable.
- Do not change canonical or emergent aesthetic labels as part of Discovery Loop.
- Do not run generic clustering against `verse_aesthetics_seed`.
- Do not rewrite aesthetic frontend copy or tracker behavior in this phase.

Compatibility strategy:

- Add generic tables and services alongside legacy tables.
- Add `output_sink` routing or an adapter service, defaulting old jobs to `aesthetic_legacy`.
- Keep old code paths using old tables until explicit migration/testing.
- Backfill generic features only for Discovery Loop self-verses.

Fallback plan:

- If generic feature extraction fails, Discovery Loop falls back to transparent ranking: featured/pinned, freshness, prompt, media type, tags, and counters.
- If vector coverage is below threshold, do not show vector-based explanation chips.
- If video thumbnail extraction is absent, rank video by metadata/signals only.

## 14. Blueprint / Design Spec Update Recommendations

Current file existence:

- `docs/recipes/media-social/discovery-loop/implementation_blueprint.md` does not exist yet.
- `docs/recipes/media-social/discovery-loop/designSpecs.html` does not exist yet.
- Current available recipe file is `docs/recipes/media-social/discovery-loop/draft_recipe_definition.md`.

Required blueprint changes:

- Add a "Systems Decision" section: Discovery Loop uses a generic self-verse media-feature layer, not aesthetic feed tables directly.
- Add Phase 4A: instance-native signal/profile/target-stats persistence.
- Add Phase 4B: reusable media/vector feature layer and generic KNN/cluster service.
- Gate adaptive language behind both phases.
- Define vector feature table keys as `verse_id + recipe_key + target_type + target_id + feature_kind`.
- Define ranking as signal + profile + target stats + media/vector features.
- Define fallback ranking when vector coverage is low.
- Require self-verse isolation tests before any adaptive claim.

Optional blueprint changes:

- Add a future media embedding cache by media hash to dedupe repeated assets.
- Add owner-configurable ranking weights only after observability exists.
- Add video thumbnail extraction as a separate post-MVP milestone.

Required design spec changes:

- Do not show "For You" or equivalent personalized claims in MVP.
- Explanation chips must be conditional on actual available signals.
- Vector explanations should be phrased as media similarity, not aesthetic identity.
- Video surfaces must not imply full video understanding when only thumbnails/captions are embedded.

Optional design spec changes:

- Add explanation chips such as "Similar to saves", "Fresh in prompt", "Exploring nearby visuals".
- Add a subtle "ranking transparency" view.
- Keep visual layout mostly unchanged; this recon changes logic, not visual identity.

## 15. Test / Regression Plan

Existing aesthetic behavior:

- Run existing backend syntax and aesthetic feed tests.
- Smoke `createAestheticPost` -> `verse_embedding_jobs` -> worker -> `verse_feed_post_features`.
- Verify `getFeed` still reports `clipApplied`, `clipUsedCount`, and expected scoring behavior.
- Verify `getAestheticExplore`, `getAestheticDiscovery`, tracker snapshot, and post focus related/board match paths.
- Snapshot current aesthetic behavior before and after worker routing changes.

Python worker:

- `/health`
- `/embed/text`
- `/embed/image`
- legacy `/process` with existing job payload
- generic output-sink job if implemented
- stale job reaper behavior
- seed asset job retry behavior

Vector writes:

- Legacy writes still land in `verse_feed_post_features`.
- Generic writes land in `self_verse_target_features`.
- Wrong sink cannot write into the wrong table.
- Model/dim mismatch rejects or quarantines feature rows.

Clustering:

- Existing `discoverEmergentSeeds` dry run unchanged for aesthetics.
- Generic clustering scopes by `verse_id + recipe_key`.
- Same media cluster in two self-verses produces separate cluster rows.
- Cluster labels do not become aesthetic canonicals.

Self-verse feature writes:

- Two self-verses sharing the same archetype do not share profile/cluster rows.
- One user's profiles differ across two verse instances.
- Same post id cannot leak features into another verse's candidate pool.

Ranking integration:

- Candidate pool excludes other `verse_id`s.
- Moderated/removed/private/blocked/hidden posts are excluded before scoring.
- Positive and negative vector signals affect only the viewer's ranking in that verse.
- Explanation copy appears only when backing signals exist.

Video:

- Image posts receive image features.
- Video posts without thumbnails do not receive fake video embeddings.
- Video thumbnail features use `feature_kind = video_thumbnail`.
- Ranking avoids video-understanding claims until frame/thumbnail extraction is confirmed.

Discovery Loop:

- MVP transparent ranking works without vector tables.
- Adaptive ranking remains disabled until signal/profile/feature tables are populated.
- Cross-verse isolation tests are mandatory before enabling adaptive ranking.

## 16. Risks / Open Questions

- Cross-verse contamination: high if old `verse_type` KNN/profile tables are reused.
- Global taste leakage: high if aesthetic `taste_emb` or `taste_vec` becomes a shared Discovery Loop profile.
- Aesthetic regression: high if old worker writes, old tables, or canonical seed logic are modified in place.
- Embedding job duplication: medium; new generic jobs may duplicate legacy post embeddings unless a media hash cache is added.
- Worker throughput/performance: medium; Discovery Loop media volume can exceed aesthetic feed assumptions.
- Vector dimension mismatch: medium; all current code assumes 512, but schema should store dimension/model.
- Model version mismatch: medium; `emb_model` and `emb_version` exist and should be enforced in generic rows.
- Video processing cost: high if frame extraction is attempted too early.
- Storage growth: medium/high for per-target vectors and clusters.
- Stale embeddings: medium; media edits need feature invalidation/requeue.
- Clustering drift: medium; generic clusters need expiration/versioning.
- Privacy leakage through explanations: high if explanations reveal private saves/hides or another member's behavior.
- Ranking opacity: medium; explanation chips and admin logs need source-safe reasons.
- Moderation bypass: high if vector indexing includes removed/quarantined media.
- Backfill complexity: medium; first backfill should be narrow.
- Legacy worker payload incompatibility: high if `/process` is rewritten instead of extended.
- KNN/RPC not accepting `verse_id`: confirmed current blocker.
- Old `verse_type` assumptions hiding in ranking logic: confirmed in feed, tracker, KNN, and some main feed interaction paths.
- New generic table not populated for old content: expected; ranking must degrade gracefully.
- Duplicate embeddings for same media target: expected without media hash cache.
- Incorrect negative-similarity suppression: needs tests; negative vectors can over-suppress adjacent but desirable media.

Open questions:

- Should the generic queue be a new `self_verse_target_feature_jobs` table or an `output_sink` extension of `verse_embedding_jobs`?
- Is a media hash/cache table worth adding in the first implementation or deferred until volume proves duplication?
- Which exact Discovery Loop events are Phase 4A minimum: impressions, opens, dwell, likes, comments, saves, shares, skips, hides?
- Where should video thumbnail extraction happen: composer, backend upload, or async worker?
- Should generic clusters be recomputed nightly, on threshold, or per verse after enough new features?

## 17. Final Recommendation For Blueprint Update

- Phase 4A should be expanded. It must cover instance-native signal events, viewer profiles, target stats, and suppression events.
- A Phase 4B is needed for reusable media/vector features: target feature writes, generic KNN, clustering, and ranking integration.
- Design specs remain visually valid, but adaptive wording and explanation chips must be gated by real feature availability.
- The implementation blueprint must be revised before Phase 0 if Discovery Loop is expected to make adaptive ranking claims.
- Discovery Loop should still proceed after the update. The UI and post-backed MVP can move forward, but adaptive personalization must be staged behind the generic self-verse media-feature layer.

Final architecture call:

```txt
Do not globalize taste.
Do globalize extraction, vector storage patterns, KNN primitives, and clustering math.
Keep profiles, ranking, clusters, and explanations scoped to verse_id + recipe_key.
Leave the existing aesthetic path untouched.
```
