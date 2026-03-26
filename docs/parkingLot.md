You now have enough information. Stop investigating and implement the imported licensed-image architecture for Rora/Aesthetic Verse.

## Execution mode
- Execute directly.
- Do not ask for clarification unless a truly blocking contradiction appears.
- Minimize disruption to existing post-only architecture.
- Do not rewrite unrelated systems.
- Preserve existing backend function signatures unless a change is truly necessary.
- Use Supabase/Postgres conventions already present in the repo.
- Match the existing Railway cron/service style already used in this codebase.
- If you need a final quick sanity check, do a short live-schema confirmation first, then build immediately.

## Product goal

Build a new daily Railway service that:
1. fetches licensed/open images from approved sources
2. stores them as imported/editorial seed assets with provenance + license metadata
3. enqueues them for embedding/classification
4. lets the existing Python embedding worker process them through a parallel asset queue path
5. stores asset vectors/classification in a parallel asset-features table
6. lets the aesthetic builder consume those processed imported assets in addition to normal posts
7. allows selected processed assets to be shown in Aesthetic Verse as curated/editorial content from Rora
8. does all of the above without corrupting or overloading the existing normal-post architecture

## Verified DB truths you must respect

These were verified against the live DB and must guide the implementation:
- `verse_embedding_jobs` is post-only
- `verse_feed_post_features` is post-only
- `top_aesthetics` is stored as `text[]`
- there is no existing imported/editorial asset table
- the clean path is a parallel imported-asset architecture, not jamming licensed assets into post-only tables

Do not fight those constraints. Build around them.

## Sources to implement now

Implement source adapters for:
- Openverse
- Pexels

Do NOT implement Unsplash in this pass.

## Licensing/storage rule

Do not blindly mirror third-party binaries into local storage by default.

Implement source-aware storage behavior:
- default: store metadata + source URLs + thumbnail URLs + attribution/license fields in DB
- allow optional binary mirroring only when the adapter explicitly marks the source as permitted for storage
- if not mirrored, the worker must still be able to fetch/process the image from the permitted remote URL
- all imported assets must preserve source provenance and creator/license metadata

## Architecture to build

### 1. New DB tables / migrations

Create a migration set for the following new tables.

#### A. `verse_seed_assets`
Purpose: canonical storage for imported/editorial/reference assets before any feed promotion.

Include fields along these lines, matching repo style and existing DB conventions:
- `id` uuid primary key
- `verse_type` text not null default 'aesthetics'
- `source_platform` text not null
- `source_asset_id` text not null
- `source_url` text
- `source_page_url` text
- `creator_name` text
- `creator_url` text
- `license_type` text
- `license_url` text
- `attribution_text` text
- `can_store_binary` boolean not null default false
- `hotlink_only` boolean not null default false
- `storage_object_key` text null
- `image_url` text not null
- `thumb_url` text null
- `width` integer null
- `height` integer null
- `caption_raw` text null
- `tags_raw` text[] or jsonb depending repo conventions, but prefer a simple, queryable shape
- `source_payload` jsonb null
- `status` text not null default 'discovered'
- `dedupe_hash` text null
- `feed_eligible` boolean not null default false
- `curated_label` text not null default 'Curated by Rora'
- `moderation_status` text not null default 'approved'
- `processed_at` timestamptz null
- `published_at` timestamptz null
- `created_at` timestamptz not null default now()
- `updated_at` timestamptz not null default now()

Add:
- unique constraint on (`source_platform`, `source_asset_id`)
- useful indexes on `verse_type`, `status`, `feed_eligible`, `created_at`
- updated_at trigger if the repo already has a standard pattern for that

#### B. `verse_seed_asset_features`
Purpose: processed vectors/classification for imported assets.

Schema should mirror the live shape of `verse_feed_post_features` where sensible, but remain asset-specific.

Include:
- `asset_id` uuid primary key references `verse_seed_assets(id)` on delete cascade
- vector columns matching the same embedding dimensionality/model conventions used for posts
- `emb_model` text
- `emb_version` text
- `img_emb` vector(...)
- `txt_emb` vector(...) if used in current worker
- `kw_vec` jsonb or the same type used by post features
- `top_aesthetic` text null
- `top_aesthetics` text[] null
- `top_aesthetic_sim` double precision null
- any additional classification/debug fields the current worker writes for posts if they are relevant
- `created_at`, `updated_at`

Add indexes useful for joins/classification lookups as appropriate.

#### C. `verse_seed_embedding_jobs`
Purpose: parallel job queue for imported assets so the existing post-only queue remains clean.

Include fields mirroring live job patterns where sensible:
- `id` uuid primary key
- `asset_id` uuid not null references `verse_seed_assets(id)` on delete cascade
- `status` text not null default 'pending'
- `priority` integer not null default 100
- `attempt_count` integer not null default 0
- `last_error` text null
- `claimed_by` text null
- `claimed_at` timestamptz null
- `available_at` timestamptz not null default now()
- `created_at` timestamptz not null default now()
- `updated_at` timestamptz not null default now()

Add:
- indexes to support claiming pending jobs efficiently
- one active-job-per-asset guard if appropriate
- the same stale-claim/retry semantics already used conceptually in the worker, but in this parallel table

#### D. `verse_seed_asset_events`
Purpose: collect user interactions on curated/editorial seed assets so they can contribute to taste learning.

Keep this lean. Include:
- `id` uuid primary key
- `verse_type` text not null default 'aesthetics'
- `asset_id` uuid not null references `verse_seed_assets(id)` on delete cascade
- `subaccount_id` uuid or the same user/subaccount identifier pattern already used by verse interaction tables
- `event_type` text not null
- `event_value` double precision null
- `metadata` jsonb null
- `created_at` timestamptz not null default now()

Support at least these event types:
- view
- open
- like
- save
- hide
- dismiss

Index by `(asset_id)`, `(subaccount_id)`, `(event_type)`, `(created_at)` and whatever is consistent with the repo.

### 2. New fetcher service

Build a new daily Railway-friendly Node service/script in the same style as the repo’s existing cron/services.

Suggested name:
- `licensedAssetFetcher`
or a similar repo-consistent name.

Responsibilities:
- fetch from Openverse and Pexels
- normalize source payloads into a common internal asset shape
- map source metadata into `verse_seed_assets`
- compute/store a dedupe hash where practical
- upsert or insert only new assets
- enqueue rows in `verse_seed_embedding_jobs` for newly inserted assets
- mark any source/adapter failures cleanly in logs without crashing the whole run
- keep logs structured and consistent with repo logging style

Use env-driven config, for example:
- `LICENSED_FETCH_ENABLED`
- `FETCH_VERSE_TYPE`
- `FETCH_MAX_PER_RUN`
- `FETCH_SOURCE_OPENVERSE_ENABLED`
- `FETCH_SOURCE_PEXELS_ENABLED`
- `PEXELS_API_KEY`
- `OPENVERSE_BASE_URL`
- `FETCH_QUERY_SEEDS_JSON` (array of aesthetic query seeds / keywords)
- `FETCH_DEFAULT_FEED_ELIGIBLE`
- `FETCH_MIRROR_BINARIES_DEFAULT` (default false)
- `FETCH_LOG_LEVEL`

Seed-query behavior:
- drive imports from a configurable list of aesthetic-oriented query seeds
- keep the source adapters isolated so adding more later is easy
- do not hardcode junk everywhere

### 3. Worker changes

Update the existing Python embedding worker so it can process the new asset queue in addition to the existing post queue, but do so with minimal risk.

Requirements:
- do NOT break the current post queue path
- add a parallel claim/process path for `verse_seed_embedding_jobs`
- reuse current embedding + classification helpers as much as possible
- fetch binary from:
  - mirrored storage if `storage_object_key` exists
  - otherwise the remote image URL permitted for that asset
- write results into `verse_seed_asset_features`
- update `verse_seed_assets.status`, `processed_at`
- mark seed jobs done/failed/retryable consistently

Important:
- keep the post path intact
- do not mutate `verse_embedding_jobs` schema
- do not write imported assets into `verse_feed_post_features`
- do not fake `post_id` values for imported assets

### 4. Builder integration

Extend the aesthetic builder so it can use processed imported assets as additional source material.

Do this cleanly.

Preferred approach:
- create a normalized union/view or builder-source query layer that combines:
  - normal post features
  - seed asset features
- builder should be able to include imported assets when configured
- keep a flag/config so this can be turned on/off if needed
- do not assume every builder source row is a user post

Make sure:
- canonical classification compatibility remains intact
- emergent cluster discovery can use imported assets where helpful
- current builder assumptions that depend on post ids are either normalized or isolated

If the builder truly requires a normalized source abstraction, create one.

### 5. Feed surfacing for curated assets

Implement the first pass of curated/editorial asset surfacing in Aesthetic Verse.

Important design rule:
- do NOT convert imported assets into normal posts by default
- do NOT force them through the normal post creation path

Instead:
- extend the backend feed assembly/service layer to optionally blend in `feed_eligible` seed assets for Aesthetic Verse
- keep the existing post RPC/feed path as intact as possible
- if the feed DB function is too post-only, fetch curated assets in parallel at the service layer and merge there
- normalize curated assets into a feed item shape that the frontend can render

Each curated item should include fields such as:
- `contentOrigin: 'editorial_seed'`
- `seedAssetId`
- `curatedLabel`
- source/attribution fields needed for display
- enough media/card data for frontend rendering

Do not attempt full social parity with comments/remix/share unless those are trivial.
But do support:
- display
- open
- like
- save
- hide/dismiss
through the new `verse_seed_asset_events` path

### 6. Frontend rendering changes

Update the Aesthetic Verse feed/UI so curated items can render cleanly.

Requirements:
- support a distinct visual treatment/badge such as `Curated by Rora`
- do not mislabel curated assets as if they were normal user-authored posts
- preserve source attribution where needed
- support basic interactions that map into the new seed-asset event path
- avoid breaking existing normal post rendering

Keep the UI changes minimal and consistent with the current style.
No big redesign needed.

### 7. Taste-learning integration

Imported curated assets should contribute to user preference modeling.

Implement a light integration path so seed asset events can later be consumed similarly to post/feed events.

At minimum:
- make the new event records queryable and structured
- ensure they can be read by future or existing taste/profile logic
- if there is already a good place to bridge these signals into the current taste-learning flow, do it carefully
- if not, leave a clean adapter function or TODO hook in the correct place with comments explaining the intended path

Do not recklessly jam seed-asset events into post-only event tables.

### 8. Safety / provenance / trust rules

Maintain these invariants:
- imported assets retain source metadata
- imported assets are clearly distinguishable from user-authored posts
- imported assets are not silently inserted as fake native user content
- imported assets can be promoted to feed eligibility only after processing
- source adapter logic remains auditable

### 9. Deliverables

Implement all required code, migrations, and wiring for:
- new DB tables
- fetcher service
- worker support
- builder integration
- backend feed blending for curated assets
- frontend rendering support for curated items
- new event path for curated-item interactions
- env/config updates
- concise inline comments where the architecture needs explanation

Also provide:
- a short implementation summary
- exact files changed
- any one-time migration/run order notes
- any env vars that must be set
- any caveats that remain

### 10. Constraints / style

- Keep changes as surgical as possible
- Respect the existing architecture
- Do not rewrite working systems for fun
- Use existing logger/service patterns
- If backend HTTP handlers are touched, match the existing `(req, res)` style
- Prefer additive architecture over invasive mutation
- Preserve existing post-only flows
- Do not modify unrelated backend functions unless truly necessary

## Build order

Use this order:

1. create migrations / tables
2. implement fetcher service and source adapters
3. implement seed queue support in worker
4. implement seed feature writes
5. integrate builder
6. add backend feed blending for curated assets
7. add frontend rendering and event hooks
8. run a quick repo-level validation / smoke check
9. summarize changes

## Final instruction

Execute the implementation now.
Do not return another investigation report.
Build the architecture.