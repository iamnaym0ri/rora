# Hybrid Club Resource Adapters Inspection Report

Date: 2026-06-23

Scope: HC-R0 read-only inspection for Open Hours and Hearth Resource adapters.

Verdict: READY WITH CAVEATS

This report is an execution handoff for the next implementation pass. It maps how Open Hours and Hearth should reuse the existing Verse Resource Core without duplicating storage, permissions, moderation, or Resource Library behavior.

## 1. Verdict

READY WITH CAVEATS.

Open Hours and Hearth can be implemented against the certified Verse Resource Core, but neither adapter can be added safely until Resource Core scope handling is widened beyond the current `verse` and `channel` assumptions. The current database constraints, backend schema enum, service link-shaping logic, model scope queries, frontend client allowlists, and moderation report context schema all still assume only `verse` and `channel` placements.

The correct path is not to build new storage or per-recipe libraries. The implementation should:

1. Widen Resource Core scope support.
2. Add thin Open Hours and Hearth adapter routes backed by Resource Core.
3. Extend the existing Command Panel Resource Library with recipe placement affordances.
4. Reuse the R6 private file access endpoint and resource report target flow.

## 2. Executive Summary

Verse Resources Core is present and certified through R6. It already owns resource rows, polymorphic link rows, link/text/file creation, private storage, signed URL access, visibility filtering, manager-only mutations, moderation removal, reporting snapshots, and cleanup by scope.

Channel Hub is the reference adapter. It adds a narrow route that lists resources for a channel scope, uses generic Resource Core attach/detach endpoints, renders a runtime shelf, opens files through the access endpoint, reports resources with `target_type: resource`, and removes only link rows when a channel is archived.

Open Hours and Hearth should follow the same adapter pattern. The recipe adapters should define placement meaning and UI only. They should not create new file tables, storage buckets, report targets, permission systems, or separate Resource Library screens.

The recommended first-pass scope map is:

- `open_hours` with `scope_id = "main"` for recipe-wide Open Hours materials.
- `open_hours_cadence` with `scope_id = cadence.id` for host materials tied to a cadence.
- `hearth` with `scope_id = "main"` for durable Hearth room materials.

Deferred scope types:

- `open_hours_session` should wait until product explicitly needs per-ritual resource packets.
- `hearth_room` should not be added now because the current Hearth implementation has no room table or stable room id.
- `hearth_pin_area` should not be added now because it risks confusing resources with Hearth pins and drops.

Open Hours should be implemented before Hearth inside a combined pass. It has clearer stable cadence entities and a more utilitarian "materials" fit. Hearth is feasible, but its UX is ambient/social, so the implementation must avoid making it feel like a generic file cabinet and must keep resources distinct from drops and pins.

## 3. Context Re-Gathered

Primary brief:

- `docs/parking2.md`

Verse Resource reports inspected:

- `docs/reports/platform-reconstruction/verse-resources-r0-decision-lock-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r1-core-backend-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r2-command-panel-library-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r3-channel-hub-runtime-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r4-moderation-reporting-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r5-certification-platform-awareness-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r6-private-storage-live-e2e-report.md`
- `docs/reports/platform-context/verse-resources-current-state-report.md`

Report caveat:

- `verse-resources-r1-core-backend-report.md` is malformed in this checkout. It is a 3-byte file and does not contain the expected R1 report body. R1 conclusions in this handoff are therefore grounded in source files, SQL artifacts, and later R2-R6 reports.

Recipe reports inspected:

- `docs/reports/self-verse-recipe-construction/phase-03-hearth-core-report.md`
- `docs/reports/self-verse-recipe-construction/phase-04-hearth-ga-report.md`
- `docs/reports/self-verse-recipe-construction/phase-05-open-hours-cadence-report.md`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-hybrid-club-certification-report.md`

Report caveat:

- No `docs/reports/platform-reconstruction/open-hours*` or `docs/reports/platform-reconstruction/hearth*` reports were present. The current Open Hours and Hearth state was inspected from the recipe construction reports and source.

Resource Core source inspected:

- `backend-logic/verseArch/resources/verseResourceModel.js`
- `backend-logic/verseArch/resources/verseResourceService.js`
- `backend-logic/verseArch/resources/verseResourceController.js`
- `backend-logic/verseArch/resources/verseResourceRoutes.js`
- `backend-logic/verseArch/resources/verseResourcePermissions.js`
- `backend-logic/verseArch/resources/verseResourceSchemas.js`
- `backend-logic/verseArch/resources/resourceTypeRegistry.js`
- `backend-logic/shared/resourceStorage.js`
- `backend-logic/verseArch/services/verseModerationService.js`
- `backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js`
- `backend-logic/verseArch/controlPlane/controlOverviewService.js`
- `backend-logic/verseArch/controlPlane/controlTaxonomy.js`
- `backend-logic/scripts/sql/2026-06-20_verse_resources.sql`
- `backend-logic/scripts/sql/2026-06-21_verse_resource_private_storage.sql`
- `backend-logic/scripts/sql/2026-06-21_moderation_report_target_type_fix.sql`

Channel Hub and frontend Resource Library source inspected:

- `rora-frontend/src/api/verseResourcesCore.js`
- `rora-frontend/src/api/channelResourceShelf.js`
- `rora-frontend/src/blocks/features/channelResourceShelf.jsx`
- `rora-frontend/src/blocks/features/channelStageBlock.jsx`
- `rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx`
- `rora-frontend/src/commands/providers/resourceCommands.js`
- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/commandGroups.js`
- `rora-frontend/src/commands/__tests__/channelResources.contract.mjs`
- `rora-frontend/src/commands/__tests__/verseResourceReporting.contract.mjs`
- `backend-logic/tests/verseChannelResourceCleanup.contract.mjs`

Open Hours source inspected:

- `backend-logic/verseArch/openHoursCadence/cadenceModel.js`
- `backend-logic/verseArch/openHoursCadence/cadenceService.js`
- `backend-logic/verseArch/openHoursCadence/cadenceRoutes.js`
- `backend-logic/verseArch/openHoursCadence/cadenceController.js`
- `backend-logic/verseArch/openHoursCadence/cadencePolicy.js`
- `backend-logic/verseArch/openHoursGA/openHoursGAModel.js`
- `backend-logic/verseArch/openHoursGA/openHoursGAService.js`
- `backend-logic/verseArch/openHoursGA/openHoursGARoutes.js`
- `backend-logic/verseArch/openHoursGA/openHoursGAController.js`
- `rora-frontend/src/blocks/features/useOpenHoursCadence.js`
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx`
- `rora-frontend/src/commands/providers/openHoursCommands.js`
- `backend-logic/scripts/sql/2026-06-16_open_hours_cadence.sql`

Hearth source inspected:

- `backend-logic/verseArch/hearthCore/hearthCoreRoutes.js`
- `backend-logic/verseArch/hearthCore/hearthCoreController.js`
- `backend-logic/verseArch/ambientRoomState/ambientRoomStateModel.js`
- `backend-logic/verseArch/presenceTrace/presenceTraceModel.js`
- `backend-logic/verseArch/hearthGA/hearthGAModel.js`
- `backend-logic/verseArch/hearthGA/hearthGAService.js`
- `backend-logic/verseArch/hearthGA/hearthGAPolicy.js`
- `backend-logic/scripts/sql/2026-06-15_verse_ambient_trace.sql`
- `backend-logic/scripts/sql/2026-06-16_hearth_ga_pins_drops.sql`
- `rora-frontend/src/blocks/features/useHearthCore.js`
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx`

## 4. Existing Resource Core Summary

Resource Core already provides the public service functions the adapters need.

Listing:

- `listResources(ctxInput, rawFilters, db)` lists resources in a verse and can filter by scope.
- `getResource(ctxInput, resourceId, db)` reads one resource.
- `listScopeResources(ctxInput, scopeType, scopeId, db)` returns resources linked to a scope as `{ scope, items: [{ link, resource }] }`.
- `listLinks(ctxInput, resourceId, db)` returns placement links for a resource.

Creation:

- `createResource(ctxInput, rawPayload, file, db)` is the generic creator.
- `createLinkResource(ctxInput, payload, db)` creates link resources.
- `createTextResource(ctxInput, payload, db)` creates text resources.
- `createFileResource(ctxInput, payload, file, db)` creates file/image/pdf resources.

Mutation:

- `updateResource(ctxInput, resourceId, rawPayload, db)` updates metadata/visibility.
- `archiveResource(ctxInput, resourceId, db)` archives a resource row.
- `deleteResource(ctxInput, resourceId, db)` soft-deletes a resource row.
- `attachResource(ctxInput, resourceId, scopePayload, db)` links a resource to a scope.
- `detachResource(ctxInput, resourceId, linkId, db)` removes one link row.

Private file access:

- `getResourceAccess(ctxInput, resourceId, db)` is the only path adapters should use for file opening when a file does not have a direct public URL.
- Public/legacy files return a public URL.
- Private files return a short-lived signed URL after `canViewResource` passes.
- The signed URL is never stored on a resource row or shaped into list responses.

Cleanup:

- `removeResourceLinksForScope({ verseId, scopeType, scopeId, actor, reason, db })` removes link rows for one scope and leaves resource rows intact.
- The current helper is conceptually the right cleanup helper for Open Hours and Hearth.
- It currently rejects all non-`verse`/`channel` scope types and must be widened before use for recipes.

Moderation:

- `moderateResource({ verseId, resourceId, moderationStatus, actor, reason, reportId }, db)` removes/restores resources by setting resource moderation state.
- Resource reports use `target_type: resource` and store the resource id in the overloaded object id field used by `message_id`.
- `buildResourceReportSnapshot` records bounded resource metadata and placement context without exposing raw file URLs, object keys, signed URLs, or private storage details.

Permissions:

- Managers can create, update, attach, detach, archive, and delete.
- View access is driven by resource visibility plus any link-level narrowing.
- Link access restrictions only narrow access and never widen it.
- Non-managers do not see archived/deleted/removed resources.

Storage:

- R6 private storage is current.
- `rora-resource-private` is the private bucket.
- `RESOURCE_SIGNED_URL_TTL_SECONDS` defaults to 120 seconds and is clamped.
- `storage_access_mode = "private"` means no public URL should be opened directly.
- `storage_access_mode = "public"` means public/legacy direct URL behavior.

Current accepted scope types:

- Backend zod schema accepts only `verse` and `channel`.
- SQL `verse_resource_links_scope_type_chk` accepts only `verse` and `channel`.
- SQL `verse_resource_links_scope_id_chk` requires `verse` to have `scope_id IS NULL` and `channel` to have a non-empty `scope_id`.
- Frontend `verseResourcesCore.js` only forwards `verse` and `channel` in filters/create/upload payloads.
- Moderation report context schema only accepts `verse` and `channel` for `context.scope_type`.

Required Resource Core fixes before adapters:

- Widen `scopeTypeEnum` in `verseResourceSchemas.js`.
- Widen database check constraints on `verse_resource_links`.
- Generalize `attachResource` link shaping. It currently sets `scope_id` only when `scope_type === "channel"` and otherwise writes `null`.
- Generalize `listScopeResources` and `removeResourceLinksForScope` validation.
- Generalize model query logic. `listLinksForScope` and `removeResourceLinksForScope` currently treat `channel` as the only scope with a non-null `scope_id`; every other scope behaves like `verse`.
- Widen frontend client allowlists in `verseResourcesCore.js`.
- Widen resource report placement context validation in `verseModerationReportCreateSchema.js`.

Stale public-only caveat:

- `resourceTypeRegistry.js` still contains comments saying file/image/pdf are public-safe only and that there is no signed/private access. That is stale after R6. It does not block adapters, but implementation should update or avoid copying this stale wording.

## 5. Channel Hub Adapter Reference Pattern

Channel Hub is the correct adapter pattern to follow.

Backend list route:

- `GET /verses/:id/channels/:channelId/resources`
- Implemented in `verseResourceRoutes.js`.
- Handled by `listChannelResources` in `verseResourceController.js`.
- Calls `service.listScopeResources({ verseId, userId }, "channel", String(channelId))`.

Attach/detach:

- Channel Hub uses generic Resource Core endpoints:
  - `POST /verses/:id/resources/:resourceId/links`
  - `DELETE /verses/:id/resources/:resourceId/links/:linkId`
- The attach payload is `{ scope_type: "channel", scope_id: String(channelId) }`.
- No separate Channel resource table exists.

Display:

- `ChannelResourceShelf` renders in `channelStageBlock.jsx` above the chat stage.
- Managers see the shelf even when empty so attach/manage controls remain reachable.
- Non-managers see it only when there are visible items.
- The shelf renders linked resources from `{ link, resource }` pairs.

Private file opening:

- `ChannelResourceShelf` uses the shared resource client access endpoint for file resources that do not expose a direct public URL.
- The shelf opens the returned URL, whether permanent public or short-lived signed.
- It does not read private storage bucket/object metadata directly.

Reporting:

- `buildResourceReportPayload` sends `target_type: "resource"`.
- The reported resource id rides as the object id.
- Placement is stored in `context`, including `link_id`, `scope_type`, `scope_id`, `channel_id`, `channel_slug`, and `surface`.
- It deliberately never reports `resource_link` as a target.

Cleanup:

- Channel archive calls `removeResourceLinksForScope({ verseId, scopeType: "channel", scopeId: String(channelId), actor, reason: "channel_deleted" })`.
- Cleanup removes only link rows.
- Resource rows remain in the verse library.
- Cleanup is non-fatal to channel archive and is logged/audited.

Reusable for Open Hours and Hearth:

- Thin adapter list route backed by `listScopeResources`.
- Generic Resource Core attach/detach endpoints where scope id validation is simple.
- Manager-only attach/detach through Resource Core.
- Member read-only runtime display.
- R6 access endpoint for private files.
- `target_type: resource` report flow with recipe placement in context.
- Scope cleanup helper that deletes only placement links.

Channel-specific details that must not be copied blindly:

- Channel route shape and `channelId` semantics.
- Channel slug/name context.
- Chat-stage placement.
- Channel archive cleanup trigger.
- Four-region chat CSS and `ChannelResourceShelf` naming.
- The assumption that `channel` is the only non-verse scope with `scope_id`.

## 6. Open Hours Inspection

### Data model

Main cadence entity:

- Table: `verse_cadences`.
- Stable id: `id` UUID.
- Verse relationship: `verse_id` bigint.
- Recipe relationship: `recipe_instance_id` nullable UUID.
- Lifecycle fields: `status` values include active/paused/archived, with scheduling fields such as timezone, recurrence, days, open time, duration, next/last run, pause/skip fields, and timestamps.
- Archive/delete behavior: active cadences are archived/replaced by cadence service flows. No direct delete route was found in the inspected route map.
- Resource cleanup: needed only for `open_hours_cadence` placements when a cadence is archived/replaced and the product does not display archived cadence material. Cleanup should remove link rows, not resource rows.

Cadence run entity:

- Table: `verse_cadence_runs`.
- Stable id: `id` UUID.
- Verse relationship: `verse_id` bigint.
- Cadence relationship: `cadence_id`.
- Prompt relationship: `prompt_id`.
- Lifecycle fields: scheduled time, status values such as spawned/skipped/closed/error, timestamps, and error details.
- Archive/delete behavior: runs are read-model/execution records and cascade with cadence deletion in SQL.
- Resource cleanup: not recommended as an adapter scope in the first pass. Runs are not a user-facing stable placement surface.

Live ritual/session entity:

- Table: `verse_prompts` through the shared prompt system.
- Stable id: prompt id.
- Verse relationship: `verse_id`.
- Open Hours relationship: `cadence_id IS NOT NULL`.
- Lifecycle fields: prompt status and open/close/archive time fields.
- Archive/delete behavior: the Open Hours archive is derived from closed cadence-linked prompts and responses.
- Resource cleanup: do not implement `open_hours_session` in the first pass. If added later, use the prompt id as `scope_id`, and do not remove links on close if the archive needs to show those resources.

Featured response entity:

- Table: `verse_open_hours_featured_responses`.
- Stable id: `id` UUID.
- Verse relationship: `verse_id`.
- Related ids: `recipe_instance_id`, `cadence_id`, `prompt_id`, `response_id`.
- Lifecycle fields: status values include featured/cleared, plus featured/updated timestamps.
- Resource cleanup: not a resource anchor for the first pass. A featured response may display near a resource shelf, but should not own resources.

Streak entity:

- Table: `verse_open_hours_streaks`.
- Stable key: verse plus subaccount participation state.
- Resource cleanup: not a resource anchor.

Archive entity:

- There is no separate archive table. The archive view is derived from closed/archived cadence-linked prompt rows plus responses.
- Resource cleanup: avoid archive-specific resources in the first pass.

### Runtime surfaces

Supported Open Hours frontend surfaces in `hybridClubLoungeBlock.jsx` include:

- Open Hours layout: `data-role="open-hours-layout"`.
- Today's ritual section: `data-role="ritual"`.
- Cadence controls: `data-role="cadence-controls"`.
- This week strip: `data-role="this-week"`.
- Archive: `data-role="archive"`.
- Streak state: `data-role="streak-state"`.
- Featured response: `data-role="featured-response"`.
- Broadcast sample: `data-role="broadcast-sampling"`.

Recommended first-pass display:

- Render recipe-wide materials in a compact `OpenHoursResourceMaterials` component near Today's ritual or in the side column before the archive.
- Render cadence-specific materials only inside or adjacent to cadence controls if `open_hours_cadence` is implemented.
- Do not invent a separate session preparation area.
- Do not attach resources directly to featured responses in the first pass.
- Do not put resources inside archive cards unless `open_hours_session` is later implemented.

### Owner controls

Existing controls:

- Open Hours owners configure cadence through the cadence controls/create/update/pause/resume/skip/force-open flows.
- Existing Open Hours command provider focuses live regions such as ritual, cadence controls, archive, streak state, featured response, and broadcast sampling.

Recommended owner controls:

- Primary creation/upload/editing stays in the existing Command Panel Resource Library.
- Add Resource Library placement actions for Open Hours and Open Hours cadence.
- Add a runtime manager affordance from the Open Hours materials component: "Attach" or "Manage materials", backed by the same Resource Library picker/action sheet pattern used by Channel Hub.
- Do not duplicate the full Resource Library inside Open Hours.

### Open Hours adapter shape

Recommended backend list routes:

- `GET /verses/:id/open-hours/resources`
- `GET /verses/:id/open-hours/cadences/:cadenceId/resources`

Recommended attach/detach behavior:

- For `open_hours/main`, generic Resource Core attach/detach is acceptable:
  - `POST /verses/:id/resources/:resourceId/links` with `{ scope_type: "open_hours", scope_id: "main" }`
  - `DELETE /verses/:id/resources/:resourceId/links/:linkId`
- For `open_hours_cadence`, the safest implementation is either:
  - a thin adapter attach route that validates cadence ownership before calling `attachResource`, or
  - a Resource Core scope placement validator that verifies `cadenceId` belongs to the verse.
- Do not expose cadence-specific attach controls until invalid cadence ids fail closed.

Recommended frontend:

- Add `verseResourcesClient.listOpenHoursResources(verseId)`.
- Add `verseResourcesClient.listOpenHoursCadenceResources(verseId, cadenceId)` if cadence scope is implemented.
- Add `OpenHoursResourceMaterials` with `data-role="open-hours-resources"`.
- Reuse existing card/open/report helpers from Channel Hub by moving pure helpers into a shared module if needed.
- Add Resource Library placement labels for `Open Hours` and `Open Hours cadence`.

Open Hours should go first because:

- It has stable cadence ids.
- It has clearer host material use cases.
- Its surface is task-oriented and less likely to create product ambiguity.
- It will flush out Resource Core non-channel scope assumptions before the more UX-sensitive Hearth adapter.

## 7. Hearth Inspection

### Data model

Ambient room state:

- Table: `verse_ambient_state`.
- Stable key: `(verse_id, kind)`, with `kind = "mood"` for current Hearth room mood.
- Verse relationship: `verse_id`.
- Recipe relationship: `recipe_instance_id`.
- Lifecycle fields: label, warmth, accent, set_by, set_at, created/updated timestamps.
- Archive/delete behavior: latest-wins row, not a resource placement entity.
- Resource cleanup: no resource cleanup needed.

Presence traces:

- Table: `verse_presence_traces`.
- Stable id: `id` UUID.
- Verse relationship: `verse_id`.
- Member relationship: `subaccount_id`.
- Recipe relationship: `recipe_instance_id`.
- Lifecycle fields: kind, note, surface_ref, status visible/hidden/expired, featured fields, created/expires timestamps.
- Archive/delete behavior: expired traces are pruned by status, hidden traces are hidden.
- Resource cleanup: not recommended as a resource scope. Presence traces can be pin targets but should not own resource materials.

Hearth drops:

- Table: `verse_hearth_drops`.
- Stable id: `id` UUID.
- Verse relationship: `verse_id`.
- Recipe relationship: `recipe_instance_id`.
- Member relationship: `subaccount_id`.
- Lifecycle fields: kind note/link, body/url, status visible/hidden/deleted, timestamps.
- Archive/delete behavior: drops can be hidden/deleted.
- Resource cleanup: do not attach resources to drops in the first pass. Drops are member-authored social objects, while resources are host-curated durable materials.

Hearth pins:

- Table: `verse_hearth_pins`.
- Stable id: `id` UUID.
- Verse relationship: `verse_id`.
- Recipe relationship: `recipe_instance_id`.
- Target relationship: `target_type` and `target_id`.
- Current target type constraint: `prompt_response`, `presence_trace`, `hearth_drop`.
- Lifecycle fields: status active/removed, created_by, created_at, unpinned_by, unpinned_at.
- Archive/delete behavior: only one active pin is rendered; hidden/unresolved targets fail closed.
- Resource cleanup: do not add resources as pin targets in the first pass. That would require widening Hearth pin constraints and would confuse the product model.

Room/lounge entity:

- The current Hearth route is `/verses/:id/hearth/lounge`.
- No separate Hearth room table or stable `room_id` was found.
- Resource cleanup: do not implement `hearth_room` now.

### Runtime surfaces

Supported Hearth frontend surfaces in `hybridClubLoungeBlock.jsx` include:

- Hearth layout: `data-role="hearth-ga-layout"`.
- Pinned drop area: `data-role="pinned-drop"`.
- Prompt section: `data-role="prompt"`.
- Soft composer: `data-role="soft-composer"`.
- Presence side section: `data-role="presence"`.
- Host Steward side panel.
- Drop list with hide/pin actions.

Recommended first-pass display:

- Render durable Hearth resources as a compact `HearthResourceRail` or `HearthRoomMaterials` component with `data-role="hearth-resources"`.
- Place it in the Hearth side column near Host Steward or adjacent to the pinned area, depending on existing layout constraints.
- Label the product concept as room materials or host references, not "files".
- Keep member behavior read-only: open/report resources, no attach/detach.
- Keep manager behavior lightweight: attach/manage via Resource Library.

Unsupported surfaces to avoid:

- Do not add `hearth_room` routes or scopes because there is no room entity.
- Do not add `hearth_pin_area` unless product explicitly asks for resource pins.
- Do not create a `resource` Hearth drop kind.
- Do not widen Hearth pin target types to include resources in this pass.

### Owner controls

Existing Hearth owner controls:

- Owners can set mood.
- Owners can pin/unpin prompt responses, presence traces, and Hearth drops.
- Owners can hide drops/traces.
- Host Steward is owner-gated.

Recommended owner controls:

- Use generic Command Panel Resource Library placement actions.
- Add a small runtime "Attach" or "Manage materials" entry point for managers.
- Reuse the Channel Hub attach picker pattern where useful.
- Keep resources distinct from drops and pins in UI copy and data model.

### Hearth adapter shape

Recommended backend list route:

- `GET /verses/:id/hearth/resources`

Recommended attach/detach behavior:

- Use generic Resource Core attach/detach:
  - `POST /verses/:id/resources/:resourceId/links` with `{ scope_type: "hearth", scope_id: "main" }`
  - `DELETE /verses/:id/resources/:resourceId/links/:linkId`

Recommended frontend:

- Add `verseResourcesClient.listHearthResources(verseId)`.
- Add `HearthResourceRail` or `HearthRoomMaterials`.
- Reuse shared resource card/open/report helpers.
- Add Resource Library placement labels for `Hearth`.

UX risk:

- Hearth is ambient and social. A generic document-library block will feel wrong in this surface.
- The component should be compact and host-curated, positioned as room materials or references.
- It should not compete visually with Pinned Drop, Soft Composer, or Presence.

## 8. Command Panel / Resource Library Strategy

Each recipe should not get a separate library.

The existing Command Panel Resource Library already handles:

- API-backed resource listing.
- Link/text/file creation.
- File uploads.
- Visibility controls.
- Private/public storage copy.
- Resource detail view.
- Placement/association display.
- Channel attachment.
- Resource reports.
- File opening through the access endpoint.

Recommended Command Panel extensions:

- Add placement actions:
  - Attach to Open Hours.
  - Attach to Open Hours cadence, when an active cadence id is available.
  - Attach to Hearth.
- Add placement filters:
  - All resources.
  - Verse library.
  - Channel.
  - Open Hours.
  - Hearth.
- Add placement labels:
  - `Verse library` for `scope_type = "verse"`.
  - `Channel ${scopeId}` or channel name when known.
  - `Open Hours` for `open_hours/main`.
  - `Open Hours cadence` for `open_hours_cadence/<cadenceId>`.
  - `Hearth` for `hearth/main`.
- Add detach/manage controls for recipe links from the detail view.

Recommended runtime integration:

- Runtime adapter components should provide a manager affordance that opens the Resource Library focused on that placement or shows the same attach picker used by Channel Hub.
- Runtime components may support "New link" only if the implementation reuses the existing Resource Core create flow and does not create recipe-local storage.

Avoid:

- Separate Open Hours Library.
- Separate Hearth Library.
- Recipe-local upload forms.
- Recipe-local permission checks.
- Recipe-local report targets.
- Duplicating the private file access logic.

## 9. Scope Type Recommendation

Required scope changes for the requested adapter pass:

| Scope type | Scope id | Meaning | Display | Cleanup |
| --- | --- | --- | --- | --- |
| `open_hours` | `"main"` | Durable materials for the Open Hours recipe instance in this verse | Open Hours materials near Today's ritual or side column | No entity cleanup beyond manual detach/verse lifecycle |
| `open_hours_cadence` | `cadence.id` | Materials tied to a specific Open Hours cadence | Cadence controls or host materials area | Remove links when cadence is archived/replaced/deleted if the old cadence will not render |
| `hearth` | `"main"` | Durable host-curated room materials for Hearth | Hearth room materials/rail | No entity cleanup beyond manual detach/verse lifecycle |

Deferred scopes:

| Scope type | Status | Reason |
| --- | --- | --- |
| `open_hours_session` | Defer | Needs a product decision on per-ritual packets and archive display. If later added, use live ritual prompt id as `scope_id`. |
| `hearth_room` | Do not add now | No current Hearth room table or stable room id exists. |
| `hearth_pin_area` | Do not add now | Risks confusing Resource Core with Hearth pins. |

Required DB/schema update:

- Yes. `verse_resource_links_scope_type_chk` must include the new accepted scope types.
- Yes. `verse_resource_links_scope_id_chk` must be generalized so `verse` keeps `scope_id IS NULL`, while `channel`, `open_hours`, `open_hours_cadence`, and `hearth` require a non-empty `scope_id`.
- Yes. Backend zod schema must be widened.
- Yes. Frontend client allowlists must be widened.
- Yes. Moderation report context scope enum must be widened.

Recommended scope id rule:

- Only `verse` should use `scope_id = null`.
- Every adapter scope should use a non-empty string `scope_id`.
- Global recipe scopes should use `"main"` rather than duplicating `verse_id`, because `verse_resource_links.verse_id` already partitions links by verse.

## 10. Backend Execution Recommendation

First update Resource Core scope support:

1. In `verseResourceSchemas.js`, add `open_hours`, `open_hours_cadence`, and `hearth` to the scope enum.
2. Enforce scope id semantics:
   - `verse`: no `scope_id`.
   - all other supported scopes: non-empty `scope_id`.
3. In `verseResourceService.js`, generalize `attachResource` so it preserves `scope_id` for all non-verse scopes, not just `channel`.
4. In `verseResourceService.js`, generalize `listScopeResources` and `removeResourceLinksForScope` support checks.
5. In `verseResourceModel.js`, generalize `listLinksForScope` and `removeResourceLinksForScope`:
   - if `scopeType === "verse"`, query `scope_id IS NULL`.
   - otherwise query `scope_id = String(scopeId)`.
6. Update database check constraints directly against the live database during the implementation pass if authorized by the operator, following repo practice for small/medium Supabase changes. Do not add a migration file unless the operator wants a durable SQL artifact for this constraint change.
7. Update control overview/taxonomy copy so Resource Core awareness no longer says Channel Hub is the only runtime adapter once these adapters ship.

Recommended route map:

Open Hours:

- `GET /verses/:id/open-hours/resources`
  - Calls `listScopeResources(ctx, "open_hours", "main")`.
  - Permission filtering remains Resource Core `canViewResource`.
- `GET /verses/:id/open-hours/cadences/:cadenceId/resources`
  - Validate cadence belongs to `verseId`.
  - Calls `listScopeResources(ctx, "open_hours_cadence", String(cadenceId))`.

Hearth:

- `GET /verses/:id/hearth/resources`
  - Calls `listScopeResources(ctx, "hearth", "main")`.
  - No room id route in this pass.

Attach/detach:

- Use existing generic Resource Core endpoints for `open_hours/main` and `hearth/main`.
- For `open_hours_cadence`, either add thin adapter attach/detach routes with cadence validation or add a Resource Core placement validator before exposing UI.
- If adapter attach routes are added, they must call `attachResource` and `detachResource`; they must not write directly to `verse_resource_links`.

Report handling:

- No new backend report target type is needed for resources.
- Widen `verseModerationReportCreateSchema.js` context enum to accept new placement scopes.

Cleanup hooks:

- Add cleanup when a cadence is archived/replaced/deleted if cadence-scoped resources are implemented.
- Use `removeResourceLinksForScope`.
- Follow Channel Hub: cleanup should remove only links, preserve resource rows, log with existing logger utilities, and not corrupt the primary archive/replacement operation.

## 11. Frontend Execution Recommendation

First update the shared Resource Core client:

- In `rora-frontend/src/api/verseResourcesCore.js`, widen accepted scope types in list/create/upload/attach helpers.
- Add methods:
  - `listOpenHoursResources(verseId)`
  - `listOpenHoursCadenceResources(verseId, cadenceId)`
  - `listHearthResources(verseId)`
- Ensure private file open still goes through `getResourceAccess`.

Shared helper recommendation:

- Move pure helpers from `channelResourceShelf.js` into a neutral module if they will be reused:
  - resource title/type/metadata presentation.
  - `resourceOpenTarget`.
  - report payload builder generalized for arbitrary placement context.
- Do not create a large generic shelf abstraction unless duplication becomes meaningful. A small shared card/action helper is enough.

Open Hours components:

- Add `OpenHoursResourceMaterials`.
- Add `data-role="open-hours-resources"` for tests.
- Render near Today's ritual or side column.
- Manager states: attach, detach/manage, create link through existing Resource Library flow.
- Member states: open, report, readonly.
- Optional cadence component if implementing cadence scope: `OpenHoursCadenceResources` near `cadence-controls`.

Hearth components:

- Add `HearthResourceRail` or `HearthRoomMaterials`.
- Add `data-role="hearth-resources"` for tests.
- Render as compact host-curated room materials, likely in the side column near Host Steward or near the pinned area.
- Manager states: attach/manage.
- Member states: open, report, readonly.

Command Panel:

- Extend `CommandPanelResourcesSection.jsx` placement labels and actions.
- Add placement filter support for new scopes.
- Add route state or focused-placement support so runtime "Manage materials" can open the library at the correct placement.
- Update stale upload copy that still suggests public-safe-only uploads. Use R6 private/public/legacy wording.

Commands:

- Resource commands may stay global.
- Optional commands can focus the Resource Library on Open Hours or Hearth placement.
- Do not add recipe-specific duplicate create commands unless they call the same Resource Library section.

Visual requirements:

- Avoid nested card-heavy UI.
- Keep Open Hours materials compact and task-oriented.
- Keep Hearth materials integrated with ambient room layout and visually lighter than Pinned Drop/Soft Composer.
- Verify mobile layout because both recipe surfaces already have dense columns.

## 12. Moderation / Reporting Recommendation

Open Hours and Hearth resource reports should reuse the existing resource report flow.

Required payload behavior:

- `target_type` must remain `resource`.
- The resource id remains the reported object id.
- Placement data belongs in `context`.
- Do not introduce `resource_link` as a target type.

Recommended context examples:

Open Hours global:

```json
{
  "surface": "open_hours_resources",
  "scope_type": "open_hours",
  "scope_id": "main",
  "link_id": "<verse_resource_links.id>",
  "recipe_key": "open_hours"
}
```

Open Hours cadence:

```json
{
  "surface": "open_hours_cadence_resources",
  "scope_type": "open_hours_cadence",
  "scope_id": "<cadence.id>",
  "cadence_id": "<cadence.id>",
  "link_id": "<verse_resource_links.id>",
  "recipe_key": "open_hours"
}
```

Hearth:

```json
{
  "surface": "hearth_resources",
  "scope_type": "hearth",
  "scope_id": "main",
  "link_id": "<verse_resource_links.id>",
  "recipe_key": "hearth"
}
```

Schema change needed:

- `verseModerationReportCreateSchema.js` currently allows only `verse` and `channel` in `context.scope_type`.
- Widen it to include the new adapter scopes before frontend report payload tests are expected to pass.

Pre-existing moderation enum gap:

- The moderation service contains target lookup branches for recipe objects such as `presence_trace`, `hearth_drop`, `cadence`, and `open_hours_featured_response`.
- The create schema still accepts only `message`, `channel`, `user`, `verse`, `post`, and `resource`.
- That gap is still relevant for recipe-object report UI, but it does not block resource reporting because resources use `target_type: resource`.
- Do not broaden recipe object reporting in this adapter pass unless explicitly included.

Removed resource behavior:

- Adapters should not add custom removed filters.
- Resource Core already hides removed resources through moderation state and view filtering.
- Runtime lists should use Resource Core responses as the source of truth.

## 13. Private File Access Recommendation

Open Hours and Hearth must use the R6 access endpoint:

- `GET /verses/:id/resources/:resourceId/access`

Do:

- Open links directly from their external URL.
- Render text resources inline.
- For file/image/pdf resources with no public URL, call the access endpoint.
- Open the URL returned by the endpoint.
- Show private/public storage copy from the existing Resource Library/Channel Hub wording.

Do not:

- Read `storage_bucket`.
- Read `storage_object_key`.
- Construct Supabase storage URLs in the browser.
- Use `storage_public_url` for private files.
- Store signed URLs in React state beyond the immediate open action.
- Copy old "only upload public-safe files" guidance.

Recommended copy:

- Private/member/owner-only files open through short-lived signed access links.
- Public files use a permanent public URL.
- Legacy public files may still open directly.

Error states to handle:

- Access denied or not found: show a neutral "This resource is no longer available" state.
- `NOT_FILE_BACKED`: frontend should not call access for link/text resources.
- `FILE_UNAVAILABLE`: show "This file cannot be opened right now."
- `SIGNED_URL_FAILED`: show retryable signed access failure copy.
- Expired signed URL: retry by calling the access endpoint again.

Mobile constraints:

- Runtime resource cards should not expand layout width.
- Open/report/manage actions should remain reachable through compact icon or menu controls.
- Long resource titles and filenames must wrap without overlapping adjacent controls.

## 14. Cleanup Recommendation

General rule:

- Cleanup should remove `verse_resource_links` rows only.
- Cleanup should not archive/delete resource rows.
- Resource rows remain reusable in the verse library.

Open Hours:

- `open_hours/main`: no recipe entity cleanup. Links remain until managers detach them or the verse lifecycle removes all resources.
- `open_hours_cadence/<cadenceId>`: call `removeResourceLinksForScope({ verseId, scopeType: "open_hours_cadence", scopeId: cadenceId, actor, reason })` when a cadence is archived/replaced/deleted and old cadence materials will not be rendered.
- `open_hours_session`: deferred. If implemented later, do not remove links on session close if archive display needs them.

Hearth:

- `hearth/main`: no entity cleanup in current code because there is no Hearth room entity and no per-room lifecycle.
- `hearth_room`: not applicable.
- `hearth_pin_area`: not applicable.
- If future recipe instance teardown exists, add recipe-scope cleanup there.

Cleanup implementation notes:

- Use existing logger utilities, not `console`.
- Make cleanup idempotent.
- Follow Channel Hub's non-fatal cleanup pattern unless product decides a failed cleanup must block archive.
- Include audit metadata with removed link count where existing audit/event patterns support it.

## 15. Test Plan

Backend tests:

- Scope schema accepts `open_hours`, `open_hours_cadence`, and `hearth`.
- Scope schema rejects unknown scopes.
- Scope schema requires `scope_id` for all non-verse scopes.
- `attachResource` preserves `scope_id` for non-channel scopes.
- `listScopeResources` returns `{ scope, items }` for Open Hours and Hearth scopes.
- `removeResourceLinksForScope` removes only matching new-scope links.
- Open Hours global list route calls `listScopeResources` with `open_hours/main`.
- Open Hours cadence list route validates cadence belongs to the verse.
- Hearth list route calls `listScopeResources` with `hearth/main`.
- Managers can attach/detach; members cannot.
- Members can view resources permitted by visibility.
- Private files require access endpoint and permission check.
- Resource reports from new placements validate with `target_type: resource`.
- Removed resources do not appear in Open Hours/Hearth lists.
- Cadence archive/replacement removes `open_hours_cadence` links if cadence scope is implemented.
- DB constraint test or integration proof verifies the live/dev database accepts the new scope types.

Frontend contract tests:

- `verseResourcesCore` forwards new scope types and scope ids.
- Open Hours API helper calls `GET /verses/:id/open-hours/resources`.
- Open Hours cadence helper calls `GET /verses/:id/open-hours/cadences/:cadenceId/resources`.
- Hearth API helper calls `GET /verses/:id/hearth/resources`.
- Command Panel placement labels render new scopes.
- Command Panel attach actions send correct scope payloads.
- Report payload context includes recipe scope, scope id, link id, surface, and recipe key.
- Report payload never contains `target_type: resource_link`.
- Private file actions use `getResourceAccess`.
- Public/private labels use R6 copy.

Visual tests:

- Open Hours materials display for manager.
- Open Hours materials display for member readonly.
- Open Hours empty manager attach state.
- Open Hours private file warning/open state.
- Hearth room materials display for manager.
- Hearth room materials display for member readonly.
- Hearth empty manager attach state.
- Hearth resource rail on mobile.
- Command Panel placement management with Open Hours and Hearth labels.

Build/lint:

- Run the smallest targeted checks first.
- Run `npm --prefix rora-frontend run build`.
- Run relevant contract tests.
- Run relevant visual tests if Playwright fixtures already exist or are added.

Live/dev verification:

- Prefer a safe dev/staging database.
- Do not write production unless explicitly authorized.
- If direct SQL is applied per repo practice, verify check constraints and schema cache reload before declaring adapters fixed.

## 16. Risks / Caveats

- R1 report is malformed; source and R2-R6 reports must be treated as authoritative.
- Scope type support is the main blocker. Current code and DB constraints reject Open Hours/Hearth scopes.
- Model/service logic currently treats only `channel` as a non-null `scope_id` scope.
- Frontend client currently strips unknown scope types before sending requests.
- Moderation report context currently rejects non-verse/channel scopes.
- Generic attach for `open_hours_cadence` can create dangling cadence links unless entity validation is added.
- Production database constraints may differ from local in-memory tests. Verify against a real database schema.
- Old public-only comments/copy still exist and can confuse implementation.
- Hearth has no room entity. Adding `hearth_room` now would invent a system.
- Hearth resources can be confused with drops or pins if UI/data model is not disciplined.
- Open Hours session resources need an archive decision before implementation.
- Cleanup gaps can leave invisible or stale links even though resource rows stay valid.
- Runtime components can bloat already dense mobile layouts.
- Private file access can be accidentally bypassed if adapters use raw storage fields.
- Do not rely only on mocked frontend tests because they will not catch SQL check constraint failures.

## 17. Combined Pass Feasibility

Answer: yes with sequencing.

Open Hours and Hearth can be implemented in one Claude Code pass if the pass starts with shared Resource Core scope support and keeps recipe adapters thin.

Required sequence inside the combined pass:

1. Widen Resource Core scope schema, database constraints, service logic, model logic, frontend client, and moderation context.
2. Add Open Hours route/helper/component/tests.
3. Add Hearth route/helper/component/tests.
4. Extend Command Panel placement controls once both scopes exist.
5. Run targeted backend/frontend/visual verification.

Why Open Hours first:

- Open Hours has stable cadence ids and clearer cleanup rules.
- The materials concept is less ambiguous.
- It will validate the generalized non-channel scope path before Hearth.

Why not split by default:

- Both adapters need the same Resource Core scope widening.
- Splitting after the scope work would duplicate test setup and report/context helper changes.
- The two runtime adapters are small if no new libraries/storage/moderation systems are created.

When to split:

- Split if the executor cannot safely apply or verify DB constraint changes.
- Split if product asks for `open_hours_session`, `hearth_room`, resource pins, or advanced archive behavior in the same pass.
- Split if visual testing shows Hearth layout needs a larger design pass.

## 18. Final Implementation Sequence for Claude Code

1. Reconfirm current `verse_resource_links` constraints in the target database.
2. Widen backend scope enum and scope id validation for `open_hours`, `open_hours_cadence`, and `hearth`.
3. Update live/dev DB constraints for `verse_resource_links_scope_type_chk` and `verse_resource_links_scope_id_chk`.
4. Generalize Resource Core service/model handling so every non-verse scope preserves and queries `scope_id`.
5. Widen frontend resource client scope allowlists.
6. Widen moderation report context schema for new resource placement scopes.
7. Add Open Hours list routes and optional cadence validation.
8. Add Open Hours frontend materials component and Resource Library placement controls.
9. Add Open Hours cleanup for cadence archive/replacement if cadence scope is exposed.
10. Add Open Hours backend/frontend/report/private access tests.
11. Add Hearth list route.
12. Add Hearth frontend room materials component and Resource Library placement controls.
13. Add Hearth backend/frontend/report/private access tests.
14. Update control overview/taxonomy/resource command copy to reflect Open Hours and Hearth adapters.
15. Run targeted checks, frontend build, and visual tests.
16. Write an implementation report under `docs/reports/` distinguishing fixed, deferred, and caveat items.

## 19. Final Recommendation

Proceed with Claude implementation, but only after treating scope widening as the first-class prerequisite.

Do not build separate recipe libraries. Do not add new storage. Do not add `resource_link` report targets. Do not add Hearth room or resource pin systems. Do not implement Open Hours session resources until the archive behavior is decided.

Recommended minimum adapter pass:

- Resource Core scope widening.
- Open Hours `open_hours/main` materials.
- Open Hours `open_hours_cadence/<cadenceId>` materials if cadence validation and cleanup are included.
- Hearth `hearth/main` room materials.
- Command Panel placement controls for the new scopes.
- R6 private file access reused everywhere.
- Resource reports reused everywhere with placement context.

Final status: READY WITH CAVEATS.
