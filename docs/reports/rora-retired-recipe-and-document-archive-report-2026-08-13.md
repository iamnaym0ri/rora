# Rora Retired-Recipe and Document Archive Report — 2026-08-13

## Combined verdict

`GREEN / RETIRED_RECIPE_AND_DOC_ARCHIVE_COMPLETE`

The four requested recipes are creation-retired through one source-owned policy. They are absent from the production new-Verse catalog, and creation, preview, direct instance persistence, atomic create, migration, default-selection, alias, stale-client, and replay-adjacent boundaries fail closed with the stable typed result before a write. Their definitions and existing-instance runtime paths remain intact.

The completed recipe-era documentation archive is also reconciled: 1,142 source files and 34 maximal evidence/proof directories totaling 113,009,995 bytes were copied to the established external archive, verified per file, and only then removed from the active Git worktree. The archive manifest maps every original path to its destination and SHA-256 digest.

## Baseline and worktree ownership

| Item | Result |
| --- | --- |
| Source repository | `/home/iamnaym0ri/projects/rora` |
| Branch | `main` |
| Baseline HEAD | `10c943171ea976383da57fa77fea5b4acd625c86` |
| Original user-owned dirty path | `docs/parking3.md` — preserved and not rewritten by this execution |
| Archive destination | `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13` |
| Archive topology | Writable plain sibling directory; not a Git worktree; no archive-side `AGENTS.md` |
| Initial collision state | Archive root absent |
| Commit/push/deploy | None |

The source worktree now contains task-owned code, tests, reference repairs, report/pointer additions, and exact staged removals for the archived tracked files. No unrelated dirty path was staged or discarded.

## Exact recipe identities

| Product name | Canonical identity | Display/lookup names | Lifecycle result |
| --- | --- | --- | --- |
| Discover | `media_social.discovery_loop/1` | Discovery Loop, Discover, `discovery_loop`, `discovery-loop` | Creation-retired; existing instances eligible |
| Collector | `boards_collections.collection_atlas/1` | Collection Atlas, Collector, `collection_atlas`, `collection-atlas` | Creation-retired; existing instances eligible |
| Hearth | `hybrid_club.hearth/1` | Hearth | Creation-retired; existing instances eligible |
| Open Hours | `hybrid_club.open_hours/1` | Open Hours, `open_hours`, `open-hours` | Creation-retired; existing instances eligible |

The active creation set remains exactly:

- `chat_community.channel_hub/1`
- `editorial_journal.reader/1`
- `gallery_showcase.showcase_wall/1`

Case, punctuation, owner-facing aliases, arbitrary version strings, unrelated client lifecycle flags, and spoofed eligibility fields do not bypass the policy.

## Pre-edit creation and runtime graph

| Concern | Authority/path before retirement | Final disposition |
| --- | --- | --- |
| Raw recipe definitions | `templateCompiler/diversityCatalog.cjs` | All seven definitions retained for internal/runtime characterization |
| Creation catalog | `diversityCatalog` → `builderCatalog.cjs` → `GET /verses/builder/catalog` | Public projection filters creation-retired entries; internal projection is explicit |
| Frontend catalog | Creator fetches `/verses/builder/catalog`; `verseBuilderCatalog.js` is a static fallback/mirror | Retired fallback options/copy removed; no frontend lifecycle deny list added |
| Preview | `previewBuilderCompile` → resolver → compiler | Eligibility checked before resolution/compilation and again by creation-mode compiler |
| Ordinary creation | `createVerseInstance` → compile → identity → default binding flags → atomic model wrapper/RPC | Early stale-input gate, compiler gate, late server-derived identity gate, and model gate |
| Direct recipe-instance persistence | `insertRecipeInstance` and `createRecipeInstanceForNewVerse` | Gate runs before Supabase insert/orchestration; explicit existing-row backfill context is the only bypass |
| Atomic create wrapper | `verseModel.createVerseWithRecipeInstance` → `create_verse_with_recipe_instance` RPC | Gate runs immediately before RPC |
| Migration | `migrateVerseRecipeHandler` → Config Core `applyRecipeMigration` → atomic migration RPC | Target denied before compilation, existing-instance read, owner/RPC access, binding, or mutation |
| Defaults/starters | Resolver default plus Design Studio default-binding policy | Retired-only archetypes resolve to no recipe; no silent substitution; three active default bindings unchanged |
| Clone/import/duplicate/restore | Source/route scan | No route capable of a new recipe-instance mutation was found; regression contract locks this result |
| Existing runtime | Raw recipe lookup, persisted recipe identity, runtime compilers, serializers, commands, Resources, profiles, shares/deep links | Creation filtering is not applied; executable runtime source remains present |
| Historical/support views | Existing instance and audit/reporting source | Unchanged |
| Live inventory | Production count/ID query | `NOT_INSPECTED`; read-only production inspection was not explicitly authorized |

## Canonical retirement authority and consumers

The canonical authority is `backend-logic/verseArch/templateCompiler/recipeCreationPolicy.cjs`. It owns exactly four identities and exposes:

- lifecycle `creation_retired`;
- `existingInstanceEligible: true`;
- `newInstanceEligible: false`;
- `creatorVisible: false`;
- `catalogDiscoverable: false`;
- `migrationTargetEligible: false`;
- `cloneTargetEligible: false`;
- `defaultSelectable: false`;
- reason `retired_from_mvp_creation_2026_08_13`.

The stable public contract is:

```json
{
  "code": "recipe_creation_retired",
  "message": "This recipe is no longer available for new Verses."
}
```

Consumers are the public catalog/resolver, creation-mode compiler, preview and create handlers, recipe-instance service, atomic Verse model wrapper, Config Core migration service, migration handler, and Creator stale-client UX. The default runtime compiler deliberately does not enforce creation eligibility.

The Creator returns a stale client to the active three-recipe selection surface, clears the invalid selection, exposes the public message through an alert, and performs no substitute creation.

## Existing-instance compatibility

| Retired recipe | Evidence | Runtime result |
| --- | --- | --- |
| Discovery Loop | Existing-mode exact compile/validate; 100 catalog/compiler/runtime-source assertions; production bundle token present | Definition, frontend runtime, ranking/signal, commands, resources, and persisted-identity behavior retained |
| Collection Atlas | Existing-mode exact compile/validate; 98 catalog/compiler/runtime-source assertions; production bundle token present | Definition, atlas surface, commands, resources, and persisted-identity behavior retained |
| Hearth | Existing-mode exact compile/validate; 123 Hybrid Club scaffolding, 56 family-certification, and shared soft-presence assertions; production bundle token present | Hybrid Club live-row-by-verseId, prompt/presence/drop/resource/command behavior retained |
| Open Hours | Existing-mode exact compile/validate; 123 Hybrid Club scaffolding, 56 family-certification, and shared soft-presence assertions; production bundle token present | Cadence, ritual, archive, resource, command, and live-row-by-verseId behavior retained |

No runtime recipe definition, route, command provider, resource adapter, serializer, share/deep-link lane, profile/subaccount lane, or production bundle module was removed. Source edits in runtime modules outside the creation graph are documentation-reference comments only.

This is source/fixture/build characterization, not a claim that production rows were queried. Existing production rows were untouched and the live inventory remains `NOT_INSPECTED`.

## Migration and production-data verdict

- `NO_PRODUCTION_DATA_MIGRATION_REQUIRED`
- `NO_EXISTING_INSTANCE_MUTATION_REQUIRED`
- No Supabase migration file was added.
- No backend `.env` credential was used.
- No SQL, RPC, production query, write, backfill, binding change, Config Core revision, outbox operation, or live-data inspection ran.
- No existing Verse, recipe instance, membership, content row, Resource, status, runtime flag, config, or Design Studio binding was deleted, archived, rewritten, suspended, or migrated.
- The existing-instance backfill script remains possible only through an explicit `existing_instance_backfill` service context; it was not executed.

## Archive destination and classification

### Inventory and counts

| Measure | Result |
| --- | ---: |
| Documentation files inspected | 1,275 |
| Original inventory files kept active | 133 |
| Files moved | 1,142 |
| Maximal evidence/proof directories moved | 34 |
| Total archived bytes | 113,009,995 |
| Per-file SHA-256 matches | 1,142 / 1,142 |
| Archive files including six manifest/index files | 1,148 |
| Destination collisions with different bytes | 0 |
| Selected dirty/untracked files | 0 |
| Selected symlinks | 0 |
| Current active docs files after pointer/plans/reports | 136 |

### Archived classes

The move set contains completed or superseded construction, recon, rebuild, redesign, realignment, owner-polish rounds, responsive/accessibility corrections, one-off closures, recipe tooling, and their screenshot/CSV/JSON/NDJSON evidence. It includes purely historical build/polish material for the four creation-retired recipes while retaining their runtime source.

Archive ownership totals are:

| Recipe/system | Files |
| --- | ---: |
| Channel Hub | 609 |
| Design Studio | 222 |
| Showcase Wall | 141 |
| Reader | 91 |
| Cross-recipe construction | 18 |
| Discovery Loop | 13 |
| Verse Creator / Verse Studio | 13 |
| Collection Atlas | 9 |
| Recipe tooling | 9 |
| Open Hours | 7 |
| Hearth | 5 |
| Self-Verse rebuild | 5 |

The 34 maximal proof units include the complete `docs/recipes`, recipe-construction, self-Verse rebuild, Channel Hub profile/responsive/phase-04 evidence, Reader recon/closeout/certification evidence, Showcase polish-round evidence, Design Studio reconstruction evidence, and historical Channel Hub design/review/implementation/report/screenshot/tooling directories. Loose reports in the same classes were mapped individually.

### Explicit keep result

The active tree retains:

- `docs/blueprint.md`, `docs/variant-layer-docs/variantContext.md`, and `docs/variant-layer/DECISIONS.md`;
- Phase 0–3 compatibility, pinned-legacy, predefined-Verse, migration, and production-health authorities;
- the live Channel Hub security certification;
- frozen Channel Hub core, Shape Contract, API/DB contracts, local/deploy runbooks, reference index, and fleet binding report;
- Reader canonical runtime closure, Design Studio reconciliation/integration certification, and final polish/Studio contract freeze;
- Showcase Design Studio integration freeze and logical-authority closure;
- current Design Studio backend packaging/binding operator, DS-R4 authority persistence/apply, and DS-R5 real Shape Contract freeze authorities;
- current Config Core/default-binding/operator/security authorities and all next-phase platform work;
- all parking briefs, owner notes, and uncertain-purpose material.

## Archive manifests and reference repair

- Active pointer: `docs/RECIPE_ERA_ARCHIVE.md`
- Human archive index: `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13/ARCHIVE_INDEX.md`
- JSON manifest: `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13/manifests/archive-manifest.json`
- CSV manifest: `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13/manifests/archive-manifest.csv`
- Pre-move plans: the same `manifests/` directory as `pre-move-plan.json` and `pre-move-plan.csv`
- Reconciliation record: `manifests/verification.json`

Reference result:

- 29 current links/references repaired, including the active Channel Hub index/runbook, executable-source comments, Creator visual-test evidence paths, and a current Design Studio authority link;
- 51 deliberately historical exact-path occurrences retained in older reports, decisions, the user brief, and the Rora Vault; every old path has an exact manifest mapping;
- 0 product source/test/build dependencies on the sibling archive;
- 87 active Markdown files scanned, 1 live local Markdown link checked after pruning, 0 broken local links;
- current-authority paths in all 1,142 JSON manifest records resolve in the active repository when the field names a concrete `docs/**` file.

Historical evidence bytes were not rewritten. Production certification references and sealed metadata were not mutated.

## Archive safety and reconciliation

The safe sequence was:

1. classify and hash all 1,142 tracked-clean regular files;
2. create human and machine pre-move plans;
3. prove deterministic destinations and zero collisions;
4. copy all bytes without overwrite;
5. verify count, size, and SHA-256 for every source/destination pair;
6. dry-run the exact NUL-delimited path list;
7. remove only those exact tracked source paths with Git-aware removal;
8. repeat source-absence, archive-presence, byte, and digest reconciliation.

Post-copy checks found 0 symlinks, 0 `.env`/private-key/SQL-dump sensitive filenames, and 0 credential-value/private-key/bearer/database-URL pattern matches. Historical setup text contains environment-variable names only, without values. The sanitized Showcase evidence remains evidence metadata, not private production content.

## Files changed

### Active Rora repository

Production creation-policy changes are limited to:

- the new canonical `recipeCreationPolicy.cjs`;
- compiler/catalog/resolver projections;
- Verse create/preview/migration, Config Core migration, recipe-instance, and model mutation gates;
- the explicit existing-instance backfill context;
- Creator catalog fallback, stale denial UX, preview-only copy cleanup, focus/accessibility styling;
- active reference/index repairs.

Tests add the 36-assertion retirement contract, extend Gate H, update existing retired-recipe characterization to request the internal projection, use production-shaped three-recipe Creator fixtures, and redirect historical evidence output to ignored `test-results/recipe-era/**` paths. A clean-environment ESM import-order mismatch in the Gate H offline test was corrected so its documented dummy offline environment is established before database-adjacent modules load.

The documentation change is 1,142 exact Git-tracked removals after verified external copies, plus the active pointer, pre-move plan, this report, and bounded reference repairs.

### Rora Archives

The new plain-directory root contains the 1,142 preserved artifacts beneath recipe/system taxonomy and six manifest/index files. It is not a Git repository, so there is no archive-side branch, commit, staging area, push, or dirty-worktree state.

## Verification ledger

### Backend and contract suites

| Verification | Result |
| --- | ---: |
| Builder Catalog contract | 518 / 518 |
| Builder Catalog/Compiler consistency | 99 / 99 |
| Channel Hub runtime | 7 / 7 |
| Reader Catalog/Compiler | 67 / 67 |
| Showcase Catalog/Compiler | 63 / 63 |
| Discovery Loop Catalog/Compiler | 100 / 100 |
| Collection Atlas Catalog/Compiler | 98 / 98 |
| Builder soft-presence/dynamic recipe | 209 / 209 |
| Hybrid Club scaffolding | 123 / 123 |
| Hybrid Club family certification | 56 / 56 |
| Design Studio default binding policy | 7 / 7 |
| Retired recipe creation contract | 36 / 36 |
| Gate H recipe migration offline contract | 17 / 17 |
| Combined contract assertions | 1,400 / 1,400 |

Backend package syntax and explicit syntax checks for all changed backend source/test modules passed.

### Frontend and build

- Scoped ESLint for `VerseCreatorFlow.jsx` and `verseBuilderCatalog.js`: passed.
- Production Vite build: passed, 2,364 modules transformed.
- Production bundle retained each retired runtime identity: Discovery Loop in 1 asset, Collection Atlas in 1, Hearth in 2, and Open Hours in 2.
- Creator Playwright and theme proof: 11 / 11 passed.
- Creator coverage: 1440, 1024, 768, 390, 320, 200% zoom, mobile drawer, active-set exactness, serious/critical axe scan, stale typed denial, and theme proof.

### Archive and repository integrity

- Archive reconciliation: 1,142 / 1,142 files and digests; 113,009,995 / 113,009,995 bytes.
- Product dependency scan: 0 archived-path references in backend, frontend, admin tests, scripts, and package inputs.
- Active Markdown link scan: 0 broken.
- Sensitive-data scan: 0 filename/value hits.
- `git diff --check`: passed for unstaged task edits.
- `git diff --cached --check`: passed for exact archive removals.

## Fixed, partial, deferred, and audit-mismatch items

### Fixed

- Exact four-recipe source lifecycle and public denial contract.
- Public creation catalog and Creator active set.
- Stale client, alias/case/version/spoof, resolver substitution, compiler, direct service/model, migration, and default-binding bypasses.
- Existing-instance/runtime isolation and production-bundle retention.
- Recipe-era archive copy, manifest, pointer, reference repair, digest reconciliation, and security scan.
- Gate H offline test's pre-existing ESM environment setup mismatch.

### Partially fixed

- None.

### Deferred

- Read-only production counts/IDs and live existing-instance browser exercises are `NOT_INSPECTED` because production inspection was not explicitly authorized. No live environment was contacted. Source, fixture, contract, and production-build evidence is green.

### Audit mismatch

- Repository-wide frontend `npm run lint` is not currently green: 23 errors and 74 warnings occur in unrelated, unchanged files such as `collectionAtlasBlock.jsx`, `AestheticProfileExpandedBlock.jsx`, `ownerSetupBlock.jsx`, `FeedSection.jsx`, `VersesSection.jsx`, `verseVisuals.js`, `verseContext.js`, and `vite.config.js`. The two task-owned frontend files pass scoped ESLint. These unrelated findings were not modified under the repository's small-diff rule.

### Residual risk

- The archive is a plain directory rather than a Git repository. Durability and reversibility rely on its byte-preserving taxonomy plus CSV/JSON manifests and SHA-256 record, not an archive-side commit.
- Existing-instance compatibility was verified offline and in the production build, not against live rows. Re-enabling a retired recipe remains a separate product decision and source-policy/runtime-certification review.

## Active roadmap

The active flagship set is Channel Hub, Reader, and Showcase Wall. The next platform phase is:

1. two additional layout arrangements for each flagship recipe;
2. Command Panel V2;
3. Verse Creator V2;
4. main Rora reconciliation with the Self-Verse/Variant Layer;
5. Admin Panel alignment;
6. final MVP certification, deployment hardening, and user release.

## Final stop statement

RORA RETIRED-RECIPE AND DOCUMENT ARCHIVE GREEN / RETIRED_RECIPE_AND_DOC_ARCHIVE_COMPLETE. The exact recipes `media_social.discovery_loop/1`, `boards_collections.collection_atlas/1`, `hybrid_club.hearth/1`, and `hybrid_club.open_hours/1` are creation-retired through `backend-logic/verseArch/templateCompiler/recipeCreationPolicy.cjs`: they are absent from all new-Verse surfaces and every authoritative creation path rejects them with zero write, while all existing instances remain unchanged and functional. 1,142 historical recipe-era files and 34 evidence directories totaling 113,009,995 bytes were moved to `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13`, with original paths and SHA-256 digests recorded in `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13/manifests/archive-manifest.json`. No recipe/runtime source or production row was deleted, no existing Verse was archived, and no commit/push/deploy/live-data mutation occurred. The active MVP recipe set is Channel Hub, Reader and Showcase Wall; the next phase is additional flagship layouts followed by Command Panel V2 and Verse Creator V2.
