# Remaining Three Archetypes Next Recipe Report

Date: 2026-06-29  
Scope: planning / recommendation packet only. No code changes, migrations, SQL writes, or production writes were made.  
Audience: owner review plus external intelligence analysis.

## Executive Verdict

The three archetypes that still have no recipe overlay in the current compiler/catalog state are:

1. `media_social` - Media Community
2. `boards_collections` - Collection Verse
3. `gallery_showcase` - Gallery Verse

`editorial_journal` is no longer in the "without a recipe" set. It now has the live `reader` recipe in the compiler and builder catalog, and Reader reports show MVP acceptance.

Recommended next recipe: `gallery_showcase.showcase_wall`.

Reason: it has the best near-term reuse-to-new-system ratio. The compiler already supports `gallery_showcase` as a one-region, image-dominant, showcase-first archetype with `feedRouteMode = "gallery"`, `boardRouteMode = "immersive"`, a masonry-capable route builder, board support, Resource Library support, Resource Packs, Command Panel, design controls, post/feed media infrastructure, and moderation/share infrastructure. A useful MVP can avoid new tables, new resource scopes, and live scheduler/ranking systems.

Second choice: `media_social.discovery_loop`.

Reason: strong reuse of feed, discovery rail, media posts, Prompt Engine, and Command Panel, but the recipe only becomes meaningfully distinct if it introduces live loops such as visual challenges, featured drops, or per-verse discovery/trending aggregation. That likely needs more new recipe runtime logic than Showcase Wall.

Defer for now: `boards_collections.reference_library`.

Reason: strategically important, but the current board system is post-centered (`verse_boards` + `verse_board_items` attach posts to boards). A real Reference Library wants board/collection-scoped resources, collection metadata, tags, provenance, and cleanup hooks. It can be MVP'd with `verse.library`, but the best version asks for more new system work than the other two.

## Current State Evidence

Compiler truth:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:349` defines `media_social` with no `recipes` table.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:390` defines `boards_collections` with no `recipes` table.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:973` defines `gallery_showcase` with no `recipes` table.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:768` now defines `editorial_journal.recipes.reader`.

Builder roadmap truth:

- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:1871` advertises `media_social` planned recipe `Discovery Loop`.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:1877` advertises `boards_collections` planned recipe `Reference Library`.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:1887` advertises `gallery_showcase` planned recipe `Showcase Wall`.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:1883` sets `editorial_journal` planned count to `0`, matching Reader's live status.

Direct compiler probe run:

```text
hybrid_club: hasRecipes=true; recipes=hearth,open_hours
media_social: hasRecipes=false; recipes=(none)
boards_collections: hasRecipes=false; recipes=(none)
chat_community: hasRecipes=true; recipes=channel_hub
editorial_journal: hasRecipes=true; recipes=reader
gallery_showcase: hasRecipes=false; recipes=(none)
```

Direct builder catalog probe run:

```text
media_social roadmap: Discovery Loop
boards_collections roadmap: Reference Library
gallery_showcase roadmap: Showcase Wall
editorial_journal recipes: reader; roadmap plannedCount: 0
```

## Reusable System Inventory

These are the systems all three candidate recipes should reuse before introducing anything new.

### Recipe/catalog spine

- `diversityCatalog.cjs`: compiler truth for recipe key, modes, variants, starters, `regionPolicy`, `allowedDesignControls`, `primitiveBindings`, setup, and suggested objects.
- `builderPresentationCatalog.cjs`: user-facing recipe copy, capabilities, variants, starters, support systems, visual metadata, and roadmap.
- `builderCatalog.cjs`: materializes compiler + presentation truth into the creator catalog. `materializeRecipe` already resolves support systems and design controls.
- `compiler.cjs`: emits recipe-aware manifest/runtime data, command panel config, route features, region policy, design tokens, and behavior policy.
- `recipeInstanceService.js`: persists active `verse_recipe_instances` rows and recipe identity.

### Runtime and surface spine

- Feed V2 and `feedBlock.jsx`: already handles `image_dominant`, masonry/gallery focus, text-only reader focus, share/focus behavior, and media rendering.
- `compiler.cjs` route assembly:
  - `gallery` mode builds a one-region masonry feed route.
  - `media` mode builds a feed + discovery + auxiliary chat route.
  - `boards_preview` mode builds a board-centered route with secondary feed.
- `aestheticDiscovery.jsx`: existing discovery rail component that reads `feed.discoveryPosture`.
- `grungeBoardBlock.jsx` plus board routes/model: existing board surface and backend `verse_boards` / `verse_board_items` lifecycle.
- Reader precedent: `editorial_journal.reader` proved a recipe can ship by using existing posts, post metadata, `verse.library`, Command Panel, Resource Packs, and a recipe-specific frontend surface without new tables or scopes.

### Resource spine

- Resource types: `link`, `text`, `file`, `image`, `pdf`.
- Resource scopes currently allowed: `verse`, `channel`, `open_hours`, `open_hours_cadence`, `hearth`.
- `verse.library` is the universal no-new-scope placement.
- Resource Packs can import normal local resources and attach them to resolved placement scopes.
- Current placement intents include `verse.library`, `open_hours.main`, `open_hours.active_cadence`, `hearth.main`, `channel.default`, and `channel.named:<slug>`.
- Reader's official starter pack uses only `verse.library`, proving a recipe-specific starter pack does not require a new scope.

### Command/control spine

- `recipeProviderRegistry.js` already says adding a future recipe is "write a provider file + add one line here."
- Resource commands are recipe-neutral and work through the Command Panel Resources section.
- Design, stats, moderation, support, diagnostics, setup, owner, and member primitives already exist at the command layer.

## Candidate Ranking

| Rank | Archetype | Recommended recipe | MVP difficulty | Reuse score | New-system pressure | Recommendation |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `gallery_showcase` | `showcase_wall` | Low/Medium | Very high | Low | Build next |
| 2 | `media_social` | `discovery_loop` | Medium | High | Medium | Build after Showcase unless discovery is the strategic priority |
| 3 | `boards_collections` | `reference_library` | Medium/High | Medium | High | Defer until board/resource scope decisions are ready |

Reuse score is qualitative: how much of the recipe's core promise can be delivered with current compiler, frontend, resource, command, and data systems.

## 1. `gallery_showcase` / Gallery Verse

### What The Archetype Is About

`gallery_showcase` is the showcase-first visual archetype. It is for portfolios, galleries, visual showcases, archives, and curated work surfaces where presentation matters more than conversation or discovery velocity.

Current compiler profile:

- Purpose: showcase-first visual Verse with roomy presentation.
- Best use: portfolios, galleries, visual showcases, archives.
- Default surface: `feed`.
- Default style profile: `minimal`.
- Default feed family: `image_dominant`.
- Feed sort: `trending`, with `latest` also allowed.
- Features: boards on, chat room off, discovery rail off, gathering off.
- Route modes: `feedRouteMode = "gallery"`, `boardRouteMode = "immersive"`.
- Region policy: one region, center role `gallery`.
- Content posture: `showcase-first`.
- Interaction model: `showcase`.
- Planned recipe name: `Showcase Wall`.

### Recommended Recipe

Recipe key: `showcase_wall`  
User-facing name: `Showcase Wall`  
Product promise: a spacious portfolio/gallery wall where works are framed, not buried in a social feed.

Recommended MVP shape:

- One full-bleed gallery wall using existing image-dominant posts/media as primary content.
- Featured works area, latest works area, and optional curated sets using existing boards.
- Artist/curator identity strip from existing Verse/profile identity.
- Resource Shelf through existing `verse.library` for press kits, PDFs, project notes, credits, statements, commission terms, and downloads.
- Official Resource Pack: `showcase-wall-starter-kit`, using `verse.library` only for MVP.
- No chat, no discovery rail, no room/channel mechanics.

Recommended variants:

- `portfolio_wall`: creator/designer portfolio with featured projects.
- `exhibit_room`: small curated exhibit with a tighter work sequence.
- `studio_archive`: durable visual archive with boards as supporting sets.

Recommended starters:

- `first_wall`: artist statement, three featured work placeholders, press-kit resource prompt.
- `mini_exhibit`: exhibit intro, work sequence, credit/resource checklist.
- `portfolio_archive`: project categories, about/commission resources, selected work checklist.

### Reusable Systems

High reuse:

- Compiler `gallery` route mode and one-region masonry layout.
- Existing `image_dominant` feed family and `feedBlock.jsx` gallery focus behavior.
- Existing media post creation/read/share infrastructure.
- Existing board system for supporting curated sets.
- Existing Resource Library and Resource Packs with `verse.library`.
- Existing Command Panel resources/design/stats/moderation/setup primitives.
- Existing recipe catalog/materializer/compiler/recipe instance spine.
- Existing design token controls and minimal/gallery style profiles.

### New Systems Needed

MVP required:

- Add `gallery_showcase.recipes.showcase_wall` in `diversityCatalog.cjs`.
- Add `showcase_wall` presentation, variants, starters, capabilities, and user-facing copy in `builderPresentationCatalog.cjs`.
- Add one recipe command provider, e.g. `showcaseWallCommands.js`, and register it.
- Add a focused catalog/compiler contract test.
- Add a recipe-specific Resource Pack in `resourcePackRegistry.js` using only `verse.library`.
- Add focused frontend visual/acceptance proof.

Likely useful, but still frontend-only:

- A lightweight `showcaseWallBlock.jsx` if generic `feedBlock` does not feel like a real gallery product. It can consume existing feed and resources like Reader does, without a new backend route.
- Recipe-specific CSS for a spacious wall, work detail, and resource/press kit shelf.

Deferred new systems:

- `metadata.showcase` work fields such as medium/year/client/series.
- First-class `work` or `exhibit` entity.
- `work/<workId>` or `exhibit/<exhibitId>` resource scopes.
- Exhibit sequencing, wall layout persistence, sales/commission inquiry flows.

### Implementation Difficulty

MVP: Low/Medium.

Why: most of the recipe can be delivered with catalog/compiler data, existing media posts, existing gallery route behavior, existing boards, and `verse.library`. It should not need SQL or a new Supabase table for MVP.

Hardness escalates to Medium/High only if the recipe requires first-class exhibit/work entities, custom ordering persistence, or work-scoped resources in the first pass.

### Recommendation

Build next.

This is the cleanest proof that the recipe system can generate a visually distinct product package by recombining existing primitives rather than building a new backend subsystem.

## 2. `media_social` / Media Community

### What The Archetype Is About

`media_social` is the fast visual feed archetype. It is for public visual communities, trend-led worlds, media tribes, fan-art feeds, streetwear/fit pics, daily photography, and other image-first participation loops.

Current compiler profile:

- Purpose: fast visual feed with discovery-forward posture.
- Best use: media societies, public visual communities, trend-led worlds.
- Default surface: `feed`.
- Default style profile: `social_dark`.
- Default feed family: `image_dominant`.
- Feed sort: `trending`, with `latest` also allowed.
- Features: boards off, chat room on, discovery rail on, gathering off.
- Route modes: `feedRouteMode = "media"`, `boardRouteMode = "compact"`.
- Region policy: three regions: identity, primary media feed, discovery rail.
- Content posture: `media-first`.
- Interaction model: `discovery`.
- Planned recipe name: `Discovery Loop`.

### Recommended Recipe

Recipe key: `discovery_loop`  
User-facing name: `Discovery Loop`  
Product promise: a fast visual feed with a living discovery rail, owner-led prompts, and featured media drops.

Recommended MVP shape:

- Primary image-dominant feed.
- Discovery rail using existing `aestheticDiscovery` + `feed.discoveryPosture`.
- Owner prompt/challenge copy from recipe starter and setup tasks.
- Featured drop affordance in command/provider copy, even if first pass uses existing post/feed state.
- Resource Shelf through `verse.library` for style guides, posting rules, prompt banks, inspiration links, and creator guidelines.
- Optional chat remains auxiliary/drawer; do not copy Channel Hub room/channel structure.

Recommended variants:

- `trend_feed`: public visual feed with high-velocity prompts.
- `fan_art_loop`: fan art/media challenge community.
- `daily_photo`: daily visual prompt and lightweight reactions.

Recommended starters:

- `daily_drop`: one starter prompt, posting rules, first featured-drop checklist.
- `style_circle`: visual guide resource pack, theme prompt, discovery rail presets.
- `fan_media`: prompt bank, credit rules, fan submission guidelines.

### Reusable Systems

High reuse:

- Existing media feed and `image_dominant` behavior.
- Existing `feedRouteMode = "media"` route assembly.
- Existing discovery rail component and discovery posture behavior policy.
- Existing post/feed events and trending/latest sort policy.
- Existing Prompt Engine if visual challenges are modeled as prompts.
- Existing Resource Library and Resource Packs with `verse.library`.
- Existing Command Panel and recipe provider pattern.
- Existing moderation/reporting and public/private visibility boundaries.

### New Systems Needed

MVP required:

- Add `media_social.recipes.discovery_loop` in `diversityCatalog.cjs`.
- Add `discovery_loop` presentation, variants, starters, capabilities, and copy.
- Add `discoveryLoopCommands.js` provider and registry entry.
- Add recipe-specific setup tasks and suggested objects.
- Add focused catalog/compiler contract tests.
- Add a `discovery-loop-starter-kit` Resource Pack using `verse.library`.

Likely needed for the recipe to feel real:

- A per-verse "current challenge/drop" read model. This could reuse Prompt Engine at first, but needs clean recipe ownership.
- A featured media/drop concept. Could start as metadata on posts, but needs careful share/feed compatibility.
- A recipe live context summarizer for Command Panel, similar in spirit to soft-presence live context, if commands depend on current prompt/drop/trending state.
- A way to make discovery rail data truly per-verse and media-community-aware, not just global/predefined aesthetic discovery.

Deferred new systems:

- Scheduled challenge cycles.
- New challenge/cycle tables.
- Per-verse trending/ranking aggregation beyond existing feed sort.
- Drop scoring, awards, leaderboards, or creator growth analytics.
- `media_challenge/<challengeId>` resource scope.

### Implementation Difficulty

MVP: Medium.

Why: the static shell is easy because feed/discovery already exist. The hard part is the word "Loop." A loop implies current prompts, recurring challenges, featured drops, and feedback signals. Those can be partially reused, but a production-quality Discovery Loop likely needs new runtime state or at least disciplined use of existing Prompt Engine/post metadata.

Hardness escalates to Medium/High if scheduled challenges, scoring, per-verse ranking, or first-class cycle entities are required in the first pass.

### Recommendation

Build second unless the immediate strategic goal is to validate discovery and visual-community growth loops. It is a strong candidate, but it asks for more dynamic behavior than Showcase Wall.

## 3. `boards_collections` / Collection Verse

### What The Archetype Is About

`boards_collections` is the collection-first archetype. It is for moodboards, archives, reference worlds, design/source collections, material libraries, and organized sets where durable curation matters more than a fast feed.

Current compiler profile:

- Purpose: collection-first board world with supporting feed context.
- Best use: moodboards, archives, collection spaces, reference worlds.
- Default surface: `board`.
- Default style profile: `gallery`.
- Default feed family: `image_dominant`.
- Feed sort: `latest`, with `trending` also allowed.
- Features: boards on, chat room off, discovery rail on, gathering off.
- Route modes: `feedRouteMode = "boards_preview"`, `boardRouteMode = "immersive"`.
- Region policy: three regions: navigation, board canvas, collection metadata.
- Content posture: `collection-first`.
- Interaction model: `curation`.
- Planned recipe name: `Reference Library`.

### Recommended Recipe

Recipe key: `reference_library`  
User-facing name: `Reference Library`  
Product promise: a board-first archive where members collect references into tagged collections with notes and durable structure.

Recommended MVP shape:

- Board-first surface using existing `boards_preview` route and existing board objects.
- Resource Library as the reference shelf through `verse.library`.
- Starter boards/categories encoded in recipe starter metadata first, not necessarily live-created board rows until lifecycle is clear.
- Official Resource Pack: `reference-library-starter-kit`, using `verse.library` only in MVP.
- Secondary feed for recent additions.

Recommended variants:

- `moodboard_archive`: visual inspiration boards and notes.
- `source_vault`: references, files, PDFs, provenance notes.
- `studio_library`: design/project materials and categorized references.

Recommended starters:

- `starter_shelves`: visual references, notes, files, links, and first collection checklist.
- `research_board`: source categories, citation/source log resources.
- `studio_moodboard`: color/material/type/photo lanes.

### Reusable Systems

Medium reuse:

- Existing `verse_boards` and `verse_board_items` backend lifecycle.
- Existing board list/detail/create/update/delete endpoints.
- Existing `boards_preview` route assembly.
- Existing board UI primitives and profile board surfaces.
- Existing Resource Library and Resource Packs.
- Existing Command Panel provider/resource panel.
- Existing design/gallery styles and discovery posture.

### New Systems Needed

MVP required:

- Add `boards_collections.recipes.reference_library` in `diversityCatalog.cjs`.
- Add presentation metadata, variants, starters, setup tasks, and capabilities.
- Add recipe command provider and tests.
- Add a starter Resource Pack using `verse.library`.
- Add visual/contract proof that a board-first route does not regress existing profile boards.

Likely needed for the recipe to fulfill its promise:

- `board` or `collection` resource scope in Resource Core, e.g. `board/<boardId>` or `collection/<collectionId>`.
- Backend and frontend scope allow-list widening.
- Ownership and verse validation before attaching a resource to a board/collection.
- Cleanup hook when a board/collection is deleted.
- Resource Pack placement intents such as `board.default` or `board.named:<slug>`.
- UI to attach/manage resources at the board/collection level.
- Collection metadata/tags beyond current board name/description/private/cover.

Important current constraint:

- The existing board data model is post-centered. `addPostToBoard` validates a `rora_posts` row and inserts into `verse_board_items`; there is no first-class board resource attachment yet.

Deferred new systems:

- Collection entities separate from boards.
- Board-level resource scopes and pack placements.
- Tag taxonomy, provenance metadata, citation/source model.
- Board/collection analytics.
- Multi-resource layout/ordering independent of posts.

### Implementation Difficulty

True recipe: Medium/High to High.

Why: a shallow MVP can reuse boards and `verse.library`, but a real Reference Library needs board-scoped resources and collection metadata. That crosses Resource Core, backend validation, frontend Resource UI, resource pack placement resolution, cleanup, and board UX.

Hardness stays Medium only if the first version explicitly limits itself to existing boards plus a verse-wide library and does not promise board-attached resources.

### Recommendation

Defer until after Showcase Wall and Discovery Loop, or until there is a deliberate board/resource scope phase. This is probably the most valuable long-term recipe for Resource Core, but also the one most likely to force architecture decisions.

## Why `gallery_showcase.showcase_wall` Should Be Next

1. It proves the recipe system's main thesis: recombine existing primitives into a distinct product package.
2. It can reuse the most code with the least backend risk.
3. It complements Reader: Reader proved text/archive; Showcase Wall proves visual/showcase.
4. It exercises one-region full-bleed recipe craft without adding scheduler, chat, ranking, or resource-scope complexity.
5. It has a clear MVP boundary: posts are works, boards are supporting sets, resources are press/support materials in `verse.library`.
6. It can ship with no SQL if the MVP avoids exhibit/work tables and new scopes.
7. It creates a clean visual product milestone for demos and creator understanding.

## Recommended Showcase Wall Build Plan

### Phase 0 - Preflight

- Confirm exact current feed/media post contract for image-dominant posts.
- Confirm `gallery_showcase` recipe-less compile output and route behavior.
- Confirm board surfaces do not need immediate changes.
- Decide whether MVP uses generic `feedBlock` or a dedicated `showcaseWallBlock`.

### Phase 1 - Catalog/compiler foundation

- Add `showcase_wall` recipe overlay under `gallery_showcase`.
- Add variants, starters, setup tasks, suggested objects, and design controls.
- Add presentation metadata and capability vocabulary entries only if current `mediaFeed`, `boards`, `sharedResources`, `designControls`, `commandPanelSetup`, `moderation`, and `analytics` are insufficient.
- Compile to one-region gallery runtime.
- Add contract test proving:
  - recipe appears in builder catalog,
  - default surface remains `feed`,
  - no chat/discovery/gathering,
  - gallery route emits expected feature(s),
  - recipe-less Gallery behavior remains preserved.

### Phase 2 - Runtime surface

- If generic feed is enough: tune the recipe route props and CSS.
- If generic feed is not enough: create `showcaseWallBlock.jsx` that consumes existing feed/resources and renders:
  - masthead / artist identity,
  - featured work,
  - wall/grid,
  - supporting sets,
  - press/resource shelf,
  - empty states,
  - owner/member/visitor state.
- Avoid new backend routes unless source review proves existing feed/resource endpoints cannot support the MVP.

### Phase 3 - Command Panel and packs

- Add `showcaseWallCommands.js`.
- Add `showcase-wall-starter-kit` Resource Pack using `verse.library`.
- Add command actions for new work, manage wall, resources/press kit, design, stats, setup, share, report.

### Phase 4 - QA/live proof

- Run catalog/compiler tests.
- Run resource pack tests if pack added.
- Run frontend build.
- Run focused Playwright visual/acceptance for desktop and mobile.
- If live credentials are authorized for the phase, create a fresh Showcase Wall verse, enter it, add media work/resource, verify owner/member/visitor states, then clean up.

## Resource Attachment Strategy

Start every remaining recipe with `verse.library` unless the product surface truly requires local runtime placement.

Recommended MVP choices:

- `showcase_wall`: `verse.library` only. Use it for press kits, artist statement, credits, PDFs, downloadable materials, and project notes.
- `discovery_loop`: `verse.library` only. Use it for rules, prompt banks, visual guides, inspiration links, and creator guidelines.
- `reference_library`: `verse.library` only for MVP, but this is the one most likely to need `board` or `collection` scopes later.

Do not add new scope strings only in UI or resource packs. Backend and frontend validators reject unknown scopes. A new scope requires:

- backend `RESOURCE_SCOPE_TYPES` update,
- frontend `RESOURCE_SCOPE_TYPES` update,
- DB CHECK compatibility review,
- attach/list validation,
- ownership/verse gate,
- cleanup lifecycle,
- placement labels/actions,
- resource pack placement resolver,
- tests.

## Decision Notes For External Analysis

If the optimization target is speed to next live recipe:

- Pick `showcase_wall`.

If the optimization target is validating growth/discovery mechanics:

- Pick `discovery_loop`, but budget for prompt/drop/trending runtime work.

If the optimization target is Resource Core's long-term strategic value:

- Pick `reference_library`, but treat it as a resource-scope/board-architecture phase, not a simple recipe overlay.

## Fixed / Partial / Deferred Classification

- Fixed: None. This was a planning and data-gathering pass only.
- Partially fixed: None.
- Audit mismatch found: the older 2026-06-26 report listed four recipe-less archetypes, including `editorial_journal`; current source shows `editorial_journal.reader` is now live, so only three remain.
- Deferred: all implementation work for `showcase_wall`, `discovery_loop`, and `reference_library`.

## Verification Performed

Commands run:

```bash
rg -n "archetype|recipe|recipie|Recipe|Archetype|archetypes|recipes" .
sed -n '1,1160p' backend-logic/verseArch/templateCompiler/diversityCatalog.cjs
sed -n '1,1915p' backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs
node -e "const c=require('./backend-logic/verseArch/templateCompiler/diversityCatalog.cjs'); for (const a of c.listArchetypeOptions()) console.log(a.key, c.listRecipeOptions(a.key).map(r=>r.key))"
node -e "const b=require('./backend-logic/verseArch/templateCompiler/builderCatalog.cjs'); console.log(b.listBuilderCatalog().archetypes.map(a=>({key:a.key, recipes:a.recipes.map(r=>r.key), roadmap:a.recipeRoadmap})))"
```

Additional source reviewed:

- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
- `backend-logic/verseArch/resources/verseResourceSchemas.js`
- `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js`
- `backend-logic/verseArch/resourcePacks/resourcePackPlacementResolver.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseController.js`
- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `rora-frontend/src/blocks/features/aestheticDiscovery.jsx`
- `rora-frontend/src/blocks/features/grunge/grungeBoardBlock.jsx`
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`
- `docs/recipes/reader/reports/phase3_frontend_reader_experience_report.md`
- `docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md`
- `docs/reports/platform-reconstruction/cross-verse-resource-packs-implementation-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r2-command-panel-library-report.md`

