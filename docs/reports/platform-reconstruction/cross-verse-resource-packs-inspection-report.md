# Phase XR-R0: Cross-Verse Resource Packs Inspection Report

Date: 2026-06-23
Author: Codex data gathering pass
Scope: Read-only inspection and architecture handoff for cross-Verse Resource Packs
Output file: `docs/reports/platform-reconstruction/cross-verse-resource-packs-inspection-report.md`

## 1. Verdict

READY WITH CAVEATS.

The current Resource Core is strong enough to support official cross-Verse Resource Packs as an import layer, but the first implementation should be deliberately narrow:

- Support official static packs.
- Import link and text resources first.
- Materialize every imported item as a normal local `verse_resources` row in the target Verse.
- Attach imported local resources through existing `verse_resource_links`.
- Track import history and idempotency in one lightweight table.
- Defer file-backed pack items until storage-copy semantics are designed and tested.
- Defer Verse-creation integration until post-create Command Panel import is proven.

Recommended architecture: Option C, a hybrid static official pack registry plus local import runs and local resource metadata provenance.

Do not build live shared references between Verses. Do not introduce user-authored pack marketplace tables in the first phase.

## 2. Phase Guardrails Followed

This pass was limited to data gathering, source inspection, and report generation.

No runtime backend code was modified.
No frontend code was modified.
No Supabase SQL was executed.
No migration file was created.
No live production writes were performed.
No tests were run, because the source brief explicitly limited this phase to inspection and handoff.

The only file created by this pass is this report.

## 3. Evidence Base

Primary files inspected:

- `docs/parking2.md`
- `backend-logic/verseArch/resources/verseResourceSchemas.js`
- `backend-logic/verseArch/resources/resourceTypeRegistry.js`
- `backend-logic/verseArch/resources/verseResourcePermissions.js`
- `backend-logic/verseArch/resources/verseResourceModel.js`
- `backend-logic/verseArch/resources/verseResourceService.js`
- `backend-logic/verseArch/resources/verseResourceController.js`
- `backend-logic/verseArch/resources/verseResourceRoutes.js`
- `backend-logic/shared/resourceStorage.js`
- `backend-logic/scripts/sql/2026-06-20_verse_resources.sql`
- `backend-logic/scripts/sql/2026-06-21_verse_resource_private_storage.sql`
- `backend-logic/scripts/sql/2026-06-23_verse_resource_adapter_scopes.sql`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/services/recipeInstanceService.js`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js`
- `backend-logic/verseArch/services/verseModerationService.js`
- `backend-logic/verseArch/services/controlOverviewService.js`
- `backend-logic/verseArch/services/controlTaxonomy.js`
- `rora-frontend/src/api/verseResourcesCore.js`
- `rora-frontend/src/api/verseResources.js`
- `rora-frontend/src/api/resourceAdapterShared.js`
- `rora-frontend/src/api/channelResourceShelf.js`
- `rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx`
- `rora-frontend/src/blocks/features/OpenHoursResourceMaterials.jsx`
- `rora-frontend/src/blocks/features/HearthRoomMaterials.jsx`
- `rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/commands/providers/resourceCommands.js`
- Existing backend and frontend resource contract tests under `backend-logic/tests/` and `rora-frontend/src/commands/__tests__/`
- Existing reports under `docs/reports/platform-reconstruction/`

External reference checked:

- Supabase Storage copy API: https://supabase.com/docs/reference/javascript/storage-from-copy. The relevant finding is that Supabase's storage copy call copies an object to a new path in the same bucket. That matters because Rora currently uses separate public and private resource buckets.

## 4. Current Resource Core State

Resource Core already has the key primitives needed for Resource Packs:

- `verse_resources` stores local Verse-owned resources.
- `verse_resource_links` attaches a resource to a Verse, Channel, Open Hours, Open Hours cadence, or Hearth scope.
- Resource scopes currently include `verse`, `channel`, `open_hours`, `open_hours_cadence`, and `hearth`.
- Resource types currently include `link`, `text`, `file`, `image`, and `pdf`.
- Resource visibility currently includes `owner_only`, `members`, and `public`.
- Manager roles are centralized as owner, cohost/co_host, mod/moderator, and admin.
- Runtime access for files is centralized behind `getResourceAccess`, with private signed URLs minted on demand.
- Open Hours and Hearth adapters use stable `main` scope ids.
- Open Hours cadence uses concrete cadence ids and validates that a cadence belongs to the target Verse.
- Channel Hub resource placement uses live channel ids.
- Moderation reporting targets resources directly, not resource links.

The system is already local-resource-first. A Resource Pack should therefore create target-Verse resources, not introduce cross-Verse pointers at runtime.

## 5. Important Architecture Constraint

The existing implementation treats a resource as belonging to exactly one Verse.

Evidence:

- Resource lookup and reporting are verse-scoped.
- Resource creation requires a `verseId`.
- Attach logic requires the resource and target scope to belong to the same loaded Verse.
- Moderation rejects a resource that is not in the reporting Verse.
- Access URLs are granted only after `canViewResource` confirms the user can view the target Verse resource.

This is the correct security boundary. Resource Packs should not weaken it.

## 6. Recommended Architecture

Recommended option: Option C, hybrid static official pack registry plus import run tracking and local resource provenance.

The pack source should be a code-reviewed official registry in the backend repo. Importing a pack should create local `verse_resources` rows and local `verse_resource_links` rows in the target Verse. Imported resources should carry provenance in `metadata`, and the import operation should be tracked in a small `verse_resource_import_runs` table.

This gives Rora:

- Simple official starter packs now.
- No new marketplace moderation surface.
- No cross-Verse runtime permissions problem.
- Normal existing Resource Core behavior after import.
- A path to file-backed official packs later.
- A path to DB-backed/community packs later without rewriting the target resource model.

## 7. Q1: Pack Source Model

Recommended source model for MVP:

- Static official registry in backend code.
- Each pack has a stable slug and version.
- Pack definitions are reviewed through normal code review.
- Pack content imports into normal local Resource Core rows.
- Import execution is tracked in DB.

Do not build first-phase DB tables for `resource_packs` or `resource_pack_items`.

Why:

- Official packs do not need owner ACLs, marketplace discovery, pack moderation queues, or user-generated pack visibility yet.
- The existing Resource Core is already DB-backed at the target side.
- Keeping source packs static makes the first implementation reviewable and easy to roll back.
- DB-backed packs become useful only when user-authored packs, marketplace curation, or admin-authored live editing is needed.

Deferred DB source model:

- `resource_packs`
- `resource_pack_items`
- `resource_pack_versions`
- `resource_pack_publication_events`
- pack ownership and moderation state

Those are not needed for official starter packs.

## 8. Q2: Pack Metadata Model

Minimum pack metadata:

```js
{
  slug: "open-hours-host-kit",
  version: "1.0.0",
  title: "Open Hours Host Kit",
  description: "Starter links and notes for running a session.",
  status: "active",
  sourceType: "official",
  compatibleArchetypes: ["hybrid_club"],
  compatibleRecipeKeys: ["open_hours"],
  tags: ["starter", "host", "open_hours"],
  items: []
}
```

Recommended required fields:

- `slug`
- `version`
- `title`
- `description`
- `status`
- `sourceType`
- `compatibleArchetypes`
- `compatibleRecipeKeys`
- `items`

Optional fields:

- `tags`
- `sortIndex`
- `previewSummary`
- `createdByLabel`
- `recommendedPlacements`

Fields to defer:

- DB owner id
- pack visibility
- pack moderation state
- marketplace category state
- ratings
- installs count
- editable publication workflow
- billing/licensing fields

## 9. Q3: Pack Item Model

MVP pack item should be a declarative template for a local Resource Core row.

Minimum item shape:

```js
{
  key: "host-agenda",
  resourceType: "text",
  title: "Session agenda",
  description: "A lightweight run-of-show for the host.",
  body: "Welcome, prompt, discussion, wrap-up.",
  visibility: "members",
  placements: [
    { intent: "verse.library" },
    { intent: "open_hours.main" }
  ],
  metadata: {
    tags: ["agenda"]
  }
}
```

For links:

```js
{
  key: "community-guidelines",
  resourceType: "link",
  title: "Community guidelines",
  url: "https://example.com/guidelines",
  visibility: "members",
  placements: [{ intent: "verse.library" }]
}
```

Recommended first-phase resource types:

- `link`
- `text`

Deferred resource types:

- `file`
- `image`
- `pdf`

Do not point first-phase items to existing live `verse_resources` rows. That would create source Verse permission and lifecycle coupling.

## 10. Q4: Import Lifecycle

Recommended lifecycle:

1. User opens Resource Library in the Command Panel.
2. Manager selects "Import starter pack".
3. Backend lists compatible official packs for the target Verse.
4. User previews a pack.
5. Backend validates:
   - target Verse exists
   - user is a target Verse resource manager
   - pack exists and is active
   - pack is compatible with target archetype/recipe
   - placements can be resolved or have explicit fallback warnings
   - same pack version has not already been completed for this Verse
6. Backend creates an import run with `pending` status.
7. Backend creates local `verse_resources` rows with provenance metadata.
8. Backend creates local `verse_resource_links` rows for resolved placements.
9. Backend marks the import run `completed` with summary counts.
10. Frontend refreshes Resource Library and relevant shelves.

Failure handling:

- Link/text MVP can use compensating cleanup if row/link creation fails.
- The import run should be marked `failed` with a sanitized error summary.
- Any resources created during a failed run should be removed if possible.
- If cleanup cannot complete, the failed run must record inserted resource ids for admin cleanup.

Do not silently partially import without surfacing warnings and status to the user.

## 11. Q5: File-Backed Pack Items

Recommendation: do not support file-backed pack items in the first implementation.

Reasons:

- Resource Core currently supports public and private storage modes.
- Public resources use `rora-media`; private/member/owner resources use `rora-resource-private`.
- Existing storage helpers support upload, signed URL creation, and delete, but not pack asset copy/import.
- Supabase Storage copy is same-bucket; cross-bucket copy from public source assets to private target resources would need download/re-upload or a different source bucket strategy.
- Storage operations and DB row/link operations are not naturally transactional through the current service layer.
- Reusing a source object's path would risk leaking source storage layout and coupling target resources to source lifecycle.

File-backed Resource Packs should be a second phase.

When implemented later:

- Store official pack assets in immutable system-owned paths.
- Copy pack assets into target Verse-specific resource paths during import.
- Choose the target bucket based on target resource visibility.
- Never store or expose source signed URLs in imported resource rows.
- Preserve filename, mime type, size, and checksum metadata.
- Delete copied target objects if a later failed import rolls back.
- Add contract and live storage E2E coverage before marking file-backed packs done.

## 12. Q6: Provenance and Import History

Recommended MVP provenance lives in two places:

1. `verse_resources.metadata`
2. New `verse_resource_import_runs` table

Recommended `metadata` fields on imported resources:

```json
{
  "source_type": "resource_pack",
  "source_pack_slug": "open-hours-host-kit",
  "source_pack_version": "1.0.0",
  "source_pack_item_key": "host-agenda",
  "import_run_id": "uuid",
  "imported_at": "2026-06-23T00:00:00.000Z",
  "imported_by_user_id": 123
}
```

Recommended import run fields:

- `id`
- `target_verse_id`
- `source_type`
- `source_pack_slug`
- `source_pack_version`
- `status`
- `imported_by_user_id`
- `summary`
- `error`
- `created_at`
- `completed_at`

Why both are needed:

- Resource metadata lets a local resource carry durable provenance after normal editing.
- Import run records prevent duplicate pack imports and support audit/debugging.

No dedicated `resource_pack_imports` or pack source tables are needed for MVP beyond the import runs table.

## 13. Q7: Scope and Placement Mapping

Pack items should use placement intents, not raw internal scope ids, except where the scope id is stable by architecture.

Recommended intent mapping:

| Pack intent | Target Resource Core scope |
| --- | --- |
| `verse.library` | `scope_type = "verse"`, `scope_id = null` |
| `channel.default` | Resolved live Channel Hub channel id |
| `channel.named:<slug>` | Resolved live Channel Hub channel id by slug/name |
| `open_hours.main` | `scope_type = "open_hours"`, `scope_id = "main"` |
| `open_hours.active_cadence` | `scope_type = "open_hours_cadence"`, `scope_id = activeCadenceId` |
| `hearth.main` | `scope_type = "hearth"`, `scope_id = "main"` |

Resolution rules:

- `verse.library` always resolves.
- `open_hours.main` resolves only for an Open Hours target recipe.
- `hearth.main` resolves only for a Hearth target recipe.
- `open_hours.active_cadence` resolves only if an active cadence exists.
- `channel.default` resolves only when the target Verse has a live Channel Hub channel.
- Unsupported placements should be shown as preview warnings.
- Unsupported placements should fall back to Verse library only if the user chooses a best-effort/library-only import mode.

Do not silently drop a pack item because one placement is unsupported.

## 14. Q8: Cross-Archetype Behavior

Generic packs:

- Can import into any self-Verse when all placements are `verse.library`.
- Can optionally include recipe-neutral tags.

Recipe-specific packs:

- Should require `compatibleRecipeKeys` to include the target recipe key.
- Should also check `compatibleArchetypes` when present.
- Should be blocked by default if the target recipe does not match.

Best-effort behavior:

- The preview endpoint may offer a `library_only` import mode for official packs.
- In `library_only` mode, every item imports into the Verse library, and recipe-specific placements are skipped with warnings.
- This should be explicit in the UI.

Hybrid Club packs should not automatically attach to Channel Hub, Gallery, Editorial, Boards, or Media Social runtimes unless the pack explicitly declares compatible placements for those recipes/archetypes.

## 15. Q9: Entry Point

First entry point: Command Panel Resource Library after Verse creation.

Reasoning:

- Resource Core management already lives in the Command Panel.
- Runtime shelves already open the Command Panel with placement context.
- Existing Verse creation is already complex and has best-effort recipe seeders.
- Adding pack import into creation would couple a non-critical content operation to Verse provisioning.
- Pack import failures should not roll back Verse creation.

Recommended MVP command flow:

- Owner/cohost/mod/admin opens Resource Library.
- UI shows "Import starter pack".
- Backend lists packs compatible with the current Verse.
- User previews warnings and imports.

Verse creation integration should be deferred.

## 16. Q10: Command Panel Integration

Recommended UX:

- Add an "Import starter pack" action inside the Resource Library.
- Show compatible packs in a focused modal or side panel.
- Show each pack's title, description, version, tags, and item count.
- Show preview items before import.
- Show placement badges using existing placement labels.
- Show warnings for unresolved placements.
- Show already-imported state for completed same-version imports.
- After import, refresh the Resource Library and any active adapter shelf.

Imported resources should behave exactly like manually-created resources:

- Owners/managers can edit title/description/body/url.
- Owners/managers can attach/detach placements.
- Owners/managers can archive/delete.
- Members can view according to normal visibility.
- Viewers can report the imported resource through existing resource moderation.

Do not add a separate "pack item" object to the UI after import.

## 17. Q11: Verse Creation Integration

Recommendation: defer Verse creation integration.

Current creation flow compiles a Verse payload, creates the Verse and recipe instance, seeds rooms/channels, creates owner membership, and then best-effort seeds Hearth prompts, ambient state, owner trace, and Open Hours cadences.

Resource Pack import should not be added to that critical path in the first phase.

Later safe integration model:

- Creator UI may let a user choose a starter pack.
- Backend still creates the Verse first.
- Frontend or backend then calls the Resource Pack import endpoint as a second operation.
- If import fails, the Verse remains created and the user can retry from the Command Panel.

Do not mix `builder_config.recipeStarter` with Resource Packs in MVP. Recipe starters currently define runtime starter structure; Resource Packs define local Resource Core content.

## 18. Q12: Permissions and Ownership

Import permission:

- Only target Verse resource managers can import packs.
- Use the same manager role logic as Resource Core.
- Members and visitors cannot import.

Ownership after import:

- Imported resources belong to the target Verse.
- `created_by_user_id` should be the importing manager.
- `created_by_subaccount_id` should use the importing user's active target Verse subaccount if available.
- Imported resources should not retain source owner ids.

Pack ownership:

- MVP official packs are system-owned.
- No user-authored pack ownership is needed.
- No source pack ACL is needed for official packs.

Mutation:

- Imported local resources can be edited/deleted independently.
- Later updates to the official pack definition should not mutate already-imported resources.
- A future "upgrade pack" workflow would need separate design.

## 19. Q13: Moderation

Imported resources should use existing Resource Core moderation behavior.

The existing moderation model is a good fit:

- The target is `resource`, not `resource_link`.
- The resource id rides in `message_id`.
- Placement context rides in `context`.
- Resource lookup is verse-scoped.
- The reporter must be able to view the resource.
- File snapshots avoid exposing signed/private URLs.

No new moderation target is required for MVP.

Pack preview moderation is not needed for official static packs.

If user-authored/community packs are introduced later, add pack-level moderation before marketplace distribution. Do not reuse resource report queues for unpublished pack source items without a clear target model.

## 20. Q14: Duplicate and Idempotency Rules

MVP duplicate rule:

- A target Verse may complete one import of a given `source_pack_slug + source_pack_version`.
- A second attempt should return an already-imported response and not create duplicates.

Recommended enforcement:

- Unique partial index on completed import runs:
  - `(target_verse_id, source_type, source_pack_slug, source_pack_version)`
  - where `status = 'completed'`
- Service-level duplicate check before import.
- Resource metadata provenance as secondary detection and debug support.

Rerun behavior:

- Failed imports may be retried.
- Completed imports are blocked by default.
- Force reimport should be deferred.
- Pack upgrade from version `1.0.0` to `1.1.0` should be a later explicit workflow, not automatic mutation.

## 21. Q15: Official Pack Storage Location

Recommended source code location:

- `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js`

Recommended related backend modules:

- `backend-logic/verseArch/resourcePacks/resourcePackSchemas.js`
- `backend-logic/verseArch/resourcePacks/resourcePackPlacementResolver.js`
- `backend-logic/verseArch/resourcePacks/resourcePackModel.js`
- `backend-logic/verseArch/resourcePacks/resourcePackService.js`
- `backend-logic/verseArch/resourcePacks/resourcePackController.js`
- `backend-logic/verseArch/resourcePacks/resourcePackRoutes.js`

Why a new `resourcePacks` directory:

- Packs are not a new Resource Core scope.
- Packs are source templates and import orchestration.
- Existing `resources/` should remain focused on local resource CRUD, links, permissions, storage, and adapter helpers.

Frontend source location:

- New API helper: `rora-frontend/src/api/resourcePacks.js` or `rora-frontend/src/api/resourcePacksCore.js`
- New UI component if the Command Panel file grows too large: `rora-frontend/src/blocks/features/commandPanelResourcePacksPanel.jsx`

## 22. Q16: Explicit Deferrals

Defer these out of the first implementation:

- User-authored Resource Packs.
- Community marketplace packs.
- Pack ratings, installs, analytics, marketplace categories.
- DB-backed source pack authoring.
- File/image/pdf pack items.
- Copying resources from an existing live Verse.
- Live shared cross-Verse resource references.
- Automatic pack import during Verse creation.
- Pack upgrade/diff workflows.
- Force reimport UI.
- Pack-level moderation queues.
- Admin pack publishing UI.
- Cross-bucket storage copy/rewrite.
- Pack item localization.
- Pack dependency graphs.
- Billing/licensing/entitlements.

## 23. Recommended Backend API

Recommended routes, mounted under existing `/verses` routing:

- `GET /verses/:id/resource-packs`
  - Lists official packs relevant to the target Verse.
  - Includes compatibility status and already-imported status.

- `GET /verses/:id/resource-packs/:packSlug/preview`
  - Returns item preview, resolved placements, unresolved placement warnings, and duplicate status.
  - Optional query: `mode=default|library_only`.

- `POST /verses/:id/resource-packs/:packSlug/import`
  - Body: `{ version?: string, mode?: "default" | "library_only" }`
  - Creates local resources and links.
  - Returns import run summary and imported resource ids.

Optional later route:

- `GET /verses/:id/resource-imports`
  - Shows import history for the Resource Library.

Do not add global import routes for MVP. Compatibility and permissions depend on the target Verse.

## 24. Recommended DB Shape

Per repo rules, this should be applied later as direct Supabase SQL for the small MVP schema change, not as part of this read-only inspection phase.

Recommended table:

```sql
create table if not exists verse_resource_import_runs (
  id uuid primary key default gen_random_uuid(),
  target_verse_id bigint not null,
  source_type text not null check (source_type in ('official_resource_pack')),
  source_pack_slug text not null,
  source_pack_version text not null,
  status text not null check (status in ('pending', 'completed', 'failed', 'rolled_back')),
  imported_by_user_id bigint,
  summary jsonb not null default '{}'::jsonb,
  error jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create unique index if not exists verse_resource_import_runs_completed_uq
  on verse_resource_import_runs (
    target_verse_id,
    source_type,
    source_pack_slug,
    source_pack_version
  )
  where status = 'completed';

create index if not exists verse_resource_import_runs_target_idx
  on verse_resource_import_runs (target_verse_id, created_at desc);
```

Potential FK decision:

- Add a foreign key to the Verse table only if the existing schema has stable FK conventions for that table.
- Existing Resource Core migrations should be matched rather than inventing a new FK style.

No new pack source tables are needed for MVP.

## 25. Recommended Implementation Plan

Phase XR-R1: Official link/text pack import

- Add static pack registry and schemas.
- Add placement resolver.
- Add import run table through direct SQL.
- Add backend list/preview/import routes.
- Enforce manager-only import permissions.
- Create local resources via existing Resource Core model/service patterns.
- Create local links via existing link model/service patterns.
- Stamp provenance metadata.
- Block duplicate completed imports.
- Add Command Panel import UI.
- Add backend and frontend contract tests.
- Add visual verification for Resource Library preview/import states.
- Write implementation report.

Phase XR-R2: File-backed official packs

- Design official pack asset storage strategy.
- Add storage copy/import helpers.
- Add checksum and cleanup behavior.
- Add file/image/pdf pack item validation.
- Add live storage E2E.
- Add private/public access regression tests.
- Write implementation report.

Phase XR-R3: Optional Verse creation integration

- Add creator pack selection only after XR-R1 is stable.
- Keep import as a post-create operation.
- Make failure retryable from Command Panel.
- Write implementation report.

One Claude phase vs split:

- If the implementation scope is link/text official packs only, XR-R1 can be one focused implementation phase.
- If file-backed packs or Verse creation integration are included, split the work. Combining them would create unnecessary risk across storage, permissions, provisioning, and UI.

## 26. Test and Verification Plan for Implementation

Backend contract tests should cover:

- Pack registry validation.
- Pack compatibility filtering by recipe/archetype.
- Preview for compatible pack.
- Preview for incompatible pack.
- Preview warnings for unresolved placements.
- Manager import succeeds.
- Member import fails.
- Unknown pack fails.
- Duplicate completed import is blocked.
- Failed import can be retried.
- Imported link/text resources are local to target Verse.
- Provenance metadata is stamped.
- `verse.library` links use null scope id.
- `open_hours.main` links use `open_hours/main`.
- `hearth.main` links use `hearth/main`.
- `open_hours.active_cadence` validates cadence ownership.
- Channel placement resolves a live channel id or warns.
- Imported resources remain reportable as resource targets.

Frontend contract tests should cover:

- API route paths and request payloads.
- Pack list/preview/import response normalization.
- Command provider can open the pack import flow for managers.
- Members do not receive import command affordances.
- Already-imported state.
- Unresolved placement warnings.

Visual/manual checks should cover:

- Resource Library with import action.
- Pack preview modal/panel.
- Import success state.
- Already imported state.
- Open Hours shelf after import.
- Hearth shelf after import.
- Channel Hub shelf after channel-targeted import.
- Mobile Command Panel layout.

Live E2E should be added after contract coverage:

- Create or use a throwaway Verse.
- Import one official link/text pack.
- Verify DB rows and links.
- Verify provenance.
- Verify member visibility.
- Verify reporting.
- Verify cleanup.

No live E2E was run during this inspection phase.

## 27. Risks, Mismatches, and Final Decision Lock

Biggest risks:

- File-backed imports: storage copy semantics, bucket selection, cleanup, and privacy are the highest-risk area.
- Placement resolution: channels and cadences are live dynamic entities; pack definitions should use intents and preview warnings.
- Duplicate imports: without an import run table, repeated imports will create confusing duplicates.
- Verse creation coupling: adding pack import to creation too early could turn optional content seeding into a provisioning failure mode.
- Metadata preservation: update flows should avoid accidentally erasing provenance metadata.
- Transaction boundaries: Supabase client operations across rows, links, and storage are not one transaction in the current service shape.

Audit mismatch:

- Older Resource Pack/Resource Core decision reports indicate missing private storage and missing runtime resource adapters. Current source and later reports show Resource Core has advanced: private storage, Open Hours, Hearth, Channel Hub, Command Panel, and moderation integration are implemented. Architecture decisions should use current source, not the stale R0 snapshot.

Final decision lock:

- Build official Resource Packs as imported local resources.
- Use static official pack registry for source definitions.
- Add one import run table for idempotency and audit.
- Stamp resource metadata provenance.
- Import link/text first.
- Defer files.
- Defer Verse creation integration.
- Defer DB-backed/community packs.
- Reuse existing Resource Core permissions, visibility, moderation, storage access, and adapter placement model.

