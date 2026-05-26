# Verse Creator Production-Grade Backend Pass Brief

Date: 2026-05-22
Owner for this pass: backend agent
Frontend pass owner: follow-up agent after this backend pass report is written

## 0. Read This First

The current Verse Creator is not production grade. It has useful backend compiler work and a partial frontend improvement, but the system still does not meet the product bar:

- A user should see a clear menu of what kind of Verse they are making.
- The flow should move from archetype to recipe to variant to starter/design.
- Every archetype, recipe, and variant should explain what it is for in user-facing language.
- Every option should have both text and visual representation data.
- A live progress build should accumulate after every choice so the user understands what will be generated.
- Adding a new recipe later should expand the menu mostly through backend catalog data, not by editing React conditionals and hardcoded copy.

This pass is backend-only. Do not try to polish the React UI in this pass. Your job is to make the backend contract strong enough that the frontend pass can become a production-grade renderer of a backend-owned creator menu and progress-build preview.

Write a detailed completion report under `docs/reports/` when done. The frontend agent will ingest that report before editing UI.

## 1. Current System Analysis

### 1.1 What Exists Now

Current relevant files:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/index.cjs`
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- `backend-logic/verseArch/templateCompiler/validator.cjs`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/tests/channelHubVariantValidation.mjs`
- `backend-logic/tests/channelHubPhase3Contracts.mjs`

Current endpoints:

- `GET /verses/builder/catalog`
- `POST /verses/builder/compile-preview`

The compiler has a useful internal model:

```text
archetype -> recipe -> mode -> variant -> starter -> designProfile
```

`chat_community / channel_hub` currently has five variants:

- `public_community`
- `private_club`
- `creator_fan_hub`
- `friend_group`
- `study_project_group`

The current validation tests pass for these variants after the last work:

- `channelHubVariantValidation`: 56/56
- `channelHubPhase3Contracts`: 51/51
- `channelHubAccountManifest`: 10/10

### 1.2 What Is Still Wrong

The backend catalog is still too thin. It enumerates compiler facts, but it does not yet fully describe the creator product menu.

The frontend currently had to hardcode:

- recipe explanation
- variant use cases
- best-fit descriptions
- example communities
- owner loops
- member loops
- swatches for design defaults
- how to present the accumulated build

That is the wrong ownership. The backend catalog must carry enough presentation metadata that the frontend can render a production-grade menu for current and future recipes without custom React copy for each option.

The current catalog returns mostly:

- keys
- labels
- modes
- variants
- starters
- counts
- designDefaults
- suggested channels

It needs richer, normalized, user-facing contract data.

## 2. Product Target

The Verse Creator should become a guided menu.

The intended user experience:

1. Pick archetype.
   - "What kind of Verse are you making?"
   - Each archetype has clear purpose, audience, examples, and visual preview.

2. Pick recipe.
   - "What system should this Verse use?"
   - A recipe is the reusable behavior/layout core.
   - Example: `chat_community -> channel_hub`, user-facing `Room Network`.

3. Pick variant.
   - "Which version of this recipe fits your use case?"
   - Variant controls layout/component positioning and use-case posture.
   - Example: Public Community vs Private Club vs Friend Group.

4. Pick starter.
   - "What should the Verse launch with?"
   - Starter controls initial rooms/channels/suggestions/tasks.

5. Pick design defaults.
   - Accent, palette, surface, density, typography, navigation skin, member/account style.
   - Only controls allowed by the active recipe/variant should appear.

6. Review accumulated build.
   - The preview should show selected archetype, recipe, variant, mode, starter, design tokens, rooms/channels, suggested channels, first-run tasks, owner/member loops, and generated route/region summary.

The backend must support this for the whole creator system, not just Channel Hub.

## 3. Backend Deliverables

### 3.1 Introduce A Versioned Builder Catalog Contract

Update `listBuilderCatalog()` so `GET /verses/builder/catalog` returns a versioned catalog:

```js
{
  ok: true,
  catalog: {
    version: "2",
    updatedAt: "static-or-build-time-string",
    archetypes: [],
    styleProfiles: [],
    designOptions: {},
    defaultSurfaces: [],
    compatibility: {}
  }
}
```

Do not remove currently used fields unless the frontend has a compatibility path. Additive is preferred.

Each archetype should include:

```js
{
  key,
  label,
  userFacingName,
  shortDescription,
  longDescription,
  purpose,
  bestUse,
  audience,
  primaryJob,
  emotionalPosture,
  examples: [
    { title, description, suggestedName?, tags? }
  ],
  menu: {
    eyebrow,
    title,
    subtitle,
    badge,
    cardTone,
    recommendedFor,
    avoidIf
  },
  visual: {
    thumbnailKind,
    icon,
    accent,
    swatch,
    layoutSketch,
    previewCards
  },
  defaults: {
    styleProfile,
    surface,
    feedFamily,
    layoutPreset,
    navbarPreset,
    useDrawer,
    features
  },
  recipes: []
}
```

Each recipe should include:

```js
{
  key,
  label,
  userFacingName,
  shortDescription,
  longDescription,
  primaryJob,
  audience,
  productPromise,
  coreBehaviors,
  bestFor,
  notFor,
  examples,
  menu,
  visual,
  defaultMode,
  defaultVariant,
  defaultStarter,
  modes,
  variants,
  starters,
  designControls,
  designPresets,
  passGates,
  compatibility
}
```

Each variant should include:

```js
{
  key,
  label,
  userFacingName,
  shortDescription,
  longDescription,
  useCase,
  bestFor,
  notFor,
  audience,
  examples,
  ownerLoop,
  memberLoop,
  emptyStatePromise,
  populatedStatePromise,
  defaultMode,
  modes,
  defaultStarter,
  visibilityPosture,
  designDefaults,
  designPresets,
  suggestedCluster,
  channelHubAccount,
  menu,
  visual,
  previewBlueprint,
  compatibility
}
```

Each starter should include:

```js
{
  key,
  label,
  userFacingName,
  shortDescription,
  longDescription,
  bestFor,
  roomCount,
  channelCount,
  rooms,
  suggestedChannels,
  firstRunTasks,
  sampleContent,
  menu,
  visual,
  compatibility
}
```

### 3.2 Move User-Facing Copy Out Of React

Add the current Channel Hub variant guide copy into backend catalog data.

The frontend should not need a `VARIANT_GUIDE` object for:

- `public_community`
- `private_club`
- `creator_fan_hub`
- `friend_group`
- `study_project_group`

Move equivalent copy into `diversityCatalog.cjs` or a small adjacent builder metadata module if the catalog file gets too large.

Minimum Channel Hub variant copy:

- use case
- best for
- not for
- example
- owner loop
- member loop
- empty/new Verse loop
- populated Verse loop
- suggested channels explanation
- visual identity explanation

This copy must be clear and user-facing. Avoid internal phrases like "region policy", "compiled payload", "route shape", or "manifest" in menu copy. Those can exist in debug/dev fields, not the user-facing copy.

### 3.3 Add Backend-Owned Visual Blueprint Data

The backend should not produce images, but it should produce a structured visual blueprint that the frontend can render consistently.

For each archetype/recipe/variant/starter, return a `visual` or `previewBlueprint` object. Example:

```js
visual: {
  thumbnailKind: "chat_rooms",
  icon: "messages-square",
  accent: "#3DD1B3",
  swatch: {
    primary: "#3DD1B3",
    surface: "#0c0d11",
    rail: "#13141a"
  },
  layoutSketch: {
    kind: "chat_hub",
    regions: [
      { id: "topbar", label: "Identity", role: "verse identity", weight: "thin" },
      { id: "rail", label: "Rooms", role: "room navigation", weight: "narrow" },
      { id: "left", label: "Channels", role: "channel navigation", weight: "medium" },
      { id: "center", label: "Conversation", role: "primary stage", weight: "wide" },
      { id: "right", label: "Members", role: "member presence", weight: "medium" }
    ]
  },
  previewCards: [
    { title: "Rooms", body: "Welcome, Community, Media" },
    { title: "Channels", body: "#start-here, #general, #drops" },
    { title: "Members", body: "Owner, mods, online members" }
  ]
}
```

This is how the frontend will draw visual cards without knowing each recipe by hand.

### 3.4 Add Design Options And Design Presets To Catalog

Expose design choices from the backend in user-facing form.

Current compiler design controls are useful but not menu-ready. The catalog should include normalized design options:

```js
designOptions: {
  palettes: [
    {
      key,
      label,
      description,
      accent,
      accentSoft,
      bgBase,
      bgRail,
      bgStage,
      textBase,
      bestFor
    }
  ],
  surfaces: [],
  densities: [],
  typography: [],
  navigationSkins: [],
  memberRailStyles: [],
  accountStyles: []
}
```

Also add recipe/variant-scoped `designPresets`:

```js
designPresets: [
  {
    key,
    label,
    description,
    designProfile,
    previewTokens,
    bestFor
  }
]
```

Pass mark: the frontend can render a design step using only catalog data and the active recipe's `allowedDesignControls`.

### 3.5 Upgrade Compile Preview Into A Progress Build Contract

`POST /verses/builder/compile-preview` currently returns a useful summary, but it is not a complete progress-build object.

Add a `progressBuild` object that the frontend can render at every step:

```js
{
  ok: true,
  resolved,
  warnings,
  errors,
  progressBuild: {
    currentStep,
    completedSteps: ["identity", "archetype", "recipe", "variant"],
    nextStep,
    selections: {
      archetype: {},
      recipe: {},
      variant: {},
      mode: {},
      starter: {},
      design: {}
    },
    generated: {
      name,
      slug,
      privacy,
      defaultSurface,
      roomCount,
      channelCount,
      rooms,
      channels,
      suggestedChannels,
      firstRunTasks,
      routeSummary,
      regionSummary,
      featureSummary,
      accountStyle,
      capabilities
    },
    visual: {
      layoutSketch,
      previewCards,
      designTokens,
      swatches
    },
    userExplanation: {
      headline,
      summary,
      whatYouAreMaking,
      ownerExperience,
      memberExperience,
      launchState,
      afterPublish
    },
    debug: {
      manifestVersion,
      templateKey,
      routeKeys,
      warnings
    }
  }
}
```

The frontend should not have to inspect raw `payloadPreview.manifest` to explain the build. Keep `payloadPreview` for debug, but make `progressBuild` the public UI contract.

### 3.6 Keep Compiler Logic And Catalog Logic In Sync

The catalog must not advertise choices that the compiler rejects.

Required invariant:

For every catalog recipe variant:

```text
compileVersePayload -> validateCompiledPayload must pass
```

For every advertised starter:

```text
resolveRecipeSelection({ starter }) must resolve to that starter when compatible
```

For every advertised design preset:

```text
compile preview with designProfile preset must pass validation and produce designTokens
```

### 3.7 Support Future Recipes Without Frontend Edits

The backend does not need to implement three recipes for every archetype in this pass, but it must make the contract ready.

Add placeholder-safe metadata fields for recipes even when an archetype has no recipes yet:

```js
hasRecipes: false,
recipes: [],
recipeRoadmap: {
  plannedCount: 3,
  planned: []
}
```

For archetypes without recipes, the catalog should still include enough archetype metadata for a menu card:

- clear title
- description
- examples
- visual blueprint
- default generated behavior

This lets the frontend show a production-grade archetype menu today and gracefully show "recipes coming later" without looking broken.

## 4. Backend API Requirements

### 4.1 `GET /verses/builder/catalog`

Must be:

- authenticated, as today
- read-only
- no DB writes
- deterministic
- versioned
- safe to cache

Response must include:

- full archetype menu
- full recipe menu
- variant menu
- starter menu
- design options
- design presets
- visual blueprints
- compatibility/defaulting data

Pass mark:

The frontend can render the full creator menu without local hardcoded recipe/variant copy.

### 4.2 `POST /verses/builder/compile-preview`

Must be:

- authenticated, as today
- rate-limited, as today or stricter
- no DB writes
- accepts partial builder configs
- resolves missing compatible defaults
- returns compile/validation errors as data, not 500, unless unexpected

Response must include:

- `resolved`
- `warnings`
- `summary`
- `progressBuild`
- `payloadPreview` debug object

Pass mark:

The frontend can render the "Verse being built alongside the steps" from `progressBuild` without walking the manifest manually.

### 4.3 Optional But Recommended: Step-Aware Preview Input

Add optional request metadata:

```js
{
  currentStep: "variant",
  template_key,
  builder_config
}
```

Use it to return:

- completed steps
- missing required choices
- next recommended step
- step-specific warnings

Do not make this required for compile.

## 5. Data Modeling Direction

You may keep all definitions in `diversityCatalog.cjs` if the diff remains readable, but this may become too large.

Preferred structure if you split:

```text
backend-logic/verseArch/templateCompiler/
  diversityCatalog.cjs
  builderCatalog.cjs
  builderPresentationCatalog.cjs
  builderPreview.cjs
```

Suggested responsibilities:

- `diversityCatalog.cjs`: compiler truth: archetypes, recipes, modes, variants, starters
- `builderPresentationCatalog.cjs`: user-facing menu copy and visual blueprints
- `builderCatalog.cjs`: merges compiler truth + presentation metadata into API catalog
- `builderPreview.cjs`: turns compile output into progressBuild

Do not duplicate resolver logic in multiple places. `resolveRecipeSelection` should remain the canonical defaulting/compatibility function or be moved cleanly.

## 6. Required Tests

Add or update backend tests so this cannot regress.

### 6.1 Catalog Completeness Test

New test suggestion:

```bash
node backend-logic/tests/builderCatalogContract.mjs
```

Must assert:

- catalog has `version`
- every archetype has user-facing copy
- every archetype has visual metadata
- every recipe has user-facing copy, visual metadata, modes, variants, starters
- every variant has useCase, bestFor, example, ownerLoop, memberLoop, visual/previewBlueprint
- every starter has room/channel counts and visual/preview fields
- designOptions exist and include palettes, densities, typography, navigation skins
- no user-facing label is empty or raw snake_case

### 6.2 Compile Preview Progress Test

New test suggestion:

```bash
node backend-logic/tests/builderCompilePreviewContract.mjs
```

Must assert:

- preview accepts minimal config
- preview accepts full Channel Hub config
- preview returns `progressBuild`
- progressBuild includes selections, generated rooms/channels, visual, userExplanation
- incompatible variant/mode returns warning and resolved compatible mode
- invalid config returns `ok:false` with errors, not thrown exception

### 6.3 Catalog/Compiler Consistency Test

Extend or create:

```bash
node backend-logic/tests/builderCatalogCompilerConsistency.mjs
```

For every catalog recipe variant/starter combination that is advertised as selectable:

- compile passes
- validate passes
- preview returns `ok:true`
- generated summary matches catalog counts/defaults

### 6.4 Existing Tests Must Still Pass

Run:

```bash
node backend-logic/tests/channelHubVariantValidation.mjs
node backend-logic/tests/channelHubPhase3Contracts.mjs
node backend-logic/tests/channelHubAccountManifest.mjs
```

If any fail, fix them or clearly document why the contract changed.

## 7. Pass Marks

Backend pass is accepted only when:

1. `GET /verses/builder/catalog` is rich enough to power a production-grade menu.
2. User-facing copy for Channel Hub variants is no longer hardcoded only in React.
3. Every archetype has menu-ready metadata, even if recipes are not implemented yet.
4. Every current Channel Hub variant has:
   - use case
   - best for
   - example
   - owner loop
   - member loop
   - visual blueprint
   - design defaults
   - starter compatibility
5. `POST /verses/builder/compile-preview` returns `progressBuild`.
6. `progressBuild` contains enough data for the frontend to render an accumulated build preview at every step.
7. Tests cover catalog completeness, preview contract, and catalog/compiler consistency.
8. A detailed report is written under `docs/reports/`.

## 8. Non-Goals For Backend Pass

Do not do the frontend production-grade redesign in this pass.

Avoid:

- large React layout rewrites
- CSS polish
- Playwright visual tests for the final UI
- changing deployed database schema unless strictly required
- changing existing create-verse request/response contract destructively
- making new recipes fully product-grade unless needed to prove the catalog contract

Additive backend contracts are the priority.

## 9. Expected Backend Completion Report

Write:

```text
docs/reports/verse-creator-production-grade-backend-pass-YYYY-MM-DD.md
```

The report must include:

- files changed
- exact catalog contract added
- exact preview contract added
- examples of `GET /verses/builder/catalog` shape
- examples of `POST /verses/builder/compile-preview` shape
- list of all archetypes and whether they have recipes
- list of all Channel Hub variants and their user-facing metadata
- tests run and pass/fail output
- anything intentionally deferred to frontend
- any backend risks or compatibility notes

The frontend pass will not begin until this report exists.

## 10. Guidance For Frontend Agent After This Pass

Frontend should consume backend output in this order:

1. Catalog menu for archetype cards.
2. Catalog recipe cards.
3. Catalog variant cards.
4. Catalog starter cards.
5. Catalog design options/presets.
6. Compile preview `progressBuild` for the side-by-side accumulated build.

Frontend should remove hardcoded Channel Hub guide copy once backend provides it.

Frontend should keep generic fallback rendering for future recipes by using:

- `menu`
- `visual`
- `previewBlueprint`
- `progressBuild.userExplanation`
- `progressBuild.generated`

The frontend should not need to know that `channel_hub` has five variants by hardcoded key. It should render whatever the backend catalog says exists.
