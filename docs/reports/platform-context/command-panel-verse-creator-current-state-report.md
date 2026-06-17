# Command Panel + Verse Creator Current State Report

Generated: 2026-06-17  
Mode: context gathering only  
Write scope used: `docs/reports/platform-context/` only

## Executive Verdict

| Surface | Verdict | Short reason |
| --- | --- | --- |
| Command Panel | Partial | The launcher, modal shell, registry, normalization, keyboard handling, role gating, telemetry event, and many admin sheets are real. Channel Hub has a mature command provider. Hybrid Club and other soft-presence recipes do not: the provider chain still only enables the recipe provider for `channel_hub`, while the compiler marks single-room recipes as command-panel capable. |
| Verse Creator | Partial and confusing | Backend catalog, compile-preview, create, validation, live recipe-instance creation, and seed paths are real and verified. The frontend creator is functional but large, legacy-worded, and contract-confusing: it still posts `template_key: "aesthetic_club"`, carries stale Channel Hub comments, forces recipe auto-selection toward `messages`, and has no true runtime preview or command-panel-aware reconstruction handoff. |

The platform has enough substrate to rebuild a serious owner command surface and creator experience without redoing the backend architecture. The main gap is not "no foundation"; it is that several foundations are unconnected for the new Hybrid Club family.

## Scope And Mode

- This was a non-mutating context job. No frontend, backend, test, migration, or production data behavior was changed.
- The only writes were this report and reused screenshot artifacts under `docs/reports/platform-context/`.
- Screenshots copied into this folder are reused from previous phase reports, not new live captures:
  - `command-launcher-reused-phase-06.png`
  - `command-panel-open-reused-phase-06.png`
  - `open-hours-runtime-reused-phase-06.png`
  - `hearth-runtime-reused-phase-04.png`
- No database writes, live probes, migrations, seed updates, or production-data edits were performed.

## Baseline

The baseline is the post-Claude Hybrid Club / Self-Verse state described in:

- `docs/blueprint.md`
- `docs/designSpecs.html`
- `docs/reports/self-verse-recipe-construction/phase-02-prompt-engine-report.md`
- `docs/reports/self-verse-recipe-construction/phase-03-hearth-core-report.md`
- `docs/reports/self-verse-recipe-construction/phase-04-hearth-ga-report.md`
- `docs/reports/self-verse-recipe-construction/phase-05-open-hours-cadence-report.md`
- `docs/reports/self-verse-recipe-construction/phase-06-final-ui-blueprint-realignment-report.md`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-hybrid-club-certification-report.md`
- `docs/reports/self-verse-recipe-construction/phase-08a-hybrid-club-scaffolding-report.md`
- `docs/reports/self-verse-mvp-repair/README.md`

Important baseline rules from those docs:

- `aesthetic_club` is still the backend compiler/template entry point used by the current self-verse creator. It is not supposed to appear as the end-user mental model.
- `hybrid_club` is a real archetype family, not a Channel Hub reskin.
- Hearth and Open Hours are soft-presence recipes built around live prompt, ambient, trace, drop, pin, cadence, archive, streak, and featured-response primitives.
- Hybrid Club runtime must read live rows by `verseId`; manifest primitive bindings are config and seeds-to-write, not rows-to-render.
- The current Hybrid Club runtime shell is full-bleed with an integrated topbar. The old grey identity/banner chrome is not the target.
- Channel Hub remains the mature reference for command inventory, member/account tools, room/channel admin tools, and control sheets.

## Files Inspected

Primary frontend files:

- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx`
- `rora-frontend/src/selfVerseCommandLauncher.css`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/verse-channel-hub.css`
- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/commandGroups.js`
- `rora-frontend/src/commands/commandNormalize.js`
- `rora-frontend/src/commands/providers/globalCommands.js`
- `rora-frontend/src/commands/providers/archetypeCommands.js`
- `rora-frontend/src/commands/providers/channelHubCommands.js`
- `rora-frontend/src/commands/providers/manifestCommands.js`
- `rora-frontend/src/commands/providers/runtimeCommands.js`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx`
- `rora-frontend/src/blocks/features/usePromptEngine.js`
- `rora-frontend/src/blocks/features/useHearthCore.js`
- `rora-frontend/src/blocks/features/useOpenHoursCadence.js`
- `rora-frontend/src/blocks/features/ChannelHubAccountSheet.jsx`
- `rora-frontend/src/blocks/features/memberListBlock.jsx`
- `rora-frontend/src/blocks/features/verseStripBlock.jsx`
- `rora-frontend/src/blocks/features/navBarBlock.jsx`
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `rora-frontend/src/verseBuilderCatalog.js`

Primary backend files:

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderPreview.cjs`
- `backend-logic/verseArch/templateCompiler/index.cjs`
- `backend-logic/verseArch/moderationRoutes.js`
- `backend-logic/verseArch/services/verseAnalyticsService.js`
- `backend-logic/verseArch/promptEngine/promptEngineRoutes.js`
- `backend-logic/verseArch/hearthCore/hearthCoreRoutes.js`
- `backend-logic/verseArch/openHoursCadence/cadenceRoutes.js`
- `backend-logic/verseArch/openHoursGA/openHoursGARoutes.js`
- `backend-logic/verseArch/controlPlane/controlOverviewService.js`
- `backend-logic/verseArch/controlPlane/controlTaxonomy.js`
- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js`

## Commands Run

Context and search commands:

- `rg` searches across command registry, providers, creator flow, compiler, routes, action sheets, Hybrid Club runtime hooks, catalog, and support-control files.
- Targeted `sed` reads for the creator comments and default-surface initialization.
- `ls docs/reports/self-verse-recipe-construction`
- `ls docs/reports/platform-context`
- `git status --short`

Verification commands:

- `node backend-logic/tests/builderCatalogContract.mjs` - passed, `516/516`.
- `node backend-logic/tests/builderCatalogCompilerConsistency.mjs` - passed, `99/99`.
- `node backend-logic/tests/builderCompilePreviewContract.mjs` - passed, `56/56`.
- `node scripts/audits/hybridClubFamilyCertificationContract.mjs` - passed, `56 passed, 0 failed`.

Artifact commands:

- `mkdir -p docs/reports/platform-context`
- Copied reused screenshots from `docs/reports/self-verse-recipe-construction/` into `docs/reports/platform-context/`.

## Command Panel State

### What Exists

The command panel is a real shell, not a mock:

- `Verse.jsx` mounts `SelfVerseCommandLauncher` for self-verse full-bleed block mode and wires Cmd/Ctrl+K to `OPEN_COMMAND_PANEL`.
- `selfVerseCommandLauncher.jsx` is role-aware, draggable, collapsible, localStorage-backed, and only appears on navigation models where a floating anchor will not collide with rails/tabs.
- `verseNav.jsx` hosts the intent reducer for `OPEN_COMMAND_PANEL` and related owner/admin actions. The command panel is rendered as an action sheet with a constrained modal size.
- `commandPanelBlock.jsx` builds commands through the registry, provides search, keyboard navigation, disabled reasons, role/source/status badges, command execution, panel close behavior, and a telemetry `CustomEvent("rora:command-panel:execute")`.
- `commandRegistry.js` builds one command context and walks providers: global, archetype, recipe, manifest, runtime.
- `commandNormalize.js` handles dedupe, sorting, role/capability gating, and disabled command presentation.
- `actionSheetBlock.jsx` has many command targets already implemented: design customize, support status, recipe diagnostics, verse stats, moderation queue, restricted channels, report target, audit history, member list, member moderation, Channel Hub account, room/channel sheets, access requests, invite sheet, pinned panel, deferred feature sheet, and the command panel itself.

### Critical Finding

The command panel is not yet recipe-complete for Hybrid Club. The compiler emits `runtime.commandPanel.enabled = true` and marks single-room recipes as capable for moderation, support, stats, design, setup, and diagnostics. However, the only recipe command provider imported by `commandRegistry.js` is `channelHubCommands.js`, and it is enabled only when `ctx.recipeKey === "channel_hub"`.

Effective result:

- Channel Hub: rich command inventory.
- Hybrid Club / Hearth / Open Hours: global commands plus runtime setup-progress only.
- Manifest-declared recipe commands: supported by code shape, but the compiler explicitly does not emit live command payloads.

This creates an audit mismatch: Hybrid Club manifests say the command panel is capable, but the command list does not expose Hybrid Club-specific controls.

### Command Inventory

| Provider | Scope | Current command ids / behaviors | Verdict |
| --- | --- | --- | --- |
| Global | All command-panel-enabled verses | `verse:info`, `command:help` | Live, minimal |
| Archetype | `chat_community` only | focus composer, invite, member list, rules/pinned panel | Live for chat community, absent for Hybrid Club |
| Recipe | `channel_hub` only | access requests, reports, room/channel create/edit, design customize/reset, setup, stats, moderation queue, restricted channels, support status, diagnostics, audit history | Mature but hard-gated |
| Manifest | Any recipe if compiler/payload supplies commands | Normalizes declarative command payloads from `manifest.runtime.commandPanel.commands[]` | Scaffolded, effectively unused by current compiler |
| Runtime | Any command-panel-enabled verse | `runtime:setup-progress` if setup tasks are pending and setup capability is not false | Live but too narrow |

### Command Capability Table

| Capability | Current state | Evidence / notes |
| --- | --- | --- |
| Launcher | Live | Floating launcher exists, role-aware, disabled by manifest flag, hidden where nav anchor is not safe. |
| Keyboard | Live with caveat | Cmd/Ctrl+K opens the panel globally from `Verse.jsx`; it currently fires even from text inputs. |
| Search and keyboard navigation | Live | `commandPanelBlock.jsx` handles search, arrow keys, Enter, Escape. |
| Role gating | Live | Normalization keeps unavailable commands visible as disabled when role is insufficient. |
| Capability gating | Live | Commands with disabled capability groups are filtered. |
| Channel Hub owner commands | Live | Strong provider coverage. |
| Hybrid Club owner commands | Missing | No Hearth/Open Hours provider, no prompt/mood/cadence/drop/pin commands. |
| Design controls | Live but provider-limited | Sheet works; command provider currently exposes it through Channel Hub. |
| Stats | Partial | Sheet exists and fetches generic verse/channel analytics. Soft-presence analytics endpoints exist but are not integrated into command panel stats. |
| Support status | Partial | Sheet renders client manifest/support state. Open Hours support endpoint exists but is not used by the generic support sheet. |
| Diagnostics | Partial | Useful client runtime snapshot exists; not a full backend control-plane diagnostic. |
| Moderation | Mostly live | Report queue, report target, restricted channels, and member moderation surfaces exist. Recipe-specific moderation targets exist for prompt/hearth/open-hours content but are not exposed by recipe commands. |
| Member/account tools | Partial | Channel Hub account and member moderation work. Command panel lacks member search/directory/open-account commands. |
| Audit | Live generic | Audit history sheet fetches `/verses/:id/audit/events`. |
| Telemetry | Partial | Client `CustomEvent` exists; no evidence found of durable command execution analytics storage. |

### Support Systems Table

| System | Existing foundation | Current command-panel relation |
| --- | --- | --- |
| Rora support catalog | `roraSupportCatalog.js` defines safety floor, policy enforcement, content delivery, moderation pipeline, report queue, discovery indexing, recommendations, operational telemetry, upgrade delivery, scale/admin support, analytics, monetization, federation, identity verification. | Generic support sheet does not yet expose this catalog richness. |
| Owner control overview | `controlOverviewService.js` assembles manifest, governance, support attachment, telemetry, capabilities, metrics, limits, controls, permissions, audit, classes. | Accessible through older/admin pathways, not deeply integrated into command-panel actions. |
| Control taxonomy | `controlTaxonomy.js` defines owner-visible controls and mutation safety classes. | Design sheet and admin config use a narrow subset. Command panel does not expose taxonomy-wide controls. |
| Moderation routes | `moderationRoutes.js` provides reports, report actions, audit events, verse analytics, channel analytics. | Sheets call these routes. |
| Soft-presence moderation targets | Prompt/Hearth/Open Hours route modules expose moderation-target reads for responses, ambient, traces, drops, cadence, featured responses. | Not yet surfaced as recipe-specific command-panel workflows. |

### Design Controls Table

| Layer | Current implementation | Notes |
| --- | --- | --- |
| Recipe definitions | `diversityCatalog.cjs` declares `allowedDesignControls` for Hearth, Open Hours, and other recipes. | Good source of truth. |
| Builder catalog | `builderCatalog.cjs` materializes design controls and design presets from recipe definitions. | Contract tests pass. |
| Creator UI | `VerseCreatorFlow.jsx` renders catalog-driven design presets and controls in Stage 4. | Real, but mixed with privacy/support in one stage. |
| Runtime customization | `DesignCustomizeSheet` reads recipe design controls/profile from runtime context and patches `builder_config.designProfile`. | Owner-only and practical. |
| Persistence | `PATCH /verses/:id/admin/config` recompiles and validates payload while blocking recipe identity changes. | Strong safety foundation. |
| Reset | `RESET_DESIGN_TO_DEFAULT` patches empty `designProfile`. | Live from `verseNav.jsx`; currently exposed mainly through Channel Hub provider. |

## Verse Creator State

### What Exists

The creator has a real backend contract and a working frontend flow:

- Frontend fetches `GET /verses/builder/catalog` on mount.
- Frontend posts debounced compile previews to `POST /verses/builder/compile-preview`.
- Frontend creates with `POST /verses/create`.
- Backend `getBuilderCatalog` returns catalog v2 from compiler truth and presentation metadata.
- Backend `previewBuilderCompile` resolves recipe selection, compiles in preview mode, validates, returns `summary`, `progressBuild`, and `payloadPreview`.
- Backend `createVerseInstance` compiles, validates, creates the verse, creates recipe identity, uses the recipe-instance RPC path when available, restamps the compiled payload with the canonical verse id, creates owner membership, and best-effort seeds live prompt / Hearth / Open Hours primitives.
- Backend `updateVerseAdminConfig` blocks recipe identity changes while allowing safe design/config changes through recompilation and validation.

### Creator Steps

| Stage | UI purpose | Current state | Notes |
| --- | --- | --- | --- |
| 1 | Identity | Name, slug, tagline/description-style basics | Slug availability check hits `/verses/resolve/:slug`. |
| 2 | Archetype / visual setup | Archetype selection, style profile, hero visual, accent, tone, showcase setup | Defaults to `hybrid_club`. Catalog and fallback both exist. |
| 3 | Recipe / variant / mode / starter | Catalog-driven recipe picker, variant cards, mode/starter selection, owner/member loop summary | Real and useful. Stale comments still describe older Channel Hub-only model. |
| 4 | Privacy / design / support | Privacy, design presets, catalog-driven design controls, support posture copy | Functionally broad but conceptually overloaded. |
| 5 | Review / create | Compile summary, generated rooms/channels, suggestions, warnings/errors, create button | Good backend preview signal, but not a true runtime preview. |

### Creator API Inventory

| API / service | Purpose | Current use |
| --- | --- | --- |
| `GET /verses/builder/catalog` | Returns archetypes, recipes, variants, modes, starters, design controls, presets, surfaces, compatibility | Used by creator on mount. |
| `POST /verses/builder/compile-preview` | Compiles proposed builder config in preview mode and returns validation, summary, progressBuild, payload preview | Used by creator debounce. |
| `POST /verses/create` | Creates self-verse instance | Used by creator submit. |
| `PATCH /verses/:id/admin/config` | Owner config/design update, with recipe identity guard and recompile | Used by design customize/reset and admin config paths. |
| `GET /verses/:id/admin/overview` | Owner control overview | Exists as a richer control-plane foundation; not central in creator. |
| Prompt Engine routes | Prompt lounge, live prompt, analytics, prompt CRUD, responses, reactions, moderation target | Used by Hybrid Club runtime hooks, not creator. |
| Hearth routes | Lounge, ambient, traces, drops, pin, host steward, moderation targets | Used by Hybrid Club runtime hooks, not creator. |
| Open Hours cadence routes | Today, this week, live ritual, analytics, support, cadence CRUD/control, moderation target | Used by Open Hours runtime hook, not creator. |
| Open Hours GA routes | Archive, streak, feature/clear featured response, moderation target | Used by Open Hours runtime. |
| Moderation/audit/analytics routes | Reports, report queue, report action, audit history, verse/channel analytics | Used by command sheets. |
| User/account/member APIs | User search/profile, Channel Hub account get/patch, member moderation, member list | Existing substrate for member-aware command reconstruction. |

### Missing / Unhooked API Inventory

| Need | Current state | Classification |
| --- | --- | --- |
| Hybrid Club command inventory | No Hearth/Open Hours command provider and no compiled manifest commands | Missing client provider / command contract |
| Prompt/mood/cadence/drop/pin command intents | Underlying APIs and runtime hook methods exist | Unhooked command affordance |
| Recipe-specific stats in command panel | Prompt/Open Hours analytics endpoints exist; generic stats sheet reads message/channel analytics | Unhooked analytics integration |
| Recipe-specific support sheet | Open Hours support endpoint exists; generic support sheet reads manifest/client support state | Unhooked support integration |
| Member search from command panel | `/verses/users/search` exists and older nav/chat paths use it | Missing command-panel surface |
| Full creator runtime preview | Compile preview returns generated summary/progressBuild/payloadPreview | Missing richer UI/runtime preview, not necessarily backend |
| Post-create command/setup handoff | Creator navigates after create but does not open command panel/setup flow intentionally | Missing workflow glue |
| Durable command execution analytics | Client event exists | No durable storage path observed |

## Key Gaps By Severity

### P0

No P0 break was proven during this context pass. I did not run a live creator flow or mutate production rows, so this report does not certify end-to-end creation in production.

### P1

| Gap | Impact | Evidence |
| --- | --- | --- |
| Hybrid Club command provider is absent | Owners of Hearth/Open Hours do not get command-panel controls for the recipe primitives that now define the runtime | `commandRegistry.js` only enables recipe provider for `channel_hub`. |
| Capability mismatch for single-room recipes | Manifest says command panel supports moderation/support/stats/design/setup/diagnostics, but command inventory does not expose recipe-specific controls | `compiler.cjs` marks single-room recipe capabilities true, while no Hybrid Club provider exists. |
| Creator default surface mismatch | Creator auto-selects first recipe and forces `defaultSurface` to `messages`; Hearth/Open Hours recipe definitions use `feed` default surfaces | `VerseCreatorFlow.jsx` initialization vs `diversityCatalog.cjs` recipe defaults. |
| Creator stale model comments | Future implementers may follow outdated assumptions: comments still refer to `chat_community -> channel_hub` as the current recipe model while defaults are Hybrid Club | `VerseCreatorFlow.jsx` comments. |

### P2

| Gap | Impact |
| --- | --- |
| Manifest command payload path is scaffolded but unused | Recipes cannot declare commands through compiler output even though client provider can consume them. |
| Runtime provider is too narrow | Only setup-progress exists; no recipe runtime actions. |
| Generic stats/support sheets do not consume soft-presence APIs | Owners see generic/chat-shaped status instead of prompt/cadence/hearth health. |
| Command hotkey opens from inputs | Cmd/Ctrl+K may interrupt text-entry workflows. |
| Member/account command story is incomplete | There is account/member substrate but no command-panel global member search/open/member action path. |
| Creator step model is overloaded | Stage 4 combines privacy, design, support posture, and fallback room structure. |
| Creator lacks true runtime preview | It previews compile output and layout sketches, not actual Hearth/Open Hours runtime behavior. |

### P3

| Gap | Impact |
| --- | --- |
| Command registry comment drift | Header claims no recipeKey branch, but provider enablement still gates on `channel_hub`. |
| Command telemetry is only client event | Useful for UI instrumentation but not durable analytics. |
| Fallback local builder catalog is older in tone | Can confuse behavior if live catalog fails. |
| Creator copy still exposes implementation concepts | `aesthetic_club` remains a request contract detail in code and can leak into mental models during future work. |

## Reconstruction Opportunities

### Strong Foundations To Reuse

1. Command registry, command normalization, group config, role/capability filtering, and command panel UI.
2. Channel Hub command provider as the mature reference shape.
3. Action sheet host and existing sheets for design, stats, moderation, support, diagnostics, audit, member tools, and account tools.
4. Builder catalog v2, recipe selection resolver, compiler validation, and `progressBuild` preview contract.
5. `createVerseInstance` recipe identity path, RPC-first create path, compiled-payload restamping, owner membership creation, and live primitive seed hooks.
6. Hybrid Club runtime hooks and backend route modules for prompt, Hearth, Open Hours cadence, and Open Hours GA.
7. Owner control overview, control taxonomy, and Rora support catalog as deeper admin/control sources.
8. Existing member/account APIs and Channel Hub account sheet as the starting point for member-aware command flows.

### Biggest Missing Systems

1. Recipe provider registry by recipe key instead of a single `channel_hub` provider import.
2. Hearth command provider.
3. Open Hours command provider.
4. Shared soft-presence command intents and/or action sheets for prompt, mood, traces, drops, pins, cadence, archive, streak, and featured response actions.
5. Recipe-aware stats/support sheets that use soft-presence analytics/support endpoints.
6. Member search/directory command surface that reuses existing search/profile/account APIs.
7. Creator cleanup around default surfaces, stale comments, stage boundaries, and post-create owner setup handoff.
8. Durable command analytics if command execution becomes a product metric.

## Recommended Sequence

1. Freeze this report as the current non-mutating baseline.
2. Add a command-provider registry keyed by recipe key, with `channel_hub` moved into the registry instead of special-cased in `commandRegistry.js`.
3. Add focused command inventory tests for `channel_hub`, `hearth`, and `open_hours` by role and capability.
4. Build Hearth provider commands first: create/accept/close prompt, set/accept mood, leave trace, feature/hide trace, create/accept/hide drop, pin/unpin, open invite, open diagnostics/support/stats.
5. Build Open Hours provider commands next: create/update/pause/resume/skip/force-open cadence, feature/clear response, open archive/streak/support/stats, open invite, open setup.
6. Decide whether recipe actions should open action sheets, focus runtime regions, or call hook-backed mutations directly. Prefer sheets/focus intents where confirmation or form input is needed.
7. Connect generic stats/support sheets to recipe-aware data where available.
8. Add member search/open account commands using existing `/verses/users/search`, `/verses/users/subacc/:subAccId`, and Channel Hub account/member moderation surfaces.
9. Clean Verse Creator contract drift: stop forcing recipe default surface to `messages`, update stale comments/copy, split overloaded Stage 4, and make post-create navigation use compiled/default surface truth.
10. Add creator regression tests around resolved recipe tuple, default surface, design controls, and create payload shape.

## Next Briefs

### Brief 1 - Hybrid Club Command Provider Registry

Goal: replace the hard-coded `ctx.recipeKey === "channel_hub"` recipe provider gate with a registry that can dispatch providers for `channel_hub`, `hearth`, and `open_hours`.

Expected files:

- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/providers/channelHubCommands.js`
- New provider files under `rora-frontend/src/commands/providers/`
- Focused command inventory tests if an existing test harness exists, otherwise a small node/vitest contract test.

### Brief 2 - Hearth Commands

Goal: expose high-value Hearth owner/member commands for prompt, mood, traces, drops, pins, invite, setup, support, stats, and diagnostics.

Use existing foundations:

- `hybridClubLoungeBlock.jsx`
- `usePromptEngine.js`
- `useHearthCore.js`
- Prompt/Hearth backend routes
- Existing action sheet host

### Brief 3 - Open Hours Commands

Goal: expose high-value Open Hours owner/member commands for cadence lifecycle, current ritual, featured response, archive, streak, invite, setup, support, stats, and diagnostics.

Use existing foundations:

- `useOpenHoursCadence.js`
- Open Hours cadence routes
- Open Hours GA routes
- Existing action sheet host

### Brief 4 - Creator Contract Cleanup

Goal: make the creator reflect the current Hybrid Club catalog model without changing backend contracts.

Targets:

- Remove stale `chat_community -> channel_hub` comments.
- Preserve `aesthetic_club` as backend contract detail, but avoid making it a mental model.
- Align initial/default surface behavior with resolved compiler/catalog defaults.
- Separate privacy/design/support/structure concepts enough that future additions are reviewable.
- Add regression coverage for default surface and resolved recipe tuple.

## Appendix

### Command Panel Top 10 Findings

1. The command panel shell is real and usable: launcher, modal, search, keyboard, badges, disabled reasons, and execution flow exist.
2. Cmd/Ctrl+K is globally wired in `Verse.jsx`.
3. The launcher is intentionally hidden on non-free navigation skins to avoid colliding with rails/tabs.
4. The command registry architecture is extensible in shape.
5. The actual recipe provider path is not yet extensible in behavior because it only enables `channel_hub`.
6. Channel Hub has the strongest command inventory and should be treated as the reference provider.
7. Hybrid Club advertises command capabilities but receives no Hearth/Open Hours recipe commands.
8. Runtime commands currently mean setup-progress only.
9. Existing sheets already cover many reconstruction needs: design, stats, moderation, support, diagnostics, audit, member/account.
10. Member search/account/moderation foundations exist but are not available as first-class command-panel flows.

### Verse Creator Top 10 Findings

1. The creator reads a live builder catalog.
2. Builder catalog, compiler consistency, compile preview, and Hybrid Club family contracts passed.
3. The backend preview response has a public `progressBuild` contract.
4. The create path creates recipe identity and best-effort seeds live primitives.
5. Design controls and presets are driven from recipe catalog/compiler truth.
6. The frontend still posts `template_key: "aesthetic_club"`, which is expected internally but confusing as future-facing language.
7. Comments still describe older Channel Hub-only recipe assumptions.
8. The first catalog recipe auto-selection forces `defaultSurface` to `messages`, which conflicts with Hybrid Club recipe defaults.
9. The creator preview is a compile/layout preview, not a runtime preview.
10. The creator does not intentionally hand the owner into command panel/setup workflows after creation.

### Fixed / Partial / Deferred / Audit Mismatch

| Classification | Items |
| --- | --- |
| Fixed | None. This was context gathering only. |
| Partial | Command panel shell, Channel Hub provider, action sheets, builder catalog, compile preview, create path, Hybrid Club runtime primitives. |
| Deferred | Hybrid Club command providers, recipe-aware support/stats, member search commands, durable command analytics, creator UX cleanup, runtime preview. |
| Audit mismatch | Single-room command capabilities vs missing Hybrid Club commands; `commandRegistry.js` no-branch comment vs channel-hub provider gate; creator comments vs current Hybrid Club default; creator `messages` default surface vs Hybrid Club `feed` recipe defaults. |

