# Command Panel deep architectural recon

`doc_key='command_panel_deep_recon'`  
Date: 2026-08-18  
Grounding commit: `5b4b3a97` (`translation layer stable for now`)  
Controlling brief: `docs/parking2.md`  
Scope: read-only architecture, execution, authority, data, destructive-semantics, integration, and certification recon. No application code, database state, deployment state, or tests were changed.

## Executive decision

**INFERRED — BUILD ON THE CATALOGUE AND SURFACES; REPLACE THE EXECUTION SEAM.** The provider registry, normalization/dedupe pipeline, section shell, and the Insights/Members/Resources embedded surfaces are useful foundations. The current `runCommand` → free-form intent path is not safe to extend as the operational terminal described by the owner. It closes the panel before execution, accepts any intent string, enforces no confirmation, has no common acknowledgement or postcondition, restores no focus, and cannot represent partial success. Evidence: `rora-frontend/src/commands/commandRegistry.js::runProviders/getVerseCommands`, `rora-frontend/src/commands/commandNormalize.js::normalizeCommand`, `rora-frontend/src/blocks/features/commandPanelBlock.jsx::runCommand`, and `rora-frontend/src/verseNav.jsx::handleIntent`.

**CONFIRMED — V2 IS A SYSTEMS PROJECT IF ITS SCOPE MATCHES THE OWNER'S DESCRIPTION.** A safer and more complete command catalogue is a surface project. Durable long-term analytics, adaptive learning attached to an individual Verse, enforced cooldowns, member-contribution erasure, subsystem attachment, and platform escalation are not panel features waiting to be exposed; they need new or extended data models, services, authorities, and lifecycle rules. Evidence: `backend-logic/verseArch/controlPlane/controlOverviewService.js::buildOwnerControlOverview`, `backend-logic/verseArch/services/verseAnalyticsService.js`, `backend-logic/verseArch/selfVerseSignals/selfVerseSignalService.js`, `backend-logic/verseArch/lifecycle/verseLifecycleService.js`, and the repository-wide absence checks recorded in E and F.

**CONFIRMED — THE MOST IMPORTANT CURRENT SAFETY FAILURE IS FALSE COMPLETION.** The worst concrete instance is moderation report resolution: `patchReport` deliberately treats Resource Core removal failure as non-fatal, the route omits `resourceModeration` from its response, and the sheet reloads a now-resolved report. An operator can therefore see “resolved” while the reported resource remains visible, with no warning. The same architectural weakness appears more generally in fire-and-forget runtime events, swallowed setup errors, and read failures rendered as valid zeroes. Evidence: `backend-logic/verseArch/services/verseModerationService.js::patchReport/applyResourceResolution`, `backend-logic/verseArch/moderationRoutes.js` PATCH handler, and `rora-frontend/src/blocks/features/actionSheetBlock.jsx::ModerationQueueSheet.act`.

### Confidence notation

- **CONFIRMED**: directly established from current source, executable test output, or both.
- **INFERRED**: a conclusion follows from confirmed mechanics but was not exercised against production data.
- **UNVERIFIED**: depends on external/runtime state not available in this pass.

Citation convention: `path::symbol` names the exact implementation point. Where a dense table uses a unique basename, its full repository path is listed in K; multi-file families are named explicitly there as well.

### Baseline and preservation

**CONFIRMED:** The worktree was already dirty before this report: `docs/parking2.md` and `docs/parking3.md` were modified, and `docs/reports/command-panel-scoping-recon-2026-08-18.md` was untracked. They were treated as user work and not modified. The only authored source artifact from this pass is this report. Evidence: pre-pass `git status --short`.

**CONFIRMED EXECUTION SIDE EFFECT:** The mandated browser specs rewrote 29 tracked screenshot/measurement evidence outputs under `docs/reports/platform-reconstruction/` and `docs/reports/self-verse-variant-layer/`. Those are generated test artifacts, not manual edits; no application or test source file changed. They are intentionally disclosed and were not reverted with a state-changing Git command. Evidence: post-run `git status --short` and `git diff --name-only -- rora-frontend backend-logic docs/reports`.

# A — Execution contract

## A1. What the common command path guarantees

**CONFIRMED:** Command discovery has a coherent contract; command execution does not. Providers are called in global → archetype → recipe → members → resources → manifest → runtime order, each row is normalized, capability/role filtered, deduped with later source winning, and sorted. Provider exceptions are isolated. Evidence: `rora-frontend/src/commands/commandRegistry.js::runProviders/getVerseCommands` and `rora-frontend/src/commands/commandNormalize.js`.

**CONFIRMED:** For an enabled row, `CommandPanelBlock.runCommand` immediately closes the overlay, emits a browser-only `rora:command-panel:execute` telemetry event, and calls `emitIntent` with the row's string `intent` and object `payload`. It does not inspect `danger` or `requiresConfirmation`, await an acknowledgement, attach an idempotency key, retain pending state, verify a postcondition, or restore focus. A disabled button is protected by the DOM `disabled` attribute, not by `runCommand` itself. Evidence: `rora-frontend/src/blocks/features/commandPanelBlock.jsx::runCommand` and `rora-frontend/src/commands/commandNormalize.js::normalizeCommand`.

**CONFIRMED:** Four destination shapes remain materially different:

1. VerseNav opens a shared sheet; that sheet may call an HTTP API.
2. The panel renders an embedded surface which calls an HTTP API directly.
3. VerseNav focuses or selects existing inline UI.
4. VerseNav dispatches into a mounted recipe runtime, either through the Reader generation registry or a fire-and-forget window event.

Evidence: `rora-frontend/src/verseNav.jsx::handleIntent`, `actionSheetBlock.jsx::SHEET_REGISTRY`, `commandPanelMembersSection.jsx`, `commandPanelResourcesSection.jsx`, `recipeRuntimeActionRegistry.js`, `readerArchiveBlock.jsx`, and `showcaseWallBlock.jsx`.

## A2. Representative end-to-end traces

These traces cover every execution shape implemented by the three active recipes. “N/A” is meaningful: not every recipe implements every shape.

| Recipe / command | Complete trace and actual authority | Result contract |
| --- | --- | --- |
| Channel Hub — `owner:create-room` (sheet + API) | **CONFIRMED:** `channelHubCommands.buildCommands` → `CommandPanelBlock.runCommand` → `OPEN_CHATROOM_CREATE_SHEET` → `VerseNav.handleIntent` → `CreateChatroomSheet` → `POST /verses/:id/rooms` → `requireAuth` at the Verse router → `verseService.createVerseRoomHandler` → `_requireVerseOwner` checks canonical `verses.owner_user_id` → `verseModel.insertVerseRoom`; private rooms then call `addRoomMember`; a Verse audit is written best-effort. | Non-idempotent. The sheet shows inline failure and closes/refreshes rooms on success. If private-room membership insertion fails after the room insert, there is no rollback: the request fails but a room may remain. The panel trigger's focus is not restored. Evidence: `channelHubCommands.js`, `verseNav.jsx`, `actionSheetBlock.jsx::CreateChatroomSheet`, `verseService.js::createVerseRoomHandler`, `verseModel.js` room writers. |
| Channel Hub — `comms:focus-composer` (focus inline UI) | **CONFIRMED:** `archetypeCommands.buildCommands` → `runCommand` → `FOCUS_COMPOSER` → next-tick query for `.v-chat-compose input/textarea` → `.focus()`. No HTTP or durable authority is involved. | If the composer is absent, the selector returns null and nothing is shown. Success is also unacknowledged. Layout/route compatibility is accidental. Evidence: `archetypeCommands.js` and `verseNav.jsx::FOCUS_COMPOSER`. |
| Channel Hub — `resources:add` (embedded panel + API) | **CONFIRMED:** row reopens `OPEN_COMMAND_PANEL {initialSection:'resources', resourceAction:'create'}` → `CommandPanelResourcesSection` → Resource client → `POST /verses/:id/resources` → `requireAuth` → Resource service `loadContext` → active membership plus `RESOURCE_MANAGER_ROLES` → type/storage validation → resource row/storage writer → owner-audit event best-effort. | Create is non-idempotent except managed profile intake and pack-specific paths. Errors are displayed in the embedded form. If optional placement attachment fails after creation, the service returns the resource as success without the link or a warning, so partial failure is invisible. Evidence: `resourceCommands.js`, `commandPanelResourcesSection.jsx`, `verseResourcesCore.js`, `verseResourceRoutes.js`, `verseResourceService.js::createResource`, `verseResourcePermissions.js`. |
| Reader — `reader:new-work` (generation-scoped runtime dispatch) | **CONFIRMED:** `readerCommands.buildCommands` → `runCommand` → `READER_RUNTIME_ACTION` → `VerseNav.handleIntent` → `dispatchReaderRuntimeAction` → the exact `(recipe, verse, generation)` handler registered by `readerArchiveBlock/useReaderRuntime` → composer view. Final publication is a separate submit through Reader's runtime client/service, whose service derives canonical owner/member access. | Dispatch returns `{handled, reason}`; VerseNav shows a toast if the Reader runtime is unavailable. Replayed identical `dispatchId` values are suppressed in a 128-entry set, but VerseNav generates a fresh id for each click, so double-clicks are not deduped. Opening the composer is acknowledged only internally; final publication has its own form result, not a command result. Evidence: `readerCommands.js`, `recipeRuntimeActionRegistry.js`, `verseNav.jsx::READER_RUNTIME_ACTION`, `readerArchiveBlock.jsx`, `useReaderRuntime.js`, `readerRuntimeService.js`. |
| Reader — `reader:stats` / `reader:report-archive` (sheet + API) | **CONFIRMED:** the former opens `VerseStatsSheet`, GETs `/analytics/summary`, and is backend owner/mod gated; the latter opens `ReportTargetSheet`, POSTs `/moderation/reports`, and is active-member/canonical-owner gated with a 10/hour rate limit. | Stats read errors can render as live zeroes (see F). Report creation inserts report then action, deleting the report if the action insert fails; user sees success/error. Neither restores the command trigger's focus. Evidence: `readerCommands.js`, `actionSheetBlock.jsx::VerseStatsSheet/ReportTargetSheet`, `moderationRoutes.js`, `verseModerationService.js::createReport`, `verseAnalyticsService.js`. |
| Reader — embedded Members/Resources/Insights | **CONFIRMED:** the shared embedded sections run for Reader because it has recipe identity. Members and Resources call their canonical APIs; Insights is owner-only and calls `/admin/overview`. | Their local loading and error states are stronger than `runCommand`, but they inherit role drift. “View account” is broken for Reader because it calls the Channel Hub-only profile service and receives 409. Evidence: `commandRegistry.js::runProviders`, the three `commandPanel*Section.jsx` files, and `profileService.js::getChannelHubMemberProfile`. |
| Showcase — `showcase:new-work` (window event) | **CONFIRMED:** `showcaseCommands.buildCommands` → `runCommand` → `SHOWCASE_RUNTIME_ACTION` → `VerseNav.handleIntent` → `window.dispatchEvent('rora:showcase-action')` → `showcaseWallBlock/ShowcaseHost` listener → composer view; final create uses Showcase runtime API/service authorization. | The window dispatch has no listener count, acknowledgement, rejection, or postcondition. When the wall is not mounted, the event disappears and the user sees nothing. Double dispatch can open/re-enter UI; final create is independently non-idempotent. Evidence: `showcaseCommands.js`, `verseNav.jsx::SHOWCASE_RUNTIME_ACTION`, `showcaseWallBlock.jsx`, `ShowcaseHost.jsx`, `useShowcaseRuntime.js`, `showcaseRuntimeService.js`. |
| Showcase — `showcase:add-material` (event → embedded panel) | **CONFIRMED:** the window listener maps `add-material` to `OPEN_COMMAND_PANEL {initialSection:'resources', resourceAction:'create'}`; Resource Core then owns authorization and persistence. | If mounted, it inherits Resource Core behavior. If unmounted, it silently disappears. This exact bridge has drifted from the static Showcase contract suite (G). Evidence: `showcaseCommands.js`, `ShowcaseHost.jsx::handleRuntimeAction`, `commandPanelResourcesSection.jsx`. |
| Showcase — sheet/API operations | **CONFIRMED N/A at provider level:** Showcase emits no stats, moderation queue, report, support, diagnostics, audit, or legacy-design row despite manifest capabilities that can leave those section tabs visible. Shared embedded Members/Resources/Insights still exist. | This is a completeness asymmetry, not an alternative execution guarantee. Evidence: `showcaseCommands.js`, `commandPanelBlock.jsx::COMMAND_SECTIONS`, and D3. |
| All active recipes — `design:studio` | **CONFIRMED:** `runtimeCommands` emits only from an exact server descriptor → VerseNav opens `DesignStudioRuntimeHost` → bootstrap/dry-run/apply APIs → backend requires canonical owner, active owner membership, active exact recipe instance, matching registered contract and binding → Config Core canonical mutation → apply host closes and performs full reload. | Strongest path inspected: server authorization, stale revision/binding checks, dry run, canonical write, and reload convergence. Focus is explicitly restored to the launcher by the Studio host. Testing and sealed bindings work; absent/suspended do not emit. Evidence: `runtimeCommands.js`, `channelHubDesignAuthority.js`, `designStudioRuntimeHost.jsx`, `designStudioService.js`, `designStudioBindingService.js`, `designStudioDefaultBindingPolicy.js`. |

## A3. Every command: property matrix

Rows group commands only when every named id has the same execution and assurance properties. Dynamic `nav:room:<id>` and `nav:channel:<id>` are explicitly included. “Audit” means a durable server audit, not the browser telemetry event.

| Commands | Destination / authority | Confirm | Ack, failure, idempotency, audit, refresh, focus |
| --- | --- | --- | --- |
| `verse:info` | **CONFIRMED:** client navigation to manifest `settings` route; no backend write. | N/A | Silent no-op if the route is absent. No audit/ack/focus return. `globalCommands.js`; `verseNav.jsx::OPEN_VERSE_INFO`. |
| `command:help` | **CONFIRMED:** reopens the same panel with query `help`. | N/A | Locally deterministic, no audit. Focus goes to panel search, not the original trigger. `globalCommands.js`; `verseNav.jsx::OPEN_COMMAND_HELP`. |
| `comms:focus-composer` | **CONFIRMED:** best-effort DOM focus. | N/A | Silent when absent; repeat harmless; no audit/ack/return. `archetypeCommands.js`; `verseNav.jsx::FOCUS_COMPOSER`. |
| `comms:invite` | **CONFIRMED:** Invite sheet → owner-only client view → authenticated owner backend creates an invite. | No | Non-idempotent; backend limits recent invites; inline result/link or error; no durable Verse audit found; no generic focus return. `archetypeCommands.js`; `actionSheetBlock.jsx::InviteSheet`; `verseService.js` invite handler. |
| `comms:view-members`, `members:open-directory`, `members:moderate`, `members:report` | **CONFIRMED:** open shared roster/directory. The row performs no moderation/report itself; selection opens later destinations. | N/A at row | Deterministic UI open. Member actions have their own API behavior below. No row-level audit/ack/focus return. `archetypeCommands.js`; `memberCommands.js`; `commandPanelMembersSection.jsx`. |
| `nav:open-rules` | **CONFIRMED:** local route/navigation intent. | N/A | No write/audit; silent if destination route is unavailable; no focus return. `archetypeCommands.js`; `verseNav.jsx`. |
| `resources:open-library`, `resources:search`, `resources:storage-note`, `resources:status`, `resources:add`, `resources:add-link`, `resources:add-text`, `resources:upload-public-file`, `resources:import-pack` | **CONFIRMED:** reopen embedded Resource section; final reads/writes are authenticated and service-authorized from active membership. | The row does not confirm. Embedded archive/delete/detach do. Create does not. | UI shows ordinary API errors. Create+attach partial failure is hidden. Generic create is non-idempotent; link attach is idempotent; pack import has its own idempotency contract. Resource mutations write owner-audit best-effort and refetch locally. No trigger focus return. `resourceCommands.js`; `commandPanelResourcesSection.jsx`; Resource Core files. |
| `design:studio` | **CONFIRMED:** exact Studio path described in A2. | Apply has Studio review; command row itself does not confirm. | Strong ack and server revalidation; canonical Config Core audit; full reload; explicit launcher focus restoration. `runtimeCommands.js`; Design Studio files. |
| `runtime:setup-progress` | **CONFIRMED:** `OPEN_OWNER_SETUP`, which only clears the overlay. | N/A | No verification that setup exists or becomes visible; no ack/audit/focus target. `runtimeCommands.js`; `verseNav.jsx::OPEN_OWNER_SETUP`. |
| `nav:room:<id>`, `nav:channel:<id>` | **CONFIRMED:** local route state/navigation using hydrated server-owned ids. | N/A | Deterministic when payload remains valid; stale target failures have no command acknowledgement. No audit; focus not restored. `channelHubCommands.js`; `verseNav.jsx::ENTER_CHAT_ROOM/SELECT_CHANNEL`. |
| `comms:request-access` | **CONFIRMED:** request sheet → authenticated POST → membership/channel validation. | Submit form | Duplicate pending request is treated as success by UI; ordinary errors shown. The creation is not added to either inspected audit stream. Recipe state refreshes. `channelHubCommands.js`; `actionSheetBlock.jsx::RequestAccessSheet`; `verseService.js` access request handler/model. |
| `moderation:report-channel`, `moderation:report-verse`, `reader:report-archive` | **CONFIRMED:** report sheet → rate-limited, authenticated local Verse moderation service. | Submit form, no destructive confirm needed | Report+created-action are rollback-coupled; audit is best-effort. Success/error shown. Retry creates another report; no idempotency key. `channelHubCommands.js`; `readerCommands.js`; `ReportTargetSheet`; `moderationRoutes.js`; `verseModerationService.createReport`. |
| `owner:create-room`, `owner:create-channel` | **CONFIRMED:** shared forms → canonical owner backend. | Submit form | Non-idempotent; inline error/success refresh. Room/channel audit best-effort. Private-room two-write partial risk. No focus return. `channelHubCommands.js`; `CreateChatroomSheet/CreateChannelSheet`; `verseService.js`. |
| `owner:edit-room`, `owner:edit-channel` | **CONFIRMED:** shared forms → canonical owner backend. Room sheet also exposes archive; channel sheet edits only. | Room archive uses nested `window.confirm`; ordinary edits do not. | Writes are effectively last-write-wins/non-idempotent; errors inline; refresh on success; Verse audit best-effort. Archived room has no panel restore. `channelHubCommands.js`; `EditChatroomSheet/EditChannelSheet`; `verseService.js`. |
| `owner:access-requests` | **CONFIRMED:** owner-only sheet over hydrated access requests. | No | Deny calls backend and refreshes. Approve always receives `409 ACCESS_APPROVAL_UNSUPPORTED`; generic error toast. No command-level audit/focus. `AccessRequestsSheet`; `verseNav.jsx::APPROVE_ACCESS_REQUEST/DENY_ACCESS_REQUEST`; `verseService.js::resolveVerseChannelAccessRequestHandler`. |
| `design:customize`, `reader:design` | **CONFIRMED:** legacy design sheet → owner checks → structured Config Core when enabled, otherwise legacy admin-config route. Canonical DB guard prevents raw legacy writes to canonical rows. | Form save; no reset here | Success/error visible and Verse refetch. Structured mutation has idempotency/revision semantics and audit; legacy route is server owner-gated. `channelHubCommands.js`; `readerCommands.js`; `DesignCustomizeSheet`; Config Core. |
| `design:reset` | **CONFIRMED:** direct `RESET_DESIGN_TO_DEFAULT` write after client owner check; server rechecks owner/canonical authority. | **No** | Idempotent semantic reset; success/error toast; refetch; audit through Config Core/legacy admin path. It is the only first-party command row that directly performs destructive state replacement, and it does not set `requiresConfirmation`. `channelHubCommands.js`; `verseNav.jsx::RESET_DESIGN_TO_DEFAULT`. |
| `setup:open-checklist` | Same close-only `OPEN_OWNER_SETUP` behavior as `runtime:setup-progress`. | N/A | Silent false success. `channelHubCommands.js`; `verseNav.jsx`. |
| `stats:channel-activity`, `stats:verse-overview`, `reader:stats` | **CONFIRMED:** stats sheet → authenticated owner/mod analytics route. Channel Hub provider pre-gates literal owner/mod; Reader uses rank gate. | N/A | Load errors shown by sheet at request level, but service read errors can be returned as available zero. No durable metric snapshot/audit. Window change refetches. `channelHubCommands.js`; `readerCommands.js`; `VerseStatsSheet`; `verseAnalyticsService.js`. |
| `moderation:queue` | **CONFIRMED:** owner/mod sheet → moderation GET/PATCH → service transitions. | **No**, including Resolve & remove resource | API errors shown. Report/action write rollback-coupled, but Resource removal is fail-soft and hidden by route/UI. Repeat terminal transition returns conflict; restore can be repeated. Verse audit best-effort; local reload. `ModerationQueueSheet`; `moderationRoutes.js`; `verseModerationService.patchReport`. |
| `moderation:restricted-channels` | **CONFIRMED:** read-only projection of hydrated room/channel policy, not a server audit. | N/A | No failure channel, cache, audit, or refresh beyond Verse hydration. `RestrictedChannelsSheet`. |
| `support:status` | **CONFIRMED:** manifest/hydrated support data; retired Hearth/Open Hours additionally call recipe context. | N/A | Missing values display unknown; request failures degrade locally. No server diagnostic contract or audit. `SupportStatusSheet`; `recipeLiveContext.js`. |
| `diagnostics:recipe` | **CONFIRMED:** client-side snapshot of recipe key/id/state/support plus optional audit read. | N/A | Snapshot can be stale; no server health probe; errors shown only for the read it makes. No audit. `RecipeDiagnosticsSheet`. |
| `audit:history` | **CONFIRMED:** owner-only GET of `verse_audit_events`. | N/A | Shows unavailable/error; does not include `verse_owner_audit_events`. No mutation. `AuditHistorySheet`; `moderationRoutes.js`; `auditService.js`. |
| `reader:new-work`, `reader:open-references`, `reader:add-reference`, `reader:open-curator`, `reader:edit-profile`, `reader:edit-curator`, `reader:view-setup`, `reader:share-archive` | **CONFIRMED:** Reader generation registry. | Destination forms own their confirmations; row does not. | Unmounted dispatch produces a visible unavailable toast. Navigation/share repeat harmless; final creates/edits have runtime-specific API results and server authority. No common row result/audit/focus. `readerCommands.js`; Reader runtime files. |
| `showcase:new-work`, `showcase:open-works`, `showcase:open-sets`, `showcase:open-materials`, `showcase:add-material`, `showcase:share-wall`, `showcase:view-setup` | **CONFIRMED:** `rora:showcase-action` window event. | Destination forms only | Entire row is silent if runtime unmounted. Navigation/share repeat harmless; final writes use Showcase service but are not linked to command result. No common audit/focus. `showcaseCommands.js`; Showcase runtime files. |
| Retired Hearth: `hearth:prompt`, `hearth:mood`, `hearth:presence`, `hearth:soft-composer`, `hearth:manage-drops`, `hearth:pinned-drop`, `hearth:host-steward` | **CONFIRMED:** `FOCUS_RUNTIME_REGION` queries a `data-role` within `.v-hc-lounge`. | N/A | Silent when conditional region is absent; no ack/audit. Final inline mutations use their own APIs. `hearthCommands.js`; `verseNav.jsx::FOCUS_RUNTIME_REGION`; `hybridClubLoungeBlock.jsx`. |
| Retired Open Hours: `openhours:ritual`, `openhours:edit-cadence`, `openhours:start-now`, `openhours:cadence-lifecycle`, `openhours:feature-response`, `openhours:this-week`, `openhours:archive`, `openhours:streak`, `openhours:featured`, `openhours:broadcast` | **CONFIRMED:** mix of shared sheets and `FOCUS_RUNTIME_REGION`. | Destination-specific | Focus rows silently no-op when absent. Sheets/APIs have local results; no common command result. `openHoursCommands.js`; `verseNav.jsx`; Hybrid Club services. |
| Retired Collection Atlas: `collection-atlas:new-entry`, `open-atlas`, `open-sections`, `open-sources`, `manage-sections`, `add-source`, `share-atlas`, `view-setup` | **CONFIRMED:** fire-and-forget `rora:collection-atlas-action`. | Destination-specific | Silent if runtime unmounted; no dispatch ack. `collectionAtlasCommands.js`; `collectionAtlasBlock.jsx`. |
| Retired Discovery Loop: `discovery-loop:new-media-post`, `open-discover`, `open-featured`, `open-fresh`, `open-prompts`, `open-signals`, `feature-media`, `open-media-library`, `share-loop`, `view-setup`, `import-starter-kit` | **CONFIRMED:** fire-and-forget `rora:discovery-loop-action`. | Destination-specific | Silent if runtime unmounted; no dispatch ack. Final signal/media writes have separate server authorities. `discoveryLoopCommands.js`; `discoveryLoopBlock.jsx`. |
| Manifest-defined ids | **CONFIRMED:** any non-empty string intent survives sanitization and enters VerseNav. | `requiresConfirmation` is accepted then ignored. | Behavior is whichever existing case matches; unknown intent closes the panel and only logs a warning. No source-specific allowlist or result. `manifestCommands.js`; `commandPanelBlock.jsx`; `verseNav.jsx`. |

## A4. Nested state-changing and destructive controls

The catalogue rows often only open a destination. These are the actual mutations reachable after that open.

| Mutation | Authority / idempotency / audit | Confirmation, partial failure, refresh, user result |
| --- | --- | --- |
| Invite | **CONFIRMED:** canonical owner backend; non-idempotent; recent-invite rate cap; no inspected durable Verse audit. | Submit form; link or inline error. `InviteSheet`; Verse invite handler. |
| Create/edit room or channel | **CONFIRMED:** canonical owner; non-idempotent/last-write-wins; `verse_audit_events` best-effort. | Forms show errors and refresh. Private room can survive failed owner-membership insert. `actionSheetBlock.jsx`; `verseService.js`. |
| Archive room | **CONFIRMED:** canonical owner; soft `status='archived'`; last public room protected; data retained; audit best-effort. | `window.confirm`; no restore UI/route; refresh. `EditChatroomSheet`; room handler/model. |
| Archive channel | **CONFIRMED:** canonical owner; soft archive; messages retained; Resource placement-link cleanup is non-fatal; audit best-effort. It has a VerseNav intent and backend route but no panel row. | Intent caller gets generic toast; cleanup partial failure is not surfaced. No restore. `verseNav.jsx::ARCHIVE_CHANNEL`; `verseService.js::archiveVerseChannelHandler`; Resource Core cleanup. |
| Member mute/unmute/kick/ban/unban/set-role | **CONFIRMED:** backend derives canonical owner or active mod/moderator/admin; owner-only for ban/unban/set-role; owner and self protected; membership update plus Verse audit best-effort. | No destructive confirmation. Errors/success are displayed in Member tools. `REFRESH_VERSE_MEMBERS` is emitted after success but has no VerseNav case, so the in-panel roster can stay stale. Mute writes expiry metadata but is not enforced anywhere (F/H). `MemberModerationSheet`; `verseService.js::moderateChannelHubMember`. |
| Resource archive/delete/detach | **CONFIRMED:** active manager membership; archive/delete are soft row status changes; generic delete does not delete storage object or placement links; detach removes one association. Owner audit best-effort. | `window.confirm`; local refetch. Archive/delete can be repeated; no restore UI. `commandPanelResourcesSection.jsx`; `verseResourceService.js`; `verseResourceModel.js`. |
| Resource create with placement | **CONFIRMED:** resource insert is committed before optional `attachResourceInternal`. | No confirmation. Attachment failure returns resource success with no warning; library refresh makes the object appear but not at the requested placement. `verseResourceService.js::createResource`. |
| Moderation report resolve/dismiss/escalate/remove/restore target | **CONFIRMED:** owner/mod route and transition table; escalated terminal resolution owner-only; report patch and action are rollback-coupled; resource removal/restore is a separate fail-soft write; audit best-effort. | No confirmation, including remove target. Resource partial failure is erased at the route boundary; UI reloads “resolved.” `ModerationQueueSheet`; `moderationRoutes.js`; `verseModerationService.patchReport`. |
| Legacy design reset | **CONFIRMED:** canonical owner and Config Core/guarded legacy route; semantically idempotent; audited through config authority. | No confirmation; success/error toast and refetch. `verseNav.jsx::RESET_DESIGN_TO_DEFAULT`. |
| Design Studio apply | **CONFIRMED:** exact owner/binding/revision checks and canonical Config Core writer. | Dry-run/review precedes apply; explicit error; full reload; Studio restores launcher focus. Design Studio files. |
| Setup task completion | **CONFIRMED:** server-backed owner setup task write. | 401/403 shows toast; every other failure is swallowed. Success refreshes recipe state. `verseNav.jsx::COMPLETE_SETUP_TASK`. |
| Verse archive/restore/discard | **CONFIRMED:** not in panel. Archive/restore owner-only and idempotent/strict inverse; discard platform/internal; all are soft status changes with lifecycle audit. | `/verse-settings` owns archive/restore confirmation and result. Discard is not user-exposed. `OwnedVerseLifecycleSection.jsx`; `verseLifecycleService.js`; `verseLifecycleRoutes.js`. |

## A5. Silent-failure inventory

| Path | Silent condition | What user sees |
| --- | --- | --- |
| Showcase, Collection Atlas, Discovery Loop runtime commands | **CONFIRMED:** target listener is unmounted/different view. `window.dispatchEvent` has no acknowledgement. | Panel disappears; nothing else. |
| Hearth/Open Hours `FOCUS_RUNTIME_REGION` | **CONFIRMED:** selected `data-role` is absent because the inline region is conditional or current state/layout does not render it. | Panel disappears; no focus and no message. |
| `FOCUS_COMPOSER` | **CONFIRMED:** composer selector absent. | Nothing. |
| `OPEN_OWNER_SETUP` / `runtime:setup-progress` / Channel Hub `setup:open-checklist` | **CONFIRMED:** handler merely clears overlay and neither selects, scrolls, focuses, nor verifies `OwnerSetupBlock`. | Panel disappears; setup may not be visible. |
| Unknown or stale intent, including arbitrary manifest intent | **CONFIRMED:** no VerseNav switch case. | Panel disappears; only a console warning. |
| `OPEN_VERSE_INFO` | **CONFIRMED:** manifest has no `settings` route. | Panel disappears; no navigation/message. |
| `COMPLETE_SETUP_TASK` | **CONFIRMED:** non-401/403 HTTP failure. | Nothing; optimistic/pending UI may remain. |
| Resource create + optional attach | **CONFIRMED:** resource creation succeeds and attach fails. | Success-shaped resource appears; requested placement silently does not. |
| Moderation resolve + resource removal | **CONFIRMED:** report transition succeeds and Resource Core removal fails. | Report reloads as resolved; target remains; no warning. |
| Analytics/overview count read | **CONFIRMED:** individual count query fails but service wraps it as zero/available. | A valid-looking `0`, not “unavailable.” |
| Hearth/Open Hours runtime Resource attach picker | **CONFIRMED:** a parent rerender changes the wrappers' inline `loadFn` identity; the shared shelf's dependency chain reruns its reset effect and sets `attachOpen=false`. | The picker can disappear without explanation while the user is choosing a resource. The full browser run reproduces this in Open Hours. |
| Provider construction | **CONFIRMED:** provider throws or manifest command is malformed. | A subset of rows silently disappears; warning goes to `console.warn`, not the repo logger or UI. |
| Browser telemetry | **CONFIRMED:** no listener/sink exists for `rora:command-panel:execute`. | Nothing; telemetry vanishes. |

Evidence: the named handler/provider/service symbols above and repository-wide searches for each event/intent.

## A6. Manifest intent seam

**CONFIRMED:** `manifestCommands.buildCommands` accepts arbitrary non-empty `intent`, a plain object payload, declared role, danger, and confirmation flags. There is no allowlist. The normal compiler does not copy user-authored command rows into the compiled manifest and currently emits no command list, so a standard Creator or Translation request cannot directly inject one. Evidence: `rora-frontend/src/commands/providers/manifestCommands.js::sanitizeCommand/buildCommands`, `backend-logic/verseArch/templateCompiler/compiler.cjs`, translation adapters/resolver, and repository searches for manifest command emission.

**INFERRED SECURITY VERDICT:** This is a latent trusted-manifest injection seam, not a presently reachable user-to-privilege escalation through normal creation. If an operator, migration, compromised compiler, or future authoring surface stores a command matching an existing case:

- normalization will enforce only the role declared by that same manifest; omitting `requiredRole` grants the row to all roles;
- navigation/focus/share/overlay cases will execute client-side with no independent authority, but they do not make durable privileged writes;
- every inspected durable privileged destination rechecks canonical server authority (rooms/channels, member moderation, Resource Core, moderation queue, Config Core, Design Studio, setup, lifecycle);
- a forged row can still create deceptive UI, force exit/navigation, expose locked sheets, invoke noisy 403s, and silently no-op; it cannot presently turn a member into an owner or commit an owner write;
- the risk becomes exploitable immediately if a future privileged VerseNav case relies only on row/provider gating or if manifest authorship becomes user-controlled.

Evidence: `manifestCommands.js`, `commandNormalize.js::filterByRole`, `verseNav.jsx::handleIntent`, and the backend authorities traced in A2/A4.

# B — Role coherence

## B1. Role equivalence table

| Input role | Normalizer rank/effect | Provider and embedded behavior | Destination/backend reality and visible consequence |
| --- | --- | --- | --- |
| `owner` | **CONFIRMED:** rank 3; all declared roles pass. | Channel Hub/embedded sheets recognize literal owner. Resource provider recognizes manager. | Canonical-owner services pass if `owner_user_id` matches. Resource Core and Design Studio additionally require an active owner membership. Expected path works. |
| `admin` | **CONFIRMED:** rank 3, equivalent to owner in `filterByRole`. | Channel Hub provider uses literal owner/mod, so most owner/stats rows are emitted disabled or omitted despite rank. Generic Members “moderate” and Resources management rows are enabled; embedded Members hides tools because it accepts only owner/mod/moderator. | Member moderation backend permits admin for mute/kick but owner-only actions still fail. Resource Core permits active admin. Analytics/moderation routes reject admin. Literal-owner/owner-id sheets and services reject. Consequence ranges from hidden controls to enabled row → locked sheet/403. |
| `cohost`, `co_host` | **CONFIRMED:** rank 2. | Generic mod-required Members and Resources rows pass; Channel Hub literal checks do not treat them as mod. | Resource Core accepts active `cohost`/`co_host`; many older recipe services accept one/both. Analytics/moderation/member sheet do not. Enabled generic row can lead to a locked sheet or 403 except Resource operations. |
| `co-host` | **CONFIRMED:** rank 2; Resource provider considers manager. | Same client behavior as other cohost spellings. | Resource Core does **not** include hyphenated `co-host`, so enabled resource management reaches 403. |
| `host`, `steward` | **CONFIRMED:** rank 2; Resource provider considers manager. | Generic mod/resource rows enabled; Channel Hub literal owner/mod rows disabled. | Resource Core omits both; analytics/moderation/member services omit both. Enabled management rows later lock/403. Some retired-recipe services independently accept host/cohost concepts, which increases inconsistency rather than fixing it. |
| `mod`, `moderator` | **CONFIRMED:** rank 2. | Channel Hub, Members, moderation queue, stats and Resource provider recognize both. | Resource Core, member moderation, analytics and local moderation accept both active roles. Owner-only operations remain disabled/403. This is the most coherent non-owner pair. |
| `member` | **CONFIRMED:** rank 1. | Owner/mod rows stay visible disabled; ordinary navigation, share, directory, report, and read-only resources are available. | Active member reads/reports pass; owner/mod writes fail server-side. Coherent except the cross-recipe Channel Hub account bug. |
| `guest`, `visitor` | **CONFIRMED:** rank 0. | Rows without `requiredRole` remain available; Resource provider explicitly suppresses all resource rows. Member provider still exposes directory/report for any recipe/self Verse. | Local report/profile APIs generally require active membership; a nonmember can therefore see commands that later 403. Navigation/share may work. |
| unknown string | **CONFIRMED:** rank defaults to 1. | Provider receives the literal unknown string: Channel Hub treats it as neither owner nor mod; Resource provider treats it as neither manager/member/visitor and emits nothing; Member provider still emits. | No backend grants unknown role. Member-level no-role commands can appear and later 403 if active membership is absent. |
| missing/null/empty | **CONFIRMED:** rank defaults to 1, while context stores `role=''`. | Resource provider classifies empty as visitor and emits nothing; Member and global/recipe no-role rows remain. All owner/mod embedded controls disappear. | A canonical owner with a missing/legacy membership can be misclassified as member in the panel even though owner-id backend paths would accept them. Resource Core also rejects because it requires active membership. |

Evidence: `commandNormalize.js::ROLE_RANK/filterByRole`, every active provider, `commandPanelMembersSection.jsx`, `actionSheetBlock.jsx`, `verseResourcePermissions.js::RESOURCE_MANAGER_ROLES`, `verseService.js::moderateChannelHubMember/_requireVerseOwner`, `moderationRoutes.js::resolveAccess/isOwnerOrMod`, `verseAnalyticsRoutes.js` access helper, and Design Studio services.

## B2. Authority vocabularies by subsystem

| Layer | Accepted privileged roles |
| --- | --- |
| Normalizer | **CONFIRMED:** owner/admin = 3; cohost/co_host/co-host/host/steward/mod/moderator = 2. |
| Channel Hub provider | **CONFIRMED:** literal owner; literal mod/moderator. Admin and manager aliases are not promoted. |
| Generic Resource provider | **CONFIRMED:** owner, admin, all three cohost spellings, host, steward, mod, moderator. |
| Resource Core | **CONFIRMED:** active owner, admin, cohost, co_host, mod, moderator. No co-host/host/steward; canonical ownership alone is not a fallback. |
| Embedded Members / Member tools sheet | **CONFIRMED:** owner, mod, moderator only. |
| Member moderation service | **CONFIRMED:** canonical owner or active mod/moderator/admin for mute/unmute/kick; canonical owner only for ban/unban/set_role. |
| Local moderation + analytics routes | **CONFIRMED:** canonical owner or active mod/moderator only. |
| Room/channel/invite/access/config/lifecycle | **CONFIRMED:** canonical `owner_user_id`, regardless of claimed role, except client sheets may lock first on literal role. |
| Design Studio | **CONFIRMED:** canonical owner **and** active membership whose role is owner, plus exact recipe/binding authority. |
| Reader/Showcase runtime writes | **CONFIRMED:** services derive canonical owner and/or active recipe membership per action; command role is never trusted. |

## B3. Divergences and user-visible outcomes

1. **CONFIRMED — `admin` over-grant in normalization.** Generic `members:moderate`, all resource-management commands, `reader:add-reference`, `reader:stats`, and `showcase:add-material` pass rank gates. Resources work for active admin; Reader stats later 403s; embedded member tools are hidden; literal-owner actions are disabled by their provider or sheet. Evidence: the provider files, `CommandPanelMembersSection`, Resource permissions, analytics/moderation routes.

2. **CONFIRMED — manager aliases over-granted.** `co-host`, `host`, and `steward` see enabled Resource management rows because the provider and rank model accept them, then Resource Core returns 403. `cohost` and `co_host` work in Resource Core but still fail stats/moderation. Evidence: `resourceCommands.js::isManagerRole`, `verseResourcePermissions.js::RESOURCE_MANAGER_ROLES`, `VerseStatsSheet`, backend route gates.

3. **CONFIRMED — Channel Hub's manual `enabled` flags partially override rank semantics.** Its stats rows have no `requiredRole` and are manually enabled only for literal owner/mod; owner rows set both literal `enabled` and `requiredRole`. Admin therefore remains disabled despite rank 3. This avoids some 403s but makes role behavior recipe-specific. Evidence: `channelHubCommands.js::buildCommands`.

4. **CONFIRMED — generic Members claims recipe independence but its account destination is recipe-specific.** Every role on Reader/Showcase can press View account; the Channel Hub profile service returns 409 because recipe identity is not Channel Hub. Evidence: `commandPanelMembersSection.jsx::openAccount`, `verseNav.jsx::OPEN_CHANNEL_HUB_ACCOUNT`, `profileService.js::getChannelHubMemberProfile`.

5. **INFERRED — canonical-owner membership drift can remove the owner's panel.** `currentUserRole` is read only from `subAccnt.membership.role`; it is not synthesized from `ownerUserId`. Instance-mode subaccount reads return null without active membership, and entry repair creates missing self-Verse identity with role `member`, while `CommandPanelMembersSection` comments that owners often lack a roster membership row. Normal new creation does create owner identity, so this is a legacy/repair-state risk rather than a guaranteed new-Verse defect. Consequence: owner commands/Insights disappear, literal-owner sheets lock, invite-only entry can fail before repair, and Resource Core/Studio reject. Evidence: `verseNav.jsx::currentUserRole`, `verseModel.js::fetchSubAccountUser`, `verseService.js` entry Steps 5–7 and creation owner identity, `identityModel.js::subAccCreation`, `commandPanelMembersSection.jsx::roster`.

6. **CONFIRMED — client gating is presentation-only for durable mutations.** No inspected state-changing command relies solely on client role text. Pure UI navigation, focus, share, opening setup, and opening an overlay are client-only, but none grants durable privilege. Every durable write reaches an authenticated backend authority. Evidence: A2/A4. The missing manifest allowlist is therefore not a current durable-write escalation by itself.

## B4. Unknown-role paths and grants

**CONFIRMED:** Unknown/missing role can occur when instance membership is absent, inactive, missing its role, has an unrecognized future/legacy value, or while a legacy/predefined/pinned path supplies no instance membership. The panel passes `subAccnt?.membership?.role ?? null` directly. Evidence: `verseNav.jsx`, `verseModel.fetchSubAccountUser`, `commandRegistry.buildPanelContext`.

**CONFIRMED:** The rank-1 default does not automatically turn on every member surface because providers also inspect the raw role. It grants commands with no `requiredRole` and any future row marked `requiredRole:'member'`; Member provider rows still appear; Resource provider suppresses empty/unknown; Channel Hub owner/mod rows remain disabled. Server authorization remains closed. The practical defect is misleading availability and 403/no-op behavior, not a proven privilege escalation. Evidence: `commandNormalize.filterByRole`, `memberCommands.js`, `resourceCommands.js`, and the active recipe providers.

# C — Integration verdicts

| System | Verdict | Evidence and consequence |
| --- | --- | --- |
| Nine active layouts | **CONFIRMED — COMPATIBLE BY ACCIDENT.** No provider, registry, normalizer, or embedded section reads a layout id. Reader's handler is registered above layout composition, Showcase's listener is hosted above its three layouts, and Channel Hub navigation uses shared state, so most active commands happen to survive all layouts. Focus commands remain selector-dependent. Launcher geometry is the only explicit layout integration, in CSS. Evidence: three layout catalogs/hosts, `recipeRuntimeActionRegistry.js`, `showcaseWallBlock.jsx`, `selfVerseCommandLauncher.css`. Consequence: no certifiable command-to-region guarantee; conditional focus can silently fail. |
| Lifecycle authority | **CONFIRMED — UNAWARE.** Panel has no Verse archive/restore command. `/verse-settings` owns lifecycle; no inside-Verse command/link directly opens the current Verse's lifecycle control. An owner can Exit to `/main/verses` and reach settings through the main app. `OPEN_VERSE_INFO` navigates only to an in-Verse manifest settings route. Evidence: provider search, `main.jsx`, `OwnedVerseLifecycleSection.jsx`, `verseNav.jsx::EXIT_VERSE/OPEN_VERSE_INFO`, lifecycle routes. Consequence: existential Verse control is detached from the alleged terminal. |
| Translation layer | **CONFIRMED — BACKEND INTEGRATED, FRONTEND HANDOFF DEGRADED.** Contrary to the brief/scoping premise, Translation V2 registers Reader, Showcase, and Channel Hub adapters. `VerseGenerateFlow.enterVerse` still stamps `recipeKey:'reader'` in location state for all three. Command provider identity still comes from the canonical manifest, so the correct recipe provider loads; the initial panel payload and recipe-context resolution can be mislabeled Reader. Current active resource special cases make the functional impact narrow, but the contract is wrong. Evidence: `backend-logic/verseArch/translation/core/registry.mjs`, three adapters, `rora-frontend/src/pages/VerseGenerateFlow.jsx::enterVerse`, `rora-frontend/src/verseNav.jsx` fresh-creation effect, `rora-frontend/src/blocks/features/commandPanelBlock.jsx::resolveRecipeKeyFromRuntime`. |
| Config Core/canonical config | **CONFIRMED — INTEGRATED WITH A LEGACY COMPATIBILITY LANE.** Structured frontend and backend flags default off in source; relevant variables were absent from checked local env/deploy files, while hosted production values are **UNVERIFIED**. Legacy design can call `/admin/config`, but canonical DB/route guards prevent raw `builder_config` writes to a canonical Verse; authority-aware mode routes to Config Core. Frontend/backend flag mismatch causes an error, not a bypass. Evidence: `DesignCustomizeSheet`, `variantConfigClient.js`, Config Core route/service/model and DB guard, local env searches. |
| Design Studio | **CONFIRMED — ACTUALLY INTEGRATED.** Exact descriptor, owner, membership, recipe, contract, binding, revision and canonical-writer checks form a real handoff. Default binding policy covers all three active recipes. `testing` and `sealed` resolve; `absent` and `suspended` do not. Legacy design remains for unbound/ineligible instances and is retired only when exact Studio is available. Reload after apply is necessary because the mounted Verse shell otherwise retains its pre-apply manifest/projection and invalidation is best-effort. Evidence: Design Studio command/authority/host/service/policy files and current contract results. |
| Recipe instances + creation retirement | **CONFIRMED — INTEGRATED FOR IDENTITY, LEGACY PROVIDERS RETAINED.** Discovery Loop, Collection Atlas, Hearth, and Open Hours are retired only for new creation; existing instances still resolve providers and services. Panel commands do not create/clone/reroll those recipes, so the panel does not reopen retired creation. Their runtime dispatch/focus guarantees are weaker but coherent for surviving instances. Evidence: `recipeProviderRegistry.js`, creation policy, retired providers and blocks. |
| Predefined Verses | **CONFIRMED — PARTIALLY/ACCIDENTALLY REACHABLE.** The floating self-Verse launcher and route lock are absent, but Verse's Cmd/Ctrl+K listener is unconditional. Unless manifest explicitly disables the panel, hotkey can open global/archetype/manifest rows; member/resource providers are skipped without recipe/self identity. Global help and a valid settings route can act. Evidence: `Verse.jsx`, `commandRegistry.runProviders/isCommandPanelEnabled`, compiler runtime manifest. |
| Pinned-legacy Verses | **INFERRED — COMPATIBILITY BY FALLBACK, NOT CERTIFIED.** There is no pinned-legacy branch in command construction. Builder-config fallbacks can resolve archetype/navigation/legacy design; lifecycle explicitly refuses archive/restore until recovery. Hotkey behavior depends on stored manifest `enabled`. Commands may act through legacy authorities, but current production row shapes were not queried. Evidence: `commandRegistry.js` fallbacks and `verseLifecycleService.loadForLifecycle`. |

## C1. Fresh generated first session

**CONFIRMED:** Creator and Translation both enter with `freshCreation/openCommandPanelSetup`; VerseNav waits for payload then opens Setup. The canonical provider is correct, but Translation's location-state recipe key is wrong. `OPEN_OWNER_SETUP` is close-only for Channel Hub/Reader runtime setup commands; Showcase's runtime action can reveal its setup strip, but `ShowcaseHost` also has an `add-wall-statement` path that opens the panel with invalid `initialSection:'verse'`, which falls back to Overview. Evidence: `VerseCreatorFlow.jsx`, `VerseGenerateFlow.jsx`, `verseNav.jsx` fresh-creation effect, active providers, `ShowcaseHost.jsx`.

**INFERRED:** Generated Verses need a generation-aware operational handoff (what was generated, what failed/degraded, what is still required, and how to reroll/discard) rather than only Creator-era setup tasks. The Translation response contains adapter/step information and lifecycle supports discard/reroll internally, but the panel consumes neither. Evidence: translation routes/resolver response and `commandRegistry.buildPanelContext` absence.

# D — Completeness

## D1. Active-recipe owner capability inventory

“Both” means the panel can initiate/navigate to an operation whose working UI remains in the runtime or a sheet. “Panel” means the operational UI is embedded in or launched from the panel. “Outside” means no panel entry exists.

| Recipe | Owner capability | Reachability | Operational-surface judgement |
| --- | --- | --- | --- |
| Channel Hub | Switch room/channel; focus composer | Both | Navigation/focus is appropriate in panel, but must acknowledge stale/absent destinations. |
| Channel Hub | Create/edit room; archive room; create/edit channel | Both | Operational configuration belongs in panel/sheet. Archive channel is Outside despite an existing intent/route and should be in the same operational family. |
| Channel Hub | Invite, member directory, role/moderation actions, access requests | Panel/Both | Appropriate operational controls. Approval must not be offered until grant semantics exist. |
| Channel Hub | Chat, pins, suggested-channel accept/dismiss, message actions | Outside | Correctly runtime-local content/interaction, except policy/pin administration could be indexed as shortcuts. |
| Channel Hub | Resource library/create/edit/archive/delete/placement/import | Panel and Outside adapters | Appropriate shared operational surface; current channel attach must be fixed and reversibility clarified. |
| Channel Hub | Stats, local moderation queue, restricted-channel view, support, diagnostics, audit | Panel | Appropriate categories, but data/audit semantics are weaker than labels imply. |
| Channel Hub | Legacy design reset/customize or exact Design Studio | Panel | Appropriate; Studio path is the model integration. |
| Channel Hub | Setup checklist | Both, unreliable | Appropriate, but current command does not select/verify the target. |
| Channel Hub | Verse archive/restore; generated reroll/discard | Outside | Existential/lifecycle operations should be discoverable from an operational surface, with stronger confirmation than ordinary commands. |
| Reader | Create/edit/feature/archive/restore a work; archive identity; curator profile/avatar/favorites; topics/views; discussion | Both for a few entry points, otherwise Outside | Content authoring and per-work lifecycle belong in Reader. Panel should index administrative state, not replicate composers. |
| Reader | References/resources | Both | Correct reuse of Resource Core, though role vocabulary must match. |
| Reader | Share, stats, report | Panel/Both | Appropriate. Stats are shallow/generic. |
| Reader | Members, member moderation/report, Insights, resources | Panel | Shared surface exists, but View account is broken outside Channel Hub and moderation naming is Channel Hub-specific. |
| Reader | Design/Studio | Panel | Appropriate and genuinely integrated. |
| Reader | Support, diagnostics, audit, moderation queue, restricted policy, Verse lifecycle | Outside/absent | Shared backend support exists for several, yet provider emits no row and tabs can be empty. Lifecycle gap is cross-recipe. |
| Showcase | Create/edit/feature works; media stage/discard; series/about/artist; discussions | Both for new/open, otherwise Outside | Content work belongs in runtime; panel shortcuts are reasonable. |
| Showcase | Materials/resources | Both | Appropriate shared Resource Core entry. |
| Showcase | Share | Both, browser-only | Works locally, but existing backend share endpoint is unused. |
| Showcase | Members, member moderation/report, Insights, resources | Panel | Shared surface exists; View account is broken for this recipe. |
| Showcase | Setup | Both, event-dependent | Appropriate, silent if listener absent. |
| Showcase | Design/Studio | Studio command only when exact-bound | Appropriate; no legacy design row in provider. |
| Showcase | Stats, report, support, diagnostics, audit, moderation queue, Verse lifecycle | Outside/absent | Largest active-recipe asymmetry; several capability flags/backend systems exist but no provider rows. |

Evidence: active provider files; Channel Hub/Reader/Showcase runtime components and services; `commandPanelBlock.jsx::COMMAND_SECTIONS`; lifecycle UI/routes.

## D2. What belongs where

**INFERRED:** Content creation/editing, discussion, browsing, message composition, curation, and per-work media should remain recipe runtime operations; a command row may navigate to them. Verse existence/lifecycle, role policy, audit, moderation queue, diagnostics, resource governance, configuration/Design Studio, and generated-run status are operational controls and should at minimum be discoverable from the panel. Evidence: separation already embodied by runtime providers versus embedded/sheet providers.

## D3. Per-recipe asymmetry and visible empty sections

| Section/capability | Channel Hub | Reader | Showcase | Finding |
| --- | --- | --- | --- | --- |
| Overview | commands | commands | commands | Global rows only. |
| Verse/recipe | full | full | seven runtime rows | Coherent. |
| Members | shared | shared | shared | Embedded shared UI, but profile destination only works on Channel Hub. |
| Resources | shared + channel adapters | shared + reference | shared + materials | Provider role mismatch affects all. |
| Insights | owner embedded | owner embedded | owner embedded | Same read model, no recipe-specific depth. |
| Analytics | 2 rows | 1 row | **empty** | **CONFIRMED:** Showcase capability can be true but emits no stats. |
| Moderation | report/queue/restricted | report only | **empty** | **CONFIRMED:** shared report/queue backend exists, provider coverage differs. |
| Support | row | **empty** | **empty** | Shared tab remains visible because section list is fixed. |
| Diagnostics/audit | both | **empty** | **empty** | Audit backend is not Channel Hub-specific, so omission is provider drift. |
| Design | legacy or Studio | legacy or Studio | Studio only | Deliberate only if Showcase legacy design is intentionally absent; not documented at panel boundary. |
| Setup | close-only | runtime dispatch | event dispatch | Three incompatible guarantees. |

Evidence: `commandPanelBlock.jsx::COMMAND_SECTIONS`, active providers, compiler capability declarations.

## D4. Capabilities with no truthful product surface

- **CONFIRMED:** `POST /:id/showcase/share` exists, while Showcase sharing uses Web Share/clipboard and never calls it. Evidence: `showcaseRoutes.js`, `ShowcaseHost/useShowcaseRuntime`, `showcaseCommands.js`.
- **CONFIRMED:** Channel archive has `ARCHIVE_CHANNEL` and an authenticated soft-archive route but no panel command and no edit-sheet archive button. Evidence: `verseNav.jsx`, `EditChannelSheet`, `archiveVerseChannelHandler`.
- **CONFIRMED:** Resource backend accepts restoring status to active via generic update semantics, and moderation removal has restore, but generic archived/deleted resources have no restore UI. A “deleted” row can be status-mutated without coherently clearing `deleted_at`; this latent path is not a safe product restore. Evidence: Resource schemas/service/model and `commandPanelResourcesSection.jsx`.
- **CONFIRMED:** Verse slow-mode seconds are stored/serialized but no send path reads them; temporary mute expiry is stored but no send path reads it. These are exposed-looking capabilities without enforcement, not merely absent panel buttons. Evidence: repository-wide `slow_mode_seconds` and `muted_until` searches.
- **CONFIRMED:** `DeferredFeatureSheet` is registered but no intent opens it; `COMMAND_SOURCE.CONTEXT` is declared/badged but no context provider exists; `commandPanel.style` is compiled but ignored. Evidence: `actionSheetBlock.jsx::SHEET_REGISTRY`, `commandTypes.js`, `commandRegistry.js::runProviders`, compiler and panel render.

## D5. New-owner verdict

**INFERRED — PARTIALLY SERVED.** A normal newly created active Verse gets owner identity, canonical recipe/provider, Setup-focused panel, resource/member/Insights surfaces, and an exact Design Studio command when bound. It does not get an execution receipt, generated-step status, lifecycle access, a reliable setup target, or a coherent cross-recipe account surface. Translation can label the initial payload Reader for Showcase/Channel Hub. If owner membership repair is needed, the owner can be demoted in client context. Evidence: creation and translation flows, runtime setup handlers, role derivation, and C1/B3.

# E — Intent versus implementation

## E1. Reconciliation

| Described capability | Status | Current truth | What receiving it would require |
| --- | --- | --- | --- |
| Terminal that mutates a Verse | **PARTIALLY BUILT / REACHABLE.** | **CONFIRMED:** the panel discovers and opens mutations owned by other systems, and embeds Resources/Members. It has no backend service or transactional command authority of its own. A command click is not correlated with the later write. Evidence: `commandPanelBlock.jsx`, `verseNav.jsx`, backend route map. | A common executable command/result contract and correlation/audit boundary; existing domain services can remain canonical writers. |
| Short-term operational data | **BUILT / REACHABLE.** | **CONFIRMED:** hydrated recipe state, member roster, resources, current room/channel, support flags, open reports and live counts are shown. Freshness and failure semantics vary by surface. Evidence: three embedded sections and action sheets. | Shared freshness/error semantics and command/result correlation, not necessarily new storage. |
| Long-term data accumulated over a Verse's life | **PARTIALLY BUILT ELSEWHERE; NOT A PANEL CAPABILITY.** | **CONFIRMED:** content, membership, reports and two audit streams persist, but owner metrics are recomputed from raw rows. No owner-facing per-Verse metric snapshot/time-series is read by the panel. Discovery Loop has durable signal events/profiles/target aggregates keyed to Verse; global daily stats are keyed to `verse_key`, not the panel's instance analytics. Evidence: `controlOverviewService.js`, `verseAnalyticsService.js`, `2026-07-08_self_verse_signals.sql`, `computeDailyStats.js`. | A `verse_id`-scoped rollup/snapshot schema, retention policy, backfill, and read authority if trend/history is intended. Existing raw tables alone do not define stable historical metrics. |
| Internal algorithms that learn over time | **BUILT ELSEWHERE; NOT WIRED TO PANEL OR MOST ACTIVE RECIPES.** | **CONFIRMED:** Discovery Loop updates durable viewer interest/target statistics and ranks with weighted signals, freshness decay and exploration. The Aesthetic system has `verse_feed_events`, user taste profiles, feature/embedding logic and roughly 75-day taste decay. Neither is an attachable Command Panel subsystem; active Channel Hub/Reader/Showcase panel views do not consume these models. Evidence: `selfVerseSignalService.js`, `discoveryLoopRankingService.js`, signal SQL, Aesthetic feed/profile/ranking paths in `verseService.js`. | A declared Verse-level learning owner, inputs/consent, model/version state, retention/deletion behavior, read/write authority, and recipe adapters. This is a service/data project, not a row addition. |
| Erasure of a member's contributions | **NOT BUILT FOR VERSE OWNERS.** | **CONFIRMED:** kick/ban change membership only; Resource delete and lifecycle actions are soft; no local operation purges a member's posts/messages/resources/profile/subaccount. Platform root privilege has `erase_user_cascade`, and background subaccount purge scrubs some global dependents, but those are global account/privacy authorities, not Verse-owner tools. Evidence: `moderateChannelHubMember`, Resource/lifecycle services, `moderationArch/privilege/privilegeRouter.js::erase user`, `verseHubModel.js::purgeSubaccountDependents`. | A Verse-scoped purge policy and canonical writer spanning every recipe content table, storage objects, indexes/embeddings/signals, attribution/anonymization, legal retention, subject notice, dry-run/count preview, idempotency, and surviving audit. |
| Cooldowns / time-bounded restrictions | **PARTIALLY STORED, NOT ENFORCED.** | **CONFIRMED:** mute writes `metadata.muted_until`, but no other source reads it. `slow_mode_seconds` is serialized but no send path reads it. HTTP rate limits are transport abuse controls, not owner-configured member restrictions. Username cooldown is unrelated. Evidence: repository-wide searches; `moderateChannelHubMember`; Channel Hub serializers/routes. | Enforcement at every canonical send/write authority, expiry semantics and clock source, read projection, appeal/override/audit, and tests. The existing metadata can be an input but is not a restriction. |
| Attachable platform subsystems | **ONE REAL PRECEDENT; OTHERS UNATTACHED.** | **CONFIRMED:** Design Studio has a versioned binding row and exact descriptor that alters a Verse. `roraSupportCatalog.buildVerseSupportAttachment` computes a support attachment from a static catalog plus global policy but does not persist/install per-Verse code. Moderation, analytics and diagnostics are shared endpoints or client reads, not bindings. Evidence: Design Studio binding files, `roraSupportCatalog.js::buildVerseSupportAttachment`, `controlOverviewService.js::buildOwnerControlOverview`. | For each real attachment: durable binding/version/lifecycle state, capability and authority contract, health/read model, and detach/upgrade behavior. Shared endpoint availability should not be labeled attachment. |
| Deep analytics | **PARTIALLY BUILT; SHALLOW LIVE QUERIES.** | **CONFIRMED:** `/analytics/summary` computes message/report/sender counts from raw rows for 24h/7d/30d/all; channel route narrows message counts. Pins and access requests are all-time even when a window is selected. No rollup/cache is used. Reader uses this generic path; Hearth/Open Hours use recipe-specific live contexts. Evidence: `verseAnalyticsService.js`, `VerseStatsSheet`. | If “deep” means trends/cohorts/retention: durable aggregates, consistent window semantics, attribution, privacy/retention and invalidation. |
| Diagnostics | **CLIENT SNAPSHOT, NOT SERVER DIAGNOSTICS.** | **CONFIRMED:** recipe diagnostics displays hydrated identifiers/state/support and may read recent audit events. No inspected server probe evaluates dependencies, stuck jobs, storage, config drift, binding health, or invariant failures for the Verse. Evidence: `RecipeDiagnosticsSheet`; absence of a diagnostic route/service. | A bounded server diagnostic read model with redaction, authority, health categories and timestamps; operational repair commands would need separate guarded writers. |
| Role management | **BUILT / REACHABLE, NARROW.** | **CONFIRMED:** owner can switch member ↔ mod in Member tools; five role vocabularies still disagree and the UI is Channel Hub-named. Evidence: `MemberModerationSheet`; `moderateChannelHubMember`; B. | Canonical role vocabulary/equivalence and recipe-neutral membership authority before adding more roles. |
| Platform link | **WEAK / MOSTLY ABSENT.** | **CONFIRMED:** local Verse reports and audits remain local; platform moderation/admin uses separate stores. Global support policy can affect computed attachments, and platform root erasure can reach all user data, but the panel does not feed those planes. Evidence: F3. | Explicit escalation/ingestion contracts, cross-plane ids, authority and privacy policy. |

## E2. Surface project or systems project

**CONFIRMED:** The following can be delivered as a surface/hardening project over existing authorities: allowlisted execution, acknowledgement/error/focus behavior, role reconciliation, lifecycle discovery, provider parity, cross-recipe profile routing, current resource-attach repair, honest analytics labels, and removal of unsupported controls.

**CONFIRMED:** The following are systems work: per-Verse historical analytics, adaptive models for active recipes, enforced fixed-period restrictions, contribution erasure, durable subsystem bindings, server diagnostics, and platform report/audit escalation. Each crosses schemas, services, authorities, retention and lifecycle. Implementing only new panel rows would create false controls. Evidence: E1 and repository absence checks.

# F — Data and destructive semantics

## F1. Every displayed number/list/metric

| Surface/data | Source and computation | Window/cache/retention | Failure and lifecycle behavior |
| --- | --- | --- | --- |
| Insights: members, posts, rooms, likes, messages, open reports | **CONFIRMED:** owner-only `GET /admin/overview`; `controlOverviewService.buildMetrics` runs model counts over membership/content/chat/report tables. | Read-time, all-time counts; no cache/rollup. Raw rows persist. | Individual count failure is caught and returned as available `0`. Archive does not delete rows, so counts remain when read through an include-terminal internal path, though normal panel is unreachable. Member removal does not remove contributions. Resource delete does not affect these except resource-specific status. |
| Insights: last activity | **CONFIRMED:** latest activity assembled from content/message timestamps. | Read-time; no cache. | Null is rendered unavailable and does not distinguish “no activity” from failed/absent source. |
| Insights: recent owner audit | **CONFIRMED:** recent `verse_owner_audit_events`. | Durable bounded list; panel requests recent rows only. | Best-effort writers can leave gaps. Archive/resource soft delete preserves audit. `verse_audit_events` is not included. |
| Insights support attachment | **CONFIRMED:** overview response computes it from static support catalog, Verse governance and global policy. | Read-time, not a persisted Verse binding. | UI does not render the returned attachment, so it is data without a panel surface. |
| Members count/list | **CONFIRMED:** seeded from hydrated `rawPayload.verse.members`, then GET `/members`; client search/count over returned rows. | Snapshot/refetch on mount; no cache beyond component/hydration. Active and historical handling follows endpoint serialization. | Fetch failure uses last-known seed with warning or error. Member mutation's missing refresh handler can leave it stale. Removed member contributions remain. |
| Resources count/list/links/status | **CONFIRMED:** Resource Core live rows filtered by status/visibility and placement links; resource capability/status is read from model/service health. | Read-time; no application cache. Raw rows/links persist until explicit mutations. | Errors shown. Archive/delete hides rows from normal lists; delete is soft and leaves bytes/links. Moderation remove is reversible and hides from nonmanagers. |
| Resource pack list/preview/import counts | **CONFIRMED:** static official pack registry plus local import results. | Registry/version source, not Verse history; imported resources persist as local rows. | Import has explicit errors/idempotency behavior in pack service; not an analytics metric. |
| Access request pending badge/list | **CONFIRMED:** `recipeState.access_requests`; provider counts pending client-side. | All-time rows projected in current recipe state; refresh is fire-and-forget before open. | Stale until recipe refresh. Denial changes status; approval unsupported. Verse archive preserves rows. |
| Moderation badge/queue | **CONFIRMED:** `getModerationSummary` and live `verse_moderation_reports`; queue filters status and hydrates resource snapshot from created action metadata. | Raw durable report/action rows; no cache/rollup. | Nonmissing read errors return empty/zero with `available:true` in summary, so failure can look empty. Report resolution preserves history. |
| Audit history | **CONFIRMED:** GET of `verse_audit_events`. | Durable rows, bounded/paginated read. | Missing table is unavailable; owner-audit stream absent. Soft deletion/lifecycle does not delete it. |
| Stats local structural numbers | **CONFIRMED:** `VerseStatsSheet` derives rooms, channels, hydrated members, pinned messages, pending requests and setup progress from client state. | Current hydrate only; no time window despite appearing beside windowed metrics. | Can disagree with server active-membership counts and become stale. |
| Analytics message/report/sender counts | **CONFIRMED:** live queries against chat rooms/messages and moderation reports. Window choices 24h/7d/30d/all. | Recomputed from raw rows forever; no cache/snapshot. | Nonmissing read errors return `available:true,value:0,error:'read_failed'`; UI ignores `error`, so shows zero. Removed member's historical messages continue counting. Archive preserves rows. |
| Analytics pins/access requests | **CONFIRMED:** live counts, but all-time regardless of selected window. | Raw rows; no cache. | A single stats page therefore mixes windowed and lifetime values. |
| Reader stats | **CONFIRMED:** generic Verse analytics because only Hearth/Open Hours are treated as soft-presence recipe-specific. | Same as generic. | No Reader reads/views/cohort model; label “archive analytics” overstates depth. |
| Hearth/Open Hours stats/support | **CONFIRMED:** recipe-specific live-context endpoints/state. | Current read models, not long-term rollups. | Provider can mark degraded/unavailable; creation-retired recipes only. |
| Support status | **CONFIRMED:** manifest/hydrated support state; optional recipe context. | Snapshot; no cache contract or durable incident history. | Missing fields display unknown. |
| Recipe diagnostics | **CONFIRMED:** client hydrated state + optional audit list. | Current snapshot only. | Cannot distinguish many server failures; no health timestamp beyond component fetch. |

Evidence: `rora-frontend/src/blocks/features/commandPanelInsightsSection.jsx`, `backend-logic/verseArch/controlPlane/controlOverviewService.js::buildOwnerControlOverview`, `rora-frontend/src/blocks/features/commandPanelMembersSection.jsx`, Resource Core, `rora-frontend/src/blocks/features/actionSheetBlock.jsx` sheets, `backend-logic/verseArch/services/verseAnalyticsService.js`, `backend-logic/verseArch/services/auditService.js`, and active providers.

## F2. Conflicting definitions of the same metric

1. **CONFIRMED:** “members” in Insights is a model count, Verse stats can use `rawPayload.verse.members.length`, and the Verse payload exposes `member_count` from active memberships. They can disagree after stale hydration/read failure. Evidence: `controlOverviewService.buildMetrics`, `VerseStatsSheet`, `verseService.js` entry Step 8b.
2. **CONFIRMED:** open reports appear in Insights, recipe-state moderation summary, stats analytics, and queue, using separate queries/error wrappers. A read failure can show zero in one and rows in another. Evidence: overview model, `getModerationSummary`, analytics service, queue service.
3. **CONFIRMED:** “activity” combines windowed messages/senders/reports with all-time pins/access requests in one selected window. Evidence: `backend-logic/verseArch/services/verseAnalyticsService.js::getVerseAnalyticsSummary`.
4. **CONFIRMED:** Insights reads `verse_owner_audit_events`; Audit history reads `verse_audit_events`. Both are presented as Verse history but are disjoint. Evidence: `controlOverviewService` and `auditService`.

## F3. Destructive/restrictive semantics

| Action | What changes / reversibility | Subject data, notification, audit, protections/cascade |
| --- | --- | --- |
| Mute | **CONFIRMED UNSAFE:** writes `membership.metadata.muted_until/by/at`; unmute deletes metadata. It is time-shaped and reversible, but no send/write path enforces it, so it restricts nothing. | No content/profile deletion, no notification found, Verse audit best-effort. Owner/self protected by member moderation service. No cascade. |
| Kick | **CONFIRMED:** membership `status='left'`; no owner restore control in panel. Rejoin/invite may create/reactivate through separate membership logic. | Posts/messages/resources/profile remain. No subject notification found. Audit best-effort. Owner/self protected. No cascade. |
| Ban/unban | **CONFIRMED:** membership `banned` ↔ `active`; owner-only. | Contributions/profile remain; no notification found; audit best-effort. Owner/self protected. Repeated ban writes/audits; unban requires banned state. |
| Set role | **CONFIRMED:** member ↔ mod only, owner-only. | No content change/notification found; audit best-effort; owner/self target protections. Repeating same role is rejected/no-op per model/service outcome. |
| Resource archive | **CONFIRMED:** soft `status='archived'` and timestamp; bytes/links retained; backend update could reactivate but no product restore. | No subject notification; owner audit best-effort survives; manager only; no cascade. |
| Resource delete | **CONFIRMED:** soft `status='deleted'`/`deleted_at`; generic path does not delete storage bytes or placement links. | No notification; owner audit best-effort; manager only; placements can remain as hidden/stale links. Special staged-profile discard is a separate path that can delete an object. |
| Resource detach | **CONFIRMED:** hard-deletes one placement link, resource remains; reversible by attach. | Confirmed in UI; audit best-effort; no notification. |
| Resource moderation remove/restore | **CONFIRMED:** toggles `moderation_status='removed'/'clean'`; reversible by owner/mod queue. | Resource/bytes/links remain. Owner audit emitted by Resource Core on successful state change; local report audit separate. Partial failure can be hidden. |
| Room archive | **CONFIRMED:** soft room status; messages/channels retained and become unreachable through normal active-room views. No restore route/UI. | No member notification found; Verse audit best-effort; canonical owner; last public room protected. No contribution cascade. |
| Channel archive | **CONFIRMED:** soft channel status; messages retained; attempts to remove all Resource placement links. No restore route/UI. | No notification; Verse audit best-effort; owner only. Link cleanup failure is non-fatal and only logged/audit metadata may reflect count. |
| Report resolve/dismiss/escalate | **CONFIRMED:** durable terminal/status transition and action record; terminal transitions not reversible. Resource target can be separately remove/restored. | Does not alter non-resource target content. No reporter/subject notification found. Verse audit best-effort. Owner/mod, with escalated terminal action owner-only. |
| Verse archive | **CONFIRMED:** soft `verses.status='archived'`; preserves content, recipe, members, config, bindings and resources; owner can restore indefinitely from settings. | Lifecycle audit survives. Predefined/pinned-legacy blocked; owner-only; no subject concept/cascade. |
| Verse restore | **CONFIRMED:** archived → active only; idempotent only within defined lifecycle behavior. | Restores reachability of retained data. Lifecycle audit. |
| Verse discard | **CONFIRMED:** soft `status='discarded'`; platform generation/reroll cleanup; not owner-restorable/listed. | All data retained but hidden. Lifecycle audit. Canonical owner check still exists in internal service call. |
| Platform account erasure | **CONFIRMED OUTSIDE SCOPE:** root privilege calls atomic `erase_user_cascade`; separate option can purge moderation records while preserving erasure audit. | Platform-wide, not a Verse-owner operation and not panel-connected. `privilegeRouter.js`. |

## F4. Expected terminal capabilities the platform cannot currently supply locally

- **CONFIRMED:** purge one member's contributions from one Verse. Needs cross-recipe content/storage/index/signal cascade, retention policy, dry run, idempotency and audit.
- **CONFIRMED:** enforce a fixed-period member restriction. Existing mute/slow-mode state needs canonical write-path checks, expiry and tests.
- **PARTIALLY BUILT:** revoke a resource everywhere. Soft moderation removal hides it broadly but retains bytes/links; generic delete also retains links/bytes. A true revocation needs atomic global placement invalidation and storage policy.
- **PARTIALLY BUILT:** undo moderation. Resource removal is restorable; ban is unbannable. Kick, report terminal status, room/channel archive and generic resource archive/delete lack coherent local undo surfaces.
- **CONFIRMED:** notify affected subjects/reporter. No local notification write was found for the inspected destructive paths.

## F5. Platform boundary

**CONFIRMED — TWO MOSTLY SEPARATE PLANES:** Local reports use `verse_moderation_reports/actions`; platform moderation/Admin uses `content_reports` and privilege moderation subjects/events. No bridge was found that promotes a local Verse report into the platform queue. Local `verse_audit_events` and `verse_owner_audit_events` do not feed the global privilege audit. Evidence: `moderationRoutes.js`, `verseModerationService.js`, moderation architecture models/routes, and repository-wide table/event searches.

**CONFIRMED:** There are platform-level multi-Verse views, but the panel does not feed them as a command system:

- Admin support services compute attachment/support counts across `verses` using the static service catalog and global policy;
- global `verse_global_stats_daily` / `verse_pair_stats_daily` are computed from `verse_hub_events` keyed by `verse_key`, not from panel telemetry;
- the panel's browser CustomEvent has no sink.

Evidence: support catalog/admin service, `backend-logic/scripts/computeDailyStats.js`, and telemetry search.

**CONFIRMED:** Platform actions can reach into Verse state only through separate authorities: root account erasure, global support policy overlays, global moderation of normalized platform subjects, and Design Studio binding operations/ops scripts. The Design Studio binding is Verse-specific; local reports are not its input. Evidence: privilege router/services, support policy, Design Studio binding ops/service.

**INFERRED VERDICT:** The Command Panel is not currently the link between self-Verse and platform systems. It is a local client index over Verse-scoped services. The platform-to-Verse direction exists in a few privileged services; Verse-to-platform escalation is absent for the inspected report/audit/telemetry paths.

# G — Certification reality

## G1. Executed verification

No failures were fixed. Suites that require Supabase variables merely to import the shared client were rerun with `SUPABASE_URL=https://example.invalid` and a test-only placeholder service key; their own mocked dependencies remained in control and no live endpoint was contacted.

### Frontend command contracts

| Suite | Result |
| --- | --- |
| `commandRegistry.contract.mjs` | **PASS** |
| `designStudioCommand.contract.mjs` | **PASS** |
| `channelHubDesignAuthorityTransition.contract.mjs` | **PASS** |
| `verseResources.contract.mjs` | **PASS** |
| `channelResources.contract.mjs` | **PASS** |
| `hearthResources.contract.mjs` | **PASS** |
| `openHoursResources.contract.mjs` | **PASS** |
| `resourcePacks.contract.mjs` | **PASS** |
| `verseResourceReporting.contract.mjs` | **PASS** |

**CONFIRMED:** 9/9 named frontend command contract files exited 0.

### Explicit backend contracts from the scoping report

| Suite | Result |
| --- | --- |
| `readerCanonicalRuntimeContract.mjs` | **PASS** |
| `showcaseCommandsContract.mjs` | **FAIL — 45/48**: stale assertions that the old block directly listens for all seven events and maps add-material itself. |
| `collectionAtlasCommandsContract.mjs` | **PASS** |
| `discoveryLoopCommandsContract.mjs` | **PASS** |
| `verseResourcesContract.mjs` | **PASS** |
| `verseResourcesEndToEndContract.mjs` | **PASS** |
| `verseResourceModerationContract.mjs` | **PASS** |
| `verseResourcePrivateStorageContract.mjs` | **PASS** |
| `resourcePacksContract.mjs` | **PASS** |
| `resourcePackFileBackedContract.mjs` | **PASS** |
| `verseLifecycleAuthority.mjs` | **PASS** after placeholder import env; initial run stopped before tests because required vars were absent. |
| `verseLifecycleReadPaths.mjs` | **PASS** |

### Design Studio and active recipe shape/layout contracts named by family

| Suite | Result |
| --- | --- |
| `designStudioApplyConvergence.mjs` | PASS |
| `designStudioBindingLifecycle.mjs` | PASS after placeholder import env |
| `designStudioBindingLifecyclePgProof.mjs` | PASS (temporary embedded Postgres) |
| `designStudioConfigCoreRegion.mjs` | PASS after placeholder import env |
| `designStudioCreativeFreedom.mjs` | PASS |
| `designStudioDefaultBindingCreationPgProof.mjs` | PASS (temporary embedded Postgres) |
| `designStudioDefaultBindingPolicy.mjs` | PASS |
| `designStudioDisplayOrderSchema.mjs` | PASS |
| `designStudioLogicalFoundationIsolation.mjs` | PASS |
| `designStudioNamedPresetSchema.mjs` | PASS |
| `designStudioPaintFoundation.mjs` | PASS |
| `designStudioPresentationResolver.mjs` | PASS |
| `designStudioPresetExpansion.mjs` | PASS |
| `designStudioProductionIsolation.mjs` | **FAIL — 11/12**: scanner counts `rora-frontend/src/commands/__tests__/designStudioCommand.contract.mjs` as a production importer. |
| `designStudioR3ContractSnapshot.mjs` | PASS |
| `designStudioR4AuthorityApply.mjs` | **FAIL — 11/12**: assertion that registration alone activates no recipe now encounters `showcase_wall` in the default binding policy. |
| `designStudioR4HttpContract.mjs` | PASS after placeholder import env |
| `designStudioR4PgProof.mjs` | PASS (temporary embedded Postgres) |
| `designStudioR5ChannelHubContract.mjs` | PASS |
| `designStudioR5Closure.mjs` | PASS |
| `designStudioR5Ingestion.mjs` | PASS after placeholder import env |
| `designStudioR5RuntimeProjection.mjs` | PASS |
| `designStudioRegistryAuthorities.mjs` | PASS |
| `designStudioRegistryIsolation.mjs` | **FAIL — 10/12**: same test-directory-as-production scanner error in two assertions. |
| `designStudioShapeContractFoundation.mjs` | PASS |
| `designStudioSwitchboardPresetCatalog.mjs` | PASS |
| `readerShapeContract.mjs` | PASS |
| `readerShapeContractV2.mjs` | PASS |
| `readerLayoutSelectionContract.mjs` | PASS |
| `showcaseShapeContractV2.mjs` | PASS |
| `showcaseLayoutSelectionContract.mjs` | PASS |

**CONFIRMED:** These failures are meaningful certification drift. The two isolation failures appear to be test-scanner false positives, while `designStudioR4AuthorityApply` and `showcaseCommandsContract` encode superseded system assumptions. None is evidence that current Command Panel execution is certified.

### Build, syntax, and lint

| Check | Result |
| --- | --- |
| `rora-frontend: npm run build` | **PASS** — Vite transformed 2,407 modules and completed. It warned about chunks over 500 kB; largest reported app entry was about 2.91 MB pre-gzip. |
| `backend-logic: npm run check:syntax` | **PASS**. |
| `rora-frontend: npm run lint` | **FAIL** — 105 findings: 23 errors and 82 warnings. Command-adjacent findings include unused catches in `ownerSetupBlock.jsx`, the shared action-sheet Fast Refresh warning, and a large `verseNav` dependency warning; most errors are outside panel scope. No fixes were made. |

### Named browser specs

**CONFIRMED:** The single full Playwright invocation ran all 329 discovered cases across the 13 named files with two workers. It exited 1 after 1.1 hours: **284 passed, 45 failed**. No test was skipped and no failure was fixed.

| Browser spec | Result |
| --- | --- |
| `self-verse-command-launcher.spec.ts` | **FAIL — 2 cases** |
| `resource-packs-command-panel.spec.ts` | **FAIL — 6 cases (all cases in the file)** |
| `verse-resources-command-panel.spec.ts` | **PASS** |
| `verse-resources-channel-hub.spec.ts` | **FAIL — 8 cases (all cases in the file)** |
| `verse-resources-hearth.spec.ts` | **PASS** |
| `verse-resources-open-hours.spec.ts` | **FAIL — 1 case** |
| `reader-layout-design-studio.spec.ts` | **PASS** |
| `reader-layout-design-studio-apply.spec.ts` | **PASS** |
| `channel-hub-layout-selection.spec.ts` | **FAIL — 16 cases** |
| `channel-hub-alt-layouts.spec.ts` | **PASS** |
| `reader-layout-selection.spec.ts` | **FAIL — 11 cases** |
| `reader-layouts.spec.ts` | **FAIL — 1 case** |
| `showcase-layouts.spec.ts` | **PASS** |

The failure boundaries matter:

- **CONFIRMED:** All 27 failing Creator layout-selection cases stop in their shared `openCreator` helper because `[data-testid='verse-studio']` never mounts. The retained contexts remain on Verse Hub or the Describe-a-Verse dialog. Later runtime root, reload, geometry and presentation cases in those same files pass. This proves the Creator certificate/handoff is red; it does not prove the nine mounted layouts are red. Evidence: `rora-frontend/tests/visual/channel-hub-layout-selection.spec.ts::openCreator`, `rora-frontend/tests/visual/reader-layout-selection.spec.ts::openCreator`, and their generated `test-results/*/error-context.md`.
- **CONFIRMED:** All six pack cases reach a `Switchboard is temporarily unavailable` surface. All eight Channel Hub resource cases time out waiting for `[data-region-policy='four_region_chat'], .v-chat`; their contexts show the same unavailable runtime. The resource Command Panel, Hearth and most Open Hours browser files pass, as do the Resource Core backend contracts. This is a Channel Hub browser-fixture/runtime certificate break, not evidence that Resource Core persistence failed. Evidence: the two failing specs' shared entry helpers and generated contexts.
- **CONFIRMED:** The launcher owner's test falls back to Main/Feed, and the Channel Hub anchor test reaches the unavailable Switchboard. Its ordinary-member launcher test passes. The separate 10-versus-11-section and Feed-versus-Verses static mismatches remain confirmed from source even though this browser file fails earlier.
- **CONFIRMED:** One `reader-layouts.spec.ts` coarse-pointer case exceeded the 120-second test timeout and retained only a `Loading` status; the rest of that extensive file passed. **UNVERIFIED:** whether this is deterministic or load-sensitive was not established by the mandated single run.
- **CONFIRMED:** One Open Hours case first observed the attach library, then found zero attach-row locators; the retained context shows the entire picker had closed. The source establishes the mechanism: `OpenHoursResourceMaterials` supplies a new inline `loadFn` on a parent render, `RecipeResourceMaterials` derives a new `load/loadResources`, and its effect unconditionally runs `setAttachOpen(false)`. Hearth uses the same inline-callback pattern. This is a runtime UI defect exposed by the browser certificate, not an inventory assertion alone; every other Open Hours case passed. Evidence: `rora-frontend/src/blocks/features/OpenHoursResourceMaterials.jsx`, `rora-frontend/src/blocks/features/HearthRoomMaterials.jsx`, `rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx::load/loadResources/useEffect`, and the retained Open Hours context.

**INFERRED CERTIFICATION CONSEQUENCE:** The browser corpus still provides substantial positive evidence for mounted Reader/Showcase layouts, Design Studio apply, shared Command Panel Resources, Hearth and most Open Hours behavior. It cannot currently serve as a green release certificate for Creator layout selection, Channel Hub resource composition, pack import, launcher routing, or the two isolated cases above.

## G2. What the suites actually certify

**CONFIRMED:** `commandRegistry.contract.mjs` covers provider registration/composition for Channel Hub, Hearth and Open Hours, role/capability filtering, live context, members/resources and duplicate ids. It does **not** enumerate Reader or Showcase provider inventories. Those recipes have separate static contracts, and Showcase's is currently red. Evidence: assertions/imports in `commandRegistry.contract.mjs` and `showcaseCommandsContract.mjs`.

**CONFIRMED:** The command contracts largely prove row shape, provider presence, static source wiring and bounded payloads. They do not prove the end-to-end properties in A: confirmation, runtime listener presence, service postcondition, partial failure, audit correlation, refresh, focus restoration or role equivalence across layers. Resource/Design Studio domain suites prove their own stronger authorities, not the generic command path.

**CONFIRMED STATIC MISMATCHES:** `self-verse-command-launcher.spec.ts` expects 10 section buttons while `COMMAND_SECTIONS` declares 11, and expects exit at `/main/feed` while `EXIT_VERSE` navigates to `/main/verses`. These are current source/test mismatches regardless of whether a preceding fixture failure prevents the assertion from being reached. Evidence: the spec, `commandPanelBlock.jsx::COMMAND_SECTIONS`, `verseNav.jsx::EXIT_VERSE`.

## G3. Historical GREEN certificates

**CONFIRMED:** June 17–24 Command Panel reports certify their checked snapshots: the then-current Channel Hub/Hearth/Open Hours catalogue, early embedded sections, build/lint state and a small launcher/browser set. They predate active Reader/Showcase maturity, exact Design Studio production wiring, all nine layouts, recipe retirement, Translation V2 and lifecycle. Current red static contracts, lint and browser results supersede “ALL SYSTEMS GO” as a statement about this tree. Evidence: dated reports under `docs/reports/platform-reconstruction`, the scoping report history, and G1.

## G4. V2 certification matrix

**CONFIRMED MATRIX DEFINITION:** Use nine valid active recipe-layout pairs (three layouts each for Channel Hub, Reader, Showcase), 14 literal role inputs (`owner`, `admin`, `cohost`, `co_host`, `co-host`, `host`, `steward`, `mod`, `moderator`, `member`, `guest`, `visitor`, unknown, missing), three lifecycle states (`active`, `archived`, `discarded`), four Design authority states (`testing`, `sealed`, `suspended`, absent), and panel enabled/disabled.

The literal cross product is:

`9 × 14 × 3 × 4 × 2 = 3,024 cases`.

The active/mountable subset is:

`9 × 14 × 1 × 4 × 2 = 1,008 cases`.

Correlations:

- recipe and layout are correlated: there are nine valid pairs, not 3 recipes × all 9 layout ids;
- archived/discarded rows do not mount a Verse runtime, so their expected result is route/list exclusion rather than command parity;
- exact Studio descriptors are effectively correlated with canonical recipe, binding state and owner eligibility; nonowners should not receive a usable descriptor;
- testing/sealed are both resolvable, suspended/absent are not;
- panel enabled is a manifest axis, but normal compiler output is broadly enabled;
- pinned-legacy and predefined are separate boundary lanes, not active-recipe lifecycle states, and need dedicated hotkey/content/authority cases.

**INFERRED CERTIFICATION VERDICT:** This is mechanically certifiable if fixtures generate authoritative contexts and every command returns a typed result. It is not practical to certify by hand and cannot be fully asserted today because window/focus dispatch has no observable completion contract. Evidence: layout catalogs, role table B1, lifecycle status/service, Design Studio binding service, panel enabled gate.

# H — Defect ledger

All items are **deferred**: this was a recon pass and no fixes were authorized. “Audit mismatch” means comments/tests/certificates claim behavior the current implementation does not provide.

| ID | Finding and reproduction | Impact | Severity | Disposition |
| --- | --- | --- | --- | --- |
| H01 | **CONFIRMED:** Attach Current Channel renders only when `currentChannelId` exists, but calls `attach('channel')` without it; payload becomes `scope_id:String(null)` = `'null'`; backend accepts nonempty schema then returns `404 CHANNEL_SCOPE_NOT_FOUND`. `commandPanelResourcesSection.jsx::attach/button`; `verseResourceService.attachResourceInternal`. | Every use of the button fails visibly; no link is created. | **broken** | Deferred |
| H02 | **CONFIRMED, scope corrected:** `requiresConfirmation` is normalized/accepted for manifest rows and never read. No first-party provider currently sets it. First-party design reset and nested member/report removal actions are destructive without the flag and without common confirmation. | Manifest/future rows can falsely advertise confirmation; current destructive actions are inconsistent. | **unsafe** | Deferred |
| H03 | **CONFIRMED:** Members View account always emits `OPEN_CHANNEL_HUB_ACCOUNT`; Reader/Showcase profile read reaches `getChannelHubMemberProfile` and returns 409 `CHANNEL_HUB_RECIPE_REQUIRED`. | Shared member directory's primary action fails on two of three active recipes. | **broken** | Deferred |
| H04 | **PARTIALLY REFUTED / CONFIRMED RELATED DEFECT:** `showcase:view-setup` correctly dispatches `view-setup`. A separate `ShowcaseHost` `add-wall-statement` path opens the panel with invalid `initialSection:'verse'`, which falls back to Overview. | The brief attributed the invalid section too broadly; the real path still misroutes a user. | **degraded** | Deferred; audit mismatch |
| H05 | **CONFIRMED:** `OPEN_OWNER_SETUP` only clears overlay. | Channel Hub/setup-progress commands can appear to run while revealing nothing. | **broken** | Deferred |
| H06 | **CONFIRMED:** fresh-creation comment claims launcher remains when panel disabled, but launcher and open path both honor disabled. | Misleads maintainers, no user-state damage. | **cosmetic** | Deferred; audit mismatch |
| H07 | **CONFIRMED:** compiled `commandPanel.style` ignored; `COMMAND_SOURCE.CONTEXT` declared/badged with no provider; `DeferredFeatureSheet` registered with no opener. | Dead contract surface and misleading extensibility. | **degraded** | Deferred |
| H08 | **CONFIRMED:** `rora:command-panel:execute` has no repository listener/sink. | Claimed telemetry is discarded; no operational trace/correlation. | **degraded** | Deferred |
| H09 | **CONFIRMED:** access request UI offers Approve and describes resolved states; backend deliberately returns 409 `ACCESS_APPROVAL_UNSUPPORTED`. | Approve always fails generically; product promises a nonexistent grant. | **broken** | Deferred; acceptance-matrix mismatch |
| H10 | **CONFIRMED:** Member tools emits `REFRESH_VERSE_MEMBERS`, but VerseNav has no case. | Successful role/status changes can leave panel roster stale. | **degraded** | Deferred |
| H11 | **CONFIRMED:** mute writes expiry metadata; no canonical send/write path reads `muted_until`. | Operator sees success/audit but member is not muted. | **unsafe** | Deferred |
| H12 | **CONFIRMED:** `slow_mode_seconds` is stored/serialized but not enforced by any send path. | A configured-looking anti-spam control does nothing. | **unsafe** | Deferred |
| H13 | **CONFIRMED:** Resolve & remove resource commits report transition, treats resource failure as nonfatal, route drops failure detail, UI reloads resolved. | False completion can leave harmful content live. | **unsafe** | Deferred |
| H14 | **CONFIRMED:** Resource create can succeed while requested initial placement fails; response remains success with no warning. | User believes creation workflow completed; placement is missing. | **degraded** | Deferred |
| H15 | **CONFIRMED:** analytics/overview wrappers convert nonmissing read failures to available zero; UI ignores attached error. | Operational outage looks like real inactivity and can drive wrong decisions. | **unsafe** | Deferred |
| H16 | **CONFIRMED:** normalizer/provider/backend role vocabularies diverge, especially admin and co-host/host/steward. | Enabled rows can 403; legitimate controls disappear; behavior changes by recipe. | **broken** | Deferred |
| H17 | **INFERRED:** canonical owner is not synthesized into `currentUserRole`; missing legacy membership is repaired as member and Resource/Studio require active owner membership. | Legacy/drifted owner can lose entry or operational controls despite canonical ownership. | **unsafe** | Deferred; production incidence unverified |
| H18 | **CONFIRMED:** owner audit and Verse audit are separate and each UI reads only one. | “Audit history” is incomplete; support investigation can miss half the actions. | **degraded** | Deferred |
| H19 | **CONFIRMED:** generic Command Panel/action-sheet host has no focus trap/return contract; `runCommand` closes before destination. Only Design Studio/profile special hosts explicitly restore. | Keyboard/screen-reader users lose context; silent focus actions worsen it. | **degraded** | Deferred |
| H20 | **CONFIRMED:** provider and malformed manifest failures use `console.warn` and silently omit rows. | Operational capabilities disappear without user/admin signal; violates repo logger convention. | **degraded** | Deferred |
| H21 | **CONFIRMED:** Translation supports three recipes but `VerseGenerateFlow` hardcodes Reader in entry state. | Fresh Showcase/Channel Hub handoff context is wrong even though canonical provider later recovers. | **degraded** | Deferred; brief mismatch |
| H22 | **CONFIRMED:** private room insert precedes owner room-membership insert without rollback. | Failed request can leave a partially provisioned room. | **unsafe** | Deferred |
| H23 | **CONFIRMED:** no in-panel/current-Verse lifecycle entry; owner must exit and find `/verse-settings`. | Terminal omits the Verse's most consequential owner operation. | **degraded** | Deferred |
| H24 | **CONFIRMED:** unknown intent, unmounted window runtime, absent focus region, missing settings route and most setup failures close/no-op without feedback. | Large silent-failure surface; impossible postcondition certification. | **unsafe** | Deferred |
| H25 | **CONFIRMED:** Showcase static command contract fails 3 assertions after runtime responsibility moved; two Studio isolation suites scan a test file as production; R4 authority suite assumes registration dormancy contradicted by default Showcase binding. | Current green certificates are unreliable and block meaningful regression signal. | **degraded** | Deferred; audit mismatch |
| H26 | **CONFIRMED:** launcher spec expects 10 sections and `/main/feed`; source has 11 and `/main/verses`. | Direct panel browser certificate is stale. | **degraded** | Deferred; audit mismatch |
| H27 | **CONFIRMED:** `command:help` just reopens the panel searching “help”; there is no substantive help command/content guarantee. | Self-referential, often empty help result. | **cosmetic** | Deferred |
| H28 | **CONFIRMED:** generic resource delete leaves storage bytes and links, while no restore UI exists. | “Delete” does not mean erasure or global revocation; stale placement/storage accumulates. | **degraded** | Deferred |
| H29 | **CONFIRMED:** fixed 11-section rail renders sections even when a recipe contributes no rows/data, producing visible empty Analytics/Support/Moderation/Diagnostics sections. | Showcase and Reader feel incomplete despite declared capabilities. | **degraded** | Deferred |
| H30 | **CONFIRMED:** frontend lint baseline is red (23 errors/82 warnings), including panel-adjacent setup/action/VerseNav findings. | A broad “lint green” certificate cannot currently be used as release evidence. | **degraded** | Deferred; certificate mismatch |
| H31 | **CONFIRMED:** the complete named Playwright run is red: 45/329 failures across seven files. The failures divide into 27 Creator-entry misses, 15 Channel Hub/pack unavailable-runtime or missing-region cases, one launcher fallback to Feed, one Reader loading timeout, and one Open Hours self-closing attach picker. **UNVERIFIED:** not every Creator/Channel Hub fixture failure and the isolated Reader timeout can be assigned to product versus fixture without focused reruns. | Historical/browser “green” claims cannot certify this tree; the passing domain contracts and 284 browser cases must not be discarded or conflated with the red boundaries. | **degraded** | Deferred; certificate/audit mismatch |
| H32 | **CONFIRMED:** `OpenHoursResourceMaterials` and `HearthRoomMaterials` pass inline `loadFn` callbacks; any wrapper-parent rerender changes that identity, which changes `RecipeResourceMaterials.loadResources` and reruns an effect that closes the attach picker. The Open Hours browser case observes the library before it disappears. | A manager can lose an in-progress attach choice with no message; both retired Hybrid Club resource wrappers are structurally susceptible. | **broken** | Deferred |

Disposition summary: **fixed — none; partially fixed — none; deferred — H01–H32.** Explicit audit/certificate mismatches are H04, H06, H09, H21, H25, H26, H30 and H31. H17 remains incidence-unverified; H31 retains unresolved attribution for the Creator/Channel Hub fixture clusters and the isolated Reader timeout.

# I — Build or replace

## I1. What should survive

- **Provider registry — survive structurally.** **CONFIRMED:** it isolates recipe inventories, supports later-source override, and allowed Reader/Showcase to mature without central recipe branches. Manifest provider trust still needs a boundary. Evidence: `recipeProviderRegistry.js`, `commandRegistry.runProviders`.
- **Normalization/dedupe/group/sort — survive, not literally unchanged.** **CONFIRMED:** row shaping, visibility, capability filtering, dedupe and ordering are useful. The role rank and mutable disabled filtering cannot remain the authority model. Evidence: `commandNormalize.js` and B.
- **Section/search shell — survive visually.** **CONFIRMED:** one consistent surface and searchable grouping are valuable. Fixed empty sections, generic accessibility/focus, and close-before-result behavior need change. Evidence: `commandPanelBlock.jsx` and D3/H19.
- **Insights/Members/Resources ownership — survive.** **CONFIRMED:** these are real API-backed surfaces, not placeholders. Insights needs honest failure/history, Members needs recipe-neutral profile and refresh/role fixes, Resources needs placement/partial-failure/delete semantics. Rebuilding their entire UI would discard sound domain reuse without solving the execution problem.
- **Existing backend domain authorities — survive.** Resource Core, local moderation, Config Core, Design Studio, membership and lifecycle generally reauthorize correctly. The panel should not become a parallel canonical writer.

## I2. What must be replaced

**INFERRED:** Replace the loose `runCommand` → arbitrary string → monolithic switch/event pattern as the panel's execution contract. Its current type is effectively `void`: it cannot say accepted, cancelled, unavailable, failed, partially applied or completed; cannot enforce confirmation; cannot correlate audit; and cannot certify listener/postcondition presence. Adding more intents multiplies invisible states. Evidence: A/H.

**INFERRED:** Do not replace every underlying transport. Sheet APIs, embedded sections, focus/navigation and runtime dispatch are legitimately different implementation shapes. They can share minimum observable guarantees:

- the handler exists and accepts/rejects before the panel disappears;
- canonical authority is named and remains server-side for writes;
- confirmation policy is enforced for destructive semantics;
- execution has a correlation/idempotency posture;
- completion, cancellation, failure and partial failure are observable;
- audit/refresh expectations are declared;
- focus ends at a known destination or returns to the trigger.

This is a requirement-level conclusion, not a detailed architecture proposal.

## I3. Smallest safe-to-extend change versus completeness

**INFERRED — MINIMUM HARDENING:** Before adding commands, constrain executable intents to registered handlers, make every handler return an observable result (including unavailable/partial), enforce declared confirmation at the common boundary, fail unknown handlers visibly, retain/restore focus, and resolve roles through one canonical equivalence contract. Existing destination APIs can remain. This closes the most dangerous extension seams without a full rewrite.

**INFERRED — COMPLETENESS IS LATER:** Lifecycle entry, recipe parity, cross-recipe profiles, generated-run status, richer analytics, erasure/cooldowns, subsystem binding and platform escalation are independent feature/system additions after the execution/role boundary is safe.

## I4. Phasing and dependencies

1. **Contract freeze and executable inventory (strict prerequisite).** Pin every current id/handler/authority/destructive flag/result expectation and build fixture generators for the 3,024-case matrix.
2. **Execution and role hardening (strict prerequisite to expansion).** Observable handler result, allowlist, confirmation/focus, correlation posture, canonical role equivalence. Domain writers stay unchanged.
3. **Repair current unsafe/broken paths (depends on 2 for consistent results).** Mute/slow-mode enforcement or honest removal, report/resource partial failure, channel attach, profile routing, access approval removal, member refresh, analytics failures.
4. **Integration/completeness parity (mostly parallel after 2).** Lifecycle discovery, active recipe row parity, generated handoff, empty-section logic, audit unification/read composition.
5. **New systems (parallel domain work after authority/data contracts are decided).** Historical analytics, Verse-scoped purge, adaptive attachment, diagnostics, platform escalation.
6. **Matrix certification and rollout (depends on relevant preceding phases).** Contract tests first, then domain integration, layout/browser/a11y, lifecycle/binding states and negative roles.

Parallelizable within those constraints: per-recipe provider repair, focus/accessibility shell work, test fixture construction and domain read-model work. Strictly ordered: authority/result contract before new destructive commands; schema/service authority before exposing historical analytics/erasure/attachments; enforcement before claiming cooldown.

## I5. What to build first

**INFERRED:** Build the observable execution/authority contract first. The current UI is already capable of presenting more commands, and the backend already owns most safe writes. Expansion before execution assurance would turn every new operation into another unprovable close-and-hope path, especially for destructive and multi-write actions.

# J — Independent analysis

## J1. Single most dangerous property

**INFERRED:** The panel can communicate completion through disappearance rather than evidence. Closing the overlay is the only universal immediate outcome, so silent no-op, backend rejection, partial write and real success begin with the same user-visible event. The moderation resolve/remove path proves this is already more than theoretical.

## J2. What the scoping recon/brief got wrong or understated

- **CONFIRMED:** Translation is not Reader-only; the backend has three active adapters. The hardcoded Reader bug is a frontend handoff drift.
- **CONFIRMED:** The role problem is also an identity invariant problem: owner UI authority derives only from membership role even where backend canonical ownership is separate.
- **CONFIRMED:** Temporary mute and slow mode are not merely incomplete panel controls; their stored state is unenforced.
- **CONFIRMED:** The two audit streams create two incompatible histories, not just “audit exists.”
- **CONFIRMED:** Cross-recipe Members is materially broken because its account destination rejects two active recipes.
- **CONFIRMED:** Resource/report services deliberately permit hidden partial success, widening the execution-contract concern into a present safety defect.
- **CONFIRMED:** Design Studio integration is stronger than the brief's skeptical framing, while its old tests are weaker than their green history suggests.

## J3. Widest intent/implementation gap

**CONFIRMED:** The widest gap is the belief that the panel holds learning, retention and erasure. It holds none of those systems. It reads live counts, lists raw operational rows, and launches authorities elsewhere. Adaptive systems do exist in Aesthetic/Discovery, which makes this a wiring/governance question, but there is no generic learning attachment. Erasure exists only as platform-root account authority, not Verse-owner scope. Long-term owner analytics does not exist as a per-Verse time series.

## J4. Defects a user can hit today

**CONFIRMED:** Attach Current Channel always fails; Approve access always fails; Reader/Showcase View account returns recipe-required; Channel Hub setup can close to nowhere; mute reports success without restriction; resolved resource reports can leave target live; roster can stay stale after moderation; analytics can show outage as zero; and the Open Hours/Hearth attach picker can reset closed on a parent render. These require no hypothetical manifest injection.

## J5. What would still be wrong if V2 only followed the surface implications

**INFERRED:** A polished unified panel over today's endpoints would still misrepresent system capability. It could make commands reliable while leaving no historical analytics, no local erasure, no enforced mute/slow mode, no platform escalation, no attachable moderation/diagnostics, and split audit truth. The blueprint must distinguish “expose existing authority” from “invent missing system.”

## J6. Three blueprint obligations not sufficiently specified by the brief

1. **Transaction and compensation policy across domain boundaries.** Which operation is primary, what partial success means, what rolls back, and what receipt/audit survives—especially Resource create+attach and report resolve+remove.
2. **Identity/role source of truth and repair policy.** How canonical ownership, membership role, aliases, inactive/missing membership and future roles resolve consistently at entry, presentation and backend authority.
3. **Data governance for terminal-grade operations.** Retention, privacy, subject notification, legal/audit survival, metric definitions/versioning and deletion propagation through raw content, storage, embeddings/signals and platform indexes.

An accessibility/focus contract and mechanically generated state-matrix fixtures are also necessary, but they follow from the execution/certification requirements more directly than the three cross-system obligations above.

# K — Material file inventory

This inventory lists files or tight file families whose contents were materially inspected. Broad search hits and generated dependency files are excluded.

## K1. Brief, baseline and historical evidence

- `AGENTS.md`
- `docs/parking2.md`
- `docs/parking3.md`
- `docs/reports/command-panel-scoping-recon-2026-08-18.md`
- `docs/reports/platform-context/command-panel-verse-creator-current-state-report.md`
- `docs/reports/platform-reconstruction/command-panel-provider-architecture-report.md`
- `docs/reports/platform-reconstruction/command-panel-live-context-sections-report.md`
- `docs/reports/platform-reconstruction/command-panel-final-certification-report.md`
- `docs/reports/platform-reconstruction/command-panel-admin-visual-refinement-report.md`
- `docs/reports/self-verse-command-panel-exit-route-lock-2026-06-24.md`

## K2. Command model and providers

- `rora-frontend/src/commands/commandGroups.js`
- `rora-frontend/src/commands/commandTypes.js`
- `rora-frontend/src/commands/commandNormalize.js`
- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/recipeLiveContext.js`
- `rora-frontend/src/commands/recipeRuntimeActionRegistry.js`
- `rora-frontend/src/commands/providers/globalCommands.js`
- `rora-frontend/src/commands/providers/archetypeCommands.js`
- `rora-frontend/src/commands/providers/memberCommands.js`
- `rora-frontend/src/commands/providers/resourceCommands.js`
- `rora-frontend/src/commands/providers/runtimeCommands.js`
- `rora-frontend/src/commands/providers/manifestCommands.js`
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`
- `rora-frontend/src/commands/providers/channelHubCommands.js`
- `rora-frontend/src/commands/providers/readerCommands.js`
- `rora-frontend/src/commands/providers/showcaseCommands.js`
- `rora-frontend/src/commands/providers/hearthCommands.js`
- `rora-frontend/src/commands/providers/openHoursCommands.js`
- `rora-frontend/src/commands/providers/collectionAtlasCommands.js`
- `rora-frontend/src/commands/providers/discoveryLoopCommands.js`

## K3. Panel, sheets, shell and browser clients

- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/commandPanelInsightsSection.jsx`
- `rora-frontend/src/blocks/features/commandPanelMembersSection.jsx`
- `rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx`
- `rora-frontend/src/blocks/features/commandPanelResourcePacksPanel.jsx`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `rora-frontend/src/blocks/features/ownerSetupBlock.jsx`
- `rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx`
- `rora-frontend/src/selfVerseCommandLauncher.css`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/verseContext.js`
- `rora-frontend/src/main.jsx`
- `rora-frontend/src/blocks/features/verseStripBlock.jsx`
- `rora-frontend/src/blocks/features/verseDrawerBlock.jsx`
- `rora-frontend/src/blocks/features/verseIdentityBlock.jsx`
- `rora-frontend/src/api/verseResources.js`
- `rora-frontend/src/api/verseResourcesCore.js`
- `rora-frontend/src/api/resourcePacks.js`
- `rora-frontend/src/api/resourcePacksCore.js`
- `rora-frontend/src/api/channelResourceShelf.js`
- `rora-frontend/src/api/resourceAdapterShared.js`

## K4. Active recipe runtimes, profiles and layouts

- `rora-frontend/src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx`
- `rora-frontend/src/blocks/features/channel-hub/runtime/context/contextControlAdapter.js`
- `rora-frontend/src/blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js`
- `rora-frontend/src/blocks/features/channelListBlock.jsx`
- `rora-frontend/src/blocks/features/channelStageBlock.jsx`
- `rora-frontend/src/blocks/features/chatroomRailBlock.jsx`
- `rora-frontend/src/blocks/features/suggestedChannelsBlock.jsx`
- `rora-frontend/src/blocks/features/channelResourceShelf.jsx`
- `rora-frontend/src/blocks/features/channel-hub/profile/ChannelHubProfileHost.jsx`
- `rora-frontend/src/blocks/features/channel-hub/profile/ChannelHubProfileOverlay.jsx`
- `rora-frontend/src/blocks/features/channel-hub/profile/profileController.js`
- `rora-frontend/src/blocks/features/channel-hub/profile/profileTransport.js`
- `rora-frontend/src/blocks/features/channel-hub/profile/profileContract.js`
- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx`
- `rora-frontend/src/blocks/features/reader/useReaderRuntime.js`
- `rora-frontend/src/blocks/features/reader/ReaderComposer.jsx`
- `rora-frontend/src/blocks/features/reader/ReaderView.jsx`
- `rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx`
- `rora-frontend/src/blocks/features/reader/parts/ReaderOverlays.jsx`
- `rora-frontend/src/blocks/features/reader/readerWork.js`
- `rora-frontend/src/blocks/features/reader/presentation/readerLayoutCatalog.js`
- `rora-frontend/src/blocks/features/showcaseWallBlock.jsx`
- `rora-frontend/src/blocks/features/showcase/ShowcaseHost.jsx`
- `rora-frontend/src/blocks/features/showcase/useShowcaseRuntime.js`
- `rora-frontend/src/blocks/features/showcase/ShowcaseComposer.jsx`
- `rora-frontend/src/blocks/features/showcase/ShowcaseMaterialsShelf.jsx`
- `rora-frontend/src/blocks/features/showcase/ShowcaseWorkPlate.jsx`
- `rora-frontend/src/blocks/features/showcase/ShowcaseWorkView.jsx`
- `rora-frontend/src/blocks/features/showcase/showcaseWork.js`
- `rora-frontend/src/blocks/features/showcase/showcaseMedia.js`
- `rora-frontend/src/blocks/features/showcase/presentation/showcaseLayoutCatalog.js`
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx`
- `rora-frontend/src/blocks/features/OpenHoursResourceMaterials.jsx`
- `rora-frontend/src/blocks/features/HearthRoomMaterials.jsx`
- `rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx`
- `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx`
- `rora-frontend/src/blocks/features/discoveryLoopBlock.jsx`

## K5. Creation, translation, config and lifecycle

- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `rora-frontend/src/pages/VerseGenerateFlow.jsx`
- `rora-frontend/src/main/verseSettings/components/OwnedVerseLifecycleSection.jsx`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/translation/core/registry.mjs`
- `backend-logic/verseArch/translation/core/planner.mjs`
- `backend-logic/verseArch/translation/core/resolver.mjs`
- `backend-logic/verseArch/translation/translationRoutes.js`
- `backend-logic/verseArch/translation/recipes/reader/index.mjs`
- `backend-logic/verseArch/translation/recipes/showcase/index.mjs`
- `backend-logic/verseArch/translation/recipes/channelHub/index.mjs`
- `backend-logic/verseArch/configCore/configProvider.js`
- `backend-logic/verseArch/configCore/legacyTranslator.js`
- `backend-logic/verseArch/configCore/canonicalizeVerse.js`
- `backend-logic/verseArch/configCore/configCoreModel.js`
- `backend-logic/verseArch/configCore/mutationCommandRegistry.js`
- `backend-logic/verseArch/lifecycle/verseLifecycleStatus.js`
- `backend-logic/verseArch/lifecycle/verseLifecycleService.js`
- `backend-logic/verseArch/lifecycle/verseLifecycleRoutes.js`
- `backend-logic/verseArch/shared/verseContentSubstrate.js`
- `backend-logic/roraArch/models/identityModel.js`

## K6. Design Studio

- `rora-frontend/src/main/utils/channelHubDesignAuthority.js`
- `rora-frontend/src/main/utils/designStudioApplyConvergence.mjs`
- `rora-frontend/src/main/utils/designStudioOverlayShell.mjs`
- `rora-frontend/src/blocks/features/designStudioRuntimeHost.jsx`
- `rora-frontend/src/blocks/features/designStudioBootFrame.jsx`
- `rora-frontend/src/designStudio/DesignStudioOverlay.jsx`
- `backend-logic/verseArch/designStudio/designStudioBindingService.js`
- `backend-logic/verseArch/designStudio/designStudioBindingModel.js`
- `backend-logic/verseArch/designStudio/designStudioDefaultBindingPolicy.js`
- `backend-logic/verseArch/designStudio/designStudioService.js`
- `backend-logic/verseArch/designStudio/designStudioRepairAuthority.js`
- `backend-logic/verseArch/designStudio/targetAuthorities.js`
- `backend-logic/verseArch/designStudio/core/registryCatalog.mjs`
- Reader, Showcase and Channel Hub shape contracts/token projections under `backend-logic/verseArch/designStudio/core/recipes/`.

## K7. Backend Verse, moderation, analytics, resources and support

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/moderationRoutes.js`
- `backend-logic/verseArch/services/verseModerationService.js`
- `backend-logic/verseArch/services/verseAnalyticsService.js`
- `backend-logic/verseArch/services/auditService.js`
- `backend-logic/verseArch/controlPlane/controlOverviewService.js`
- `backend-logic/verseArch/controlPlane/ownerAuditService.js`
- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js`
- `backend-logic/verseArch/resources/verseResourceRoutes.js`
- `backend-logic/verseArch/resources/verseResourceController.js`
- `backend-logic/verseArch/resources/verseResourceService.js`
- `backend-logic/verseArch/resources/verseResourceModel.js`
- `backend-logic/verseArch/resources/verseResourcePermissions.js`
- `backend-logic/verseArch/resources/verseResourceSchemas.js`
- `backend-logic/verseArch/resourcePacks/resourcePackService.js`
- `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js`
- `backend-logic/verseArch/recipes/readerRuntimeService.js`
- `backend-logic/verseArch/recipes/showcaseRuntimeService.js`
- `backend-logic/verseArch/recipes/showcaseRoutes.js`
- `backend-logic/verseArch/channelHub/profile/profileRoutes.js`
- `backend-logic/verseArch/channelHub/profile/profileService.js`
- `backend-logic/verseArch/channelHub/profile/profileSaveService.js`
- `backend-logic/verseArch/channelHub/send/reliableSendService.js`
- `backend-logic/verseArch/services/channelHubChatAuthority.js`

## K8. Learning, retention and platform boundary

- `backend-logic/scripts/sql/2026-07-08_self_verse_signals.sql`
- `backend-logic/verseArch/selfVerseSignals/selfVerseSignalService.js`
- `backend-logic/verseArch/discoveryLoop/discoveryLoopRankingService.js`
- `backend-logic/verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureService.js`
- `backend-logic/verseArch/selfVerseMediaFeatures/selfVerseEmbeddingAdapter.js`
- `backend-logic/scripts/computeDailyStats.js`
- `backend-logic/roraArch/models/verseHubModel.js`
- `backend-logic/scripts/purgeVerseSubaccounts.js`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js`
- `backend-logic/moderationArch/privilege/privilegeSafetyGuard.js`
- `backend-logic/roraArch/models/mainContentModel.js`

## K9. Executed contracts and browser specs

- The nine frontend command contracts named in G1 under `rora-frontend/src/commands/__tests__/`.
- The explicit backend, Design Studio, lifecycle, Resource Core, and recipe shape/layout contracts named in G1 under `backend-logic/tests/`.
- `rora-frontend/playwright.config.ts`
- `rora-frontend/tests/visual/self-verse-command-launcher.spec.ts`
- `rora-frontend/tests/visual/resource-packs-command-panel.spec.ts`
- `rora-frontend/tests/visual/verse-resources-command-panel.spec.ts`
- `rora-frontend/tests/visual/verse-resources-channel-hub.spec.ts`
- `rora-frontend/tests/visual/verse-resources-hearth.spec.ts`
- `rora-frontend/tests/visual/verse-resources-open-hours.spec.ts`
- `rora-frontend/tests/visual/reader-layout-design-studio.spec.ts`
- `rora-frontend/tests/visual/reader-layout-design-studio-apply.spec.ts`
- `rora-frontend/tests/visual/channel-hub-layout-selection.spec.ts`
- `rora-frontend/tests/visual/channel-hub-alt-layouts.spec.ts`
- `rora-frontend/tests/visual/reader-layout-selection.spec.ts`
- `rora-frontend/tests/visual/reader-layouts.spec.ts`
- `rora-frontend/tests/visual/showcase-layouts.spec.ts`
- Generated failed-case contexts/traces under `rora-frontend/test-results/` were inspected to classify browser failure boundaries.

# Final recommendation

**INFERRED:** Preserve the catalogue/presentation work and the existing canonical domain services. Do not expand the current free-form intent executor. First make execution observable, bounded, confirmable, role-coherent and focus-safe; then repair today's false-success paths; then add completeness. If the intended V2 genuinely includes learning, retention, erasure, cooldowns, diagnostics attachment and platform escalation, plan it explicitly as systems work rather than describing new panel rows as those systems.
