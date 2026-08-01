# Variant Layer — Global Verse Design Studio DS-R0 Current-State Recon Report

**Recon key:** `variant_layer_global_verse_design_studio_ds_r0_current_state_recon`  
**Date:** 2026-07-25  
**Repository:** `/home/iamnaym0ri/projects/rora`  
**Verdict:** **YELLOW**  
**Execution class:** report/evidence only

## Scope, method, and evidence language

This report answers the current-state and planning questions in
`docs/parkingLot.md`. It does not authorize or implement a Design Studio,
Shape Contract, Config Core extension, recipe change, profile adapter,
database change, deployment, or production operation.

Authority was resolved in this order:

1. the owner direction in `docs/parkingLot.md`;
2. repository rules in `AGENTS.md`;
3. `docs/variant-layer-docs/variantContext.md`,
   `docs/blueprint.md`, and `docs/variant-layer/DECISIONS.md`;
4. current source, schemas, and executable tests;
5. accepted reports and historical design sources.

The labels below mean:

- `SOURCE_VERIFIED`: read in current repository source.
- `CONTRACT_VERIFIED`: established by a current executable or declarative
  contract.
- `SCHEMA_VERIFIED`: established by a current validation or SQL schema.
- `AUTHORITY_VERIFIED`: the canonical owner/writer was identified.
- `TEST_VERIFIED`: a bounded test was run in this recon and passed.
- `BUILD_VERIFIED`: a current build was run and passed.
- `PROD_READ_VERIFIED`: a bounded production read was performed.
- `OWNER_DECISION_REQUIRED`: the repository cannot make this product/design
  decision for the owner.
- `PROPOSED_NOT_IMPLEMENTED`: planning output only.
- `NOT_RUN`: deliberately not verified in this recon.

The pre-existing dirty changes to `docs/parking.md` and `docs/parkingLot.md`
were not edited, normalized, staged, or reverted. The only created artifact is
this report. `SOURCE_VERIFIED`

---

## 8.1 Executive verdict

### YELLOW

Current ownership is sufficiently mapped for a bounded contract/resolver
foundation phase, but it is not sufficiently specified to start the Design
Studio or freeze a recipe visual contract.

The positive foundation is concrete:

- Config Core is the sole canonical durable configuration writer and already
  provides whole-document validation, compare-and-swap revision checks,
  idempotency, revision history, audit/event records, invalidation, drift
  handling, and current-rules rollback. `AUTHORITY_VERIFIED`
- The recipe catalog/compiler has a static allowlist for the current coarse
  `designProfile` controls. `CONTRACT_VERIFIED`
- the universal Command system has a single provider/intent/overlay path;
  recipes do not need their own Studio. `AUTHORITY_VERIFIED`
- Resource Core owns media storage, visibility, moderation, and access,
  including signed access for private files. `AUTHORITY_VERIFIED`
- Channel Hub's Switchboard is a recipe-owned, presentation-only renderer
  with isolated `.sbw` styling, validated safe envelopes, deterministic
  fixtures, and responsive/a11y harnesses. It is a strong first preview
  specimen. `CONTRACT_VERIFIED`
- Channel Hub profile content/privacy and recipe-owned presentation are
  already separable. `AUTHORITY_VERIFIED`

The bounded blockers are also concrete:

1. `backend-logic/verseArch/shapeContracts/` does not exist. There is no
   executable Shape Contract, per-recipe contract version, visual capability
   region, or load-time contract validator. `SOURCE_VERIFIED`
2. Config Core resolver V1 explicitly has no L2 recipe-contract layer and no
   semantic Verse/surface/group/entity visual override model.
   `SOURCE_VERIFIED`
3. No static global control registry or preview registry exists.
   `SOURCE_VERIFIED`
4. The owner has not yet approved the Channel Hub polished base values,
   mutable properties, allowed scopes, or accessibility constraints.
   `OWNER_DECISION_REQUIRED`
5. Current compiler output is `manifestVersion: 1` and recipe instances
   commonly carry `recipe_version: 1`, but neither is an executable visual
   contract version. Stored future overrides therefore cannot yet bind safely
   to a recipe visual capability contract. `SCHEMA_VERIFIED`

The next permissible work is architecture and director synthesis, not Studio
implementation. `PROPOSED_NOT_IMPLEMENTED`

### Verification summary

Fifteen bounded offline contract scripts completed with 1,014 observed checks
passing:

| Evidence | Result |
|---|---:|
| Builder catalog | 591/591 |
| Config Core offline contract | 104/104 |
| mutation command registry | 17/17 |
| runtime projection boundary | 12/12 |
| universal Command provider architecture | 153/153 |
| Channel Hub canonical presentation selection | 8/8 |
| Channel Hub account manifest/policy | 10/10 |
| Channel Hub account patch schema | 11/11 |
| Channel Hub account serialization/privacy | 24/24 |
| frontend owner Config Core mutation controller | 9/9 |
| Switchboard fixture validity/coverage/determinism/privacy | 48/48 |
| Switchboard presentation view model | 27/27 |

All rows above are `TEST_VERIFIED`.

Additional evidence:

- `sha256sum -c` passed for
  `archives/channel-hub-legacy-presentation-r7c/SHA256SUMS`.
  `TEST_VERIFIED`
- repository search found the obsolete `channel_hub_legacy` key only in
  adversarial tests, not production source. `SOURCE_VERIFIED`
- the three archive artifacts and the R7C report are tracked by Git.
  `SOURCE_VERIFIED`
- a current production build was unnecessary for this report-only
  conclusion and was not run. `BUILD_VERIFIED: NOT_RUN`
- production was not queried. Repository schema and source were sufficient,
  and private/authenticated flows were out of scope.
  `PROD_READ_VERIFIED: NOT_RUN`

Command/environment limitations were kept separate from product findings:

- `backend-logic/tests/variantLayerResolverTranslatorContract.mjs` was
  attempted without production credentials and exited during import because
  `SUPABASE_URL` was absent. Its assertions did not run; this is
  `NOT_RUN`, not a failing product contract. The broader Config Core offline
  contract did run and pass.
- one archive-reference search was first invoked from the archive directory,
  so its relative source paths did not exist. The same search was immediately
  rerun from repository root and completed. This has no product implication.

---

## 8.2 Current-state source inventory

### Governing authority and historical context

| Concern | Current source | Classification |
|---|---|---|
| repo rules | `AGENTS.md` | binding repository instruction |
| Variant context | `docs/variant-layer-docs/variantContext.md` | governing context |
| architecture | `docs/blueprint.md` | governing blueprint |
| accepted decisions | `docs/variant-layer/DECISIONS.md` | binding decision ledger |
| owner execution brief | `docs/parkingLot.md` | current owner direction |
| Channel Hub current master packet | `docs/instructions.md` | current owner/source packet |
| original visual artifact | `docs/designSpecs.html` | decoded historical design input |
| decoded design source | `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.md` | historical blueprint; current v2/source wins on conflict |
| current total recon | `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-total-recon-packet.md` | accepted report; claims rechecked in source |
| canonicalization closure | `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r7c-canonicalization-legacy-archival-closure-report.md` | accepted historical evidence |

### Runtime and product sources

| Concern | Exact paths | Ownership/classification |
|---|---|---|
| recipe/compiler truth | `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`, `compiler.cjs`, `validator.cjs`, `templates/aesthetic_club.cjs` | current compiler input and transforms |
| Creator catalog | `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`, `builderPresentationCatalog.cjs`, `builderPreview.cjs`, `index.cjs` | catalog v2 API and presentation copy |
| current "contract" adjunct | `backend-logic/verseArch/templateCompiler/behaviorContract.cjs` | behavioral helper, not a Shape Contract |
| Config Core schema | `backend-logic/verseArch/configCore/configCoreSchema.js` | L0 schema v1 |
| legacy translation | `backend-logic/verseArch/configCore/legacyTranslator.js` | legacy builder config to canonical document |
| resolver/provider | `backend-logic/verseArch/configCore/resolverV1.js`, `configProvider.js`, `runtimeProjection.js` | L1 resolution and valid runtime projection |
| canonical write | `backend-logic/verseArch/configCore/configCoreService.js`, `configCoreModel.js`, `configCoreController.js`, `configCoreRoutes.js` | single Config Core writer |
| mutation allowlist | `backend-logic/verseArch/configCore/mutationCommandRegistry.js`, `adminPatchCanonical.js` | server-owned owner command surface |
| history/operations | `backend-logic/verseArch/configCore/invalidationBroadcast.js`, `verseEventInvalidation.js`, `verseEventPoller.js`, `configDriftJob.js`, `writerCutover.js`, `rolloutFlags.js` | invalidation, drift, and cutover support |
| Creator | `rora-frontend/src/pages/VerseCreatorFlow.jsx` and `backend-logic/verseArch/verseService.js` | create UI and server creation orchestration |
| universal Command | `rora-frontend/src/commands/commandRegistry.js`, `providers/recipeProviderRegistry.js`, `providers/globalCommands.js`, recipe providers, `rora-frontend/src/blocks/features/commandPanelBlock.jsx` | one global composition/entry owner |
| current design sheet | `rora-frontend/src/blocks/features/actionSheetBlock.jsx`, `rora-frontend/src/verseNav.jsx` | generic current `designProfile` mutation UI |
| block registry | `rora-frontend/src/blocks/blockPayload.js` | eager production block map; not a preview registry |
| runtime theme bridge | `rora-frontend/src/Verse.jsx`, `rora-frontend/src/verse-channel-hub.css` | Verse-wide `--rora-*` CSS variables |
| non-Channel presentations | `hybridClubLoungeBlock.jsx`, `readerArchiveBlock.jsx`, `showcaseWallBlock.jsx`, `collectionAtlasBlock.jsx`, `discoveryLoopBlock.jsx` under `rora-frontend/src/blocks/features/` | recipe presentation implementations |
| Channel presentation authority | `backend-logic/verseArch/channelHub/presentationSelection.js`, `rora-frontend/src/blocks/features/channel-hub/runtime/presentationSelection.js` | canonical Switchboard v2 selection |
| Channel adapter schemas | `backend-logic/verseArch/channelHub/contracts/switchboardAdapterSchemas.js`, `rora-frontend/src/blocks/features/channel-hub/contracts/adapterContracts.js` | safe data envelopes, not visual capability contracts |
| Switchboard presentation | `rora-frontend/src/blocks/features/channel-hub/switchboard/` | recipe-owned presentation primitives and `.sbw` CSS |
| Switchboard runtime | `rora-frontend/src/blocks/features/channel-hub/runtime/` | transport/controllers adapting safe payloads into presentation |
| account/profile policy | `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`, `compiler.cjs`, `verseService.js`, `verseController.js`, `schemas/channelHubAccountPatchSchema.js` | compiler policy plus account content/privacy owner |
| account renderer/editor | `rora-frontend/src/blocks/features/channelHubAccount/` | Channel Hub recipe-owned profile presentation |
| Resource/media | `backend-logic/verseArch/resources/`, `rora-frontend/src/api/verseResourcesCore.js`, `verseResources.js` | canonical Resource ownership/access |
| persistence SQL | `backend-logic/scripts/sql/2026-07-12_variant_layer_config_core.sql`, `2026-07-13_variant_layer_phase3_resolver_cutover.sql`, `2026-07-15_variant_layer_phase3_gate_h_prereq_verse_recipe_instances_schema_source.sql` | repository schema source |
| legacy archive | `archives/channel-hub-legacy-presentation-r7c/` | tracked, checksum-valid, non-runtime evidence |

### Contract taxonomy: what current names actually mean

| Current artifact | What it is | What it is not |
|---|---|---|
| catalog v2 | Creator/compiler-compatible recipe metadata | per-recipe executable Shape Contract |
| compiler recipe entries | defaults, grammar, allowlists, policies | versioned visual surface/mutability contract |
| `manifestVersion: 1` output | runtime payload envelope version | recipe visual contract version |
| `recipe_version` | recipe-instance identity/migration field | currently populated presentation capability version |
| `builder_config` | legacy owner/create inputs retained in `builderSurface` | canonical arbitrary design document |
| Config Core schema v1 | bounded canonical config document | L2 recipe-contract validation |
| Switchboard adapter schemas | safe runtime data envelopes | visual property declarations |
| Switchboard fixtures | deterministic preview/test data | production contract source |
| design blueprint/reports | design and historical evidence | executable runtime authority |

All distinctions above are `SOURCE_VERIFIED`; the absence of an executable
Shape Contract is the principal `CONTRACT_VERIFIED` gap.

---

## 8.3 Recipe inventory matrix

All seven current recipes are served from catalog version `2`. None has a
catalog-declared alias or a per-recipe executable Shape Contract/version.
Compiler output uses manifest version `1`; recipe-instance version is a
separate identity field and must not be treated as visual contract
certification. `CONTRACT_VERIFIED`

| Canonical archetype.recipe | Structure and canonical presentation | Current base visual state | Current design mutability / Creator choices | Profile owner | Legacy state |
|---|---|---|---|---|---|
| `hybrid_club.hearth` | `single_room`; `hybridClubLounge`; variant `cozy`, mode `intimate`, starter `cozy_hearth` | ember / `#e8a24a` / void / cozy / serif / single-room / quote | recipe allowlist: palette, hex accent, surface, density, typography, navigation, empty state, HTTP(S) banner; Creator variant/mode/starter/preset | no validated recipe profile-surface contract; existing account/profile systems remain content owner | current canonical catalog recipe; no recipe archive lane found |
| `hybrid_club.open_hours` | `single_room`; `hybridClubLounge`; `daily_ritual`, `club`, `daily_room` | violet / `#9aa6f5` / midnight / comfortable / Inter / single-room / minimal | same coarse controls as Hearth; Creator variant/mode/starter/preset | no validated recipe profile-surface contract | current canonical catalog recipe |
| `media_social.discovery_loop` | `multi_region`; `discoveryLoop`; `feed_society`, `loop`, `starter_loop_foundation` | ocean / `#3fe0c8` / midnight / compact / Inter / lobby / minimal | restricted palette/surface/density/type/lobby/minimal/banner; Creator variant/mode/starter/preset | no validated recipe profile-surface contract | current canonical catalog recipe |
| `boards_collections.collection_atlas` | `multi_region`; `collectionAtlas`; `moodboard_studio`, `atlas`, `moodboard_studio` | mono / `#5aa87a` / slate / comfortable / serif / lobby / minimal | restricted catalog controls; Creator variant/mode/starter/preset | no validated recipe profile-surface contract | current canonical catalog recipe |
| `chat_community.channel_hub` | `multi_region`; exact canonical key `channel_hub_switchboard_v2`; `public_community`, `large`, `topic_network` | Rora teal / midnight / compact / Inter / hairline rail / rounded channel row / list member rail / rails; Switchboard adds isolated base tokens | palette, accent, surface, density, typography, rail/channel/member styles, navigation, banner, compatible account style; Creator variant/mode/starter/preset | `channelHubAccount` compiler policy plus recipe-owned `ChannelHubAccountSheet/Card`; account subsystem owns content/privacy | Switchboard v2 only for active instances; prior renderer is tracked archive evidence and cannot be selected |
| `editorial_journal.reader` | `multi_region`; `readerArchive`; `research_archive`, `archive`, `research_archive` | mono / `#c2a35e` / dark / comfortable / serif / lobby / minimal | restricted catalog controls; Creator variant/mode/starter/preset | author identity is a recipe capability, but no validated vNext profile-surface expectation exists | current canonical catalog recipe |
| `gallery_showcase.showcase_wall` | `multi_region`; `showcaseWall`; `artist_portfolio`, `wall`, `starter_portfolio_wall` | mono / `#cf4a3a` / dark / spacious / serif / gallery-spine / minimal | restricted catalog controls; Creator variant/mode/starter/preset | no validated recipe profile-surface contract | current canonical catalog recipe |

### Significant surface/capability inventory

| Recipe | Current significant surfaces/capabilities visible in catalog or renderer |
|---|---|
| Hearth | Verse identity, one lounge/feed room, prompts, ambient/presence presentation, drops/pins, Resource materials |
| Open Hours | Verse identity, one session lounge/feed, cadence/scheduler/archive presentation, featured responses, Resource materials |
| Discovery Loop | identity, media feed/loop, discovery lanes and signals, tag filters, Resource material |
| Collection Atlas | identity, collection/board canvas, atlas entries, section map, source metadata, Resource material |
| Channel Hub | domain mast, Verse shell, room groups, channel nodes, stage and mast, messages, composer, People/Material/Reference context, dock, account overlay, Resource shelf, empty/loading/error states |
| Reader | reader/archive, works/articles, index/reference shelf, author identity, Resource material |
| Showcase Wall | showcase/gallery wall, works/media, materials, boards, identity, Resource material |

These are current product/compiler capabilities, not automatically mutable
visual surfaces. `SOURCE_VERIFIED`

### Present mutation truth

- Creator persists `designProfile` in `builderConfig`; variant/mode/starter and
  recipe identity are creation/recipe-instance decisions.
- the current post-create Design sheet sends the complete top-level
  `designProfile` through Config Core when the client gate is enabled, with a
  legacy `/admin/config` fallback when it is not.
- mutation registry source describes `designProfile` as the only currently
  exercised live owner design sender.
- no current recipe supports semantic per-surface, per-room, or per-channel
  visual values.
- `behaviorProfile` and `lookProfile` affect bespoke Creator preview only and
  are not included in the final `builderConfig`. This is an audit mismatch, not
  a hidden persisted capability.
- Creator Access-step permission/moderation controls have no-op `onChange`
  handlers. They are decorative in current source and must not be represented
  as implemented capability.

These findings are `SOURCE_VERIFIED`.

### Creator creation/rollback disposition

- The six-step Creator reads catalog v2, resolves recipe/variant/mode/starter
  defaults, requests debounced `/verses/builder/compile-preview`, then posts
  one `builder_config` to `/verses/create`.
- A successful create navigates to the compiled default surface with
  `freshCreation` and `openCommandPanelSetup`; first-run tasks come from the
  compiled catalog/manifest summary.
- The server validates authentication, maintenance containment, request shape,
  slug uniqueness, moderation-sensitive identity copy, and compile output
  before creating.
- The preferred RPC creates Verse, recipe instance, and starter room/channel
  state atomically. Current source retains a sequential fallback if that RPC
  is missing/fails; some fallback seed/stamp steps are best effort.
- when ID-first rollout is enabled for an eligible recipe, the Verse remains
  hidden until canonical Config Core authority and a valid projection exist;
  failure returns a typed `verse_provisioning_failed` without an active partial
  Verse. When that path is not active, create-then-canonicalize can leave a
  functional Verse on the legacy lane and logs the result.
- DS-R0 did not inspect or infer live rollout flag values.

Future Creator reuse should be limited to contract properties explicitly
marked `creationAvailability`. Initially that should be Verse-wide base
palette/accent/surface/typography/density and a Resource-backed banner if
approved. It should use the same registry descriptor and server validator as
the Studio, not duplicate React controls or persist room/channel target
overrides before those targets exist. `PROPOSED_NOT_IMPLEMENTED`

### Current visual-state field ledger

| Field/family | Source and persistence | Writer and validation | Reader/scope | Disposition |
|---|---|---|---|---|
| `variant.designDefaults` | static compiler catalog; copied into compile resolution | repository review; compiler-known shape | compiler, recipe-wide | canonical coarse base input, not a frozen visual contract |
| `designProfile.preset` | Creator/Design sheet into builder config/Config Core builder surface | known static preset; unknown dropped | compiler, Verse-wide | current canonical owner choice |
| `palette` | `designProfile` | recipe enum allowlist | compiler token resolver, Verse-wide | current supported coarse control |
| `accent` | `designProfile` | strict `#RRGGBB` | `--rora-accent`; Switchboard `--sbw-runtime-accent`, Verse-wide | current supported; renderer use is partial |
| `surface` | `designProfile` | recipe enum allowlist | `--rora-bg-base` and recipe CSS, Verse-wide | current supported; Switchboard bridges base only |
| `density` | `designProfile` | recipe enum allowlist | compiler/runtime/recipe data attributes, Verse-wide | current coarse control |
| `typography` | `designProfile` | repository enum | runtime/recipe CSS, Verse-wide | current coarse control, not property-level type |
| `navigationSkin` | `designProfile` | recipe enum, with deferred values normalized | runtime renderer/navigation, Verse-wide | mixes visual and layout/navigation implications; not eligible for Studio without reclassification |
| `emptyState` | `designProfile` for non-Channel recipes | recipe enum | recipe presentation, Verse-wide | current coarse presentation choice |
| `railStyle`, `channelRowStyle`, `memberRailStyle` | Channel Hub `designProfile` | recipe enum | current compiler/runtime theme; not a Switchboard surface contract | current coarse choice; exact canonical effect needs owner audit |
| `accountStyle` | Channel Hub `designProfile` plus variant policy | compatible enum only | compiler `runtime.channelHubAccount` and recipe account overlay | presentation-policy choice; future Studio classification requires owner approval |
| `banner` | `designProfile` URL | syntactic HTTP(S), max 2,000 chars | recipe/Verse banner presentation | legacy-compatible but unsuitable for new Studio media persistence |
| `designProfile.key/version/instanceTokens` | Config Core schema v1 | structural and generic bounded-object checks | resolver/provider, Verse-wide | partial structured design envelope, no recipe-semantic validation |
| `builderSurface.designProfile` | immutable legacy translation of real builder profile | owner mutation command -> retranslate/compile/CAS | compiler input | compatibility source; not a new scoped store |
| `runtime.designTokens` | compiled projection | compiler output validation | `Verse.jsx` CSS-variable bridge | current effective coarse token projection |
| `--rora-*` | frontend runtime style variables | derived from validated manifest tokens | Verse runtime root | current presentation bridge, not persistence |
| `--sbw-*` | Switchboard isolated CSS | repository source; mostly hard-coded semantic tokens | `.sbw` renderer scope | canonical current renderer base, mutation undecided |
| recipe CSS literals/gradients | recipe presentation CSS | repository source review | component-local | canonical current presentation detail until owner polish; never infer mutability |
| `behaviorProfile`, `lookProfile` | Creator local state only | client controls | bespoke Creator preview | non-persisted preview-only, audit mismatch |
| arbitrary user CSS/HTML/JS/fonts | none found in current design path | not allowed | none | forbidden future capability |

`SOURCE_VERIFIED`

### Compiler safety and compatibility findings

- owner design values resolve as variant defaults, then preset, then owner
  values. Declared enum, `#RRGGBB`, and syntactic HTTP(S) URL constraints are
  applied; unknown declared-control values are dropped with warnings.
- an unknown recipe currently falls back to the first recipe for its
  archetype, and unknown variant/mode/starter values are normalized. A future
  contract loader must instead fail closed for unknown visual contract,
  control, surface, and preview keys.
- when a recipe has no `allowedDesignControls`, the compiler currently
  preserves the raw profile with a warning. This legacy behavior is not safe
  authority for future Design Studio data.
- `CATALOG_UPDATED_AT` is created with `new Date().toISOString()` at module
  load. It is not an immutable build/contract timestamp and must not be used
  for compatibility binding.

`SOURCE_VERIFIED`

### Canonical, legacy, predefined, and archive lane disposition

Config Provider has four deliberate lanes:

- `canonical`: reads canonical config only; a stale/invalid stored projection
  may be recomputed from canonical config when enabled, never from
  `builder_config`;
- `translated_legacy`: translates eligible legacy builder config in memory and
  does not write;
- `pinned_legacy`: intentionally serves the pinned legacy compatibility path;
- `predefined`: remains outside Config Core mutation.

Canonical projection failures fail closed or use a validated current canonical
last-known-good path; they do not make the legacy builder config a second
authority. `AUTHORITY_VERIFIED`

Future Studio behavior:

| Lane/state | Studio behavior |
|---|---|
| canonical current recipe + supported contract | editable only for server-projected declared properties/scopes |
| translated legacy | read-only or explicit canonicalization prerequisite; never persist Studio deltas into the adapter lane |
| pinned legacy | honest read-only/unsupported unless an exact pinned contract and migration decision exists |
| predefined/global | read-only unless that lane receives an explicit reviewed visual contract and writer decision |
| archived recipe artifact | never selectable, importable, or usable as fallback |
| unknown contract version | fail closed, preserve last valid/base presentation, no Apply |
| global kill/fallback | disable Studio write/preview capability and retain validated recipe/base or last-known-good canonical projection; never reactivate archive code |

The Channel Hub archive is evidence only. Its tar checksum passes, its files
are outside production roots, and the exact current selector has no legacy
key. `TEST_VERIFIED`

---

## 8.4 End-to-end topology

### Current topology

```text
diversityCatalog + builderPresentationCatalog
               |
               v
       template compiler
  defaults < preset < designProfile
               |
               v
 manifest v1 + runtime.designTokens
               |
        +------+-----------------------------+
        |                                    |
        v                                    v
legacy builder_config              Config Core schema v1
kept in builderSurface             L0 -> L1 resolver/provider
        |                                    |
        +----------------+-------------------+
                         v
                valid runtime projection
                         |
                         v
              Verse.jsx --rora-* bridge
                         |
                         v
        block/recipe presentation selection
                         |
          +--------------+----------------+
          |                               |
  generic recipe block        Channel Hub exact Switchboard v2
```

Current design state is coarse and Verse-wide. Config Core's structured
`designProfile` contains `{key, version, instanceTokens}`, while the actual
legacy owner `designProfile` remains in immutable `builderSurface` for the
compiler. Resolver V1 has no L2 recipe contract and does not merge semantic
surface/entity values. `SOURCE_VERIFIED`

### Proposed topology

```text
reviewed per-recipe Shape Contract vNext
 identity + structure + presentation capability region
                         |
               load-time schema validator
                         |
            static control/preview key checks
                         |
                         v
 Design Studio local draft ----> pure fixture preview
       (never persisted)          (no transport/auth)
                         |
                  Dry-run / Apply
                         |
                         v
 canonical Config Core owner command
 owner/capability + recipe + target proof + CAS
                         |
                         v
 typed semantic presentationOverrides + revision/audit
                         |
                         v
 deterministic presentation resolver
 base -> Verse -> surface -> group -> entity -> local draft
                         |
                         v
 validated effective presentation + source diagnostics
                         |
                         v
               recipe-owned renderer
```

This should be one Shape Contract authority. A physically separate imported
`presentation` module is acceptable for maintainability, but a parallel
visual-contract authority is not. `PROPOSED_NOT_IMPLEMENTED`

### Universal Command entry topology

The current Command registry composes global, archetype, recipe, member,
runtime, Resource, and manifest-derived descriptors. All seven current recipes
have registered providers; design entries emit
`OPEN_DESIGN_CUSTOMIZE_SHEET`, and `verseNav.jsx` opens the shared
`actionSheet` overlay. Command Panel owns discoverability, descriptor
composition, and intent dispatch—not the mutation service or recipe renderer.
`AUTHORITY_VERIFIED`

The future entry should be one stable descriptor, for example
`design:open-studio`, emitting `OPEN_VERSE_DESIGN_STUDIO`. Server-projected
capability determines whether the descriptor is active; Command routes to a
lazy Studio shell and does not embed Studio controls, preview logic, owner
checks, or recipe-specific JSX. Layout, permissions, membership, and behavior
remain separate Command/later-phase concerns. `PROPOSED_NOT_IMPLEMENTED`

---

## 8.5 Ownership ledger

| Concern | Authoritative owner | Explicitly rejected duplicate |
|---|---|---|
| recipe identity and structural grammar | reviewed Shape Contract, initially grounded in current compiler catalog | Studio, renderer, Command |
| canonical base design | recipe contract after hands-on polish/freeze | Studio defaults, Creator hardcoding |
| mutable visual declarations and scopes | recipe contract presentation region | frontend inference, CSS scanning |
| config persistence | Config Core single writer | recipe API, direct table write, browser storage |
| actor authority | server-side Config Core route/service capability proof | client role/owner inference |
| target binding | server with current Verse/room/channel/resource ownership checks | user-supplied IDs trusted by Studio |
| design control implementation | one static global control registry | per-recipe control forks, contract JSX |
| preview implementation | one static preview registry pointing to recipe-owned wrappers | arbitrary contract component/import |
| local draft | Studio session state | Config Core before Apply |
| profile content and privacy | account/subaccount/profile services and compiler policy | Design Studio |
| profile presentation | recipe-owned surface/component | global profile adapter |
| media storage/access/moderation | Resource Core | raw/signed URL in config, Studio upload authority |
| Command entry | universal Command provider/intent routing | recipe-embedded Studio |
| Creator first-run visual choices | Creator consuming the same safe descriptors/controls | duplicated schemas and controls |
| presentation resolution | server-owned contract-aware resolver; renderer receives effective values | CSS cascade as authority |
| recipe rendering | recipe-owned renderer | global Studio renderer |
| audit/history/rollback | Config Core revision/event system | local draft log or recipe-specific audit table |
| layout, permissions, membership, behavior | existing product owners and later Variant Layer phases | visual capability descriptors |

`AUTHORITY_VERIFIED` for current owners; future rows are
`PROPOSED_NOT_IMPLEMENTED`.

---

## 8.6 Contract vNext draft

### Recommendation

Grow the intended Shape Contract into a versioned, code-reviewed data contract
with a nested/composed presentation capability region. Do not place React,
HTML, CSS, selectors, functions, imports, expressions, or remote module URLs
in it. Contracts declare capabilities; they do not grant actor authority.
`PROPOSED_NOT_IMPLEMENTED`

### Non-binding shape

```yaml
contractVersion: "2.0.0"
identity:
  archetypeKey: "chat_community"
  recipeKey: "channel_hub"
  recipeVersion: 2
  aliases: []

structure:
  grammarKey: "multi_region"
  entityKinds: ["room", "channel"]
  relationships:
    - parent: "room"
      child: "channel"
  immutableInvariants:
    - "presentation values cannot create, delete, order, hide, or authorize entities"
    - "presentation values cannot change membership, posting, moderation, or privacy"

presentation:
  capabilityVersion: "1.0.0"
  rendererKey: "channel_hub_switchboard_v2"
  basePresentation:
    tokenSetKey: "channel_hub.switchboard.base.v1"
    surfaces:
      - "domain_mast"
      - "verse_shell"
      - "node_wall"
      - "room_group"
      - "channel_node"
      - "stage"
      - "stage_mast"
      - "message_list"
      - "composer"
      - "context_people"
      - "context_material"
      - "context_reference"
      - "live_dock"
      - "profile_card"
      - "status"
  surfaces:
    channel_node: {} # full example below
  globalDependencies:
    resources: "resource_core_v1"
    typographyRegistry: "rora_fonts_v1"
  forbiddenValueKinds:
    - "javascript"
    - "jsx"
    - "html"
    - "css"
    - "selector"
    - "remote_module"
    - "signed_url"
    - "user_font_url"

behavioral:
  # Separate declarations owned by existing/later product phases.
  creationOptions: []
  postCreationCommands: []

metadata:
  authoredAt: "review-time immutable value"
  status: "draft|frozen|deprecated"
  sourceRevision: "reviewed source identifier"

compatibility:
  minimumConfigSchemaVersion: 2
  resolverVersion: "2"
  controlRegistryVersion: "1"
  previewRegistryVersion: "1"
  upgradeKey: "chat_community.channel_hub.presentation.1"
  unknownContractPolicy: "fail_closed_last_valid"
```

### Complete proposed `channel_node` example

The owner has not approved these mutable properties or bounds. Every
declaration is `OWNER_DECISION_REQUIRED` and
`PROPOSED_NOT_IMPLEMENTED`.

```yaml
key: "channel_node"
rendererSurfaceKey: "channel_hub.channel_node.v1"
previewKey: "channel_hub.channel_node.v1"
targetKinds:
  - kind: "surface"
    identity: "channel_node"       # UI label: All channels
  - kind: "group"
    entityKind: "room"             # UI label: Channels in selected room
  - kind: "entity"
    entityKind: "channel"          # UI label: Selected channel

base:
  background: "#00000000"
  titleFontFamily: "space_grotesk"
  titleColor: "#EAEDF3"

mutable:
  - propertyKey: "background"
    label: "Channel background"
    valueSchema:
      kind: "color"
      format: "hex8"
      allowAlpha: true
    controlKey: "color.solid.v1"
    allowedScopes: ["surface:channel_node", "group:room", "entity:channel"]
    creationAvailability: "recipe_default_only"
    postCreationAvailability: "owner_capability_required"
    inheritance:
      resetAction: "delete_delta"
      sourceOrder: ["recipe", "verse", "surface", "group", "entity"]
    accessibility:
      contrastWith: ["titleColor", "topicColor", "focusRing"]
      minimumTextRatio: 4.5
    dependencies: []

  - propertyKey: "titleFontFamily"
    label: "Channel-title font"
    valueSchema:
      kind: "enum"
      values: ["space_grotesk", "ibm_plex_sans", "ibm_plex_mono"]
    controlKey: "typography.family.v1"
    allowedScopes: ["surface:channel_node", "group:room", "entity:channel"]
    creationAvailability: "recipe_default_only"
    postCreationAvailability: "owner_capability_required"
    inheritance:
      resetAction: "delete_delta"
      sourceOrder: ["recipe", "verse", "surface", "group", "entity"]
    accessibility:
      minimumRenderedSizePx: 13
      minimumWeight: 500
      maximumWeight: 700
      noRemoteFont: true
    dependencies:
      - registry: "rora_fonts_v1"

  - propertyKey: "titleColor"
    label: "Channel-title color"
    valueSchema:
      kind: "color"
      format: "hex6"
      allowAlpha: false
    controlKey: "color.solid.v1"
    allowedScopes: ["surface:channel_node", "group:room", "entity:channel"]
    creationAvailability: "recipe_default_only"
    postCreationAvailability: "owner_capability_required"
    inheritance:
      resetAction: "delete_delta"
      sourceOrder: ["recipe", "verse", "surface", "group", "entity"]
    accessibility:
      contrastAgainst: "resolved(background)"
      minimumTextRatio: 4.5
    dependencies: ["background"]

validation:
  unknownProperty: "reject"
  unknownScope: "reject"
  missingTarget: "reject"
  crossVerseTarget: "reject"
  deletedTarget: "reject"
  valueOutOfBounds: "reject"
  contrastFailure: "reject_with_accessible_explanation"

draftPreview:
  input: "effectivePresentation plus localDraft"
  persistence: "never"
  fixtureKey: "channel_hub.channel_node.standard.v1"
  responsiveFrames: ["desktop", "tablet", "phone", "zoom_200"]
```

“All channels” is a single `surface:channel_node` delta. It must never copy a
value into each current channel. New channels inherit the surface delta
automatically. A selected-channel change writes only an `entity:channel`
delta. Reset removes the selected delta and reveals the next lower layer.

### Contract evolution

- bind each persisted presentation document to recipe key, recipe version,
  presentation capability version, and a deterministic reviewed contract hash;
- load and validate every contract before it can enter the catalog;
- maintain a static, reviewed upgrade registry for renamed/removed properties
  and scopes;
- reject an unknown version, preserve the last valid projection, and expose
  typed diagnostics;
- apply a recipe migration and its override upgrade atomically through the
  existing migration authority;
- use current-rules rollback: a historical document may be restored only if it
  validates against current schema/contract or a reviewed upgrader;
- never derive compatibility from dynamic `catalog.updatedAt`.

`PROPOSED_NOT_IMPLEMENTED`

---

## 8.7 Control-registry proposal

### Current primitive inventory

No static design-control registry exists. `SOURCE_VERIFIED`

| Current primitive | Classification | Reason |
|---|---|---|
| Design sheet selects/swatches in `actionSheetBlock.jsx` | `REUSE_WITH_ADAPTER` | current schema and layout are hard-coded; interaction patterns are useful |
| Creator preset cards, swatches, and segmented controls | `REUSE_WITH_ADAPTER` | useful visual language, but duplicated and bound to Creator state |
| native color/range inputs in `main/composer/components/ImageEditor.jsx` | `REUSE_WITH_ADAPTER` | proven native inputs, not a general design system |
| ranges in `settingsBlock.jsx` and `hybridClubLoungeBlock.jsx` | `REUSE_WITH_ADAPTER` | bounded input behavior only |
| `AestheticBottomSheet.jsx` | `REUSE_WITH_ADAPTER` | has Escape/modal semantics but is phone/aesthetic-specific |
| Switchboard focus containment helper | `REUSE_WITH_ADAPTER` | useful behavior, recipe-specific location |
| current `actionSheet` host | `REUSE_WITH_ADAPTER` | responsive shell exists, but it lacks a generic proven focus trap/initial focus/return focus contract |
| `ChannelHubAccount/MediaPicker.jsx` | `DO_NOT_USE` for Studio | account upload/content owner, not Resource-backed visual media control |
| Switchboard production components | `RECIPE_PREVIEW_ONLY` via wrappers | must remain recipe-owned, pure, and transport-free in preview |
| gradient editor | `NEW_GLOBAL_CONTROL`, later | no suitable global primitive found |

The minimum static registry:

```js
// Interface proposal only.
{
  key: "color.solid.v1",
  valueKinds: ["color"],
  supports(descriptor, context): boolean,
  validate(value, descriptor, effectiveContext): Result,
  load: () => import("./controls/SolidColorControl.jsx"),
  accessibility: {
    labelRequired: true,
    errorAnnouncement: "polite",
    keyboardContract: "native_or_documented"
  }
}
```

Initial allowlisted keys:

- `enum.segmented.v1`
- `enum.select.v1`
- `color.solid.v1`
- `color.palette.v1`
- `typography.family.v1`
- `typography.weight.v1`
- `length.range.v1`
- `radius.range.v1`
- `spacing.range.v1`
- `shadow.preset.v1`
- `media.resource-image.v1`
- `inherit.reset.v1`

First release should support enum/preset, solid color, repository font family
and weight, bounded length/radius/spacing, shadow presets, Resource image, and
inherit/reset. Gradients, complex responsive values, motion tuning, and custom
font acquisition should be deferred.

Registry rules:

1. stable key plus version; no ambiguous unversioned lookup;
2. static repository mapping and lazy import only;
3. compatibility predicates check value kind, bounds, scope, dependencies, and
   renderer support;
4. server validation remains authoritative; client validation is feedback;
5. unknown key/version fails closed and marks that property unsupported;
6. controls render labels, units, effective/inherited source, inline errors,
   keyboard operation, and screen-reader status;
7. a contract cannot provide component paths, JSX, HTML, CSS, or executable
   configuration.

`PROPOSED_NOT_IMPLEMENTED`

---

## 8.8 Preview-registry proposal

No current global preview registry exists. The Switchboard fixture/harness
system is the strongest reusable specimen. Its contracts proved deterministic
fixtures, safe bounded envelopes, no ambient time/randomness, no private
identifiers/URLs/tokens, and no production import of fixture handlers.
`CONTRACT_VERIFIED`

Proposed interface:

```js
// Interface proposal only.
{
  key: "channel_hub.channel_node.v1",
  recipeKey: "channel_hub",
  surfaceKey: "channel_node",
  supportsContractVersion: ["1.x"],
  loadPreview: () => import(
    "./channelHub/ChannelNodePreview.jsx"
  ),
  makeFixture: ({ stateKey, targetKind, seed }) => SafeFixtureEnvelope,
  frameKeys: ["desktop", "tablet", "phone", "zoom_200"]
}
```

The semantic preview envelope should contain only:

- recipe/contract identity;
- surface and target kind, with synthetic IDs;
- validated effective presentation;
- the local draft overlay and property source diagnostics;
- one deterministic, bounded safe fixture;
- viewport/frame key;
- UI state key such as default, selected, unread, empty, loading, error, or
  unsupported.

Preview requirements:

- use thin wrappers around real recipe presentation primitives;
- do not mount production transports, polling, realtime, authentication,
  mutation hooks, or Command handlers;
- use synthetic account/resource/message/channel data only;
- switching target or frame replaces pure props and never changes product
  state;
- missing preview key shows an honest unsupported state and disables only that
  preview/property path; it does not import a fallback recipe;
- static registry entries may lazy-load repository-owned modules; contracts
  cannot provide paths;
- fixture modules remain outside normal production recipe runtime imports;
- expected chunks are a small Studio shell, control-family chunks, and
  recipe/surface preview chunks. Opening a Channel Hub node preview must not
  load every recipe preview.

Candidate Channel Hub preview keys:

- `channel_hub.domain_mast.v1`
- `channel_hub.verse_shell.v1`
- `channel_hub.room_group.v1`
- `channel_hub.channel_node.v1`
- `channel_hub.stage.v1`
- `channel_hub.message_list.v1`
- `channel_hub.composer.v1`
- `channel_hub.context.v1`
- `channel_hub.profile_card.v1`
- `channel_hub.status.v1`
- `channel_hub.composition.v1`

`PROPOSED_NOT_IMPLEMENTED`

### Performance and bundle boundary

- The existing Config Core document is capped at 64 KiB. A first contract
  projection should contain descriptors needed by the current recipe only,
  not all recipes; a first override document should remain materially below
  that ceiling through hard property/target caps.
- Studio open should require one validated contract/capability projection, one
  Config Core revision/effective read, and a paginated target list. Apply
  should be one optional dry-run plus one CAS mutation—not one write per target.
- “All channels” surface inheritance prevents O(channel count) writes and
  keeps new-channel behavior deterministic.
- large room/channel selectors require server-authorized pagination and search;
  private/inaccessible targets must be omitted before response.
- local draft changes should recompute only the affected property/surface
  preview. They must not recompile the entire live Verse or start transports.
- load the Studio shell separately, controls by family, and previews by
  recipe/surface. Do not add every registry module to `blockPayload.js`.
- production recipe renderers should not import Studio fixtures or controls;
  Studio preview wrappers may import pure presentation primitives.
- typography is limited to already reviewed/loaded repository fonts at first;
  no remote font request, upload, or arbitrary `@font-face`.
- media previews use bounded Resource renditions/access placeholders. They do
  not fetch original private media until Resource Core authorizes the preview
  session.

Exact bundle bytes require a future implementation build and bundle analysis;
none can be truthfully measured in DS-R0. `BUILD_VERIFIED: NOT_RUN`

---

## 8.9 Persistence and resolution proposal

### Current persistence truth

`verse_configs` stores a bounded JSONB config document with revision/hash,
effective projection, authority, and projection revision. The revision table
stores before/after documents, patches, touched paths, hashes, impact,
side-effect, rollback, actor, and idempotency evidence. Config Core uses a
whole-document CAS. `verse_recipe_instances` holds recipe identity, version,
catalog version, snapshots/hashes/drift, runtime flags, and design profile.
`SCHEMA_VERIFIED`

Config schema v1 limits total serialized size to 64 KiB and constrains nesting,
keys, and strings, but its generic objects do not constitute recipe-aware
semantic design validation. Existing `overrides` is not a safe placeholder for
an undocumented visual document. `SCHEMA_VERIFIED`

### Smallest future extension

Add a typed `presentationOverrides` root to a new Config Core document schema
version. Do not mutate the legacy `builderSurface`, reuse the generic
`overrides` key, or add a competing writer.

```json
{
  "schemaVersion": 2,
  "identity": {},
  "presentationOverrides": {
    "schemaVersion": 1,
    "contract": {
      "recipeKey": "channel_hub",
      "recipeVersion": 2,
      "capabilityVersion": "1.0.0",
      "contractHash": "sha256:reviewed-value"
    },
    "verse": {
      "values": {}
    },
    "surfaces": {
      "channel_node": {
        "values": {
          "background": "#111216FF"
        }
      }
    },
    "groups": {
      "room": {
        "12": {
          "surfaces": {
            "channel_node": {
              "values": {}
            }
          }
        }
      }
    },
    "entities": {
      "channel": {
        "77": {
          "surface": "channel_node",
          "values": {
            "titleColor": "#FFFFFFFF"
          }
        }
      }
    }
  }
}
```

IDs are examples only. Server validation must normalize them to canonical
string form, prove that each target is active and belongs to the Verse, and
reject cross-Verse or wrong-kind swaps.

### Exact resolution order

For each property:

1. reviewed recipe base;
2. Verse-wide override, only when that property declares Verse scope;
3. surface default, such as all `channel_node` instances;
4. declared group override, such as room-scoped channel nodes;
5. exact entity override;
6. local Studio draft for preview only.

The result should expose `{value, source, scope, diagnostics}` for the Studio
and only validated effective values to the renderer.

### Apply, reset, and conflicts

- Draft edits are local and non-persistent.
- Dry-run sends the intended semantic operations, expected revision, recipe
  and contract binding, and target identities; the server returns validation,
  impact, and an effective preview without writing.
- Apply uses one stable idempotency key and expected Config Core revision.
- “Apply to all channels” writes one surface delta. New channels inherit it.
- selected-target Apply writes one entity delta.
- reset deletes that delta; it never writes a copied lower-layer value.
- reset-to-recipe removes every eligible override at the selected declared
  scope after a reviewed impact preview.
- a stale revision returns `409`. The Studio may automatically rebase only
  proven-disjoint touched paths. A same-property conflict must show the
  current value, draft value, and source and require an explicit choice.
- the existing generic frontend mutation controller retries a stale revision
  once with the same idempotency key. The future Studio must not blindly
  inherit that behavior for overlapping semantic paths.

### Invalid and deleted override handling

- renderers ignore unvalidated documents and use the last valid projection or
  recipe base, with typed diagnostics;
- contract upgrade functions transform only known keys/scopes and produce an
  audited Config Core revision;
- removed targets are ignored immediately by the resolver;
- owner archive/delete flows should request a system-authored Config Core
  cleanup revision; a bounded scheduled prune handles missed best-effort
  cleanup;
- failed cleanup must not block the entity's product archive, but it must not
  leave an override effective;
- unknown contract versions fail closed and remain visible in audit, not
  silently dropped;
- rollback uses the existing revision mechanism and validates under current
  contract rules.

### Resource-valued properties

Persist a stable Resource descriptor, never a raw or signed URL:

```json
{
  "resourceId": "stable-resource-id",
  "alt": "Owner-provided accessible description",
  "crop": "cover",
  "focalPoint": { "x": 0.5, "y": 0.4 }
}
```

On Apply, Config Core must ask Resource Core to prove same-Verse binding,
active/moderation state, allowed type, and actor authority. Render-time access
is resolved through Resource Core. Private/signed URLs remain ephemeral and
never enter config history. The current compiler `banner` HTTP(S) URL can
remain for compatibility until a reviewed translation exists, but it must not
be the new Studio media contract.

### Authority, privacy, and abuse controls

| Threat/failure | Required enforcement |
|---|---|
| client claims owner/capability | authenticate normally and prove owner/capability server-side on dry-run and Apply |
| cross-Verse room/channel/Resource swap | resolve target by canonical kind/ID and prove same active Verse before contract validation |
| recipe changed during edit | bind request to current recipe/version/contract hash; return typed stale-contract conflict |
| config changed during edit | Config Core expected revision/CAS; path-aware conflict response |
| unsupported control/preview key | static registry validation at contract load and client projection; fail closed |
| unknown surface/property/scope | reject operation; never preserve it as arbitrary JSON |
| script/HTML/CSS/import/selector injection | contract schema has no executable/stringly style fields; reject unknown fields |
| malicious strings/numbers | type-specific canonicalization, enum allowlists, finite numeric bounds, total document limits |
| unsafe/custom font | reviewed repository font registry only; no remote font URL or uploaded font in first release |
| external/private media | stable Resource ID only; Resource Core permission/moderation/access resolution; no persisted signed URL |
| invisible/low-contrast text or focus | dependency-aware server validation plus client feedback; protected focus/status tokens |
| extreme size/spacing | per-property bounds and responsive acceptance; no unconstrained CSS length |
| excessive motion | no arbitrary animation descriptor; protected reduced-motion behavior |
| malformed gradient | gradient family deferred; if later added, use a typed bounded stop schema, never CSS text |
| archived/deleted target | reject new write, ignore existing delta, audit cleanup/prune |
| immutable property mutation | property absent from mutable descriptors; server rejects even if client fabricates it |
| permission/layout/behavior mutation disguised as visual | semantic property allowlist and immutable-invariant checks |
| oversized target/document attack | total bytes, target count, property count, depth/key/string caps; bounded pagination |
| private fixture/data leakage | synthetic deterministic preview envelope; no authenticated/live transport in preview |

Contracts answer “what is potentially mutable”; server authority answers “who
may mutate this Verse and target.” Neither substitutes for the other.
`PROPOSED_NOT_IMPLEMENTED`

---

## 8.10 Profile disposition

There is no global profile display adapter in scope, and none should be
created.

- account/subaccount/profile systems remain the content and privacy owners;
- recipe components remain profile presentation owners;
- Channel Hub's current presentation is
  `ChannelHubAccountSheet`/`ChannelHubAccountCard`;
- the compiler's Channel Hub policy controls required/optional/editable/public
  fields and allowed card styles;
- current safe fields include required display name, avatar, and opaque
  identifier metadata, with variant-dependent banner, bio, links, and extra
  fields;
- identity, roles, status, badges, usernames, moderation, and privacy are
  server-owned or policy-derived and rejected from client account patches;
- non-self reads are narrowed through `publicFields`; self and moderator
  views follow their existing policy paths.

The Studio may edit only visual presentation properties declared by that
recipe's profile surface. For example, a future contract could allow
`profile_card.surface`, `profile_card.radius`, or a compatible
`profile_card.style` while preserving field visibility and editability.
Whether `accountStyle` remains mutable visual presentation is
`OWNER_DECISION_REQUIRED`; it must never broaden safe fields.

The Studio must not edit display name, avatar, banner content, bio, links,
identifier, role, status, badge, moderation, membership, or privacy. It must
not reuse account `MediaPicker` as the Studio's media authority.

A contract profile-surface expectation should declare:

- safe required and optional field keys;
- fallbacks when an allowed safe field is absent;
- presentation style key and size class;
- placement owned by the recipe's structural grammar;
- public/self-only requirements;
- minimum compatible account payload/policy version.

Load-time contract validation must reject a recipe that demands a field the
safe payload can never expose. Runtime projection must narrow safely when an
optional field is absent and must never fetch or fabricate private content.
Preview uses a deterministic synthetic safe account envelope.

Current separation is `AUTHORITY_VERIFIED`; the compatibility descriptor is
`PROPOSED_NOT_IMPLEMENTED`.

---

## 8.11 Claude Design/Opus handoff

This is the fresh-context visual-design brief to use only after director
approval of the contract/resolver foundation and the Channel Hub polish
ledger.

### Studio responsibility

Design one global, recipe-aware, visual-only Verse Design Studio opened from
the universal Command Panel after Verse creation. It:

- reads server-projected, validated visual descriptors;
- selects a declared surface and allowed scope/target;
- edits local draft values through registered controls;
- previews deterministic recipe-owned specimens;
- explains base, inherited, and overridden values;
- supports Cancel, Reset, and one explicit Apply;
- shows validation, stale revision, unsupported contract, and target-deleted
  states honestly.

It does not edit recipe identity, layout grammar, rooms/channels, content,
permissions, membership, profile content/privacy, moderation, behavior,
posting policy, navigation logic, Resource visibility, or account authority.

### Reusable Rora language

- universal Command typography, density, section labeling, intent language,
  and transition continuity;
- existing action-sheet responsive shell as behavior/reference, after an
  accessible overlay contract is proven;
- Creator preset/swatches/segmented-control visual language through global
  adapters;
- native bounded inputs already used in Image Editor/settings;
- Resource Core picker/access concepts, not the account MediaPicker;
- Switchboard `.sbw` primitives and deterministic fixtures through isolated
  preview wrappers;
- existing status, error, and focus language where it meets the new shell's
  semantics.

Do not copy Command Panel's implementation or turn the Studio into a second
Command system.

### Proposed shell regions

1. **Studio header:** Verse/recipe identity, contract status, close, and
   unsaved indicator.
2. **Category rail:** Base, Surfaces, Type, Color, Media, States. Categories
   appear only when declared.
3. **Target/scope bar:** Verse, all instances of a declared surface, eligible
   group, selected entity; searchable/paginated for large Verses.
4. **Central preview:** deterministic recipe specimen, target/state switcher,
   responsive-frame switcher, and zoom-safe canvas.
5. **Inspector:** registered controls, effective source, reset affordance,
   dependency and accessibility messages.
6. **Action footer:** Reset scope, Cancel, Apply; Apply is disabled until a
   local draft is valid and changed.

Desktop may use rail + preview + inspector. Tablet should preserve preview and
inspector hierarchy with one collapsible rail. Phone should recompose to
target/category navigation, full-width preview, and one modal inspector
sheet—never a squeezed three-column canvas.

### Target/scope behavior

- label scopes in product language: “Whole Verse,” “All channels,” “Channels
  in [room],” and “This channel”;
- show the inherited source next to every value;
- changing target must preserve or explicitly resolve the current unsaved
  draft;
- “All” writes one inherited surface default;
- Reset removes the current delta and immediately previews the lower layer;
- hidden/unsupported scopes must not be synthesized from entity presence.

### Preview behavior

- central, immediate local preview with no product write;
- switch between default, selected, unread, empty, loading, error, and
  supported responsive scenes;
- make changed regions discoverable without flashing or high motion;
- include a “fixture preview” label so synthetic content cannot be mistaken
  for live Verse state;
- unavailable previews show a calm explicit limitation and keep unrelated
  controls usable;
- never load live users, messages, resources, membership, or private media.

### Control behavior

- group controls by semantic property, not CSS terms;
- show allowed scope, units, min/max, dependency, and reset source;
- invalid contrast or bounds should explain the issue next to the control and
  in a summary;
- keyboard and screen reader interaction must be equivalent to pointer use;
- custom color entry must be canonicalized and server revalidated;
- typography is selected from reviewed repository fonts only;
- media uses Resource IDs and displays access/moderation state honestly;
- do not fabricate gradient, arbitrary CSS, font upload, per-breakpoint,
  layout, visibility, animation, or behavior controls.

### Apply/Cancel/Reset/conflict states

- **Cancel:** discard local draft after confirmation when dirty.
- **Reset:** preview deletion of the selected delta; it is part of the local
  draft until Apply.
- **Apply pending:** stable action, no duplicate submission, background
  dismissal blocked or explicitly confirmed.
- **Applied:** update revision/effective source and preserve focus.
- **Stale/disjoint:** explain any safe rebase.
- **Stale/conflicting:** show current versus draft and require owner choice.
- **Target deleted:** disable Apply for that target and offer target reselection.
- **Contract changed:** close mutation path, preserve an exportable local
  summary if safe, reload the validated contract, never reinterpret keys.
- **Unsupported control/preview:** fail only the declared item and explain it.
- **Unauthorized:** close mutation controls; do not infer owner status locally.

### Required visual/evidence matrix

| Axis | Required cases |
|---|---|
| viewport | 1440, 1280, 1024, 768, 390, 320, 200%-zoom equivalent |
| density | minimal contract, normal, many surfaces, many targets |
| draft | clean, one change, multi-control, reset, invalid |
| persistence | dry-run, applying, applied, 409 disjoint, 409 conflict |
| contract | loading, missing, unsupported version, unknown key, changed |
| target | Verse, all surface, group, entity, archived/deleted |
| preview | normal, empty, selected, unread/stateful, loading, error, unavailable |
| media | no Resource, public, members/private-safe placeholder, removed |
| access | owner/capable, member read-only/closed, auth expired |
| a11y | keyboard-only, screen-reader names/status, reduced motion, high contrast, long text, 200% zoom |

### Accessibility acceptance

- one truthful `dialog` or full route semantics, with labelled title;
- initial focus, containment where modal, Escape, close confirmation for dirty
  drafts, and focus return to the Command launcher;
- logical landmarks/headings and reading order across recomposition;
- visible focus and non-color state pairing;
- 44px critical touch targets, 16px phone form text, no horizontal overflow;
- error summary plus control association and live-region discipline;
- contrast validation for every declared color dependency;
- reduced-motion preview transitions;
- target lists operable with keyboard and virtual cursor;
- no focus loss after preview rerender, validation, conflict, or Apply.

This handoff is `PROPOSED_NOT_IMPLEMENTED`. It must not be used to invent
capabilities missing from the approved contract.

---

## 8.12 Channel Hub hands-on polish ledger template

The table below is a recon-filled candidate ledger, not a mutation decision.
“Polished base” and final mutability remain owner work. Every row is
`OWNER_DECISION_REQUIRED`.

| Surface | Candidate property | Current base/source | Polished base | Mutable? | Candidate control | Candidate preview | Plausible safe scopes | A11y/responsive constraint | Component/CSS owner | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| domain mast | surface, line, identity title type/color | `--sbw-bg`, `--sbw-line`, identity font; `SwitchboardDomainMast` | TBD | undecided | color/type preset | `channel_hub.domain_mast.v1` | Verse/surface only | identity precedes chat chrome; one Command/Exit; phone compact | `SwitchboardDomainMast.jsx`, `switchboard.mast.css` | owner decision |
| Verse shell | base background | `--sbw-bg` bridges `--rora-bg-base` | TBD | undecided | solid color/palette | `channel_hub.verse_shell.v1` | Verse only | no page overflow; preserve layered contrast | `SwitchboardShell.jsx`, `switchboard.shell.css`, tokens | owner decision |
| node wall | wall background/line | `--sbw-wall`, `--sbw-line` | TBD | undecided | color/preset | `channel_hub.composition.v1` | surface only | keep wall secondary; tablet/phone ribbon truth | `SwitchboardWall.jsx`, wall/responsive CSS | owner decision |
| room group | heading type/color, group spacing | mono 10.5px, dim text, 4px node gap | TBD | undecided | type/spacing preset | `channel_hub.room_group.v1` | surface or room group | collapse remains local behavior, not a style control | `SwitchboardRoomGroup.jsx`, wall CSS | owner decision |
| channel node | background, border, radius | transparent; selected hard-coded gradient; 11px radius | TBD | undecided | color/radius/preset | `channel_hub.channel_node.v1` | all channels, room group, channel | selected/focus/unread must remain distinct and ≥4.5:1 text | `SwitchboardChannelNode.jsx`, wall CSS | owner decision |
| channel title | font family/weight/size/color | identity font, 600, 13.5px, `--sbw-text` | TBD | undecided | reviewed font/weight/color | `channel_hub.channel_node.v1` | all channels, room, channel | retain truncation, ≥13px, ≥4.5:1 | node JSX/wall CSS | owner decision |
| channel topic/preview | type/color/line treatment | 11.5–12px, mute, ellipsis | TBD | undecided | type role/color preset | `channel_hub.channel_node.v1` | all channels, room, channel | long text and quiet hierarchy; no visibility control | node JSX/wall CSS | owner decision |
| unread/presence | accent presentation | ember/live tokens, text+glyph pairing | TBD | undecided | approved semantic accent | node/state preview | Verse/surface at most | never color-only; cannot alter counts/presence logic | bits/view model/wall CSS | owner decision |
| stage | background/elevation | `--sbw-stage`; hard-coded mast gradient | TBD | undecided | surface preset/color | `channel_hub.stage.v1` | surface, possibly channel if approved | keep primary measure and responsive composition; no layout control | `SwitchboardStage.jsx`, stage CSS | owner decision |
| stage mast | surface/title/topic type | identity 16px; topic 12px mute | TBD | undecided | type/color preset | `channel_hub.stage.v1` | surface/channel | topic omission stays data-driven | stage components/CSS | owner decision |
| message list | body/author type roles and colors | body 13.5px/1.55; identity author 13px | TBD | undecided | type role/color | `channel_hub.message_list.v1` | Verse/surface only initially | readability, tombstone hierarchy, text resize | `SwitchboardMessageList.jsx`, stage CSS | owner decision |
| composer frame | surface, border, radius | panel, strong line, 11px radius | TBD | undecided | surface/radius preset | `channel_hub.composer.v1` | surface only | focus/disabled/error contrast; cannot alter send behavior | composer components/stage CSS | owner decision |
| People context | surface/type treatment | panel/elevated tokens | TBD | undecided | surface/type preset | `channel_hub.context.v1` | context surface only | membership distinct from presence; private projection preserved | People/Context components/CSS | owner decision |
| Material context | surface/resource-card treatment | panel/elevated/iris | TBD | undecided | surface/accent preset | `channel_hub.context.v1` | context surface only | Resource access remains server-owned | Material/Context components/CSS | owner decision |
| Reference context | surface/reference-card treatment | elevated/iris | TBD | undecided | surface/accent preset | `channel_hub.context.v1` | context surface only | safe excerpts only; no raw URL control | Reference/Context components/CSS | owner decision |
| live dock | surface/line/elevation | `--sbw-dock-w`, panel tokens | TBD | undecided | surface preset | `channel_hub.composition.v1` | dock surface only | dock behavior/availability not mutable; absent on phone | `SwitchboardLiveDock.jsx`, dock/responsive CSS | owner decision |
| profile card | recipe-owned card presentation | compiler-compatible account styles | TBD | undecided | compatible style/surface preset | `channel_hub.profile_card.v1` | Verse/profile surface only | cannot alter fields/privacy/role/badges | `channelHubAccount/` and policy | owner decision |
| status/empty/loading/error | surface/type/accent | status and skeleton tokens | TBD | undecided | semantic preset | `channel_hub.status.v1` | status surface only | preserve truthful state and live-region semantics | Status/Skeleton, states CSS | owner decision |
| responsive composition | visual token adaptation only | CSS breaks and phone/tablet recomposition | TBD | not a Studio layout control | none in first release | composition frames | contract-owned renderer only | 1440→320, 200% zoom, reduced motion | responsive CSS | owner decision |

Reusable blank row:

| Surface | Element/property | Current base state | Polished base state | Mutable? | Allowed values | Control key | Preview key | Scope | Default/inheritance | Creation-time? | Post-creation? | Accessibility constraints | Responsive behavior | Dependencies/consequences | Component/CSS owner | Test/evidence | Owner decision/status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |

The owner should polish and approve base values before choosing mutable
properties. Geometry such as wall width, stage measure, breakpoint composition,
entity order, visibility, and dock behavior remains structural/behavioral
unless a later binding decision explicitly reclassifies it.

---

## 8.13 Gap and severity ledger

Status language:

- **FIXED/EXISTING:** current implementation already supplies the required
  foundation; DS-R0 did not fix it.
- **PARTIAL:** a related mechanism exists but does not satisfy Design Studio
  requirements.
- **DEFERRED:** intentionally outside DS-R0 or later-phase work.
- **AUDIT MISMATCH:** source behavior differs from current copy/comment/report
  implication.

| Severity | Area | Finding | Status / disposition |
|---|---|---|---|
| P0 | architecture | no executable Shape Contract directory/loader/schema | DEFERRED; foundation required before Studio |
| P0 | contract/version | no per-recipe presentation capability version/hash or upgrader | DEFERRED |
| P0 | resolver | Config Core resolver has no L2 recipe-contract layer | PARTIAL; L0/L1 exist |
| P0 | persistence | no typed semantic Verse/surface/group/entity overrides | PARTIAL; bounded JSONB/CAS/history exist |
| P0 | owner design | Channel Hub polished base/mutable/scope ledger not approved | `OWNER_DECISION_REQUIRED` |
| P0 | authority | server target validation for visual scopes does not exist | DEFERRED; existing owner/CAS authority reusable |
| P1 | control registry | no static versioned control registry | DEFERRED |
| P1 | preview registry | no global static preview registry | PARTIAL; Switchboard deterministic harness is reusable |
| P1 | security | current compiler permits raw profile pass-through if a recipe lacks an allowlist | AUDIT/security gap; future contract loader must fail closed |
| P1 | media | current banner is syntactic HTTP(S) URL, not Resource identity | PARTIAL; preserve compatibility, use Resource descriptor for new contract |
| P1 | conflict UX | generic owner client retries stale revision once without semantic overlap analysis | PARTIAL; Studio requires path-aware conflict handling |
| P1 | bundle | `blockPayload.js` eagerly imports blocks and action sheet is large | PARTIAL; Studio/preview/control chunks require explicit lazy boundaries |
| P1 | overlay a11y | action-sheet host has dialog/backdrop/mobile shape but no generic proven Escape/focus trap/initial/return contract | PARTIAL; do not claim inherited focus behavior |
| P1 | accessibility | mutable colors/type/spacing have no contract dependency/contrast validator | DEFERRED; required before Apply |
| P1 | profile | no contract-time safe-field expectation compatibility check | PARTIAL; runtime policy/privacy is strong |
| P1 | cleanup | room/channel archive does not prune future visual overrides because none exist | DEFERRED; add system cleanup plus resolver ignore |
| P2 | design bridge | only base/accent substantially bridge into Switchboard; many semantic tokens remain hard-coded | PARTIAL; owner polish/contract decision |
| P2 | Creator | `behaviorProfile`/`lookProfile` affect preview but are not persisted | AUDIT MISMATCH |
| P2 | Creator | Access-step permission/moderation inputs use no-op handlers | AUDIT MISMATCH; do not expose as capability |
| P2 | Creator copy | “change later” language is broader than verified current mutation support | AUDIT MISMATCH |
| P2 | catalog metadata | `updatedAt` is generated at module load, not immutable release metadata | AUDIT MISMATCH |
| P2 | Resource comment | `resourceTypeRegistry.js` comment implies public-only/no signed layer while service supports private signed access | AUDIT MISMATCH; service is current truth |
| P2 | current schema | arbitrary nested objects are bounded by size/depth but not recipe-semantic | PARTIAL |
| P3 | current aliases | no catalog-declared recipe aliases | FIXED/EXISTING truth; do not invent aliases |
| P3 | archive | Channel Hub prior presentation is tracked, checksum-valid, and outside production roots | FIXED/EXISTING |
| P3 | canonical renderer | active Channel Hub exact selector ignores obsolete flags and has no legacy fallback | FIXED/EXISTING |
| P3 | profile privacy | server policy, serialization, patch rejection, membership/moderation narrowing | FIXED/EXISTING |
| P3 | preview safety | deterministic bounded fixtures and production isolation tests | FIXED/EXISTING specimen |
| deferred | logical Variant Layer | layout, membership, permission, behavior, entity creation/order, moderation | DEFERRED and forbidden from Studio visual controls |

No product item in this table was changed by DS-R0.

---

## 8.14 Phased implementation recommendation

No phase below is authorized by this report.

### Phase 0 — director/owner decision lock

- perform hands-on Channel Hub polish;
- fill the §8.12 ledger with approved base/mutable/scope decisions;
- approve the one-contract strategy, property vocabulary, Resource descriptor,
  conflict UX, and initial control families;
- explicitly classify `accountStyle`.

**Best allocation:** Claude Code Opus for hands-on visual comparison and design
ledger preparation; director/owner for decisions. Codex 5.6 Sol validates that
the result does not cross authority/contract boundaries.

### Phase 1 — Shape Contract and resolver foundation

- create the intended Shape Contract schema/loader;
- add version/hash/freeze/upgrade rules;
- model the presentation region and complete Channel Hub specimen;
- add Config Core schema v2 `presentationOverrides`;
- implement deterministic resolution and typed diagnostics;
- keep writes disabled.

**Best allocation:** Codex 5.6 Sol for schema, security boundaries, deterministic
resolver, compatibility, and contract tests.

### Phase 2 — static control and preview registries

- implement the minimal versioned allowlists and compatibility predicates;
- build pure fixture preview envelopes and Channel Hub wrapper;
- prove unknown-key failure and production bundle isolation;
- still no durable Apply.

**Best allocation:** Codex 5.6 Sol for registries/tests/bundle gates; Claude Code
Opus for control visual language after the interfaces are fixed.

### Phase 3 — fixture-driven Studio visual design

- implement only local draft, target/scope interaction, responsive shell,
  preview, validation states, and accessibility;
- no production write;
- certify the full §8.11 matrix.

**Best allocation:** Claude Code Opus for visual execution and responsive
polish; Codex 5.6 Sol for state machine, a11y contract, fixture isolation, and
tests.

### Phase 4 — Config Core write integration

- server-authoritative actor, recipe, contract, target, Resource, bounds, and
  contrast proof;
- dry-run, CAS Apply, idempotency, audit/history, invalidation, rollback;
- semantic conflict/rebase behavior and target cleanup.

**Best allocation:** Codex 5.6 Sol because this is security/data-authority work.

### Phase 5 — Command and Creator integration

- add one universal `design:open-studio` descriptor with intent
  `OPEN_VERSE_DESIGN_STUDIO`;
- route it to a lazy Studio boundary; Command owns entry, not implementation;
- reuse approved descriptor controls in Creator for bounded first-run choices;
- remove no-op or overclaiming UI only under a separately authorized scope.

**Best allocation:** Codex 5.6 Sol for integration/contracts; Claude Code Opus
for continuity review.

### Phase 6 — Channel Hub reference integration and polish certification

- connect approved Switchboard semantic tokens to effective presentation;
- keep adapter/data/behavior contracts unchanged;
- prove all scopes, reset/inheritance, profile separation, responsive states,
  a11y, security, and bundle isolation.

**Best allocation:** paired: Claude Code Opus for visual fidelity, Codex 5.6 Sol
for renderer adapter, Config Core, safety, and certification.

### Phase 7 — freeze and replicate

- freeze Channel Hub contract and pin compatible Verses;
- certify migration/rollback/unknown-version paths;
- onboard later recipes one at a time through hands-on base polish, contract
  declaration, fixture preview, and certification;
- never infer a later recipe's mutable list from Channel Hub.

---

## 8.15 Migration recommendation

**No migration expected for the bounded first implementation.**

Existing `verse_configs.config` JSONB, revision/CAS columns,
`verse_config_revisions`, events, and projection fields can hold a bounded,
typed `presentationOverrides` document. The required first change is a
code/schema version evolution inside Config Core, not a new SQL table.
`SCHEMA_VERIFIED` / `PROPOSED_NOT_IMPLEMENTED`

The current SQL already forces RLS on `verse_configs` and
`verse_config_revisions`, revokes table access from `anon` and
`authenticated`, removes direct mutation privileges even from
`service_role`, and grants the service role the reviewed SECURITY DEFINER
mutation/rollback/init functions. Revision/idempotency and Verse-event indexes
already exist. A JSON-document extension therefore introduces no new
client-visible table grant or RLS policy. The service route remains the only
writer. `SCHEMA_VERIFIED`

Conditions:

- retain the current 64 KiB document ceiling;
- cap property count, target count, nesting, string length, and Resource
  descriptors more tightly than the generic document limits;
- use surface inheritance instead of per-channel copies;
- index/search targets through their canonical room/channel owners, not JSON
  scans;
- keep audit/history in existing Config Core revisions.

A normalized override table becomes likely only if measured target/property
scale cannot remain bounded, independent row-level target queries are
required, or “where used” Resource cleanup needs indexed associations. That
would require exact foreign keys, indexes, RLS/grants, service-only writer
policy, revision linkage, and a durable migration file. None is justified by
current evidence, and no SQL or production database action occurred.

---

## 8.16 Exact next-phase handoff

### Sources a fresh executor must reread

1. `AGENTS.md`
2. `docs/parkingLot.md`
3. `docs/variant-layer-docs/variantContext.md`
4. `docs/blueprint.md`
5. `docs/variant-layer/DECISIONS.md`
6. this report
7. `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
8. `backend-logic/verseArch/templateCompiler/compiler.cjs`
9. `backend-logic/verseArch/configCore/configCoreSchema.js`
10. `backend-logic/verseArch/configCore/resolverV1.js`
11. `backend-logic/verseArch/configCore/configCoreService.js`
12. `backend-logic/verseArch/configCore/mutationCommandRegistry.js`
13. `rora-frontend/src/pages/VerseCreatorFlow.jsx`
14. `rora-frontend/src/commands/commandRegistry.js` and
    `commands/providers/recipeProviderRegistry.js`
15. `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
16. `backend-logic/verseArch/channelHub/presentationSelection.js`
17. `backend-logic/verseArch/channelHub/contracts/switchboardAdapterSchemas.js`
18. `rora-frontend/src/blocks/features/channel-hub/switchboard/`
19. `rora-frontend/src/blocks/features/channel-hub/contracts/`
20. `rora-frontend/src/blocks/features/channelHubAccount/`
21. `backend-logic/verseArch/resources/`
22. the three Config Core/recipe-instance SQL sources named in §8.2
23. `archives/channel-hub-legacy-presentation-r7c/MANIFEST.md`

### Proposed module boundaries

These paths do not exist and are proposals:

```text
backend-logic/verseArch/shapeContracts/
  shapeContractSchema.js
  shapeContractLoader.js
  shapeContractRegistry.js
  compatibilityUpgrades.js
  recipes/chat_community/channel_hub/
    contract.js
    presentation.js

backend-logic/verseArch/configCore/
  presentationOverridesSchema.js
  presentationResolver.js
  presentationMutationCommands.js

rora-frontend/src/designStudio/
  VerseDesignStudio.jsx
  studioState.js
  controlRegistry.js
  previewRegistry.js
  controls/
  previews/channelHub/

rora-frontend/src/commands/providers/globalCommands.js
  # one future design:open-studio descriptor only
```

Physical composition is allowed; authority remains one Shape Contract, one
Config Core writer, one control registry, one preview registry, one universal
Command entry, and recipe-owned renderers.

### Decisions requiring owner/director approval

1. Channel Hub polished base for every candidate surface.
2. Exact mutable property ledger and initial allowed values/bounds.
3. Exact scopes per property: Verse, surface, room group, channel entity.
4. Whether `accountStyle` is an allowed visual property and its compatibility
   rules.
5. Contract naming/version/hash/freeze convention.
6. `presentationOverrides` document vocabulary and limits.
7. invalid/removed override upgrade and quarantine policy.
8. Resource image descriptor, crop/focal/alt requirements, and cleanup.
9. initial registry control families; gradients and responsive values remain
   deferred unless explicitly approved.
10. repository font allowlist and loading budget.
11. conflict UX and disjoint-rebase policy.
12. exact owner/capability descriptor for opening and applying Studio.
13. whether the first Creator reuse is part of the same delivery or later.
14. Studio shell route versus overlay boundary, with proven focus semantics.

### Proof gates before any production Apply

- executable Shape Contract load validation and unknown-key fail-closed tests;
- per-recipe contract version/hash/freeze/upgrade/rollback tests;
- Config Core schema v2 bounds and semantic target validation;
- owner/capability and cross-Verse adversarial tests;
- Resource same-Verse/type/access/moderation and no-signed-URL persistence tests;
- deterministic merge/source/reset/new-target/deleted-target tests;
- dry-run and whole-document CAS/idempotency/history/invalidation tests;
- same-path and disjoint stale-revision tests;
- renderer accepts validated effective presentation only;
- profile safe-field and privacy non-regression;
- control/preview static registry and arbitrary-code negative tests;
- production bundle isolation;
- desktop/tablet/phone/320/200%-zoom/reduced-motion/keyboard/screen-reader
  evidence;
- owner visual acceptance of the Channel Hub base and mutation ledger.

### Migration boundary

Begin with Config Core schema v2 inside existing JSONB. Stop and produce a new
migration brief only if bounded-document limits or indexed lifecycle evidence
prove a normalized table necessary. Do not introduce SQL merely to model “all
channels”; surface inheritance already supplies the correct semantic model.

### Fresh-window brief

The next brief should authorize only Phase 0 director synthesis or Phase 1
contract/resolver foundation—not the complete Studio. It must carry:

- the owner-approved Channel Hub polish ledger;
- the chosen contract shape and versioning decisions;
- the semantic override vocabulary and hard bounds;
- the exact non-actions from DS-R0;
- proof gates above;
- explicit ban on product/database mutation unless that phase requires and
  authorizes it;
- explicit statement that profile content/privacy, Command, Resource, Config
  Core, and recipe renderers keep their current ownership.

DS-R0 YELLOW — current ownership and a bounded contract/resolver foundation are source-mapped, but executable visual capability contracts, L2 validation, scoped semantic overrides, registry modules, and owner-approved Channel Hub mutation decisions do not yet exist. No Design Studio, contract, Config Core, Creator, Command, profile, recipe, migration, or production implementation began.
