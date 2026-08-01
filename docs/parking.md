# Self Verse Recipe, Block, and Runtime Architecture Findings

Date: 2026-07-25

Audited revision: `main` at `ec6dadd9`

Scope: Current checked-out frontend and backend implementation. This was a repository/code audit; it did not query the production database or inspect a deployed frontend bundle.

## Executive finding

The current Self Verse system still follows the core model of:

> A recipe gives a Verse a predefined product shape, and the Verse compiler materializes that shape as an ordered selection of frontend blocks assigned to predefined regions inside a predefined layout.

The precise implementation is slightly richer than that description:

1. The recipe is not the only input. The compiler combines the recipe with its archetype, variant, mode, starter, design profile, and permitted builder configuration.
2. The backend compiler, rather than the browser, performs the main assembly step.
3. The resulting `compiled_payload.routes` contains the concrete frontend arrangement.
4. The frontend interprets the compiled arrangement by resolving feature names through a React block registry.
5. Backend functionality is recipe-driven and modular, but it is not assembled from a symmetrical list of "backend blocks."
6. Some newer recipes use a single large, recipe-owned surface block, and the active Channel Hub Switchboard presentation can bypass the generic region/block compositor.

## Current data flow

```text
Builder configuration
        |
        v
Archetype + recipe + variant + mode + starter + design profile
        |
        v
Self Verse compiler
        |
        v
compiled_payload
  |
  +-- manifest
  |     +-- recipe identity
  |     +-- runtime policy
  |     +-- capabilities
  |     +-- behaviors
  |     +-- primitive bindings
  |
  +-- routes
        +-- layout
        +-- regions
        +-- ordered feature/block declarations
        |
        v
Stored runtime projection and Verse entry response
        |
        v
Frontend Verse renderer
        |
        +-- block registry lookup
        +-- region bucketing
        +-- block order
        +-- selected layout component
```

## Frontend findings

### 1. The frontend still has a central block registry

`rora-frontend/src/blocks/blockPayload.js` maps compiled `feature.type` identifiers to React components. It contains:

- Generic/core blocks such as `feed`, `chat`, `navbar`, `verseIdentity`, `verseSettings`, and `verseDrawer`.
- Channel Hub blocks such as `verseStrip`, `chatroomRail`, `channelList`, `channelStage`, and `memberList`.
- Recipe-owned surface blocks such as `hybridClubLounge`, `readerArchive`, `showcaseWall`, `collectionAtlas`, and `discoveryLoop`.
- Predefined Aesthetic Verse blocks and overlay blocks.

This confirms that the current generic renderer still resolves declarative block names to concrete frontend components.

Primary evidence:

- `rora-frontend/src/blocks/blockPayload.js:100`

### 2. A compiled route contains the concrete arrangement

The compiler emits route objects containing:

```js
{
  layout: { type: "..." },
  regions: { ... },
  features: [
    {
      type: "...",
      region: "...",
      order: 0,
      props: { ... }
    }
  ]
}
```

The exact selection and placement therefore live in `compiled_payload.routes`, not only in the higher-level recipe definition or manifest.

Primary evidence:

- `backend-logic/verseArch/templateCompiler/compiler.cjs:942`
- `backend-logic/verseArch/templateCompiler/compiler.cjs:1090`
- `backend-logic/verseArch/templateCompiler/compiler.cjs:1106`

### 3. The frontend interprets the compiled route

`rora-frontend/src/Verse.jsx`:

1. Initializes buckets for every declared region.
2. Sorts `features` by `order`.
3. Resolves each `feature.type` through `blockPayload`.
4. Places the resulting block into `feature.region`.
5. Selects a layout component from `layout.type`.

Supported generic layouts currently include:

- `stack`
- `panel`
- `chat`
- `chat_hub`
- `freeform`
- `masonry`
- `grid`

Primary evidence:

- `rora-frontend/src/Verse.jsx:171`
- `rora-frontend/src/Verse.jsx:184`
- `rora-frontend/src/Verse.jsx:188`
- `rora-frontend/src/Verse.jsx:194`
- `rora-frontend/src/Verse.jsx:470`
- `rora-frontend/src/layout.jsx`

### 4. The browser does not reconstruct the recipe from scratch

The frontend loads the Verse entry payload from `POST /verses/enter/:verseId`. It selects a compiled route and passes that route into `<Verse payload={...} />`.

Therefore, the normal frontend responsibility is rendering an already compiled route, not independently deciding which recipe blocks should exist.

Primary evidence:

- `rora-frontend/src/verseNav.jsx:558`
- `rora-frontend/src/verseNav.jsx:1048`
- `rora-frontend/src/verseNav.jsx:1065`
- `backend-logic/verseArch/verseService.js:7472`
- `backend-logic/verseArch/verseService.js:7515`

## What gives a recipe its shape

The recipe catalog declares the recipe-level contract, including combinations of:

- Region policy
- Accepted block roles
- Default surface
- Starter structure
- Variants and allowed modes
- Navigation model
- Design defaults and allowed controls
- Capabilities
- Behavior policies
- First-run tasks
- Suggested objects
- Primitive bindings

The compiler resolves those declarations together with the builder configuration. It then emits the final route layout, regions, blocks, and props.

The useful distinction is:

> The recipe defines the allowed/default product shape; the compiler materializes the exact renderable arrangement.

Primary evidence:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/compiler.cjs:80`
- `backend-logic/verseArch/templateCompiler/compiler.cjs:1133`

## Current recipe inventory and default outer composition

The current builder catalog exposes seven recipes across six archetypes.

| Archetype | Recipe | Default surface | Default compiled outer composition |
|---|---|---|---|
| `hybrid_club` | `hearth` | `feed` | Stack containing `verseIdentity@topbar` and `hybridClubLounge@center` |
| `hybrid_club` | `open_hours` | `feed` | Stack containing `verseIdentity@topbar` and `hybridClubLounge@center` |
| `media_social` | `discovery_loop` | `feed` | Stack containing one `discoveryLoop@center` surface |
| `boards_collections` | `collection_atlas` | `board` | Stack containing one `collectionAtlas@center` surface; the feed route is a non-generic alias |
| `chat_community` | `channel_hub` | `messages` | `chat_hub` route containing identity strip, room rail, channel navigation, stage, and optional member rail/drawer depending on variant |
| `editorial_journal` | `reader` | `feed` | Stack containing one `readerArchive@center` surface |
| `gallery_showcase` | `showcase_wall` | `feed` | Stack containing one `showcaseWall@center` surface |

All recipes also compile shared profile and settings routes. The table describes the recipe's primary/default product surface rather than every route in the payload.

## Important qualifications

### 1. Several recipes are block-based at the outer level but monolithic internally

Reader, Showcase Wall, Collection Atlas, and Discovery Loop each compile their main surface to one full-bleed recipe-owned block.

Their high-level route is still declarative and block-based, but the finer internal layout is implemented inside that React component rather than represented as many independently arranged outer Verse blocks.

This means the system currently supports both:

- Compositions of multiple reusable blocks.
- One large recipe-owned surface block mounted through the same outer block protocol.

### 2. Channel Hub variants change the selection and arrangement

Channel Hub is the clearest example of a recipe materializing different predefined arrangements:

- The normal large-room form can use a room rail, channel list, central stage, member rail, and drawer.
- `private_club` uses top tabs.
- `creator_fan_hub` uses channel pills.
- `friend_group` uses a central stage with bottom tabs.
- `study_project_group` omits the right member region from the compiled outer layout.

The variant selection logic is explicit in:

- `backend-logic/verseArch/templateCompiler/compiler.cjs:2932`
- `backend-logic/verseArch/templateCompiler/compiler.cjs:2938`
- `backend-logic/verseArch/templateCompiler/compiler.cjs:2962`

### 3. Active Channel Hub Switchboard can bypass the generic compositor

`Verse.jsx` checks the authoritative Channel Hub presentation selection before rendering the normal region buckets.

When the selected family is Switchboard, it renders:

```jsx
<SwitchboardRuntime payload={payload} />
```

instead of calling the generic layout renderer.

Therefore, the active Channel Hub presentation is currently a specialized recipe runtime mounted at the Verse surface boundary, even though the compiled payload still carries its recipe, route, layout, and block declarations.

Primary evidence:

- `rora-frontend/src/Verse.jsx:417`
- `rora-frontend/src/Verse.jsx:440`
- `rora-frontend/src/Verse.jsx:464`

### 4. The base compiled arrangement can receive runtime overrides

The generic renderer supports `routeState.regionOverride`, which can:

- Clear a region.
- Replace a region with another registered block.

It also supports separately rendered overlay blocks.

The compiled route is therefore the predefined base arrangement, but it is not completely immutable during an active frontend session.

Primary evidence:

- `rora-frontend/src/Verse.jsx:222`
- `rora-frontend/src/Verse.jsx:230`
- `rora-frontend/src/Verse.jsx:356`

## Backend findings

### 1. There is an analogous recipe-driven backend layer

The backend persists a durable `verse_recipe_instances` record containing:

- Archetype key
- Recipe key
- Variant key
- Mode key
- Starter key
- Source builder configuration
- Compiled recipe snapshot
- Compiled recipe hash
- Design profile
- Runtime flags and drift state

This turns the selected compiled recipe into durable instance identity.

Primary evidence:

- `backend-logic/verseArch/services/recipeInstanceService.js:1`
- `backend-logic/verseArch/services/recipeInstanceService.js:84`
- `backend-logic/verseArch/services/recipeInstanceService.js:158`

### 2. The manifest is backend-readable declarative truth

Backend request handlers can lazily load `compiled_payload.manifest` and resolve declared behavior policies from `manifest.behaviors`.

This makes the manifest a shared contract between the compiler, backend runtime, and frontend runtime.

Primary evidence:

- `backend-logic/verseArch/shared/verseRuntimeContext.js:144`
- `backend-logic/verseArch/shared/verseRuntimeContext.js:193`

### 3. Primitive bindings seed live backend state

Recipe `primitiveBindings` can describe inputs used during instance creation. Examples include:

- Prompt seeds
- Ambient/mood seeds
- Trace configuration
- Open Hours cadence seeds
- Starter chatrooms and channels

These declarations are inputs to live database writes. They are not treated as renderable backend rows.

For example:

- The prompt engine extracts `manifest.recipe.primitiveBindings.prompt`.
- Open Hours extracts `manifest.recipe.primitiveBindings.cadence`.
- Verse creation materializes starter rooms and channels into live tables.

Primary evidence:

- `backend-logic/verseArch/promptEngine/promptEnginePolicy.js:176`
- `backend-logic/verseArch/openHoursCadence/cadencePolicy.js:325`
- `backend-logic/verseArch/verseService.js:15625`
- `backend-logic/verseArch/verseService.js:16072`

### 4. Backend modules are not literal backend blocks

The backend is divided into normal routes, controllers, policies, services, models, tables, and recipe-instance helpers. Examples include:

- Channel Hub context, send, dock, wall, and attachment modules
- Prompt Engine
- Ambient Room State
- Hearth Core and Hearth GA
- Open Hours Cadence and Open Hours GA
- Reader, Showcase, Collection Atlas, and Discovery Loop metadata/service guards

These modules are activated or constrained through recipe identity, manifest declarations, recipe instances, and normal route/service calls.

There is no single backend equivalent of:

```js
backendBlockRegistry[declaration.type]
```

Consequently, it is accurate to call the backend modular and recipe-driven, but inaccurate to describe it as a symmetrical backend block assembler.

## Final architectural answer

The proposed description is confirmed after refining it as follows:

> Each Self Verse recipe defines a predefined product contract and default shape. The Verse compiler combines that recipe with its archetype, variant, mode, starter, design controls, and allowed builder configuration. It emits a stored `compiled_payload` whose routes declare layouts, regions, ordered frontend blocks, and block props. The frontend normally renders that compiled arrangement through a shared block registry and layout system. The backend uses the same recipe identity and manifest to create a durable recipe instance, seed live structures, expose behavior policies, and route work into recipe-specific services, but those backend capabilities are not assembled as literal backend blocks.

## Verification

The following existing compiler/contract suites were run without modifying source code:

| Verification | Result |
|---|---:|
| Builder catalog/compiler consistency | 99/99 passed |
| Reader catalog/compiler contract | 66/66 passed |
| Showcase Wall catalog/compiler contract | 63/63 passed |
| Collection Atlas catalog/compiler contract | 97/97 passed |
| Discovery Loop catalog/compiler contract | 99/99 passed |

Commands:

```bash
cd backend-logic
node tests/builderCatalogCompilerConsistency.mjs
node tests/readerCatalogCompilerContract.mjs
node tests/showcaseCatalogCompilerContract.mjs
node tests/collectionAtlasCatalogCompilerContract.mjs
node tests/discoveryLoopCatalogCompilerContract.mjs
```

An additional read-only compiler probe enumerated every recipe in the current builder catalog and inspected each default route's layout and ordered `type@region` feature list.

## Status classification

- **Confirmed:** Generic frontend block registry, compiled feature lists, region bucketing, ordered layout rendering, stored compiled runtime projection, recipe instances, and backend manifest behavior access are present.
- **Confirmed with qualification:** Recipes give Verses predefined block selections and arrangements, but variants/modes/starters and compiler rules participate in the final selection.
- **Confirmed exception:** Several newer recipes use one large full-bleed surface block instead of many outer blocks.
- **Confirmed exception:** Active Channel Hub Switchboard can replace the generic layout/block renderer.
- **Audit mismatch:** Describing backend capabilities as literal "backend blocks" would overstate the symmetry with the frontend.
- **Fixed:** Nothing; this was a read-only architecture audit.
- **Partially fixed:** Nothing evaluated.
- **Deferred:** Production database/deployment parity was not checked because it was outside the requested repository audit.
