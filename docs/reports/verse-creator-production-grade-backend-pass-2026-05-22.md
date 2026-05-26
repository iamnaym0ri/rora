# Verse Creator Production-Grade Backend Pass — Completion Report

**Date:** 2026-05-22
**Pass owner:** backend agent
**Source brief:** `docs/reports/verse-creator-production-grade-backend-pass-brief-2026-05-22.md`

## 0. Summary

The backend now serves a versioned, presentation-rich Builder Catalog and a
public `progressBuild` contract from the compile preview endpoint. All
user-facing Channel Hub variant copy has moved out of React into backend
data. Every archetype — even archetypes that don't have recipes yet — ships
menu-ready metadata and a roadmap entry so the frontend can render a
production-grade archetype menu without React conditionals.

Every existing Channel Hub test suite still passes. Three new test suites
(`builderCatalogContract`, `builderCompilePreviewContract`,
`builderCatalogCompilerConsistency`) guard the contracts against future
drift.

## 1. Files Changed

### New backend modules

- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
  — pure data: user-facing archetype / recipe / variant / starter / design
  copy + visual blueprints. The single source of menu copy.
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
  — merges compiler truth (`diversityCatalog.cjs`) with presentation
  metadata into the versioned v2 catalog. Exports `listBuilderCatalog()`.
- `backend-logic/verseArch/templateCompiler/builderPreview.cjs`
  — turns a compiled+validated payload into the public `progressBuild`
  object. Exports `buildProgressBuild()` + `STEP_ORDER`.

### Updated backend modules

- `backend-logic/verseArch/templateCompiler/index.cjs`
  — façade now serves the v2 `listBuilderCatalog` from `builderCatalog.cjs`
  and re-exports `buildProgressBuild`.
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
  — exports `DESIGN_TOKEN_TABLES` (read-only handle to the existing token
  tables) + `listDesignPresets` so the catalog merger can surface tokens
  alongside user-facing copy. No compiler behavior changed.
- `backend-logic/verseArch/verseService.js`
  — `previewBuilderCompile` now accepts an optional `currentStep` body
  field, calls `buildProgressBuild`, and adds `progressBuild` to its
  response alongside the existing `summary` and `payloadPreview`.

### New tests

- `backend-logic/tests/builderCatalogContract.mjs` — 472 assertions.
- `backend-logic/tests/builderCompilePreviewContract.mjs` — 56 assertions.
- `backend-logic/tests/builderCatalogCompilerConsistency.mjs` — 99 assertions.

### Unchanged but verified

- `backend-logic/tests/channelHubVariantValidation.mjs` — still 56/56.
- `backend-logic/tests/channelHubPhase3Contracts.mjs` — still 51/51.
- `backend-logic/tests/channelHubAccountManifest.mjs` — still 10/10.
- `backend-logic/tests/channelHubRuntimeContract.mjs` — still 7/7.
- `backend-logic/tests/channelHubPhase2Contracts.mjs` — still 16/16.

## 2. Exact Catalog Contract (`GET /verses/builder/catalog`)

The response is `{ ok: true, catalog: <v2-catalog> }`. The v2 catalog:

```js
{
  version: "2",
  updatedAt: "<ISO timestamp>",
  archetypes: [
    {
      key, label, userFacingName, shortDescription, longDescription,
      purpose, bestUse, audience, primaryJob, emotionalPosture,
      examples: [{ title, description, suggestedName?, tags? }],
      menu:   { eyebrow, title, subtitle, badge, cardTone,
                recommendedFor, avoidIf },
      visual: { thumbnailKind, icon, accent, swatch, layoutSketch,
                previewCards },
      defaults: { styleProfile, surface, feedFamily, layoutPreset,
                  navbarPreset, useDrawer, features },
      hasRecipes,
      recipes: [...],
      recipeRoadmap: { plannedCount, planned: [...] },
    }
  ],
  styleProfiles: [{ key, label }],
  designOptions: {
    palettes:         [{ key, label, description, accent, accentSoft, accentStrong, bestFor }],
    surfaces:         [{ key, label, description, bgBase, bgRail, bgStage, bgElevated, textBase, bestFor }],
    densities:        [{ key, label, description, densityRow, densityRowTouch, bestFor }],
    typography:       [{ key, label, description, fontDisplay, fontBody, bestFor }],
    railStyles:       [{ key, label, description, railBorder, railShadow, bestFor }],
    channelRowStyles: [{ key, label, description, channelRowRadius, channelRowPad, bestFor }],
    memberRailStyles: [{ key, label, description, memberRailLayout, memberRowGap, bestFor }],
    navigationSkins:  [{ key, label, description, bestFor }],
    accountStyles:    [{ key, label, description, bestFor }],
  },
  designPresets: [{ key, label, description, designProfile, previewTokens, bestFor }],
  defaultSurfaces: [...],
  compatibility: {
    "<archetype.recipe>": {
      defaultVariant, defaultStarter, defaultMode,
      variantModes:   { <variantKey>: [<modeKey>, ...] },
      variantStarter: { <variantKey>: <starterKey> },
    },
  },
}
```

Each recipe inside an archetype:

```js
{
  key, label, userFacingName, shortDescription, longDescription,
  primaryJob, audience, productPromise,
  coreBehaviors: [...],
  bestFor, notFor,
  examples: [...],
  menu, visual,
  defaultMode, defaultVariant, defaultStarter,
  modes:    [{ key, label, userFacingName, densityDefault, navigationSkin, maxStarterChannels }],
  variants: [...],
  starters: [...],
  designControls: { <controlKey>: { kind: "enum"|"hex"|"url", allowed?: [...] } },
  designPresets:  [...],
  passGates,
  compatibility: { variantModes, variantStarter },
}
```

Each variant:

```js
{
  key, label, userFacingName, shortDescription, longDescription,
  useCase, bestFor, notFor, audience,
  examples: [{ title, description, suggestedName }],
  ownerLoop, memberLoop,
  emptyStatePromise, populatedStatePromise,
  suggestedChannelsExplanation, visualIdentityExplanation,
  defaultMode, modes: [...], defaultStarter,
  visibilityPosture,
  designDefaults, designPresets, suggestedCluster, channelHubAccount,
  menu, visual, previewBlueprint,
  compatibility: { modes, starters },
}
```

Each starter:

```js
{
  key, label, userFacingName, shortDescription, longDescription, bestFor,
  roomCount, channelCount,
  rooms: [{ slug, name, isPrivate, topic, channelCount,
            channels: [{ slug, name, kind, writePolicy }] }],
  suggestedChannels: [{ slug, kind, reason }],
  firstRunTasks, sampleContent,
  menu, visual, previewBlueprint,
  compatibility: { variants: [...] },
}
```

## 3. Exact Preview Contract (`POST /verses/builder/compile-preview`)

The endpoint accepts the same body it always did, plus a new optional
`currentStep`:

```js
{
  template_key:  "aesthetic_club",
  builder_config: { ... },
  currentStep?: "identity"|"archetype"|"recipe"|"variant"|"mode"|"starter"|"design"|"review",
}
```

Successful response now adds `progressBuild` alongside the existing
`summary` (kept for backwards compat) and `payloadPreview` (debug):

```js
{
  ok: true,
  resolved,
  warnings,
  summary,                 // unchanged, backwards-compatible
  progressBuild: {
    currentStep,           // echo of input
    completedSteps: ["identity","archetype","recipe","variant","mode","starter","design"?],
    nextStep,
    selections: {
      archetype: { key, userFacingName, shortDescription, visual },
      recipe:    { key, userFacingName, shortDescription, visual },
      variant:   { key, userFacingName, shortDescription, useCase, ownerLoop, memberLoop, visual },
      mode:      { key, label, densityDefault, navigationSkin, maxStarterChannels },
      starter:   { key, userFacingName, shortDescription, bestFor, visual },
      design:    { profile, tokens },
    },
    generated: {
      name, slug, privacy,
      defaultSurface, navigationModel, regionPolicyShape, visibilityPosture,
      roomCount, channelCount,
      rooms:    [{ slug, name, isPrivate, topic, channels }],
      channels: [{ room, slug, name, kind, writePolicy }],
      suggestedChannels, firstRunTasks,
      routeSummary:   { <route>: { regionCount } },
      regionSummary:  { <route>: [regionId, ...] },
      featureSummary: { <route>: [{ type, region }, ...] },
      accountStyle, capabilities,
    },
    visual: {
      layoutSketch, previewCards, designTokens, swatches, starterRooms,
    },
    userExplanation: {
      headline, summary, whatYouAreMaking,
      ownerExperience, memberExperience,
      launchState, afterPublish, starterExplanation,
    },
    debug: {
      manifestVersion, templateKey, routeKeys, warnings,
    },
  },
  payloadPreview: { manifest, routes, chatRooms },
  traceId,
}
```

A failed compile or validate returns `{ ok: false, stage, errors, warnings, resolved, traceId }`
exactly as before (no `progressBuild` on the failure path — the contract is
opt-out for unstable preview data).

## 4. Example: `GET /verses/builder/catalog` shape

```js
{
  ok: true,
  catalog: {
    version: "2",
    updatedAt: "2026-05-22T18:58:00.000Z",
    archetypes: [
      {
        key: "chat_community",
        label: "Chat Community",
        userFacingName: "Chat Community",
        shortDescription: "A room-and-channel community where conversation is the main event.",
        longDescription: "Chat Communities are built around live conversation...",
        bestUse: "Communities, crews, server-like member spaces.",
        primaryJob: "Be a place where people gather and talk, not just browse.",
        audience: "Communities, fan groups, friend crews, private clubs, study/project teams.",
        emotionalPosture: "Active, social, room-aware.",
        examples: [
          { title: "Creator community", description: "Owner posts in #announcements while members chat in #general and react to #drops." },
          { title: "Private design club", description: "Invite-only club with a member lounge and a private staff room." },
          { title: "Study group",       description: "Resources, questions, and quiet planning across a few focused channels." },
        ],
        menu: {
          eyebrow: "Live",
          title: "Chat Community",
          subtitle: "Rooms, channels, conversation",
          badge: "Conversation",
          cardTone: "electric",
          recommendedFor: "You want members to gather and talk in named rooms.",
          avoidIf: "You want a public feed or a quiet reading space.",
        },
        visual: {
          thumbnailKind: "chat_rooms",
          icon: "messages-square",
          accent: "#3DD1B3",
          swatch: { primary: "#3DD1B3", surface: "#0c0d11", rail: "#13141a" },
          layoutSketch: {
            kind: "four_region_chat",
            regions: [
              { id: "topbar", label: "Identity",     role: "verse identity",     weight: "thin" },
              { id: "rail",   label: "Rooms",        role: "room navigation",    weight: "narrow" },
              { id: "left",   label: "Channels",     role: "channel navigation", weight: "medium" },
              { id: "center", label: "Conversation", role: "primary stage",      weight: "wide" },
              { id: "right",  label: "Members",      role: "member presence",    weight: "medium" },
            ],
          },
          previewCards: [
            { title: "Rooms",    body: "Welcome, Community, Media" },
            { title: "Channels", body: "#start-here, #general, #drops" },
            { title: "Members",  body: "Owner, mods, online members" },
          ],
        },
        defaults: { styleProfile: "dense_command", surface: "messages", feedFamily: "text_image", layoutPreset: "three_region", navbarPreset: "control", useDrawer: true, features: { boards: false, chat_room: true, discovery_rail: false, gathering: false } },
        hasRecipes: true,
        recipes: [
          {
            key: "channel_hub",
            userFacingName: "Room Network",
            shortDescription: "A room-and-channel core where members move between rooms and follow channels for live conversation.",
            // …longDescription, primaryJob, productPromise, coreBehaviors,
            //   bestFor, notFor, examples, menu, visual,
            //   modes (3), variants (5), starters (3),
            //   designControls, designPresets (8),
            //   defaultMode "large", defaultVariant "public_community",
            //   defaultStarter "topic_network"
          }
        ],
        recipeRoadmap: { plannedCount: 0, planned: [] },
      },
      // … five other archetypes, each with `hasRecipes: false`,
      //   menu-ready metadata, and a `recipeRoadmap` of planned recipes
    ],
    designOptions: { palettes: 7, surfaces: 6, densities: 3, typography: 4, railStyles: 3, channelRowStyles: 3, memberRailStyles: 3, navigationSkins: 5, accountStyles: 5 },
    designPresets: 8,
    defaultSurfaces: ["feed","messages","profile","settings","board"],
    compatibility: { "chat_community.channel_hub": { defaultVariant: "public_community", defaultStarter: "topic_network", defaultMode: "large", variantModes: {...}, variantStarter: {...} } },
  },
}
```

(Numbers in `designOptions:` are illustrative counts; the response carries
full objects for each entry.)

## 5. Example: `POST /verses/builder/compile-preview` shape

Request:

```js
{
  template_key: "aesthetic_club",
  builder_config: {
    archetype: "chat_community",
    recipe: "channel_hub",
    variant: "creator_fan_hub",
    mode: "large",
    recipeStarter: "topic_network",
    name: "Studio Hub",
    slug: "studio-hub",
    designProfile: { palette: "ember", surface: "midnight", density: "compact" },
  },
  currentStep: "variant",
}
```

Response (excerpt):

```js
{
  ok: true,
  resolved: { archetype: "chat_community", recipe: "channel_hub", mode: "large", variant: "creator_fan_hub", starter: "topic_network" },
  warnings: [],
  summary: { /* legacy fields kept for backwards compat */ },
  progressBuild: {
    currentStep: "variant",
    completedSteps: ["identity","archetype","recipe","variant","mode","starter","design"],
    nextStep: "mode",
    selections: {
      archetype: { key: "chat_community", userFacingName: "Chat Community", ... },
      recipe:    { key: "channel_hub", userFacingName: "Room Network", ... },
      variant:   { key: "creator_fan_hub", userFacingName: "Creator / Fan Hub", useCase: "Creator-led community with audience channels.", ownerLoop: "Broadcast updates...", memberLoop: "Follow creator updates...", ... },
      mode:      { key: "large", label: "Room Network", densityDefault: "compact", navigationSkin: "rails-dense", maxStarterChannels: 30 },
      starter:   { key: "topic_network", userFacingName: "Topic Network", ... },
      design:    { profile: { palette: "ember", surface: "midnight", density: "compact", ... }, tokens: { accent: "#FF5E7E", bgBase: "#080911", ... } },
    },
    generated: {
      name: "Studio Hub", slug: "studio-hub", privacy: "invite_only",
      defaultSurface: "messages", navigationModel: "channel-pills",
      regionPolicyShape: "four_region_chat", visibilityPosture: "public",
      roomCount: 3, channelCount: 7,
      rooms: [...], channels: [...],
      suggestedChannels: [{ slug: "announcements-extra", kind: "announcements", reason: "Drop a second announcement channel for big news." }, ...],
      firstRunTasks: [...],
      routeSummary:   { messages: { regionCount: 4 }, feed: { regionCount: 3 }, ... },
      regionSummary:  { messages: ["topbar","tabs","center","right"], ... },
      featureSummary: { messages: [{ type: "verseStrip", region: "topbar" }, ...], ... },
      accountStyle: "creator_card", capabilities: { boards: false, chatRoom: true, ... },
    },
    visual: {
      layoutSketch: { kind: "four_region_chat", regions: [...] },
      previewCards: [...],
      designTokens: { accent: "#FF5E7E", accentSoft: "...", bgBase: "#080911", ... },
      swatches:     { accent: "#FF5E7E", bgBase: "#080911", bgRail: "#0e1019", textBase: "#ecedf3" },
      starterRooms: [{ slug: "welcome", glyph: "W", accent: "#7c5cff", channels: [...] }, ...],
    },
    userExplanation: {
      headline: "Creator / Fan Hub — Room Network",
      summary: "Creator-led community with audience channels.",
      whatYouAreMaking: "A Creator/Fan Hub is built around a single creator and the audience...",
      ownerExperience: "Broadcast updates, collect feedback, highlight fan submissions...",
      memberExperience: "Follow creator updates, react to drops, share fan work...",
      launchState: "The hub launches with announcements, a general chat, and a drops channel... Launches with 3 rooms and 7 channels.",
      afterPublish: "Fans react to drops, leave feedback, and share fan-art while the creator posts updates...",
      starterExplanation: "The default community starter. Members land in #start-here, read rules and announcements...",
    },
    debug: { manifestVersion: "1", templateKey: "aesthetic_club", routeKeys: ["feed","messages","profile","settings"], warnings: [] },
  },
  payloadPreview: { manifest, routes, chatRooms },
  traceId,
}
```

## 6. Archetype Inventory

| Key | userFacingName | hasRecipes | Recipes | Notes |
|---|---|---|---|---|
| `hybrid_club` | Mixed Club | false | 0 | roadmap: Living Room (planned) |
| `media_social` | Media Community | false | 0 | roadmap: Discovery Loop (planned) |
| `boards_collections` | Collection Verse | false | 0 | roadmap: Reference Library (planned) |
| `chat_community` | Chat Community | **true** | 1 (`channel_hub`) | five variants, three starters, eight design presets |
| `editorial_journal` | Editorial Verse | false | 0 | roadmap: Reader (planned) |
| `gallery_showcase` | Gallery Verse | false | 0 | roadmap: Showcase Wall (planned) |

Every archetype carries: `userFacingName`, `shortDescription`,
`longDescription`, `bestUse`, `audience`, `primaryJob`,
`emotionalPosture`, `examples[]`, `menu{}`, `visual{}` (including
`layoutSketch` + `previewCards`), `defaults{}`, and `recipeRoadmap{}`.

## 7. Channel Hub Variant Inventory

| Variant key | userFacingName | useCase (one-liner) | Default mode | Default starter | Design palette/surface |
|---|---|---|---|---|---|
| `public_community` | Public Community | Open community for a public audience. | `large` | `topic_network` | rora_teal / midnight |
| `private_club` | Private Club | Gated club where membership and access matter. | `medium` | `staff_and_stage` | violet / dawn |
| `creator_fan_hub` | Creator / Fan Hub | Creator-led community with audience channels. | `large` | `topic_network` | ember / midnight |
| `friend_group` | Friend Group | Small private hangout with minimal ceremony. | `small` | `cozy_crew` | ocean / dim |
| `study_project_group` | Study / Project Group | Focused work or learning group. | `medium` | `staff_and_stage` | mono / slate |

Every variant carries the full user-facing field set required by the brief
(§3.2 minimum copy):

- `useCase`
- `bestFor`, `notFor`
- `audience`
- `examples[]` (with `title`, `description`, `suggestedName`)
- `ownerLoop`, `memberLoop`
- `emptyStatePromise`, `populatedStatePromise`
- `suggestedChannelsExplanation`
- `visualIdentityExplanation`
- `menu{}` (with `recommendedFor` + `avoidIf`)
- `visual{}` and `previewBlueprint{}` (layout sketch + preview cards)
- `designDefaults{}`, `channelHubAccount{}` (passes through from compiler)

The old React-side `VARIANT_GUIDE` and `RECIPE_GUIDE` objects in
`rora-frontend/src/pages/VerseCreatorFlow.jsx` are now functionally
redundant. The frontend pass should consume catalog fields directly and
delete those hardcoded blocks; this report does not touch the frontend.

## 8. Test Output

All six suites run independently and pass cleanly:

```
── channelHubVariantValidation ──
Channel Hub variant validation — 56/56 passed
── channelHubPhase3Contracts ──
Channel Hub Phase 3 design/mode/variant contract — 51/51 passed
── channelHubAccountManifest ──
10 passed, 0 failed
── builderCatalogContract ──
Builder Catalog contract — 472/472 passed
── builderCompilePreviewContract ──
Builder Compile Preview contract — 56/56 passed
── builderCatalogCompilerConsistency ──
Builder Catalog / Compiler consistency — 99/99 passed
```

Additional unaffected suites verified: `channelHubRuntimeContract` (7/7),
`channelHubPhase2Contracts` (16/16).

## 9. Pass-Marks Checklist

Mapping back to brief §7:

1. **`GET /verses/builder/catalog` is rich enough to power a production-grade menu.** ✅
   v2 catalog ships full menu/visual/copy metadata for every archetype,
   recipe, variant, starter, design option, and design preset.
2. **User-facing copy for Channel Hub variants is no longer hardcoded only in React.** ✅
   Full variant copy lives in `builderPresentationCatalog.cjs` and surfaces
   through both the catalog and the progressBuild contract.
3. **Every archetype has menu-ready metadata, even if recipes are not implemented yet.** ✅
   Six archetypes; five carry `hasRecipes: false` and a `recipeRoadmap` while
   still shipping menu copy + visual blueprint.
4. **Every Channel Hub variant has the required fields.** ✅
   See §7 above.
5. **`POST /verses/builder/compile-preview` returns `progressBuild`.** ✅
6. **`progressBuild` contains enough data for the frontend to render an accumulated build preview at every step.** ✅
   `selections`, `generated`, `visual`, `userExplanation`, and `debug` all
   carry their required fields.
7. **Tests cover catalog completeness, preview contract, and catalog/compiler consistency.** ✅
   Three new suites, 627 assertions total.
8. **A detailed report is written under `docs/reports/`.** ✅ (this file)

## 10. Deferred to Frontend Pass

- Removing the hardcoded `RECIPE_GUIDE` and `VARIANT_GUIDE` objects in
  `rora-frontend/src/pages/VerseCreatorFlow.jsx` and reading from the v2
  catalog instead.
- Rendering the new archetype menu (with `menu.recommendedFor` and
  `menu.avoidIf` chips, `visual.layoutSketch`, `visual.previewCards`).
- Rendering the design step from `designOptions` + the active recipe's
  `designControls` allow-list, without hardcoding palette/surface menus.
- Rendering the live "Verse being built" side panel from
  `progressBuild.visual` + `progressBuild.userExplanation` +
  `progressBuild.generated`.
- Showing "recipes coming later" cards for archetypes with
  `hasRecipes: false`, using `recipeRoadmap.planned[]`.

## 11. Backwards Compatibility Notes

- `GET /verses/builder/catalog` now returns a catalog with `version: "2"`
  and additional fields. **Existing fields are preserved**:
  - Each archetype still carries `key`, `label`, `defaultSurface`,
    `defaultStyleProfile`, `defaultFeedFamily`, `defaultLayoutPreset`,
    `defaultNavbarPreset`, `defaultUseDrawer`, `defaultFeatures`, and
    `hasRecipes`.
  - Each archetype still carries a `recipes: []` array (with the same
    `key` / `label` / `userFacingName` / `defaultMode` / `defaultVariant`
    / `defaultStarter` / `modes` / `variants` / `starters` /
    `designDefaults` / `suggestedCluster` / `channelHubAccount` /
    `allowedDesignControls` / `regionPolicy` fields). The new
    `userFacingName`, `shortDescription`, `menu`, `visual`,
    `designControls`, `designPresets`, `compatibility`, etc. are additive.
  - Existing `channelHubVariantValidation.mjs` continues to pass against
    the new shape unchanged.
- `POST /verses/builder/compile-preview` keeps `summary` and
  `payloadPreview` exactly as before; `progressBuild` is additive.
- The optional `currentStep` request field is ignored if not provided; no
  existing caller behavior changes.

## 12. Risks / Notes for Reviewers

- **`updatedAt` is computed at process boot.** It's stable for the life of a
  process, which is the right cache key for catalog responses (the catalog
  is pure data, only changes on redeploy). If you want a true content hash,
  it's a one-line swap to `crypto.createHash('sha1').update(JSON.stringify(catalog)).digest('hex')`.
- **Design tokens are exported via `DESIGN_TOKEN_TABLES` on `compiler.cjs`.**
  These objects are the live token tables, frozen at module load. The
  catalog merger only reads them; it never mutates. No new mutation paths
  were introduced.
- **`recipeRoadmap.planned[]` is presentation-only.** The compiler does not
  read it. Adding a planned recipe to the roadmap does not unlock anything
  — only adding the recipe to `diversityCatalog.cjs` does.
- **`progressBuild.generated.channels` is a flat list across rooms.** Each
  channel carries its `room` slug so the frontend can group as needed.
- **`progressBuild` is only emitted on success.** Failed compile/validate
  paths return the same `{ ok: false, stage, errors, warnings, resolved }`
  shape as before. If the frontend wants partial-preview rendering while
  errors are present, that can be added later — the field is currently
  conservative on purpose.
- **Frontend `VARIANT_GUIDE` / `RECIPE_GUIDE` are still in place.** They are
  no longer the source of truth, but removing them is part of the frontend
  pass per the brief (§0).

## 13. Where to look next

Follow-up files for the frontend agent:

- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
  — canonical user-facing copy. Editing copy in one place propagates to
  both the catalog and the preview's `userExplanation`.
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs` — merger;
  shape of the catalog API.
- `backend-logic/verseArch/templateCompiler/builderPreview.cjs` —
  `progressBuild` shape and helpers.
- `backend-logic/tests/builderCatalogContract.mjs` — the contract the
  frontend can read against to know what fields are guaranteed.
- `backend-logic/tests/builderCompilePreviewContract.mjs` — the same for
  the preview endpoint.
