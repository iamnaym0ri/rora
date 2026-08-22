# Command Panel Scoping Recon

- **doc_key:** command_panel_scoping_recon
- **Date:** 2026-08-18
- **Stage:** first-stage architecture recon
- **Audience:** external planning agent preparing the line-by-line Command Panel pass
- **Repository baseline:** HEAD 5b4b3a97, translation layer stable for now
**Working-tree note:** docs/parking3.md was already modified before this recon and was not edited by this agent.

## Scope, method, and confidence

This report persists the read-only recon originally requested by docs/parking3.md. The user subsequently authorized this report file as the sole write. No source code, configuration, database state, migration, package, generated artifact, or pre-existing report was changed.

The brief asked for a map rather than a repair pass. Accordingly, drift and absences are recorded, but no implementation change is prescribed.

- **CONFIRMED** — read directly in current repository code.
- **INFERRED** — deduced from connected code paths; the next pass should trace it end to end.
- **UNVERIFIED** — repository evidence was insufficient or execution was prohibited.

No tests, builds, lint commands, servers, package installs, or live backend/database probes were run for this stage. Current runtime and test-pass status is therefore **UNVERIFIED** even where historical reports record earlier green runs.

## Executive orientation

**CONFIRMED:** The Command Panel is primarily a client-side command catalog, composition pipeline, and intent router—not a backend command/control-plane service. Command definitions are assembled in rora-frontend/src/commands, rendered by CommandPanelBlock, and executed through VerseNav intents. Backend work is delegated to existing shared Verse, Resource Core, moderation, Config Core, Design Studio, membership, and recipe authorities. Evidence: rora-frontend/src/commands/commandRegistry.js::getVerseCommands/runProviders, rora-frontend/src/blocks/features/commandPanelBlock.jsx::runCommand, rora-frontend/src/verseNav.jsx::emitIntent switch, backend-logic/verseArch/verseController.js.

**CONFIRMED:** The strongest panel-native product surfaces are Insights, Members, and Resources. Most other sections are lists of commands that close the panel and either open a shared action sheet, focus an inline recipe control, or dispatch a recipe runtime event. Evidence: CommandPanelBlock::showMembersDirectory/showResourceLibrary/showInsights/runCommand; commandPanelInsightsSection.jsx; commandPanelMembersSection.jsx; commandPanelResourcesSection.jsx.

**CONFIRMED:** There is one visual Command Panel shell for all recipes. Recipes contribute rows through providers; they do not contribute their own panel chrome. Evidence: commandPanelBlock.jsx::COMMAND_SECTIONS/render; commandRegistry.js::runProviders; compiler.cjs::runtime.commandPanel.style.

**CONFIRMED:** The current provider registry knows seven recipe keys, while only Channel Hub, Reader, and Showcase Wall remain available for new creation. Hearth, Open Hours, Collection Atlas, and Discovery Loop retain runtime providers for existing instances but are creation-retired. Evidence: providers/recipeProviderRegistry.js::RECIPE_COMMAND_PROVIDERS; templateCompiler/recipeCreationPolicy.cjs::RETIRED_RECIPE_IDENTITIES/evaluateRecipeCreationEligibility.

# A — Map

## A1. Where it lives

### Direct frontend command system

**CONFIRMED:** The direct command model is 20 JavaScript files and 3,525 lines:

| Area | Files | Lines | Evidence |
| --- | ---: | ---: | --- |
| Core model/composition | commandGroups.js, commandTypes.js, commandNormalize.js, commandRegistry.js, recipeLiveContext.js, recipeRuntimeActionRegistry.js | 1,002 | rora-frontend/src/commands |
| Providers | global, archetype, member, resource, runtime, manifest, registry, Channel Hub, Hearth, Open Hours, Reader, Showcase, Collection Atlas, Discovery Loop | 2,523 | rora-frontend/src/commands/providers |
| **Subtotal** | **20** | **3,525** | wc -l against the current files |

The provider chain is global → archetype → recipe → members → resources → manifest → runtime. A provider failure is caught so the panel can continue with the remaining sources. Evidence: rora-frontend/src/commands/commandRegistry.js::runProviders.

### Direct frontend panel UI

**CONFIRMED:** The directly owned UI is seven files and 3,003 lines:

| File | Lines | Role |
| --- | ---: | --- |
| rora-frontend/src/blocks/features/commandPanelBlock.jsx | 537 | Shell, sections, search, keyboard selection, dispatch, exit |
| rora-frontend/src/blocks/features/commandPanelInsightsSection.jsx | 189 | Owner metrics and recent audit |
| rora-frontend/src/blocks/features/commandPanelMembersSection.jsx | 397 | In-panel roster/search/preview/actions |
| rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx | 1,070 | Resource library and management surface |
| rora-frontend/src/blocks/features/commandPanelResourcePacksPanel.jsx | 351 | Starter-pack browse/preview/import |
| rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx | 186 | Floating shell launcher |
| rora-frontend/src/selfVerseCommandLauncher.css | 273 | Launcher presentation and layout offsets |
| **Subtotal** | **3,003** | |

**CONFIRMED:** The direct Command Panel footprint is therefore 27 files and 6,528 lines. Shared but critical adjacency is much larger: actionSheetBlock.jsx is 2,922 lines, verseNav.jsx is 5,560, Verse.jsx is 589, and the two Resource API cores total 479 lines. Evidence: the files and symbols listed in H.

### Backend

**CONFIRMED ABSENCE:** No dedicated backend Command Panel controller, route family, database table, writer, service, or command-execution endpoint exists. The panel composes shared endpoints under /verses. Evidence: backend-logic/verseArch/verseController.js and its mounted subrouters; no backend command-panel module or route was found.

**CONFIRMED:** A conservative shared-backend adjacency inspected for this map is 24 files and about 29,323 lines. It includes Verse routing/service, control overview, moderation, Resource Core, resource packs, Design Studio, lifecycle, recipe instances, Reader, Showcase, and translation. The size is dominated by backend-logic/verseArch/verseService.js at 19,326 lines; that number is not a claim that the whole file belongs to the panel.

## A2. Route and mount graph

**CONFIRMED:** The protected product route is /verse/:verseName/* in rora-frontend/src/main.jsx. There is no Command Panel route. The panel is an overlay primitive mounted inside the Verse runtime:

1. VerseNav handles OPEN_COMMAND_PANEL by installing overlayOverride type actionSheet with sheet commandPanel. Evidence: rora-frontend/src/verseNav.jsx::OPEN_COMMAND_PANEL.
2. ActionSheetBlock resolves commandPanel to CommandPanelBlock through SHEET_REGISTRY. Evidence: rora-frontend/src/blocks/features/actionSheetBlock.jsx::SHEET_REGISTRY.
3. Verse renders the current overlay through the block system. Evidence: rora-frontend/src/Verse.jsx::overlay rendering and rora-frontend/src/blocks/blockPayload.js::commandPanel/actionSheet registrations.

**CONFIRMED:** Design Studio is the one alternate overlay type launched from a panel command. OPEN_DESIGN_STUDIO installs designStudioRuntime rather than actionSheet, and DesignStudioRuntimeHost lazy-loads the Studio inside the Command Panel-sized plate. Evidence: verseNav.jsx::OPEN_DESIGN_STUDIO; blocks/features/designStudioRuntimeHost.jsx::DesignStudioRuntimeHost.

## A3. Entry points and conditions

| Entry | Who/condition | Result | Confidence and evidence |
| --- | --- | --- | --- |
| Cmd/Ctrl+K | Any mounted Verse component; no input-target exclusion in the listener | Emits OPEN_COMMAND_PANEL | **CONFIRMED:** Verse.jsx::VerseHotkey useEffect |
| Floating terminal launcher | blockMode === self_verse; all roles; absent when manifest explicitly disables the panel | Opens Overview | **CONFIRMED:** Verse.jsx mounts SelfVerseCommandLauncher in all three render branches; selfVerseCommandLauncher.jsx::panelEnabled/openPanel |
| Verse Strip “Command Center” | Any role when that manifest block is present | Opens Overview; owner may see pending-access badge | **CONFIRMED:** verseStripBlock.jsx::openCommandPanel |
| Verse Drawer “Command Center” | Any role when that block is present | Opens Overview | **CONFIRMED:** verseDrawerBlock.jsx::openHubUtility |
| Identity “Manage” | Owner on the self-Verse identity surface | Opens Insights | **CONFIRMED:** verseIdentityBlock.jsx::Manage button |
| Fresh Creator handoff | Newly created Verse with location state freshCreation | Opens Setup after payload hydration | **CONFIRMED:** VerseCreatorFlow.jsx::create completion; verseNav.jsx::freshCreation effect |
| Generation handoff | Generated Reader result entered with freshCreation | Opens Setup | **CONFIRMED:** VerseGenerateFlow.jsx::enterVerse; verseNav.jsx::freshCreation effect |
| Resource/material deep links | Manager affordances in Channel Hub, Reader, Showcase, Collection Atlas, Discovery Loop, Hearth/Open Hours material surfaces | Opens Resources, optionally with create/import/placement focus | **CONFIRMED:** channelResourceShelf.jsx::openManageResources; RecipeResourceMaterials.jsx::openManageResources; recipe runtime handlers |
| Exit attempts outside panel | Enabled self-Verse and EXIT_VERSE origin is not CommandPanelBlock | Opens the panel instead of leaving | **CONFIRMED:** verseNav.jsx::EXIT_VERSE |
| Panel Exit Verse | Any role that can open panel | Navigates to /main/verses with replace | **CONFIRMED:** commandPanelBlock.jsx::exitVerse; verseNav.jsx::EXIT_VERSE |

**CONFIRMED:** The route lock is enabled only after raw payload exists, the canonical mode is self-verse, the manifest has not disabled the panel, and the route is authorized. It seals browser Back until a CommandPanelBlock-originated EXIT_VERSE is handled. Evidence: verseNav.jsx::commandPanelRouteLockEnabled and route-lock useEffect.

**CONFIRMED DRIFT:** The fresh-creation disabled-panel comment says the “always-present global command launcher” remains available, but SelfVerseCommandLauncher returns null when commandPanel.enabled is false and VerseNav refuses OPEN_COMMAND_PANEL. Evidence: verseNav.jsx::freshCreation effect and OPEN_COMMAND_PANEL; selfVerseCommandLauncher.jsx::panelEnabled.

## A4. User-visible top-level structure

**CONFIRMED:** CommandPanelBlock declares exactly 11 sections:

| Order | Key | Visible label | Command groups / data surface | Role |
| ---: | --- | --- | --- | --- |
| 1 | overview | Overview | navigation, verse, other | All |
| 2 | insights | Insights | Dedicated data surface | Owner only |
| 3 | resources | Resources | resources plus dedicated data surface | All panel users; underlying data permissions apply |
| 4 | recipe | Recipe Controls | recipe, owner | All; rows role-gated |
| 5 | analytics | Analytics | stats | All; rows role-gated |
| 6 | support | Support | support | All |
| 7 | members | Members | communication plus dedicated directory | All |
| 8 | moderation | Moderation | moderation | All; rows role-gated |
| 9 | design | Design | design | All; rows role-gated |
| 10 | setup | Setup | setup | All; rows role-gated |
| 11 | diagnostics | Diagnostics | diagnostics | All; rows role-gated |

Evidence: rora-frontend/src/blocks/features/commandPanelBlock.jsx::COMMAND_SECTIONS/visibleSections.

**CONFIRMED:** Owners see all 11 rail entries; non-owners see 10 because only Insights is hidden. Empty command sections remain visible and display “No commands are available in this section yet.” Evidence: CommandPanelBlock::visibleSections and empty-state render.

**CONFIRMED:** A non-empty header query ignores the selected section and searches all command rows. Members, Resources, and Insights render as embedded data surfaces only when their section is active and the global query is empty. Evidence: CommandPanelBlock::sectionedCommands/showDataSection.

**CONFIRMED:** Keyboard behavior is ArrowDown/ArrowUp selection, Enter execution, and Escape close. Enter does not run a hidden row while an embedded data section is active. Evidence: CommandPanelBlock::onKeyDown.

# B — Action inventory

## B0. Execution contract

**CONFIRMED:** A command row is normalized to id, label, description, group, keywords, intent, payload, enabled/visible flags, requiredRole, source, priority, badges, danger, requiresConfirmation, telemetryKey, and status. Evidence: commands/commandNormalize.js::normalizeCommand and commands/commandTypes.js.

**CONFIRMED:** Running a command:

1. refuses missing, disabled, or intent-less rows;
2. closes the panel first;
3. emits the browser-only CustomEvent rora:command-panel:execute;
4. sends the command intent to VerseNav.

Evidence: commandPanelBlock.jsx::runCommand.

**CONFIRMED ABSENCE:** No inspected backend telemetry sink consumes rora:command-panel:execute. The event contains identifiers and metadata but is only a client CustomEvent at this boundary. Evidence: CommandPanelBlock::runCommand and repository search for the event name.

**CONFIRMED DRIFT:** requiresConfirmation is normalized and exposed in the manifest contract, but runCommand never reads it. A provider- or manifest-declared destructive command would execute without a generic panel confirmation layer. Evidence: commandNormalize.js::normalizeCommand; manifestCommands.js::sanitizeManifestCommand; CommandPanelBlock::runCommand.

## B1. Recipe-agnostic and archetype commands

The “authority” column names what the command click actually does. Downstream inline surfaces may perform additional writes after the user acts there.

| Command | Section | Gate | Effect and authority | Scope/evidence |
| --- | --- | --- | --- | --- |
| verse:info — View Verse info | Overview | All | Client navigation to the in-Verse settings route if that route exists; it does not open /verse-settings | Agnostic; globalCommands.js::buildCommands; verseNav.jsx::OPEN_VERSE_INFO |
| command:help — Open command help | Overview | All | Reopens panel with initialQuery help | Agnostic; globalCommands.js; verseNav.jsx::OPEN_COMMAND_HELP |
| comms:focus-composer — Focus composer | Members | All | DOM focus of current chat composer; no backend call | chat_community archetype; archetypeCommands.js; verseNav.jsx::FOCUS_COMPOSER |
| comms:invite — Invite members | Members | Owner | Opens InviteSheet; POST /verses/:id/invites; copy uses Clipboard API | chat_community; archetypeCommands.js; actionSheetBlock.jsx::InviteSheet |
| comms:view-members — View members | Members | All | Opens legacy read-only MemberListSheet | chat_community; archetypeCommands.js; actionSheetBlock.jsx::MemberListSheet |
| nav:open-rules — Open rules / pinned | Overview | All | Opens PinnedPanelSheet from hydrated recipeState; owner may emit UNPIN_MESSAGE | chat_community; archetypeCommands.js; actionSheetBlock.jsx::PinnedPanelSheet; verseNav.jsx::UNPIN_MESSAGE |
| members:open-directory | Members | All self-Verse users | Opens the embedded Members directory | Agnostic self-Verse; memberCommands.js |
| members:moderate | Members | Mod rank | Opens the directory so a target can be selected; target action POSTs /verses/:id/members/:subaccountId/moderate | Agnostic self-Verse; memberCommands.js; CommandPanelMembersSection::moderate; MemberModerationSheet |
| members:report | Members | All self-Verse users | Opens directory; selected target uses POST /verses/:id/moderation/reports | Agnostic self-Verse; memberCommands.js; CommandPanelMembersSection::report |
| resources:open-library | Resources | Member or manager; visitors omitted | Opens embedded Resource Core library | Agnostic self-Verse; resourceCommands.js; CommandPanelResourcesSection |
| resources:search | Resources | Member or manager | Opens library and focuses its search | Agnostic self-Verse; resourceCommands.js; CommandPanelResourcesSection::initialAction |
| resources:storage-note | Resources | Member or manager | Opens library storage/privacy note; no write | Agnostic self-Verse; resourceCommands.js |
| resources:status | Diagnostics | Member or manager | Opens the Resources section with the same storage note, not a distinct diagnostics endpoint | Agnostic self-Verse; resourceCommands.js |
| resources:add | Resources | Mod rank | Opens generic create mode; eventual POST /verses/:id/resources | Agnostic self-Verse; resourceCommands.js; CommandPanelResourcesSection::onCreate |
| resources:add-link | Resources | Mod rank | Opens link create; eventual Resource Core POST | Agnostic self-Verse; same evidence |
| resources:add-text | Resources | Mod rank | Opens text-note create; eventual Resource Core POST | Agnostic self-Verse; same evidence |
| resources:upload-public-file — Upload file | Resources | Mod rank | Opens file/image/PDF upload; eventual multipart POST /verses/:id/resources | Agnostic self-Verse; resourceCommands.js; verseResourcesCore.js::uploadResource |
| resources:import-pack | Resources | Mod rank | Opens starter-pack list/preview/import; POST /verses/:id/resource-packs/:slug/import | Agnostic self-Verse; resourceCommands.js; CommandPanelResourcePacksPanel::importPack |
| design:studio | Design | Exact owner plus server-issued exact descriptor | Embeds Design Studio; Studio uses bootstrap/targets/dry-run/apply routes and reauthorizes server-side | Runtime; runtimeCommands.js; verseNav.jsx::OPEN_DESIGN_STUDIO; designStudioRuntimeHost.jsx |
| runtime:setup-progress | Setup | Exact owner, pending tasks, setup capability | Closes overlay to reveal inline setup surface | Runtime; runtimeCommands.js; verseNav.jsx::OPEN_OWNER_SETUP |

## B2. Channel Hub provider inventory

**CONFIRMED:** Channel Hub combines the chat_community archetype rows above with dynamic room/channel rows and the following recipe provider actions. Evidence for the inventory: rora-frontend/src/commands/providers/channelHubCommands.js::buildCommands.

| Command/action | Section | Gate | Effect and backend authority |
| --- | --- | --- | --- |
| Dynamic “Go to room” row per non-archived room | Overview | All | ENTER_CHAT_ROOM client route/state transition |
| Dynamic “Go to channel” row per active-room channel | Overview | All | SELECT_CHANNEL client route/state transition |
| Request access to this channel | Members | Non-owner with active channel | RequestAccessSheet → POST /verses/:id/channels/:channelId/accessRequests; creates notification only |
| Report this channel | Moderation | All with active channel | ReportTargetSheet → POST moderation report with channel target |
| Report this Verse | Moderation | All | ReportTargetSheet → POST moderation report with verse target |
| Create room | Recipe Controls | Owner | CreateChatroomSheet → POST /verses/:id/rooms |
| Create channel | Recipe Controls | Owner and active room | CreateChannelSheet → POST /verses/:id/rooms/:roomId/channels |
| Edit current room | Recipe Controls | Owner and active room | EditChatroomSheet → PATCH room; nested Archive → DELETE room |
| Edit current channel | Recipe Controls | Owner and active channel | OPEN_CHANNEL_MENU → EditChannelSheet → PATCH /verses/:id/channels/:channelId |
| Open access requests | Recipe Controls | Owner | Reads hydrated recipeState.access_requests; Approve/Deny PATCH /verses/:id/accessRequests/:requestId |
| Customize design | Design | Owner, only while exact Studio binding has not retired legacy | DesignCustomizeSheet → Config Core structured owner operation or legacy PATCH /admin/config |
| Reset design to variant default | Design | Owner, legacy only | Config Core designProfile reset or legacy PATCH /admin/config |
| Open setup checklist | Setup | Owner | Clears overlay to reveal inline OwnerSetupBlock |
| View channel activity | Analytics | Owner/mod plus active channel | VerseStatsSheet → GET /channels/:channelId/analytics for generic Channel Hub |
| View Verse activity overview | Analytics | Owner/mod | VerseStatsSheet → GET /analytics/summary |
| Open moderation queue | Moderation | Mod rank | GET moderation reports; nested report transitions use PATCH moderation report |
| Review restricted channels | Moderation | Owner | Client-only scan of hydrated room/channel read/write policies |
| Open support status | Support | All | Read-only SupportStatusSheet using hydrated support state |
| Open recipe diagnostics | Diagnostics | Owner | Client-only sanitized runtime/manifest snapshot |
| Open audit history | Diagnostics | Owner | GET /verses/:id/audit/events?limit=50 |

**CONFIRMED ABSENCE:** EditChannelSheet saves channel edits but does not expose archive. VerseNav has an ARCHIVE_CHANNEL intent and backend DELETE route used elsewhere, so channel archive is outside the panel path. Evidence: actionSheetBlock.jsx::EditChannelSheet; verseNav.jsx::ARCHIVE_CHANNEL; verseController.js.

**CONFIRMED:** Approving an access request does not grant channel access or alter read/write policy; it only marks the request resolved. Evidence: actionSheetBlock.jsx::AccessRequestsSheet; verseNav.jsx::APPROVE_ACCESS_REQUEST/DENY_ACCESS_REQUEST; verseService.resolveVerseChannelAccessRequestHandler.

## B3. Reader provider inventory

**CONFIRMED:** Reader has up to 11 recipe-specific rows. Most dispatch to the exact mounted Reader runtime generation through recipeRuntimeActionRegistry; the command click itself does not mutate. Evidence: providers/readerCommands.js::buildCommands; commands/recipeRuntimeActionRegistry.js; verseNav.jsx::READER_RUNTIME_ACTION; reader/useReaderRuntime.js.

| Command | Section | Gate | Effect/authority |
| --- | --- | --- | --- |
| Publish a new work | Recipe Controls | Owner | Reader runtime action new-work opens inline composer |
| Open the Reference Shelf | Recipe Controls | All | Reader runtime navigation |
| Add a reference | Resources | Mod rank and resources capability | Reader runtime action opens Resource Core create path |
| Open the Curator page | Recipe Controls | All | Reader runtime navigation |
| Edit archive identity | Recipe Controls | Owner | Opens Reader identity editor; downstream persistence uses owner config/Reader runtime authorities |
| Edit curator profile | Recipe Controls | Owner | Opens curator/subaccount profile editor |
| Open setup checklist | Setup | Owner and setup capability | Reader runtime setup view |
| Share this archive | Overview | All | Reader runtime uses Web Share API or Clipboard API; no backend share write |
| Customize design | Design | Owner, only when exact Studio has not retired legacy | Legacy DesignCustomizeSheet/Config Core path |
| Open archive analytics | Analytics | Mod rank and stats capability | VerseStatsSheet; Reader recipe live context/generic stats surface |
| Report this archive | Moderation | All | Moderation report POST with verse target |

**CONFIRMED:** An exact server-issued Reader Design Studio descriptor adds the generic runtime design:studio command and suppresses reader:design. Evidence: runtimeCommands.js; readerCommands.js::isLegacyRecipeDesignRetired; main/utils/channelHubDesignAuthority.js.

## B4. Showcase Wall provider inventory

**CONFIRMED:** Showcase exposes exactly seven recipe-provider rows; its runtime event listener owns the view changes. Evidence: providers/showcaseCommands.js::buildCommands; verseNav.jsx::SHOWCASE_RUNTIME_ACTION; ShowcaseHost/useShowcaseRuntime and showcaseWallBlock.

| Command | Section | Gate | Effect/authority |
| --- | --- | --- | --- |
| Add a new work | Recipe Controls | Owner | SHOWCASE_RUNTIME_ACTION new-work opens inline composer |
| Open the works | Recipe Controls | All | Switches runtime view |
| Open series | Recipe Controls | All | Switches runtime grouping view |
| Open materials | Recipe Controls | All | Opens wall materials surface |
| Add a material | Resources | Mod rank and resources capability | Runtime redirects into Resource Core create flow |
| Share this wall | Overview | All | Runtime builds local/public URL and uses share/clipboard |
| Open setup checklist | Setup | Owner and setup capability | Opens runtime setup strip |

**CONFIRMED ABSENCE:** Showcase has no provider-owned stats, support, diagnostics, moderation-queue, report-wall, or legacy-design row. An exact Design Studio descriptor can still add the generic design:studio row. Evidence: showcaseCommands.js; runtimeCommands.js.

**CONFIRMED SEAM:** The backend has POST /:id/showcase/share, but the inspected Showcase command handler shares through browser APIs instead of calling that route. Evidence: showcaseCommands.js::share-wall; showcase runtime handler; backend-logic/verseArch/recipes/showcaseRoutes.js.

## B5. Creation-retired provider inventories

These providers remain live for persisted existing instances. Their creation retirement does not remove runtime support. Evidence: recipeProviderRegistry.js; recipeCreationPolicy.cjs header and evaluateRecipeCreationEligibility.

### Hearth

**CONFIRMED:** rora-frontend/src/commands/providers/hearthCommands.js emits:

| Action | Section | Gate | Destination |
| --- | --- | --- | --- |
| Go to live prompt | Recipe Controls | All, live-state gate | FOCUS_RUNTIME_REGION prompt |
| Set/change room mood | Recipe Controls | Mod rank, live-state gate | ambient-band |
| Open Around Now | Recipe Controls | All | presence |
| Drop a note or link | Recipe Controls | All | soft-composer |
| Manage recent drops | Recipe Controls | Mod rank, live-state gate | drop-list |
| Manage pinned focus | Recipe Controls | Mod rank, candidate gate | pinned-drop |
| Open Host Steward | Recipe Controls | Mod rank, availability gate | host-steward |
| Invite people | Members | Owner | Shared InviteSheet |
| View members | Members | All | Shared MemberListSheet |
| Open Hearth analytics | Analytics | Mod rank | VerseStatsSheet with Hearth live context |
| Open support status | Support | All | SupportStatusSheet with Hearth live context |
| Report this room | Moderation | All | Moderation report POST |
| Customize design | Design | Owner | Legacy design sheet |
| Reset design | Design | Owner | Config Core/legacy reset |
| Open setup checklist | Setup | Owner | Inline setup |
| Open recipe diagnostics | Diagnostics | Owner | Read-only diagnostics |
| Open audit history | Diagnostics | Owner | Audit endpoint |

### Open Hours

**CONFIRMED:** rora-frontend/src/commands/providers/openHoursCommands.js emits:

| Action | Section | Gate | Destination |
| --- | --- | --- | --- |
| Go to today’s ritual | Recipe Controls | All, live ritual gate | FOCUS_RUNTIME_REGION ritual |
| Create/edit ritual schedule | Recipe Controls | Owner | cadence-controls |
| Start a ritual now | Recipe Controls | Owner, cadence gate | cadence-controls; actual mutation remains inline |
| Pause/resume/skip cadence | Recipe Controls | Owner, cadence gate | cadence-controls; actual mutation remains inline |
| Feature ritual response | Recipe Controls | Mod rank, response gate | ritual; actual feature button remains inline |
| View This Week | Recipe Controls | All | this-week |
| View archive | Recipe Controls | All, archive gate | archive |
| View streak/rhythm | Recipe Controls | All, streak gate | streak-state |
| View featured response | Recipe Controls | All, feature gate | featured-response |
| View broadcast sampling | Recipe Controls | All; hidden outside broadcast when known | broadcast-sampling |
| Invite people | Members | Owner | Shared InviteSheet |
| View members | Members | All | Shared MemberListSheet |
| Open Open Hours analytics | Analytics | Mod rank | Recipe live-context stats |
| Open support status | Support | All | Recipe support-state read |
| Report this room | Moderation | All | Moderation report POST |
| Customize design / Reset design | Design | Owner | Legacy Config Core/admin-config path |
| Open setup checklist | Setup | Owner | Inline setup |
| Open recipe diagnostics / Open audit history | Diagnostics | Owner | Client snapshot / audit endpoint |

### Collection Atlas

**CONFIRMED:** rora-frontend/src/commands/providers/collectionAtlasCommands.js emits eight rows: Log a new entry (owner), Open the atlas (all), Open the section map (all), Open the source cabinet (member rank), Manage sections (owner), Add a source (mod rank/resources), Share this atlas (all), and Open setup checklist (owner). All recipe actions dispatch COLLECTION_ATLAS_RUNTIME_ACTION to the mounted block; add-source reuses Resource Core and share uses browser sharing. Evidence: collectionAtlasCommands.js; verseNav.jsx::COLLECTION_ATLAS_RUNTIME_ACTION; collectionAtlasBlock.jsx event handler.

### Discovery Loop

**CONFIRMED:** rora-frontend/src/commands/providers/discoveryLoopCommands.js emits eleven rows: New media post (owner), Open Discover, Open Featured, Open Fresh, Open Prompts, Open Signals (all), Feature media (mod rank), Open media library (member rank/resources), Share loop (all), View setup (owner), and Import starter kit (owner/resources). All dispatch DISCOVERY_LOOP_RUNTIME_ACTION; library/import route to Resource Core surfaces. Evidence: discoveryLoopCommands.js; verseNav.jsx::DISCOVERY_LOOP_RUNTIME_ACTION; discoveryLoopBlock.jsx event handler.

## B6. Embedded Insights, Members, and Resources actions

### Insights

**CONFIRMED:** Insights is owner-only and read-only. It GETs /verses/:id/admin/overview and displays member count, post count, active rooms, likes, messages, open reports, last activity, and recent audit entries. The only user operation is load/retry/refresh. Authority is controlOverviewService composed from shared Verse/moderation/audit reads. Evidence: commandPanelInsightsSection.jsx::CommandPanelOverviewSection/load; verseController.js::getVerseControlOverview; controlPlane/controlOverviewService.js.

### Members

**CONFIRMED:** Members seeds from rawPayload.verse.members, refreshes through GET /verses/:id/members, filters locally by name/handle/role, previews safe member fields, and exposes:

- View account → OPEN_CHANNEL_HUB_ACCOUNT for every recipe.
- Invite → InviteSheet, owner only.
- Member tools → MemberModerationSheet, exact owner/mod and never self.
- Report → ReportTargetSheet for non-self targets.

Evidence: commandPanelMembersSection.jsx::CommandPanelMembersSection/openAccount/invite/moderate/report.

**CONFIRMED:** Member moderation actions are mute, unmute, and kick for owner/mod; ban, unban, and set_role are additionally owner-only. Authority is POST /verses/:id/members/:subaccountId/moderate, and the target sheet rechecks role. Evidence: actionSheetBlock.jsx::MemberModerationSheet/availableActions; verseController.js member moderation route; channelHubMemberModerationSchema.js.

**CONFIRMED SEAM:** The “View account” action always invokes the Channel Hub account/profile overlay even when the directory is opened in Reader, Showcase, Hearth, or Open Hours. Evidence: CommandPanelMembersSection::openAccount and verseNav.jsx::OPEN_CHANNEL_HUB_ACCOUNT.

### Resources

**CONFIRMED:** The embedded Resource library supports:

| Action | Gate | Authority |
| --- | --- | --- |
| List/refresh resources | Member or manager | GET /verses/:id/resources |
| Search/filter by type, visibility, active/archive | Member or manager | Client filter after Resource Core list |
| Inspect detail and associations | Member or manager | GET resource and GET resource links |
| Open URL/text metadata | Visibility-authorized viewer | Direct client view/link |
| Open file/image/PDF | Visibility-authorized viewer | GET /resources/:resourceId/access, returning public or signed URL |
| Create link | Manager | POST /resources |
| Create text note | Manager | POST /resources |
| Upload file/image/PDF | Manager | Multipart POST /resources |
| Set visibility owner_only/members/public | Manager | Create/update payload; server validates |
| Edit title/description/visibility | Manager | PATCH /resources/:resourceId |
| Archive | Manager plus confirm | POST /resources/:resourceId/archive |
| Delete | Manager plus confirm | DELETE /resources/:resourceId; backend preserves soft-deleted state |
| Attach to Verse | Manager | POST /resources/:resourceId/links |
| Attach to current channel | Manager | Same link endpoint |
| Attach to Open Hours main | Manager and recipe/focus match | Same link endpoint, scope open_hours/main |
| Attach to Open Hours cadence | Manager and focused cadence | Ownership-validating cadence resource-link route |
| Attach to Hearth main | Manager and recipe/focus match | Generic link endpoint, scope hearth/main |
| Detach association | Manager plus confirm | DELETE resource link |
| Report resource | All viewers who can inspect it | Moderation report sheet/POST |
| Review storage note | All library viewers | Client-only information |
| Browse/preview/import official starter packs | Manager | Resource-pack GET/preview/POST endpoints |

Evidence: commandPanelResourcesSection.jsx::loadResources/onCreate/onSaveEdit/onArchive/onDelete/attach/detach/openFile/reportSelected; verseResourcesCore.js::createVerseResourcesClient; commandPanelResourcePacksPanel.jsx; resourcePacksCore.js.

**CONFIRMED:** Manager aliases in this surface are owner, cohost, co_host, co-host, host, steward, mod, moderator, and admin. Server responses may override the optimistic role-derived canManage/canCreate flags. Evidence: CommandPanelResourcesSection::MANAGER_ROLES/canManage/canCreate.

**CONFIRMED DEFECT SIGNAL:** “Attach Current Channel” is rendered only when currentChannelId exists, but its click calls attach("channel") without passing that id. attach converts the default null scopeId to String(null), so the outgoing scope_id is “null.” The backend outcome was not exercised. Evidence: commandPanelResourcesSection.jsx::currentChannelId/currentChannelLink, Attach Current Channel button, attach.

## B7. Shared action-sheet destinations and nested actions

**CONFIRMED:** The panel can reach these shared destinations; the table includes nested operations that occur after a command opens the destination.

| Destination | Nested operations | Backend/direct authority | Evidence |
| --- | --- | --- | --- |
| InviteSheet | Create expiring invite; copy link; complete setup task best-effort | POST invites; Clipboard API; POST setupTasks/:key/done | actionSheetBlock.jsx::InviteSheet |
| CreateChatroomSheet | Create room | POST rooms | actionSheetBlock.jsx::CreateChatroomSheet |
| EditChatroomSheet | Edit room; archive room with confirm | PATCH/DELETE rooms | actionSheetBlock.jsx::EditChatroomSheet |
| CreateChannelSheet | Create channel in selected room | POST rooms/:roomId/channels | actionSheetBlock.jsx::CreateChannelSheet |
| EditChannelSheet | Edit current channel | PATCH channels/:channelId | actionSheetBlock.jsx::EditChannelSheet |
| RequestAccessSheet | Submit optional note | POST channel accessRequests | actionSheetBlock.jsx::RequestAccessSheet |
| AccessRequestsSheet | Inspect applicant; approve/deny notification | Channel Hub profile overlay; PATCH accessRequest status | actionSheetBlock.jsx::AccessRequestsSheet |
| PinnedPanelSheet | Read pins; owner unpin | Hydrated recipeState; UNPIN_MESSAGE → DELETE pin | actionSheetBlock.jsx::PinnedPanelSheet; verseNav.jsx |
| DesignCustomizeSheet | Pick preset/tokens; Apply; Reset | Config Core structured owner mutation or legacy /admin/config | actionSheetBlock.jsx::DesignCustomizeSheet |
| MemberListSheet | Read hydrated roster | Client-only | actionSheetBlock.jsx::MemberListSheet |
| MemberModerationSheet | mute/unmute/kick/ban/unban/set_role | Dedicated membership moderation endpoint | actionSheetBlock.jsx::MemberModerationSheet |
| SupportStatusSheet | Inspect support rows | Hydrated manifest/live recipe context | actionSheetBlock.jsx::SupportStatusSheet |
| RecipeDiagnosticsSheet | Inspect recipe/runtime/capability snapshot | Client-only, owner-gated | actionSheetBlock.jsx::RecipeDiagnosticsSheet |
| VerseStatsSheet | Change window; reload; inspect local/server metrics | Analytics endpoints or soft-presence live-context endpoints | actionSheetBlock.jsx::VerseStatsSheet |
| ModerationQueueSheet | Filter/reload; view post/account; mark reviewing; dismiss; escalate; resolve; resolve-and-remove resource; restore resource | GET/PATCH moderation reports and shared resource moderation authority | actionSheetBlock.jsx::ModerationQueueSheet |
| RestrictedChannelsSheet | Review non-public policies | Hydrated verseRooms only; no audit endpoint | actionSheetBlock.jsx::RestrictedChannelsSheet |
| ReportTargetSheet | Choose reason/details; submit | POST moderation reports, rate-limited server-side | actionSheetBlock.jsx::ReportTargetSheet; moderationRoutes.js |
| AuditHistorySheet | Reload recent events | GET audit events | actionSheetBlock.jsx::AuditHistorySheet |
| DesignStudioRuntimeHost | bootstrap, select targets, dry run, apply | Dedicated authenticated/rate-limited Design Studio service | designStudioRuntimeHost.jsx; designStudioRoutes.js |

**CONFIRMED DEAD/UNREACHED BUILT-IN SURFACE:** DeferredFeatureSheet remains in SHEET_REGISTRY, but no current built-in provider emits OPEN_DEFERRED_FEATURE. Evidence: actionSheetBlock.jsx::DeferredFeatureSheet/SHEET_REGISTRY; current providers.

**CONFIRMED:** AcceptSuggestedSheet is a live shared sheet for suggested-channel acceptance, but it is reached from recipe UI rather than a current Command Panel provider row. Evidence: actionSheetBlock.jsx::AcceptSuggestedSheet; suggestedChannelsBlock.jsx; channelHubCommands.js.

## B8. Role model and enforcement seams

**CONFIRMED:** Command normalization ranks:

- owner and admin = 3;
- cohost/co_host/co-host/host/steward/mod/moderator = 2;
- member = 1;
- guest/visitor = 0;
- an unknown or missing viewer role defaults to rank 1.

Rows requiring a higher rank remain visible but become disabled. Capability false removes a row. Later duplicate command ids win. Evidence: commandNormalize.js::ROLE_RANK/filterByRole/filterByCapabilities/dedupeCommands.

**CONFIRMED DRIFT:** normalize/filterByRole mutates command objects when disabling them. Evidence: commandNormalize.js::filterByRole.

**CONFIRMED DRIFT:** The shared rank model is broader than several provider/sheet checks:

- Runtime Design Studio and runtime setup require the literal role owner.
- Insights requires literal owner.
- Channel Hub calculates isOwner/isMod from a narrow role set and also stamps enabled before normalization.
- Member moderation and action sheets generally check owner/mod/moderator explicitly.
- Resource management accepts the larger alias set.

Thus admin may rank like owner in normalization while a destination/provider still rejects or disables it; host/steward/cohost rank like mod in normalization but do not consistently satisfy destination checks. Evidence: commandNormalize.js; runtimeCommands.js; commandPanelBlock.jsx::showInsights; channelHubCommands.js; CommandPanelMembersSection; actionSheetBlock.jsx.

**CONFIRMED:** Frontend role gating is presentation only. Shared backend services remain final authority for mutations. Evidence: manifestCommands.js contract comment; Resource Core permissions; Design Studio service owner checks; moderation and Verse service handlers.

# C — Recipe and layout awareness

## C1. Recipe branching

**CONFIRMED:** Recipe selection is registry-driven, not a central recipe switch. buildPanelContext resolves recipe identity in this order:

1. manifest.recipe.key;
2. rawPayload.verse.governance.recipe;
3. rawPayload.verse.recipeKey;
4. manifest.runtime.commandPanel.recipeKey.

Archetype and navigation skin also contain legacy builder_config fallbacks. Evidence: commands/commandRegistry.js::resolveRecipeKey/resolveArchetype/resolveNavigationSkin/buildPanelContext.

**CONFIRMED:** The registered provider keys are channel_hub, hearth, open_hours, reader, showcase_wall, collection_atlas, and discovery_loop. Unknown recipe keys skip only the recipe provider; global, manifest, and runtime providers can still run. Evidence: providers/recipeProviderRegistry.js.

**CONFIRMED:** Member and Resource providers run only when isSelfVerse is true or a recipe key exists. Evidence: commandRegistry.js::runProviders.

## C2. Active recipes

| Recipe | Does panel render? | Recipe-specific coverage | Recon gaps |
| --- | --- | --- | --- |
| Channel Hub | **CONFIRMED yes** for self-Verse manifests with panel enabled | Broadest inventory: navigation, communication, rooms/channels, access, design, setup, analytics, moderation, support, diagnostics/audit | No channel archive in panel edit sheet; restricted-channel review is client-only; access approval does not grant access |
| Reader | **CONFIRMED yes** | 11 max recipe rows plus shared Members/Resources/Insights and optional exact Design Studio | Support and diagnostics capabilities can produce visible empty sections; command registry contract does not enumerate Reader provider rows |
| Showcase Wall | **CONFIRMED yes** | Seven runtime rows plus shared Members/Resources/Insights and optional exact Design Studio | Analytics, support, moderation, diagnostics, and legacy design have no Showcase provider rows despite broad declared capability flags |

Evidence: commandPanelBlock.jsx; recipeProviderRegistry.js; three provider files; compiler diversityCatalog commandPanelCapabilities.

**CONFIRMED:** Reader and Showcase declare navigation/resources/recipe/owner/moderation/support/stats/design/setup/verse/diagnostics true while communication/rooms/channels/chat/gathering/discovery are false. Capabilities only remove rows; they do not synthesize missing rows. This creates legitimate empty sections. Evidence: templateCompiler/diversityCatalog.cjs Reader and Showcase commandPanelCapabilities; commandNormalize.js::filterByCapabilities.

## C3. Manifest-declared commands

**CONFIRMED:** ManifestCommands supports runtime.commandPanel.commands with plain-JSON payload sanitization, group and role normalization, visibility/enabled flags, badges, priority, danger, confirmation metadata, and arbitrary non-empty intent strings. It does not use an intent allowlist. Evidence: providers/manifestCommands.js::validateManifestCommand/sanitizeManifestCommand.

**CONFIRMED ABSENCE:** The current compiler emits commandPanel groups and capabilities but no live commands array. Current recipe commands therefore come from frontend providers, not compiled command payloads. Evidence: templateCompiler/compiler.cjs::runtime.commandPanel.

**CONFIRMED:** COMMAND_SOURCE declares CONTEXT and the UI can badge it, but the provider chain contains no context provider. Evidence: commandTypes.js::COMMAND_SOURCE; commandPanelBlock.jsx::badgeForSource; commandRegistry.js::runProviders.

## C4. Nine layouts

**CONFIRMED:** The active layout catalogs are:

| Recipe | Canonical | Alternatives | Evidence |
| --- | --- | --- | --- |
| Channel Hub | Switchboard | Stage Forward Rail; Community Map | channelHub/presentation/channelHubLayoutCatalog.js and backend channelHub/layoutSelection.js |
| Reader | Ink Archive | Reading Room; Broadsheet | reader/presentation/readerLayoutCatalog.js and backend reader/layoutSelection.js |
| Showcase | Home Rail | Exhibition Promenade; Catalogue Cabinet | showcase/presentation/showcaseLayoutCatalog.js and backend showcase/layoutSelection.js |

**CONFIRMED ABSENCE:** No command provider, registry, normalizer, section, or CommandPanelBlock branch reads a layout id. Command inventory and logic are therefore the same across all nine layouts. Evidence: repository search across rora-frontend/src/commands and commandPanel*.jsx.

**CONFIRMED EXCEPTION:** selfVerseCommandLauncher.css has Channel Hub layout-specific placement selectors for Switchboard and its two alternatives. This changes launcher geometry, not commands or authority. Evidence: selfVerseCommandLauncher.css layout selectors.

## C5. Retired, archived, pinned-legacy, and predefined states

**CONFIRMED:** Hearth, Open Hours, Collection Atlas, and Discovery Loop are creation-retired: existingInstanceEligible is true, while creatorVisible, catalogDiscoverable, migrationTargetEligible, cloneTargetEligible, and defaultSelectable are false. The runtime deliberately does not consume this creation policy. Evidence: recipeCreationPolicy.cjs.

**CONFIRMED:** Archived Verses cannot normally reach the panel because the lifecycle authority makes them non-resolving and non-listed until restore. The panel has no archive/restore command. Evidence: lifecycle/verseLifecycleService.js; main/verseSettings/hooks/useOwnedVerseLifecycle.js; no lifecycle provider row.

**CONFIRMED:** The Command Panel has no pinnedLegacy branch. It can still resolve legacy identity/navigation from builder_config, while the separate lifecycle service explicitly blocks pinned-legacy archive/restore until recovery. Evidence: commandRegistry.js fallbacks; lifecycle/verseLifecycleService.js::loadForLifecycle.

**CONFIRMED:** Predefined Verses do not get the self-Verse launcher or route lock, and member/resource providers are skipped unless recipe/self-Verse identity is present. However, Verse’s hotkey listener is unconditional, and the compiler currently sets commandPanel.enabled true broadly; a hotkey can request the generic global/archetype/manifest/runtime panel unless the manifest opts out. Evidence: Verse.jsx hotkey/launcher mount; commandRegistry.js::runProviders; compiler.cjs::runtime.commandPanel; verseNav.jsx::OPEN_COMMAND_PANEL.

## C6. Old Creator versus generation

**CONFIRMED ABSENCE:** Panel command construction does not branch on creation origin. It reads current manifest/payload/runtime state. Evidence: commandRegistry.js::buildPanelContext.

**CONFIRMED:** Both creation flows use the same freshCreation/open-Setup handoff. VerseCreatorFlow passes the actual created recipe key; VerseGenerateFlow currently hardcodes recipeKey reader. Evidence: VerseCreatorFlow.jsx create completion; VerseGenerateFlow.jsx::enterVerse; verseNav.jsx freshCreation effect.

**CONFIRMED:** Legacy Creator-era builder_config remains a fallback for archetype and navigation skin, and legacy design persistence may still patch builder_config.designProfile when structured Config Core routes are disabled. Evidence: commandRegistry.js::resolveArchetype/resolveNavigationSkin; actionSheetBlock.jsx::DesignCustomizeSheet; verseNav.jsx::RESET_DESIGN_TO_DEFAULT.

# D — Dependencies and boundaries

## D1. Backend authorities touched

**CONFIRMED:** Every backend authority used by the panel is shared platform or recipe infrastructure. None is Command Panel-specific.

| Authority | Panel-facing endpoints or role | Shared or panel-specific | Evidence |
| --- | --- | --- | --- |
| Verse controller/service | admin config/overview, invites, rooms, channels, setup tasks, recipeState, members, pins, suggestions, access requests | Shared | backend-logic/verseArch/verseController.js; verseService.js |
| Control Overview | Owner metrics, moderation readiness, recent audit for Insights | Shared | controlPlane/controlOverviewService.js; commandPanelInsightsSection.jsx |
| Config Core owner mutation | Canonical structured designProfile apply/reset when enabled | Shared | configCore/configCoreRoutes.js/configCoreService.js; frontend ownerConfigMutationAdapter/controller |
| Legacy admin config | PATCH /verses/:id/admin/config with builder_config.designProfile | Shared legacy compatibility edge | verseController.js; verseService.updateVerseAdminConfig; DesignCustomizeSheet |
| Resource Core | Resource CRUD, permission-filtered reads, signed access, placement links, recipe adapters | Shared canonical resource authority | resources/verseResourceRoutes.js/controller.js/service.js/permissions.js/schemas.js |
| Resource packs | Catalog, preview, import, import records | Shared Resource Core extension | resourcePacks routes/controller/service |
| Membership/subaccounts | Roster, Channel Hub profile, member moderation, invite/join | Shared | verseController.js membership routes; channelHub profile service; member moderation route |
| Moderation/reporting | Create/list/transition reports; resource remove/restore; audit; analytics | Shared | moderationRoutes.js; services/verseModerationService.js |
| Design Studio | bootstrap, targets, dry run, apply exact shape contract | Shared production design authority | designStudioRoutes/controller/service/productionContractRegistry |
| Soft-presence recipe reads | Prompt/Hearth/Open Hours live context used for status-gated commands and stats | Shared recipe runtime authorities | commands/recipeLiveContext.js and corresponding backend endpoints |
| Reader runtime | Work/profile/discussion/reference flows after a command enters Reader UI | Shared Reader authority | recipes/readerRoutes.js/readerRuntimeService.js; reader runtime components |
| Showcase runtime | Works/media/discussion/share flows after a command enters Showcase UI | Shared Showcase authority | recipes/showcaseRoutes.js/showcaseRuntimeService.js; Showcase runtime components |
| Lifecycle authority | Archive/restore/list archived outside the panel | Shared new lifecycle authority, not called by panel | lifecycle/verseLifecycleRoutes.js/service.js |

**CONFIRMED:** Moderation report creation is authenticated and rate-limited; list/patch are owner/mod controlled. Audit is owner controlled, and analytics is owner/mod controlled. Evidence: backend-logic/verseArch/moderationRoutes.js route middleware and service calls.

**CONFIRMED:** Design Studio routes are authenticated and independently rate-limited. designStudioService verifies Verse ownership, predefined status, active owner membership, active recipe instance, and exact registered binding instead of trusting the command descriptor. Evidence: designStudioRoutes.js::router; designStudioService.js::authorize/readAuthorizedContext.

**CONFIRMED:** The production Design Studio registry contains Channel Hub, Reader, and Showcase V1/V2 shape contracts. Evidence: designStudio/productionContractRegistry.js::PRODUCTION_SHAPE_CONTRACT_REGISTRY.

## D2. Direct writes versus canonical writers

**CONFIRMED ABSENCE:** No Command Panel component writes directly to Supabase or SQL. Mutations use authenticated HTTP clients and shared server services. Evidence: commandPanel*.jsx, actionSheetBlock.jsx, verseResourcesCore.js, resourcePacksCore.js.

**CONFIRMED:** The panel does directly manipulate non-authoritative browser state:

- window CustomEvents for command telemetry and recipe-runtime bridges;
- DOM focus/scroll;
- Web Share and Clipboard APIs;
- launcher position/collapse localStorage;
- history/route state through VerseNav;
- full-page reload after successful Design Studio apply.

Evidence: CommandPanelBlock::runCommand; verseNav.jsx runtime intent cases; selfVerseCommandLauncher.jsx; designStudioRuntimeHost.jsx.

**CONFIRMED:** Resource writes route through verseResourceService, whose permissions module derives viewer authority and whose service owns soft-delete/moderation/storage behavior. Evidence: verseResourceRoutes.js/controller.js/service.js/permissions.js.

**CONFIRMED:** Lifecycle writes route through verseLifecycleService, which loads the Verse, proves owner authority, guards predefined and pinned-legacy states, changes status through the canonical model writer, and records owner audit. The panel does not call it. Evidence: verseLifecycleService.js::loadForLifecycle/archiveVerse/restoreVerse.

## D3. Canonical config and legacy builder_config

**CONFIRMED:** The panel reads both:

- canonical compiled manifest/runtime state for recipe key, archetype, command capabilities, navigation model, design tokens, and Design Studio descriptor;
- raw legacy builder_config fallbacks for archetype and designProfile.navigationSkin.

Evidence: commands/commandRegistry.js::resolveRecipeKey/resolveArchetype/resolveNavigationSkin/resolveCapabilities; compiler.cjs runtime manifest.

**CONFIRMED:** Legacy DesignCustomizeSheet reads allowedDesignControls and designProfile from the compiled manifest. Persistence uses the structured Config Core client only when structuredConfigRoutesEnabled is true; otherwise it patches builder_config through /admin/config. Evidence: actionSheetBlock.jsx::DesignCustomizeSheet.

**UNVERIFIED:** Whether the structured Config Core route flag is enabled in every deployed environment was not established by this repository-only/no-runtime pass. Evidence boundary: ownerConfigMutationAdapter/controller and configCore rollout flag code were read, but no deployed config or request was probed.

**CONFIRMED DRIFT:** compiler.cjs emits commandPanel.style = rora_admin, but CommandPanelBlock does not read the style field and always renders its single admin class. Evidence: compiler.cjs::runtime.commandPanel; commandPanelBlock.jsx root className.

## D4. Design Studio relationship

**CONFIRMED:** The panel links into and embeds Design Studio; it does not duplicate the Studio’s exact-contract editing machinery.

1. recipeState supplies design_studio only to an eligible owner.
2. runtimeCommands emits design:studio only for an exact descriptor bound to the current Verse.
3. VerseNav compares runtime and command descriptors before mounting.
4. DesignStudioRuntimeHost embeds the lazy Studio in the Command-sized overlay.
5. Studio endpoints reauthorize and apply through canonical Config Core/target authorities.

Evidence: verseService.getVerseRecipeStateHandler; runtimeCommands.js; main/utils/channelHubDesignAuthority.js; verseNav.jsx::OPEN_DESIGN_STUDIO; designStudioRuntimeHost.jsx; designStudioService.js.

**CONFIRMED:** Exact Design Studio eligibility retires the older design command for Channel Hub and Reader, avoiding two advertised design owners. Showcase has no legacy provider design row, so only the exact Studio row appears when eligible. Evidence: channelHubCommands.js/readerCommands.js legacyDesignRetired checks; showcaseCommands.js; runtimeCommands.js.

**CONFIRMED DRIFT:** Some Design Studio service comments describe the production registry as intentionally empty, while productionContractRegistry currently registers six Channel Hub/Reader/Showcase contracts. Evidence: designStudioService.js comments versus productionContractRegistry.js.

## D5. Resource Core, memberships, moderation, and lifecycle relationships

### Resource Core

**CONFIRMED:** Resources is the deepest cross-recipe panel integration. The panel owns the full administrative library, while recipe surfaces consume linked resources through adapters:

- Channel Hub channel shelf;
- Reader Reference Shelf;
- Showcase materials;
- Collection Atlas sources;
- Discovery Loop media library;
- Open Hours main/cadence materials;
- Hearth main materials.

Evidence: CommandPanelResourcesSection; channelResourceShelf.jsx; RecipeResourceMaterials.jsx; verseResourcesCore.js adapters; the relevant recipe blocks.

### Memberships and subaccounts

**CONFIRMED:** The panel does not own membership truth. It reads the canonical Verse membership list and delegates account presentation to the Channel Hub profile overlay and mutations to the dedicated membership moderation endpoint. Evidence: CommandPanelMembersSection; verseController.js membership/moderation routes; channel-hub/profile components.

**CONFIRMED:** The owner often lacks a normal membership row, so CommandPanelMembersSection synthesizes the current viewer into the roster from userSubAccount when absent. Evidence: CommandPanelMembersSection::roster.

### Moderation

**CONFIRMED:** The panel is both an entry point for member-safe reports and an owner/mod review surface. Resource moderation is integrated: a report snapshot can be reviewed, resolved with remove_target, and later restored. Evidence: ReportTargetSheet; ModerationQueueSheet; verseModerationService; verseResourceService moderation writer.

**CONFIRMED:** RestrictedChannelsSheet is not the moderation/audit backend. It is a client scan of hydrated channel policy fields, explicitly noting that no server audit endpoint exists. Evidence: actionSheetBlock.jsx::RestrictedChannelsSheet.

### Lifecycle

**CONFIRMED:** /verse-settings is a separate protected main-app page, not an in-Verse route or panel section. Its “Your Verses” section lists active owned and archived Verses, confirms archive, and restores archived rows. Evidence: main.jsx route; main/verseSettings/VerseSettingsPage.jsx::LIFECYCLE_SECTION; OwnedVerseLifecycleSection.jsx; useOwnedVerseLifecycle.js.

**CONFIRMED:** The lifecycle UI calls GET /verses/mine?scope=owned, GET /verses/archived, POST /verses/:id/archive, and POST /verses/:id/restore. Discard is server-only for generation failure/reroll and is not user-facing. Evidence: useOwnedVerseLifecycle.js; verseLifecycleRoutes.js; verseLifecycleService.js.

**CONFIRMED ABSENCE:** No panel command links to /verse-settings or exposes Verse archive/restore. “View Verse info” navigates to the current Verse’s internal settings surface instead. Evidence: globalCommands.js; verseNav.jsx::OPEN_VERSE_INFO; no lifecycle command/provider.

## D6. Boundary with the main Rora shell

**CONFIRMED:** The shell owns:

- authentication and the /verse/:verseName/* route;
- Verse bootstrap, raw payload, manifest, route state, current user role, rooms, and recipeState;
- overlay hosting and intent routing;
- the self-Verse route lock and final exit to /main/verses;
- the floating launcher.

The panel consumes this context and emits intents; it does not own routing/bootstrap. Evidence: main.jsx; verseNav.jsx; Verse.jsx; verseContext; CommandPanelBlock::useVerse.

**CONFIRMED:** The panel boundary ends when runCommand closes it and emits an intent. Completion, failure messaging, idempotency, audit, refresh, focus restoration, and confirmation are destination-specific rather than governed by a single command execution protocol. Evidence: CommandPanelBlock::runCommand and the heterogeneous VerseNav/action-sheet/runtime handlers.

## D7. Boundary with recipe runtimes

**CONFIRMED:** Four execution shapes cross the panel/runtime seam:

1. **Shared sheet/API:** Channel Hub room/channel/access/design/moderation actions.
2. **Embedded panel/API:** Insights, Members, Resources.
3. **Focus an existing inline control:** Hearth/Open Hours via FOCUS_RUNTIME_REGION.
4. **Dispatch into a mounted recipe runtime:** Reader through generation-scoped recipeRuntimeActionRegistry; Showcase, Collection Atlas, and Discovery Loop through window events.

Evidence: verseNav.jsx intent cases; recipeRuntimeActionRegistry.js; recipe provider files.

**CONFIRMED:** Recipe runtime dispatches can no-op or report unavailable when the target runtime is not mounted. Reader returns a handled result and displays an error toast if unavailable; Showcase/Collection/Discovery window events have no acknowledgement contract. Evidence: verseNav.jsx::READER_RUNTIME_ACTION and three window-event cases.

## D8. Owner actions outside the Command Panel

This is the current owner-surface inventory the deeper V2 pass must account for; it is not a proposal to move them.

### Channel Hub

**CONFIRMED:** Owner actions outside the panel include room/channel selection and controls in channelListBlock/channelStageBlock/chatroomRailBlock, pin/unpin affordances, accept/dismiss suggested channels, invite/design/settings affordances in verseStripBlock and verseDrawerBlock, restricted-composer access entry points, and Channel Hub profile self-edit/member tools. Evidence: the named components; SwitchboardRuntime.jsx and contextControlAdapter.js.

### Reader

**CONFIRMED:** Reader directly owns work creation/editing, work-file staging/upload, feature, archive/restore work, archive identity, curator profile/avatar/favorites, topic/view navigation, and work discussion interactions. These are implemented in ReaderComposer.jsx, ReaderOverlays.jsx, ReaderReferenceShelf.jsx, readerWork.js, useReaderRuntime.js, ReaderView.jsx, and readerRoutes/runtimeService.

### Showcase

**CONFIRMED:** Showcase directly owns work creation/editing, media stage/discard, work feature, share, materials browsing, series navigation, artist/about surfaces, and work discussions. Evidence: ShowcaseComposer.jsx, ShowcaseHost.jsx, ShowcaseWorkView/Plate, ShowcaseMaterialsShelf.jsx, showcaseWork.js/showcaseMedia.js/useShowcaseRuntime.js, showcaseRoutes/runtimeService.

### Other recipe runtimes

**CONFIRMED:** Hearth and Open Hours retain the real prompt, mood, trace, drop, pin, cadence, start/pause/resume/skip, response-feature, archive, and support controls inline in hybridClubLoungeBlock and its recipe children. The panel generally only focuses those controls. Evidence: hearthCommands.js/openHoursCommands.js and hybridClubLoungeBlock.jsx.

**CONFIRMED:** Collection Atlas and Discovery Loop retain entry/media creation, section/lane management, feature/pin behavior, and local runtime navigation in their recipe blocks. Panel commands dispatch into those controls. Evidence: collectionAtlasBlock.jsx; discoveryLoopBlock.jsx and provider event bridges.

### Platform-level owner actions

**CONFIRMED:** Verse creation, generation, reroll/discard, layout choice, lifecycle archive/restore, default/pin/favorite/leave, system settings/overrides, blocks, and badge controls live in Creator/Generate/Main/Verse Settings surfaces rather than the Command Panel. Evidence: VerseCreatorFlow.jsx; VerseGenerateFlow.jsx; VerseSettingsPage.jsx; VerseSystemSection.jsx; OwnedVerseLifecycleSection.jsx and associated hooks.

# E — Age and drift

## E1. Git-history timeline

**CONFIRMED:** The direct panel began in May 2026:

| Date | Commit | Character |
| --- | --- | --- |
| 2026-05-16 | a19c5771 | CommandPanelBlock first appears with recipe repair work |
| 2026-05-18 | 7df7d2cf | Registry-era command work appears alongside subaccounts |
| 2026-06-17 | 54868e9a | Major provider reconstruction; Hearth/Open Hours; live context, sections, members, certification |
| 2026-06-21 to 2026-06-29 | 692571ad, 6143f260, c54f65a2, a450a4c2 | Resource Core and panel Resources/Insights integration |
| 2026-06-26 | 17f0389f | Initial Reader provider/runtime integration |
| 2026-06-30 | 3832c64d | Showcase integration |
| 2026-07-04 | e9d0094f | Collection Atlas provider/runtime |
| 2026-07-09 | 50e9299d | Discovery Loop provider/runtime |
| 2026-08-01 to 2026-08-03 | 2c030330, 9ba86246, 859af60d | Design Studio command/authority work |
| 2026-08-06 to 2026-08-08 | 7be3b9d8, ba569189, 437e7078 | Reader and Showcase logic maturation |
| 2026-08-13 | 6b67948b | Small panel-adjacent fix |
| 2026-08-14 | daf31f44 | Last direct panel-related change; launcher placement for Channel Hub layouts |

Evidence: git log scoped to rora-frontend/src/commands and the direct panel/launcher files.

**CONFIRMED:** At the 2026-08-18 baseline, the last direct Command Panel/launcher commit is four days old, but connected platform authorities changed after it. Evidence: scoped git log; HEAD 5b4b3a97.

## E2. What it predates

“Predates” here means the first Command Panel implementation existed before the named authority or selection system landed.

| System | Predates? | Evidence |
| --- | --- | --- |
| Variant Layer / authority-aware canonical writer cutover | **Yes** | Panel begins May 16/18; Variant Layer Phase 3 commits begin July 13, including 27867a9c |
| Structured Config Core owner routes | **Yes** | Original panel predates July/August Config Core route work; legacy fallback remains in DesignCustomizeSheet |
| Recipe instances | **Yes, narrowly** | Panel May 16/18; recipeInstanceService first added May 26 in 7ff780b8 |
| Design Studio shape-contract authority | **Yes** | Original panel predates August Design Studio; later runtime provider was added |
| Channel Hub layout selection | **Yes** | layoutSelection added Aug 14 in daf31f44 |
| Reader layout selection | **Yes** | added Aug 16 in 4b5fd41c |
| Showcase layout selection | **Yes** | added Aug 16 in e24a4a8c |
| Translation Layer | **Yes** | translation directory introduced Aug 18 in 5b4b3a97 |
| Lifecycle archive/restore authority | **Yes** | lifecycle introduced Aug 18 in e3cdf8d7 |

## E3. Confirmed drift and absence ledger

| Finding | Status | Evidence |
| --- | --- | --- |
| Panel declares 11 sections; self-verse launcher visual spec expects 10 | **CONFIRMED static mismatch** | commandPanelBlock.jsx::COMMAND_SECTIONS; tests/visual/self-verse-command-launcher.spec.ts line asserting count 10 |
| Current exit navigates to /main/verses; visual spec expects /main/feed | **CONFIRMED static mismatch** | verseNav.jsx::EXIT_VERSE; self-verse-command-launcher.spec.ts exit assertion |
| Broad Reader/Showcase capabilities yield visible empty sections | **CONFIRMED** | diversityCatalog.cjs; provider inventories; CommandPanelBlock empty state |
| commandPanel.style rora_admin is emitted but ignored | **CONFIRMED** | compiler.cjs; CommandPanelBlock root class |
| Manifest command channel exists, compiler emits no commands | **CONFIRMED** | manifestCommands.js; compiler.cjs |
| Manifest intents are not allowlisted | **CONFIRMED** | manifestCommands.js::validate/sanitize |
| CONTEXT source is declared/badged but no context provider exists | **CONFIRMED** | commandTypes.js; CommandPanelBlock; commandRegistry.runProviders |
| requiresConfirmation is never enforced by runCommand | **CONFIRMED** | commandNormalize.js; CommandPanelBlock |
| Role aliases differ between normalizer, providers, data surfaces, sheets, and backend | **CONFIRMED** | commandNormalize.js and destination-specific gates |
| Current-channel resource attach drops currentChannelId and sends scope_id “null” | **CONFIRMED client payload defect; backend result UNVERIFIED** | CommandPanelResourcesSection::attach and button handler |
| Showcase fresh/setup path may request initialSection “verse,” which is not a panel section and falls back to Overview | **CONFIRMED** | Showcase runtime setup handler; CommandPanelBlock::resolveInitialSection |
| Disabled-panel fresh-creation comment promises launcher, but launcher/open intent are both disabled | **CONFIRMED** | verseNav freshCreation comment/code; SelfVerseCommandLauncher |
| recipeLiveContext builds duplicate recipeKey properties in a live-state object | **CONFIRMED** | commands/recipeLiveContext.js object construction |
| Provider failures and malformed manifest commands use console.warn instead of repo logger utilities | **CONFIRMED** | commandRegistry.js::runProviders; manifestCommands.js::buildCommands |
| Resource upload command id says upload-public-file though implementation supports private signed access | **CONFIRMED naming drift** | resourceCommands.js; verseResourcesCore.js |
| DeferredFeatureSheet remains but no built-in provider reaches it | **CONFIRMED** | SHEET_REGISTRY and provider search |
| Members “View account” routes every recipe into Channel Hub account UI | **CONFIRMED cross-recipe ownership seam** | CommandPanelMembersSection; VerseNav |
| Command telemetry is browser-only at the inspected boundary | **CONFIRMED absence** | CommandPanelBlock and repository search |
| OPEN_OWNER_SETUP only clears the overlay; it does not select or verify an inline setup target | **CONFIRMED** | verseNav.jsx::OPEN_OWNER_SETUP |
| Design Studio registry comments and live registry contents disagree | **CONFIRMED comment drift** | designStudioService.js; productionContractRegistry.js |
| Support state in Channel Hub provider is read from rawPayload.verse.supportState rather than the normalized context supportState | **CONFIRMED** | channelHubCommands.js::readSupportState/buildCommands; commandRegistry.buildPanelContext |
| Some comments still describe stats/moderation backends as unavailable even though live routes now exist | **CONFIRMED comment/copy drift** | actionSheetBlock.jsx deferred/moderation comments versus moderationRoutes.js |

**CONFIRMED:** No generic completion or result contract ties a command id to eventual success/failure. The panel closes before dispatch, and the destination independently decides whether to toast, refresh, stay open, reload, silently no-op, or return an acknowledgement. Evidence: CommandPanelBlock::runCommand; VerseNav cases; action sheets/runtime handlers.

## E4. Old-Creator assumptions

**CONFIRMED:** The panel is not hard-wired to the old Creator, but compatibility assumptions remain:

- archetype/navigation can fall back to raw builder_config;
- legacy design writes builder_config.designProfile;
- creation handoff depends on location state supplied by both Creator and Generate;
- VerseGenerateFlow labels the handoff recipe as Reader regardless of response detail;
- command availability is driven by current compiled manifest/recipeState rather than a creation-origin marker.

Evidence: commandRegistry.js; DesignCustomizeSheet; VerseCreatorFlow.jsx; VerseGenerateFlow.jsx; verseNav freshCreation effect.

# F — Tests and certification

## F1. Current automated coverage found

### Frontend command contracts

| Test | What it statically/executably covers | Gap observed |
| --- | --- | --- |
| rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs | Provider registry, Channel Hub, Hearth, Open Hours, role/capability filtering, live context, member directory commands, generic resources, duplicate ids | Does not enumerate the active Reader or Showcase provider inventories |
| designStudioCommand.contract.mjs | Exact descriptor gating and Design Studio command emission | Does not certify the full Studio UI/API flow |
| channelHubDesignAuthorityTransition.contract.mjs | Legacy-to-exact-Studio command handoff | Recipe-specific transition coverage |
| verseResources.contract.mjs | Resource client payloads and provider commands | Panel visual/interaction coverage lives elsewhere |
| channelResources.contract.mjs | Channel resource adapter | Not a whole-panel test |
| hearthResources.contract.mjs | Hearth resource adapter | Retired-for-creation recipe only |
| openHoursResources.contract.mjs | Open Hours/cadence adapters | Retired-for-creation recipe only |
| resourcePacks.contract.mjs | Pack client/command contract | Import service coverage is separate |
| verseResourceReporting.contract.mjs | Resource report payload and moderation integration | Not all moderation targets |

### Backend contracts

**CONFIRMED:** Relevant backend coverage includes:

- backend-logic/tests/readerCanonicalRuntimeContract.mjs — Reader canonical runtime/action subset.
- backend-logic/tests/showcaseCommandsContract.mjs — Showcase’s bounded seven command/runtime action contract.
- backend-logic/tests/collectionAtlasCommandsContract.mjs — Collection Atlas command/runtime action contract.
- backend-logic/tests/discoveryLoopCommandsContract.mjs — Discovery Loop command/runtime action contract.
- backend-logic/tests/verseResourcesContract.mjs, verseResourcesEndToEndContract.mjs, verseResourceModerationContract.mjs, and verseResourcePrivateStorageContract.mjs — Resource Core.
- backend-logic/tests/resourcePacksContract.mjs and resourcePackFileBackedContract.mjs — pack authority.
- backend-logic/tests/verseLifecycleAuthority.mjs and verseLifecycleReadPaths.mjs — lifecycle authority and read filtering, but no panel integration because the panel has no lifecycle action.
- Design Studio contract suites under backend-logic/tests/designStudio* and Reader/Showcase shape/layout suites — Studio authority beyond the panel command.

### Visual/browser specs

**CONFIRMED:** Direct or adjacent browser coverage includes:

- rora-frontend/tests/visual/self-verse-command-launcher.spec.ts — launcher, panel open, section rail, Members, Hearth analytics, role visibility, exit.
- resource-packs-command-panel.spec.ts — pack flow in panel.
- verse-resources-command-panel.spec.ts — Resource library.
- verse-resources-channel-hub.spec.ts, verse-resources-hearth.spec.ts, verse-resources-open-hours.spec.ts — resource adapters.
- reader-layout-design-studio.spec.ts and reader-layout-design-studio-apply.spec.ts — Reader Studio entry/apply across layout work.
- channel-hub-layout-selection.spec.ts, channel-hub-alt-layouts.spec.ts, reader-layout-selection.spec.ts, reader-layouts.spec.ts, and showcase-layouts.spec.ts — the nine layout families, though not an explicit command-inventory parity matrix.

## F2. Do they pass now?

**UNVERIFIED:** No test, lint, build, or browser suite was run in this recon. The original brief prohibited execution, and the later user instruction authorized writing this report, not expanding verification scope.

**CONFIRMED STATIC CONFLICTS:** Two current self-verse-command-launcher.spec.ts assertions disagree with current source:

1. the test expects 10 panel section buttons, while CommandPanelBlock declares 11 for an owner;
2. the test expects Exit Verse to land on /main/feed, while VerseNav now routes to /main/verses.

If those assertions are reached unchanged, failure is **INFERRED**. Evidence: self-verse-command-launcher.spec.ts; commandPanelBlock.jsx::COMMAND_SECTIONS; verseNav.jsx::EXIT_VERSE.

## F3. Historical certification evidence

These are historical records, not proof of the current 2026-08-18 tree.

| Report | Date | Recorded result |
| --- | --- | --- |
| docs/reports/platform-context/command-panel-verse-creator-current-state-report.md | 2026-06-17 | Context map; panel described as partial before provider reconstruction |
| docs/reports/platform-reconstruction/command-panel-provider-architecture-report.md | 2026-06-17 | GREEN; 91/0 registry contract, build/lint, certification suites, browser proofs |
| docs/reports/platform-reconstruction/command-panel-live-context-sections-report.md | 2026-06-17 | GREEN; 102/0 registry contract and live-context/section proofs |
| docs/reports/platform-reconstruction/command-panel-final-certification-report.md | 2026-06-17 | GREEN/ALL SYSTEMS GO; 136/0 registry contract plus lint/build/browser/certification |
| docs/reports/platform-reconstruction/command-panel-admin-visual-refinement-report.md | 2026-06-17 | GREEN visual pass; recorded 136/0, build, 3 launcher browser tests, Hearth/Open Hours proofs |
| docs/reports/platform-context/verse-resources-current-state-report.md | 2026-06-20 | Pre-Resource-Core context snapshot; useful age marker, now superseded by later Resource work |
| docs/reports/self-verse-command-panel-exit-route-lock-2026-06-24.md | 2026-06-24 | Recorded launcher/exit/route-lock Playwright, build, lint, and diff-check passes |

**CONFIRMED:** All of the Command Panel GREEN certificates predate at least Reader/Showcase maturation, Collection Atlas, Discovery Loop, Design Studio, all nine layout completion, recipe retirement, translation, and lifecycle work. Evidence: report dates versus git-history table E1.

# G — Recon judgement and deeper-pass questions

## G1. Most surprising finding

**INFERRED JUDGEMENT:** The surprising part is how little “command execution” the Command Panel itself owns. It is a polished client index over several independent interaction systems. Many commands return the user to inline recipe UI, and the most substantial native features are three embedded sections rather than commands. Evidence: CommandPanelBlock::runCommand/data sections; verseNav FOCUS_RUNTIME_REGION and recipe-event cases; Insights/Members/Resources components.

This means the label “control plane” overstates the present architectural center of gravity: the durable authority remains distributed among existing services and recipe runtimes. Evidence: backend authority table D1 and absence of a dedicated backend panel service.

## G2. What would break first if expanded to everything an owner needs?

**INFERRED JUDGEMENT:** The action contract would break before the registry or visual shell. There are already at least four execution models with different acknowledgement, confirmation, permission, idempotency, refresh, audit, failure, and focus behavior. Adding every owner operation as another loose intent would make it difficult to prove that a visible command reaches the correct authority and reaches a known postcondition. Evidence: CommandPanelBlock::runCommand; VerseNav intent switch; action sheets; recipeRuntimeActionRegistry; runtime window events.

The strongest concrete warning signs are unenforced requiresConfirmation, arbitrary manifest intents, mismatched role vocabularies, silent window-event dispatch, browser-only telemetry, and OPEN_OWNER_SETUP’s close-only behavior. Evidence: drift ledger E3.

## G3. Foundation or replacement?

**INFERRED JUDGEMENT:** The existing structure is a credible foundation for discovery and presentation, but not yet a complete foundation for execution assurance.

Foundation-quality pieces:

- provider registry and later-source override model;
- normalization, capability filtering, search, grouping, and section shell;
- embedded Insights/Members/Resources surfaces;
- reuse of server-side Resource, moderation, Config Core, Design Studio, membership, and lifecycle authorities;
- exact Studio descriptor handoff.

Evidence: commandRegistry.js; commandNormalize.js; CommandPanelBlock; embedded section files; authority table D1.

The pieces the deeper pass must independently test rather than assume as foundation are the intent contract, role equivalence, action completeness, confirmation/idempotency semantics, runtime acknowledgement, lifecycle coverage, and recipe/layout/state matrix. Evidence: B0, B8, C, D7, and E3.

## G4. Three highest-value questions for the deep recon

1. **What is the executable intent allowlist and authority proof for every command source?** Trace provider and manifest rows through VerseNav, destination guards, endpoint middleware, service authorization, canonical writer, audit, refresh, and final user-visible result. The arbitrary manifest-intent seam makes this especially important. Evidence starting points: manifestCommands.js; CommandPanelBlock::runCommand; verseNav.jsx.

2. **What is the canonical postcondition contract for a command?** For every execution model, determine confirmation, idempotency, pending state, error propagation, acknowledgement, audit/telemetry, data refresh, overlay/focus restoration, and retry behavior. Evidence starting points: runCommand; actionSheetBlock; recipeRuntimeActionRegistry; DesignStudioRuntimeHost.

3. **Can completeness and safety be mechanically certified across recipe × layout × role × lifecycle × design-authority state?** The matrix should include Channel Hub/Reader/Showcase, all nine layouts, owner/admin/cohost/mod/member/visitor/unknown, active/archived/pinned-legacy/predefined, panel enabled/disabled, and exact-Studio/legacy design. Evidence starting points: provider registry, ROLE_RANK, layout catalogs, lifecycle guards, Design Studio transition contracts.

# H — File inventory

This inventory lists files whose contents were materially inspected for the recon. A broad filename search also enumerated unrelated matches; those are not represented as “read.”

## H1. Brief and historical reports

- docs/parking3.md — controlling questions, confidence rules, A–H output contract, and original read-only scope.
- docs/reports/platform-context/command-panel-verse-creator-current-state-report.md — 2026-06-17 pre-reconstruction baseline.
- docs/reports/platform-reconstruction/command-panel-provider-architecture-report.md — provider-registry and Hearth/Open Hours historical certification.
- docs/reports/platform-reconstruction/command-panel-live-context-sections-report.md — live context and section-rail historical certification.
- docs/reports/platform-reconstruction/command-panel-final-certification-report.md — Members/final June certification and 136/0 record.
- docs/reports/platform-reconstruction/command-panel-admin-visual-refinement-report.md — admin-shell/launcher visual pass and historical verification.
- docs/reports/platform-context/verse-resources-current-state-report.md — pre-Resource-Core context and age marker.
- docs/reports/self-verse-command-panel-exit-route-lock-2026-06-24.md — route-lock and exit behavior history.

## H2. Direct command model

- rora-frontend/src/commands/commandGroups.js — group vocabulary, labels, and priorities.
- rora-frontend/src/commands/commandTypes.js — command source/role/status/default constants.
- rora-frontend/src/commands/commandNormalize.js — normalization, role rank, capability filter, dedupe, sort.
- rora-frontend/src/commands/commandRegistry.js — context resolution and provider composition entry point.
- rora-frontend/src/commands/recipeLiveContext.js — Hearth/Open Hours live read-model reduction and stats/support rows.
- rora-frontend/src/commands/recipeRuntimeActionRegistry.js — generation-scoped Reader runtime dispatch.
- rora-frontend/src/commands/providers/globalCommands.js — universal Verse info/help rows.
- rora-frontend/src/commands/providers/archetypeCommands.js — chat-community baseline rows.
- rora-frontend/src/commands/providers/memberCommands.js — recipe-agnostic Members directory rows.
- rora-frontend/src/commands/providers/resourceCommands.js — Resource library/read/manage/status rows.
- rora-frontend/src/commands/providers/runtimeCommands.js — exact Design Studio and pending setup rows.
- rora-frontend/src/commands/providers/manifestCommands.js — declarative manifest validation/sanitization.
- rora-frontend/src/commands/providers/recipeProviderRegistry.js — seven recipe-provider mappings and labels.
- rora-frontend/src/commands/providers/channelHubCommands.js — dynamic Channel Hub owner/member inventory.
- rora-frontend/src/commands/providers/hearthCommands.js — existing Hearth focus/sheet inventory.
- rora-frontend/src/commands/providers/openHoursCommands.js — existing Open Hours focus/sheet inventory.
- rora-frontend/src/commands/providers/readerCommands.js — Reader runtime and shared-sheet inventory.
- rora-frontend/src/commands/providers/showcaseCommands.js — bounded seven-action Showcase inventory.
- rora-frontend/src/commands/providers/collectionAtlasCommands.js — Collection Atlas runtime inventory.
- rora-frontend/src/commands/providers/discoveryLoopCommands.js — Discovery Loop runtime inventory.

## H3. Direct panel UI and resource clients

- rora-frontend/src/blocks/features/commandPanelBlock.jsx — 11-section shell, search, keyboard, telemetry, execution, exit.
- rora-frontend/src/blocks/features/commandPanelInsightsSection.jsx — owner overview data surface.
- rora-frontend/src/blocks/features/commandPanelMembersSection.jsx — roster/search/preview/actions.
- rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx — Resource Core library and mutations.
- rora-frontend/src/blocks/features/commandPanelResourcePacksPanel.jsx — pack list/preview/import.
- rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx — floating launcher behavior and opt-out.
- rora-frontend/src/selfVerseCommandLauncher.css — launcher visuals and layout-specific geometry.
- rora-frontend/src/api/verseResources.js — browser-bound Resource Core client export.
- rora-frontend/src/api/verseResourcesCore.js — Resource endpoint/payload implementation.
- rora-frontend/src/api/resourcePacks.js — browser-bound pack client export.
- rora-frontend/src/api/resourcePacksCore.js — pack endpoint/payload implementation.
- rora-frontend/src/api/channelResourceShelf.js — resource-report payload and channel shelf helpers.
- rora-frontend/src/api/resourceAdapterShared.js — shared placement labeling/normalization used by Resources.

## H4. Shell, route, overlay, and entry integration

- rora-frontend/src/main.jsx — protected Verse and /verse-settings routes.
- rora-frontend/src/Verse.jsx — hotkey, overlay mounting, recipe render branches, launcher mounting.
- rora-frontend/src/verseNav.jsx — central intent router, route lock, fresh creation, exit, recipe bridges.
- rora-frontend/src/blocks/blockPayload.js — actionSheet, commandPanel, and Design Studio primitive registration.
- rora-frontend/src/blocks/features/actionSheetBlock.jsx — shared sheet registry and destination implementations.
- rora-frontend/src/blocks/features/verseStripBlock.jsx — Command Center, access badge, owner utility entries.
- rora-frontend/src/blocks/features/verseDrawerBlock.jsx — drawer Command Center and owner utilities.
- rora-frontend/src/blocks/features/verseIdentityBlock.jsx — owner Manage → Insights entry.
- rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx — recipe placement-focused Resource entry.
- rora-frontend/src/blocks/features/channelResourceShelf.jsx — Channel Hub Resource entry/report surface.
- rora-frontend/src/blocks/features/channelListBlock.jsx — Channel Hub inline channel controls.
- rora-frontend/src/blocks/features/channelStageBlock.jsx — Channel Hub stage and owner/member affordances.
- rora-frontend/src/blocks/features/chatroomRailBlock.jsx — Channel Hub room rail controls.
- rora-frontend/src/blocks/features/suggestedChannelsBlock.jsx — accept/dismiss suggested-channel flow.
- rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx — Hearth/Open Hours inline command destinations.
- rora-frontend/src/blocks/features/designStudioRuntimeHost.jsx — embedded lazy Studio and apply convergence.
- rora-frontend/src/blocks/features/designStudioBootFrame.jsx — Studio loading boundary.
- rora-frontend/src/main/utils/channelHubDesignAuthority.js — exact descriptor and legacy-retirement checks.
- rora-frontend/src/main/utils/designStudioApplyConvergence.mjs — close/reload convergence after apply.
- rora-frontend/src/main/utils/designStudioOverlayShell.mjs — Studio-in-command plate geometry.

## H5. Recipe runtime and layout surfaces

- rora-frontend/src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx — canonical Channel Hub runtime and outside-panel controls.
- rora-frontend/src/blocks/features/channel-hub/runtime/context/contextControlAdapter.js — Switchboard context/control intent adapter.
- rora-frontend/src/blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js — three Channel Hub layout ids/labels.
- rora-frontend/src/blocks/features/readerArchiveBlock.jsx — Reader recipe root and command-event integration.
- rora-frontend/src/blocks/features/reader/useReaderRuntime.js — Reader runtime commands and owner workflows.
- rora-frontend/src/blocks/features/reader/ReaderComposer.jsx — work creation surface.
- rora-frontend/src/blocks/features/reader/ReaderView.jsx — Reader view navigation/action surface.
- rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx — Reader resources/reference integration.
- rora-frontend/src/blocks/features/reader/parts/ReaderOverlays.jsx — identity/curator/work overlays.
- rora-frontend/src/blocks/features/reader/readerWork.js — Reader work payload/action adapter.
- rora-frontend/src/blocks/features/reader/presentation/readerLayoutCatalog.js — three Reader layout ids/labels.
- rora-frontend/src/blocks/features/showcaseWallBlock.jsx — Showcase recipe root and event bridge.
- rora-frontend/src/blocks/features/showcase/ShowcaseHost.jsx — Showcase runtime host/actions.
- rora-frontend/src/blocks/features/showcase/useShowcaseRuntime.js — Showcase runtime state and owner workflows.
- rora-frontend/src/blocks/features/showcase/ShowcaseComposer.jsx — work creation/edit surface.
- rora-frontend/src/blocks/features/showcase/ShowcaseMaterialsShelf.jsx — Resource Core materials surface.
- rora-frontend/src/blocks/features/showcase/ShowcaseWorkPlate.jsx — work summary/feature surface.
- rora-frontend/src/blocks/features/showcase/ShowcaseWorkView.jsx — work detail owner/member actions.
- rora-frontend/src/blocks/features/showcase/showcaseWork.js — work API adapter.
- rora-frontend/src/blocks/features/showcase/showcaseMedia.js — media staging/access adapter.
- rora-frontend/src/blocks/features/showcase/presentation/showcaseLayoutCatalog.js — three Showcase layout ids/labels.
- rora-frontend/src/blocks/features/collectionAtlasBlock.jsx — Collection Atlas event bridge and inline actions.
- rora-frontend/src/blocks/features/discoveryLoopBlock.jsx — Discovery Loop event bridge and inline actions.

## H6. Creator, settings, lifecycle, and frontend config

- rora-frontend/src/pages/VerseCreatorFlow.jsx — active recipe/layout creation and fresh panel handoff.
- rora-frontend/src/pages/VerseGenerateFlow.jsx — generation entry and Reader-tagged fresh handoff.
- rora-frontend/src/pages/VerseSettings.jsx — /verse-settings page entry.
- rora-frontend/src/main/verseSettings/VerseSettingsPage.jsx — system/joined/lifecycle/block settings composition.
- rora-frontend/src/main/verseSettings/components/OwnedVerseLifecycleSection.jsx — archive confirmation and restore UI.
- rora-frontend/src/main/verseSettings/components/VerseSystemSection.jsx — non-panel Verse owner/system controls.
- rora-frontend/src/main/verseSettings/hooks/useOwnedVerseLifecycle.js — lifecycle reads and mutation client.
- rora-frontend/src/main/verseSettings/verseSettingsRegistry.js — settings-section registry.
- rora-frontend/src/main/verseSettings/lib/verseSettingsRegistry.js — registry helpers/normalization.
- rora-frontend/src/verses/configCore/ownerConfigMutationAdapter.js — structured owner-operation payload adapter.
- rora-frontend/src/verses/configCore/ownerConfigMutationController.js — Config Core client dispatch/retry boundary.

## H7. Compiler, policy, and backend layout selection

- backend-logic/verseArch/templateCompiler/compiler.cjs — manifest commandPanel contract, routes, and recipe runtime compilation.
- backend-logic/verseArch/templateCompiler/diversityCatalog.cjs — recipe capabilities/setup declarations.
- backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs — creator-facing recipes/capabilities/presentation metadata.
- backend-logic/verseArch/templateCompiler/recipeCreationPolicy.cjs — four creation-retired recipes and existing-instance posture.
- backend-logic/verseArch/channelHub/layoutSelection.js — canonical/alternative Channel Hub layout authority.
- backend-logic/verseArch/reader/layoutSelection.js — Reader layout authority.
- backend-logic/verseArch/showcase/layoutSelection.js — Showcase layout authority.

## H8. Shared backend authorities

- backend-logic/verseArch/verseController.js — /verses route assembly and shared panel-facing endpoints.
- backend-logic/verseArch/verseService.js — large shared Verse handler/service surface and recipeState.
- backend-logic/verseArch/controlPlane/controlOverviewService.js — Insights overview composition.
- backend-logic/verseArch/controlPlane/ownerAuditService.js — durable owner/audit records used by shared authorities.
- backend-logic/verseArch/moderationRoutes.js — report, queue, audit, analytics routes and middleware.
- backend-logic/verseArch/services/verseModerationService.js — report transitions/resource resolution authority.
- backend-logic/verseArch/resources/verseResourceRoutes.js — Resource Core routes.
- backend-logic/verseArch/resources/verseResourceController.js — Resource Core HTTP handlers.
- backend-logic/verseArch/resources/verseResourceService.js — canonical Resource reads/writes/storage/moderation.
- backend-logic/verseArch/resources/verseResourcePermissions.js — Resource viewer/manager permission derivation.
- backend-logic/verseArch/resources/verseResourceSchemas.js — Resource input/placement validation.
- backend-logic/verseArch/resourcePacks/resourcePackRoutes.js — pack routes.
- backend-logic/verseArch/resourcePacks/resourcePackController.js — pack HTTP handlers.
- backend-logic/verseArch/resourcePacks/resourcePackService.js — pack catalog/preview/import authority.
- backend-logic/verseArch/configCore/configCoreRoutes.js — structured config endpoints.
- backend-logic/verseArch/configCore/configCoreService.js — structured canonical config mutation authority.
- backend-logic/verseArch/configCore/rolloutFlags.js — structured-route rollout posture.
- backend-logic/verseArch/services/recipeInstanceService.js — canonical persisted recipe identity/runtime.
- backend-logic/verseArch/designStudio/designStudioRoutes.js — authenticated/rate-limited Studio endpoints.
- backend-logic/verseArch/designStudio/designStudioController.js — Studio HTTP boundary.
- backend-logic/verseArch/designStudio/designStudioService.js — exact owner/binding authorization and apply.
- backend-logic/verseArch/designStudio/productionContractRegistry.js — Channel Hub/Reader/Showcase V1/V2 registry.
- backend-logic/verseArch/recipes/readerRoutes.js — Reader runtime/profile/work/discussion routes.
- backend-logic/verseArch/recipes/readerRuntimeService.js — Reader canonical runtime and mutation authority.
- backend-logic/verseArch/recipes/showcaseRoutes.js — Showcase runtime/work/media/share/discussion routes.
- backend-logic/verseArch/recipes/showcaseRuntimeService.js — Showcase canonical runtime and mutation authority.
- backend-logic/verseArch/lifecycle/verseLifecycleRoutes.js — archive/restore/list-archived routes.
- backend-logic/verseArch/lifecycle/verseLifecycleService.js — owner lifecycle guards/writer/audit.
- backend-logic/verseArch/translation/translationRoutes.js — generation/reroll boundary and lifecycle discard integration.

## H9. Tests and visual specifications

- rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs — primary command registry contract.
- rora-frontend/src/commands/__tests__/designStudioCommand.contract.mjs — exact Studio command gate.
- rora-frontend/src/commands/__tests__/channelHubDesignAuthorityTransition.contract.mjs — design authority transition.
- rora-frontend/src/commands/__tests__/verseResources.contract.mjs — Resource client/provider contract.
- rora-frontend/src/commands/__tests__/channelResources.contract.mjs — channel adapter contract.
- rora-frontend/src/commands/__tests__/hearthResources.contract.mjs — Hearth resource adapter.
- rora-frontend/src/commands/__tests__/openHoursResources.contract.mjs — Open Hours resource adapters.
- rora-frontend/src/commands/__tests__/resourcePacks.contract.mjs — frontend pack contract.
- rora-frontend/src/commands/__tests__/verseResourceReporting.contract.mjs — resource reporting contract.
- backend-logic/tests/readerCanonicalRuntimeContract.mjs — Reader canonical runtime.
- backend-logic/tests/showcaseCommandsContract.mjs — Showcase seven-action command contract.
- backend-logic/tests/collectionAtlasCommandsContract.mjs — Collection Atlas command contract.
- backend-logic/tests/discoveryLoopCommandsContract.mjs — Discovery Loop command contract.
- backend-logic/tests/verseResourcesContract.mjs — Resource backend contract.
- backend-logic/tests/verseResourcesEndToEndContract.mjs — Resource end-to-end contract.
- backend-logic/tests/verseResourceModerationContract.mjs — Resource moderation contract.
- backend-logic/tests/verseResourcePrivateStorageContract.mjs — signed/private storage contract.
- backend-logic/tests/resourcePacksContract.mjs — pack service contract.
- backend-logic/tests/resourcePackFileBackedContract.mjs — file-backed pack contract.
- backend-logic/tests/verseLifecycleAuthority.mjs — lifecycle mutation authority.
- backend-logic/tests/verseLifecycleReadPaths.mjs — archived/discarded read filtering.
- rora-frontend/tests/visual/self-verse-command-launcher.spec.ts — primary panel/launcher browser proof and current static mismatches.
- rora-frontend/tests/visual/resource-packs-command-panel.spec.ts — panel pack browser flow.
- rora-frontend/tests/visual/verse-resources-command-panel.spec.ts — panel Resource browser flow.
- rora-frontend/tests/visual/verse-resources-channel-hub.spec.ts — Channel Hub resource shelf.
- rora-frontend/tests/visual/verse-resources-hearth.spec.ts — Hearth resources.
- rora-frontend/tests/visual/verse-resources-open-hours.spec.ts — Open Hours resources.
- rora-frontend/tests/visual/channel-hub-layout-selection.spec.ts — Channel Hub layout selection.
- rora-frontend/tests/visual/channel-hub-alt-layouts.spec.ts — Channel Hub alternatives.
- rora-frontend/tests/visual/reader-layout-selection.spec.ts — Reader layout selection.
- rora-frontend/tests/visual/reader-layouts.spec.ts — Reader layout rendering.
- rora-frontend/tests/visual/reader-layout-design-studio.spec.ts — Reader layout/Studio browser boundary.
- rora-frontend/tests/visual/reader-layout-design-studio-apply.spec.ts — Reader Studio apply convergence.
- rora-frontend/tests/visual/showcase-layouts.spec.ts — Showcase layout rendering.

## Closing state

**CONFIRMED:** This report changes only docs/reports/command-panel-scoping-recon-2026-08-18.md. The pre-existing modification to docs/parking3.md remains outside this agent’s changes. No implementation issue above was fixed, partially fixed, or deferred by this pass; every item is recon evidence for the next-stage dissection.
