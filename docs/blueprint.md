# Discovery Loop Implementation Blueprint

> Companion to `designSpecs.html`. That file is the authoritative **look**; this file is the authoritative **behaviour + build plan**. Where they disagree, the design spec wins on visuals and this blueprint wins on contracts. Where either disagrees with current repo source, **repo source wins** — Phase 0 exists to prove it.

---

## 0. Blueprint Context

- **Recipe:** `media_social.discovery_loop` (product name **Discovery Loop**)
- **Archetype:** `media_social`
- **Date:** 2026-07-06
- **Author:** Claude Design
- **Source reports:**
  - `docs/recipes/media-social/reports/phase_minus1a_media_social_archetype_recon.md`
  - `docs/recipes/media-social/reports/phase_minus1b_discovery_loop_deep_recon.md`
  - Reader / Showcase Wall / Collection Atlas design specs + blueprints (process + runtime precedent)
- **Repo commit inspected (by recon):** `main` @ `e9d0094f`
- **Deliverable purpose:** the durable source packet future phases (Codex + Claude Code) execute from. **Design + blueprint only — no product source, no migrations, no catalog/compiler/runtime edits in this task.**

**Authority order:** (1) current repo code → (2) Phase −1B deep recon → (3) Phase −1A archetype recon → (4) the Discovery Loop definition → (5) Reader/Showcase/Collection Atlas precedent → (6) older planning notes. **If source and planning conflict, source wins.**

**Source truths this blueprint was verified against (spot-checked live):**
- `diversityCatalog.cjs` — `media_social` exists as an archetype (`defaultSurface: feed`, `defaultFeedFamily: image_dominant`, `feedRouteMode: media`, `discovery_rail: true`) with **no `recipes` block** → Discovery Loop does not exist yet.
- `collectionAtlasMetadata.js` — confirms the exact metadata-helper pattern (normalize / merge / resolve-resource-ids / project / share-fields / manifest-guard / frozen Feed V2 constant) this recipe must mirror.
- `feedEventSchema.js` — accepts only `postId`, `eventType`, `verseType`, optional `verseId`, `dwellMs`; **`sessionId` / `weight` / `meta` are stripped** by Zod. This is the load-bearing reason adaptive personalisation needs new persistence.

---

## 1. Executive Summary

- **What Discovery Loop is:** the first `media_social` recipe — an adaptive, media-first social **loop** where a verse fills with its own posts/videos/prompts/drops and each member's feed adapts *inside that one verse* from that verse's own signals. The loop is *post → signal → rank → surface → respond → post again.*
- **MVP storage stance:** post-backed. Every loop post is a `rora_posts` row carrying `metadata.discoveryLoop`; supporting materials are Resource Core `verse.library` items referenced by ID. Post media (image/video) is uploaded through the existing post-media path, **separate** from Resource Core.
- **New tables/scopes (MVP):** **none.** No `discovery_loop_*` tables, no new Resource Core scope, no new share type.
- **The honesty rule (non-negotiable):** MVP ranking is **transparent**, not adaptive. Lanes are `Discover · Featured · Fresh · Prompt · Signals · Tags`. **No** `For You`, `Personalized`, `Adaptive`, or `Learns from you` copy until the signal foundation ships. `loopScore` is **never** client-owned.
- **Runtime block:** `discoveryLoop` (full-bleed, no card chrome).
- **Default route:** `/feed` (default surface `feed`, surface label “Discover”).
- **Adaptive v1 (separate, gated):** a **generic** `self_verse_*` signal foundation (events + interest profiles + optional target stats), keyed by `verse_id` + recipe + viewer — **not** recipe-specific tables, **not** an extension of the aesthetic `verse_feed_*` stack.
- **Biggest risks:** metadata loss on update; `focusPostId` falling into generic post focus; the surface shipping as the generic media feed unchanged; a fake/implied "For You"; private-resource leakage; `mediaType` trusted from the client; feature/pin applied to moderated posts.

---

## 2. Product Definition

- **Promise:** a living media world that learns from itself — and shows its work. Posts are **media with visible provenance and visible ranking**, not black-box feed items. The loop stays honest with likes/comments hidden: lanes, prompts, tags, and signal readouts still explain it.
- **Users:** visual communities (photo/video/art/food/fashion/music), creators running timed drops to an audience, trend-led public media societies, hobby collectives that post around weekly prompts.
- **Core objects:**
  - **Media Post** (primary) — `rora_posts` row + `metadata.discoveryLoop` + uploaded media (+ optional resource IDs).
  - **Prompt / Drop** (secondary) — metadata **labels** on posts (`promptKey`/`promptLabel`, `dropKey`/`dropLabel`). No scheduler, no submission queue in MVP.
  - **Lane** — a derived, transparent view over the post pool (never stored).
  - **Tag** — lightweight metadata strings (`tags` display, `interestTags` ranking facet, `moodTags` atmosphere).
  - **Signal** — visible community engagement (like/comment/save/share/view) surfaced as an honest readout.
  - **Resource** — Resource Core (`verse.library`), referenced by ID only.
- **Distinctiveness (the visual world):** a dark, screen-lit **Signal Room**. Media plays big and edge-to-edge while chrome recedes. You move on a broadcast **tuner** (six lanes, each its own hue) rather than tabs (Reader), a left spine (Showcase), or a legend map (Atlas). Every tile carries a phosphor **signal readout** — the anti-black-box atom — and a right-rail **“How this loop ranks”** card makes the spine permanently visible. Signatures: signal **aqua** (ranking/adaptive), amber **Featured** (owner-chosen), hot **pulse** coral (Fresh/live). Archivo runs the kinetic voice; Space Mono stamps every readout/timecode/count.
- **Non-goals:** generic feed with new colours; Showcase Wall with reactions; Collection Atlas without sources; Reader with media cards; Pinterest board; file library; static gallery; **fake TikTok clone**; **fake “For You” that doesn’t adapt**; a chronological feed mislabelled as intelligence. Also deferred: recurring drop scheduler, submission-review queue, durable per-post hide/not-interested, per-viewer interest profile, watch-time ranker, creator-graph affinities, standalone prompt objects/share.

**The distinctiveness test:** strip the media off every tile. If the lanes, the honest signal readouts, the prompt/drop labels, the tags, and the transparent ranking still read as a navigable self-learning media loop → it is Discovery Loop. If it collapses into a grid of images with hidden ranking → it failed (it's a feed, or a fake "For You").

---

## 3. Final Data Contract

### `metadata.discoveryLoop`

```js
metadata.discoveryLoop = {
  kind: "media_post",          // required constant
  title: "string",            // optional (media/caption may stand alone)
  caption: "string",          // optional body caption
  mediaType: "image|video|gif|text_image|link|mixed|other", // DERIVED server-side; client value is a hint only
  promptKey:  "string | null", // slug-safe label key (not a scheduler)
  promptLabel:"string | null",
  dropKey:    "string | null",
  dropLabel:  "string | null",
  tags:         ["string"],    // display facets
  moodTags:     ["string"],    // atmosphere
  interestTags: ["string"],    // ranking / follow facet
  sourceType: "original|link|resource|remix|reference|other",
  sourceLabel:"string | null",
  sourceUrl:  "string | null", // http/https only
  credit:     "string | null",
  featured: false,             // owner/mod only — anchors Featured lane
  pinned:   false,             // owner/mod only — priority
  sortIndex: null,             // finite number or null
  resourceIds: ["resource-id"],// Resource Core (verse.library), IDs only
  coverResourceId: "resource-id | null",
  capturedAt: "ISO string",
  updatedAt:  "ISO string"
  //  NO loopScore — ranking is never client-owned.
}
```

### Limits / normalization

| Field | Rule |
| --- | --- |
| `kind` | Constant `"media_post"`. |
| `title` | Optional; trim; max **160**; inherited on update. |
| `caption` | Optional; max **1200**. |
| `mediaType` | **Derived server-side** from uploaded media + Feed V2 fields; client value accepted only as a hint and normalized to the enum; unknown → `"other"`. |
| `promptKey` / `dropKey` | Slug-safe; max **80**; derive from label if omitted; `null` when absent. |
| `promptLabel` / `dropLabel` | Optional; max **120**. |
| `tags` | Trim, drop blanks, dedupe case-insensitively; max **16**; max **40** chars each. |
| `moodTags` | Same rules; max **8**. |
| `interestTags` | Same rules; max **16**. |
| `sourceType` | Enum above; default `"original"`; unknown → `"other"`. |
| `sourceLabel` | Optional; max **160**. |
| `sourceUrl` | Optional; max **2000**; `http`/`https` only; **invalid → 400** (user-visible field). |
| `credit` | Optional; max **200**. |
| `featured` / `pinned` | Boolean, coerced; **owner/mod only** (see create rules). |
| `sortIndex` | Finite number or `null`. |
| `resourceIds` | Unique; max **50**; same-verse validated; **fail closed** on lookup error. |
| `coverResourceId` | Optional; same-verse validated; stored as ID only; points at Resource Core, **not** raw post media. |
| `capturedAt` | ISO; default now on create; preserved on update unless explicitly changed. |
| `updatedAt` | Server-owned; set on every write. |

**Rejected / deferred fields:** `loopScore` (client-owned score is untrustworthy — ranking is server/transient or in the stat table later); raw reaction/comment payloads (use existing counters + interaction tables); any scheduler/window fields (drops are labels in MVP).

### Content requirement

- **Create:** at least one of *uploaded media* OR *caption* must exist. Media-first creation is allowed; `title` is **not** strictly required when media or caption exists. The composer sends `caption` (and media); no metadata-only empty post.
- `featured` / `pinned` / `sortIndex` are **owner/mod only** — a member-created post can never self-feature or self-pin (enforced server-side against the caller role, not trusted from the client).

### Invalid cases

- Malformed `sourceUrl` → 400.
- `resourceIds` containing a foreign-verse / missing / archived resource → reject (fail closed), do not silently drop.
- A member payload setting `featured`/`pinned` → strip to `false` (or 403 the field), never persist.
- Unknown metadata keys → structurally stripped (not an error).

### Projection

- Top-level `item.discoveryLoop` on feed **list and item**, plus `item.metadata` and `item.visibility`.
- Projection returns **display metadata + resource IDs only** — never signed URLs, storage keys, bucket names, or private resource bodies.
- Block read order: `item.discoveryLoop` → `item.metadata?.discoveryLoop` → generic post fields (degraded fallback only).

### Feed V2

```js
DISCOVERY_LOOP_FEED_V2 = Object.freeze({
  contentFamily: "image_dominant",  // media-first (contrast Atlas text_image)
  layoutFamily:  "masonry",
  focusMode:     "gallery"           // detail owns focusPostId; watch mode for video
})
```

Rationale: Discovery Loop **is** media-first (unlike Atlas), but must still carry `video_long`/`video_short`/`text_image` posts. Force `image_dominant` as the family; the tile renders per-post `mediaType`. **Key casing matters:** create/update (`createVersePost`/`updateVersePost`) and `pickFeedV2Fields` consume **camelCase** (`contentFamily`/`layoutFamily`/`focusMode`); a snake_case constant silently no-ops (Reader/Showcase/Atlas precedent).

### Create / update behavior

- **Create:** accept `meta.discoveryLoop` **only** when the server-side manifest confirms `manifest.recipe.key === "discovery_loop"`. Validate metadata, force `DISCOVERY_LOOP_FEED_V2`, **derive `mediaType`** from uploaded media, validate same-verse `resourceIds`, strip role-owned fields for non-managers, persist under the post's `metadata`, preserve aesthetic sibling metadata.
- **Update:** merge new `metadata.discoveryLoop` into existing metadata; inherit omitted fields; preserve `capturedAt`, `resourceIds`, media, and role-owned flags on metadata-only edits; preserve metadata siblings; re-force Feed V2 fields. (Reader/Showcase/Atlas proved the default update path rebuilds metadata from aesthetic keys only and would otherwise **drop** `discoveryLoop` — this merge path is mandatory.)

---

## 4. Feed / Ranking Strategy — The Signal Spine

**MVP is no-new-table, and only ships with transparent ranking.** Existing `/verses/feed` accepts `verseId`, `verseType`, `sort`, `contentFamily`, `lane`, seed params, emphasis hints; the self-verse pool is instance-scoped via `fetchSelfVerseFeedPool`; `latest` sort is chronological; non-latest is a taste/embedding/recency/engagement score. Lanes are **computed from `rora_posts` + `metadata.discoveryLoop`**, client-side where cheap, endpoint-backed where needed later.

| Lane | Order | Honest label / readout |
| --- | --- | --- |
| **Discover** | featured/pinned first, then top visible signals; non-personalised | mixed; per-tile readout of its own reason |
| **Featured** | `featured===true` or `pinned===true`, then `sortIndex`, then `created_at` | `FEATURED` / `PINNED` (amber) |
| **Fresh** | `created_at` descending only | `FRESH · <age>` (pulse) |
| **Prompt** | posts with the active `promptKey`/`dropKey` | `<promptLabel>` (members) |
| **Signals** | `like + comment·2 + save·2 + share·3 + log(view+1)` | `<n> SIGNALS` (aqua) |
| **Tags** | filter by chosen `interestTags`/`tags`, then recency | `#<tag>` (slate) |

**Honesty guardrails:**
- Copy vocabulary: `Discover`, `Featured`, `Fresh`, `Prompt`, `Signals`, `Tags`. **Never** `For You`, `Personalized`, `Adaptive`, `Learns from you`.
- Every tile renders a signal readout stating its reason; a permanent right-rail **“How this loop ranks”** card lists the factors (freshness, featured/pinned, community signals, your tag filters) with the honest line *“does not secretly profile you.”*
- The active prompt in MVP is chosen by owner-facing block state or the latest prompt label present in visible posts — no scheduler.

**Adaptive ranking requires (deferred to §12 Option 3):** durable impressions/views/dwell/open/like/comment/save/share **and** skip/hide/not-interested; per-viewer interest profile keyed by verse instance + viewer; post/facet aggregate stats; moderation downranking; cold-start; retention/privacy policy; rank explanations; and tests proving one verse instance cannot contaminate another.

---

## 5. Prompt / Drop Strategy

MVP stores prompt/drop **labels on posts** under `metadata.discoveryLoop` — no first-class prompt object.

- **Not Prompt Engine:** runtime response shapes are `one_tap`/`word`/`short_text`; `media` is a future enum only, and responses live in `verse_prompt_responses`, not `rora_posts` — so media-feed semantics + post social actions would need bridging.
- **Not Open Hours Cadence:** it schedules ritual prompts with recurrence/window semantics Discovery Loop doesn’t need for MVP.
- **Not Hearth drops:** `note`/`link` only, Hearth-specific targets.
- **MVP model:** owner creates a prompt/drop by posting a prompt card or assigning labels in the composer; member submissions are normal posts carrying `promptKey`/`promptLabel` (or `dropKey`/`dropLabel`). `promptKey` = creative instruction; `dropKey` = timed/event label — **both kept**, both label-only in MVP.
- **Deferred:** first-class prompt/drop persistence for recurring drops, open/close windows, prompt archive, submission review, multiple active prompts, prompt analytics.

---

## 6. Social Actions Strategy

**Durable/real today (use as-is):** like (`POST /verses/posts/:id/like`), comment (`GET/POST …/comments`), view/open (`POST …/view`), feed view event (`POST /verses/feed/event`), share (`verse-post`), save (board save → `save_count` sync), report (`POST /verses/:id/moderation/reports`).

**Deferred / carefully scoped (must not be claimed as ranking learning in MVP):**
- **Hide / not-interested** — durable hide exists only for seed assets, not normal self-verse posts. MVP may offer **ephemeral local UI hide only**, explicitly labelled local; it does **not** feed ranking.
- **Follow** — a followed-subaccount boost exists in scoring, but Discovery Loop must not promise a following feed without a separate audit.
- **Skip / dwell** — `feedEventSchema` accepts `dwellMs`, but the generic feed emits simple `view`, and self-verse dwell cross-write is intentionally avoided. No dwell ranker in MVP.

**MVP action set:** open · like · comment · save-to-board · share · report · owner feature/pin · ephemeral local hide (optional, labelled).

---

## 7. Frontend Architecture

- **`discoveryLoop` block:** register in `rora-frontend/src/blocks/blockPayload.js`; add to `SELF_VERSE_BLEED_BLOCKS` in `rora-frontend/src/Verse.jsx`; full-bleed, no card chrome. Class root `.dl`. Do **not** ship the generic `feedBlock` as the final surface (reuse its media/video/text-image **normalization** only).
- **Adapter:** `discoveryLoopPost.js` (pure) — Feed V2 post → media post; prefer projection, then raw metadata, then post fields. Mirrors `readerWork.js` / `showcaseWork.js` / `collectionAtlasEntry.js`.
- **Views:** `loop` (home) · `detail` (media focus) · `compose` · `setup`. Selected via the top **tuner** (desktop) / bottom tab bar (phone).
- **Components (design-spec class contract):**
  - `ChannelRail` → `.dl-rail .dl-chan` (identity, live pulse, stats, owner new-post + `.dl-setup`)
  - `Tuner` → `.dl-tuner .dl-lane` (six lanes, per-lane `--lanec`) + `LaneBlurb` → `.dl-laneblurb`
  - `Mosaic` → `.dl-mosaic` (CSS columns masonry)
  - `SignalTile` → `.dl-tile` (`.feat`, `.textfirst`), `MediaWell` → `.well .dl-play .dl-time`, badges `.dl-badge .dl-featmark`, `SignalFooter` → `.dl-sigbar` (readout + visible counts)
  - `PromptBanner` → `.dl-prompt`
  - `SignalRail` → `.dl-signalrail` with `.dl-ranks` (“How this loop ranks” — the visible spine), `.dl-tagcloud`, `.dl-railprompt`, live members
  - `MediaDetail` → `.dl-detail .stage .panel` (replaces social post focus; owns `focusPostId`) + `.dl-shelf .dl-res`
  - `Composer` → `.dl-compose .dl-drop .dl-field` (progressive disclosure; owner-only feature toggle)
  - `SetupStrip` → `.dl-setup .dl-task` · empties `.dl-empty` · skeleton `.dl-skel`
  - Mobile: `.dl-topbar`, `.dl-tabbar`, `.dl-fab`
- **State model:** `{ lane, view, screen, activePost, tagFilter, setup }` in the block; posts/resources/recipeState fetched once and filtered client-side. `focusPostId` **captured at mount** (before parent route cleanup — the fix Showcase needed) → sets `screen:'detail'`, opens the media detail once posts load, falls back safely to loop home if the id is invalid/inaccessible.
- **API calls:** `GET /verses/feed` (posts) · `GET /verses/feed/item` (detail) · `GET /verses/:id/resources?scope_type=verse` (library) · `POST posts/create|update` (composer) · `GET /verses/:id/recipeState` (setup) · `POST setupTasks/:key/done` · `POST /verses/feed/event` (view) · share (verse-post). No new endpoints for MVP.
- **Role behavior:** owner sees setup + new/edit/feature/pin/manage + visibility tags + all content; member sees public+member posts, allowed resources, detail + safe share, no owner chrome, no feature/pin; visitor sees public only, public resources only, no setup/edit, no private titles/gaps.
- **Mobile behavior (first-class):** sticky tuner, one-column mosaic, compose FAB, bottom tab bar (Discover/Fresh/Prompt/Signals), detail + composer as full-screen flows. No horizontal overflow; targets ≥44px.

---

## 8. Catalog / Compiler Plan

- **Recipe declaration:** add `media_social.recipes.discovery_loop` (mirror the `collection_atlas` shape):

```js
{
  key: "discovery_loop",
  label: "Discovery Loop",
  userFacingName: "Discovery Loop",
  archetypeKey: "media_social",
  shellKind: "discoveryLoop",
  defaultSurfaceKey: "feed",
  defaultSurfaceLabel: "Discover",
  metadataPath: "metadata.discoveryLoop",
  projectionKey: "discoveryLoop",
  resourceScope: { scopeType: "verse", scopeId: null },
  contentFamily: "image_dominant",
  layoutFamily: "masonry",
  focusMode: "gallery",
  socialEngagementChrome: true          // likes/comments/saves ARE part of the signal spine
}
```

- **Primitive binding:** bind `discoveryLoop` with `workContentFamily: image_dominant`, `layoutFamily: masonry`, `focusMode: gallery`, `sort: latest`, `resourceScope {verse,null}`, `metadataPath`, `facets: [lane, interestTags, tags, featured, pinned, prompt]`, features `{lanes:[discover,featured,fresh,prompt,signals,tags], featuredPosts:true, pinnedPosts:true, promptLabels:true, tagFilters:true, resourceShelf:true, socialSignals:true, personalization:false}`.
- **Variants:** `feed_society` (Discover-led public community), `creator_drop` (Featured-led, owner-curated, drop windows as labels), `signal_room` (Signals-led, high-tempo). Each supplies default lane + starter tasks + library label + design defaults. Same visual world.
- **`themeTokens`:** signal-room palette (`accent: #3fe0c8`, `bgBase #0a0a0f`, `bgStage #07070b`, Archivo display/body, Space Mono).
- **Setup tasks:** the seven keys in §9.
- **`commandPanelCapabilities`** (must be explicit — non-channel recipes don’t get setup/design/stats by default). Note `communication:true`/`discovery:true` because media_social carries a chat drawer + discovery posture, but **no fake personalization surface**:

```js
{ navigation:true, communication:true, resources:true, recipe:true, owner:true,
  moderation:true, support:true, stats:true, design:true, setup:true, verse:true,
  diagnostics:true, rooms:false, channels:false, chat:false, gathering:false, discovery:true }
```

- **`/feed` (routeMode `media`) behavior:** add `isDiscoveryLoopRecipe` (parallel to Reader/Showcase/Atlas). Emit the full-bleed `discoveryLoop` block only. **Suppress** the generic recent-post feed **and** the `aestheticDiscovery` rail for this recipe. `manifest.runtime.defaultSurface = feed`.
- **Base media_social preservation:** non-recipe `media_social` must still compile the generic `feed` + `aestheticDiscovery` + `chatLobby` three-region route unchanged.
- **Tests:** recipe resolves without unknown-recipe warning; default surface `/feed`; `/feed` emits `discoveryLoop` (not generic feed + aesthetic rail); base media_social still emits generic feed + aestheticDiscovery; block data carries `recipeKey`/`metadataPath`/`resourceScope`/variant/lane config; `manifest.runtime.commandPanel.recipeKey === discovery_loop`; frontend full-bleed registration present.

---

## 9. Commands / Setup Plan

- **Command provider:** `rora-frontend/src/commands/providers/discoveryLoopCommands.js`; register `discovery_loop` in `recipeProviderRegistry.js` (+ label map).
- **Runtime event:** intent `DISCOVERY_LOOP_RUNTIME_ACTION` → window event `rora:discovery-loop-action`, forwarded by `verseNav` to the mounted block (Reader/Showcase/Atlas pattern). Add `discovery_loop` to the `focusPostId` focus-guard so the block owns detail rendering.
- **Commands & role gating** (provider exposes only actions the block handles — no fake commands, no personalization action):

| Command | Role | Runtime action |
| --- | --- | --- |
| `discovery-loop:new-media-post` | owner/member (per posting policy) | `new-media-post` |
| `discovery-loop:open-discover` | all | `open-discover` |
| `discovery-loop:open-featured` | all | `open-featured` |
| `discovery-loop:open-fresh` | all | `open-fresh` |
| `discovery-loop:open-prompts` | all | `open-prompts` |
| `discovery-loop:feature-media` | owner/mod | `feature-media` |
| `discovery-loop:open-media-library` | member+ (visibility-gated) | `open-media-library` |
| `discovery-loop:view-setup` | owner | `view-setup` |
| `discovery-loop:share-loop` | all | `share-loop` (verse-level share only; per-post share stays a detail action) |

- **Resource commands:** reuse global `resources:open-library`, `add-link`, `add-text`, `upload-*`, `import-pack` — do **not** duplicate Resource Core management. `discovery-loop:add-prompt` is **deferred** unless the block ships a real metadata-label prompt create/edit flow.
- **Setup tasks & completion model (data-backed, no fake completion):**
  - `add-loop-description` — owner tagline/description exists or acknowledgement
  - `add-first-media-post` — ≥1 visible post with `metadata.discoveryLoop`
  - `choose-interest-tags` — a post or recipe config carries `interestTags`
  - `create-first-prompt-label` — ≥1 post has `promptKey`/`promptLabel` or `dropKey`/`dropLabel`
  - `feature-first-post` — any post `featured || pinned`
  - `add-first-resource` — `verse.library` has ≥1 resource **or** a post has `resourceIds` **or** starter-pack import completed
  - `share-loop` — acknowledgement on copy/share
- **Backend setup persistence (existing):** `POST /verses/:id/setupTasks/:taskKey/done`, `verse_setup_tasks`, owner-only enforcement in `completeVerseSetupTaskHandler`.

---

## 10. Share / Focus Strategy

- **Post share:** reuse existing **`verse-post`** with `focusPostId`. Route: `/verse/<slug>/feed?focusPostId=<postId>`. Share metadata prefers `discoveryLoop.title`, then `caption`, then `promptLabel`/`dropLabel` (via `buildDiscoveryLoopShareFields`). Never include private/signed resource URLs, storage keys, or owner-only fields.
- **`focusPostId` ownership:** add `discovery_loop` to the `verseNav` focus guard so the block owns focused rendering (not generic post focus). **Capture `focusPostId` at mount**, open the media detail once posts load, **fall back safely** to loop home if invalid/inaccessible.
- **Whole-loop share:** route/link copy to `/verse/<slug>/feed`. No new backend share type in MVP.
- **Privacy:** public posts shareable; member/private posts not publicly shareable (safe non-shareable state). Attached private resources excluded from previews.

---

## 11. Moderation / Safety

- **Reuse:** write-time post moderation (`verse_post`); feed read filtering excludes removed/quarantined; feed event logging skips moderated posts; comment reads filter through moderation hooks; post + resource report targets validate same-verse; Resource Core hides removed/deleted/archived from non-managers; owner/mod queue under `/verses/:id/moderation/reports`.
- **MVP requirements:** feed/detail respect moderation read filtering; **feature/pin must never apply to removed/quarantined/unviewable posts**; resource attachments validate same verse and never expose private/signed URLs in public projection; visitors never see member/private posts or private resource data; owner controls never render for visitors/members.
- **Adaptive-ranking safety (Phase 4A):** never rank removed/quarantined content; never leak a viewer's private taste to others; define raw-signal retention; define owner aggregate-visibility thresholds; safe cold-start; rank explanations for boosted lanes; tests that moderation state suppresses ranking + profile updates.

---

## 12. New Systems Decision

- **Option 1 — No-new-table MVP:** **recommended first.** Uses `rora_posts`, Feed V2, `metadata.discoveryLoop`, counters, share/focus, Resource Core, setup tasks, moderation. Smallest honest path to complete the `media_social` recipe. Cost: not personalised; no durable hide/not-interested; no viewer profile; no watch-time ranker.
- **Option 2 — Recipe-specific `discovery_loop_*` tables:** **not** the best adaptive foundation. Creates a narrow platform island; future media/social recipes would duplicate signal tables.
- **Option 3 — Generic `self_verse_*` signal foundation:** **recommended adaptive path (Phase 4A).**

```sql
-- self_verse_signal_events
id uuid pk · verse_id bigint · recipe_key text · recipe_instance_id uuid ·
surface text · target_type text · target_id text ·
viewer_user_id bigint · viewer_subaccount_id bigint · actor_role text ·
event_type text · event_value numeric · dwell_ms integer · session_id text ·
metadata jsonb default '{}' · created_at timestamptz default now()

-- self_verse_interest_profiles  (pk: verse_id, recipe_key, viewer_user_id)
interest_tags jsonb · media_type_weights jsonb · creator_affinities jsonb ·
prompt_affinities jsonb · suppression_summary jsonb · updated_at timestamptz

-- self_verse_target_signal_stats (optional; pk: verse_id, recipe_key, target_type, target_id)
aggregate_signals jsonb · freshness_score numeric · trend_score numeric ·
safety_state text · recomputed_at timestamptz
```

Generic because instance identity + viewer identity should be platform primitives — Discovery Loop is likely the first recipe to need this, not the last (future adaptive Reader/Showcase/Atlas/Main can reuse it).
- **Option 4 — Extend current `verse_feed_*`:** **not recommended.** They are keyed by `subaccount_id + verse_type` / `post_id + verse_type`, `verse_feed_impressions` lacks `verse_id`, `applyTasteSignalFromPostInteraction` fetches by `userId, verseType` without `verseId`, and `feedEventSchema` strips `sessionId`/`weight`/`meta`. Inspiration for ranking math only.

**Final:** ship no-new-table MVP first. If adaptive/personalised language is non-negotiable at launch, insert Phase 4A (generic signal foundation) **before** public launch; otherwise schedule it immediately post-MVP.

---

## 13. Phase Plan

- **Phase 0 — Preflight Audit** · *Codex.* Read-only repo audit: catalog/compiler, verseService create/update/feed item/feed list, shareService, Resource Core, resource pack registry, block registration, verseNav focus, commands, media-post upload MIME/limits, Reader/Showcase/Atlas precedent, generic feed + aestheticDiscovery, feed event schema. Confirm insertion points + drift. → `reports/phase0_preflight_audit.md`.
- **Phase 1 — Backend / Data Contract** · *Claude Code.* `discoveryLoopMetadata.js` (+ exports §14), create/update preservation & merge, `mediaType` derivation, role-owned-field guard, feed list + item projection, resourceId validation, share enrichment, unit tests. No surface.
- **Phase 2 — Catalog / Compiler Foundation** · *Codex.* Recipe declaration, variants, starters, setup tasks, primitive binding, `/feed → discoveryLoop` branch (suppress generic feed + aesthetic rail), `discoveryLoop` block placeholder + registration, full-bleed allowlist, compiler tests. Non-crashing scaffold only.
- **Phase 3 — Frontend Product Surface** · *Claude Code.* `DiscoveryLoopBlock`, adapter, tuner + lane math, mosaic, signal tile + footer, prompt banner, signal rail (+ “How this loop ranks”), media detail, composer, role/empty/loading/error states, mobile, `focusPostId` capture, resource safety, tests + build. Reuse feed normalization; do **not** ship generic feed as final UX.
- **Phase 4 — Commands / Setup / Resource Pack** · *Claude Code.* `discoveryLoopCommands.js`, registry registration, runtime bridge, data-backed setup completion, `discovery-loop-starter-kit`, resource command integration, tests.
- **Phase 4A — Generic Self-Verse Signal Foundation** · *Claude Code.* Only before launch if adaptive language is non-negotiable; else immediately post-MVP. Generic events/profiles/(stats) + a small service contract + widened event validation schema + instance-isolation tests.
- **Phase 5 — Live E2E QA + Ranking-Safety Hardening** · *Claude Code.* Real loop verse E2E.
- **Phase 6 — Fresh-User UX + Visual Polish** · *Claude Code.* Fresh creator flow, all devices, clipping/overlap, ranking-honesty audit, visitor/member views, final MVP verdict.

**Recommended Phase 0 executor: Codex.**

---

## 14. Phase Acceptance Gates

**Phase 0** — report lists exact files/line ranges for every insertion point; flags any recon assumption that changed; no source modified.

**Phase 1** —
- `discoveryLoopMetadata.js` exports: `normalizeDiscoveryLoopMetadata`, `mergeDiscoveryLoopMetadata`, `resolveDiscoveryLoopResourceIds`, `deriveDiscoveryLoopMediaType`, `projectDiscoveryLoopMetadata`, `buildDiscoveryLoopShareFields`, `isDiscoveryLoopManifest`, `isDiscoveryLoopRecipeInstance`, `DISCOVERY_LOOP_FEED_V2`, `DISCOVERY_LOOP_METADATA_LIMITS`, `DISCOVERY_LOOP_ALLOWED_SOURCE_TYPES`, `DISCOVERY_LOOP_ALLOWED_MEDIA_TYPES`.
- Create allows media-or-caption; update inherits omitted fields; unknown keys stripped; strings trim/clamp; `promptKey`/`dropKey` slugify; tags/moodTags/interestTags trim/dedupe/cap; unknown `sourceType` → `other`; bad `sourceUrl` → 400; booleans coerce; `sortIndex` finite|null; `capturedAt` default/preserve; `mediaType` derived server-side; **member cannot set featured/pinned**; resourceIds dedupe/cap/fail-closed; projection returns IDs only (no signed URLs); `loopScore` never persisted.
- Feed list + item return `discoveryLoop`, `metadata`, `visibility` for recipe posts.

**Phase 2** — recipe resolves without warning; `/feed` emits `discoveryLoop` (not generic feed + aestheticDiscovery); base media_social still emits generic feed + aestheticDiscovery + chatLobby; command capabilities present; block data carries recipe fields; full-bleed registration present.

**Phase 3** — loop renders fresh/empty/loading/error; tiles render image/video/text-image/link without broken wells; lanes order transparently and each tile shows an honest readout; **no “For You”/“personalised” copy**; detail opens from tile **and** `focusPostId` with safe fallback; composer derives mediaType + writes metadata + requires media-or-caption; rail shows “How this loop ranks”; resource shelf never leaks signed/private data; mobile has no overflow, targets ≥44px; owner/member/visitor chrome correct.

**Phase 4** — provider actions all handled by block; role gates correct; runtime bridge fires; setup completions data-backed + idempotent; starter kit imports to `verse.library`.

**Phase 4A** — events/profiles keyed by `verse_id`+recipe+viewer; instance isolation proven by test (verse A signals never affect verse B); widened validation accepts `sessionId`/`weight`/`meta`; moderated content excluded from ranking + profile updates; retention + cold-start defined.

**Phase 5** — live proof of metadata create/update round-trip, projection, image + video + text posts, resource attach + gated open, share/focus, commands, setup, roles, moderation suppression, cleanup.

**Phase 6** — fresh creator can build a living loop; all device surfaces clean; no clipping/overlap; visitor/member views safe; ranking honesty verified (no black-box copy); final MVP verdict recorded.

---

## 15. Required Test Matrix

- **Backend contracts:** normalize/merge/resolve/derive/project/share unit tests; create/update preservation; role-owned-field guard; resourceId same-verse + fail-closed; `mediaType` derivation from media.
- **Compiler contracts:** recipe declared; `/feed` branch; generic feed + aesthetic rail suppressed for recipe, preserved for base; command capabilities; block data.
- **Frontend adapter:** projection-first read order; degraded fallback; media-type branching (image/video/gif/text_image/link).
- **Lane logic:** each lane orders per the transparent rule; readouts match; no personalization path; Signals score formula matches.
- **Command provider:** action set matches block handlers; role gating; runtime bridge dispatch.
- **Resource pack:** registry resolve; `verse.library` placement; compatibility gate.
- **Live proof (Phase 5):** real verse E2E.
- **Playwright visual proof:** desktop/tablet/phone screenshots; empty/loading/error; detail via `focusPostId`; no horizontal overflow; ranking-copy audit (no “For You”).
- **Regression:** Reader, Showcase, Collection Atlas, Resource Core, base media_social feed + aesthetic discovery keep current request/response contracts.

---

## 16. Deferrals

- **Generic signal foundation** (`self_verse_*`) — Phase 4A; required before any adaptive/“For You” claim.
- **Recurring drops / open-close windows / prompt archive / submission review / multiple active prompts** — need first-class prompt persistence.
- **Durable per-post hide / not-interested / skip** — need the signal foundation; MVP hide is ephemeral + local + labelled.
- **Watch-time / dwell ranker** — needs widened event schema + foundation.
- **Follow-based feed** — needs a member/follow-semantics audit.
- **Creator-graph affinities** — foundation-dependent.
- **Standalone prompt/drop objects + share** — post-labels only in MVP.
- **New Resource Core video type / new scope** — post media covers video; `verse.library` covers materials.
- **`loopScore` persistence** — only if server-owned in a stat/ranking table later.

---

## 17. Risks / Mitigations

| Risk | Severity | Mitigation |
| --- | --- | --- |
| Metadata dropped on update | **High** | Mandatory `mergeDiscoveryLoopMetadata` on the update path; unit + E2E round-trip test. |
| Ships as the generic media feed unchanged | **High** | Compiler `isDiscoveryLoopRecipe` branch emits `discoveryLoop` only + suppresses aesthetic rail; test base still emits generic feed. |
| Fake / implied “For You” | **High** | Honesty guardrails in QA; lane vocabulary allowlist; “How this loop ranks” card; readout on every tile; copy audit test. |
| `focusPostId` → generic post focus | **High** | Add `discovery_loop` to verseNav focus guard; capture id at mount; safe fallback. |
| Private resource leakage (titles/signed URLs) | **High** | Projection returns IDs only; shelf/cards neutralise unauthorised items; open via gated access only. |
| `mediaType` trusted from client | **Med** | Derive server-side from uploaded media + Feed V2; client value is a hint, normalized to enum. |
| Member self-features / self-pins | **Med** | Role guard strips `featured`/`pinned`/`sortIndex` for non-managers server-side. |
| Feature/pin on moderated post | **Med** | Feature/pin resolvers exclude removed/quarantined/unviewable posts. |
| `loopScore` creeps into metadata | **Med** | Field not in allowlist; never persisted; ranking computed transiently/server-side. |
| Surface drifts into Pinterest/Showcase/TikTok look | **Med** | Distinctiveness test in QA; tuner (not tabs), signal readouts, honest lanes, no infinite autoplay-hijack scroll. |
| Adaptive claim without persistence | **Med** | MVP copy stays transparent; adaptive language gated behind Phase 4A. |
| Setup “click optimism” | **Low** | Data-backed completion from posts/resources/import history. |

---

## 18. Handoff Rules For Future Agents

- **Read source first.** Phase 0 re-verifies every insertion point against live repo before any code.
- **Produce reports.** Each phase writes its report under `docs/recipes/media-social/reports/`.
- **Preserve prior recipes.** No regression to Reader, Showcase, Collection Atlas, Resource Core, or base media_social feed/aesthetic-discovery contracts.
- **No silent metadata loss.** Create/update must preserve `metadata.discoveryLoop` + siblings + media + resource IDs + capturedAt + labels + tags + role-owned flags.
- **No dishonest ranking.** MVP is transparent only; no “For You”/“personalised” copy; `loopScore` never client-owned; every ranked tile explains itself.
- **No private resource leaks.** Never emit signed URLs, storage keys, or private titles to unauthorised viewers; open files only through Resource Core gated access.
- **No generic-feed regression.** `/feed` emits `discoveryLoop` for the recipe; base `media_social` keeps the generic feed + aestheticDiscovery + chatLobby.
- **No new tables/scopes** for MVP without the separately-approved Phase 4A architecture.
