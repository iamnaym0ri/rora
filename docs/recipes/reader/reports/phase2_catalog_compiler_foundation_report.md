# Reader Recipe Phase 2 Catalog/Compiler Foundation Report

## 0. Phase Context Packet
- Recipe: `editorial_journal.reader`
- Current phase: Phase 2, Catalog/Compiler Foundation.
- Previous reports read:
  - `docs/recipes/reader/reports/phase0_preflight_audit.md`
  - `docs/recipes/reader/reports/phase1_backend_data_contract_report.md`
- Source docs read:
  - `docs/parking3.md`
  - `docs/blueprint.md`
  - `docs/designSpecs.html`
- Repo branch / commit: `main` / `6143f260`
- Date: 2026-06-26
- Executor: Codex
- Implementation writes made:
  - Added the Reader recipe overlay under `editorial_journal`.
  - Added Reader builder and presentation catalog metadata.
  - Updated catalog materialization for Reader topic presets.
  - Updated compiler behavior for Reader-specific one-region archive runtime emission.
  - Added Reader command capability derivation without chat/boards/discovery/gathering.
  - Registered a minimal frontend `readerArchive` block scaffold.
  - Added an optional Reader starter resource pack using existing resource scopes.
  - Added focused catalog/compiler/runtime tests and updated resource pack contract tests.

## 1. Executive Verdict
- Overall result: GREEN for Phase 2.
- Catalog/compiler status: GREEN. Reader is exposed as a live builder recipe and compiles into a Reader-specific manifest/runtime payload.
- Runtime registration status: GREEN. `readerArchive` is allowlisted, registered in frontend block payload resolution, and backed by a minimal non-crashing React scaffold.
- Biggest remaining blocker: Phase 3 frontend UX. The archive runtime is valid, but the full Reader archive, Reader View, composer, and reference shelf experiences remain intentionally deferred.
- Migration / SQL needed: None. No SQL was run and no migration files were added.
- Recommended next phase: Phase 3, frontend archive UI and reader workflow implementation.
- Recommended next executor: Codex or Claude Code with frontend focus, plus backend verification if the composer/resource shelf starts persisting new metadata.

## 2. What Reader Is
Reader is a recipe under the `editorial_journal` archetype.
It turns a verse into a focused public reading archive rather than a social feed.
The primary surface is an archive route that presents works, topics, featured material, and references.
It is text-first and author/curator-first.
It supports research archives, independent journals, and project archives through starter/variant presets.
It uses existing Verse metadata and resource primitives instead of new database tables.
It must not create chat rooms, boards, discovery rails, or gathering surfaces.
It should feel closer to a calm publication index than a community channel hub.
The owner setup flow guides the author through archive description, bio, topics, first work, first reference, featured work, and sharing.
Topics are recipe/starter data that seed the archive structure.
References use the existing `verse.library` resource placement scope.
Design controls are intentionally narrow and Reader-specific.
Phase 2 establishes catalog/compiler/runtime correctness.
Phase 3 should turn this foundation into the polished Reader UI shown by the design specs.

## 3. Phase 1 Backend Contract Status
Phase 1 established the backend metadata contract that Reader relies on. The report documents support for `metadata.recipe`, `metadata.reader`, owner setup state, recipe instance persistence, and backward-compatible handling for existing Editorial verses.

This phase relies on Phase 1 rather than reworking it. The Phase 1 metadata contract test and live proof were rerun. The focused metadata contract passed locally, and the live proof passed against Supabase once network access was approved. The first live-proof attempt failed only because the sandbox blocked outbound fetch to Supabase; it left no residue and passed on rerun.

## 4. Recon Summary
- `docs/parking3.md`: Provided the Phase 2 scope, exact gates, report format, and constraint that full UI belongs to Phase 3.
- `docs/blueprint.md`: Confirmed Reader must stay within the existing verse, recipe, resource, and metadata architecture.
- `docs/designSpecs.html`: Confirmed Reader visual hooks and component classes such as `.rd-app`, `.rd-mast`, `.rd-topics`, `.rd-work`, `.rd-ref`, and `.rd-empty`.
- `docs/recipes/reader/reports/phase0_preflight_audit.md`: Confirmed the intended Reader surfaces, frontend gaps, and required Phase 1/2 sequencing.
- `docs/recipes/reader/reports/phase1_backend_data_contract_report.md`: Confirmed Phase 1 backend contract, test expectations, and live-proof requirements.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`: Proved existing recipes are declared as archetype recipe overlays with variants, starters, setup tasks, primitive bindings, region policy, and design controls.
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`: Proved builder options are materialized from compiler truth and can carry additional starter/variant fields.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`: Proved builder display/capability metadata is separate from compiler truth and needed Reader live presentation data.
- `backend-logic/verseArch/templateCompiler/compiler.cjs`: Proved recipe manifests, route features, region policy, owner setup, and command panel data are emitted from the compiler.
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`: Proved compiled feature blocks must be in `BLOCK_ALLOWLIST`.
- `rora-frontend/src/blocks/blockPayload.js`: Proved runtime feature types must be registered in the frontend block resolver.
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`: Proved recipe labels can be registered without adding a full command provider.
- `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js`: Proved Reader starter references could use existing `verse.library` resource placement without a new scope.

Recon answers:
- Existing overlays define `label`/`userFacingName`, shell/default surface, modes, variants, starters, allowed design controls, region policy, primitive bindings, setup checklist, suggested objects, and starter first-run tasks.
- Variants and starters are represented as `recipe.variants` and `recipe.starters` in the diversity catalog and are materialized by the builder catalog.
- `firstRunTasks` live on the starter and are emitted into `manifest.recipe.firstRunTasks`; `OwnerSetupBlock` reads the manifest/raw payload.
- `setupChecklist` lives on the recipe and is emitted into `manifest.recipe.setupChecklist`.
- `primitiveBindings` live on the recipe and are cloned into `manifest.recipe.primitiveBindings`.
- `allowedDesignControls` live on the recipe and are cloned into `manifest.recipe.allowedDesignControls`.
- Runtime features are assembled in compiler route features, validated against the template allowlist, then resolved by frontend `blockPayload`.
- Region policy is built by `buildRegionPolicy(archetype, recipe)`, using recipe override first and archetype default second.
- Command panel capabilities now use recipe-declared overrides via a helper, so Reader can expose setup/design/resources/owner/navigation while disabling communication.
- Frontend block registration imports a component and maps the compiled feature type to that component.
- `readerArchive` is emitted only for `editorial_journal.reader`; recipe-less `editorial_journal` still compiles with the existing generic feed behavior.

## 5. Changes Made
- diversity catalog
  - Added `editorial_journal.recipes.reader`.
  - Added Reader display metadata, live defaults, modes, variants, starters, starter topic presets, setup checklist, suggested objects, primitive bindings, allowed design controls, command capabilities, and one-region runtime policy.
- builder presentation catalog
  - Added Reader live presentation metadata.
  - Added Reader capability vocabulary entries.
  - Added Reader variant and starter display metadata.
  - Removed Reader from the Editorial roadmap by setting the roadmap planned count to zero.
- builder catalog
  - Materialized `readerTopics` for Reader variants and starters.
- compiler/runtime emission
  - Added Reader detection.
  - Forced Reader to text-only, latest-sorted, one-region reader layout semantics.
  - Emitted `readerArchive` and `ownerSetup` for Reader feed route.
  - Prevented generic feed/chat/boards/discovery/gathering surfaces for Reader.
  - Preserved recipe-less Editorial behavior.
  - Added Reader fields to compiled recipe manifest, including topic presets and starter structure.
- command capabilities
  - Added helper-based command panel capability derivation.
  - Preserved existing channel hub and single-room behavior.
  - Added Reader-specific capability overrides for navigation, resources, recipe, owner, moderation, support, stats, design, setup, verse, and diagnostics while disabling communication, rooms, channels, chat, gathering, and discovery.
- frontend block registration/scaffold
  - Added `ReaderArchiveBlock`.
  - Registered `readerArchive` in `blockPayload`.
  - Added the Reader recipe label to the command provider registry.
- resource pack, if added
  - Added an optional `reader-reference-starter-kit` resource pack using only existing `verse.library` placements.
- tests/probes
  - Added a focused Reader catalog/compiler contract test.
  - Updated resource pack contract tests for the Reader starter pack.
  - Reran existing builder/compiler and Phase 1 Reader metadata/live proofs.

## 6. Reader Recipe Contract
- key: `reader`
- display name: `Reader`
- archetype: `editorial_journal`
- variants:
  - `research_archive`: research-oriented archive with Papers, Sources, Notes, Literature, and Reports topics.
  - `independent_journal`: publication-style archive with Essays, Letters, Reviews, Field Notes, and Updates topics.
  - `project_archive`: project documentation archive with Documentation, Decisions, References, Reports, and Changelog topics.
- starters:
  - `research_archive`
  - `independent_journal`
  - `project_archive`
- setup tasks:
  - `add-archive-description`
  - `complete-author-bio`
  - `choose-topics`
  - `publish-first-work`
  - `add-first-reference`
  - `feature-work`
  - `share-reader`
- suggested objects:
  - topic presets for each starter
  - reference ideas
  - work ideas
- primitive bindings:
  - `readerArchive`
  - text-only feed family
  - column layout
  - reader focus
  - latest sort
  - existing `verse` resource scope
  - `metadata.reader` metadata path
- region policy:
  - `one_region`
  - center reader region
  - accepted roles: `verseIdentity`, `ownerSetup`, `readerArchive`
- design controls:
  - constrained palette, accent, surface, density, typography, navigation skin, empty state, and banner image controls.
- command capabilities:
  - enabled: navigation, resources, recipe, owner, moderation, support, stats, design, setup, verse, diagnostics.
  - disabled: communication, rooms, channels, chat, gathering, discovery.
- emitted runtime features:
  - `navbar`
  - `verseIdentity`
  - `ownerSetup`
  - `readerArchive`

## 7. Compiler / Manifest Output
Compiled Reader payload contains:
- `manifest.recipe.key = "reader"`
- `manifest.recipe.displayName = "Reader"`
- `manifest.recipe.label = "Reader"`
- `manifest.recipe.userFacingName = "Reader"`
- `manifest.recipe.variant.readerTopics`
- `manifest.recipe.starterStructure.readerTopics`
- `manifest.recipe.firstRunTasks`
- `manifest.recipe.setupChecklist`
- `manifest.recipe.suggestedObjects`
- `manifest.recipe.primitiveBindings`
- `manifest.recipe.allowedDesignControls`
- `manifest.recipe.runtime.regionPolicy.type = "one_region"`
- `manifest.recipe.runtime.regionPolicy.regions.center.role = "reader"`
- runtime feed family `text_only`
- runtime layout preset `one_region`
- runtime focus `reader`
- default route key `feed`, labeled as the archive surface
- route features containing `readerArchive`

Required output confirmations:
- `manifest.recipe.key = "reader"`: yes.
- `readerArchive` is emitted: yes.
- generic feed is not primary: yes. The Reader route emits `readerArchive` instead of the generic feed feature.
- no chat/boards/discovery/gathering features are emitted: yes.

## 8. Builder / Creator Visibility
Reader appears as a live recipe option for `editorial_journal`.
The presentation catalog exposes it with live Reader copy, capabilities, and starter/variant display metadata.
The builder catalog materializes Reader variants and starters with labels, summaries, descriptions, setup tasks, and `readerTopics`.
Reader is no longer only a planned roadmap item for Editorial.
The creator can consume the same recipe option shape used by existing recipes without a new route family or service contract.

## 9. Runtime Block Registration
`readerArchive` is registered in the template allowlist and frontend block payload resolver.
The scaffold component reads manifest recipe starter topic data and renders a stable archive shell.
It exposes topic chips, latest work, featured work, and reference shelf placeholders.
Owner controls use intent-style actions for setup, work creation, and resource creation.
Visitor and owner empty states are distinct.
The scaffold intentionally avoids full Reader Work Card, full Reader View, final composer, and advanced resource UI because those are Phase 3 items.

## 10. Tests / Probes Run
- command: `node tests/readerCatalogCompilerContract.mjs`
  - result: passed, `Reader Catalog/Compiler contract - 45/45 passed`.
  - what it proves: Reader catalog exposure, presentation metadata, variants/starters, compiler manifest output, one-region policy, `readerArchive` runtime emission, no chat/boards/discovery/gathering, recipe-less Editorial behavior, existing recipe compilation, and frontend registration source checks.
  - failures or limitations: static/source-level frontend crash check only; full browser rendering belongs to Phase 3.
- command: `node tests/resourcePacksContract.mjs`
  - result: passed, `Cross-Verse Resource Packs (XR-R1) contract - 45/45 passed`.
  - what it proves: the optional Reader resource pack is registry-valid and resolves only existing `verse.library` placements.
  - failures or limitations: test logs Supabase client initialization with test env; no production mutation occurs.
- command: `node tests/builderCatalogCompilerConsistency.mjs`
  - result: passed, `Builder Catalog/Compiler Consistency - 99/99 passed`.
  - what it proves: builder catalog metadata stays consistent with compiler truth and existing recipe catalog behavior.
  - failures or limitations: contract-focused, not a visual creator flow test.
- command: `node tests/builderCompilePreviewContract.mjs`
  - result: passed, `Builder Compile Preview contract - 56/56 passed`.
  - what it proves: compile preview contract still works after Reader catalog/compiler changes.
  - failures or limitations: preview contract does not replace full live create/persist testing.
- command: `node tests/readerMetadataContract.mjs`
  - result: passed, `Reader Metadata Contract - 59/59 passed`.
  - what it proves: Phase 1 Reader metadata contract still passes.
  - failures or limitations: local contract test only.
- command: `node scripts/readerBackendDataContractLiveProof.mjs`
  - result: first sandbox attempt failed with `TypeError: fetch failed`; rerun with approved network access passed, `Reader Phase 1 live data contract - 23/23 checks passed`, `GREEN - checks 23/23, residue=0`.
  - what it proves: Phase 1 backend live data contract still passes against Supabase and leaves no residue.
  - failures or limitations: initial failure was sandbox network access, not an application regression.
- command: `npm run check:syntax`
  - result: passed.
  - what it proves: backend syntax check remains clean.
  - failures or limitations: syntax only, not exhaustive backend coverage.
- command: `npm run build`
  - result: passed. Vite reported only the existing large chunk warning.
  - what it proves: frontend compiles with `ReaderArchiveBlock` registered.
  - failures or limitations: build is not a visual QA pass.
- command: `git diff --check`
  - result: passed.
  - what it proves: no whitespace errors in the diff.
  - failures or limitations: formatting-only check.

## 11. Risks / Deferred Work
- risk: Final Reader archive UI is still a scaffold.
  - severity: Medium.
  - evidence: Phase 2 intentionally added a minimal `ReaderArchiveBlock` only.
  - recommended handling: Build final `ReaderArchiveBlock`, masthead, topic chips, work cards, reference shelf, owner setup strip, and mobile layout.
  - phase that should handle it: Phase 3.
- risk: Reader View visual redesign is not implemented.
  - severity: Medium.
  - evidence: `VerseReaderBlock` was not redesigned for paper/ink Reader mode.
  - recommended handling: Enhance Reader View using `metadata.reader` and design spec classes.
  - phase that should handle it: Phase 3.
- risk: Reader Work Composer is not implemented.
  - severity: High for end-user publishing workflow.
  - evidence: Phase 2 only emits setup intents and runtime scaffolding.
  - recommended handling: Add a composer that writes through existing metadata/resource contracts without new table families.
  - phase that should handle it: Phase 3.
- risk: Reference shelf is not a full resource UI.
  - severity: Medium.
  - evidence: The scaffold displays reference placeholders and the resource pack uses existing placements, but no full shelf interaction was built.
  - recommended handling: Build reference shelf UI over existing `verse.library` resources.
  - phase that should handle it: Phase 3.
- risk: Reader command provider is label-only.
  - severity: Low to Medium.
  - evidence: `recipeProviderRegistry` has a Reader label, but no final Reader-specific command provider UX.
  - recommended handling: Add Reader commands for compose, references, setup, design, and archive navigation.
  - phase that should handle it: Phase 3.
- risk: Full live create/persist through the creator was not run.
  - severity: Low for Phase 2, Medium before launch.
  - evidence: Catalog/compiler contracts and Phase 1 live proof passed, but no browser creator flow was executed in this phase.
  - recommended handling: Add a Phase 3 browser or API proof that creates a Reader verse/recipe instance end to end.
  - phase that should handle it: Phase 3.

## 12. Exact Files Changed
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js`
- `backend-logic/tests/resourcePacksContract.mjs`
- `backend-logic/tests/readerCatalogCompilerContract.mjs`
- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`
- `docs/recipes/reader/reports/phase2_catalog_compiler_foundation_report.md`

The worktree also contained pre-existing Phase 1 and docs changes before this implementation started. Those were read and verified where relevant, but were not treated as Phase 2 authored changes in this report.

## 13. Acceptance Gate Status
- 1. `editorial_journal.recipes.reader` exists: passed.
- 2. Builder/presentation catalog exposes Reader as a live recipe: passed.
- 3. Reader variants/starter presets exist: passed.
- 4. Reader setup tasks compile: passed.
- 5. Reader suggestedObjects/topics compile: passed.
- 6. Reader primitiveBindings compile: passed.
- 7. Reader allowedDesignControls compile: passed.
- 8. Compiled manifest includes `recipe.key = "reader"`: passed.
- 9. Compiled Reader runtime uses one-region reader policy: passed.
- 10. Compiled Reader runtime emits `readerArchive`: passed.
- 11. Compiled Reader runtime does not emit chat/boards/discovery/gathering features: passed.
- 12. Recipe-less `editorial_journal` behavior is not broken: passed.
- 13. Existing recipes `hearth`, `open_hours`, and `channel_hub` still compile: passed.
- 14. `readerArchive` is registered in `blockPayload` and does not crash: passed by source registration and frontend build; full browser QA deferred to Phase 3.
- 15. Phase 1 backend metadata tests/proofs still pass or are documented if not run: passed.
- 16. No new tables/resource scopes/Reader-only route families were introduced: passed.
- 17. Any migration/SQL change, if made, is fully justified and documented: passed, no migration or SQL change was made.
- 18. Phase 2 report is written: passed.

## 14. Phase 3 Recommendation
Phase 3 should build the real Reader frontend workflow on top of this compiler foundation:
- Replace the minimal `ReaderArchiveBlock` scaffold with the final archive UI from `docs/designSpecs.html`.
- Add final masthead, topic chips, latest work, work index rows, featured works, reference shelf, stats, author strip, setup strip, empty states, and mobile tabbar.
- Enhance Reader View for `metadata.reader`, including paper/ink mode and source/reference presentation.
- Build `ReaderWorkComposer` using existing Reader metadata contracts.
- Build the Reference Shelf over existing `verse.library` resource placements.
- Add Reader command provider UX for compose, references, setup, design, and archive navigation.
- Add browser/visual tests for desktop and mobile.
- Add an end-to-end proof that a new Reader verse/recipe instance can be created and loaded through the creator/runtime path.

## 15. Handoff Packet For Next Agent
Reader Phase 2 is implemented and green. The recipe now exists as `editorial_journal.reader`, appears as a live builder recipe, has three variants/starters, compiles setup tasks/topics/suggested objects/primitive bindings/design controls, emits a one-region Reader runtime, and registers a frontend `readerArchive` scaffold.

The compiler intentionally emits a Reader archive route with `navbar`, `verseIdentity`, `ownerSetup`, and `readerArchive`. It does not emit generic feed, chat, boards, discovery, or gathering surfaces for Reader. Recipe-less Editorial behavior and existing recipes still compile.

No database tables, route families, resource scopes, migrations, or SQL changes were introduced. The optional Reader starter resource pack uses existing `verse.library` placement.

Tests passed: Reader catalog/compiler contract, resource pack contract, builder catalog/compiler consistency, builder compile preview contract, Phase 1 Reader metadata contract, Phase 1 live data proof, backend syntax check, frontend build, and diff whitespace check. The only initial failure was the live proof under sandboxed network restrictions; it passed with approved network access.

Phase 3 should focus on productizing the frontend: final archive UI, Reader View, composer, reference shelf, Reader commands, responsive/visual QA, and a full creator/runtime end-to-end proof.
