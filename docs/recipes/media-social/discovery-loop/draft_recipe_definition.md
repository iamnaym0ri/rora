# Draft Recipe Definition: media_social.discovery_loop

Status: first draft from Phase -1A recon
Archetype: `media_social`
Recipe key: `discovery_loop`
User-facing name: `Discovery Loop`
Default surface: `feed`
Data posture: no-new-table MVP possible, adaptive ranking requires new persistence

## Product Shape

Discovery Loop is a media-first community surface where members post visual media into a fast discovery feed. Owners can define prompt/drop labels, feature or pin media, attach library resources, and explain how the feed is ordered. The MVP should be honest: it is a transparent media loop built on existing posts and counters, not a black-box personalized algorithm.

Primary job:

- turn a `media_social` verse into a polished feed-first media community

Secondary jobs:

- collect prompt/drop submissions as normal posts
- spotlight featured media
- help owners seed the community with starter guides and prompts
- make public posts shareable into and out of Rora

Non-goals for MVP:

- no standalone prompt/drop table
- no recurring prompt scheduler
- no adaptive "For You" claim
- no durable hide/not-interested signal
- no creator graph
- no new Resource Core scope
- no new share type

## Compiler Identity

Recommended compiler identity:

```js
{
  archetypeKey: "media_social",
  recipeKey: "discovery_loop",
  userFacingName: "Discovery Loop",
  defaultSurface: "feed",
  defaultFeedFamily: "image_dominant",
  defaultFeedSort: "trending",
  allowedSorts: ["trending", "latest"],
  blockType: "discoveryLoop",
  metadataPath: "metadata.discoveryLoop",
  projectionKey: "discoveryLoop"
}
```

Recommended region posture:

- Preferred: one full-bleed `discoveryLoop` block that owns feed, lanes, rail, prompt strip, detail view, setup, and transparency.
- Acceptable MVP fallback: generic `feed` plus `aestheticDiscovery`, with a short path to replace it with the full block.

Preferred manifest shape:

```js
manifest.recipe = {
  key: "discovery_loop",
  archetypeKey: "media_social",
  userFacingName: "Discovery Loop",
  version: "1",
  defaultSurface: "feed",
  metadataPath: "metadata.discoveryLoop",
  projectionKey: "discoveryLoop",
  primitiveBindings: {
    discoveryLoop: {
      contentFamily: "image_dominant",
      layoutFamily: "masonry",
      focusMode: "gallery",
      videoFocusModes: {
        video_short: "rail",
        video_long: "watch"
      },
      resourceScope: { scopeType: "verse", scopeId: null },
      facets: ["prompt", "mediaType", "tags", "featured", "pinned", "fresh"],
      features: {
        promptLabels: true,
        featuredLane: true,
        pinnedLane: true,
        freshLane: true,
        resourceShelf: true,
        publicPostShare: true,
        transparentRanking: true,
        adaptivePersonalization: false
      }
    }
  }
};
```

## Metadata Contract

Discovery Loop metadata should live under `rora_posts.metadata.discoveryLoop`.

Draft shape:

```js
metadata.discoveryLoop = {
  kind: "media_post",
  title: "Short display title",
  caption: "Optional short caption override",
  promptKey: "daily-fit",
  promptLabel: "Daily Fit Check",
  promptDescription: "Optional owner-visible prompt context",
  mediaType: "image",
  mediaRole: "submission",
  tags: ["streetwear", "blue"],
  moodTags: ["clean", "sharp"],
  interestTags: ["sneakers", "outerwear"],
  sourceType: "original",
  sourceLabel: "Shot by owner",
  sourceUrl: "https://example.com/source",
  credit: "Creator or collaborator credit",
  capturedAt: "2026-07-05T00:00:00.000Z",
  featured: false,
  pinned: false,
  sortIndex: null,
  resourceIds: [],
  coverResourceId: null
}
```

Recommended field rules:

- `kind`: enum, MVP only `media_post`; reserve `prompt_card` for later.
- `title`: optional, max 160.
- `caption`: optional, max 500, should not replace `text_content` as the canonical post caption.
- `promptKey`: optional slug, max 80.
- `promptLabel`: optional display text, max 120.
- `promptDescription`: optional owner/prompt copy, max 400.
- `mediaType`: enum `image`, `video`, `mixed`, `link`, `text`; default derived from media and Feed V2 fields.
- `mediaRole`: enum `submission`, `reference`, `announcement`, `challenge`, `feature`.
- `tags`, `moodTags`, `interestTags`: arrays of short strings, deduped and capped.
- `sourceType`: enum `original`, `repost`, `reference`, `resource`, `external`, `unknown`.
- `sourceUrl`: optional http/https only.
- `credit`: optional, max 160.
- `capturedAt`: optional ISO timestamp.
- `featured`: manager-controlled boolean.
- `pinned`: manager-controlled boolean.
- `sortIndex`: manager-controlled finite number or null.
- `resourceIds`: same-verse Resource Core ids, capped.
- `coverResourceId`: optional same-verse Resource Core id.

Security rules:

- Unknown keys are dropped.
- Client cannot be trusted to set `featured`, `pinned`, or `sortIndex` unless caller role is owner/mod.
- Resource ids must be same-verse and active.
- Public share enrichment must never expose private Resource Core URLs or signed URLs.

Feed V2 mapping:

- image post: `contentFamily: "image_dominant"`, `layoutFamily: "masonry"`, `focusMode: "gallery"`
- short video: `contentFamily: "video_short"`, `layoutFamily: "masonry"`, `focusMode: "rail"`, `videoDurationClass: "short"`
- long video: `contentFamily: "video_long"`, `layoutFamily: "grid"`, `focusMode: "watch"`, `videoDurationClass: "long"`
- mixed note/media: `contentFamily: "text_image"`, `layoutFamily: "masonry"`, `focusMode: "contextual"`

## Backend Contract

Required MVP backend modules:

- `backend-logic/verseArch/recipes/discoveryLoopMetadata.js`

Required helper exports:

```js
export const DISCOVERY_LOOP_RECIPE_KEY = "discovery_loop";
export const DISCOVERY_LOOP_ARCHETYPE_KEY = "media_social";
export const DISCOVERY_LOOP_FEED_V2 = Object.freeze({
  contentFamily: "image_dominant",
  layoutFamily: "masonry",
  focusMode: "gallery",
  compositionMode: "image_first"
});

export function normalizeDiscoveryLoopMetadata(raw, ctx) {}
export function mergeDiscoveryLoopMetadata(existing, incoming, ctx) {}
export function projectDiscoveryLoopMetadata(metadata) {}
export function buildDiscoveryLoopShareFields(metadata) {}
export async function resolveDiscoveryLoopResourceIds(input, deps) {}
```

Required service integration:

- Create path accepts `meta.discoveryLoop` only when manifest recipe key is `discovery_loop`.
- Update path merges `metadata.discoveryLoop` into existing metadata.
- Feed list enrichment attaches top-level `post.discoveryLoop`.
- Feed item enrichment attaches top-level `post.discoveryLoop`.
- Share builder uses `buildDiscoveryLoopShareFields`.
- Post create/update force or default Feed V2 semantics when `discoveryLoop` metadata exists.

No-new-route MVP:

- create: existing `/verses/aesthetic/posts/create`
- update: existing `/verses/aesthetic/posts/update`
- feed: existing `/verses/feed`
- focused item: existing `/verses/feed/item`
- view: existing `/verses/posts/:id/view`
- like: existing `/verses/posts/:id/like`
- comments: existing post comments routes
- save: existing board save path
- share: existing `verse-post`
- resources: existing `/verses/:id/resources`
- resource packs: existing `/verses/:id/resource-packs`
- moderation: existing `/verses/:id/moderation/reports`

## Frontend Contract

Required MVP frontend files:

- `rora-frontend/src/blocks/features/discoveryLoopBlock.jsx`
- `rora-frontend/src/blocks/features/discovery-loop/discoveryLoopPost.js`
- `rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopComposer.jsx`
- `rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopDetail.jsx`
- `rora-frontend/src/commands/providers/discoveryLoopCommands.js`
- optional CSS file, consistent with current recipe block pattern

Required registry updates:

- add `discoveryLoop` to `blockPayload.js`
- add `discovery_loop` to `recipeProviderRegistry.js`
- add `DISCOVERY_LOOP_RUNTIME_ACTION` to `verseNav.jsx`
- add `discovery_loop` to `focusPostId` recipe bypass if the block owns detail view
- add `discoveryLoop` to `SELF_VERSE_BLEED_BLOCKS` in `Verse.jsx`

Block responsibilities:

- fetch post-backed feed through `/verses/feed`
- normalize top-level `post.discoveryLoop`, fallback to raw `metadata.discoveryLoop`
- render pinned lane
- render featured lane
- render fresh/all lane
- render prompt filter chips
- render media type filters
- render transparent ranking note
- open in-surface detail for `focusPostId`
- host a composer for owners/members with post-media upload
- surface Resource Core library/materials
- emit setup task completion
- bridge command-panel actions via a window event

## MVP Ranking

No-new-table ranking should be transparent and simple.

Recommended MVP ordering:

1. pinned posts first, ordered by `sortIndex` then newest
2. featured posts next, ordered by newest or `sortIndex`
3. fresh posts by existing feed sort or latest
4. optional prompt filter applied client-side or via feed query when practical

Allowed signals for MVP display:

- `created_at`
- `like_count`
- `comment_count`
- `view_count`
- `save_count`
- `share_count`
- `metadata.discoveryLoop.featured`
- `metadata.discoveryLoop.pinned`
- `metadata.discoveryLoop.promptKey`
- `metadata.discoveryLoop.tags`
- Feed V2 content family

Do not call this "personalized" in MVP.

Suggested UI label:

- "Loop order uses pinned and featured posts first, then recent activity."

## Adaptive Ranking V1

Adaptive ranking should be a separate phase with new tables.

Minimum event types:

- impression
- open
- dwell
- like
- comment
- save
- share
- skip
- hide
- prompt_filter
- media_type_filter
- profile_open

Minimum event row:

```js
{
  verse_id,
  recipe_instance_id,
  post_id,
  subaccount_id,
  user_id,
  event_type,
  event_value,
  surface,
  session_id,
  metadata,
  created_at
}
```

Minimum profile row:

```js
{
  verse_id,
  recipe_instance_id,
  subaccount_id,
  interest_tags,
  media_type_weights,
  creator_affinities,
  prompt_affinities,
  hidden_post_ids,
  updated_at
}
```

Adaptive ranking should include:

- per-instance profile, not `verse_type` profile
- clear opt-out behavior if platform settings disallow personalization
- retention policy for raw events
- moderation filter before scoring
- transparent reasons on cards
- cold-start fallback to pinned/featured/fresh

## Commands

Draft command ids:

- `discovery-loop:new-media`
- `discovery-loop:open-loop`
- `discovery-loop:open-featured`
- `discovery-loop:open-fresh`
- `discovery-loop:open-prompts`
- `discovery-loop:add-prompt`
- `discovery-loop:feature-media`
- `discovery-loop:pin-media`
- `discovery-loop:open-library`
- `discovery-loop:add-resource`
- `discovery-loop:import-starter-kit`
- `discovery-loop:view-setup`
- `discovery-loop:share-loop`
- `discovery-loop:ranking-note`

Provider pattern:

- use a `DISCOVERY_LOOP_RUNTIME_ACTION` intent
- forward to the mounted block as `rora:discovery-loop-action`
- only expose commands the block handles
- keep Resource Core actions in the global resource provider where possible

## Setup Tasks

Draft first-run tasks:

```js
[
  {
    key: "add-loop-description",
    label: "Add a loop description",
    hint: "Tell members what kind of media belongs here.",
    intent: "DISCOVERY_LOOP_EDIT_DESCRIPTION"
  },
  {
    key: "create-first-prompt",
    label: "Create the first prompt",
    hint: "Name the first media drop or challenge.",
    intent: "DISCOVERY_LOOP_ADD_PROMPT"
  },
  {
    key: "post-first-media",
    label: "Post the first media item",
    hint: "Seed the loop with one public visual post.",
    intent: "DISCOVERY_LOOP_NEW_MEDIA"
  },
  {
    key: "feature-first-media",
    label: "Feature a media post",
    hint: "Pick one post that defines the loop.",
    intent: "DISCOVERY_LOOP_FEATURE_MEDIA"
  },
  {
    key: "import-starter-kit",
    label: "Import starter materials",
    hint: "Bring in prompts, safety notes, and posting guides.",
    intent: "DISCOVERY_LOOP_IMPORT_STARTER"
  },
  {
    key: "share-loop",
    label: "Share the loop",
    hint: "Copy an invite or share a public post.",
    intent: "OPEN_SHARE_SHEET"
  }
]
```

## Starter Pack

Recommended static Resource Pack:

```js
{
  slug: "discovery-loop-starter-kit",
  version: "1.0.0",
  title: "Discovery Loop Starter Kit",
  compatibleArchetypes: ["media_social"],
  compatibleRecipeKeys: ["discovery_loop"],
  placements: [{ intent: "verse.library" }]
}
```

Suggested items:

- Loop brief template
- Prompt bank template
- First media drop checklist
- Visual style guide
- Credit and rights checklist
- Community signal guide
- Moderation and safety checklist
- Ranking transparency note

All items can be `text` or `link` resources in `verse.library`. No video Resource Core type is needed for starter materials.

## Moderation And Safety

MVP moderation:

- post-backed media uses existing post moderation
- comments use existing comment moderation
- reports use existing `target_type: "post"`
- Resource Core attachments use existing `target_type: "resource"`
- public sharing respects existing public visibility gate

Additional recipe safety:

- composer should expose visibility clearly
- public file warnings should come from Resource Core when attaching/uploading resources
- ranking note should state hidden/removed content is excluded
- creator/source/credit fields should be bounded and sanitized

Future moderation if standalone prompt/drop objects are added:

- add explicit `discovery_prompt` or `discovery_drop` moderation target resolvers
- add report snapshots that do not leak private media/resource URLs

## Public Share

MVP:

- use existing share type `verse-post`
- route to `/verse/<verseSlug>/<defaultSurface>?focusPostId=<postId>`
- enrich title/description from `metadata.discoveryLoop.title`, prompt label, and caption
- never expose private resources

No new share type required unless future phases make prompts or loops shareable as standalone objects.

## Implementation Phases

Phase 0B: contract finalization

- approve metadata fields and caps
- decide no-new-table MVP vs adaptive v1
- choose full-block vs composite route fallback
- write acceptance tests list

Phase 1: backend data contract

- add `discoveryLoopMetadata.js`
- create/update manifest guard
- feed list/item projection
- share field builder
- resource id validation
- unit tests for normalization/projection/share/resource validation

Phase 2: catalog and compiler

- add `media_social.recipes.discovery_loop`
- emit `discoveryLoop` block
- emit `primitiveBindings.discoveryLoop`
- emit setup checklist and command capabilities
- preserve route contracts

Phase 3: frontend recipe surface

- add full-bleed block
- add adapter/composer/detail
- add lanes and filters
- add focusPostId behavior
- add responsive CSS

Phase 4: commands, setup, starter pack

- add command provider
- add `verseNav` bridge
- add starter pack
- wire setup task completions

Phase 4A: adaptive signal foundation, only if product requires personalization

- add event/profile tables
- add validation schema and routes
- add ranker and transparency
- add privacy/retention handling

Phase 5: live QA and safety

- create verse
- post media
- update metadata
- attach resource
- share public post
- verify focus landing
- verify moderation/reporting
- verify Main feed packet re-entry

## Acceptance Criteria For MVP

- Builder can create a `media_social.discovery_loop` verse.
- Manifest carries `recipe.key: "discovery_loop"`.
- Feed route renders a Discovery Loop surface, not generic cards in card chrome.
- Member can create a media post with `metadata.discoveryLoop`.
- Feed item includes top-level `discoveryLoop` projection.
- Featured/pinned metadata renders in lanes.
- Public post share lands on the exact verse instance with `focusPostId`.
- Resource ids cannot attach across verses.
- Removed/quarantined posts do not render in feed.
- Setup tasks persist through existing setup task endpoint.
- Command panel exposes Discovery Loop actions that actually work.
- No table migration is required for MVP.

## Biggest Known Blocker

The biggest blocker is not basic media upload or feed rendering. It is the gap between the product phrase "discovery loop" and the existing signal substrate. A transparent MVP can ship on existing tables, but algorithmic personalization needs new instance-aware event and profile storage before it should be promised.
