# Verse Creator Contract Cleanup — Phase 5A Report

**Date:** 2026-06-17
**Branch:** `verse-studio/phase-5a-contract-cleanup`
**Mode:** Surgical contract/data cleanup (no full visual rebuild)
**Verdict:** **GREEN**

---

## Executive Summary

Phase 5A makes the Verse Creator pipeline truthful and catalog-driven so the
Phase 5B visual rebuild can stand on real backend/catalog truth instead of
compensating for a lying local state path. No runtime recipe rewrites, no new
DB models, no live production writes, no full Verse Studio UI.

The work landed five contract fixes:

1. **Default surface** is now derived from recipe truth — the creator never
   forces `defaultSurface = "messages"` for a single-room recipe.
2. **Post-create routing** uses the compiled-manifest default surface returned
   by `POST /verses/create`, never the local `builderConfig.defaultSurface`.
3. **Fresh-creation handoff** opens the certified Command Panel focused on
   **Setup** instead of the legacy `verseOwnerPanel`.
4. **Catalog recipe registration** — Hearth and Open Hours are now first-class
   builder recipes with full variant + starter presentation metadata and a
   capability/support-systems vocabulary. Channel Hub is unchanged.
5. **Soft-presence copy** — single-room recipes describe mood/prompt/ritual,
   never rooms/channels; `0 rooms / 0 channels` is never primary copy.

A new dynamic-recipe contract (capability vocabulary + Layer-4 fallback) proves
a synthetic future recipe with minimal metadata materializes safely, so the
builder can adopt new recipes without another reconstruction.

`aesthetic_club` / `template_key` remain internal-only.

All builder contracts, self-verse/main-instance contracts, Hybrid Club family
+ Hearth/Open Hours GA contracts, Channel Hub certification, the command
provider contract, and the frontend production build pass. A new contract test
adds 209 assertions for the Phase 5A guarantees.

---

## Scope

- Verse Creator / Verse Builder contract layer (frontend + backend)
- Builder catalog truth (Hearth / Open Hours registration + presentation)
- Default route / default surface correctness
- Post-create Command Panel Setup handoff
- Dynamic recipe foundation (capability vocabulary + safe fallback)

Out of scope (deferred to 5B+): CreatorShell, LivePreviewPanel,
DynamicRecipeGallery, MobilePreviewDrawer, LaunchReview, full copy/visual pass,
Verse Resources, recipe migration UI, runtime recipe rewrites, advanced Command
Panel changes.

---

## Context Read

- `docs/parkingLot.md` (Phase 5A instruction — behavior/data/sequencing contract)
- `docs/blueprint.md` (Hybrid Club / Hearth / Open Hours product truth)
- `docs/designSpecs.html` (visual truth for 5B — referenced, not consumed here)
- `docs/reports/platform-context/verse-creator-reconstruction-context-report-2026-06-17.md`
- `docs/reports/platform-reconstruction/command-panel-final-certification-report.md`
- `docs/reports/platform-reconstruction/command-panel-admin-visual-refinement-report.md`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-hybrid-club-certification-report.md`
- `docs/reports/self-verse-recipe-construction/phase-06-final-ui-blueprint-realignment-report.md`

> Note: the parking-lot referenced `docs/design/verse-creator-reconstruction-*`
> standalone files. Those do not exist as standalone paths; the same content
> lives in `docs/blueprint.md` (behavior) + `docs/designSpecs.html` (visual) and
> the dated context report. Treated blueprint/markdown as behavior truth and
> HTML as look truth, per the disagreement rule.

---

## Repo Audit Reconciliation Note

### Endpoints (verified current truth)

| Endpoint | Route | Frontend caller | Controller / service | Key request fields | Key response fields | 5B needs |
| --- | --- | --- | --- | --- | --- |
| Catalog | `GET /verses/builder/catalog` | `VerseCreatorFlow.jsx` `useEffect` → `axios.get` | `verseController` → `verseService.getBuilderCatalog` → `templateCompiler.listBuilderCatalog()` | (none) | `version`, `archetypes[]`, `styleProfiles`, `designOptions`, `designPresets`, `defaultSurfaces`, **`capabilityVocabulary`** *(new)*, `compatibility` | recipe `structureType`, `defaultSurfaceKey`, `capabilities`, `supportSystems` |
| Compile preview | `POST /verses/builder/compile-preview` | debounced `axios.post` | `verseService.previewBuilderCompile` → `resolve → compile → validate → buildProgressBuild` | `template_key`, `builder_config`, `currentStep` | `ok`, `warnings`, `resolved`, `summary` (+ **`structureType`/`softPresence`**), `progressBuild`, `payloadPreview` | `progressBuild.generated/visual/userExplanation` |
| Create | `POST /verses/create` | `create()` `axios.post` | `verseService.createVerseInstance` | `template_key`, `builder_config` | `verse{ verse_id, slug, name, routes, governance, **defaultSurface**, **navigationModel**, **recipeKey** }`, `recipe_instance`, `subAcc` | compiled default surface + recipe identity for handoff |
| Admin config | `PATCH /verses/:id/admin/config` | (not changed) | `verseService` admin config | `builder_config`, `dryRun`, `governance` | recompile/validate summary | confirms "change later" boundary |

### Template key

- `template_key: "aesthetic_club"` is still used **internally only**: posted as
  the POST body for compile-preview and create (`VerseCreatorFlow.jsx:523, 546`)
  and named in source comments. It is the single self-verse compiler entry.
- It is hidden from the user: no user-facing creator copy renders it. Confirmed
  via grep — the only occurrences are comments + the two POST bodies.
- A contract assertion (`builderSoftPresenceContract.mjs`) proves the serialized
  catalog contains neither `aesthetic_club` nor `template_key`.

### Default surface / default route

- **Before:** the creator forced `setDefaultSurface("messages")` when a recipe
  was selected (auto-select effect + manual recipe click), then navigated to
  `/verse/:slug/${builderConfig.defaultSurface}`. Hearth/Open Hours compile to a
  `feed` default with routes `feed, profile, settings` — **no `messages` route**
  — so the post-create nav landed on a missing route.
- **Fix (frontend):** default surface is derived from catalog recipe truth
  (`recipe.defaultSurfaceKey`, with `structureType` driving `roomsEnabled`). The
  three forced-`messages` sites are gone.
- **Fix (backend):** the create response now returns the compiled
  `manifest.runtime.defaultSurface`; the creator navigates by that, falling back
  to `/verse/:slug` bare (verseNav's `/` and `*` routes both `<Navigate>` to the
  manifest default) so a missing route is impossible.
- **Proof:** compiled Hearth/Open Hours manifests resolve `defaultSurface: feed`,
  `navigationModel: single-room`, routes `feed,profile,settings`. The contract
  test asserts `generated.defaultSurface !== "messages"` for both.

### Command Panel handoff

- **Old path:** `verseNav.jsx` handled `location.state.freshCreation` by opening
  an `overlayOverride` of `type: "verseOwnerPanel"`.
- **New path:** the same handler now opens the certified Command Panel as the
  action-sheet host (`sheet: "commandPanel"`) with
  `payload: { initialSection: "setup", freshCreation, recipeKey }` — i.e. focused
  on the **Setup** section (`CommandPanelBlock.resolveInitialSection`).
- **Fallback:** if the compiled manifest opts the panel out
  (`runtime.commandPanel.enabled === false`), the handler clears the overlay and
  lands on the verse; the always-present global command launcher carries setup.
- The legacy `verseOwnerPanel` is no longer used for fresh creation (it remains
  only for the separate, pre-existing `OPEN_VERSE_ADMIN` intent — untouched).

### Catalog recipe state

- Builder catalog exposes **`hearth`** ✔, **`open_hours`** ✔ (under
  `hybrid_club`) and **`channel_hub`** ✔ (under `chat_community`).
- Presentation metadata lives in
  `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`,
  merged with compiler truth (`diversityCatalog.cjs`) by `builderCatalog.cjs`.
- **Gaps patched:** soft-presence **variant** presentation (Hearth: `cozy`,
  `studio`, `salon`; Open Hours: `daily_ritual`, `weekly_club`, `standup`) and
  **starter** presentation (`cozy_hearth`, `daily_room`) were missing and are now
  complete. A `CAPABILITY_VOCABULARY` + per-recipe `capabilities`/`supportSystems`
  were added for the dynamic contract.

---

## Files Inspected

Frontend: `VerseCreatorFlow.jsx`, `verseBuilderCatalog.js`, `verseNav.jsx`,
`VersesSection.jsx`, `commandPanelBlock.jsx`, `selfVerseCommandLauncher.jsx`,
`index.css`, `main.css`.
Backend: `verseController.js`, `verseService.js`,
`templateCompiler/{builderCatalog,builderPresentationCatalog,builderPreview,diversityCatalog,compiler,index}.cjs`.
Tests: `builderCatalogContract.mjs`, `builderCatalogCompilerConsistency.mjs`,
`builderCompilePreviewContract.mjs`, plus the `scripts/audits/*` suite.

## Files Changed

| File | Change |
| --- | --- |
| `templateCompiler/diversityCatalog.cjs` | `listRecipeOptions` exposes per-recipe `defaultSurfaceKey`, `defaultSurfaceLabel`, `navigationModel`, `shellKind`, `structureType`. |
| `templateCompiler/builderPresentationCatalog.cjs` | New `CAPABILITY_VOCABULARY`; per-recipe `capabilities` for hearth/open_hours/channel_hub; 6 soft-presence variant entries; 2 soft-presence starter entries; export. |
| `templateCompiler/builderCatalog.cjs` | Recipe materializer passes through structure fields + resolves `capabilities`/`supportSystems` (with Layer-4 derivation); `capabilityVocabulary` at top level; `_internal` test export. |
| `templateCompiler/builderPreview.cjs` | `buildUserExplanation` translates single-room structure into plain language; never emits `0 rooms / 0 channels`. |
| `verseService.js` | Create response adds `defaultSurface`/`navigationModel`/`recipeKey`; compile-preview `summary` adds `structureType`/`softPresence`. |
| `pages/VerseCreatorFlow.jsx` | Default surface from recipe truth (3 sites); post-create nav from backend truth + Command Panel Setup state; soft-presence copy branches (owner/member loop, starter note, starter counts, "what will be generated", stage-4 structure). |
| `verseNav.jsx` | Fresh-creation handoff opens Command Panel Setup (with safe fallback) instead of `verseOwnerPanel`. |
| `tests/builderSoftPresenceContract.mjs` | **New** — 209-assertion Phase 5A contract test. |

---

## Endpoint Contract Summary

- **catalog** — unchanged shape + additive fields (`capabilityVocabulary`, and
  per-recipe `structureType`/`defaultSurfaceKey`/`navigationModel`/`shellKind`/
  `capabilities`/`supportSystems`). Backwards compatible.
- **compile-preview** — unchanged shape + additive `summary.structureType` /
  `summary.softPresence`; `progressBuild.userExplanation.launchState` now reads
  single-room for soft-presence recipes.
- **create** — unchanged shape + additive `verse.defaultSurface` /
  `verse.navigationModel` / `verse.recipeKey`. Existing create behavior intact.
- **admin config** — not modified; still blocks recipe-identity changes when an
  active recipe instance exists (informs "change later" labels).

## Default Surface Fix

Forced `setDefaultSurface("messages")` removed from the auto-select effect, the
`applyArchetypePreset` recipe block, and the manual recipe `onClick`. Replaced
with `recipe.defaultSurfaceKey || <archetype default> || "feed"` and
`roomsEnabled = structureType !== "single_room"`.

## Post-Create Routing Fix

`create()` navigates to `/verse/:slug/${createdVerse.defaultSurface}` (compiled
truth) or `/verse/:slug` bare when absent (verseNav resolves the manifest
default). Carries `state: { freshCreation, openCommandPanelSetup, recipeKey }`.
Never `/verse/aesthetic_club`; never collapses identity into the template key.

## Command Panel Setup Handoff Fix

`verseNav` fresh-creation effect opens `commandPanel` focused on `setup`; falls
back to landing on the verse when the panel is disabled. No second owner-control
mental model introduced.

## Template Key / aesthetic_club Leakage Proof

- Creator: `aesthetic_club` only in comments + the two POST bodies (internal).
- Catalog: contract test asserts the serialized catalog contains no
  `aesthetic_club` and no `template_key`.
- User-facing identity is recipe/variant/starter/slug, never the template key.

## Catalog Recipe Registration

- **Hearth** — registered; single-room; `defaultSurfaceKey: feed`; variants
  cozy/studio/salon + starter cozy_hearth fully described; capabilities:
  promptEngine, ambientMood, presenceTraces, dropsPins, moderation, analytics,
  designControls, commandPanelSetup.
- **Open Hours** — registered; single-room; `defaultSurfaceKey: feed`; variants
  daily_ritual/weekly_club/standup + starter daily_room fully described;
  capabilities: promptEngine, cadence, scheduler, archive, streaks,
  featuredResponses, broadcastMode, moderation, analytics, designControls,
  commandPanelSetup.
- **Channel Hub regression** — registered; `structureType: multi_region`;
  capabilities include `roomsChannels`; starters still report ≥1 room / ≥1
  channel. No regression.

## Presentation Metadata Patch

- **Hearth variants** (cozy/studio/salon): userFacingName, short/long
  description, useCase, bestFor, notFor, audience, examples, ownerLoop,
  memberLoop, emptyStatePromise, populatedStatePromise, menu, single-room visual.
- **Open Hours variants** (daily_ritual/weekly_club/standup): same full shape.
- **Starters** (cozy_hearth, daily_room): userFacingName, short/long
  description, bestFor, menu, single-room visual; `roomCount`/`channelCount`
  resolve to 0 but copy never surfaces that.

## Dynamic Recipe Contract

- **Capability vocabulary** — `CAPABILITY_VOCABULARY` (21 canonical keys) reusing
  the runtime's primitive naming (prompt/ambient/trace/cadence) and exposed at
  `catalog.capabilityVocabulary`. Each recipe carries `capabilities[]` →
  resolved `supportSystems[{key,label,description,category}]`.
- **Fallback** — when a recipe declares no `capabilities`, the catalog derives a
  set from the compiler recipe def (`primitiveBindings` + region shape) plus a
  universal owner/design set, so even a recipe with **no def** resolves a
  non-empty, label-safe support list. Missing user-facing fields humanize via
  `titleCaseFromKey` — never null/undefined/raw snake_case.
- **Synthetic future recipe test** — `_internal.materializeRecipe("media_social",
  { key:"future_glow_room", … })` with bare metadata yields humanized labels
  ("Future Glow Room"), non-empty capabilities, and safe descriptions.

## Soft-Presence Copy Cleanup

- No rooms/channels language for soft-presence variants/starters (asserted: no
  affirmative "channel" usage in shortDescription/ownerLoop/memberLoop; "no
  channels" absence statements allowed).
- `0 rooms / 0 channels` never primary: starter cards render "Single room · no
  channels"; "What will be generated" renders single-room copy; compile-preview
  `launchState` reads "Launches as a single room — no channels, no thread
  network." (asserted it never contains "0 rooms"/"0 channels").

---

## Tests Added / Updated

- **Added:** `backend-logic/tests/builderSoftPresenceContract.mjs` — 209
  assertions covering catalog registration, single-room structure truth,
  variant/starter presentation, no rooms/channels language, capability
  vocabulary, synthetic-recipe safety, no `aesthetic_club`/`template_key`,
  compile-preview plain-language translation, and Channel Hub non-regression.

## Commands Run

```
npm --prefix rora-frontend run build                                  ✓ built
node backend-logic/tests/builderCatalogContract.mjs                   516/516
node backend-logic/tests/builderCatalogCompilerConsistency.mjs         99/99
node backend-logic/tests/builderCompilePreviewContract.mjs             56/56
node backend-logic/tests/builderSoftPresenceContract.mjs             209/209  (new)
node scripts/audits/selfVerseInstanceRefContract.mjs                  PASS
node scripts/audits/mainInstanceNativeContract.mjs                    PASS
node scripts/audits/hybridClubFamilyCertificationContract.mjs         56/0
node scripts/audits/hybridClubHearthGAContract.mjs                   126/0
node scripts/audits/hybridClubOpenHoursGAContract.mjs                 87/0
node scripts/audits/channelHubReferenceCertification.mjs             PASS
node scripts/audits/hybridClubScaffoldingContract.mjs                PASS
node scripts/audits/hybridClubPromptEngineContract.mjs               PASS
node scripts/audits/hybridClubHearthCoreContract.mjs                 PASS
node scripts/audits/hybridClubOpenHoursCadenceContract.mjs           177/0
node rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs 136/0
```

No live production write probes were run. No schema migrations. No verse mutation.

---

## Remaining Issues

- **P0:** none.
- **P1:** none.
- **P2:**
  - The creator still renders the older `.vc-*` modal visuals; this pass only
    cleaned the dangerous copy/contract. Full visual rebuild is Phase 5B.
  - Backend compile/preview **error strings** (surfaced only on failure) may
    still mention the internal `aesthetic_club` template path. Primary UI and
    catalog are clean; error-string scrubbing is a low-risk follow-up.
  - Command Panel Setup handoff opens the panel directly; deep-linking a
    pre-expanded launch checklist (vs. the Setup section) is a 5B enhancement.
- **P3:** LivePreviewPanel runtime preview, MobilePreviewDrawer, full design-
  control exposure, recipe migration UI — all Phase 5B+.

---

## Recommendation For Phase 5B

The catalog is now the single source of truth: every recipe exposes
`structureType`, `defaultSurfaceKey`, `navigationModel`, `capabilities`,
`supportSystems`, and full variant/starter presentation, and `catalog.
capabilityVocabulary` backs a generic renderer. Build the visual Verse Studio
(CreatorShell / DynamicRecipeGallery / LivePreviewPanel / SupportSystemsPanel)
against these fields and the `progressBuild` contract — render generic recipe
cards from catalog data, a capability-driven fallback preview for unknown
recipes, and a behavior-first preview for Hearth/Open Hours. Keep routing off
`create.verse.defaultSurface` and the Command Panel Setup handoff. Do not
reintroduce rooms/channels language or `messages` defaults for single-room
recipes.

**Phase 5B can begin.**
