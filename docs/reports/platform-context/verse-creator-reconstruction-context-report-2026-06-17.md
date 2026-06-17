# Verse Creator Reconstruction Context Report

**Date:** 2026-06-17  
**Mode:** Non-visual context gathering only  
**Requested output:** Claude design brief source material for rebuilding the Verse Creator / Verse Builder UI/UX  
**Screenshot status:** Deferred to requester. This report intentionally excludes browser screenshots and visual proof captures.

## 1. Scope

This is a source-and-contract audit for the current Verse Creator system. It does not redesign the UI and does not change runtime behavior. The goal is to give a future design agent enough accurate product, data, API, and handoff context to reconstruct the builder without breaking the working Verse creation pipeline.

Primary inspected areas:

- `docs/parkingLot.md`
- `docs/blueprint.md`
- `docs/designSpecs.html`
- Command Panel certification/refinement reports
- Self-Verse repair and Hybrid Club recipe construction reports
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `rora-frontend/src/verseBuilderCatalog.js`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/main/sections/VersesSection.jsx`
- `rora-frontend/src/index.css`
- `rora-frontend/src/main/main.css`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/templateCompiler/*`

## 2. Executive Context

The current Verse Creator is functional and wired to real backend contracts, but the UX is still shaped like a dense engineering form over a recipe compiler. It asks users to reason about archetypes, recipes, variants, scale modes, starters, surfaces, rooms, channels, design controls, support posture, and compile output before the product meaning of the Verse is clear.

The backend is much further along than the creator UI suggests. Hybrid Club recipes now compile into single-room soft-presence products:

- **Hearth**: mood + always-on prompt + presence/traces. No scheduler, no channels, no threads.
- **Open Hours**: cadence-driven ritual + countdown + response stream + archive/streak behavior. No free-chat room network.

The builder UI still frequently explains these recipes using Channel Hub language such as rooms, channels, public room networks, starter channels, and navigation surfaces. That is the central mismatch the design brief should correct.

The most important implementation constraint: the future UI should preserve the existing backend pipeline unless the task explicitly approves contract changes. The creator already calls the real catalog, compile-preview, and create endpoints. The redesign should use those contracts as product truth while improving hierarchy, copy, preview, and handoff.

## 3. Current Entry And Routing Map

### Entry

`rora-frontend/src/main/sections/VersesSection.jsx` imports and mounts `VerseCreatorFlow` when `creatorFlowOpen` is true. The creator is a modal-style overlay, not a standalone route or full app surface.

Observed mounts:

- Main import: `rora-frontend/src/main/sections/VersesSection.jsx`
- Modal instances appear in multiple branch render paths so the same flow can open from different Verses section states.

### Creator submit route

`VerseCreatorFlow.jsx` creates a Verse by posting:

```js
POST /verses/create
{
  template_key: "aesthetic_club",
  builder_config
}
```

The hard-coded template key is internal lineage for self-verses. It should not be exposed as a user-facing concept. The user-facing identity should be archetype + recipe + instance, with runtime routing by slug.

### Post-create navigation

After creation, the frontend currently navigates with:

```js
navigate(`/verse/${verseSlug}/${builderConfig.defaultSurface || "feed"}`, {
  state: { freshCreation: true }
});
```

This uses the local `builderConfig.defaultSurface`, not the response manifest/default surface.

For soft-presence recipes this is risky because the creator forces `defaultSurface` to `"messages"` in recipe-selection paths, while the compiler emits Hearth/Open Hours runtime routes as `feed`, `profile`, and `settings`. `verseNav.jsx` defines a `messages` route path; if the manifest has no `messages` route payload, `routeEl("messages")` can render a missing-route state instead of wildcard-redirecting to the compiled default. A redesigned creator should either use the create response/runtime default surface or route to `/verse/:slug` and let `verseNav` choose the manifest default.

### Fresh creation handoff

`verseNav.jsx` handles `location.state?.freshCreation` by opening an overlay of type `verseOwnerPanel`. The latest Command Panel reports certify a newer Command Panel as the owner control plane, including Setup. The design brief should treat post-create handoff as unresolved: the creator should hand off to Command Panel Setup / launch checklist, not the older owner panel mental model.

## 4. Backend Contracts The Redesign Should Preserve

### Catalog

Route:

```http
GET /verses/builder/catalog
```

Controller:

- `backend-logic/verseArch/verseController.js`
- `router.get("/builder/catalog", requireAuth, verseService.getBuilderCatalog)`

Service:

- `backend-logic/verseArch/verseService.js`
- `getBuilderCatalog` returns `templateCompiler.listBuilderCatalog()`

Catalog shape:

- `catalog.version`
- `catalog.archetypes`
- archetype recipes
- modes
- variants
- starters
- design controls
- design presets
- design options
- compatibility metadata

Important: the catalog is the right source for menu shape, but not all presentation fields are complete for Hearth/Open Hours variants and starters.

### Compile Preview

Route:

```http
POST /verses/builder/compile-preview
```

Controller:

- `router.post("/builder/compile-preview", requireAuth, rateLimit("vbp", 60, 30), verseService.previewBuilderCompile)`

Request:

```js
{
  template_key: "aesthetic_club",
  builder_config,
  currentStep
}
```

Response includes:

- `ok`
- `warnings`
- `resolved`
- `summary`
- `progressBuild`
- `payloadPreview`

The most useful frontend redesign fields are in `progressBuild`:

- `selections`
- `generated`
- `visual`
- `userExplanation`
- `debug`

`generated` includes default surface, room count, channel count, route summary, region summary, features, first-run tasks, capabilities, navigation model, and visibility posture.

`visual` includes layout sketch, preview cards, design tokens, swatches, and starter rooms.

`userExplanation` can support plain-English preview copy, but it is currently weakened for Hearth/Open Hours because variant/starter presentation entries are missing.

### Create

Route:

```http
POST /verses/create
```

Controller:

- `router.post("/create", requireAuth, verseService.createVerseInstance)`

Important service behavior:

- Validates auth, template key, builder config, and governance patch.
- Checks slug uniqueness.
- Runs moderation on identity fields.
- Resolves recipe identity.
- Compiles and validates payload.
- Creates the verse instance and recipe instance.
- Creates owner subaccount and membership.
- Seeds live primitives where applicable:
  - prompts
  - ambient state
  - owner trace
  - cadences
- Returns verse, recipe instance summary, and owner subaccount.

The redesigned UI should communicate that recipe selections create live product behavior, not just layout decoration.

### Admin Config / Later Changes

Route:

```http
PATCH /verses/:id/admin/config
```

Important behavior:

- Owner-only.
- `dryRun` supported.
- Merges `builder_config`.
- Classifies patch through control taxonomy.
- Recompiles and validates.
- Blocks recipe identity changes when an active recipe instance exists.

Design implication: the creator should clearly distinguish:

- safe-to-change-later design/config choices
- launch defaults that can be tuned later
- recipe identity choices that need a migration path rather than casual editing

## 5. Product Truth From Blueprint And Reports

### Hybrid Club contract

`docs/blueprint.md` defines Hybrid Club as soft social presence: a place you enter, not a feed you scroll.

Hybrid Club itself should not feel like a concrete layout. The recipes own the product contract.

### Hearth

Structural truth:

- One room.
- Always-on prompt.
- Ambient mood.
- Presence and traces.
- No scheduler.
- No channels.
- No threads.
- The unit is mood + prompt + presence, not message stream.

Runtime surfaces from blueprint:

- The Hearth lounge/default surface
- Members
- Archive / traces
- Settings / setup / support through shared control surfaces

Live implementation reports indicate Prompt Engine, mood/ambient, presence traces, drops, pins, support, moderation, setup, and analytics have been progressively brought online.

### Open Hours

Structural truth:

- One ritual room.
- Cadence-driven prompts.
- Countdown / live ritual lifecycle.
- Response stream.
- Archive.
- Streak / soft participation state.
- No free-chat network.

Runtime implementation reports indicate cadence, archive, streaks, featured responses, broadcast sampling, support truth, and setup/owner controls have been brought online, with scheduler/reminder nuances called out as deferred or lazy-callable in earlier phase reports.

### Command Panel

The latest Command Panel certification and refinement reports mark the Command Panel as green and visually refined. It now owns the role-aware control-plane concept for:

- Overview
- Recipe controls
- Analytics
- Support
- Members
- Moderation
- Design
- Setup
- Diagnostics

Design implication: the creator should not invent a new post-create admin destination. It should land the owner into the certified Command Panel, ideally focused on Setup and launch tasks.

## 6. Current Frontend Flow Map

The creator is a five-stage flow in `VerseCreatorFlow.jsx`.

### Stage 1: Identity

Title:

- "What is this place?"

Inputs:

- name
- slug
- tagline
- description

Validation:

- name length
- slug length
- slug availability via `GET /verses/resolve/:slug`

UX read:

- This is the clearest stage.
- "Place" is directionally right for Hybrid Club.
- It does not yet help the user understand the kind of lived behavior they are about to create.

### Stage 2: Archetype, style, visual setup, showcase

Title:

- "Pick the kind of Verse"

Inputs/controls:

- archetype
- style profile
- hero mode
- hero image URL
- palette
- accent color
- tone
- My Verse carousel headline/summary/search/library assets/stats

UX read:

- This stage is overloaded. It mixes product selection, visual language, hero asset sourcing, and carousel marketing copy before the user has picked a recipe.
- If the backend catalog loads, recipe-aware archetype data is used. If it fails, `verseBuilderCatalog.js` fallback copy still frames `hybrid_club` as a balanced feed/boards/chat product.
- The design brief should move recipe meaning earlier and reduce visual/detail inputs until the product shape is understood.

### Stage 3: Recipe / variant / mode / starter

Title:

- "Choose the recipe and variant"

Controls:

- Recipe
- Variant
- Owner loop
- Member loop
- Scale mode
- Starter structure
- "Build so far"
- "What will be generated"

UX read:

- This is where the system's strongest product truth should appear, but the current copy is still too internal.
- The UI uses terms like recipe, variant, mode, starter, and generated rooms/channels.
- For Hearth/Open Hours, variant presentation fields are mostly empty, so fallback copy says things like "Configure rooms, invite members, set rules..." and "Join the Verse, pick a channel..."
- Starter counts are often `0 rooms / 0 channels`, which is technically correct for soft-presence recipes but reads like an empty or broken builder unless translated into "single-room prompt/mood/cadence product."
- The selection code forces `defaultSurface` to `"messages"` after picking the default recipe or changing recipes, which conflicts with the compiled soft-presence default of `feed`.

### Stage 4: Privacy, design, support, structure

Title:

- "Who can enter, and where do people gather?"

Controls:

- privacy
- design presets
- visible design controls
- support posture cards
- legacy room controls only when not using recipe model

UX read:

- This stage mixes access policy, design, support guarantees, and structure explanation.
- The sentence "Recipe controls structure ... owns rooms, channels, navigation, and member surfaces" is wrong for Hearth/Open Hours.
- Only a subset of allowed design controls is currently shown. The frontend prefers palette, surface, density, navigation skin, account style, and typography; allowed recipe controls such as accent, empty state, and banner can be hidden from the current flow.
- Support copy is platform-contract-heavy and not shaped around owner decisions.

### Stage 5: Review / create

Title:

- "Review your domain"

Content:

- identity summary
- recipe/variant/mode/starter summary
- compile preview result
- warnings/errors
- generated world/support posture
- create button

UX read:

- The compile-preview integration is real and valuable.
- Review still exposes room/channel counts and default surface copy that can contradict soft-presence recipes.
- "Domain" is a colder concept than the product promise of Hearth/Open Hours.
- The final action creates successfully, but the post-create handoff should route to the compiled default surface and then open Command Panel Setup.

## 7. Current Component And Style Map

### Shell

Files:

- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `rora-frontend/src/index.css`

Classes:

- `.vc-root`
- `.vc-panel`
- `.vc-shell`
- `.vc-body`
- `.vc-main`
- `.vc-previewPanel`

Current behavior:

- Fixed modal overlay.
- Dark canvas.
- Max panel around desktop dialog dimensions.
- Main content + right preview panel.
- Preview panel hidden on small screens.

Design read:

- It is usable, but it feels older than the certified Command Panel. The current creator is a carded modal with pill controls, not a rich construction surface.
- A redesign can still preserve modal entry, but the actual builder should feel like a first-class product configurator rather than a settings sheet.

### Step header/footer

Classes:

- `.vc-header`
- `.vc-stepBadge`
- `.vc-progress`
- `.vc-footer`
- `.vc-back`
- `.vc-next`
- `.vc-createBtn`

Design read:

- Progress is mostly numeric and local to the modal.
- There is no strong semantic stepper that tells the user what decisions remain or what is locked in.
- Future design should present meaningful phases such as "Choose the room type", "Shape the ritual", "Set the invitation", "Preview launch", rather than only `Stage n of 5`.

### Form fields

Classes:

- `.vc-field`
- `.vc-input`
- `.vc-textarea`
- `.vc-label`
- `.vc-hint`
- `.vc-status`
- `.vc-error`

Design read:

- These primitives are functional and low risk.
- They can be reused or restyled, but the bigger UX problem is not field styling; it is sequencing and language.

### Selection cards and menus

Classes:

- `.vc-menuCard`
- `.vc-feedCard`
- `.vc-toneCard`
- `.vc-privacyCard`
- `.vc-productTruthCard`
- `.vc-designGrid`
- `.vc-confirmGrid`

Design read:

- The current flow relies heavily on repeated bordered cards with paragraphs.
- Cards often combine product education, configuration, and technical metadata.
- For the redesign, cards should do less explaining and more choosing. The long explanations should move into a live preview, "what this creates" panel, or progressive detail drawer.

### Pills / toggles

Classes:

- `.vc-pill`
- `.vc-switch`
- `.vc-toggle`

Design read:

- Pills work for small enumerations, but the builder overuses them for conceptually heavy choices.
- For recipe/variant/starter decisions, larger outcome cards or comparison rows would be clearer.

### Preview panel

Classes:

- `.vc-previewPanel`
- `.vc-previewBuild`
- `.vc-previewRegion`
- `.vc-previewColumns`
- `.vc-previewCard`
- `.vc-previewHero`

Data sources:

- `activeProgress.visual.layoutSketch`
- `activeProgress.visual.previewCards`
- `activeProgress.generated.suggestedChannels`
- `activeProgress.visual.starterRooms`
- recipe/variant/archetype fallback visual fields

Design read:

- The preview has useful backend data hooks.
- It is not a runtime preview.
- It still renders the mental model of rooms/suggested channels/regions, so it undersells Hearth/Open Hours single-room products.
- On mobile it is hidden, which means the user loses the main explanatory surface when they most need it.

### Mobile styles

File:

- `rora-frontend/src/main/main.css`

Design read:

- Existing mobile overrides make the flow fit a phone and avoid overflow.
- Prior comments explicitly say deep per-step mobile polish is deferred.
- A reconstruction should treat mobile builder UX as first-class, not a compressed desktop modal.

## 8. Catalog And Presentation Gaps

### Good data already exists

`builderPresentationCatalog.cjs` has strong recipe-level copy and preview objects for:

- `channel_hub`
- `hearth`
- `open_hours`

The Hearth and Open Hours recipe objects describe the actual product promise better than the current UI does.

### Missing or weak data

Variant presentation is incomplete for soft-presence variants:

- Hearth variants: `cozy`, `studio`, `salon`
- Open Hours variants: `daily_ritual`, `weekly_club`, `standup`

Starter presentation is incomplete for:

- `cozy_hearth`
- `daily_room`

Current impact:

- `progressBuild.userExplanation.headline` can degrade to labels like `cozy - Hearth`.
- owner/member experience fields can be empty.
- UI fallback copy mentions rooms/channels.
- starter explanation can be empty.

### Archetype copy conflict

The current `hybrid_club` archetype copy still reads like a mixed social product with posts, boards, and chat. The blueprint and recipe implementation now frame Hybrid Club as a soft-presence family where recipes own concrete structure.

Design implication:

- The creator should not sell "Hybrid Club" as posts + boards + chat if the default recipes are Hearth and Open Hours.
- If recipe-less `hybrid_club` still exists as compatibility fallback, keep that distinction internal or explicitly mark it as legacy/base.

### Design preset conflict

Design presets are generic and sometimes still refer to dense rails, study groups, or private clubs. For Hearth/Open Hours, design presets should be translated into soft-presence themes:

- mood and warmth
- ritual tempo
- visual density
- prompt/response energy
- presence feel
- empty-room tone

## 9. Copy And IA Problems To Solve

The current creator exposes too many implementation nouns.

Terms that should be reconsidered or hidden from primary UI:

- archetype
- recipe
- variant
- scale mode
- starter structure
- default surface
- layout model
- navigation posture
- region policy
- support posture
- requestable support
- compiler preview
- generated rooms/channels
- `aesthetic_club`

Terms that better match user intent:

- place type
- room style
- gathering rhythm
- launch shape
- owner controls
- member experience
- what happens on day one
- what can change later
- setup checklist
- invitation style

Missing user questions:

- What will people do here when they arrive?
- What does the owner do first?
- What happens if nobody has posted yet?
- Is this a live ritual, an always-on room, or a chat space?
- What choices can I change later in Command Panel?
- What choices are structural and need migration?
- What appears immediately after creation?

## 10. Preview Requirements For Reconstruction

The preview should be rebuilt around product behavior, not compiler metadata.

For Hearth, the preview should communicate:

- current mood band
- always-on prompt
- response/trace area
- pinned drop
- presence row
- owner actions: set mood, rotate prompt, pin
- first-run setup tasks

For Open Hours, the preview should communicate:

- current ritual prompt
- countdown / cadence state
- response stream
- archive affordance
- streak/participation chips
- owner actions: set cadence, start/skip, feature response
- first-run setup tasks

For all recipes, the preview should show:

- identity
- privacy/invite posture
- member loop
- owner loop
- generated routes/surfaces only in plain language
- post-create destination
- Command Panel setup path

Avoid showing `0 rooms / 0 channels` as a primary generated result for soft-presence recipes. Translate that into "single-room recipe, no channels, no thread network" when relevant.

## 11. Handoff Requirements

The post-create path should become a deliberate launch sequence:

1. Create the Verse.
2. Route to the compiled default surface from backend truth.
3. Open Command Panel Setup or a setup-focused Command Panel state.
4. Show first-run tasks generated by the recipe.
5. Let the owner tune design/support/invite from Command Panel, not from a disconnected owner panel.

The current certified Command Panel is the correct admin/control destination. Do not redesign the creator as a parallel admin system.

## 12. Recommended Claude Brief Constraints

The Claude brief should tell the design agent:

- Do not break the existing create pipeline.
- Use backend catalog and compile-preview contracts as source of truth.
- Hide `template_key: "aesthetic_club"` from users.
- Treat Hybrid Club as a recipe family, not a concrete posts/boards/chat product.
- Lead with Hearth/Open Hours outcomes, not archetype taxonomy.
- Replace rooms/channels copy for soft-presence recipes with single-room behavior copy.
- Make preview behavior-first and recipe-specific.
- Include "what changes later" vs "what is structural" guidance.
- Route post-create to compiled default and Command Panel Setup.
- Keep Command Panel as the certified owner control plane.
- Preserve moderation, slug, create, catalog, and compile-preview contracts.
- Fill or design around missing variant/starter presentation data.
- Treat mobile as first-class.
- Keep the user journey from feeling like an internal compiler form.

## 13. Brief-Ready Product Model

Use this model in the design brief:

```text
The Verse Creator creates a live social place from a recipe.

The user should first understand the lived outcome:
- Hearth: an always-on room with mood, one small prompt, traces, and soft presence.
- Open Hours: a recurring ritual room with a cadence, countdown, responses, archive, and soft streaks.

Then the user configures:
- identity
- room/ritual style
- invitation/privacy
- visual feel
- launch defaults

The system previews:
- what members see
- what owners control
- what appears on day one
- what setup tasks remain
- what can be changed later in Command Panel

The system creates:
- a self-verse instance under the internal aesthetic_club template
- a recipe instance
- compiled runtime routes by slug
- live seeded prompt/ambient/trace/cadence rows when applicable
- owner membership/subaccount

The system hands off:
- to the runtime default surface
- with Command Panel Setup opened for launch tasks
```

## 14. Current Audit Mismatches

### High-impact mismatches

| Area | Current state | Why it matters |
| --- | --- | --- |
| Recipe default surface | Creator forces `defaultSurface = "messages"` when recipe is selected | Hearth/Open Hours compile to `feed`; navigating to `/messages` can land on a missing route |
| Post-create handoff | Fresh creation opens `verseOwnerPanel` | Command Panel is the certified control plane and Setup destination |
| Product language | UI explains soft-presence recipes with rooms/channels | Misrepresents Hearth/Open Hours and makes `0 rooms / 0 channels` look broken |
| Archetype copy | `hybrid_club` still reads like posts/boards/chat | Conflicts with blueprint soft-presence family framing |
| Variant/starter presentation | Hearth/Open Hours variants/starters lack rich presentation data | Preview and owner/member copy falls back to generic Channel Hub language |

### Medium-impact mismatches

| Area | Current state | Why it matters |
| --- | --- | --- |
| Preview panel | Uses layout/region/channel metaphors | Does not explain mood, prompt, cadence, trace, or ritual behavior strongly enough |
| Design controls | Frontend hides some allowed controls | Accent, empty state, and banner can be valid recipe controls but absent from UI |
| Support copy | Abstract platform posture language | Owners need practical setup/support outcomes |
| Mobile | Preview hidden and per-step polish deferred | The explanatory surface disappears on smaller screens |
| Review language | "Review your domain" + generated world metadata | Feels administrative instead of launch-oriented |

## 15. Fixed, Partial, Deferred, Audit Mismatch

### Fixed

- No product fixes were made in this pass. This was a context-gathering/reporting task only.

### Partially fixed / already working before this pass

- Catalog endpoint is live.
- Compile-preview endpoint is live.
- Create endpoint is live.
- Recipe compiler emits valid single-room Hearth/Open Hours payloads.
- Prompt/Hearth/Open Hours runtime systems are substantially implemented per phase reports.
- Command Panel is certified/refined as the role-aware control plane.
- Creator modal is functional and wired into the Verses section.

### Deferred

- Screenshots and browser visual proof, per requester instruction.
- Actual UI/UX redesign.
- Code fixes for post-create routing, Command Panel handoff, or catalog presentation gaps.
- Browser-based mobile/desktop verification.
- Filling soft-presence variant/starter presentation entries.

### Audit mismatch items

- Creator default-surface state can contradict compiler default surface.
- Creator post-create handoff targets old owner panel behavior instead of Command Panel Setup.
- Hybrid Club archetype/fallback copy conflicts with soft-presence recipe direction.
- Hearth/Open Hours variant/starter presentation data is incomplete.
- Current preview and generated-result copy overuse rooms/channels.
- Visible design controls do not expose the full allowed recipe design slice.

## 16. Verification Performed

Non-visual verification only:

- Read `docs/parkingLot.md` instructions.
- Read Command Panel certification/refinement reports for handoff context.
- Read self-verse repair and recipe construction reports for backend/runtime status.
- Read `docs/blueprint.md` for Hybrid Club/Hearth/Open Hours product truth.
- Inspected creator source, imported catalog fallback, mount points, runtime navigation, creator CSS, mobile overrides.
- Inspected backend routes/services for catalog, compile-preview, create, and admin config update contracts.
- Inspected template compiler catalog/presentation/preview/compiler files for recipe, variant, starter, design-control, preview, and single-room behavior.
- Ran source searches for key route, default surface, Command Panel handoff, recipe, preview, and catalog anchors.

No tests or browser runs were executed because this report did not change product code and screenshots were explicitly out of scope.
