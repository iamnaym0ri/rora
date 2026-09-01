# Recipe-Era Documentation Archive

Completed recipe construction, recon, rebuild, redesign, polish, correction, closure, and visual evidence moved out of the active Rora documentation tree on 2026-08-13.

## Archive location

- Archive root: `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13`
- Human index: `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13/ARCHIVE_INDEX.md`
- JSON manifest: `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13/manifests/archive-manifest.json`
- CSV manifest: `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13/manifests/archive-manifest.csv`

The manifest maps every original repository path to its archive path, byte size, SHA-256 digest, recipe/system owner, classification, replacement authority, and reference disposition. The archive is a plain sibling directory, not a runtime, build, package, or test dependency.

## Current recipe lifecycle

The active MVP recipe set is:

- Channel Hub — `chat_community.channel_hub/1`
- Reader — `editorial_journal.reader/1`
- Showcase Wall — `gallery_showcase.showcase_wall/1`

These recipes are creation-retired but remain supported for existing instances:

- Discover — `media_social.discovery_loop/1`
- Collector — `boards_collections.collection_atlas/1`
- Hearth — `hybrid_club.hearth/1`
- Open Hours — `hybrid_club.open_hours/1`

Creation retirement is owned by `backend-logic/verseArch/templateCompiler/recipeCreationPolicy.cjs`. It does not archive or mutate an existing Verse, remove runtime source, or make the historical experiences unavailable.

## Historical authority retained externally

The root-level platform blueprint remains active. Supporting recipe and Variant
Layer authority is frozen at the external archive paths below so it remains
discoverable without restoring nested documentation clutter to this repository.

- Variant Layer context: `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/variant-layer-docs/variantContext.md`
- Platform blueprint: `docs/blueprint.md`
- Architecture decisions: `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/variant-layer/DECISIONS.md`
- Channel Hub core, Shape Contract, and fleet binding: `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md`, `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_shape_contract_v1.md`, and `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/self-verse-variant-layer/channel-hub/channel-hub-design-studio-fleet-binding-report.md`
- Reader current authority: `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/self-verse-variant-layer/reader/reader-canonical-logic-runtime-closure-report.md`, `reader-design-studio-reconciliation-integration-certification-report.md`, and `reader-final-polish-studio-contract-freeze-report.md`
- Showcase Wall current authority: `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/self-verse-variant-layer/showcase/showcase-design-studio-integration-freeze-report.md` and `showcase-logical-authority-closure-report.md`
- Design Studio/configuration authority: current packaging, binding/operator, persistence/apply, real Shape Contract freeze, default-binding, migration, production-health, and security documents under `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/self-verse-variant-layer/`
- Next phase: two additional layouts per flagship, Command Panel V2, Verse Creator V2, main-app reconciliation, Admin alignment, and final MVP certification/deployment hardening

For any historical path that no longer exists in the active tree, search the JSON or CSV manifest by its exact original path.
