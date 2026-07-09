# Discovery Loop Phase -1B Deep Recon Against Rough Definition

## 0. Context

- Date: 2026-07-06
- Executor: Codex
- Branch / commit: `main` / `e9d0094f`
- Scope: read-only deep recon against the rough `media_social.discovery_loop` definition in `docs/parking3.md`; no implementation, no recipe creation, no migrations.
- Files inspected:
  - `docs/parking3.md`
  - `docs/recipes/media-social/discovery-loop/draft_recipe_definition.md`
  - `docs/recipes/media-social/reports/phase_minus1a_media_social_archetype_recon.md`
  - `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
  - `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
  - `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
  - `backend-logic/verseArch/templateCompiler/compiler.cjs`
  - `backend-logic/verseArch/verseService.js`
  - `backend-logic/verseArch/verseModel.js`
  - `backend-logic/shared/sharedModels.js`
  - `backend-logic/middlewares/multer.js`
  - `backend-logic/verseArch/shared/verseContentSubstrate.js`
  - `backend-logic/verseArch/schemas/feedEventSchema.js`
  - `backend-logic/roraArch/services/verseEventService.js`
  - `backend-logic/shareArch/shareTypes.js`
  - `backend-logic/shareArch/shareService.js`
  - `backend-logic/shareArch/shareModel.js`
  - `backend-logic/verseArch/recipes/readerMetadata.js`
  - `backend-logic/verseArch/recipes/showcaseMetadata.js`
  - `backend-logic/verseArch/recipes/collectionAtlasMetadata.js`
  - `backend-logic/verseArch/promptEngine/*`
  - `backend-logic/verseArch/openHoursCadence/*`
  - `backend-logic/verseArch/hearthGA/*`
  - `backend-logic/verseArch/resources/*`
  - `backend-logic/verseArch/resourcePacks/*`
  - `backend-logic/verseArch/services/verseModerationService.js`
  - `backend-logic/verseArch/moderationRoutes.js`
  - `backend-logic/moderationArch/moderationHooks.js`
  - `rora-frontend/src/Verse.jsx`
  - `rora-frontend/src/verseNav.jsx`
  - `rora-frontend/src/blocks/blockPayload.js`
  - `rora-frontend/src/blocks/features/feedBlock.jsx`
  - `rora-frontend/src/blocks/features/aestheticDiscovery.jsx`
  - `rora-frontend/src/blocks/features/readerArchiveBlock.jsx`
  - `rora-frontend/src/blocks/features/showcaseWallBlock.jsx`
  - `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx`
  - `rora-frontend/src/commands/*`
- Files changed:
  - `docs/recipes/media-social/reports/phase_minus1b_discovery_loop_deep_recon.md`
- Tests run:
  - No product tests were run because no product code changed.
  - Documentation verification commands should confirm the required report exists and contains the required sections.

## 1. Executive Verdict

- Rough definition fit: mostly correct for MVP if Discovery Loop is positioned as a transparent media-first recipe, not a personalized algorithmic product.
- Biggest confirmed truths:
  - `media_social` is the correct archetype.
  - `discovery_loop` is the right recipe key shape.
  - `feed` is the correct default surface.
  - `discoveryLoop` is a reasonable block type name under the existing camelCase block convention.
  - `metadata.discoveryLoop` and top-level `discoveryLoop` projection match the existing recipe metadata pattern.
  - Post-backed entries on `rora_posts` are feasible.
  - `verse-post` share plus `focusPostId` is the right MVP share model.
  - `verse.library` is the correct Resource Core placement.
- Biggest mismatches:
  - The rough draft's adaptive loop language is ahead of the persistence model.
  - Existing `verse_feed_events`, `verse_feed_user_profiles`, `verse_feed_post_features`, and `verse_feed_impressions` are aesthetic/feed-intelligence tables, not an honest instance-native Discovery Loop signal substrate.
  - Existing Prompt Engine and Hearth drops do not support media prompt submissions cleanly.
  - `loopScore` should not be client-owned metadata.
  - Hide / not-interested is not durable for normal self-verse posts today.
- No-new-table MVP feasibility: yes, if the product says "Featured", "Fresh", "Prompt", "Signals", and "Discover" rather than "For You learns from you".
- Adaptive personalization feasibility: not complete on current tables. It needs new instance-aware signal/profile persistence before any per-viewer learning claim.
- Recommended plan: Plan C, hybrid. Build a no-new-table MVP contract first, then add a generic self-verse signal foundation immediately after or as a gated Phase 1A/4A before claiming adaptive ranking.
- Recommended next step: Phase -1C final recipe definition, using the final decisions in section 15.

## 2. Identity / Naming Verdict

The rough identity is correct with minor naming precision:

| Field | Verdict | Reason |
| --- | --- | --- |
| Archetype key | `media_social` | Already exists in the diversity catalog as a media-first, discovery-forward archetype. |
| Recipe key | `discovery_loop` | Matches repo recipe-key convention (`channel_hub`, `showcase_wall`, `collection_atlas`). |
| Product name | `Discovery Loop` | Already appears as roadmap copy for `media_social`. |
| Default surface | `feed` | Matches current archetype default and share destination behavior. |
| Runtime block | `discoveryLoop` | Fits frontend camelCase block convention (`readerArchive`, `showcaseWall`, `collectionAtlas`). |
| Metadata path | `metadata.discoveryLoop` | Fits existing recipe subobject pattern. |
| Projection key | `discoveryLoop` | Fits existing top-level projection pattern (`reader`, `showcase`, `collectionAtlas`). |
| Resource scope | `verse.library` | Correct product placement. At DB/API level this resolves to Resource Core `scope_type: "verse", scope_id: null`. |
| Share type | `verse-post` | Correct. No new share type for MVP. |

Later patch targets:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`

## 3. Storage / Metadata Verdict

Discovery Loop can safely use post-backed storage for MVP.

Confirmed reusable post path:

- `backend-logic/verseArch/verseController.js`
  - `POST /verses/aesthetic/posts/create`
  - `POST /verses/aesthetic/posts/update`
- `backend-logic/verseArch/verseService.js`
  - `createAestheticPost`
  - `updateAestheticPost`
  - `pickFeedV2Fields`
  - manifest-guarded recipe metadata precedents for Reader, Showcase, and Collection Atlas
- `backend-logic/shared/sharedModels.js`
  - `createVersePost`
  - `updateVersePost`
  - write-time moderation hook for `verse_post`
- `backend-logic/verseArch/shared/verseContentSubstrate.js`
  - self-verse posts are written with `rora_posts.verse_id = String(verseId)`
  - self-verse feed pool reads are instance-scoped

Confirmed media support:

- Post media upload accepts `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `video/mp4`, and `video/webm`.
- Post upload has an 8 MB per-file cap, 6-file effective limit, 32 fields, and 38 multipart parts.
- Feed V2 content families already include `image_dominant`, `text_image`, `video_long`, and `video_short`.
- Feed V2 layout families include `masonry` and `grid`; focus modes include `gallery`, `watch`, and `rail`.

The rough metadata shape should be tightened before final definition.

Final recommended MVP shape:

```js
metadata.discoveryLoop = {
  kind: "media_post",

  title: "string",
  caption: "string",

  mediaType: "image|video|gif|text_image|link|mixed|other",

  promptKey: "string|null",
  promptLabel: "string|null",
  dropKey: "string|null",
  dropLabel: "string|null",

  tags: ["string"],
  moodTags: ["string"],
  interestTags: ["string"],

  sourceType: "original|link|resource|remix|reference|other",
  sourceLabel: "string|null",
  sourceUrl: "string|null",
  credit: "string|null",

  featured: false,
  pinned: false,
  sortIndex: null,

  resourceIds: ["resource-id"],
  coverResourceId: "resource-id|null",

  capturedAt: "ISO string",
  updatedAt: "ISO string"
}
```

Recommended caps:

- `title`: 160 characters
- `caption`: 1200 characters
- `promptKey`: 80 characters, slug-normalized
- `promptLabel`: 120 characters
- `dropKey`: 80 characters, slug-normalized
- `dropLabel`: 120 characters
- `tags`: max 16, each max 40 characters
- `moodTags`: max 8, each max 40 characters
- `interestTags`: max 16, each max 40 characters
- `sourceLabel`: 160 characters
- `sourceUrl`: 2000 characters, `http`/`https` only
- `credit`: 200 characters
- `resourceIds`: max 50, unique strings
- `sortIndex`: finite number or null

Create rules:

- `kind` is forced to `media_post`.
- Either caption/title or uploaded media must exist. Media-first creation should be allowed; title should not be strictly required when media or caption exists.
- `mediaType` should be derived server-side from uploaded media and Feed V2 fields when possible. A client-provided value may be accepted only as a hint and normalized to the allowed enum.
- `featured`, `pinned`, and `sortIndex` should be owner/mod-only. Member-created posts should not be allowed to self-feature or self-pin.
- `sourceUrl` must be `http` or `https`.
- Unknown keys must be stripped.
- Same-verse resource validation should be performed before persistence.

Update merge rules:

- Partial updates preserve existing `metadata.discoveryLoop` fields when omitted, like Showcase and Collection Atlas.
- Empty strings clear optional strings.
- Empty arrays clear tag/resource arrays.
- `coverResourceId: null` clears cover resource.
- Server-owned or role-owned fields must not be overwritten by non-manager clients.

Projection safety:

- Feed projection should return top-level `post.discoveryLoop`.
- Projection should include only display metadata and resource ids.
- Projection must not include raw Resource Core storage object keys, bucket names, private/signed URLs, or resource bodies.
- Referenced resources must be fetched through Resource Core.

Share fields:

- Add a `buildDiscoveryLoopShareFields(metadata)` helper later.
- Recommended public share fields: `title`, `caption`, `promptLabel`, `dropLabel`, `sourceLabel`.
- Public share payload should still be gated by existing `verse-post` shareability and visibility.

Explicit decisions:

- `loopScore`: do not include in MVP metadata. A client-owned score would be untrustworthy. If a score is persisted later, it should be server-owned in a ranking/stat table or computed transiently.
- `promptKey` and `dropKey`: keep both. They represent different product concepts: a prompt is a creative instruction; a drop is a timed/event label. MVP can treat both as labels without a scheduler.
- `mediaType`: derive server-side when possible. Keep the metadata field only as normalized display/facet metadata.
- Comments/reactions: do not store in metadata. Use existing counters and interaction tables.
- `interestTags` and `moodTags`: keep both, but cap them. `interestTags` are ranking/facet vocabulary; `moodTags` are display/atmosphere vocabulary.
- Source fields: mirror the Collection Atlas discipline for `sourceType`, `sourceLabel`, `sourceUrl`, and `credit`.
- `resourceIds`: include for support materials and references.
- `coverResourceId`: include. It should point to Resource Core, not raw post media.

Later backend patch targets:

- New `backend-logic/verseArch/recipes/discoveryLoopMetadata.js`
- Imports and create/update guards in `backend-logic/verseArch/verseService.js`
- Feed enrichment in `backend-logic/verseArch/verseService.js`
- Share enrichment in `backend-logic/shareArch/shareService.js`

## 4. Feed / Ranking Verdict

MVP can be no-new-table, but only with transparent ranking.

Existing feed engine facts:

- `/verses/feed` already accepts `verseId`, `verseType`, `sort`, `contentFamily`, `lane`, seed parameters, and content emphasis hints.
- Self-verse post pool is instance-scoped through `fetchSelfVerseFeedPool`.
- `latest` sort is chronological.
- Non-latest sort is a score using taste/embedding similarity, recency, engagement, impression penalty, and followed-subaccount boost.
- Feed items can be enriched with recipe metadata for Reader, Showcase, and Collection Atlas.
- Existing `feedBlock.jsx` can render image/video/text-image/text-only media semantics and emits view events.

MVP lanes should be computed from `rora_posts` plus `metadata.discoveryLoop`:

1. `Featured`
   - `metadata.discoveryLoop.featured === true`
   - `metadata.discoveryLoop.pinned === true`
   - then `sortIndex`, then `created_at`

2. `Fresh`
   - newest visible posts
   - `created_at` descending

3. `Prompt`
   - posts with active or selected `promptKey` / `dropKey`
   - MVP "active" prompt can be chosen by the owner-facing block state or the latest prompt label found in visible posts

4. `Signals`
   - visible engagement counters
   - suggested score: `like_count + comment_count * 2 + save_count * 2 + share_count * 3 + log(view_count + 1)`
   - label as community signals, not algorithmic personalization

5. `Discover`
   - mixed lane using featured/fresh/signals/tag facets
   - should be non-personalized in MVP unless adaptive foundation exists

Honest lane copy:

- Use: `Discover`, `Featured`, `Fresh`, `Prompt`, `Signals`, `Tags`
- Avoid in MVP: `For You`, `Personalized`, `Learns from you`, `Adaptive`
- If product insists on "For You", label it as `For You: featured and fresh` or avoid it until adaptive foundation lands. Better recommendation: do not use `For You` in MVP.

Adaptive ranking requirements:

- durable impressions, views, dwell, open detail, like, comment, save, share
- durable skip / hide / not interested
- per-viewer interest profile keyed by verse instance and viewer identity
- post/facet aggregate stats
- moderation downranking/removal integration
- cold-start behavior
- privacy/retention policy
- rank explanations
- tests that prove one verse instance cannot contaminate another

## 5. Prompt / Drop Verdict

MVP should use metadata-only prompt/drop labels on posts.

Why not Prompt Engine for MVP:

- Prompt Engine is instance-native, but runtime-supported response shapes are `one_tap`, `word`, and `short_text`.
- `media` is an allowed future enum value in policy, not a supported runtime response.
- Prompt responses live in `verse_prompt_responses`, not `rora_posts`, so media-first feed semantics and post social actions would need bridging.

Why not Open Hours Cadence for MVP:

- Cadence schedules ritual prompts and writes cadence-linked `verse_prompts`.
- It is built for Open Hours rhythm, not media submissions.
- It adds recurrence/window semantics that Discovery Loop does not need for MVP.

Why not Hearth drops for MVP:

- Hearth drops are `note` / `link` only.
- Hearth pins target `prompt_response`, `presence_trace`, or `hearth_drop`.
- They are recipe-specific to Hearth and not a media prompt/drop system.

Recommended MVP prompt/drop model:

- Store prompt/drop labels on posts under `metadata.discoveryLoop`.
- Owner can create a prompt/drop by posting a prompt card or by assigning labels in the Discovery Loop composer.
- Member submissions are normal posts carrying `promptKey` / `promptLabel` or `dropKey` / `dropLabel`.
- No scheduler, archive, or submission-review queue in MVP.

Recommended deferred model:

- Add first-class prompt/drop persistence only when needed for:
  - recurring drops
  - open/close windows
  - prompt archive
  - submission review
  - multiple active prompts
  - prompt analytics

## 6. Social Actions Verdict

MVP social actions that are real/durable today:

- Like: `POST /verses/posts/:postId/like`
- Comment: `GET/POST /verses/posts/:postId/comments`
- View/open: `POST /verses/posts/:postId/view`
- Feed view event: `POST /verses/feed/event`
- Share: existing public share system for `verse-post`
- Save: board save path through `verse_boards` / `verse_board_items`, with `save_count` sync
- Report: `POST /verses/:id/moderation/reports`

MVP social actions that should be deferred or carefully scoped:

- Hide / not interested:
  - durable hide exists for seed assets, not normal self-verse posts.
  - MVP may use ephemeral local UI hide only, and must not claim ranking learning from it.
- Follow:
  - followed-subaccount boost exists in feed scoring, but Discovery Loop should not promise a full following feed without auditing member/follow semantics separately.
- Skip:
  - no durable self-verse post skip event foundation suitable for Discovery Loop ranking.
- Dwell:
  - feed event schema accepts `dwellMs`, but frontend generic feed currently emits simple `view`; Verse Hub dwell cross-write explicitly avoids self-verse cross-write.

Recommended MVP actions:

- open
- like
- comment
- save to board
- share
- report
- owner feature/pin
- ephemeral hide from current view only, if visually useful and labeled as local

## 7. Frontend Architecture Verdict

Recommended architecture: create a dedicated full-bleed `DiscoveryLoopBlock`.

Why not only extend generic `feedBlock`:

- Generic feed is useful but card-level.
- It does not own lanes, prompt/drop context, owner setup, media composer, resource shelf, or recipe-specific focus view.
- It currently emits generic view events and opens generic focus/watch/reader modes.
- It does not project or render `metadata.discoveryLoop`.

Why a dedicated block:

- Matches Reader, Showcase, and Collection Atlas recipe precedent.
- Can own a polished media-first surface without card chrome.
- Can render lane navigation, prompt strip, featured hero, media grid, detail viewer, setup strip, composer, and resource shelf.
- Can consume `/verses/feed` initially and later switch to a Discovery Loop ranking endpoint or signal-backed lane endpoint without changing the compiler contract.

Recommended implementation shape:

- Add block type `discoveryLoop`.
- Register `DiscoveryLoopBlock` in `rora-frontend/src/blocks/blockPayload.js`.
- Add `discoveryLoop` to `SELF_VERSE_BLEED_BLOCKS` in `rora-frontend/src/Verse.jsx`.
- Add `DISCOVERY_LOOP_RUNTIME_ACTION` in `verseNav.jsx`.
- Add `discovery_loop` to the `focusPostId` recipe bypass once the block owns detail view.
- Reuse `feedBlock` normalization logic where useful, but do not render generic feed as the final surface.

Surface posture:

- Full-bleed recipe block.
- Mobile-first one-column feed with sticky lane controls.
- Desktop layout can use a central media feed with a right prompt/signals rail, but the block should own this internally rather than relying on the archetype's generic three-region layout.
- Avoid calling the side rail "For You" until adaptive persistence exists.

## 8. Resource Core / Starter Pack Verdict

`verse.library` is enough for MVP.

Confirmed facts:

- Resource Core supports `link`, `text`, `file`, `image`, and `pdf`.
- No `video` resource type exists.
- Resource uploads use their own 12 MB limit and separate MIME policy.
- Resource placement `verse.library` resolves to `scope_type: "verse", scope_id: null`.
- Resource visibility supports `owner_only`, `members`, and `public`.
- Resource permissions gate manage/create/attach to owner/cohost/mod/admin.
- Resource moderation target exists and snapshots public-safe metadata only.
- Starter packs are code-backed official pack definitions.

Important distinction:

- Uploaded post media is separate from Resource Core media.
- Discovery Loop should use post media for posts/submissions.
- Resource Core should hold starter guides, prompt guides, media references, credits/docs, and optional supporting materials.

Starter pack recommendation:

- Add an official `discovery-loop-starter-kit` later.
- Compatible recipe keys: `["discovery_loop"]`.
- Compatible archetypes: `["media_social"]`.
- Placement: `verse.library` only.
- Item types: text/link primarily. Image/file/pdf are acceptable if a concrete asset exists, but no video resource item.
- Suggested items:
  - loop strategy note
  - first drop planner
  - visual style guide
  - community signal guide
  - safety and moderation checklist
  - algorithm transparency note

## 9. Commands / Setup Verdict

Command provider architecture is ready for Discovery Loop.

Confirmed frontend pattern:

- `commandRegistry.js` composes providers globally.
- `recipeProviderRegistry.js` maps recipe keys to provider functions.
- Reader, Showcase, and Collection Atlas providers use a recipe runtime action that `verseNav.jsx` forwards to the mounted block as a window event.
- This is the correct pattern for Discovery Loop.

Final recommended command list:

- `discovery-loop:new-media-post`
- `discovery-loop:open-discover`
- `discovery-loop:open-featured`
- `discovery-loop:open-fresh`
- `discovery-loop:open-prompts`
- `discovery-loop:feature-media`
- `discovery-loop:open-media-library`
- `discovery-loop:view-setup`
- `discovery-loop:share-loop`

Remove or defer from rough draft:

- `discovery-loop:add-prompt`
  - Defer unless the block implements a real metadata-label prompt create/edit flow.
  - If included, it should mean "create a prompt label" and be handled by the block, not Prompt Engine.
- `discovery-loop:import-starter-kit`
  - Prefer Resource Core global/resource command when possible.
  - Only expose a recipe-specific import command if it opens the exact pack preview/import flow for `discovery-loop-starter-kit`.
- `discovery-loop:share-loop`
  - Keep only if it copies/opens the verse-level share path. Per-post sharing remains a post/detail action.

Runtime bridge:

- Intent: `DISCOVERY_LOOP_RUNTIME_ACTION`
- Window event: `rora:discovery-loop-action`

Setup tasks:

- `add-loop-description`
- `add-first-media-post`
- `choose-interest-tags`
- `create-first-prompt-label`
- `feature-first-post`
- `add-first-resource`
- `share-loop`

Completion logic:

- `add-loop-description`: owner description/tagline exists or owner acknowledgement.
- `add-first-media-post`: at least one visible post with `metadata.discoveryLoop`.
- `choose-interest-tags`: post or recipe config has `interestTags`.
- `create-first-prompt-label`: at least one post has `promptKey`/`promptLabel` or `dropKey`/`dropLabel`.
- `feature-first-post`: at least one Discovery Loop post is featured or pinned.
- `add-first-resource`: Resource Core library has at least one resource or starter pack import completion exists.
- `share-loop`: owner acknowledgement.

Backend setup persistence already exists:

- `POST /verses/:id/setupTasks/:taskKey/done`
- `verse_setup_tasks`
- owner-only enforcement in `completeVerseSetupTaskHandler`

## 10. Share / Focus Verdict

Use existing `verse-post` share and `focusPostId`.

Confirmed share behavior:

- `SHARE_TYPES.VERSE_POST` already exists.
- Share destination maps to `/verse/<verseSlug>/<defaultSurface>?focusPostId=<id>`.
- Public share payload already carries `verseType`, `verseSlug`, `verseId`, `defaultSurface`, media, counts, and destination.
- Public gating remains existing shareability and visibility logic.
- Share open increments `share_count` best-effort through `increment_share_count`.

Needed later additions:

- `buildDiscoveryLoopShareFields(metadata)` in a new metadata helper.
- Import and use it in `shareService.js` beside Reader/Showcase/Collection Atlas.
- Add `discovery_loop` to the frontend focus bypass list if the block owns detail.
- Discovery Loop block should read `focusPostId`, open the media detail view, then clear or preserve the query consistent with Reader/Showcase/Atlas behavior.

No new share type is recommended for MVP.

## 11. Moderation / Safety Verdict

MVP safety can reuse existing post/resource/comment/report systems.

Confirmed coverage:

- Write-time moderation runs for `verse_post`.
- Verse post reports use `target_type: "post"` and validate post membership in the current verse.
- Resource reports use `target_type: "resource"` and validate same-verse resource plus reporter viewability.
- Comments are normal interactions and write-time moderation exists through shared moderation hooks for verse-origin comments.
- Resource Core hides removed/deleted/archived resources from non-managers.
- Feed event logging skips moderated posts before taste update.
- Owner/mod queue routes exist under `/verses/:id/moderation/reports`.

MVP requirements:

- Discovery Loop feed/detail must respect existing moderation read filtering.
- Feature/pin controls must not feature removed/quarantined/unviewable posts.
- Resource attachments must validate same verse and avoid exposing private/signed URLs in public projection.
- Public visitors must not see member/private posts or private resource data.
- Owner controls must not appear for visitors/members.

Adaptive ranking safety requirements:

- Do not rank removed/quarantined content.
- Do not use hidden/not-interested events to leak a user's private taste profile to other users.
- Define retention for raw signals.
- Define whether owner can see aggregate signal counts and at what threshold.
- Define cold-start defaults that do not over-amplify early unsafe content.
- Add rank explanations for boosted lanes.
- Add tests that moderation state suppresses ranking and profile updates.

## 12. New Systems Decision

### Option 1: No-New-Table MVP

Verdict: recommended first.

Pros:

- Fits existing recipe pattern.
- Uses `rora_posts`, Feed V2, metadata, counters, share/focus, Resource Core, setup tasks, and moderation.
- Smallest path to complete the `media_social` recipe honestly.

Cons:

- Not personalized.
- No durable hide/not-interested for posts.
- No real viewer interest profile.
- No watch-time ranker.

### Option 2: Recipe-Specific Discovery Loop Tables

Example:

- `verse_discovery_loop_events`
- `verse_discovery_loop_profiles`
- optional `verse_discovery_loop_post_stats`

Verdict: not the best first adaptive foundation.

Pros:

- Clear recipe ownership.
- Minimal conceptual surface for this one product.

Cons:

- Creates a narrow platform island.
- Future media/social recipes would need duplicate signal tables.
- Harder to unify ranking, privacy, and safety controls.

### Option 3: Generic Self-Verse Signal Foundation

Recommended adaptive path.

Minimal schema concept:

1. `self_verse_signal_events`

```sql
id uuid primary key
verse_id bigint not null
recipe_key text null
recipe_instance_id uuid null
surface text not null
target_type text not null
target_id text not null
viewer_user_id bigint not null
viewer_subaccount_id bigint null
actor_role text null
event_type text not null
event_value numeric null
dwell_ms integer null
session_id text null
metadata jsonb not null default '{}'
created_at timestamptz not null default now()
```

2. `self_verse_interest_profiles`

```sql
verse_id bigint not null
recipe_key text not null
viewer_user_id bigint not null
viewer_subaccount_id bigint null
interest_tags jsonb not null default '{}'
media_type_weights jsonb not null default '{}'
creator_affinities jsonb not null default '{}'
prompt_affinities jsonb not null default '{}'
suppression_summary jsonb not null default '{}'
updated_at timestamptz not null default now()
primary key (verse_id, recipe_key, viewer_user_id)
```

3. Optional `self_verse_target_signal_stats`

```sql
verse_id bigint not null
recipe_key text not null
target_type text not null
target_id text not null
aggregate_signals jsonb not null default '{}'
freshness_score numeric null
trend_score numeric null
safety_state text null
recomputed_at timestamptz null
primary key (verse_id, recipe_key, target_type, target_id)
```

Why generic:

- Discovery Loop is likely the first recipe to require this, but not the last.
- Instance identity and viewer identity should be platform primitives.
- A generic foundation can support future adaptive Reader, Showcase, Collection Atlas, and Main feed work without duplicating event/profile logic.

### Option 4: Extend Current Feed Events

Verdict: not recommended for Discovery Loop adaptive claims.

Why:

- Current `verse_feed_events` and `verse_feed_user_profiles` are keyed by `subaccount_id + verse_type`, not cleanly by `verse_id + recipe`.
- `verse_feed_post_features` is keyed by `post_id + verse_type`.
- `verse_feed_impressions` lacks `verse_id`.
- `applyTasteSignalFromPostInteraction` still fetches the subaccount by `userId, verseType` without `verseId`.
- `feedEventSchema` accepts only `postId`, `eventType`, `verseType`, optional `verseId`, and `dwellMs`; unknown `sessionId`, `weight`, and `meta` are stripped by validation before the handler reads them.
- Existing feed intelligence is aesthetic-vector oriented. It can inspire ranking math but should not be treated as the Discovery Loop adaptive substrate.

Final recommendation:

- MVP: no new tables.
- Adaptive v1: build a generic self-verse signal foundation, not recipe-specific tables and not an extension of current aesthetic feed tables.

## 13. Final Phase Plan Recommendation

Recommended plan: Plan C, hybrid.

Phase -1C - Final Recipe Definition

- Convert this recon into the final build definition.
- Freeze metadata caps, lane names, command list, setup tasks, and MVP copy.
- Decide whether adaptive foundation is in-scope before launch or immediately post-MVP.

Phase 0 - Preflight Audit

- Confirm live DB columns/RPC behavior for `rora_posts` metadata/feed fields.
- Confirm Resource Core tables and share routes in target environment.
- Confirm no product copy says "For You" or "personalized" for MVP.

Phase 1 - Backend Metadata / Data Contract

- Add `discoveryLoopMetadata.js`.
- Add create/update manifest guards.
- Add feed projection and share enrichment.
- Add same-verse resource validation.
- Add focused tests for normalization, projection, resource validation, and share fields.

Phase 2 - Catalog / Compiler Foundation

- Add `media_social.recipes.discovery_loop`.
- Emit `discoveryLoop` block.
- Emit command-panel recipe identity/capabilities.
- Emit setup tasks and Resource Core hints.

Phase 3 - Frontend Product Surface

- Add `DiscoveryLoopBlock`.
- Add composer, lanes, media detail, focus handling, resource shelf, role-aware controls, and mobile layout.
- Reuse feed data where possible, but do not ship generic feed as final recipe UX.

Phase 4 - Commands / Setup / Resource Pack

- Add `discoveryLoopCommands.js`.
- Add runtime action bridge.
- Add setup task sync.
- Add `discovery-loop-starter-kit`.

Phase 4A - Generic Self-Verse Signal Foundation

- Only required before launch if product insists on adaptive/personalized language.
- Otherwise schedule immediately post-MVP.
- Build generic signal/profile tables and a small service contract.

Phase 5 - Live E2E QA + Ranking Safety Hardening

- Create Discovery Loop verse.
- Add image/video media post.
- Add prompt-labelled post.
- Feature/pin media.
- Attach resources.
- Share public post and land via `focusPostId`.
- Verify reports/moderation and private visibility.
- Verify ranking copy is honest.

Phase 6 - Fresh-User UX + Visual Polish

- Empty state.
- First-post flow.
- Mobile one-column feed polish.
- Loading and offline/error states.
- Visual distinction from Showcase Wall, Collection Atlas, and generic feed.

## 14. Open Questions

Only these block the final definition:

1. Should Discovery Loop MVP allow member posting by default, or should it launch as owner-curated with owner-controlled member submission enabled later?
2. Is video upload required in MVP, or acceptable as "supported by current post upload but not heavily optimized"?
3. Should prompt/drop labels be stored only per-post, or should the manifest/recipe state carry a small owner-managed list of active labels for setup and composer defaults?
4. Is adaptive personalization a launch requirement, or can it be a post-MVP platform phase?
5. What exact public copy should replace "For You" in MVP? Recommendation: `Discover`.

## 15. Final Definition Inputs

Final identity:

- archetype: `media_social`
- recipe key: `discovery_loop`
- product name: `Discovery Loop`
- default surface: `feed`
- block type: `discoveryLoop`
- metadata path: `metadata.discoveryLoop`
- projection key: `discoveryLoop`
- resource placement: `verse.library`
- share type: `verse-post`

Final MVP promise:

- A media-first social loop with featured, fresh, prompt-led, tag-filtered, and community-signal lanes.
- Not personalized.
- Not TikTok-like.
- Not "learns from every viewer" until the generic signal foundation exists.

Final metadata decisions:

- Use `metadata.discoveryLoop`.
- Strip unknown keys.
- Reject client-owned `loopScore`.
- Keep `promptKey` and `dropKey`.
- Derive `mediaType` server-side when possible.
- Keep `tags`, `interestTags`, and `moodTags` with caps.
- Keep `sourceType`, `sourceLabel`, `sourceUrl`, and `credit`.
- Keep `resourceIds` and `coverResourceId` with same-verse validation.
- Project safe top-level `discoveryLoop`.

Final ranking decisions:

- MVP lanes: `Discover`, `Featured`, `Fresh`, `Prompt`, `Signals`, `Tags`.
- MVP sorting: transparent, counter/freshness/feature based.
- Adaptive: generic self-verse signal foundation required before "For You" or per-viewer learning claims.

Final frontend decisions:

- Dedicated full-bleed `DiscoveryLoopBlock`.
- Reuse feed fetch/normalization where useful.
- Own detail view and `focusPostId`.
- Add command provider and runtime event bridge.

Final safety decisions:

- Reuse `post` and `resource` report targets.
- Reuse write-time moderation.
- Do not persist hide/not-interested in MVP unless a signal foundation is added.
- Do not rank moderated content.
- Do not expose private resource URLs or signed URLs in feed/share projection.

Final phase decision:

- Build no-new-table MVP first unless adaptive language is non-negotiable.
- If adaptive language is non-negotiable, insert Phase 4A or Phase 1A for a generic self-verse signal foundation before public launch.
