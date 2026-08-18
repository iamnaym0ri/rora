# Translation Layer Readiness Recon — Reader

`doc_key: translation_layer_readiness_recon`

**Recon date:** 2026-08-17  
**Target:** `editorial_journal.reader`  
**Method:** Repository inspection, pure contract/compiler verification, and production reads executed inside `BEGIN READ ONLY ... ROLLBACK`.  
**Mutation status:** No application code, database rows, bindings, migrations, or live Verses were modified. This report file is the only artifact written, following explicit user authorization after the read-only recon completed.

Confidence labels used throughout:

- `CONFIRMED` — directly established from code, focused verification, or read-only production data.
- `INFERRED` — reasoned from confirmed implementation evidence.
- `UNVERIFIED` — could not safely be established with read-only inspection.

## Section A — Executive summary

A natural-language sentence cannot currently produce a live, valid, populated Reader Verse through one supported programmatic seam.

Most of the underlying capabilities already exist independently:

- Reader creation is programmatic and not coupled to React.
- Recipe, mode, variant, starter, layout, default Design Studio binding, canonical config, owner identity, and membership are created through existing authorities.
- The Reader Shape Contract is genuinely machine-readable for presentation: eight surfaces, twelve editable coordinates, bounds, controls, defaults, responsive applicability, protected semantics, presets, version, and hash.
- Design Studio has a zero-write dry-run with server-side contrast validation.
- Works, resources, curator data, and references have supported canonical writers.

The missing layer is a typed, retry-safe planner/orchestrator above those writers. The Shape Contract cannot create the whole Verse by itself: it governs presentation deltas, not creation identity, canonical config scaffolding, content, layout selection, or owner-profile data.

```text
Natural-language description
             │
             ▼
Pure translation planner
  ├─ builder/recipe plan
  ├─ structural layout
  ├─ presentation operations
  └─ content/resource seed plan
             │
             ▼
Deterministic preflight
  ├─ exact input-schema gate
  ├─ compiler + layout validation
  ├─ preset expansion
  ├─ Design Studio dry-run
  └─ content/resource validation
             │
             ▼
Authenticated, durable orchestrator
  ├─ Verse creation authority
  ├─ Config Core / Design Studio
  ├─ Resource Core
  ├─ Reader Work writer
  └─ Reader curator/profile writer
             │
             ▼
Live, populated Reader Verse
```

Remaining work estimate:

- **First reliable Reader demo:** `moderate`. The systems exist, but orchestration, exact hostile-input validation, backend preset expansion, and retry reconciliation are missing.
- **Manually supervised proof using one authenticated owner:** `small-to-moderate`.
- **General system across all recipes:** `large`. The frozen Shape Contract is not a universal creation/content contract, so recipe-specific planning adapters remain necessary.

### Production snapshot

A read-only production sample was collected on 2026-08-17. Identifiers and human content were redacted or replaced by one-way SHA-256 prefixes.

- Six Reader recipe instances exist; five are active.
- All six have canonical config rows.
- Five are Design Studio-bound: three `sealed`, two `testing`.
- The older archived instance is unbound.
- Both recent active instances created on 2026-08-16 use the Reader v2 contract and noncanonical layouts—Reading Room and Broadsheet—showing that current programmatic creation applies both layout and binding.
- The newest sampled Reader had an owner membership and subaccount, one `main` room, no channels, no Works, no resources, and consequently no materialized topics.

No product issues were fixed; implementation was outside the recon scope.

## Section B — Findings

### Q1 — Full creation call chain

**Confidence: `CONFIRMED`**

#### Ordered call chain

1. The Creator loads `GET /verses/builder/catalog`, then derives recipe, variant, mode, starter, style, and design defaults in `selectRecipe` (`rora-frontend/src/pages/VerseCreatorFlow.jsx:1572-1620`).
2. `builderConfig` assembles the UI request surface (`VerseCreatorFlow.jsx:1650-1723`).
3. The Creator invokes `POST /verses/builder/compile-preview` before publish (`VerseCreatorFlow.jsx:1725-1745`).
4. `previewBuilderCompile` injects preview defaults and runs compile/validation without writing (`backend-logic/verseArch/verseService.js:15473-15624`).
5. Submit invokes `POST /verses/create` with `{ template_key, builder_config }` (`VerseCreatorFlow.jsx:1756-1763`).
6. The authenticated route delegates to `createVerseInstance` (`backend-logic/verseArch/verseController.js:197`).
7. `createVerseInstance` obtains the owner from `req.user`, checks maintenance, validates the envelope, checks slug availability, moderates identity text, compiles, and validates (`verseService.js:15628-15681`).
8. It extracts recipe identity and executes recipe-specific layout gates before any write. Reader layout validation occurs at `verseService.js:15726-15740`.
9. It derives initial runtime flags for the Reader v2 Design Studio binding and selected Reader layout (`verseService.js:15774-15818`).
10. `verseModel.createVerseWithRecipeInstance` invokes `public.create_verse_with_recipe_instance` (`backend-logic/verseArch/verseModel.js:2965-3000`).
11. The PostgreSQL function atomically writes `verses`, `verse_recipe_instances`, `verse_chat_rooms`, and any `verse_chat_channels` (`backend-logic/scripts/sql/2026-08-04_channel_hub_design_studio_default_binding.sql:43-149`).
12. The service recompiles with the numeric `verse_id` and updates `verses.compiled_payload`; this restamp is best-effort (`verseService.js:16025-16035`).
13. `subAccCreation` routes the self-Verse to `createSelfVerseIdentity`. Its RPC ensures `verse_sub_accounts` and `verse_memberships`, with owner role (`verseService.js:16037-16040`; `backend-logic/verseArch/selfVerse/selfVerseIdentity.js:85-116`).
14. Hearth/Open Hours seeders are invoked but no-op for Reader (`verseService.js:16067-16130`).
15. On the ID-first path, `canonicalizeVerse` translates and initializes canonical authority, then activates only after verification (`verseService.js:16133-16174`; `backend-logic/verseArch/configCore/canonicalizeVerse.js:55-141`).
16. Config Core initialization writes `verse_configs`, updates `verses.compiled_payload`, inserts `verse_config_revisions`, and inserts `verse_events` in one transaction (`backend-logic/scripts/sql/2026-07-13_variant_layer_phase3_resolver_cutover.sql:432-475`).
17. The response contains the server-projected default surface and layout; the Creator navigates using that response (`verseService.js:16197-16232`).

#### Transaction boundaries and table order

| Boundary | Atomic? | Writes |
|---|---:|---|
| Creation RPC | Yes | `verses` → `verse_recipe_instances` → `verse_chat_rooms` → `verse_chat_channels` if declared |
| Sequential fallback | No | Same tables, with several failures caught and tolerated |
| Compile restamp | Separate | `verses` update |
| Owner identity RPC | Separate | `verse_sub_accounts` + `verse_memberships` |
| Config Core initialization | Yes internally | `verse_configs` → `verses` update → `verse_config_revisions` → `verse_events` |
| Activation | Separate | `verses.status` |
| Presentation/content furnishing | Separate | Design Studio, resources, Works, curator/profile authorities |

The full operation is not one transaction. If the creation RPC fails or returns an unexpected shape, the service enters a sequential fallback (`verseService.js:15865-16023`). Recipe-instance, room, channel, and restamp failures can occur after `verses` already exists. Owner-identity failure propagates after initial rows exist.

The ID-first path prevents incomplete state from becoming publicly active, but it can leave a hidden `provisioning` or `failed` row for cleanup. With ID-first disabled, canonicalization is best-effort and an active Verse may remain on the legacy lane.

#### Minimum verified headless payload

This pure compiler/validator payload passed and resolved to Reader, mode `archive`, variant/starter `research_archive`, one `main` room, and surface `feed`:

```json
{
  "template_key": "aesthetic_club",
  "builder_config": {
    "name": "R",
    "slug": "r",
    "hero": {
      "type": "palette",
      "value": "none_black"
    },
    "tone": "intimate",
    "privacy": "invite_only",
    "archetype": "editorial_journal",
    "recipe": "reader"
  }
}
```

`variant`, `mode`, `recipeStarter`, `recipeLayout`, `styleProfile`, `designProfile`, features, navbar, and chat rooms can be omitted and are resolved from catalog/compiler defaults. Omitting `recipeLayout` selects Ink Archive.

An authenticated user session is mandatory; `owner_user_id` is server-derived and must not be supplied in the request body.

#### Creator-supplied hidden dependencies

At its request boundary, the Creator supplies or derives:

- `template_key = aesthetic_club`
- trimmed name, tagline, and description
- frontend-generated slug unless manually edited
- Showcase title, description, blank media URLs, and default stats
- `tone = expressive`
- privacy default `invite_only`
- hero palette from the design profile, falling back to `dusk`
- accent from recipe/variant/preview tokens
- `feedSort = latest`
- feature flags from recipe capabilities
- `feedFamily = text_image`
- `feedCompositionMode = text_first`
- one- versus three-region layout from `isSingleRoomRecipe`
- drawer and navbar choices plus fixed navbar slots
- catalog default surface
- recipe, default variant, mode, and starter
- registered Reader layout, defaulting to Ink Archive
- default design/style profile
- `chatRooms = []`

Session/server-derived dependencies include the authenticated user and profile, rollout flags, catalog version, compiled recipe hash, Design Studio binding, database IDs, hashes, revisions, and timestamps.

The Creator's local `behaviorProfile` and `lookProfile` state is not sent in `builderConfig`.

#### Idempotency and partial failure

Creation is not idempotent:

- No request idempotency key is accepted.
- Retry after success returns `409 SLUG_TAKEN`.
- Retry after hidden partial creation normally encounters the same slug.
- A lost RPC response can cause fallback after the original transaction may already have committed.
- Work and Resource creation also lack idempotency keys.
- Design Studio apply and typed Reader post-create mutations do support idempotency.

A half-created database state can exist even when ID-first prevents it from being published.

### Q2 — Config shape and enumerability

**Confidence: `CONFIRMED`**

The following is one real canonical production Reader config, revision 8. Its Verse is represented only by SHA-256 prefix `b8aed072d294`. Human text and media URLs are redacted. For readability, the stored chunked presentation document is decoded after the config.

```json
{
  "schemaVersion": 1,
  "identity": {
    "archetypeKey": "editorial_journal",
    "recipeKey": "reader",
    "recipeVersion": "1"
  },
  "relationshipContractKey": "legacy_open",
  "participationPolicy": {
    "envelope": "permit_all"
  },
  "recipeModeKey": "archive",
  "layoutProfile": {
    "key": "reader.canonical",
    "version": "1"
  },
  "designProfile": {
    "key": "editorial",
    "version": "1"
  },
  "origin": {
    "variantPresetKey": "legacy:reader:research_archive",
    "variantPresetVersion": "legacy",
    "legacyVariantKey": "research_archive"
  },
  "overrides": {},
  "builderSurface": {
    "name": "<redacted>",
    "slug": "<redacted>",
    "tagline": "<redacted>",
    "description": "<redacted>",
    "hero": {
      "type": "palette",
      "value": "dusk"
    },
    "tone": "expressive",
    "privacy": "invite_only",
    "archetype": "editorial_journal",
    "recipe": "reader",
    "variant": "research_archive",
    "mode": "archive",
    "recipeStarter": "project_archive",
    "styleProfile": "<redacted-style-key>",
    "designProfile": {
      "density": "spacious",
      "surface": "midnight",
      "typography": "inter"
    },
    "reader": {
      "displayName": "<redacted>"
    },
    "showcase": {
      "title": "<redacted>",
      "description": "<redacted>",
      "heroImageUrl": "<redacted-or-empty>",
      "backgroundImageUrl": "<redacted-or-empty>",
      "browseAnimationUrl": "<redacted-or-empty>",
      "stats": [
        { "label": "Launch state", "value": "Ready" },
        { "label": "Owner setup", "value": "Command Panel" }
      ]
    },
    "accent_color": "#c2a35e",
    "feedSort": "latest",
    "features": {
      "boards": false,
      "chat_room": false,
      "discovery_rail": false
    },
    "feedFamily": "text_image",
    "feedCompositionMode": "text_first",
    "layoutPreset": "three_region",
    "useDrawer": true,
    "navbarPreset": "control",
    "defaultSurface": "feed",
    "navbar": {
      "slots": {
        "left": [{ "type": "title" }],
        "center": [],
        "right": [{ "type": "profile" }]
      }
    },
    "chatRooms": []
  },
  "presentationOverrides": {
    "schemaVersion": 1,
    "encoding": "shape-canonical-json-chunks-v1",
    "chunks": ["<decoded below>"]
  }
}
```

Decoded presentation document:

```json
{
  "schemaVersion": 1,
  "binding": {
    "archetypeKey": "editorial_journal",
    "recipeKey": "reader",
    "recipeVersion": "1",
    "contractSchemaVersion": "1.3.0",
    "presentationCapabilityVersion": "1.1.0",
    "contractHash": "sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25"
  },
  "deltas": [
    {
      "scope": { "kind": "verse", "surfaceKey": "reader_shell" },
      "values": {
        "readerBackground": "#08070A",
        "interfaceFontFamily": "archivo"
      }
    },
    {
      "scope": { "kind": "verse", "surfaceKey": "top_mast" },
      "values": {
        "mastBackground": "#0F0E13",
        "verseTitleColor": "#FFFFFF"
      }
    },
    {
      "scope": { "kind": "verse", "surfaceKey": "archive_identity" },
      "values": {
        "displayNameFontFamily": "deliusSwashCaps",
        "displayNameColor": "#FFFFFF",
        "displayNameScale": 0.94
      }
    },
    {
      "scope": { "kind": "verse", "surfaceKey": "topic_rail" },
      "values": { "railBackground": "#15141B" }
    },
    {
      "scope": { "kind": "verse", "surfaceKey": "curator_card" },
      "values": {
        "cardBackground": { "mode": "solid", "color": "#16151C" },
        "curatorNameFontFamily": "deliusSwashCaps"
      }
    },
    {
      "scope": { "kind": "verse", "surfaceKey": "works" },
      "values": { "workTitleFontFamily": "archivo" }
    },
    {
      "scope": { "kind": "verse", "surfaceKey": "discussion" },
      "values": { "discussionBackground": "#15141B" }
    }
  ]
}
```

`translateLegacyToCanonical` produces the canonical scaffold and preserves the full compiler input under `builderSurface` (`backend-logic/verseArch/configCore/legacyTranslator.js:206-284`). `canonicalToCompilerInput` later reconstructs compiler input from it (`legacyTranslator.js:296-313`).

#### Required knowledge outside the Shape Contract

Structurally mandatory at Config Core L0:

- `schemaVersion`
- `identity.archetypeKey`
- `identity.recipeKey`

Operationally mandatory for current resolution and runtime fidelity:

- `identity.recipeVersion`
- `relationshipContractKey`
- `builderSurface`
- enough builder identity/content to faithfully recompile

Always produced by the current canonical translator but not declared by the Shape Contract:

- `participationPolicy`
- `recipeModeKey`
- `layoutProfile`
- `designProfile`
- `origin`
- `overrides`
- full `builderSurface`
- `presentationOverrides` storage encoding

Config Core L0 explicitly validates only structure and does not activate Shape Contract L2 validation (`backend-logic/verseArch/configCore/configCoreSchema.js:1-14`). The resolver reports L2 recipe-contract availability as false (`resolverV1.js:178-195`).

The caller does not manufacture Verse/recipe-instance IDs, config revisions, config/effective hashes, compiled revisions, payload versions, compiled recipe hashes, lifecycle timestamps, or membership IDs. Those are writer-owned.

### Q3 — Contract machine-readability

**Confidence: `CONFIRMED`**

The frozen Reader contracts are sealed JavaScript data modules:

- `backend-logic/verseArch/designStudio/core/recipes/reader/readerShapeContract.mjs`
- `backend-logic/verseArch/designStudio/core/recipes/reader/readerShapeContractV2.mjs`

Both are loaded into the production registry by exact identity and hash (`productionContractRegistry.js:109-116`).

Reader v2 exposes:

- eight surfaces
- twelve mutable coordinates
- one protected featured-work surface
- property identifier and label key
- control type
- value schema, bounds, or enum
- base/default value
- Verse-only scope
- creation and post-creation availability
- reset semantics
- accessibility requirements
- responsive applicability
- protected semantic keys
- named presets
- contract schema/capability versions
- SHA-256 contract hash

The v2 editable coordinates are:

- `reader_shell`: background, interface font
- `top_mast`: background, Verse-title color
- `archive_identity`: display-name font, color, scale
- `topic_rail`: background
- `curator_card`: background paint, curator-name font
- `works`: work-title font
- `discussion`: background

`featured_work` is structurally declared but has no mutable coordinate.

Hashes:

- v1: `sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9`
- v2/current default: `sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25`

Design Studio bootstrap returns the complete contract, current exact binding, override document, and config revision (`designStudioService.js:246-279`). A planner can record exactly which contract it planned against.

Completeness:

- Complete for Reader presentation deltas: **yes**.
- Complete for canonical config: **no**.
- Complete for creation: **no**.
- Complete for content seeding: **no**.
- Complete for layout choice: **no**.
- Complete for behavior, identity text, permissions, and resources: intentionally **no**.

The contract states this content/authority boundary directly (`readerShapeContract.mjs:23-34`).

### Q4 — Dry-run validation

**Confidence: `CONFIRMED`**

There are two relevant dry-run paths.

#### Builder compile preview

`POST /verses/builder/compile-preview` compiles and validates without a write.

Limitations:

- It injects and sanitizes defaults before compilation.
- Invalid compile/validation returns HTTP 200 with `ok:false`.
- Errors are mainly strings rather than typed coordinates.
- It does not invoke the create-time Reader layout gate.
- It does not validate presentation operations, curator content, Works, or resources.
- It is not an exact end-to-end preflight.

#### Design Studio dry-run

`POST /:id/design-studio/dry-run` is authenticated, owner-gated, and zero-write (`backend-logic/verseArch/designStudio/designStudioRoutes.js:48-53`).

For a well-shaped request it checks exact binding and revision, parses operations, validates target/resource authority, resolves the complete final candidate, validates every surface, runs server-side contrast analysis, and returns blocking diagnostics and affected coordinates (`designStudioService.js:385-548`; `presentationResolver.mjs:467-571`).

Structured diagnostic types include `unknown_property`, `out_of_bounds_value`, `contrast_failure`, paths, surfaces, properties, scopes, and safe details (`shapeContractErrors.mjs:7-45,166-224`).

However, parser and L0 exceptions are caught and collapsed to public `invalid_request` (`designStudioService.js:415-423,484-487`; `designStudioErrors.js:42-47`). Thus contrast failures can be structured, while malformed, unknown-coordinate, wrong-scope, and some bounds failures are fail-closed but opaque.

There is no one dry-run that covers creation, layout, appearance, and content furnishing.

### Q5 — Presets

**Confidence: `CONFIRMED`**

Reader presets live in `readerPresetCatalog.mjs` and `readerPresetCatalogV2.mjs`. Each preset contains:

- `presetKey`
- version and frozen status
- label and description keys
- kind `verse_theme`
- compatible surfaces
- Verse-only allowed scope
- explicit value entries
- explicit inherited coordinates
- explicit exclusions
- compatibility metadata

Every preset accounts for every eligible coordinate exactly once as set, inherit, or exclude (`readerPresetCatalog.mjs:152-214`).

The six preset families are:

- Ivory Dossier
- Scholarly Slate
- Independent Press
- Field Notes
- High Legibility
- Ember Study

They are programmatically enumerable through the Shape Contract returned by bootstrap.

Partial override behavior is supported at the operation level:

- inherited preset coordinates emit no operation,
- preset values become ordinary `set` operations,
- a custom operation replaces the preset operation at the same coordinate,
- reset is `delete`,
- callers do not submit a complete config object.

The gap is that named preset expansion is currently a frontend utility (`rora-frontend/src/designStudio/core/presetExpansion.mjs:83-190`). Backend Design Studio routes accept concrete operations, not `presetKey`. A headless caller can expand from the contract, but no first-class server-supported “preset X plus overrides” request exists. The durable config stores resolved deltas, not selected-preset lineage.

### Q6 — Seeding beyond config

**Confidence: `CONFIRMED`**

A new Reader gets:

- Verse row
- active recipe-instance row
- layout runtime flag
- Design Studio testing binding
- one `main` room
- no Reader starter channels
- owner subaccount
- owner membership
- canonical config and initial revision/event
- derived onboarding task definitions

A new Reader does not get:

- Works
- materialized Topics
- Resources
- references
- featured Work
- custom curator bio/links
- stored onboarding completion rows

The catalog contains suggested topics, Work ideas, reference ideas, and first-run tasks, but these are suggestions rather than inserts (`diversityCatalog.cjs:1341-1414`).

#### Supported programmatic writers

| Concern | Supported writer |
|---|---|
| Work creation | `POST /verses/aesthetic/posts/create` with `metadata.reader` |
| Work edit/feature/archive/restore | Typed Reader routes |
| Topic | Derived from Work `reader.topic` and `reader.topicKey` |
| Curator profile | `PATCH /:id/reader/curator/me` |
| Resource/reference object | `POST /:id/resources` |
| Resource attachment | Resource link endpoint or Work `resourceIds` |
| Archive identity/config | Config Core/owner-config path used by Reader runtime |

Reader Works intentionally live under `rora_posts.metadata.reader`, not a separate Work table (`backend-logic/verseArch/recipes/readerMetadata.js:13-18`). Work creation verifies active Reader context, exact owner authority, exact Reader fields, body size, and same-Verse resources (`verseService.js:12572-12629`).

Topics are derived from Works rather than stored independently. The backend derives setup completion from active Works' `topicKey` (`readerRuntimeService.js:253-273`), and the frontend builds topic facets from Works plus preset suggestions (`readerArchiveBlock.jsx:83-86`).

Curator content has an exact-key, owner-only writer with bounds and strict URL normalization (`readerRuntimeService.js:598-699`). Resource Core validates role, type, visibility, MIME, size, storage, and optional attachment (`verseResourceService.js:1057-1132`).

There is no one-shot seed endpoint. Furnishing a Reader requires an ordered sequence through these authorities.

#### Minimum intentional state

The empty-state code says “No works published yet” and, for the owner, “Publish a work to begin the archive” (`rora-frontend/src/blocks/features/reader/parts/ReaderParts.jsx:374-389`).

- The strict code-backed minimum for no longer appearing empty is one published Work.
- A stronger minimal intentional archive is an archive description plus one Work with a nonempty topic.
- A Resource/reference and featured flag improve coherence but are not required to exit the empty state.

Onboarding complements pre-seeded content because completion is derived from resulting state. The share task depends on a separate `shareCompleted` signal, so content seeding alone does not complete it.

### Q7 — Layout selection

**Confidence: `CONFIRMED`**

The Creator sends Reader layout through `builder_config.recipeLayout` only for a registered Reader choice (`VerseCreatorFlow.jsx:1692-1697`).

The backend owns three IDs:

- `reader.layout.ink_archive.v1`
- `reader.layout.reading_room.v1`
- `reader.layout.broadsheet.v1`

`validateReaderLayoutSelection` defaults absence to Ink Archive and rejects nonstrings, malformed identifiers, unknown Reader identifiers, cross-recipe IDs, and any layout supplied to the wrong recipe (`backend-logic/verseArch/reader/layoutSelection.js:120-181`).

The server catalog carries labels, summaries, and canonical status. The frontend data catalog adds responsive descriptions and highlights (`rora-frontend/src/blocks/features/reader/presentation/readerLayoutCatalog.js:35-84`). This is enough semantic signal for a planner to make a bounded choice.

The renderer registry uses static imports and fails closed—no request-controlled module path exists (`readerLayoutRegistry.js:41-102`). All three layouts reuse one Reader runtime and the same action set (`readerArchiveBlock.jsx:1-22`).

Layout is a creation-time structural choice, not a Design Studio property or ordinary post-creation setting.

### Q8 — Binding

**Confidence: `CONFIRMED`**

Default binding fires inside `createVerseInstance`; it is not coupled to the Creator component.

The policy recognizes `editorial_journal.reader` and selects the current v2 contract hash (`backend-logic/verseArch/designStudio/designStudioDefaultBindingPolicy.js:15-34`). The creation service merges the binding into `verse_recipe_instances.runtime_flags` before the atomic writer (`verseService.js:15774-15818`).

New Reader binding state is `testing` (`designStudioBindingLifecycle.js:161-178`). Testing and sealed bindings resolve; suspended bindings do not (`productionContractRegistry.js:54-76`).

Design Studio additionally requires the exact Verse owner, active owner membership, active recipe instance, exact frozen contract, and canonical compatible config (`designStudioService.js:100-164`).

Current production evidence confirms recent Readers are born with testing v2 bindings and canonical configs. A platform-generation seam using standard creation does not need operator binding authority. Direct database insertion would bypass the policy and is the wrong seam.

### Q9 — Expressiveness ceiling

**Confidence: `CONFIRMED` for declared controls; `INFERRED` for percentages**

The contract directly controls twelve values. They project to a fixed allowlist of 36 CSS variables, including accessibility-derived chrome, curator, topic, and discussion roles (`rora-frontend/src/blocks/features/reader/readerPresentationTokens.js:41-87`).

Hardcoded or protected presentation includes:

- topology beyond selecting one of three layouts
- exact surface ordering and component hierarchy
- spacing and density
- responsive recomposition
- navigation order
- motion behavior
- reading-body typography
- section-heading scale
- featured-work and card geometry
- Work lifecycle and discussion semantics
- profile/content placement
- focus and accessibility behavior

These are explicitly named as immutable invariants (`readerShapeContract.mjs:183-202`).

Static implementation signal:

- The three root components plus shared/layout CSS total 4,372 source lines.
- 530 layout/geometry-related CSS declarations were found.
- Twelve contract coordinates are directly owner-controlled.

These counts are not a formal visual metric, but they demonstrate the disparity in degrees of freedom.

| Area | Estimated contract reach |
|---|---:|
| Major color/type identity within a chosen layout | 30–40% |
| Layout structure | one discrete choice among 3; otherwise under 10% |
| Content hierarchy and behavior | effectively 0% through Shape Contract |
| Overall perceived visual/structural surface | roughly 25–35% |

Broadsheet plus Ivory Dossier and Reading Room plus Independent Press can look materially different; they are not necessarily 90% pixel-identical. They nevertheless remain branded variants of the same Reader grammar. Content hierarchy, interactions, responsive rules, card geometry, and reading behavior remain shared.

The honest output space is:

```text
3 structural layouts
× 6 curated preset families
× bounded custom values across 12 coordinates
× generated content
```

It is not arbitrary generated-site composition.

### Q10 — Creator coupling and removability

**Confidence: `CONFIRMED`**

Core business logic is not bound to React:

- catalog is server-owned,
- compile/validation is server-owned,
- layout validation is server-owned,
- binding is server-owned,
- creation/canonicalization is server-owned,
- content/resource/profile authority is server-owned.

`compileAndValidate` is explicitly pure (`verseService.js:326-353`), and the compiler facade is callable independently of the UI (`templateCompiler/index.cjs:17-81`).

Replacing Creator with a text box would not break backend creation. The replacement must provide an authenticated actor, name/slug policy, valid builder config, recipe/layout selection, and an orchestration plan for appearance and content.

Logic currently in Creator that a translation service must not silently duplicate includes slug generation, catalog-driven defaults, semantic layout choice, Showcase defaults, one/three-region assumptions, fixed navbar/feed choices, and builder-config assembly.

The existing headless seam is the authenticated `/verses/create` API plus catalog/compiler facade. It is fit for creating a valid but empty Reader and unfit by itself for a retry-safe populated workflow.

## Section C — Independent analysis

### What breaks first

A naive contract-only generator fails before presentation matters. The Shape Contract cannot supply `name`, `slug`, `hero`, `tone`, `privacy`, recipe selection, canonical scaffolding, layout, or content. Passing contract coordinates to `/verses/create` will fail compilation or resolve the wrong defaults.

The next failures are:

1. Successful creation produces an empty archive.
2. Sending a `presetKey` to backend Design Studio is unsupported because only operations are accepted.
3. Retry after uncertain creation state hits slug conflict or hidden residue.
4. Malformed presentation operations return opaque `invalid_request`, limiting automated repair.

### Trust boundary

Model output must be hostile input before it reaches `/verses/create`.

The builder validator iterates declared schema keys but does not reject unknown top-level keys. It also does not consistently enforce fields declared as objects; nested checks only run when the supplied value happens to be an object (`templateCompiler/compiler.cjs:3174-3211`).

This matters because canonical translation preserves the entire builder input under `builderSurface`. Unknown model-generated keys can therefore enter canonical config if they satisfy Config Core's broad structural bounds.

Later boundaries are stronger:

- Reader Work metadata rejects unknown fields and bounds content/resource counts.
- Work publication checks active recipe and exact owner.
- Resources are role/type/storage/visibility validated.
- Curator patches use exact keys and strict URL normalization.
- Design Studio operations use exact schemas, contract bounds, and server contrast checks.
- creation identity strings pass moderation.

The translation layer needs an exact plan schema and must reject unknown fields before invoking any writer.

### Retry and nondeterminism

Retry safety is uneven:

- Verse create: not idempotent.
- Work create: not idempotent.
- Resource create: not idempotent.
- Curator merge: mostly convergent but no request key.
- Design Studio apply: UUID idempotency.
- Reader edit/feature/archive/restore: UUID idempotency plus compare-and-swap.
- Config canonicalization: idempotent once canonical.

A generated plan should be frozen before mutation and assigned a stable fingerprint. The missing orchestrator must reconcile existing slug/Verse/Resource/Work state before retry rather than blindly replaying calls.

### Authority risks and correct paths

| Tempting bypass | Correct authority |
|---|---|
| Insert Verse or recipe rows directly | `/verses/create` / `createVerseInstance` |
| Write layout or binding into `runtime_flags` | Creation service and default-binding/layout policies |
| Write canonical config or hashes | Config Core |
| Write presentation JSON directly | Design Studio dry-run/apply |
| Insert Reader Works into `rora_posts` | Guarded Reader-aware publication path |
| Create Topic rows | Set topic metadata on a Work; Topics are derived |
| Store references directly with a Work | Resource Core, then stable Resource IDs |
| Update curator subaccount directly | Reader curator/profile route |
| Manufacture owner membership | Self-Verse identity authority |

The translation layer does not need database access.

### Correct seam location

The translation layer should sit below any UI and above all canonical writers. It should be beside—not inside—the compiler and contract registries, and outside Config Core and renderers.

Its output should be a typed plan rather than canonical config or database rows:

```json
{
  "planVersion": 1,
  "contractBinding": {
    "recipe": "editorial_journal.reader",
    "contractHash": "sha256:..."
  },
  "create": {
    "templateKey": "aesthetic_club",
    "builderConfig": {}
  },
  "presentation": {
    "presetKey": "reader.preset.independentPress.v1",
    "overrides": []
  },
  "content": {
    "archiveIdentity": {},
    "curator": {},
    "resources": [],
    "works": []
  }
}
```

A deterministic resolver should convert that plan into existing writer requests. Model output should never contain table rows, canonical hashes, runtime flags, CSS, or arbitrary config documents.

### Authentication and delegated authority

All relevant HTTP paths require the authenticated owner. This is correct.

An in-process translation layer acting during the user's request can reuse that authority. An external platform-intelligence service has no confirmed constrained delegated-user or service-actor creation seam. A broad service-role bypass would be an architectural regression; out-of-process execution would require separately reviewed constrained delegation.

### Audit mismatches

- `configCoreService.initializeConfig` still says it is not wired to live creation, but `createVerseInstance` invokes canonicalization and initialization.
- Production registry commentary says Reader binding remains an explicit operator step, while the default binding policy stamps eligible new instances.
- `READER_V1_CONTRACT_HASH` in the default policy is named v1 but contains the Reader v2 hash.
- The v1 contract header describes historical instances as unbound and should not be read as current creation behavior.

These are documentation/audit mismatches, not runtime failures.

### Incorrect or incomplete assumptions in the brief

- The frozen Reader contract does not guarantee whole-Verse coherence; it guarantees bounded presentation coherence.
- Reader Topics are not recipe-owned rows; they are derived from Works.
- Reader starters suggest topics and Works but do not materialize them.
- Preset selection is not a backend mutation primitive.
- Binding is no longer operator-only for new Reader instances.
- “Live and usable” and “populated” are separate milestones in the current architecture.

## Section D — Blocker ledger

| Rank | Scope | Classification | Blocker | Effect |
|---:|---|---|---|---|
| 1 | First reliable demo | `MISSING_SEAM` | No durable multi-writer creation/seed orchestrator | Partial completion and uncertain retries cannot be reconciled safely |
| 2 | First reliable demo | `MISSING_VALIDATION` | No exact end-to-end preflight; builder validation is not an exact hostile-input schema | Model output can carry unknown/malformed builder data or pass preview but fail later |
| 3 | First reliable demo | `MISSING_SEAM` | Verse, Work, and Resource creation lack request idempotency | Timeout/retry can conflict, duplicate downstream content, or leave hidden residue |
| 4 | First demo; workaround exists | `MISSING_SEAM` | Named preset expansion exists only in frontend code | Headless caller must expand contract presets independently |
| 5 | Conditional first demo | `AUTHORITY_GAP` | No constrained delegated automation actor was found | Blocks out-of-process intelligence; not same-session orchestration |
| 6 | General system | `HARDCODED_ASSUMPTION` | Full creation/config/content knowledge lives outside Shape Contracts | Every recipe needs a creation and seed adapter |
| 7 | General system | `HARDCODED_ASSUMPTION` | Reader variation is limited to three layouts and twelve bounded coordinates | Requests outside those degrees of freedom converge |
| 8 | General system | `MISSING_VALIDATION` | Design Studio parser errors collapse to `invalid_request` | Automated repair loses coordinate/reason information |
| 9 | General system | `MISSING_SEAM` | No durable preset or generation-plan provenance | Final deltas are reproducible but originating intent is not recoverable |
| 10 | General system | `MISSING_SEAM` | No first-class recipe furnishing operation | Content seeding remains an ordered collection of canonical calls |

Nothing in this recon justifies bypassing an authority. The principal missing capability is safe coordination, not database access.

## Verification

Focused, non-mutating verification completed:

- `readerCatalogCompilerContract.mjs` — 67/67
- `readerLayoutSelectionContract.mjs` — 35/35
- `readerShapeContract.mjs` — 60/60
- `readerShapeContractV2.mjs` — 10/10
- `readerDesignStudioCertification.mjs` — 16/16
- `readerMetadataContract.mjs` — 74/74
- `designStudioPresetExpansion.mjs` — 25/25

**Total: 287 passed, 0 failed.**

A pure minimum-payload compile/validate and recipe-resolution check also passed. No creation or mutation proof was run against production.

## Section E — Exact file inventory

This inventory covers files directly inspected or executed as verification targets; transitive package imports are excluded.

### Governing material

- `AGENTS.md` — repository safety, verification, and reporting rules.
- `docs/parking2.md` — recon questions, authorization, and output format.
- `backend-logic/.env` — production read credential source; no values were printed or retained.

### Creation and identity

- `backend-logic/verseArch/verseController.js` — route mounting.
- `backend-logic/verseArch/verseService.js` — creation orchestration and Reader-aware Work publication.
- `backend-logic/verseArch/verseModel.js` — creation RPC and table writer wrappers.
- `backend-logic/verseArch/selfVerse/selfVerseIdentity.js` — owner subaccount and membership initialization.
- `backend-logic/roraArch/models/identityModel.js` — self-Verse/predefined identity dispatch.
- `backend-logic/verseArch/services/recipeInstanceService.js` — recipe audit and instance helpers.
- `backend-logic/verseArch/controlPlane/ownerAuditService.js` — owner audit authority.
- `backend-logic/scripts/sql/2026-08-04_channel_hub_design_studio_default_binding.sql` — atomic creation RPC.

### Compiler and catalog

- `backend-logic/verseArch/templateCompiler/index.cjs` — public compiler/catalog facade.
- `backend-logic/verseArch/templateCompiler/compiler.cjs` — compile/default/builder validation.
- `backend-logic/verseArch/templateCompiler/validator.cjs` — compiled payload validation.
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs` — builder schema.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — Reader defaults, starters, and suggestions.
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs` — Creator-facing catalog.
- `backend-logic/verseArch/templateCompiler/builderPreview.cjs` — preview projection.
- `backend-logic/verseArch/templateCompiler/recipeCreationPolicy.cjs` — eligibility gate.

### Config Core

- `backend-logic/verseArch/configCore/configCoreSchema.js` — L0 schema.
- `backend-logic/verseArch/configCore/legacyTranslator.js` — canonical translation.
- `backend-logic/verseArch/configCore/resolverV1.js` — effective resolver.
- `backend-logic/verseArch/configCore/canonicalizeVerse.js` — canonicalization orchestration.
- `backend-logic/verseArch/configCore/configCoreService.js` — validation, hashes, and RPC calls.
- `backend-logic/verseArch/configCore/configCoreModel.js` — config/revision reads and RPC wrappers.
- `backend-logic/scripts/sql/2026-07-12_variant_layer_config_core.sql` — Config Core base schema/RPCs.
- `backend-logic/scripts/sql/2026-07-13_variant_layer_phase3_resolver_cutover.sql` — canonical initialization transaction.

### Design Studio and Shape Contract

- `backend-logic/verseArch/designStudio/designStudioRoutes.js` — Design Studio routes.
- `backend-logic/verseArch/designStudio/designStudioController.js` — authenticated transport.
- `backend-logic/verseArch/designStudio/designStudioService.js` — eligibility, bootstrap, dry-run, and apply.
- `backend-logic/verseArch/designStudio/designStudioErrors.js` — public error mapping.
- `backend-logic/verseArch/designStudio/designStudioDefaultBindingPolicy.js` — new-instance binding.
- `backend-logic/verseArch/designStudio/designStudioBindingLifecycle.js` — binding lifecycle.
- `backend-logic/verseArch/designStudio/productionContractRegistry.js` — production registry.
- `backend-logic/verseArch/designStudio/shapeContracts/shapeContractRegistry.js` — exact contract registry.
- `backend-logic/verseArch/designStudio/core/recipes/reader/readerShapeContract.mjs` — frozen Reader v1 contract.
- `backend-logic/verseArch/designStudio/core/recipes/reader/readerShapeContractV2.mjs` — Reader v2 contract.
- `backend-logic/verseArch/designStudio/core/recipes/reader/readerPresetCatalog.mjs` — v1 presets/base.
- `backend-logic/verseArch/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs` — v2 presets/base.
- `backend-logic/verseArch/designStudio/core/recipes/reader/readerTokenProjection.mjs` — Reader token projection.
- `backend-logic/verseArch/designStudio/core/recipes/reader/readerTokenProjectionV2.mjs` — v2 token projection.
- `backend-logic/verseArch/designStudio/core/logic/presentationOverridesSchema.mjs` — operation schema.
- `backend-logic/verseArch/designStudio/core/logic/presentationResolver.mjs` — candidate/contrast resolver.
- `backend-logic/verseArch/designStudio/core/logic/shapeContractErrors.mjs` — structured diagnostics.
- `backend-logic/verseArch/designStudio/core/logic/shapeContractSchema.mjs` — contract parser.

### Reader runtime and content

- `backend-logic/verseArch/reader/layoutSelection.js` — layout authority.
- `backend-logic/verseArch/recipes/readerRoutes.js` — Reader routes.
- `backend-logic/verseArch/recipes/readerRuntimeService.js` — runtime, curator, onboarding, and Work mutations.
- `backend-logic/verseArch/recipes/readerMetadata.js` — Work/topic metadata contract.
- `backend-logic/verseArch/resources/verseResourceRoutes.js` — Resource routes.
- `backend-logic/verseArch/resources/verseResourceController.js` — Resource transport.
- `backend-logic/verseArch/resources/verseResourceService.js` — Resource validation/writer.

### Creator and Reader frontend

- `rora-frontend/src/pages/VerseCreatorFlow.jsx` — Creator defaults/payload/submit.
- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx` — runtime above layout selection.
- `rora-frontend/src/blocks/features/reader/useReaderRuntime.js` — Reader transport/actions.
- `rora-frontend/src/blocks/features/reader/readerWork.js` — Work/topic helpers.
- `rora-frontend/src/blocks/features/reader/parts/ReaderParts.jsx` — empty state/shared parts.
- `rora-frontend/src/blocks/features/reader/ReaderComposer.jsx` — Work authoring.
- `rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx` — reference presentation.
- `rora-frontend/src/blocks/features/reader/presentation/readerLayoutCatalog.js` — semantic layout catalog.
- `rora-frontend/src/blocks/features/reader/presentation/readerLayoutRegistry.js` — static root registry.
- `rora-frontend/src/blocks/features/reader/roots/ReaderInkArchiveRoot.jsx` — Ink Archive root.
- `rora-frontend/src/blocks/features/reader/roots/ReaderReadingRoomRoot.jsx` — Reading Room root.
- `rora-frontend/src/blocks/features/reader/roots/ReaderBroadsheetRoot.jsx` — Broadsheet root.
- `rora-frontend/src/blocks/features/reader/readerPresentationTokens.js` — CSS-variable allowlist.
- `rora-frontend/src/designStudio/core/presetExpansion.mjs` — frontend preset expansion.
- `rora-frontend/src/designStudio/state/designStudioDraftStore.js` — preset/custom draft merging.
- `rora-frontend/src/verse-reader.css` — shared Reader CSS.
- `rora-frontend/src/verse-reader-ink-archive.css` — Ink Archive CSS.
- `rora-frontend/src/verse-reader-reading-room.css` — Reading Room CSS.
- `rora-frontend/src/verse-reader-broadsheet.css` — Broadsheet CSS.

### Verification targets

- `backend-logic/tests/readerCatalogCompilerContract.mjs` — catalog/compiler agreement.
- `backend-logic/tests/readerLayoutSelectionContract.mjs` — layout authority/parity.
- `backend-logic/tests/readerShapeContract.mjs` — v1 contract certification.
- `backend-logic/tests/readerShapeContractV2.mjs` — successor certification.
- `backend-logic/tests/readerDesignStudioCertification.mjs` — Design Studio certification.
- `backend-logic/tests/readerMetadataContract.mjs` — Reader metadata validation.
- `backend-logic/tests/designStudioPresetExpansion.mjs` — preset expansion behavior.
