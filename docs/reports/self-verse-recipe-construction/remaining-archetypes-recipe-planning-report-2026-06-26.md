# Remaining Archetypes Recipe Planning Report

Date: 2026-06-26
Scope: planning / context handoff only. No code changes, migrations, or production writes were made.

## Verdict

The four archetypes that still have no recipe overlays are:

1. `media_social` - Media Community
2. `boards_collections` - Collection Verse
3. `editorial_journal` - Editorial Verse
4. `gallery_showcase` - Gallery Verse

The three existing recipes are already spread across two archetypes:

- `hybrid_club.hearth`
- `hybrid_club.open_hours`
- `chat_community.channel_hub`

This means the next recipe wave should not invent a new recipe architecture. The existing path is already proven:

`diversityCatalog.cjs` recipe overlay -> `builderPresentationCatalog.cjs` user-facing copy/capabilities -> `builderCatalog.cjs` materialized creator catalog -> compiler manifest/runtime surface -> `verse_recipe_instances` persistence -> optional recipe runtime service/adapters -> Resource Library placements.

## Evidence Snapshot

- `hybrid_club` declares `hearth` and `open_hours` in `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`.
- `chat_community` declares `channel_hub` in the same compiler catalog.
- `media_social`, `boards_collections`, `editorial_journal`, and `gallery_showcase` are top-level archetypes in the compiler catalog with no `recipes` table.
- The builder presentation roadmap already has planned recipe names for the four recipe-less archetypes:
  - `media_social` -> `Discovery Loop`
  - `boards_collections` -> `Reference Library`
  - `editorial_journal` -> `Reader`
  - `gallery_showcase` -> `Showcase Wall`

Primary evidence:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:60` starts `hybrid_club.recipes`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:61` defines `hearth`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:215` defines `open_hours`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:349` defines `media_social` without a recipes table.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:390` defines `boards_collections` without a recipes table.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:476` starts `chat_community.recipes`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:477` defines `channel_hub`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:730` defines `editorial_journal` without a recipes table.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:769` defines `gallery_showcase` without a recipes table.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:1550` through `1572` declares the four planned recipe roadmap entries.

## Existing Reusable Systems

### Recipe/catalog spine

Use this for every new recipe:

- `diversityCatalog.cjs`: compiler truth for recipe key, modes, variants, starters, `allowedDesignControls`, `regionPolicy`, `primitiveBindings`, `setupChecklist`, and `suggestedObjects`.
- `builderPresentationCatalog.cjs`: owner-facing recipe copy, examples, visuals, support-system capabilities, variants, starters, and roadmap copy.
- `builderCatalog.cjs`: merges compiler truth with presentation metadata. Adding recipes here should be data-driven, not React-condition-driven.
- `compiler.cjs`: emits manifest recipe identity, runtime region policy, command panel slot, design tokens, starter structures, and behavior policies.
- `recipeInstanceService.js`: stores durable `verse_recipe_instances` rows, hashes recipe starter structure for drift checks, and stamps recipe-origin metadata where applicable.

### Resource system spine

Current resource core supports:

- Resource types: `link`, `text`, `file`, `image`, `pdf`.
- Resource visibility: `owner_only`, `members`, `public`.
- Generic library scope: `verse` with `scope_id = null`.
- Runtime scopes already implemented: `channel`, `open_hours`, `open_hours_cadence`, `hearth`.
- Generic create/list/update/archive/delete/link/detach routes under `/verses/:id/resources`.
- Permission-gated file access route: `/verses/:id/resources/:resourceId/access`.
- Command Panel Resources provider.
- Official resource packs with placement intents.

Resource scope evidence:

- `backend-logic/verseArch/resources/verseResourceSchemas.js:26` lists the allowed `RESOURCE_SCOPE_TYPES`.
- `backend-logic/verseArch/resources/verseResourceService.js:615` through `653` implements the core attach path.
- `backend-logic/verseArch/resources/verseResourceService.js:709` through `733` implements scope reads.
- `backend-logic/verseArch/resources/verseResourceService.js:746` through `801` shows the existing Open Hours and Hearth adapters.
- `backend-logic/verseArch/resources/verseResourceRoutes.js:16` through `27` defines core resource routes.
- `backend-logic/verseArch/resources/verseResourceRoutes.js:33` defines the Channel Hub channel resource read route.
- `backend-logic/verseArch/resources/verseResourceRoutes.js:42` through `45` defines the Open Hours and Hearth resource routes.
- `backend-logic/verseArch/resourcePacks/resourcePackPlacementResolver.js:76` through `131` maps placement intents such as `verse.library`, `open_hours.main`, `hearth.main`, and `channel.default` to concrete resource scopes.

Important constraint: future scope types are rejected unless added to the backend and frontend allow-lists. Do not write ad hoc scope strings directly into `verse_resource_links`.

## Archetype Profiles

## 1. `media_social` / Media Community

Current compiler profile:

- Purpose: fast visual feed with discovery-forward posture.
- Best use: media societies, public visual communities, trend-led worlds.
- Default surface: `feed`.
- Default style: `social_dark`.
- Default feed family: `image_dominant`.
- Feed sort: `trending`, with `latest` also allowed.
- Features: boards off, chat room on, discovery rail on, gathering off.
- Region policy: three-region layout:
  - left: identity
  - center: primary content / media feed
  - right: discovery rail
- Content posture: `media-first`.
- Interaction model: `discovery`.
- Planned roadmap recipe: `Discovery Loop`.

What this archetype entails:

Media Social is for high-velocity visual participation. The recipe should make the feed feel alive from day one: visual prompts, trending loops, featured drops, lightweight reactions, and discovery curation. Chat exists, but it should stay auxiliary; if the recipe starts feeling like rooms/channels, it belongs under `chat_community` instead.

Good recipe directions:

- `discovery_loop`: a visual feed with a rotating discovery rail, owner-featured posts, and weekly/daily media prompts.
- `drop_cycle`: a media drop recipe where members post around a theme and the surface highlights recent/trending drops.
- `creator_mood_feed`: an image-led community around fits, art, photography, or fan media.

Best reusable systems:

- Existing feed/media blocks and feed sort policy.
- Discovery rail posture already declared in the archetype.
- Prompt Engine if the recipe needs visual challenges or recurring prompts.
- Command Panel Resources for rules, style guides, theme briefs, prompt banks, and creator references.
- Resource packs for starter media guidelines and owner checklists.
- Optional light chat/drawer behavior from the base archetype, but avoid Channel Hub-style room/channel structure unless creating a separate Chat Community recipe.

Resource attachment recommendation:

- MVP: use `verse.library` only. This supports style guides, challenge briefs, rules, prompt banks, and example links without adding scope complexity.
- If the runtime needs a dedicated shelf: add a new recipe scope such as `media_feed/main`.
- If the recipe creates first-class challenge/cycle entities: add an entity scope such as `media_challenge/<challengeId>` with an ownership gate and cleanup hook. Do not use generic attach directly for entity ids without validation.

Planner note:

This is a medium-complexity recipe if it stays feed/discovery-only. It becomes higher complexity if it introduces scheduled challenges, scoring/trending logic, or new media curation tables.

## 2. `boards_collections` / Collection Verse

Current compiler profile:

- Purpose: collection-first board world with supporting feed context.
- Best use: moodboards, archives, collection spaces, reference worlds.
- Default surface: `board`.
- Default style: `gallery`.
- Default feed family: `image_dominant`.
- Feed sort: `latest`, with `trending` also allowed.
- Features: boards on, chat room off, discovery rail on, gathering off.
- Region policy: three-region layout:
  - left: navigation
  - center: board canvas
  - right: collection metadata
- Content posture: `collection-first`.
- Interaction model: `curation`.
- Planned roadmap recipe: `Reference Library`.

What this archetype entails:

Boards / Collections is the most resource-adjacent of the four. The product promise should be durable organization: boards, tags, notes, references, metadata, and curated sets. It should feel like an archive or working reference library, not a feed with a board tab.

Good recipe directions:

- `reference_library`: tagged boards, collection metadata, owner-curated starter boards, and resource-pack import.
- `moodboard_studio`: visual boards for projects, color/material references, and notes.
- `archive_room`: a quieter archive with curated categories, provenance notes, and collection stats.

Best reusable systems:

- Existing board surfaces and board route posture.
- Resource Core and Resource Packs.
- Command Panel Resources for importing starter reference packs.
- Design Primitive with gallery/archival presets.
- Discovery rail as a secondary "recently added / related collections" surface.

Resource attachment recommendation:

- MVP: use `verse.library` plus existing boards as the primary visible organization. This avoids schema expansion while proving the recipe.
- Stronger version: add a `board/<boardId>` or `collection/<collectionId>` resource scope. This is the cleanest long-term fit, because a Reference Library needs resources attached to specific boards/collections, not just the verse-wide library.
- Required if adding board scopes:
  - Add `board` or `collection` to backend and frontend `RESOURCE_SCOPE_TYPES`.
  - Add board ownership validation before attach, mirroring the Open Hours cadence ownership gate.
  - Add cleanup when a board/collection is archived/deleted.
  - Extend resource pack placement resolver with intents like `board.default` or `board.named:<slug>`.

Planner note:

This is probably the highest-risk of the four because it touches the current boards model. Earlier context reports flagged boards as post-oriented and not yet a clean resource collection layer. If the first recipe wave needs speed, keep Reference Library as a verse-library-plus-board-presentation MVP first.

## 3. `editorial_journal` / Editorial Verse

Current compiler profile:

- Purpose: reader-first publishing world with slower, cleaner rhythm.
- Best use: journals, magazines, essays, publishing spaces.
- Default surface: `feed`.
- Default style: `editorial`.
- Default feed family: `text_only`.
- Feed sort: `latest` only.
- Features: boards off, chat room off, discovery rail off, gathering off.
- Region policy: one-region layout:
  - center: reader
- Content posture: `publishing-first`.
- Interaction model: `reading`.
- Onboarding requires bio.
- Planned roadmap recipe: `Reader`.

What this archetype entails:

Editorial Journal should be the quietest recipe family. Its value is typography, pacing, authorship, issue/index structure, and durable reading. Avoid chat, discovery rails, heavy reactions, or high-velocity prompts unless they directly support writing cadence.

Good recipe directions:

- `reader`: a clean longform journal with author identity, latest essays, and a reader-first index.
- `field_notes`: dated posts, small publication memory, optional source/resource links.
- `small_magazine`: multi-author editorial collection with issue-style groupings.

Best reusable systems:

- Existing feed/post substrate for text content.
- One-region reader layout already declared.
- Design Primitive with editorial typography/surface controls.
- Resource Library for citations, source documents, reading lists, author notes, and downloadable PDFs.
- Optional Prompt Engine only for writing prompts or author check-ins, not member participation by default.

Resource attachment recommendation:

- MVP: use `verse.library` only. It is enough for source lists, editorial guidelines, downloads, and related reading.
- If article-level resources become important: add a scoped placement such as `article/<postId>` or `publication_piece/<pieceId>`. This must validate the post/piece belongs to the verse before attach.
- If issue-style groupings are created: add `issue/<issueId>` only after an issue entity exists. Do not invent `issue` scope before the lifecycle exists.

Planner note:

This is likely the lowest-complexity recipe to ship first. It can be mostly catalog, compiler, design, and frontend route/presentation work with Resource Library support through `verse.library`.

## 4. `gallery_showcase` / Gallery Verse

Current compiler profile:

- Purpose: showcase-first visual verse with roomy presentation.
- Best use: portfolios, galleries, visual showcases, archives.
- Default surface: `feed`.
- Default style: `minimal`.
- Default feed family: `image_dominant`.
- Feed sort: `trending`, with `latest` also allowed.
- Features: boards on, chat room off, discovery rail off, gathering off.
- Region policy: one-region layout:
  - center: gallery
- Content posture: `showcase-first`.
- Interaction model: `showcase`.
- Planned roadmap recipe: `Showcase Wall`.

What this archetype entails:

Gallery Showcase is not "fast media social." It should feel curated, spacious, and intentional. The recipe should frame works, portfolios, exhibits, collections, artist/designer identity, and optional boards. Conversation and discovery are deliberately absent.

Good recipe directions:

- `showcase_wall`: a spacious portfolio/gallery wall with featured works and curated sets.
- `exhibit_room`: a small exhibit with intro text, work sequence, and supporting resources.
- `portfolio_archive`: a durable archive of projects with boards as collections.

Best reusable systems:

- Existing image-dominant feed/gallery blocks.
- Board support for curated sets.
- Design Primitive with minimal/gallery controls.
- Resource Library for press kits, PDFs, project notes, asset credits, commission terms, and downloadable materials.
- Resource Packs for gallery starter kits.

Resource attachment recommendation:

- MVP: use `verse.library` for press kits, credits, downloads, and creator notes. Keep primary artwork as posts/media, not generic resources.
- If the recipe has an exhibit entity: add `exhibit/<exhibitId>` with ownership validation and cleanup.
- If the recipe has individual work pages: add `work/<workId>` or `showcase_item/<itemId>` only after the work entity is defined. Do not overload Resource Core as the primary gallery content database.
- If boards become the exhibit grouping: reuse a future `board/<boardId>` scope rather than creating both `board` and `exhibit` for the same object.

Planner note:

This is low-to-medium complexity if it stays gallery/feed/boards plus verse-library resources. It becomes medium/high if it introduces first-class exhibit/work entities.

## Resource Attachment Playbook For New Recipes

Use this decision tree for each recipe:

1. Does the recipe only need general shared materials?
   - Use `verse.library`.
   - No new resource scope, route, schema, or runtime adapter needed.
   - Add a recipe-compatible official resource pack if starter materials matter.

2. Does the recipe need materials shown in a recipe-local runtime shelf?
   - Add one scope type, usually `<recipe_key>` or `<surface_key>`.
   - Use `scope_id = "main"` for singleton recipe surfaces.
   - Add backend schema/client allow-list entries.
   - Add backend read route and service helper.
   - Reuse `RecipeResourceMaterials.jsx` if the UI is a compact materials shelf.
   - Extend Command Panel placement labels/actions.
   - Add frontend and backend contract tests.

3. Does the recipe need materials attached to a specific live entity?
   - Add an entity-scoped resource scope only after the entity exists.
   - Validate ownership before attach.
   - Add cleanup when the entity is archived/deleted.
   - Extend resource pack placement resolver with stable placement intents.
   - Follow the `open_hours_cadence` pattern, not the generic link path alone.

4. Does the recipe use resources as primary content?
   - Reconsider. Resource Core is a library/materials system, not the primary feed/gallery/board content store.
   - Primary posts, works, boards, articles, prompts, and cadence runs should remain recipe/domain objects that can link to resources.

## Recommended Build Order

1. `editorial_journal.reader`
   - Lowest system risk.
   - Can ship with `verse.library` only.
   - Mostly catalog, presentation, design, reader route, and existing feed/post behavior.

2. `gallery_showcase.showcase_wall`
   - Also low/medium risk if primary artwork stays in feed/media and boards.
   - Use `verse.library` for support materials.
   - Add exhibit/work scopes only after actual exhibit/work entities exist.

3. `media_social.discovery_loop`
   - Medium risk.
   - Feed and discovery are already natural fits.
   - Complexity depends on whether visual challenges, prompts, or ranking loops are first-class.

4. `boards_collections.reference_library`
   - Highest strategic fit for resources, but also highest integration risk.
   - Best long-term resource-scope candidate is `board/<boardId>` or `collection/<collectionId>`.
   - Consider an MVP that uses `verse.library` and current boards before expanding board-resource linking.

## Implementation Checklist For Each New Recipe

For each recipe, the planner should require:

1. Compiler catalog entry under the owning archetype in `diversityCatalog.cjs`.
2. Presentation metadata in `builderPresentationCatalog.cjs`.
3. Recipe capabilities/support systems declared through the existing capability vocabulary, adding only missing vocabulary keys when necessary.
4. Mode/variant/starter decisions:
   - Keep modes structural, not owner toggles.
   - Keep variants as posture/default bundles.
   - Keep starters as launch structure and first-run task sets.
5. Recipe-safe `allowedDesignControls`.
6. `regionPolicy` that clearly replaces or narrows the archetype base layout.
7. Optional `primitiveBindings` only when using real reusable primitives such as Prompt Engine, cadence, ambient, or traces.
8. Runtime/frontend block choice:
   - Reuse existing feed/board/gallery/reader blocks where possible.
   - Add a new block only when the recipe has a genuinely new primary surface.
9. Resource integration choice:
   - `verse.library` only, or
   - singleton runtime scope, or
   - entity-scoped attachment with ownership gate and cleanup.
10. Official resource pack decision:
   - Generic pack reuse,
   - recipe-specific pack,
   - or defer packs until runtime behavior is stable.
11. Tests:
   - catalog materialization,
   - compiler/preview contract,
   - resource scope contract if adding scopes,
   - command panel contract,
   - targeted frontend contract/visual proof if adding UI.

## Key Cautions

- Do not add new resource scope strings only in resource packs or UI. The backend and frontend validators reject unknown scopes.
- Do not let entity-scoped resource links attach without verifying the entity belongs to the verse.
- Do not use Resource Core as the main content store for feeds, boards, articles, works, prompts, or rituals.
- Do not copy Channel Hub rails into non-chat recipes. The catalog already treats recipe region policy as the structural boundary.
- Do not add migrations for small Supabase changes unless the change is critical/high-impact; repo instructions prefer direct SQL for small/medium Supabase migrations.
- Do not claim a recipe is fixed/complete without file evidence and at least one concrete verification step.

## Bottom Line

The four remaining recipe-less archetypes are not empty concepts; they already have strong base postures and roadmap names. The safest next wave is:

- `Reader` for `editorial_journal`
- `Showcase Wall` for `gallery_showcase`
- `Discovery Loop` for `media_social`
- `Reference Library` for `boards_collections`

For Resource Library integration, start every recipe with `verse.library`. Add recipe-specific scopes only when the runtime truly needs a local materials shelf, and add entity scopes only when that entity has a real lifecycle, ownership gate, and cleanup path.
