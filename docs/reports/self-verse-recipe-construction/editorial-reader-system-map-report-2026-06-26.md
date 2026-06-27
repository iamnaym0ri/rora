# Editorial Reader Recipe System Map Report

Date: 2026-06-26

Source recipe definition: `docs/parking2.md`

Target recipe: `editorial_journal.reader`

Status: planning map only. No runtime implementation or database changes were made in this pass.

## 1. Executive Verdict

`editorial_journal.reader` should be implemented as a recipe overlay on the existing `editorial_journal` archetype, not as a new archetype and not as a new content system.

The MVP can use the current platform primitives:

- recipe catalog plus compiler manifest output for recipe identity, starter topics, setup checklist, layout, design controls, and recipe instance persistence
- existing `rora_posts` / Feed V2 substrate for Reader "works"
- existing `verse.library` Resource Core scope for PDFs, links, text notes, and reference materials
- existing subaccount profile identity for author/curator display name, bio, avatar, and links where policy allows
- existing `verse-post` share routing for work shares, with a small Reader metadata projection improvement recommended
- existing command panel provider architecture, plus one Reader-specific provider registration

Expected DB migration posture:

- No new `works` table for MVP.
- No new resource scopes for MVP.
- No topic table for MVP.
- No article/issue/source lifecycle tables for MVP.
- No durable migration file is expected unless live verification proves an existing RPC or table cannot preserve Reader metadata.

The main implementation risk is not storage. The live schema already shows `rora_posts.metadata`, `content_family`, `layout_family`, and related Feed V2 columns. The risk is contract shape: the create/update endpoints currently replace post metadata with aesthetic-only keys, and `GET /verses/feed/item` returns a whitelisted post shape that omits metadata. Reader needs validated metadata to survive create/update and appear in the Reader View.

## 2. Recipe Boundary From The Brief

The brief defines Reader as the first production recipe for `editorial_journal`, with key `reader` and display name `Reader` (`docs/parking2.md:1`, `docs/parking2.md:15`). Its promise is a polished publishing archive for written works, PDFs, sources, and author references (`docs/parking2.md:11`).

Required MVP surfaces and behaviors:

- Reader-first landing surface, author/publication profile header, Works index, topics, text-heavy work cards, `verse.library` resources, owner setup checklist, empty states, shareable works/archive, and mobile-readable layout (`docs/parking2.md:124`).
- No chat, comments as primary behavior, issue lifecycle, peer review, citation graph DB, DOI-like IDs, advanced search, or article/issue resource scopes (`docs/parking2.md:140`).
- Works may be represented on the existing post/feed substrate and should avoid a separate `works` table unless current systems cannot support it (`docs/parking2.md:367`).
- Topics should use starter structure, existing metadata, or tags/post labels first (`docs/parking2.md:406`).
- Resources must use `verse.library` only, avoiding `article/<postId>`, `issue/<issueId>`, `reader/main`, and similar scopes (`docs/parking2.md:457`).
- Verification must cover create, setup checklist, author bio, first work, first resource, archive home, works index, Reader View, Reference Shelf visibility, share route, archived/removed resources, and private/member file access (`docs/parking2.md:904`).

## 3. Current System Fit

### 3.1 Archetype Catalog

`editorial_journal` already has the correct base posture:

- default surface `feed`
- style profile `editorial`
- layout preset `one_region`
- feed family `text_only`
- default sort `latest`
- chat, boards, discovery, and gathering disabled
- one center region with role `reader`

Evidence: `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:730`.

This means Reader should add a `recipes.reader` entry under `editorial_journal`, not alter the base archetype. The base archetype remains the recipe-less fallback.

### 3.2 Builder Presentation

The creator already presents `editorial_journal` as "Editorial Verse" for quiet publishing and reading (`backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:223`). The roadmap already lists `Reader` as a planned recipe (`backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:1562`).

Implementation should move Reader from planned roadmap into live recipe metadata:

- add `RECIPE_PRESENTATION.reader`
- add variant copy for `research_archive`, `independent_journal`, and `project_archive`
- add starter copy, support systems, and capability keys
- remove or reduce the `editorial_journal` planned count once Reader is live

### 3.3 Compiler Runtime

The compiler already serializes core recipe fields:

- `allowedDesignControls`
- `firstRunTasks`
- `primitiveBindings`
- `setupChecklist`
- `suggestedObjects`
- `starterStructure`

Evidence: `backend-logic/verseArch/templateCompiler/compiler.cjs:820`.

The compiler also lets a recipe override the archetype region policy (`backend-logic/verseArch/templateCompiler/compiler.cjs:1236`). Reader should use that path to declare a one-region reader archive policy.

Current issue: route assembly for `editorial` mode emits `navbar`, `verseIdentity`, and generic `feed` (`backend-logic/verseArch/templateCompiler/compiler.cjs:1994`). That is enough for a fallback, but not enough for the desired Archive Home, Works Index, topic chips, Reference Shelf, and restrained work cards. Reader should add a recipe-specific archive feature or replace the generic feed feature for this recipe.

### 3.4 Command Panel

The command panel provider chain is extensible by recipe key. Adding a future recipe is intended to be one provider file plus one registry line (`rora-frontend/src/commands/providers/recipeProviderRegistry.js:9`). Global resources and member providers already run for self-verses (`rora-frontend/src/commands/commandRegistry.js:140`).

Current issue: compiler command panel capabilities hard-enable moderation/support/stats/design/setup/diagnostics only for `channel_hub` or `single-room` recipes (`backend-logic/verseArch/templateCompiler/compiler.cjs:966`). Reader is neither. Without an adjustment, setup/design/moderation/runtime commands may be filtered out even if providers exist.

Planner requirement:

- update the compiler to derive command panel capabilities from declared recipe capabilities or a recipe `commandPanelCapabilities` field
- include `resources`, `recipe`, `setup`, `design`, `moderation`, `owner`, `navigation`, and `verse`
- do not expose chat/community command groups as primary Reader controls

## 4. Data Model Map

### 4.1 Works

Reader "works" should be stored as `rora_posts` verse posts for MVP.

The live schema snapshot shows `rora_posts` already has:

- `text_content`
- `media`
- `hashtags`
- `visibility`
- `metadata`
- `verse_type`
- `verse_id`
- `content_family`
- `layout_family`
- `focus_mode`

Evidence: `Rora Vault/00 Generated/database-schema.md:1160`.

The existing post RPC wrappers already pass Feed V2 fields:

- `createVersePost` passes `p_metadata`, `p_content_family`, `p_layout_family`, `p_focus_mode`, `p_composition_mode`, and `p_video_duration_class` (`backend-logic/shared/sharedModels.js:276`)
- `updateVersePost` does the same for update (`backend-logic/shared/sharedModels.js:336`)

Required Reader work projection:

```js
metadata.reader = {
  kind: "work",
  title,
  excerpt,
  topic,
  topicKey,
  featured,
  publishedAt,
  resourceIds,
  coverResourceId,
  sourceLabel
}
```

Recommended stored post fields:

- `text_content` / `caption`: body or description text
- `hashtags`: topic tags for cheap lane/topic filtering
- `content_family`: `text_only`
- `layout_family`: `stack` or closest allowed text/card layout
- `focus_mode`: reader-safe value from current allowed set
- `metadata.reader`: title, excerpt, topic, featured, resource ids

Do not use `verse_resources` as the primary content store. Resources support the archive; works remain posts.

### 4.2 Longform Length Risk

The current create path reads `meta.caption` and writes it as the post caption (`backend-logic/verseArch/verseService.js:11783`). Update schema caps caption-like fields at 2000 in some paths. The DB column is `text`, but the service/RPC/UI contract needs verification before assuming true longform bodies can be stored directly in `text_content`.

Planner options:

1. MVP body-as-caption if product accepts short/medium written entries.
2. Store full Reader body in `metadata.reader.body` and keep caption as excerpt, if RPC metadata size and moderation handling are acceptable.
3. Add a Reader-specific work endpoint/service wrapper that writes full body to `text_content` without the social caption assumptions.

Recommended: add a narrow Reader work adapter rather than bending the aesthetic post creator UI. It can call existing model/RPC functions while validating Reader metadata.

### 4.3 Topics

No topic table is needed for MVP.

Use a layered topic model:

- catalog starter topics in recipe `suggestedObjects.readerTopics`
- selected preset in recipe starter/config
- post hashtags for filterable topics
- `metadata.reader.topic` and `metadata.reader.topicKey` for display/projection

Starter presets from the brief:

- `research_archive`: Papers, Sources, Notes, Literature, Reports
- `independent_journal`: Essays, Letters, Reviews, Field Notes, Updates
- `project_archive`: Documentation, Decisions, References, Reports, Changelog

The brief explicitly says these are starter presets, not separate systems (`docs/parking2.md:779`).

### 4.4 Featured Works

No featured table is needed for MVP.

Preferred representation:

- `metadata.reader.featured = true`
- optional `metadata.reader.featureRank`
- optional starter placeholder in `suggestedObjects.featuredWorkSlots`

Required logic:

- owner-only feature/unfeature action
- ensure only Reader-owned posts in the same verse can be featured
- archive home sorts featured works before latest works or shows a compact featured section

Fallback if feature/unfeature is not implemented in v1:

- omit the featured UI and keep the setup task as pending/unavailable, rather than pretending a featured system exists

### 4.5 Author / Curator Profile

Use existing subaccount profile data for MVP.

Current service code already normalizes profile fields such as `displayName`, `bio`, `pfp`, links, and metadata with caps/policy controls (`backend-logic/verseArch/verseService.js:5196`). The Reader author/curator should not introduce a separate `authors` table.

Recommended profile model:

- archive title/description from verse builder config or compiled manifest
- author display name/bio/avatar from owner subaccount profiledata
- optional credentials/context in `profiledata.metadata.readerCredentials` only if policy allows that metadata field

Future multi-author support should wait until the existing identity/subaccount model can represent it cleanly.

## 5. Resource System Map

Reader should attach to Resource Core through `verse.library` only.

Existing Resource Core support:

- supported scopes include `verse`, `channel`, `open_hours`, `open_hours_cadence`, and `hearth` (`backend-logic/verseArch/resources/verseResourceSchemas.js:26`)
- `verse` scope omits `scope_id`, matching the recipe's `verse.library` requirement (`backend-logic/verseArch/resources/verseResourceSchemas.js:34`)
- resource routes already support list/create/get/access/update/archive/delete/link/detach (`backend-logic/verseArch/resources/verseResourceRoutes.js:16`)
- resource types include `link`, `text`, `file`, `image`, and `pdf` (`backend-logic/verseArch/resources/resourceTypeRegistry.js:11`)
- file-backed resources can return signed private access (`backend-logic/verseArch/resources/verseResourceService.js:400`)
- resource listing supports `scope_type` filters (`backend-logic/verseArch/resources/verseResourceSchemas.js:91`)

Reader Reference Shelf should:

- call `GET /verses/:id/resources?scope_type=verse`
- show active resources only by default
- let owners add link/text/pdf/file via the existing command panel resources section
- rely on Resource Core for visibility, signed URLs, archive/delete, moderation, and access control

Do not add:

- `article/<postId>`
- `publication_piece/<pieceId>`
- `issue/<issueId>`
- `reader/main`
- `source/<sourceId>`

If per-work attachments are needed in MVP, store `metadata.reader.resourceIds` on the post and verify each resource belongs to the same verse before rendering. Do not create Resource Core scopes for that.

## 6. Resource Pack Map

Official starter packs are code-config, not DB source tables (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:1`). The existing generic pack already uses `verse.library` placements only and is compatible with any recipe (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:21`).

The placement resolver already maps `verse.library` to `{ scopeType: "verse", scopeId: null }` (`backend-logic/verseArch/resourcePacks/resourcePackPlacementResolver.js:82`).

Recommended new pack:

```txt
slug: reader-reference-starter-kit
compatibleArchetypes: ["editorial_journal"]
compatibleRecipeKeys: ["reader"]
placements: [{ intent: "verse.library" }]
items:
- Owner note: How to structure this archive
- Text note: Source log template
- Link: Example citation/reference placeholder
- Text note: First publication checklist
```

No placement resolver change is needed if every item uses `verse.library`.

## 7. Frontend Runtime Map

### 7.1 Archive Home / Works Index

Do not ship Reader on the generic social feed UI unchanged.

The generic `feed` feature can provide fetching behavior and post data, but Reader needs a recipe-specific archive presentation:

- archive/publication header
- author/curator profile strip
- topic chips
- featured works
- latest works
- compact Works index
- Reference Shelf
- quiet empty states

Recommended component:

- add `readerArchive` block or equivalent feature type
- register it in `rora-frontend/src/blocks/blockPayload.js`
- emit it from compiler only for `editorial_journal.reader`
- have it use `/verses/feed` with `contentFamily=text_only` and `verseId`
- have it use `/verses/:id/resources?scope_type=verse` for Reference Shelf

The feed list response keeps the full post object and aliases Feed V2 fields (`backend-logic/verseArch/verseService.js:10084`), so archive cards can consume `post.metadata.reader` if create/update preserves it.

### 7.2 Reader View

There is already a `VerseReaderBlock` registered as `verseReader` (`rora-frontend/src/blocks/blockPayload.js:22`). It fetches `/verses/feed/item` and renders a quiet article view (`rora-frontend/src/blocks/features/verseReaderBlock.jsx:42`).

Required enhancements:

- show `metadata.reader.title`, `excerpt`, `topic`, and `publishedAt`
- show associated resources from `metadata.reader.resourceIds` if implemented
- show general archive resources only when per-work mapping is absent
- support share action for `verse-post`
- use desktop and mobile typography-safe layout
- avoid comments/reactions as dominant UI

Backend blocker: `GET /verses/feed/item` currently whitelists the response and omits `metadata` (`backend-logic/verseArch/verseService.js:11378`). Reader View needs metadata added to that response.

### 7.3 Owner Setup

The existing owner setup system persists per-user setup task completion in `verse_setup_tasks` (`backend-logic/verseArch/verseModel.js:3832`) and exposes it in `GET /verses/:id/recipeState` (`backend-logic/verseArch/verseService.js:16847`).

`OwnerSetupBlock` reads `manifest.recipe.firstRunTasks` / `rawPayload.verse.firstRunTasks` and persists completion through `COMPLETE_SETUP_TASK` (`rora-frontend/src/blocks/features/ownerSetupBlock.jsx:42`).

Reader should reuse this system with Reader task keys:

- `add-archive-description`
- `complete-author-bio`
- `choose-topics`
- `publish-first-work`
- `add-first-reference`
- `feature-work`
- `share-reader`

Potential frontend work:

- make `OwnerSetupBlock` copy less Channel Hub-specific in comments/class assumptions if needed
- mount it inside the Reader archive block or route if not already globally available
- wire intents to Reader commands where possible

## 8. Backend Logic Required

### 8.1 Catalog / Compiler

Add recipe definition:

- file: `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- location: under `editorial_journal.recipes.reader`
- include:
  - `defaultSurfaceKey: "feed"`
  - `defaultSurfaceLabel: "Archive"`
  - `defaultStarter`
  - variants/starter presets
  - setup checklist
  - suggested objects with starter topics
  - primitive bindings limited to resources/design/setup/feed/profile/share
  - one-region reader `regionPolicy`
  - design controls pinned to editorial-safe palettes, typography, density, and quiet navigation

Add presentation metadata:

- file: `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
- add recipe presentation, variant presentation, starter presentation, support-system capabilities
- update roadmap planned count

Add or adjust compiler feature emission:

- emit `readerArchive` for `recipeKey === "reader"`
- keep `verseIdentity`
- avoid messages/board/discovery features
- ensure default surface remains route-safe `feed`
- ensure command panel capabilities are declared from recipe metadata, not hardcoded to Channel Hub / single-room recipes

### 8.2 Work Create / Update

Current create/update problem:

- `createAestheticPost` parses `meta`, stores only aesthetic metadata keys, then calls `createVersePost` (`backend-logic/verseArch/verseService.js:11783`)
- `updateAestheticPost` similarly replaces metadata with aesthetic keys (`backend-logic/verseArch/verseService.js:11893`)
- `pickFeedV2Fields` already validates `contentFamily`, `layoutFamily`, `focusMode`, and related fields (`backend-logic/verseArch/verseService.js:3969`)

Required Reader logic:

- validate Reader work payload
- preserve Reader metadata under `metadata.reader`
- set `contentFamily: "text_only"`
- normalize topic into both metadata and hashtags
- preserve visibility
- prevent cross-verse resource IDs
- keep moderation hook behavior by passing meaningful text content
- avoid breaking the existing aesthetic post create/update contract

Recommended implementation shape:

- add a small Reader work schema/service/helper
- either expose a Reader-specific endpoint or add guarded `meta.reader` support to the existing create/update path only when runtime recipe key is `reader`
- do not change existing request/response contracts for non-Reader posts

### 8.3 Work Reads

Required read changes:

- include `metadata` in `GET /verses/feed/item` post response
- optionally shape `reader` projection for frontend convenience:

```js
reader: {
  title,
  excerpt,
  topic,
  featured,
  publishedAt,
  resourceIds
}
```

The list feed already returns `...post`, so metadata should be present there if the RPC/feed pool includes it (`backend-logic/verseArch/verseService.js:10084`).

### 8.4 Share

Existing share system supports `verse-post` (`backend-logic/shareArch/shareTypes.js:9`) and routes `verse-post` into `/verse/<verseSlug>/<defaultSurface>?focusPostId=<id>` (`backend-logic/shareArch/shareService.js:181`).

Shareability for verse posts is already visibility-gated to public posts (`backend-logic/shareArch/shareService.js:333`).

Recommended Reader share changes:

- no new share type
- for Reader posts, use `metadata.reader.title` for share title/slug
- use `metadata.reader.excerpt` or body excerpt for description
- keep destination as `verse-post`
- ensure Reader archive opens the correct reader view for `focusPostId`

The share model already selects `metadata` (`backend-logic/shareArch/shareModel.js:20`), but `buildVersePostPayload` does not use it today (`backend-logic/shareArch/shareService.js:454`).

### 8.5 Command Provider

Add Reader command provider:

- file: `rora-frontend/src/commands/providers/readerCommands.js`
- register in `recipeProviderRegistry.js`
- label in `RECIPE_LABELS`

Suggested commands:

- `reader:new-work`
- `reader:manage-topics`
- `reader:feature-work`
- `reader:edit-profile`
- `reader:open-references`
- `reader:share-archive`

Keep resource add/upload commands in the existing Resource provider. It already opens the Resources section and supports link/text/upload/import for managers (`rora-frontend/src/commands/providers/resourceCommands.js:41`).

## 9. Migration Decision

No migration is planned for MVP if these assumptions verify true on live DB/RPCs:

- `rora_posts.metadata` exists and can store bounded Reader metadata.
- `create_verse_post` and `update_verse_post` preserve the supplied metadata.
- `get_verse_post` / feed pool can return metadata.
- Feed V2 columns exist and accept `text_only`.
- `verse_recipe_instances` and `verse_setup_tasks` are already present.
- Resource Core tables and `verse` scope are applied.

Possible direct SQL only after verification:

- adjust `create_verse_post` / `update_verse_post` functions if they drop, overwrite, or fail to return metadata
- adjust `get_verse_post` function if it omits metadata needed by Reader detail views
- add a lightweight index only if topic filtering through metadata becomes slow after real data exists

Avoid these migrations for MVP:

- `reader_works`
- `reader_topics`
- `reader_authors`
- `reader_featured_works`
- new Resource Core scope types
- article or issue lifecycle tables

## 10. Planner Implementation Sequence

1. Catalog completion
   - Add `editorial_journal.recipes.reader`.
   - Add presentation/variant/starter metadata.
   - Compile catalog and verify creator sees Reader.

2. Runtime shell
   - Emit a Reader archive feature from compiler.
   - Register a frontend `readerArchive` block.
   - Render archive home, works index, topic chips, empty states, and Reference Shelf.

3. Work adapter
   - Add Reader work validation.
   - Preserve `metadata.reader`.
   - Force `contentFamily: "text_only"`.
   - Normalize topic to hashtags and metadata.
   - Add focused tests around non-Reader post contract preservation.

4. Reader View
   - Expand `/verses/feed/item` to include metadata.
   - Enhance `VerseReaderBlock` for title/topic/excerpt/resources/share.

5. Resource pack and shelf
   - Add official Reader starter pack using `verse.library`.
   - Wire Reference Shelf to existing Resource Core list/access paths.

6. Command panel and setup
   - Add Reader command provider.
   - Fix command panel capability gating.
   - Add Reader setup tasks and intents.

7. Share polish
   - Use Reader metadata for `verse-post` share title/description.
   - Ensure `focusPostId` opens Reader View in the archive shell.

## 11. Test And Verification Map

Minimum code-level tests:

- builder catalog includes `editorial_journal.reader`
- compile payload for Reader has one-region reader policy and no chat/board/discovery routes
- support systems resolve with labels, not raw missing metadata
- command provider registry includes `reader`
- command capability filter keeps Reader setup/design/resources commands visible
- Reader work schema accepts valid title/body/topic/resource ids and rejects oversized/unsafe metadata
- non-Reader post create/update contracts remain unchanged
- Resource pack registry validates new Reader starter pack

Minimum backend verification:

- create Reader Verse
- active recipe instance row exists
- setup tasks appear in recipeState
- create first work with `content_family = text_only`
- list feed returns the work under `contentFamily=text_only`
- feed item returns `metadata.reader`
- add link/text/pdf/file to `scope_type=verse`
- Reference Shelf hides archived/removed resources
- private/member files require authorized signed access
- public `verse-post` share resolves only for public works

Minimum frontend verification:

- desktop Reader archive nonblank
- mobile Reader archive single-column and readable
- empty archive, empty topic, and empty Reference Shelf states render
- publish-first-work and add-resource owner actions are reachable
- topic chips filter/group without layout shift
- Reader View opens from archive and from `focusPostId`
- no chat/community nav appears as a primary Reader surface

## 12. Known Risks And Decisions For Planner

Risk: longform body length.

Decision needed: whether Reader v1 supports true longform bodies or medium-length archive entries. If true longform is required, verify the post RPC and frontend editor before implementation.

Risk: metadata overwrite.

Decision: do not store Reader metadata through the current aesthetic-only metadata object without changing the path. Add a guarded Reader adapter or merge logic.

Risk: generic feed feels social.

Decision: build a Reader archive block that reuses feed data but not social feed presentation.

Risk: topics and featured works are metadata-backed.

Decision: acceptable for MVP. Do not add topic/featured tables until the product needs taxonomy management or cross-work editorial ordering.

Risk: per-work resources.

Decision: use `metadata.reader.resourceIds` only if needed. Do not create article resource scopes in MVP.

Risk: command panel filtering.

Decision: update compiler capability derivation before relying on Reader setup/resource commands.

## 13. Fixed / Partial / Deferred / Audit Mismatch

Fixed in this pass:

- None. This report is a planning artifact only.

Partially fixed:

- None. No code was changed.

Deferred to implementation:

- Reader catalog/presentation entry.
- Reader archive frontend block.
- Reader work create/update adapter.
- Metadata projection in feed item and share payload.
- Reader command provider and capability gating.
- Reader resource starter pack.

Audit mismatch:

- None found. The current system already matches the brief's preferred no-new-migration direction, but the post metadata contract needs implementation-time verification.
