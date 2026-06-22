# Verse Resources — R4: Resource Moderation + Reporting

_Phase R4 of the Verse Resources build. Generated 2026-06-20._

## 1. Verdict

**GREEN**

Resource reporting works end-to-end from both surfaces, the moderation service
resolves `resource` targets safely with a public-safe snapshot, channel
placement is carried as context (never as the target), and the remove/restore
state change is fully implemented (reachable through the moderation queue) and
tested. No private/signed file claims. No scope creep. Tests + build pass.

The one honest caveat (does not drop the grade): the report **snapshot** is
persisted in the existing `verse_moderation_actions.metadata` jsonb (the
"created" action) rather than a new `verse_moderation_reports` column — the
reports table has no metadata column (confirmed: post reports already work
around the missing `post_id` column by riding in `message_id`). See §5.

## 2. Executive Summary

What was built:

- `resource` added to the moderation report `target_type` enum; `resource_link`
  remains rejected.
- A `resource` resolver branch in `verseModerationService.ensureTargetBelongsToVerse`:
  verse-scoped fetch, reporter-viewability gate, and a **public-safe snapshot**.
- Channel placement (`link_id`, `scope_type`, `scope_id`, `channel_id`,
  `channel_slug`, `surface`) travels in a new optional `context` object and is
  embedded in the snapshot's `reported_from`. The moderation target stays
  `resource` / resource_id.
- The snapshot is persisted in the created moderation-action metadata and echoed
  in the create response.
- Remove/restore implemented: a new `resolution_action` (`remove_target` /
  `restore_target`) on the report PATCH drives a new `verseResourceService.moderateResource`,
  which sets `verse_resources.moderation_status` and emits the `resource_moderated`
  owner audit event. R1 read filters already hide `removed` rows.
- Frontend report affordance on **Channel Hub shelf cards** (all viewers) and the
  **Command Panel resource detail** (all viewers), both reusing the existing
  report sheet. The owner/mod **moderation queue** gained "Resolve & remove
  resource" / "Restore resource" actions for resource reports.
- New backend + frontend contract tests; extended Playwright visual proof.

## 3. Context Re-Gathered

Reports/files inspected:

- `docs/reports/platform-reconstruction/verse-resources-r0-decision-lock-report.md`
  (R0 lock: target is `resource` not `resource_link`; `clean`/`removed` only).
- `verse-resources-r2-command-panel-library-report.md`,
  `verse-resources-r3-channel-hub-runtime-report.md` (R2/R3 surfaces).
- `verse-resources-r1-core-backend-report.md` — **malformed (3 bytes, empty)**.
  Compensated by reading the R1 code directly (model/service/permissions).
- Resource backend: `resources/verseResourceModel.js`, `verseResourceService.js`,
  `verseResourcePermissions.js`, `resourceTypeRegistry.js`.
- Moderation backend: `schemas/verseModerationReportCreateSchema.js`,
  `schemas/verseModerationReportPatchSchema.js`,
  `services/verseModerationService.js`, `moderationRoutes.js`, `middlewares/validate.js`.
- Frontend: `blocks/features/channelResourceShelf.jsx`,
  `commandPanelResourcesSection.jsx`, `blocks/features/actionSheetBlock.jsx`
  (`ReportTargetSheet`, `ModerationQueueSheet`), `api/channelResourceShelf.js`,
  `verseNav.jsx` (`OPEN_REPORT_TARGET_SHEET`), `chatBlock.jsx` (existing report
  trigger pattern).
- Tests: `tests/channelHubModerationServiceContracts.mjs`,
  `tests/verseResourcesContract.mjs`, `commands/__tests__/channelResources.contract.mjs`.

## 4. Files Changed

**Backend (modified):**

- `backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js` — add
  `resource` to `target_type`; add optional `context` (link/scope/channel/surface).
- `backend-logic/verseArch/schemas/verseModerationReportPatchSchema.js` — add
  optional `resolution_action` (`remove_target` / `restore_target`); relax refine.
- `backend-logic/verseArch/services/verseModerationService.js` — imports;
  `buildResourceReportSnapshot`; `resource` resolver branch (reporter-viewability
  gate); `createReport` threads role/context + persists snapshot in action
  metadata + returns it; `patchReport` applies fail-soft `resolution_action`.
- `backend-logic/verseArch/resources/verseResourceService.js` — new lean
  `moderateResource` (status change + `resource_moderated` audit, idempotent).
- `backend-logic/verseArch/moderationRoutes.js` — pass `reporterRole` to `createReport`.

**Backend (new):**

- `backend-logic/tests/verseResourceModerationContract.mjs` — 21 cases.

**Frontend (modified):**

- `rora-frontend/src/api/channelResourceShelf.js` — pure `buildResourceReportPayload`.
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx` — `ReportTargetSheet`
  forwards `context`; `ModerationQueueSheet` gains resource remove/restore + meta.
- `rora-frontend/src/blocks/features/channelResourceShelf.jsx` — per-card Report button.
- `rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx` — Report
  button in detail + `emitIntent`.
- `rora-frontend/src/verse-channel-hub.css` — card action-cluster + report-button styles.

**Frontend (new):**

- `rora-frontend/src/commands/__tests__/verseResourceReporting.contract.mjs` — 20 cases.

**Visual (modified):**

- `rora-frontend/tests/visual/verse-resources-channel-hub.spec.ts` — report POST
  mock + "member can report a resource from the shelf" test.
- `rora-frontend/tests/visual/verse-resources-command-panel.spec.ts` — "resource
  report action opens the report sheet" test.

**Report (new):** this file.

## 5. Backend Moderation Integration

**Schema change.** `target_type` now accepts `resource`. The resource id rides
in `message_id` (the overloaded object-id carrier, identical to `post` and the
hybrid-club types). A new optional `context` object carries placement; zod strips
unknown keys, so only the allowlisted fields survive. `resource_link` is **not**
accepted and is explicitly tested as rejected.

**Service resolver.** `ensureTargetBelongsToVerse` gained a `resource` branch:

1. Fetch via `getResourceById({ resourceId, verseId })` — the model's
   `.eq(id).eq(verse_id)` is the cross-verse fence; a foreign or missing resource
   returns `null → 404`, and an unapplied resources table degrades to `404`
   (never `500`).
2. Gate viewability with the pure `canViewResource` evaluator using a synthesized
   active membership built from the reporter's resolved role. Members never reach
   `owner_only` / `removed` / `deleted` resources (returns `404`, no existence
   leak); owner/mod managers can still target an already-removed resource.
3. Return `{ kind: "resource", resourceId, verseId, snapshot }`.

**Resource snapshot** (`buildResourceReportSnapshot`): `resource_id`, `title`,
`description`, `resource_type`, `visibility`, `status`, `moderation_status`,
`created_by_user_id`, `created_by_subaccount_id`, `created_at`; `url_domain` for
link resources; for file/image/pdf a `storage` block of `mime_type`,
`size_bytes`, `original_filename`, `storage_public_safe: true`; and
`reported_from` when context is supplied. See §9 for the privacy stance.

**Report target contract.** `target_type: "resource"`, `target_id` = resource id
(stored in the `message_id` column). Channel placement is metadata, never the
target.

## 6. Placement Context

The Channel Hub shelf passes `context = { link_id, scope_type: "channel",
scope_id, channel_id, channel_slug, surface: "channel_resource_shelf" }` plus the
top-level `channel_id` (so the moderation queue's existing channel filter works).
The Command Panel passes `scope_type: "verse"` + `surface: "command_panel_resources"`.

`createReport` reads `body.context`, hands it to the resolver, and the snapshot's
`reported_from` records it. **The target stays the resource** — the link/channel
are origin, not subject. This satisfies R0's "moderation target should be
`resource`, not `resource_link`."

Storage location: the snapshot (with `reported_from`) is written into the
**created moderation-action's `metadata`** (`verse_moderation_actions.metadata`,
an existing jsonb column) as `resource_snapshot`, and echoed as `result.snapshot`.
This reuses the existing per-report metadata structure rather than adding a
`verse_moderation_reports` column (the table has none — post reports already
demonstrate the column-less workaround).

## 7. Frontend Report Flow

**Where the action appears:**

- **Channel Hub shelf** — a flag button on every resource card (`data-role="channel-resource-report"`),
  available to members and managers alike, sitting beside the manager-only detach.
- **Command Panel resource detail** — a "Report resource" button
  (`data-role="resource-report"`) shown to all viewers (members + managers).

Both call `buildResourceReportPayload(...)` (pure, shared, tested) and emit
`OPEN_REPORT_TARGET_SHEET`, reusing the existing `ReportTargetSheet`. No parallel
report endpoint was introduced.

**Payload / form.** `{ target_type: "resource", message_id: <id>, contextLabel,
channel_id?, context }`. The reused sheet contributes reason + optional details.
`ReportTargetSheet.onSubmit` now forwards `body.context`.

**Success/error.** On success the sheet shows the existing "sent to the verse
moderators" acknowledgement; the resource is **not** auto-hidden (removal only
happens when an owner/mod resolves-and-removes). On failure the sheet shows the
error and does not crash the shelf/panel.

## 8. Moderation Action Behavior

**Implemented.** `resolution_action` on `PATCH /moderation/reports/:id`:

- `remove_target` → `verse_resources.moderation_status = "removed"`
- `restore_target` → `"clean"`

Flow: `patchReport` transitions the report (the primary action), then calls
`moderateResourceTarget` (default `verseResourceService.moderateResource`).
`moderateResource` enforces the cross-verse fence, is **idempotent** (no
write/audit on a no-op), updates the row, and emits the `resource_moderated`
owner audit event (`resource_id`, old/new `moderation_status`, action, `report_id`,
actor, reason). The state change is **fail-soft**: a resource-update failure is
logged and surfaced in `result.resourceModeration` but never fails the report
transition. Honored only for `resource` targets; ignored for others.

Reachable UI: the owner/mod **moderation queue** ("Resolve & remove resource" on
open/reviewing resource reports; "Restore resource" on resolved/dismissed ones).
No new moderation-actions architecture and no standalone resource-moderation
route were invented — removal rides on the existing report-resolution flow.

Removed resources disappear from normal lists/shelves via the **R1 read filters**
(`listResourcesForVerse` adds `.eq("moderation_status","clean")` unless
`includeRemoved`) — verified by contract test, so no new filtering was needed.

## 9. Public File Privacy

Dedicated confirmation:

- **No private/signed file claims.** The snapshot never includes a `signed_url`,
  `private`, or `secure` field. A contract test asserts the serialized snapshot
  matches none of `/signed|private|secure/i`.
- **No raw private URL leakage.** File snapshots expose only `mime_type`,
  `size_bytes`, `original_filename`, `storage_public_safe: true` — the
  `storage_public_url` is **omitted** (test asserts the CDN host is absent). Link
  snapshots expose only `url_domain`, not the raw URL/query (test asserts a query
  token is absent).
- **Public-safe warning preserved.** The shelf's `RUNTIME_FILE_WARNING` and the
  Command Panel's `PUBLIC_FILE_WARNING` are unchanged; the report flow adds no
  copy implying byte privacy.

## 10. Permissions / Access

- Reporting requires auth + active membership/owner (enforced by
  `moderationRoutes.resolveAccess`, unchanged) — guests cannot report.
- Among members, the resolver gates by resource **viewability**: members can
  report `members`/`public` resources they can see; `owner_only`/`removed`/
  `deleted` are hidden from them (`404`, no leak). Owner/mod managers can target
  any (including a removed resource, to restore it).
- Remove/restore is owner/mod-only (queue gating + route `isOwnerOrMod`).
- Cross-verse resources are unreportable and unmoderatable (verse-scoped reads).

## 11. Tests Run

```
node backend-logic/tests/verseResourceModerationContract.mjs   → 21 passed (NEW)
node backend-logic/tests/verseResourcesContract.mjs            → 91/91 passed
node backend-logic/tests/verseChannelResourceCleanup.contract.mjs → 12/12 passed
node rora-frontend/src/commands/__tests__/verseResourceReporting.contract.mjs → 20 passed (NEW)
node rora-frontend/src/commands/__tests__/channelResources.contract.mjs → 15 passed
node rora-frontend/src/commands/__tests__/verseResources.contract.mjs   → 18 passed
node rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs  → 150 passed
npm --prefix rora-frontend run build → built in ~23s (pre-existing chunk-size warning only)
npx playwright test tests/visual/verse-resources-channel-hub.spec.ts → 6/6 passed
npx playwright test tests/visual/verse-resources-command-panel.spec.ts -g "report action" → 1/1 passed
```

New backend coverage: schema accepts `resource` / rejects `resource_link`; patch
accepts `resolution_action`; resolver resolves/snapshots, rejects missing /
cross-verse / not-viewable; reported_from carried; file snapshot public-safe (no
raw URL, no privacy claim); createReport persists snapshot + refuses cross-verse;
patchReport remove/restore (resource-only, fail-soft); moderateResource sets
status + audits + idempotent + cross-verse 404; R1 list hides removed.

**Pre-existing failure (NOT R4, not fixed):** `channelHubModerationServiceContracts.mjs`
→ "message target rejects cross-verse rows before channel fallback" fails on a
clean tree (verified via `git stash`). It asserts the old `verse_id`-on-messages
binding that the "SELF-VERSE MVP REPAIR Phase 6" change removed; stale test, not
resource-related.

## 12. Screenshots / Visual Proof

Generated:

- `docs/reports/platform-reconstruction/verse-resources-report-from-channel-shelf.png`
- `docs/reports/platform-reconstruction/verse-resources-report-form-context.png`
- `docs/reports/platform-reconstruction/verse-resources-command-panel-report-action.png`

`verse-resources-removed-hidden.png` not produced: removed resources are hidden
by the R1 read filter (they simply don't render), so there is nothing distinct to
screenshot; the behavior is proven by the contract test instead.

## 13. Deferred / Not Implemented (by design)

- Hearth resource integration
- Open Hours resource integration
- Boards integration
- Saved-content / share integration
- Signed/private file access
- Analytics dashboards
- Semantic / global search
- Deduplication / versioning
- Verse Studio resource manager / member-created resources
- `resource_link` as a moderation target (R0 lock)

## 14. Risks / Caveats

- **Live DB / prod verification:** not performed. All proof is no-DB contracts +
  route-mocked Playwright. No production moderation reports were created.
- **Snapshot storage:** lives in `verse_moderation_actions.metadata`, not a
  reports column. The moderation queue currently shows resource id + reason +
  reporter inline (snapshot is in the action row / create response), not the full
  snapshot inline. Acceptable, but R5/a future phase may surface the snapshot in
  the queue if richer review is desired.
- **Removal reachability:** removal rides on report resolution (queue "Resolve &
  remove resource"); there is no standalone resource-moderation route. Intentional
  (no dashboard invented).
- **Discovered create-schema enum gap (pre-existing):** `verseModerationService`
  resolves `prompt`, `prompt_response`, `presence_trace`, `hearth_drop`,
  `cadence`, `open_hours_featured_response`, but those are absent from the create
  schema enum — so those reports would 400 at validation. The Hearth/Open Hours
  command surfaces report `target_type: "verse"` today, so this is latent dead
  code, not a live break. R4 added only `resource` (verified reachable end-to-end)
  and did not touch the hybrid-club gap. Worth flagging for R5.
- **Public file caveat:** storage is public-by-URL; visibility gates listing, not
  bytes. Preserved truthfully everywhere.

## 15. R5 Readiness

R5 (Certification + Light Platform Awareness) **can begin**. It can certify against:

- The full resource lifecycle R1→R4: create/edit/archive/delete, verse/channel
  links, channel shelf, Command Panel library, channel-delete cleanup, and now
  report → resolve → remove/restore with `moderation_status` + read-filter hiding.
- A reachable, owner/mod-gated moderation path for resources (queue actions) and
  member/manager reporting from both surfaces.
- Public-safe storage invariants and the no-private-URL snapshot rule.

Suggested R5 attention: the create-schema enum gap for hybrid-club target types,
and whether the moderation queue should render the resource snapshot inline.

## 16. Final Recommendation

**R5 CAN BEGIN**
