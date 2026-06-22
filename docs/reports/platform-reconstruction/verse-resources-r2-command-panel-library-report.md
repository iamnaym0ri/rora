# Verse Resources R2 - Command Panel Resource Library Report

Date: 2026-06-20
Phase: R2 - Command Panel resource management surface
Report path: `docs/reports/platform-reconstruction/verse-resources-r2-command-panel-library-report.md`

## 1. Verdict

**GREEN**

R2 is implemented as a Command Panel owner/control-plane surface. The Resources section, command provider, API client, library UI, create/edit/archive/delete flows, verse-scope attach/detach, public-safe upload warning, role-aware states, unavailable states, contract tests, build, and visual proof all pass.

## 2. Executive Summary

Built a first-class `Resources` section in the Command Panel for managing Verse Resources on top of the R1 backend contract. Owners/cohosts/mods can create link/text/file resources, edit metadata, change visibility, archive/delete, and manage verse associations. Members can open a read-only library if they can access the panel. Visitors receive no resource commands.

No Channel Hub runtime shelf, Hearth/Open Hours integration, board/saved/share/moderation flow, signed file URL layer, or Verse Studio resource manager was built.

## 3. Context Re-Gathered

Reports/files inspected:

- `docs/parking3.md`
- `docs/reports/platform-reconstruction/verse-resources-r0-decision-lock-report.md`
- `docs/reports/platform-context/verse-resources-current-state-report.md`
- `docs/reports/platform-reconstruction/command-panel-final-certification-report.md`
- `docs/reports/platform-reconstruction/command-panel-admin-visual-refinement-report.md`
- `docs/reports/platform-reconstruction/verse-studio-theme-realignment-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r1-core-backend-report.md`

R1 report caveat: the R1 report file exists but is malformed in the worktree (`app`, zero newline-count). I treated the R1 backend code and `backend-logic/tests/verseResourcesContract.mjs` as the binding contract evidence.

Repo code inspected:

- Command Panel groups, registry, providers, section rendering, action-sheet host, member section.
- Existing provider patterns for Channel Hub, Hearth, Open Hours, members, manifest/runtime commands.
- Frontend API conventions through `rora-frontend/src/axios.jsx`.
- R1 backend resources routes/controller/service/model/schema/registry/permissions.

## 4. Files Changed

R2 implementation:

- `rora-frontend/src/commands/commandGroups.js`
- `rora-frontend/src/commands/commandNormalize.js`
- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/providers/resourceCommands.js`
- `rora-frontend/src/commandRegistry.js`
- `rora-frontend/src/axios.jsx`
- `rora-frontend/src/api/verseResourcesCore.js`
- `rora-frontend/src/api/verseResources.js`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx`
- `rora-frontend/src/verse-channel-hub.css`

Tests/proof:

- `rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs`
- `rora-frontend/src/commands/__tests__/verseResources.contract.mjs`
- `rora-frontend/tests/visual/verse-resources-command-panel.spec.ts`
- `rora-frontend/tests/visual/self-verse-command-launcher.spec.ts`
- `docs/reports/platform-reconstruction/verse-resources-command-panel-library.png`
- `docs/reports/platform-reconstruction/verse-resources-command-panel-create-link.png`
- `docs/reports/platform-reconstruction/verse-resources-command-panel-upload-warning.png`
- `docs/reports/platform-reconstruction/verse-resources-command-panel-readonly.png`
- `docs/reports/platform-reconstruction/verse-resources-command-panel-unavailable.png`

Running the existing Command Panel visual regression refreshed existing screenshots under `docs/reports/self-verse-recipe-construction/`.

Pre-existing uncommitted R1/backend/doc changes were present before R2 and were not reverted.

## 5. Command Panel Integration

Added group key `resources` with label `Resources`.

Added `resourceCommands.js` provider. Commands:

- `resources:open-library`
- `resources:search`
- `resources:storage-note`
- `resources:add`
- `resources:add-link`
- `resources:add-text`
- `resources:upload-public-file`

All commands route to `OPEN_COMMAND_PANEL` with `initialSection: "resources"` and optional `resourceAction`. The panel renders a first-class Resources section with a `FolderOpen` icon.

Capability path: `runtime.commandPanel.capabilities.resources === false` removes resource commands via the existing group-key capability filter. If the flag is absent, resources remain available and backend availability/permissions decide the actual state.

## 6. Resource Library UI

The new in-panel library supports:

- resource list with type, title, description/domain, visibility, status, moderation status, timestamps, and public-safe file indicator
- search, type filter, visibility filter, active/archived filter
- empty, loading, read-only, error, and unavailable states
- detail view with metadata, URL/file info, storage/public-safe warning, status/moderation, timestamps, permissions, and links/associations
- create link resource
- create text note
- upload public-safe `file`/`image`/`pdf`
- edit title/description/visibility
- archive and soft-delete
- view associations
- attach/detach verse-scope association
- optional current-channel attach button when safe channel context exists

The visual treatment uses the existing Command Panel dark/admin language: black surfaces, white hairlines, compact controls, restrained warning color, no decorative gradients.

## 7. API Integration

Added a small resource client around the existing Axios wrapper.

Endpoints used:

- `GET /verses/:id/resources`
- `POST /verses/:id/resources`
- `GET /verses/:id/resources/:resourceId`
- `PATCH /verses/:id/resources/:resourceId`
- `POST /verses/:id/resources/:resourceId/archive`
- `DELETE /verses/:id/resources/:resourceId`
- `GET /verses/:id/resources/:resourceId/links`
- `POST /verses/:id/resources/:resourceId/links`
- `DELETE /verses/:id/resources/:resourceId/links/:linkId`

Response assumptions match R1 shaped camel-case fields: `resources`, `resource`, `viewer`, `permissions`, `links`, `resourceType`, `moderationStatus`, `viewerCanManage`, `storage.publicSafe`, `scopeType`, and `accessRestriction`.

Create payloads only use `resource_type`, `title`, `description`, `url`, `metadata.body`, `visibility`, and optional `scope_type`. Upload uses `FormData` with `resource_type`, `title`, `description`, `visibility`, and `file`.

## 8. Permission / Role Handling

Frontend command gating:

- owner/cohost/mod/admin/steward roles can execute resource management commands
- members can open the library but management commands render disabled
- visitors/guests receive no resource commands

UI authority:

- after `GET /resources`, backend `viewer.canManage` and `viewer.canCreate` control create/edit/archive/delete/attach/detach visibility
- if backend denies a mutation, the UI surfaces the error and does not claim success
- members see read-only copy and no create/edit/archive/delete controls

The central command role rank now recognizes cohost/co_host/co-host/admin/steward so R2 cohost management matches the phase requirement.

## 9. Storage Copy / Public File Warning

R2 is public-safe files only.

The UI does not claim private file bytes or signed/private storage.

This exact warning appears in the upload flow, storage note, and file-backed detail view:

> File resources currently use public storage. Resource visibility controls Rora listing and access, but anyone with the raw file URL may be able to open it. Do not upload private files yet.

Visibility still controls Rora listing/access, not secrecy of the raw file URL.

## 10. Unavailable State

The resource client maps:

- `503`
- `VERSE_RESOURCE_TABLES_ABSENT`
- `404` unsupported route
- network failure
- permission errors

to visible, non-crashing states. The Resources section shows a retryable unavailable/error panel rather than hiding the feature or leaving a spinner.

Caveat: the current R1 list model returns an empty list for some missing-table read paths instead of a 503. R2 handles 503/table-absent when the backend returns it, but cannot distinguish true empty from absent if the backend returns `{ ok: true, resources: [] }`.

## 11. Tests Run

Passed:

```bash
node rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs
# Command provider architecture contract: 150 passed, 0 failed

node rora-frontend/src/commands/__tests__/verseResources.contract.mjs
# Verse Resources frontend contract passed (18 passed)

npx eslint src/commands src/api/verseResources.js src/api/verseResourcesCore.js src/blocks/features/commandPanelBlock.jsx src/blocks/features/commandPanelResourcesSection.jsx
# passed

npm --prefix rora-frontend run build
# passed; existing Vite chunk-size warning remains

node backend-logic/tests/verseResourcesContract.mjs
# Verse Resources R1 core-backend contract - 91/91 passed

npx playwright test tests/visual/verse-resources-command-panel.spec.ts
# 3 passed

npx playwright test tests/visual/self-verse-command-launcher.spec.ts
# 3 passed
```

The backend contract emits a test-fixture non-fatal audit warning by design; the contract still passes 91/91.

## 12. Screenshots / Visual Proof

Generated under `docs/reports/platform-reconstruction/`:

- `verse-resources-command-panel-library.png`
- `verse-resources-command-panel-create-link.png`
- `verse-resources-command-panel-upload-warning.png`
- `verse-resources-command-panel-readonly.png`
- `verse-resources-command-panel-unavailable.png`

## 13. Deferred / Not Implemented

Explicitly not built in R2:

- Channel Hub runtime shelf
- channel deletion cleanup wiring
- Hearth/Open Hours resource integrations
- boards resource integration
- saved/share support
- resource moderation report flow
- signed/private files
- analytics dashboards
- semantic/global search
- deduplication/versioning
- Verse Studio resource manager

## 14. Risks / Caveats

- The R1 report file is malformed, so R2 bound itself to backend code and the R1 contract test.
- No production write probe was run. Browser proof used mocked API responses; backend proof used the R1 contract harness.
- Public file misunderstanding remains the main product risk. The warning appears in upload/detail/storage note, but users can still misunderstand visibility as byte privacy.
- R3 must not treat resource visibility as signed-file access control.
- R3 should use `verse_resource_links` and the existing endpoints rather than ad hoc resource IDs.
- R3 channel deletion cleanup still needs backend wiring to `removeResourceLinksForScope`.

## 15. R3 Readiness

R3 can begin.

R3 can build against:

- resource command group/provider and in-panel library
- `rora-frontend/src/api/verseResourcesCore.js` / `verseResources.js`
- R1 resource list/detail/create/update/archive/delete endpoints
- R1 links endpoints for `scope_type: "channel"` and `scope_type: "verse"`
- shaped resource fields (`resourceType`, `visibility`, `status`, `storage.publicSafe`)
- shaped link fields (`scopeType`, `scopeId`, `accessRestriction`)
- existing public-safe storage caveat

R3 should build the Channel Hub runtime shelf/list only, plus channel-delete cleanup wiring, without changing the R2 management UI contract unless a real backend mismatch appears.

## 16. Final Recommendation

**R3 CAN BEGIN**
