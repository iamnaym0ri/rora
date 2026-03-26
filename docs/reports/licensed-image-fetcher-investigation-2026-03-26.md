# Rora licensed-image fetcher investigation

Audience: another AI agent preparing implementation work.

Scope: verified tracing only. This document reflects code paths inspected in the current repo snapshot. Where schema or RPC definitions are not present in-repo, that uncertainty is called out explicitly instead of inferred as fact.

## 1. Current media/storage flow

### Verified entry points

- `backend-logic/verseArch/verseController.js`
  - `GET /verses/feed` at lines 123-123
  - `GET /verses/feed/item` at lines 126-126
  - `POST /verses/feed/event` at lines 129-129
  - `POST /verses/aesthetic/posts/create` at lines 141-141
  - `POST /verses/aesthetic/posts/update` at lines 144-144
- `backend-logic/middlewares/multer.js`
  - `upload` middleware at lines 51-65
  - uses `multer.memoryStorage()`
  - allowed media types: `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `video/mp4`, `video/webm`
  - limits: `fileSize=8MB`, `files=6`, `fields=32`, `parts=38`
- `rora-frontend/src/blocks/features/overlays/postCuration.jsx`
  - builds multipart form at lines 622-658
  - sends `meta` JSON plus `media` files

### Storage/upload implementation

- `backend-logic/shared/mediaUpload.js`
  - `BUCKET = process.env.SUPABASE_MEDIA_BUCKET || "rora-media"` at line 5
  - `uploadToBucket({ file, folder = "posts" })` at lines 7-28
  - uploads via `supabaseAdmin.storage.from(BUCKET).upload(objectKey, file.buffer, { contentType, upsert: false })`
  - returns:
    - `publicUrl`
    - `objectKey`

### Media normalization path

- `backend-logic/verseArch/verseService.js`
  - `buildMediaFromMetaAndFiles(mediaMeta = [], files = [], { folder } = {})` at lines 3495-3527
  - behavior:
    1. keeps existing `mediaMeta` entries that already have a `url`
    2. uploads new files via `uploadToBucket`
    3. emits normalized media items shaped like:
       - `id`
       - `alt`
       - `kind`
       - `name`
       - `size`
       - `isCover`
       - `url`
       - `storagePath`
    4. returns `enforceSingleCover(out)`

### Post creation/update path

- `backend-logic/verseArch/verseService.js`
  - `createAestheticPost(req, res)` at lines 7742-7820
  - `updateAestheticPost(req, res)` at lines 7825-7871
  - both parse `req.body.meta`
  - both call `buildMediaFromMetaAndFiles`
  - both write the resulting `media` payload into the post write call

- `backend-logic/shared/sharedModels.js`
  - `createVersePost(...)` at lines 271-312
  - `updateVersePost(...)` at lines 314-343
  - both persist through Supabase RPCs:
    - `create_verse_post`
    - `update_verse_post`

### Where media is stored in DB

- Visible code paths indicate media is stored inside `rora_posts.media`, not as a first-class standalone asset row.
- Evidence:
  - `backend-logic/verseArch/verseModel.js`
    - `listSubAccountPosts(...)` selects `media` directly from `rora_posts` at lines 2417-2429
  - `backend-logic/scripts/migrate_uploads_to_supabase.js`
    - explicitly migrates and rewrites `rora_posts.media` at lines 271-314
    - explicitly preserves/sets `storagePath` on media JSON entries at lines 127-163

### Constraint summary

- Current traced architecture is `upload -> normalized media JSON -> rora_posts.media`.
- I did not find a standalone reusable asset/media entity in the traced code.
- Imported images can be stored in Supabase Storage without immediately creating normal posts, but there is no existing first-class DB model in the traced path for doing that cleanly.

## 2. Current embedding worker flow

### Job creation

- `backend-logic/verseArch/verseService.js`
  - `createAestheticPost` enqueues after post creation at lines 7786-7800
  - builds `captionForEmb` from caption + hashtags
  - calls `verseModel.upsertEmbeddingJob({
      postId,
      verseType,
      payload: { media, caption: captionForEmb },
      status: "pending"
    })`
  - then calls `triggerEmbedWorkerProcess({ maxJobs: 25, maxSeconds: 60, traceId })`

- `backend-logic/verseArch/verseModel.js`
  - `upsertEmbeddingJob({ postId, verseType, payload = {}, status = "pending" })` at lines 1241-1260
  - writes table `verse_embedding_jobs`
  - conflict key: `post_id,verse_type`

### Worker trigger path

- `backend-logic/verseArch/verseService.js`
  - `triggerEmbedWorkerProcess({ maxJobs = 3, maxSeconds = 25, traceId } = {})` at lines 1127-1155
  - uses:
    - `EMBED_WORKER_URL = process.env.EMBED_WORKER_URL || process.env.RORA_EMBED_WORKER_URL || ""`
    - `EMBED_WORKER_TOKEN = process.env.EMBED_WORKER_TOKEN || ""`
  - sends `POST {EMBED_WORKER_URL}/process?max_jobs=...&max_seconds=...`
  - includes bearer auth if token exists

### Worker service

- `embed-worker/rora_embed_worker.py`
  - FastAPI app
  - endpoints:
    - `POST /embed/text` at lines 322-342
    - `POST /embed/image` at lines 345-369
    - `POST /process` at lines 372-418
  - optional startup preload via `LOAD_MODEL_ON_STARTUP` at lines 198-201
  - optional polling loop via `RUN_POLLER` and `run_forever()` at lines 1042-1063

### Worker env vars

- `embed-worker/rora_embed_worker.py` lines 47-66
  - `DATABASE_URL`
  - `EMBED_MODEL`
  - `EMBED_PRETRAINED`
  - `WORKER_ID`
  - `MAX_IMAGES`
  - `GOOGLE_VISION_API_KEY`
  - `RUN_POLLER`
  - `LOAD_MODEL_ON_STARTUP`
  - `AUTH_TOKEN` or `EMBED_WORKER_TOKEN`
  - `AESTHETIC_MATCH_THRESH`
  - `AESTHETIC_TOPK`
  - `EMB_VERSION`
  - `LABEL_VERSION`

### Queue lifecycle

- `embed-worker/rora_embed_worker.py`
  - claims jobs with `CLAIM_BATCH_SQL` at lines 660-678
  - sets status to `processing`
  - increments `attempts`
  - sets `locked_at`, `locked_by`, `updated_at`
  - returns `id, post_id, verse_type, payload`

- result/failure SQL in the same file:
  - `DONE_SQL` at lines 680-686
  - `DONE_WITH_NOTE_SQL` at lines 688-694
  - `ERROR_SQL` at lines 696-702

- stale-job recovery:
  - `REAP_STALE_SQL` at lines 831-839
  - resets `processing` rows back to `pending`
  - `reap_stale_jobs()` at lines 877-898

### What the worker reads

- In the processing loop at lines 419-618, each claimed row is treated as:
  - `(job_id, post_id, verse_type, payload)`
- media extraction:
  - `normalize_media_payload(payload)` at lines 946-953
  - `extract_candidate_image_urls(media)` at lines 956-977
  - prefers cover image, then additional `kind == "image"` URLs, up to `MAX_IMAGES`
- image fetching:
  - `fetch_image(url)` at lines 980-992
  - uses `requests.get`
- embedding compute:
  - `compute_post_embeddings(payload)` at lines 995-1018 and onward

### What the worker writes

- `UPSERT_FEATURES_SQL` at lines 801-826 writes `verse_feed_post_features`:
  - `post_id`
  - `verse_type`
  - `img_emb`
  - `txt_emb`
  - `emb_model`
  - `emb_version`
  - `emb_updated_at`
  - `top_aesthetic`
  - `top_aesthetics`
  - `top_aesthetic_sim`
  - `updated_at`

- label-only updates:
  - `UPDATE_LABEL_SQL_WITH_VERSION` at lines 768-777
  - `UPDATE_LABEL_SQL` at lines 779-786

### Moderation side effects

- image safety scan is integrated into the worker:
  - `GOOGLE_VISION_API_KEY` checked at line 83
  - safety processing in `/process` loop at lines 437-512
- owner context fetch is hardcoded to posts:
  - `GET_POST_OWNER_SQL` at lines 704-709 reads `rora_posts`
- moderation state upsert is hardcoded to `subject_type = 'post'`:
  - `UPSERT_MODERATION_SUBJECT_STATE_SQL` at lines 711-754
  - `upsert_moderation_subject_state(...)` at lines 850-874

### Constraint summary

- The worker processes posts only today.
- The queue key is `post_id`.
- The moderation context lookup is `rora_posts`.
- The features sink is `verse_feed_post_features(post_id, verse_type, ...)`.
- Supporting a second entity type such as `seed_asset` is possible, but not a small config-only change. It would require queue schema changes or a sibling queue, new owner/provenance handling, new moderation subject semantics, and a non-post feature sink.

## 3. Current classification flow

### CLIP/canonical classification

- `embed-worker/rora_embed_worker.py`
  - `classify_aesthetic(...)` at lines 903-936
  - canonical lookup query `TOPK_CANON_SQL` at lines 788-799
  - query source table: `verse_aesthetics_seed`
  - only active canonical rows with non-null `seed_emb`
  - returns:
    - `top_aesthetic`
    - `top_sim`
    - `top_aesthetics`

### Threshold behavior

- default worker threshold:
  - `AESTHETIC_MATCH_THRESH = float(os.environ.get("AESTHETIC_MATCH_THRESH", "0.24"))` at line 61
- per-job override:
  - worker uses `payload.get("thresh")` at line 432
- below threshold behavior:
  - classification returns `top_aesthetic = None`
  - still keeps `top_list` and `top_sim` for debugging/emergent pool
  - verified in lines 927-931

### Node-side keyword vector fallback/seasoning

- `backend-logic/verseArch/verseService.js`
  - active aesthetic registry refresh in `refreshAestheticsIfNeeded()` at lines 198-219
  - pulls active canonicals using `verseModel.getActiveCanonicalAesthetics("aesthetics")`
  - text signal extraction in `extractTextSignals(post)` at lines 268-340
  - keyword scoring in `computeAestheticVec(post)` at lines 434-468
  - top-id selection in `topAesthetics(vec, n = 2)` at line 260

### Feature backfill in feed path

- `backend-logic/verseArch/verseService.js`
  - `getFeed` computes fallback vector + top aesthetics when missing at lines 6268-6284
  - backfills to `verse_feed_post_features` at lines 6471-6491

- `backend-logic/verseArch/verseModel.js`
  - `upsertFeedPostFeatures({ postId, verseType, aestheticVec, topAesthetics })` at lines 1117-1134

### Tables involved

- `verse_aesthetics_seed`
- `verse_feed_post_features`
- `verse_feed_user_profiles`
- `verse_feed_events`

### Constraint summary

- The math itself is reusable for non-post assets.
- The current persistence layer is not. Classification outputs are stored against `post_id`.

## 4. Current aesthetic builder flow

### Entry point and service shape

- `aestheticBuilder/discoverEmergentSeeds.js`
  - standalone Node entry point
  - script boot starts at line 567

- `aestheticBuilder/package.json`
  - `start: "node discoverEmergentSeeds.js"` at lines 11-12

### Inputs and queries

- candidates query `SQL_CANDIDATES` at lines 246-257
  - source: `public.verse_feed_post_features`
  - filters:
    - `verse_type = $1`
    - `top_aesthetic is null`
    - `img_emb is not null`
    - recent `emb_updated_at`

- nearest-neighbor query `SQL_NEIGHBORS` at lines 259-270
  - source: `public.verse_feed_post_features`

- nearest canonical query `SQL_CANON_NEAREST` at lines 272-284
  - source: `public.verse_aesthetics_seed`

- seed upsert query `SQL_UPSERT_SEED` at lines 293-332
  - sink: `public.verse_aesthetics_seed`

- run summary query `SQL_INSERT_RUN_SUMMARY` at lines 557-564
  - sink: `public.verse_aesthetic_builder_runs`

### Post-coupled enrichment assumptions

- `tryGetThumbUrl(client, postId)` at lines 359-386
  - first tries `rora_posts.media`
  - fallback tries latest `verse_embedding_jobs.payload` by `post_id`

- `tryGetCaptions(client, postIds, max = 10)` at lines 388-408
  - reads captions from `rora_posts`

- `reclassifyClusterPosts(client, postIds, newCanonicalKey)` at lines 536-554
  - updates `verse_feed_post_features`
  - keyed by `post_id`

### Important mismatch

- `computeClusterSeedVec(memberPostIds, client)` at lines 488-519
  - reads `top_aesthetics`
  - expects object-ish entries with `.aesthetic` or `.key`
- worker classification currently returns `list[str]`
  - verified in `classify_aesthetic(...)` docstring and implementation at lines 910-925
- implication:
  - string-only `top_aesthetics` rows will not contribute to builder keyword seed vector the way this code expects

### Constraint summary

- The builder assumes embedded items are posts.
- Imported assets could only participate cleanly if they either:
  - also have post-shaped identities, or
  - the builder is generalized to asset/entity references plus asset thumbnail/caption access

## 5. Current feed/content delivery flow

### Backend feed path

- `backend-logic/verseArch/verseController.js`
  - `/feed` at line 123
  - `/feed/item` at line 126
  - `/feed/event` at line 129

- `backend-logic/verseArch/verseService.js`
  - `getFeed(req, res)` at lines 6088-6527
  - `logFeedEvent(req, res)` at lines 6529-6771
  - `getFeedItem(req, res)` at lines 6888-7484

### Candidate content source

- `getFeed` loads candidate posts via:
  - `verseModel.getVersePostsForSubaccount(userId, subAcc.id)` at lines 6116-6119
- `backend-logic/verseArch/verseModel.js`
  - `getVersePostsForSubaccount(...)` at lines 360-370
  - uses RPC `all_verse_posts_with_users_and_likes`

### Moderation/filtering assumptions

- `getFeed` excludes moderated content using subject type `post` at lines 6127-6137
- `logFeedEvent` checks moderation state using subject type `post` at lines 6550-6560

### Feature/ranking assumptions

- `getFeed` reads and backfills `verse_feed_post_features`
- returns `items` as post rows plus score/reason data at lines 6508-6521
- `getFeedItem` returns:
  - `post`
  - `breakdown`
  - `related`
  - at lines 7454-7479

### Event schema

- `backend-logic/verseArch/schemas/feedEventSchema.js`
  - requires:
    - `postId`
    - `eventType`
    - `verseType`
  - lines 3-15

### Frontend expectations

- `rora-frontend/src/blocks/features/feedBlock.jsx`
  - endpoint defaults to `/verses/feed` at lines 117-121
  - view logging posts to `/verses/feed/event` at lines 348-352
  - normalized feed item shape at lines 158-179:
    - `id`
    - `verseSubaccountId`
    - `userId`
    - `postType`
    - `text`
    - `coverUrl`
    - `likeCount`
    - `commentCount`
    - `likedByMe`
    - `viewCount`
    - `author.username`
    - `score`
    - `reasons`
    - `sensitive`
  - UI renders username and post media/card surfaces at lines 514-569

- helper contract:
  - `rora-frontend/src/main/contracts/contentPacket.js`
  - packet helpers such as `getPacketPostType`, `getPacketPostText`, `getPacketMetricCounts`, `getPacketSubaccountId`, `getPacketAuthorUsername` at lines 129-176

### Additional post coupling

- Overview/profile browsing also uses posts/boards/activity:
  - `backend-logic/roraArch/services/subaccountContentService.js` lines 39-126
  - `posts` slice calls `listSubAccountPosts(...)` and then `filterPosts(...)`
- boards save `post_id`, not generic content IDs:
  - multiple `verse_board_items.post_id` usages in `backend-logic/verseArch/verseModel.js`

### Constraint summary

- Current Aesthetic Verse feed is normal-post shaped end to end.
- There is no traced first-class notion of editorial/system/reference feed items in this path.
- A second content type is possible in theory, but not without moderate changes to feed contracts, event logging, ranking inputs, moderation visibility checks, and frontend rendering.

## 6. Existing cron/service patterns

### Node cron/batch script pattern

- `backend-logic/scripts/cleanupActivityRetention.js`
  - Railway cron style header at lines 1-14
  - `dotenv.config()` at lines 16-17
  - local CLI arg parsing at lines 23-30
  - batch DB work + explicit summary + `process.exit(...)`

- `backend-logic/scripts/computeDailyStats.js`
  - simpler scheduled job style at lines 1-18
  - CLI arg parsing at lines 20-29
  - batched reconciliation/upsert logic

- `backend-logic/package.json`
  - script hooks at lines 6-16

### Separate service pattern

- builder as dedicated Node service:
  - `aestheticBuilder/discoverEmergentSeeds.js`
  - `aestheticBuilder/package.json`

- embed worker as dedicated Python service:
  - `embed-worker/rora_embed_worker.py`
  - dependencies in `embed-worker/requirements.txt`

### Best template candidates for new licensed-image fetcher

- For Railway daily job shape:
  - `backend-logic/scripts/cleanupActivityRetention.js`
- For storage upload + worker call + structured DB upsert flow:
  - `backend-logic/scripts/primeSeedEmb.js`
    - Supabase upload helper at lines 317-339
    - worker `/embed/image` call at lines 342-363
    - seed-row upsert at lines 476-504

### Constraint summary

- Repo supports both:
  - simple scheduled Node scripts inside `backend-logic/scripts`
  - dedicated service packages
- The new fetcher can match repo style either way. The least disruptive first step is a daily Node script following the existing cron pattern.

## 7. DB/schema implications

### Tables directly involved in the traced path

- `rora_posts`
- `verse_embedding_jobs`
- `verse_feed_post_features`
- `verse_aesthetics_seed`
- `verse_feed_events`
- `verse_feed_user_profiles`
- `verse_boards`
- `verse_board_items`
- `verse_aesthetic_builder_runs`

### What already supports extension

- `verse_aesthetics_seed` already holds non-user aesthetic seed concepts:
  - canonical and emergent seeds
  - seed image URL
  - seed text/tags
  - vector fields
- `primeSeedEmb.js` proves there is already a repo precedent for non-post visual material flowing into `verse_aesthetics_seed`

### What is tightly post-coupled

- `verse_embedding_jobs`
  - conflict key is `post_id,verse_type`
  - worker claim returns `post_id`
- `verse_feed_post_features`
  - keyed by `post_id,verse_type`
- `verse_feed_events`
  - event schema and writes use `post_id`
- moderation
  - worker writes `subject_type='post'`
  - feed filtering checks `post`
- boards
  - save `post_id`
- feed item/detail/contracts
  - all shaped around posts and subaccounts

### Likely new tables or extensions needed

Most probable low-chaos path:

- new asset table, likely one of:
  - `verse_seed_assets`
  - `verse_reference_assets`
  - `verse_editorial_assets`

- either:
  - extend `verse_embedding_jobs` to polymorphic shape:
    - `entity_type`
    - `entity_id`
    - maybe provenance columns
  - or create a sibling asset queue table

- either:
  - extend `verse_feed_post_features` into a generalized feature table
  - or create a sibling asset-features table for embedded non-post assets

### Important uncertainty

- Full CREATE TABLE DDL for these verse pipeline tables is not present in this repo snapshot.
- Full RPC definitions for:
  - `create_verse_post`
  - `update_verse_post`
  - `all_verse_posts_with_users_and_likes`
  are also not present here.
- RLS/index migrations are present, and column usage is strongly inferable from code, but the canonical schema source is missing from the inspected repo.

## 8. Recommended integration point for a daily licensed-image fetcher

### Recommended insertion point

Insert licensed/imported images into a dedicated non-post asset table immediately after fetch + validation + storage upload.

### Recommended entity boundary

Keep imported assets separate from user posts by default.

Reason:

- current post pipeline implies user/social ownership
- moderation normalization treats posts as user content
- feed/view/event/board/comment surfaces all assume post semantics
- using fake posts would contaminate ranking, attribution, and moderation semantics

### Recommended queue strategy

Do not force imported assets through the current `post_id`-only queue unchanged.

Prefer:

- polymorphic embedding jobs, or
- a parallel asset embedding job table with a shared worker core

### Recommended feed strategy

If feed surfacing happens later, prefer one of these:

1. editorial/reference item rendering as a distinct content type
2. explicit promotion of selected assets into a curated surfaced form

Avoid:

- silently turning imported assets into normal user posts just to satisfy the current feed path

## 9. Risks / coupling / hidden gotchas

### Hard post assumptions

- worker queue and feature writes are `post_id` keyed
- moderation owner lookup reads `rora_posts`
- feed event schema requires `postId`
- boards save only `post_id`
- read-time moderation filters use `SUBJECT_TYPES.POST`

### Moderation risks

- imported assets would currently inherit post moderation semantics, including owner/subaccount context expectations
- no traced moderation subject type exists for non-user editorial/reference assets

### Attribution/provenance gaps

- I did not find first-class fields in the traced post flow for:
  - source attribution
  - external source link
  - license metadata
  - creator metadata
  - explicit non-native/editorial labeling

### Feed contamination risks

- if imported assets are inserted as normal posts:
  - they will affect taste/event learning
  - they can appear in boards and related-post flows
  - they may be interpreted as authored user content in UI

### Worker limitations

- post-only moderation context and result sink
- image fetching assumes public URL reachability
- no generic entity resolver abstraction is present

### Builder limitations

- candidate pool is post-feature only
- thumbnail/caption lookup is post-based
- reclassification writes are post-based

### Verified code-quality gotchas discovered during tracing

- Create-schema mismatch:
  - `postCuration.jsx` sends only `meta` + `media`
  - `versePostCreateSchema.js` expects top-level `caption`, `tags`, `verseType`, etc.
  - `validate.js` safe-parses `req.body` as-is

- File-count mismatch:
  - route uses `upload.array("media", 10)`
  - multer caps `files: 6`

- Update path does not re-enqueue embeddings:
  - `updateAestheticPost(...)` updates media/caption but does not call `upsertEmbeddingJob(...)`

- Stale reaper script mismatch:
  - `backend-logic/scripts/reapStaleEmbedJobs.js` looks for status `"locked"`
  - worker uses status `"processing"`

- Builder/top-aesthetics shape mismatch:
  - builder expects object-ish entries
  - worker stores list of strings

## 10. Final recommendation before implementation

For the upcoming implementation prompt, treat licensed/open-image ingestion as a separate editorial/reference asset architecture that borrows the existing storage, embedding, and classification mechanics but does not reuse the current user-post identity model.

Most defensible direction:

1. add a dedicated imported-asset table with provenance/license/source fields
2. add polymorphic or parallel embedding job support
3. write asset embeddings/classification into a non-post feature sink
4. adapt builder inputs if imported assets should influence emergent discovery
5. only surface assets in feed through an explicit editorial content type or promotion path

That is the cleanest low-chaos path based on the current repo evidence.

## Evidence notes for downstream agent

- Confidence is high on code-path behavior because the path was traced from route -> service -> model -> worker -> feature write -> feed read.
- Confidence is lower on exact table DDL and RPC internals because those schema sources are not present in the inspected repo snapshot.
- If you need to implement next, the first follow-up investigation should be:
  - actual database schema for `verse_embedding_jobs`
  - actual database schema for `verse_feed_post_features`
  - actual RPC bodies for `create_verse_post`, `update_verse_post`, and `all_verse_posts_with_users_and_likes`
