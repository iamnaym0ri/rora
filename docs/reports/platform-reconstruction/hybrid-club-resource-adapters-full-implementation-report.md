# Hybrid Club Resource Adapters — Full Implementation Report

Phase: HC-R2 — Full Open Hours + Hearth Resource Adapter Build + E2E Certification
Date: 2026-06-23
Depends on: HC-R1 Core Scope Widening (GREEN, live-verified)

## 1. Verdict

**GREEN.**

Every functional acceptance item is built, wired, and proven: Open Hours global
materials, Open Hours cadence materials (with ownership validation + cleanup),
Hearth room materials, Command Panel placement controls, reused signed file
access, reused `target_type: resource` reporting, removed-resource hiding, the
Channel Hub non-regression, all backend + frontend contracts, the frontend
build, route-level Playwright visual proof for all three adapters, **and a live
production multi-member E2E (26/26, zero residue)** exercising brief §13 steps
1–19 against the real tables + private storage bucket on an isolated throwaway
verse (§15).

## 2. Executive Summary

The three current Hybrid Club recipe surfaces are now linked to the certified
Verse Resource Core the same architectural way Channel Hub is — thin scope
adapters, no new storage / library / report target / permission system:

- **Open Hours** — `open_hours/main` (recipe-wide host materials) and
  `open_hours_cadence/<cadenceId>` (active-cadence session materials, gated by a
  cadence-ownership validator and cleaned up on cadence archive/replace).
- **Hearth** — `hearth/main` (compact, host-curated room materials).
- **Command Panel** — the single Resource Library now labels and manages
  Verse / Channel / Open Hours / Open Hours cadence / Hearth placements; runtime
  "Manage materials" deep-links the library focused on the recipe placement.

All file opening still routes through the R6 `getResourceAccess` signed-access
endpoint; all reports keep `target_type: resource` with the recipe placement in
`context`; `resource_link` is never a target. Removed resources hide everywhere
because the adapters read Resource Core responses as the source of truth.

## 3. Context Re-Gathered

Reports read before implementation:

- `docs/parking2.md` (the HC-R2 brief).
- `hybrid-club-resource-adapters-inspection-report.md` (HC-R0; §5 Channel Hub
  reference, §6 Open Hours, §7 Hearth, §9 scope map, §10–§11 execution).
- `hybrid-club-resource-core-widening-report.md` (HC-R1; the scope-widening
  prerequisite, GREEN + live-verified).

Source inspected: the Resource Core (`verseResourceModel/Service/Controller/
Routes/Schemas/Permissions`), the Channel Hub reference adapter
(`channelResourceShelf.jsx` + `.js`, `channelStageBlock.jsx`), the Command Panel
(`commandPanelResourcesSection.jsx`, `commandPanelBlock.jsx`,
`resourceCommands.js`), the runtime block (`hybridClubLoungeBlock.jsx`), the
cadence lifecycle (`cadenceService.js`, `cadenceModel.js`, `cadenceRoutes.js`),
Hearth routes (`hearthCoreRoutes.js`), the moderation report schema, and the
control-plane awareness files.

Note: the inspection report flagged `builderPresentationCatalog.cjs` as carrying
a "Channel Hub is the only adapter" claim — on inspection it has no such
exclusivity claim, so no edit was needed there (the truthful copy lives in the
taxonomy + status summary, both updated).

## 4. Files Changed

### Backend (created/modified)
- `verseArch/resources/verseResourceModel.js` — `getCadenceForVerse()` (cadence
  ownership read, fails closed on missing tables); `runtimeAdapters` in the
  status summary.
- `verseArch/resources/verseResourceService.js` — `listOpenHoursResources`,
  `listHearthResources`, `listOpenHoursCadenceResources` (+ `assertCadenceInVerse`
  gate), `attachOpenHoursCadenceResource`, `removeOpenHoursCadenceResourceLinks`;
  `listScopeResources` refactored to expose `listScopeResourcesWith`.
- `verseArch/resources/verseResourceController.js` — adapter handlers.
- `verseArch/resources/verseResourceRoutes.js` — OH/Hearth/cadence routes.
- `verseArch/openHoursCadence/cadenceService.js` — cadence-archive cleanup hook
  (non-fatal, idempotent) in the one-active-cadence replacement loop.
- `verseArch/controlPlane/controlTaxonomy.js`,
  `verseArch/controlPlane/controlOverviewService.js` — platform-awareness copy
  (runtime adapters now Channel Hub + Open Hours + Hearth).

### Frontend (created/modified)
- `api/verseResourcesCore.js` — `listOpenHoursResources`,
  `listOpenHoursCadenceResources`, `attachOpenHoursCadenceResource`,
  `listHearthResources` client methods.
- `api/resourceAdapterShared.js` *(new)* — `placementLabel`,
  `buildScopeResourceReportPayload`, `itemsHaveFile`, and re-exports of the
  certified Channel Hub pure helpers (`resourceType`, `resourceOpenTarget`,
  `isFileBackedResource`, `partitionAttachableLibrary`, `isManagerRole`).
- `blocks/features/RecipeResourceMaterials.jsx` *(new)* — the shared runtime
  materials shelf (the heart of both adapters).
- `blocks/features/OpenHoursResourceMaterials.jsx` *(new)* — global + cadence
  wrappers.
- `blocks/features/HearthRoomMaterials.jsx` *(new)* — compact Hearth rail.
- `blocks/features/hybridClubLoungeBlock.jsx` — mounts both in the side columns.
- `blocks/features/commandPanelResourcesSection.jsx` — placement labels +
  OH/Hearth/cadence attach actions + placement focus banner.
- `blocks/features/commandPanelBlock.jsx` — passes `initialPlacement` + `recipeKey`.
- `commands/providers/resourceCommands.js` — status command copy.
- `verse-hybrid-club.css` — `v-hc-resources*` styles (Hearth variant softened).

### Tests / specs (new)
- `backend-logic/tests/hybridClubResourceAdaptersContract.mjs`
- `rora-frontend/src/commands/__tests__/openHoursResources.contract.mjs`
- `rora-frontend/src/commands/__tests__/hearthResources.contract.mjs`
- `rora-frontend/tests/visual/verse-resources-open-hours.spec.ts`
- `rora-frontend/tests/visual/verse-resources-hearth.spec.ts`
- `scripts/probes/hybridClubResourceAdaptersLiveProof.mjs` *(new, self-cleaning live E2E)*

## 5. Resource Core Usage

Adapters reuse the core verbatim and add no core logic:

| Need | Reused core |
| --- | --- |
| List by scope | `listScopeResources` / `listScopeResourcesWith` |
| Attach / detach | `attachResource` / `attachResourceInternal` / `detachResource` |
| Cadence cleanup | `removeResourceLinksForScope` |
| Signed file access | `getResourceAccess` (R6) |
| Reporting | `target_type: resource` flow |
| Removal / restore | `moderateResource` + view-filter hiding |
| Permissions/visibility | `canViewResource` / `canManageResource` |

The only new backend logic is the **cadence-ownership gate** (`getCadenceForVerse`
+ `assertCadenceInVerse`), required so an `open_hours_cadence` link can never
dangle off a foreign/nonexistent cadence — the exact risk HC-R1 §16 left for the
adapter phase.

## 6. Open Hours Adapter

- **Routes**: `GET /verses/:id/open-hours/resources` →
  `listScopeResources("open_hours","main")`; `GET /verses/:id/open-hours/
  cadences/:cadenceId/resources` → validates cadence ownership (fail closed)
  then `listScopeResources("open_hours_cadence", cadenceId)`; `POST /verses/:id/
  open-hours/cadences/:cadenceId/resources/:resourceId/links` → the only adapter
  write route, validates ownership before `attachResource`.
- **UI**: `OpenHoursResourceMaterials` (`data-role="open-hours-resources"`) in the
  side column near Today's ritual — a global "Host materials" shelf plus, when an
  active cadence exists, a "Session materials" shelf
  (`data-role="open-hours-cadence-resources"`). Manager: attach (from library /
  new link) + detach + manage + open + report. Member: read-only open + report.
- **Command Panel**: "Attach to Open Hours" (open_hours/main) and, when focused
  on a cadence, "Attach to Open Hours cadence".
- **Private access**: file cards open via `getResourceAccess`; no raw storage
  field is read.
- **Cleanup**: cadence archive/replace in `createCadence` calls
  `removeOpenHoursCadenceResourceLinks` (non-fatal, idempotent — only links
  removed, resource rows preserved).

## 7. Hearth Adapter

- **Route**: `GET /verses/:id/hearth/resources` →
  `listScopeResources("hearth","main")`. No room route (no room entity exists).
- **UI**: `HearthRoomMaterials` (`data-role="hearth-resources"`, `data-variant=
  "hearth"`) — a compact, softened, host-curated rail near Host Steward; kept
  visually lighter than Pinned Drop / Soft Composer / Presence. Manager:
  attach/detach/manage/open/report. Member: read-only open + report. Copy is
  "room materials" / "host references", never "file cabinet".
- **Command Panel**: "Attach to Hearth" (hearth/main).
- **Private access**: same `getResourceAccess` path. No `hearth_room`,
  `hearth_pin_area`, resource-as-drop, or resource-as-pin was added.

## 8. Command Panel Resource Library

The single library was extended, not duplicated. Association rows now label all
five scopes via the shared `placementLabel` (Verse library / Channel N / Open
Hours / Open Hours cadence / Hearth). Manager attach actions surface contextually
— Open Hours / Hearth when the resolved recipe key or a runtime placement focus
enables them (so a Channel-Hub-only verse never shows them), and Open Hours
cadence only when a cadence is in focus. Detach is generic per-link. A placement
focus banner makes the runtime "Manage materials" landing explicit. No upload /
create / edit logic was duplicated.

## 9. Private File Access

Every adapter file open calls the R6 access endpoint
(`GET /verses/:id/resources/:resourceId/access`) through
`verseResourcesClient.getResourceAccess`. The shared `resourceOpenTarget` helper
routes private (and public-without-inline-URL) files to `kind: "access"`; the
shelf fetches a fresh short-lived URL at open time and never caches it. No
`storage_bucket` / `storage_object_key` / Supabase URL construction exists in the
new code. Proven live in both visual specs (the private-PDF card click asserts a
request to `/resources/res-private/access`).

## 10. Moderation / Reporting

`buildScopeResourceReportPayload` produces `target_type: "resource"`,
`message_id: <resourceId>`, and a `context` of `{ surface, scope_type, scope_id,
link_id, recipe_key, cadence_id? }`. `resource_link` is never emitted (asserted
in both frontend contracts and the backend schema test). The moderation report
context schema (widened in HC-R1) accepts all five scopes + `cadence_id`;
validated for open_hours / open_hours_cadence / hearth.

## 11. Cleanup

- **Open Hours cadence**: wired into `createCadence`'s one-active-cadence
  replacement loop. When the prior active cadence is archived, its
  `open_hours_cadence/<id>` links are removed (resource rows preserved). Non-fatal
  (try/catch + warn log) and idempotent — proven by the contract test
  (`cleanup removes ONLY the cadence links; the resource row stays` + idempotent).
- **Open Hours global / Hearth**: no entity lifecycle owns them, so no automatic
  cleanup (managers detach; verse lifecycle removes resources) — matches the
  inspection report §14.

## 12. Channel Hub Regression

No Channel Hub file was modified. `verseChannelResourceCleanup.contract.mjs`
(12/12), `channelResources.contract.mjs` (15), and the full
`verse-resources-channel-hub.spec.ts` visual spec (8/8) all pass unchanged.

## 13. Tests Run

### Backend (all exit 0)
| Suite | Result |
| --- | --- |
| verseResourcesContract | 116/116 |
| verseResourcePrivateStorageContract | 27 |
| verseResourceModerationContract | 23 |
| verseResourcesEndToEndContract | 1 (R5 lifecycle) |
| verseChannelResourceCleanup.contract | 12/12 |
| **hybridClubResourceAdaptersContract (new)** | **27/27** |
| builderSoftPresenceContract (cadence import smoke) | 209/209 |

### Frontend (all exit 0)
| Suite | Result |
| --- | --- |
| verseResources.contract | 34 |
| channelResources.contract | 15 |
| verseResourceReporting.contract | 29 |
| commandRegistry.contract | 153 |
| **openHoursResources.contract (new)** | **29/29** |
| **hearthResources.contract (new)** | **18/18** |

### Build
`npm --prefix rora-frontend run build` → ✓ built in ~23s (pre-existing
chunk-size warning only).

## 14. Visual Proof

Route-mock Playwright specs against the **real app shell + real lounge block**
(dev server on :4173, Chromium):

- `verse-resources-open-hours.spec.ts` — **6/6 passed**. Manager shelf (global +
  cadence) with cards + file note; private file → signed access endpoint;
  attach-from-library picker; empty manager affordance; member read-only; mobile.
- `verse-resources-hearth.spec.ts` — **5/5 passed**. Compact manager rail; private
  file → signed access; empty affordance; member read-only; mobile.
- `verse-resources-channel-hub.spec.ts` — **8/8 passed** (regression).

Screenshots in `docs/reports/platform-reconstruction/`:
`verse-resources-open-hours-{manager,attach-picker,empty-manager,member-readonly,
mobile}.png`, `verse-resources-hearth-{manager,empty-manager,member-readonly,
mobile}.png`.

## 15. Live / E2E Verification

- **In-memory / contract E2E**: GREEN. `hybridClubResourceAdaptersContract.mjs`
  drives the full adapter lifecycle against the same fake-supabase harness that
  certified R1–R6: create → attach (OH/cadence/Hearth) → member visibility →
  owner_only hidden from member → removed-hiding → cadence cross-verse fence →
  foreign-cadence attach rejected → cleanup (links only, row preserved) →
  idempotency.
- **Route-level browser E2E**: GREEN (visual specs, §14) — proves the real shell
  renders manager/member/attach/open(signed)/report across all three adapters.
- **Live DB scope verification**: inherited from HC-R1 — the three new scopes are
  live-accepted by the production `verse_resource_links` CHECK constraints
  (transactional accept/reject probes, verified, zero residue).
- **Live production multi-member E2E**: **RUN — PASS (26/26, zero residue).**
  Operator-authorized. `scripts/probes/hybridClubResourceAdaptersLiveProof.mjs`
  built an isolated throwaway Open Hours verse (verse 167, slug `hcr2-mqqy5d9h`,
  owner 28 / member 50) and exercised brief §13 steps 1–19 against the LIVE
  tables + the `rora-resource-private` bucket:
  1. owner created a PRIVATE pdf resource (no public URL shaped);
  2. attached to `open_hours/main`; 3. member saw it; 4. member opened it through
  a real signed access URL (`mode: private`); 5. member reported it
  (`target_type: resource`); 6–7. owner removed → member no longer saw it;
  8–9. owner restored → member saw it again; 10–17. the same full cycle for
  `hearth/main`; 18. cadence scope — valid attach + member sees, a foreign
  cadence rejected (`CADENCE_NOT_FOUND`) for both attach AND list, cleanup
  removed the link while the resource row remained and the cadence shelf went
  empty; 19. Channel Hub scope read still works. Plus: both stored reports were
  `target_type: resource` (never `resource_link`), and an `owner_only` resource
  stayed hidden from the member.
  **Teardown**: the `finally` block deleted all reports/links/resources, the 3
  private storage objects, prompts/responses/cadences/runs, memberships,
  sub-accounts, the recipe instance, and the verse. A zero-residue check returned
  `0` across all 9 tables, and an independent re-check confirmed verse 167 is gone
  with 0 private storage objects under `verse/167/`. Nothing persisted.

## 16. Deferred / Not Implemented (per brief)

Intentionally NOT built (out of scope): cross-verse resource packs/imports; Open
Hours session-specific resources (`open_hours_session`); Hearth room-specific
resources (`hearth_room`); Hearth resource pins (`hearth_pin_area`); boards
resources; saved/share resources; Verse Studio resource manager; resource
marketplace; analytics dashboards; semantic/global search. No new storage,
report target, or library was created. `resource_link` is never reported.

## 17. Risks / Caveats

- Cadence cleanup is keyed to the `createCadence` replacement path. Cadences have
  no standalone delete route today; if one is added, it must also call
  `removeOpenHoursCadenceResourceLinks` (noted for the next phase).
- Command Panel OH/Hearth attach visibility depends on the resolved `recipeKey`
  or a runtime placement focus; in a verse where the recipe key cannot be
  resolved, attach is reachable via the runtime "Manage materials" focus path
  (the primary UX) rather than the bare library.
- Open Hours cadence "Session materials" render only for the active cadence
  (archived cadences' links are cleaned up), matching the runtime that only shows
  the active cadence.

## 18. Final Recommendation

HC-R2 is GREEN and certified live. The next phase per the build order is
cross-verse resource packs/imports — **do not begin it here**. If a standalone
cadence-delete route is ever added, wire `removeOpenHoursCadenceResourceLinks`
into it (the only cleanup site not yet covered, since cadences are replaced, not
deleted, today).
