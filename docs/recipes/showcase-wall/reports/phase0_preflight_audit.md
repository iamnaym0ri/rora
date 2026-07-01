# Showcase Wall Recipe Phase 0 Preflight Audit

Status: complete
Date: 2026-06-30
Branch: `main`
Commit: `a450a4c2`
Phase owner: preflight audit

## 0 Phase Context Packet

Phase 0 was run as a read-only preflight for the planned `gallery_showcase.showcase_wall` recipe build.

Source packet used:

- Phase instructions: `docs/parking3.md`
- Corrected blueprint path from user: `docs/blueprint.md`
- Corrected design spec path from user: `docs/designSpecs.html`
- Existing recon context: `docs/recipes/showcase_wall/reports/phase_minus1_recipe_definition_recon.md`
- Reader precedent reports under `docs/recipes/reader_archive/reports/`
- Current backend/frontend/catalog/compiler/source files in the repo

The phase instructions referenced paths under `docs/recipes/showcase-wall/blueprint.md` and `docs/recipes/showcase-wall/designSpecs.html`, but those files are not the authoritative source for this run. The user explicitly corrected the paths to the repo-root blueprint and design spec listed above.

Write scope honored:

- No backend code was changed.
- No frontend code was changed.
- No catalog/compiler files were changed.
- No tests were changed.
- No migration files were created.
- No live SQL was run.
- Only this report file was added under `docs/recipes/showcase-wall/reports/`.

## 1 Executive Verdict

Phase 0 passes. The repo is ready to enter Phase 1, but Phase 1 must start with the backend data contract. Showcase Wall cannot be honestly added at the frontend/catalog layer until `metadata.showcase` is preserved, validated, projected, and share-aware.

Current truth:

- `gallery_showcase` exists as an archetype.
- `showcase_wall` does not exist as a recipe.
- Current `gallery_showcase` compiles to the generic gallery route.
- The generic gallery route emits `verseIdentity`, `navbar`, and a cloned generic `feed` block inside the masonry layout.
- There is no dedicated `showcaseWall` block, no Showcase Work View, no Showcase metadata helper, and no Showcase command provider.

Primary blocker for the build:

- `metadata.showcase` cannot survive normal create/update flows today. Non-Reader post creation and update reconstruct metadata from aesthetic keys only. Reader is the only recipe with explicit metadata preservation, validation, projection, feed item hydration, and share enrichment.

Recommended next phase:

- Phase 1 should add a `showcaseMetadata.js` helper and wire it into `verseService.js` and `shareService.js`, following the Reader backend pattern with server-side recipe guards.

No schema/table/scope migration is required for the intended MVP.

## 2 What Showcase Wall Is

Showcase Wall is a recipe under:

- Archetype: `gallery_showcase`
- Recipe key: `showcase_wall`
- Full recipe id: `gallery_showcase.showcase_wall`

The blueprint defines it as a gallery-like self-verse surface for presenting visual work with context. It is not an image-first social feed and not a generic masonry feed skin.

The intended product behavior is:

- A wall/home view with featured works, curated ordering, sets/series, materials, and artist/gallery context.
- A work-level view that reads like a gallery object page, with title, statement, medium, year, credits, related materials, and share-safe visibility.
- Owner setup that helps the creator add works, attach materials, organize sets, feature a work, and share the gallery.
- Reader-like recipe data integrity using existing posts, media, visibility, Feed V2, Resource Core, share routes, focus-post routing, commands, and setup primitives.

Acceptance framing from the blueprint:

- If likes/comments/social feed behavior are removed, the surface should still be meaningful because title, statement, credits, materials, featured state, and sets carry the experience.
- If metadata is absent, the surface collapses into a generic image feed. That makes the metadata contract a Phase 1 prerequisite.

## 3 Hard Constraints

Hard constraints from the phase brief, blueprint, design spec, and current repo architecture:

- Keep the build within the existing Supabase-backed self-verse architecture.
- Preserve current request/response contracts unless a phase explicitly changes them.
- Do not add new database tables for the MVP.
- Do not add a new resource scope such as `work`, `exhibit`, or `showcase`.
- Use existing posts and media for works.
- Use existing post visibility for share/public access.
- Use Resource Core `verse.library` for materials.
- Use `focusPostId` and existing share route semantics for work-level entry.
- Use recipe-scoped server-side guards, not client-supplied recipe keys.
- Do not rely on generic feed cards for the finished Showcase surface.
- Keep implementation diffs phase-scoped and reviewable.
- For small/medium DB changes, this repo prefers direct live SQL, but this phase found no SQL requirement.

## 4 Current gallery_showcase Archetype Truth

`gallery_showcase` exists in `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`.

Observed current archetype facts:

- Label: `Gallery / Showcase`
- Default surface: `feed`
- Default style profile: `minimal`
- Default feed family: `image_dominant`
- Default feed sort: `trending`
- Allowed sorts: `trending`, `latest`
- Feature flags: boards enabled; chat, discovery, and gathering disabled
- Route modes: feed route mode `gallery`; board route mode `immersive`
- Content posture: `showcase-first`
- Region policy: one center region with role `gallery`
- Accepted block roles: `feed`, `board`, `identity`
- No `recipes` object exists under `gallery_showcase` today.

Important tension:

- The archetype default style profile is `minimal`, whose feed UI is list/stack.
- A separate `gallery` style profile exists and provides masonry/gallery-appropriate feed UI.
- The compiler route mode still emits a masonry layout for `gallery` route mode, but recipe-specific behavior should explicitly force the intended image-dominant/masonry/gallery defaults instead of relying on indirect defaults.

Builder presentation currently describes `gallery_showcase` as work-forward and close to a gallery wall, but the planned recipe remains only a roadmap entry:

- `builderPresentationCatalog.cjs` includes a planned `Showcase Wall` recipe for `gallery_showcase`.
- There is no active `showcase_wall` recipe definition in the diversity catalog.
- The static frontend fallback in `rora-frontend/src/verseBuilderCatalog.js` still describes only the base archetype.

Conclusion:

- Phase 2 should add the recipe to `gallery_showcase.recipes.showcase_wall` in `diversityCatalog.cjs`.
- Phase 2 should also update presentation, capability vocabulary, recipe roadmap, static frontend fallback, and compiler behavior so Builder does not expose stale or contradictory generic-gallery semantics.

## 5 Current Gallery Route / Runtime Truth

The compiler has Reader-specific branching but no Showcase branching.

Current compiler behavior:

- `compiler.cjs` resolves recipe definitions through `getRecipeDefinition`.
- `isReaderRecipe` is hardcoded by checking `resolvedRecipe?.key === 'reader'`.
- Reader recipes suppress generic boards/chat/discovery/gathering and force Reader-specific content/feed behavior.
- No equivalent `isShowcaseRecipe` exists.

Current route generation:

- Editorial route mode emits `navbar`, `verseIdentity`, and a generic `feed` block.
- Gallery route mode emits the same generic `verseIdentity`, `navbar`, and cloned generic `feed` block inside `buildMasonryLayout`.
- Reader route generation emits a dedicated `readerArchive` feature and avoids the generic feed surface.

Current block/runtime registration:

- `aesthetic_club.cjs` allowlists `readerArchive`, but not `showcaseWall`.
- `rora-frontend/src/blocks/blockPayload.js` imports/registers Reader blocks, but not Showcase blocks.
- `rora-frontend/src/Verse.jsx` treats `readerArchive` as a full-bleed self-verse block, but has no Showcase equivalent.

Conclusion:

- Generic gallery compilation is not enough for the recipe. It normalizes Showcase into a generic masonry feed.
- Phase 2 must add a recipe-aware compiler branch that emits `showcaseWall`.
- Phase 3 must add a dedicated full-bleed frontend block and work adapter.

## 6 Feed / Media / Post Contract Findings

Feed V2 already supports the primitives Showcase needs:

- Content family includes `image_dominant`.
- Layout family includes `masonry`.
- Focus mode includes `gallery`.
- Posts already carry media, text, visibility, metadata, and Feed V2 fields.

Current feed list path:

- `/verses/feed` builds a pool from the self-verse feed model.
- Each page item is passed through `withFeedV2Aliases`.
- The Reader path then performs an additional metadata/visibility fetch because the self-verse feed-pool RPC does not project `metadata` or `visibility`.
- Only Reader gets that enrichment today.

Current feed item path:

- `/verses/feed/item` whitelists fields for the response.
- Reader items get a direct `metadata`, `visibility`, and `reader` projection patch.
- Non-Reader responses do not consistently expose raw metadata or visibility from this path.

Current post create path:

- Reader creates look for `meta.reader` only when the manifest guard confirms the Reader recipe.
- Non-Reader create builds metadata only from aesthetic keys such as `primaryAesthetic`, `vibeTags`, `style`, `allowComments`, `allowRemix`, `contentWarning`, and `seed`.
- Arbitrary `metadata.showcase` or `meta.showcase` is not preserved.

Current post update path:

- Reader updates merge-preserve `metadata.reader` because the update RPC replaces the metadata column.
- Non-Reader update again reconstructs metadata from aesthetic keys only.
- Any future `metadata.showcase` would be lost on normal edits unless Phase 1 adds merge-preservation.

Conclusion:

- The post/feed/media substrate is sufficient.
- The Showcase-specific metadata contract is missing and must be implemented before catalog/frontend work can be trusted.

## 7 metadata.showcase Readiness

Current readiness: not ready.

Required MVP metadata shape from the blueprint:

```js
metadata.showcase = {
  kind: 'work',
  title,
  statement,
  medium,
  year,
  series,
  credits,
  featured,
  displayOrder,
  publishedAt,
  resourceIds,
  coverResourceId
}
```

Blueprint optional fields that are low-risk if Phase 1 implements them with caps:

- `client`
- `location`
- `dimensions`
- `processNote`

Current repo blockers:

- No `backend-logic/verseArch/recipes/showcaseMetadata.js` helper exists.
- `verseService.js` imports only Reader recipe metadata helpers.
- Create post does not normalize or persist `showcase`.
- Update post does not merge-preserve `showcase`.
- Feed list does not project `showcase`.
- Feed item does not project `showcase`.
- Share payload does not build Showcase share fields.

Recommended Phase 1 behavior:

- Accept Showcase metadata only under server-confirmed `manifest.recipe.key === 'showcase_wall'`.
- Strip unknown fields.
- Enforce string length caps.
- Coerce booleans and finite numeric order.
- Normalize ISO-like dates or null them.
- Validate `resourceIds` and `coverResourceId` against same-verse resources.
- Preserve existing `metadata.showcase` on unrelated edits.
- Project a safe top-level `showcase` object on feed list and feed item.
- Include enough `visibility` data for the frontend adapter and public share guard.

## 8 Reader Pattern To Reuse

Reader is the correct implementation precedent.

Reusable backend pattern:

- `backend-logic/verseArch/recipes/readerMetadata.js` is DB-free and accepts same-verse resource validation as an injected function.
- It normalizes/caps fields, strips unknowns, validates resource ids, exposes a server-side manifest guard, projects safe feed metadata, and builds share-specific fields.
- `verseService.js` uses Reader helper functions only after checking the actual self-verse manifest.
- Reader feed list performs batch metadata/visibility enrichment because the feed-pool RPC does not include those columns.
- Reader feed item applies direct metadata/visibility projection.
- Reader create/update preserve recipe metadata while avoiding schema changes.

Reusable frontend pattern:

- `readerArchiveBlock.jsx` is a dedicated full-bleed recipe block, not a generic feed card wrapper.
- `readerWork.js` accepts top-level projected recipe metadata first, raw metadata second, and generic fallback last.
- `ReaderComposer.jsx` creates/edits existing posts and sends `meta.reader`.
- `ReaderReferenceShelf.jsx` uses Resource Core `verse.library` and avoids signed URL leakage.
- `verseReaderBlock.jsx` uses `/verses/feed/item` and hydrates resources through Resource Core for modal entry.

Reusable catalog/compiler pattern:

- Reader defines a recipe overlay in `diversityCatalog.cjs`.
- Reader compiler behavior emits a dedicated route feature.
- Reader block registration is asserted by catalog/compiler tests.
- Reader command provider uses a runtime action bridge rather than inventing unhandled command intents.

Conclusion:

- Phase 1 should clone the shape of Reader backend data handling.
- Later phases should clone the same catalog/compiler/frontend/commands testing posture, not the exact text-only behavior.

## 9 Resource Core / Materials Findings

Resource Core is sufficient for Showcase materials.

Current backend facts:

- Supported scopes include `verse`, `channel`, `open_hours`, `open_hours_cadence`, and `hearth`.
- `verse` scope supports `scope_id = null`.
- `verse.library` already resolves to `{ scopeType: 'verse', scopeId: null }`.
- `listResourcesForVerse` filters by verse id, status, moderation state, type, visibility, and optional ids.
- `getResourceById` is verse-fenced.
- `getResourceAccess` permission-gates before minting a signed URL.

Current frontend facts:

- Resource client helpers already support list, create/upload, get, and access endpoints.
- Shared material shelf code exists, but its default attach helpers stringify `scopeId`. For `verse.library`, Showcase should avoid accidentally sending `"null"` as a string by either overriding attach behavior or using a dedicated shelf pattern like Reader.

Conclusion:

- No `work` or `exhibit` scope should be added for MVP.
- Work-to-material attachment should be represented in `metadata.showcase.resourceIds` and `coverResourceId`.
- Same-verse resource validation should reuse the Reader injected `listResourcesForVerse` pattern.

## 10 Boards / Sets Findings

Current boards are post-centered:

- Boards have metadata such as name, description, privacy, and cover.
- Board items point to posts by `postId`.
- Board service validates self-verse ownership/access and post verse match.
- Boards do not attach arbitrary resources directly.

What boards can support:

- Optional post collections.
- Owner-curated groupings of work posts.
- Later surface-level collection behavior.

What boards should not own for MVP:

- Core work metadata.
- Core work-to-resource material links.
- Required Showcase sets semantics.

Recommended MVP sets strategy:

- Use `metadata.showcase.series` as the first-line set/series field.
- Use optional grouping in the Showcase UI based on `series`.
- Treat boards as a later enhancement or optional bridge, not the primary data contract.

This avoids mixing post collections with Resource Core materials and prevents Showcase from depending on board UX before the dedicated wall and work metadata are stable.

## 11 Share / focusPostId Findings

Current share route behavior is compatible with Showcase.

Current backend facts:

- `shareService.js` builds in-app verse-post routes as `/verse/<slug>/<surface>?focusPostId=<postId>`.
- `isVersePostShareable` blocks non-public verse posts.
- `shareModel.js` already selects `metadata`, `visibility`, and Feed V2 fields for verse-post share payloads.
- Reader share enrichment reads `metadata.reader` and improves share title/description.

Current frontend facts:

- `ShareLandingPage.jsx` reconstructs verse-post routes with `focusPostId`.
- `verseNav.jsx` already has a focus-post effect.
- Reader uses guards so `focusPostId` opens the Reader view instead of generic post focus.

Required Showcase behavior:

- Add `buildShowcaseShareFields` in the new Showcase helper or equivalent.
- Use Showcase title/statement/cover metadata for share payload enrichment.
- Keep the public visibility guard.
- Add a frontend focus-post guard so Showcase opens Work View, not generic social post focus.

Conclusion:

- No new share route is needed.
- Showcase must extend the existing share payload and runtime open behavior.

## 12 Frontend / Design Spec Findings

The design spec describes a dedicated visual system, not a restyled feed card.

Required design/system concepts found in `docs/designSpecs.html`:

- `.sw-*` class namespace for Showcase Wall.
- Full-bleed wall home.
- Left gallery spine.
- Stage/masthead.
- Owner setup strip.
- Picture rail.
- Full-bleed featured hero.
- Sets strip.
- Wall grid.
- Materials/artist section.
- Bottom caption bar.
- Work View with framed media, side plaque, specs, materials, and responsive two-column to one-column behavior.
- Composer surface with media drop area, work fields, and disclosure.
- Mobile bottom tab bar.
- Caption bar hidden on phone.

Current frontend gaps:

- Generic `feedBlock.jsx` normalizes away raw recipe metadata and renders social card chrome.
- Generic `postFocusBlock.jsx` is social/aesthetic, not gallery object detail.
- There is no `ShowcaseWallBlock`.
- There is no `showcaseWork` adapter.
- There is no Showcase composer.
- There is no Showcase Work View.
- There is no Showcase-specific materials shelf.

Required frontend direction:

- Build a dedicated `ShowcaseWallBlock` as a full-bleed self-verse block.
- Build a `showcaseWork` adapter that prefers top-level `showcase` projection, then raw `metadata.showcase`, then safe fallback.
- Build `ShowcaseWorkView` for `focusPostId`.
- Build a recipe composer/edit path that sends `meta.showcase`.
- Use Resource Core access endpoints for materials and never expose private object keys or stale signed URLs.

## 13 Commands / Setup Findings

Current command system is recipe-aware.

Current facts:

- Recipe command providers are registered in `rora-frontend/src/commands/providers/recipeProviderRegistry.js`.
- Existing providers include `channel_hub`, `hearth`, `open_hours`, and `reader`.
- Reader commands use a `READER_RUNTIME_ACTION` bridge.
- `verseNav.jsx` dispatches Reader runtime actions through `rora:reader-action`.
- Resource commands already provide generic resource add/upload/import/search actions for non-visitor self-verse contexts.

Required Showcase command behavior:

- Add `showcaseCommands.js`.
- Register `showcase_wall` in `recipeProviderRegistry.js`.
- Add a user-facing provider label.
- Add a `SHOWCASE_RUNTIME_ACTION` bridge in `verseNav.jsx`.
- Keep commands honest: only expose commands that are handled by the runtime or existing resources panel.
- Reuse generic resource commands where appropriate instead of duplicating resource upload/import/search behavior.

Likely Showcase command groups:

- Add work.
- Edit featured work.
- Add materials.
- Organize sets.
- Open setup.
- Share gallery.
- Open public view.

## 14 Testing / QA Assets

Existing Reader tests provide the best test templates.

Recommended tests to clone/adapt:

- `backend-logic/tests/readerMetadataContract.mjs` -> `showcaseMetadataContract.mjs`
- `backend-logic/tests/readerCatalogCompilerContract.mjs` -> `showcaseCatalogCompilerContract.mjs`
- `backend-logic/tests/readerWorkAdapterContract.mjs` -> `showcaseWorkAdapterContract.mjs`
- `backend-logic/tests/resourcePacksContract.mjs` should be extended if Showcase gets a starter resource pack.

Recommended live proof script patterns:

- `backend-logic/scripts/readerBackendDataContractLiveProof.mjs`
- `backend-logic/scripts/readerPhase4RuntimeLiveProof.mjs`
- `backend-logic/scripts/readerPhase5FreshVerseAcceptanceLiveProof.mjs`

Recommended Showcase equivalents:

- `backend-logic/scripts/showcaseBackendDataContractLiveProof.mjs`
- `backend-logic/scripts/showcasePhase5RuntimeLiveProof.mjs`
- `backend-logic/scripts/showcasePhase6FreshVerseAcceptanceLiveProof.mjs`

Recommended visual/browser QA:

- Adapt the Reader Playwright visual acceptance pattern under `rora-frontend/tests/visual/`.
- Verify desktop and mobile wall layout.
- Verify Work View from `focusPostId`.
- Verify owner setup strip.
- Verify resource/material access flow.
- Verify public share route for public works and guard behavior for private works.

No test commands were run during Phase 0 because this phase was a source audit and report-only task.

## 15 Phase 1 Insertion Points

Phase 1 should be the backend data contract phase.

Primary new file:

- `backend-logic/verseArch/recipes/showcaseMetadata.js`

Recommended helper exports:

- `normalizeShowcaseMetadata(input, options)`
- `mergeShowcaseMetadata(existingMetadata, nextShowcase)`
- `resolveShowcaseResourceIds(showcaseMeta, context)`
- `projectShowcaseMetadata(metadata, options)`
- `buildShowcaseShareFields(metadata)`
- `isShowcaseManifest(manifest)`
- `SHOWCASE_FEED_V2`

Recommended `SHOWCASE_FEED_V2`:

```js
{
  content_family: 'image_dominant',
  layout_family: 'masonry',
  focus_mode: 'gallery'
}
```

`verseService.js` insertion points:

- Imports near existing Reader metadata imports.
- Add server-side `isShowcaseRequest(ctx)` next to `isReaderRequest(ctx)`.
- Reuse `ensureManifest(ctx)` so the guard is based on persisted/compiled manifest, not client input.
- Create post path should read `meta.showcase` only under the Showcase manifest guard.
- Create post path should validate same-verse resource ids through `verseResourceModel.listResourcesForVerse`.
- Update path should merge-preserve existing `metadata.showcase` because metadata replacement is full-column.
- Feed list path should enrich Showcase posts with metadata and visibility, analogous to Reader.
- Feed item path should project `metadata`, `visibility`, and top-level `showcase`.

`shareService.js` insertion points:

- Import `buildShowcaseShareFields`.
- In `buildVersePostPayload`, compute Showcase share fields next to Reader share fields.
- Prefer Showcase title/statement/cover when the post has `metadata.showcase`.
- Preserve existing public visibility guard.

Files that likely do not need Phase 1 changes:

- `sharedModels.js`, unless the service call shape changes.
- `versePostUpdateSchema.js`, because the meta object is already passthrough.
- Database migrations, because metadata is already stored on posts.
- Resource Core schemas/routes/models, because `verse.library` is sufficient.

Phase 1 acceptance should require:

- Unit contract tests for normalize/merge/project/share/resource validation.
- Create/update preservation evidence.
- Feed list projection evidence.
- Feed item projection evidence.
- Share payload enrichment evidence.
- No SQL/migration evidence.

## 16 Later Phase Insertion Points

Phase 2 catalog/compiler:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- `rora-frontend/src/verseBuilderCatalog.js`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/Verse.jsx`
- Optional resource pack registry files
- Catalog/compiler contract tests

Phase 3 frontend wall/work/composer:

- New Showcase block under `rora-frontend/src/blocks/features/`
- New Showcase work adapter
- New Showcase composer/edit components
- New Showcase materials shelf or scoped reuse of Reader/resource patterns
- Work View handling for `focusPostId`
- Responsive CSS matching `.sw-*` design spec behavior
- Adapter contract tests

Phase 4 commands/setup:

- `rora-frontend/src/commands/providers/showcaseCommands.js`
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`
- `rora-frontend/src/verseNav.jsx`
- Setup checklist copy and runtime actions
- Browser smoke around command dispatch

Phase 5 runtime/live proof:

- Live backend proof script for create/update/feed item/share/resource validation.
- Playwright visual acceptance for existing Showcase recipe verse.
- Mobile and desktop screenshots.
- Public/private share guard proof.

Phase 6 fresh-verse acceptance:

- Create a new self-verse through Builder using the Showcase Wall recipe.
- Verify recipe instance, compiled manifest, wall route, owner setup, create work, attach material, public share, and focus-post Work View from scratch.

## 17 Product Decisions / Recommendations

Recommended MVP metadata fields:

- Required: `title`
- Strongly recommended: `statement`, `medium`, `year`, `series`, `credits`
- Curation: `featured`, `displayOrder`, `publishedAt`
- Materials: `resourceIds`, `coverResourceId`
- Optional low-risk fields from blueprint: `client`, `location`, `dimensions`, `processNote`

Recommended Sets decision:

- Use `metadata.showcase.series` for MVP sets/series.
- Do not require Boards for the core Showcase experience.
- Keep Boards optional for later curated post collections.

Recommended social decision:

- Suppress social engagement chrome on the main wall and Work View.
- Keep underlying share/save/comment capabilities only where existing app contracts require them.
- Do not lead with likes/comments/replies in the Showcase UI.

Recommended share decision:

- Add Showcase share enrichment in Phase 1 if the backend helper exists.
- Use work title/statement/cover for preview payloads.
- Keep existing public visibility guard.

Recommended first variant:

- Implement `artist_portfolio` first.
- Defer gallery/exhibit/team variants until the MVP data contract and wall UX are proven.

Recommended resource pack decision:

- Add a lightweight Showcase starter kit later only if Phase 2 includes resource pack wiring.
- Use `verse.library` placement only.
- Do not create a new resource scope.

Recommended database decision:

- No migration, no new table, no new SQL for MVP.

## 18 Risks And Blockers

Risk: metadata loss on create/update

- Severity: high
- Evidence: non-Reader create/update rebuild metadata from aesthetic keys only.
- Handling: Phase 1 must add Showcase normalize/merge/preserve paths.

Risk: feed list lacks metadata/visibility

- Severity: high
- Evidence: Reader enrichment exists because feed-pool RPC omits metadata/visibility; non-Reader path does not enrich.
- Handling: Phase 1 must add Showcase feed list enrichment.

Risk: feed item whitelist omits recipe metadata for non-Reader

- Severity: high
- Evidence: Reader feed item receives direct projection patch; non-Reader item responses are generic.
- Handling: Phase 1 must add Showcase feed item projection.

Risk: generic feed UI cannot satisfy design spec

- Severity: high
- Evidence: generic `feedBlock` drops raw recipe metadata and renders social chrome.
- Handling: Phase 3 must add dedicated Showcase block and adapter.

Risk: generic post focus opens social detail instead of Work View

- Severity: medium-high
- Evidence: `postFocusBlock` renders social/aesthetic post detail; Reader has special focus handling.
- Handling: add Showcase focus guard and Work View.

Risk: boards are mistaken for sets

- Severity: medium
- Evidence: boards group posts and do not attach Resource Core materials.
- Handling: use `metadata.showcase.series` for MVP sets.

Risk: resource shelf incorrectly serializes null scope id

- Severity: medium
- Evidence: shared shelf helpers stringify `scopeId`; `verse.library` requires `scope_id = null`.
- Handling: override attach helpers or use a dedicated Showcase/Reader-style shelf.

Risk: stale Builder/fallback copy

- Severity: medium
- Evidence: `gallery_showcase` has planned Showcase roadmap copy but no active recipe; frontend fallback is archetype-only.
- Handling: Phase 2 should update both backend and frontend catalog surfaces.

Risk: command provider exposes unhandled intents

- Severity: medium
- Evidence: command registry can surface provider commands if registered; runtime bridge must handle them.
- Handling: Phase 4 should add only wired commands.

## 19 Commands Run

Repository state/orientation:

- `git status --short`
  - Result: existing modified docs and untracked docs were present before this report; they were not touched.
  - Proves: worktree was already dirty and required preservation.
  - Limitation: does not identify authorship of existing changes.
- `git rev-parse --abbrev-ref HEAD`
  - Result: `main`.
  - Proves: current branch for report context.
- `git rev-parse --short HEAD`
  - Result: `a450a4c2`.
  - Proves: current commit for report context.

Source packet reads:

- `sed -n '1,260p' docs/parking3.md`
  - Result: read Phase 0 instructions, acceptance gates, and required report structure.
  - Proves: this report follows the requested phase structure.
  - Limitation: referenced blueprint/spec paths were stale, corrected by user.
- `sed -n '1,260p' docs/blueprint.md`
  - Result: read Showcase Wall blueprint.
  - Proves: recipe id, product goal, MVP metadata shape, phase plan, and constraints.
  - Limitation: blueprint is a plan, not implementation evidence.
- `sed -n '1,220p' docs/designSpecs.html`
  - Result: read design spec header and CSS/structure entry.
  - Proves: design spec belongs to `gallery_showcase.showcase_wall`.
  - Limitation: file is large, so targeted searches were also used.
- `rg -n "Showcase|showcase|sw-|Work View|Materials|setup|wall|series|sets|composer|mobile|tabbar" docs/designSpecs.html`
  - Result: found dedicated `.sw-*` wall, work view, materials, setup, composer, and mobile requirements.
  - Proves: frontend must be dedicated, not generic feed-only.
  - Limitation: confirms terms and nearby snippets, not visual rendering.

Prior reports/recon:

- `find docs -path '*showcase*' -o -path '*reader*'`
  - Result: found existing underscore-path Showcase recon and Reader reports.
  - Proves: prior recon exists under `docs/recipes/showcase_wall/`, while required Phase 0 output path uses `showcase-wall`.
  - Limitation: file discovery only.
- `sed -n` reads of Reader Phase 0 through Phase 5 reports.
  - Result: confirmed Reader backend/catalog/frontend/live proof patterns.
  - Proves: Reader is the closest precedent for recipe metadata and dedicated surface work.
  - Limitation: reports are historical; current source was still checked directly.

Catalog/compiler/source searches:

- `rg -n "gallery_showcase|showcase_wall|readerArchive|isReaderRecipe|routeMode === 'gallery'|buildMasonryLayout" backend-logic/verseArch/templateCompiler`
  - Result: found current gallery archetype, Reader-specific compiler branches, and absence of Showcase recipe/runtime branch.
  - Proves: Showcase is roadmap/planned, not active.
  - Limitation: search relies on known identifiers.
- `nl -ba backend-logic/verseArch/templateCompiler/diversityCatalog.cjs | sed -n '<ranges>'`
  - Result: inspected `gallery_showcase`, style profiles, and Reader recipe definition.
  - Proves: exact current archetype and Reader recipe structure.
  - Limitation: static source read only.
- `nl -ba backend-logic/verseArch/templateCompiler/compiler.cjs | sed -n '<ranges>'`
  - Result: inspected recipe resolution, Reader branch, feed/route generation, recipe serialization, command capabilities, and gallery route generation.
  - Proves: current gallery route emits generic feed; Showcase needs compiler insertion points.
  - Limitation: did not execute compiler output.
- `nl -ba backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs | sed -n '<ranges>'`
  - Result: inspected gallery presentation copy, capability vocabulary, and recipe roadmap.
  - Proves: Showcase Wall is planned but not implemented.
  - Limitation: presentation only.
- `nl -ba backend-logic/verseArch/templateCompiler/builderCatalog.cjs | sed -n '<ranges>'`
  - Result: inspected recipe materialization path.
  - Proves: adding catalog recipe definitions should flow into Builder.
  - Limitation: did not run Builder compile.

Backend data/feed/share/resource reads:

- `rg -n "readerMetadata|metadata|visibility|withFeedV2Aliases|feed/item|createAestheticPost|updateAestheticPost|listResourcesForVerse|buildReaderShareFields" backend-logic/verseArch backend-logic/shareArch`
  - Result: located Reader metadata guard/projection, feed list/item enrichment, create/update metadata behavior, resource validation, and share enrichment.
  - Proves: Phase 1 insertion points.
  - Limitation: no live endpoint call.
- `nl -ba backend-logic/verseArch/verseService.js | sed -n '<ranges>'`
  - Result: inspected imports, Feed V2 aliases, Reader guard/enrichment, create/update, and feed item paths.
  - Proves: non-Reader metadata is not preserved/projected like Reader.
  - Limitation: source-level evidence only.
- `nl -ba backend-logic/verseArch/recipes/readerMetadata.js | sed -n '<ranges>'`
  - Result: inspected DB-free Reader helper pattern.
  - Proves: correct helper model for Showcase.
  - Limitation: Reader field semantics differ from Showcase.
- `nl -ba backend-logic/shareArch/shareService.js | sed -n '<ranges>'`
  - Result: inspected share route building, public guard, Reader payload enrichment.
  - Proves: Showcase can use existing share path plus enrichment.
  - Limitation: no share endpoint call.
- `nl -ba backend-logic/verseArch/resources/*.js | sed -n '<ranges>'`
  - Result: inspected resource schemas, routes, service, model, scope resolution, access flow.
  - Proves: `verse.library` is sufficient and same-verse validation exists.
  - Limitation: no live resource call.

Frontend/commands/tests reads:

- `rg -n "readerArchive|verseReader|postFocus|focusPostId|recipeProviderRegistry|READER_RUNTIME_ACTION|RecipeResourceMaterials|normalizeFeedItem" rora-frontend/src backend-logic/tests`
  - Result: located Reader frontend precedent, generic feed/post focus behavior, commands registry, materials shelf, and tests.
  - Proves: frontend/commands/testing insertion points.
  - Limitation: no browser rendering.
- `nl -ba rora-frontend/src/blocks/features/feedBlock.jsx | sed -n '<ranges>'`
  - Result: inspected feed normalization and generic social card rendering.
  - Proves: generic feed drops recipe metadata and socializes the card.
  - Limitation: source-level only.
- `nl -ba rora-frontend/src/blocks/features/reader/*.jsx | sed -n '<ranges>'`
  - Result: inspected Reader block, work adapter, composer, shelf, modal path.
  - Proves: direct frontend pattern for Showcase.
  - Limitation: Reader-specific UX.
- `nl -ba rora-frontend/src/commands/providers/*.js | sed -n '<ranges>'`
  - Result: inspected command registry/provider patterns.
  - Proves: Showcase should add a provider and runtime bridge.
  - Limitation: no command panel UI run.
- `nl -ba backend-logic/tests/reader*.mjs | sed -n '<ranges>'`
  - Result: inspected Reader contract tests.
  - Proves: clear templates for Showcase tests.
  - Limitation: tests were not executed in Phase 0.

Report creation:

- `mkdir -p docs/recipes/showcase-wall/reports`
  - Result: created the required report directory path if absent.
  - Proves: report path now matches Phase 0 instructions.
  - Limitation: filesystem change limited to docs directory.
- `test -e docs/recipes/showcase-wall/reports/phase0_preflight_audit.md`
  - Result: file did not exist before creation.
  - Proves: this report is a new Phase 0 artifact.
  - Limitation: none for audit purposes.

Commands intentionally not run:

- No tests/lint/build commands were run because Phase 0 made no implementation change and required report-only source audit.
- No SQL command was run because the audit found no required schema or data change.
- No live production probe was run because Phase 0 did not require modifying or proving live data.

## 20 Acceptance Gate Status

Phase 0 acceptance gates:

1. Locate and read phase brief: passed.
2. Use corrected blueprint and design spec paths: passed.
3. Read existing Showcase recon: passed.
4. Read Reader precedent reports and source: passed.
5. Confirm current `gallery_showcase` catalog truth: passed.
6. Confirm `showcase_wall` recipe is absent: passed.
7. Confirm current gallery route/runtime truth: passed.
8. Confirm no `showcaseWall` block exists: passed.
9. Confirm generic feed is insufficient for finished Showcase UX: passed.
10. Confirm `metadata.showcase` is not preserved today: passed.
11. Confirm feed list/item projection gaps: passed.
12. Confirm Reader pattern is reusable: passed.
13. Confirm Resource Core can support materials through `verse.library`: passed.
14. Confirm no new resource scope is needed: passed.
15. Confirm boards are optional and post-centered: passed.
16. Confirm share/focusPostId path can be reused: passed.
17. Identify Phase 1 insertion points: passed.
18. Identify later phase insertion points: passed.
19. Identify tests/QA assets: passed.
20. Avoid backend/frontend/catalog/compiler/test/migration implementation changes: passed.
21. Produce required report artifact: passed.

Overall Phase 0 gate: passed.

## 21 Handoff Packet For Phase 1

Phase 1 objective:

- Implement the Showcase backend data contract so `metadata.showcase` can be safely created, updated, validated, projected, and shared.

Start here:

- Add `backend-logic/verseArch/recipes/showcaseMetadata.js`.
- Mirror the Reader helper shape, but use Showcase fields and image/gallery Feed V2 defaults.
- Import it into `backend-logic/verseArch/verseService.js`.
- Add a server-side Showcase manifest guard next to the Reader guard.
- Wire create, update, feed list, and feed item paths.
- Import share helpers into `backend-logic/shareArch/shareService.js`.

Do not do in Phase 1:

- Do not add new tables.
- Do not add migrations.
- Do not add a new resource scope.
- Do not build the frontend wall yet.
- Do not add catalog/compiler recipe exposure until the backend contract is proven.

Fields to implement:

- `title`
- `statement`
- `medium`
- `year`
- `series`
- `credits`
- `featured`
- `displayOrder`
- `publishedAt`
- `resourceIds`
- `coverResourceId`
- Optional, if still simple and capped: `client`, `location`, `dimensions`, `processNote`

Validation requirements:

- Only accept under persisted Showcase recipe manifest.
- Strip unknown fields.
- Enforce caps.
- Require title for a valid work.
- Coerce `featured` to boolean.
- Coerce invalid `displayOrder` to null.
- Coerce invalid dates to null.
- Validate resources through same-verse `listResourcesForVerse`.
- Fail closed on resource validation errors.

Projection requirements:

- Feed list items expose top-level `showcase`.
- Feed item exposes top-level `showcase`.
- Feed item includes enough `metadata`/`visibility` data for the adapter and public share guard.
- Share payload can prefer Showcase title/statement/cover.

Suggested Phase 1 verification:

- Add and run `backend-logic/tests/showcaseMetadataContract.mjs`.
- Run the smallest relevant existing Reader metadata test if it remains affected.
- Add a source-level or local script proof that create/update/feed projection paths call the helper under the Showcase guard.
- If live proof is in scope for Phase 1, adapt Reader backend live proof and run it against a controlled Showcase recipe instance after catalog exposure exists or with a controlled manifest fixture.

Phase 1 is the gate for all later Showcase work. Catalog/compiler/frontend phases should not proceed until this data contract is green.
