# Hybrid Club Resource Core — Scope Widening Implementation Report

Date: 2026-06-22

Phase: HC-R1 Stage 1 (Resource Core Scope Widening) + Stage 2 (Database Constraint Migration)

Scope of this pass: the **Resource Core scope widening prerequisite only**, as
requested. This is the first-class blocker the inspection report flagged before
any Open Hours / Hearth adapter can be built. The recipe adapters themselves
(Stages 3–10: adapter routes, runtime components, Command Panel placement UI,
visual proof, platform-awareness copy) are **not** part of this pass and are
called out under "Deferred / Next Phase".

## 1. Verdict

**GREEN (for the core-widening scope).**

The certified Verse Resource Core now accepts the three new adapter scopes end
to end — Zod schema, service link shaping, model scope queries, frontend client
allowlists, and the moderation report context — and the **live production
database** check constraints were widened and verified. Unknown/deferred scopes
remain rejected, `scope_id` semantics are correct, and the existing Channel Hub
and verse-library behavior is unchanged. All targeted backend + frontend
contracts and the frontend build pass.

This is GREEN only for "Resource Core can now carry open_hours /
open_hours_cadence / hearth placements." The Open Hours and Hearth runtime
adapters do not exist yet — see §10.

## 2. Executive Summary

The Resource Core previously hard-coded a two-scope world (`verse` with a null
`scope_id`, `channel` with a non-empty `scope_id`). Every layer special-cased
`channel` as "the only non-verse scope". This pass generalized that to a single
rule:

> Only the `verse` library scope has a null `scope_id`; **every** other scope
> requires a non-empty `scope_id`.

and widened the accepted scope set to:

```
verse | channel | open_hours | open_hours_cadence | hearth
```

with these semantics:

| scope_type           | scope_id      |
| -------------------- | ------------- |
| `verse`              | `null`        |
| `channel`            | channel id    |
| `open_hours`         | `"main"`      |
| `open_hours_cadence` | cadence id    |
| `hearth`             | `"main"`      |

No new storage, tables, report targets, permission systems, or libraries were
introduced. Private signed file access (`getResourceAccess`) and the resource
report flow (`target_type: resource`) are untouched and reused.

## 3. Context Re-Gathered

Inspected before changing code:

- `docs/parking2.md` (the HC-R1 brief).
- `docs/reports/platform-reconstruction/hybrid-club-resource-adapters-inspection-report.md`
  (the HC-R0 read-only handoff; its §4, §9, §10 drove the exact edit list).

Resource Core source read in full: `verseResourceSchemas.js`,
`verseResourceService.js`, `verseResourceModel.js`, `verseResourceController.js`,
`verseResourceRoutes.js`, `resourceTypeRegistry.js`, plus the moderation
service/schema (`verseModerationService.js`,
`verseModerationReportCreateSchema.js`), the frontend client
(`verseResourcesCore.js`, `verseResources.js`, `channelResourceShelf.js`), and
the R1/R6 SQL artifacts.

Notes:
- The R1 report file (`verse-resources-r1-core-backend-report.md`) is the known
  3-byte malformed stub; conclusions were grounded in source + the R6 SQL.
- The inspection report's §10.6 offered "apply constraints directly, migration
  file optional". The operator explicitly asked for a durable migration applied
  to live, so this pass produced **both** a committed SQL artifact and a live
  apply.

## 4. Files Changed

Backend (core widening):
- `backend-logic/verseArch/resources/verseResourceSchemas.js` — added exported
  `RESOURCE_SCOPE_TYPES` + `scopeRequiresId()`; widened `scopeTypeEnum`.
- `backend-logic/verseArch/resources/verseResourceService.js` — generalized
  `attachResourceInternal` (scope_id requirement + preservation),
  `listScopeResources`, and `removeResourceLinksForScope` from
  `=== "channel"` to the shared `RESOURCE_SCOPE_TYPES` / `scopeRequiresId`.
- `backend-logic/verseArch/resources/verseResourceModel.js` — generalized
  `listLinksForScope` and `removeResourceLinksForScope` scope_id queries
  (`verse` → `IS NULL`; everything else → `= scope_id`).
- `backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js` —
  widened the report-context `scope_type` enum to the 5 scopes; added optional
  `cadence_id`.
- `backend-logic/verseArch/services/verseModerationService.js` — carry
  `cadence_id` into the report snapshot's `reported_from`.

Frontend (core widening):
- `rora-frontend/src/api/verseResourcesCore.js` — added `RESOURCE_SCOPE_TYPES`,
  `isAllowedResourceScope()`, internal `scopeNeedsId()`; generalized the scope
  allowlists in `buildListResourceParams`, `buildCreateResourcePayload`, and
  `buildUploadResourceFormData`.
- `rora-frontend/src/api/verseResources.js` — re-export the new scope helpers.

Database (Stage 2):
- `backend-logic/scripts/sql/2026-06-23_verse_resource_adapter_scopes.sql` —
  new idempotent migration widening the two `verse_resource_links` CHECK
  constraints. **Applied to the live database in this pass.**

Tests:
- `backend-logic/tests/verseResourcesContract.mjs` — +24 adapter-scope cases
  (92 → 116 passing).
- `backend-logic/tests/verseResourceModerationContract.mjs` — +1 case for the
  widened report-context scopes (22 → 23 passing).
- `rora-frontend/src/commands/__tests__/verseResources.contract.mjs` — +12
  cases for new-scope client forwarding (22 → 34 passing).

## 5. Resource Core Scope Widening

Backend:
- **Schema** is the single source of truth: `RESOURCE_SCOPE_TYPES` (frozen
  array) feeds `scopeTypeEnum`, which is consumed by the create/link/list-filter
  Zod schemas. `scopeRequiresId(scopeType)` returns `false` only for `verse`.
- **Service** no longer special-cases `channel`. `attachResourceInternal`
  rejects a non-verse scope with a missing/blank `scope_id`
  (`SCOPE_ID_REQUIRED`) and writes `scope_id` for every non-verse scope.
  `listScopeResources` and `removeResourceLinksForScope` validate against
  `RESOURCE_SCOPE_TYPES` (`UNSUPPORTED_SCOPE`) and enforce the same scope_id
  rule.
- **Model** queries `scope_id IS NULL` only for `verse`; every other scope
  queries `scope_id = String(scopeId)`. Removed-resource hiding is unchanged
  (Resource Core view filtering already excludes `moderation_status = removed`).

Frontend:
- The client mirrors the backend list via `RESOURCE_SCOPE_TYPES` and forwards
  `scope_type` + `scope_id` only for allowed scopes; unknown scopes are dropped
  before the request. `verse` never sends a `scope_id`. Private file opening
  still routes through `getResourceAccess` (untouched).

SQL: see §9.

## 6. Open Hours Adapter

Not implemented in this pass (Stages 3–5). The core can now carry
`open_hours/main` and `open_hours_cadence/<cadenceId>` placements; the adapter
routes (`GET /verses/:id/open-hours/resources`, the cadence list route with
ownership validation), the `OpenHoursResourceMaterials` component, and cadence
cleanup wiring remain for the next phase.

## 7. Hearth Adapter

Not implemented in this pass (Stages 6–7). The core can now carry `hearth/main`
placements; the `GET /verses/:id/hearth/resources` route and the
`HearthResourceRail`/`HearthRoomMaterials` component remain for the next phase.

## 8. Command Panel Resource Library Integration

Not implemented in this pass (Stage 8). No duplicate libraries were created (a
hard requirement that this pass preserves by not touching the Command Panel UI).
The placement labels/actions/filters for the new scopes are next-phase work. The
frontend now re-exports `RESOURCE_SCOPE_TYPES` / `isAllowedResourceScope` so the
Command Panel can consume them without re-deriving the list.

## 9. Private File Access

Untouched and reused. `getResourceAccess` (and the `GET
/verses/:id/resources/:resourceId/access` endpoint) is the only file-open path;
no raw `storage_bucket` / `storage_object_key` use was added. The
`verseResourcePrivateStorageContract` still passes.

## 10. Moderation / Reporting

- Report target remains `target_type: resource`; `resource_link` is never a
  target. No new report target type was added.
- The report-context `scope_type` enum was widened to the 5 scopes so reports
  raised from Open Hours / Hearth surfaces will validate, and `cadence_id` is
  now carried into the snapshot's `reported_from`. Unknown context scopes are
  still rejected.

## 11. Cleanup

`removeResourceLinksForScope` is generalized and verified to remove only the
matching links for any non-verse scope (incl. `open_hours_cadence`), preserving
resource rows and links in other scopes. The actual cadence-archive *hook* that
would call it lives in the Open Hours adapter (next phase).

## 12. Tests Run

All exit 0:

| Suite | Result |
| --- | --- |
| `backend-logic/tests/verseResourcesContract.mjs` | 116/116 |
| `backend-logic/tests/verseResourcePrivateStorageContract.mjs` | pass |
| `backend-logic/tests/verseResourceModerationContract.mjs` | 23 pass |
| `backend-logic/tests/verseResourcesEndToEndContract.mjs` | pass |
| `backend-logic/tests/verseChannelResourceCleanup.contract.mjs` | 12/12 |
| `rora-frontend/src/commands/__tests__/verseResources.contract.mjs` | 34 pass |
| `rora-frontend/src/commands/__tests__/channelResources.contract.mjs` | 15 pass |
| `rora-frontend/src/commands/__tests__/verseResourceReporting.contract.mjs` | 29 pass |
| `rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs` | 153 pass |
| `npm --prefix rora-frontend run build` | ✓ built (pre-existing chunk-size warning only) |

## 13. Screenshots / Visual Proof

None — this pass changes no rendered surface (no adapter components exist yet).
Visual proof belongs to the adapter phase.

## 14. Live / DB Verification

The migration was **applied to the live/production database** (operator
authorized) via a one-off `pg` script using `backend-logic`'s `DATABASE_URL`,
then verified and the script deleted. Verification:

`pg_get_constraintdef` after apply:
- `verse_resource_links_scope_type_chk`:
  `CHECK (scope_type = ANY (ARRAY['verse','channel','open_hours','open_hours_cadence','hearth']))`
- `verse_resource_links_scope_id_chk`:
  `CHECK ((scope_type = 'verse' AND scope_id IS NULL) OR (scope_type <> 'verse' AND scope_id IS NOT NULL AND length(trim(scope_id)) > 0))`

Transactional accept/reject probes (against a throwaway resource minted **inside**
a rolled-back transaction — nothing persisted; confirmed 0 rows after):

| Probe | Result |
| --- | --- |
| `open_hours` / `main` | ACCEPTED ✓ |
| `hearth` / `main` | ACCEPTED ✓ |
| `open_hours_cadence` / `<uuid>` | ACCEPTED ✓ |
| `channel` / `7` (regression) | ACCEPTED ✓ |
| `verse` / `null` (regression) | ACCEPTED ✓ |
| `bogus_scope` | REJECTED (23514) ✓ |
| `open_hours` / `null` id | REJECTED (23514) ✓ |
| `hearth` / blank id | REJECTED (23514) ✓ |
| `verse` / non-null id | REJECTED (23514) ✓ |

Post-run check: `verse_resources` throwaway row absent, `verse_resource_links`
with new scope types = 0.

## 15. Deferred / Not Implemented

Out of scope for the core-widening pass, left for the adapter phase or
explicitly out of the whole HC-R1 brief:
- Open Hours adapter routes / `OpenHoursResourceMaterials` / cadence cleanup hook (Stages 3–5).
- Hearth adapter route / `HearthResourceRail` (Stages 6–7).
- Command Panel placement labels/actions/filters/focused placement (Stage 8).
- Shared presentation helper extraction (Stage 9).
- Platform-awareness copy update — `controlOverviewService`/`controlTaxonomy`/
  `builderPresentationCatalog` still say Channel Hub is the only runtime adapter
  (Stage 10). The `getResourceStatusSummary.firstRuntimeAdapter` field is
  likewise still `channel_hub`.
- Visual/Playwright proof for the adapter surfaces.
- Permanently brief-excluded: Open Hours session resources, Hearth room
  resources, Hearth resource pins, cross-verse resource packs/imports, resource
  marketplace, boards/saved/share, analytics, semantic search, Verse Studio
  resource manager.

## 16. Risks / Caveats

- The DB constraint is generalized (`scope_type <> 'verse'`), so a future scope
  added to the Zod enum without a matching adapter would be accepted by the DB.
  Acceptance is still gated by `RESOURCE_SCOPE_TYPES` at the service layer, so
  this is not a live exposure — just a note for the next scope addition.
- `open_hours_cadence` links can still be created against a non-existent cadence
  id through the *generic* attach endpoint; the inspection report's "validate
  cadence ownership before exposing cadence attach UI" guidance is an adapter
  responsibility and is **not** satisfied by this pass. Do not ship a cadence
  attach affordance until that validator exists.
- Stale public-only wording in `resourceTypeRegistry.js` comments and the
  overview's `firstRuntimeAdapter` were intentionally left for Stage 10.

## 17. Final Recommendation

Proceed to the **Open Hours adapter** next (Stages 3–5): thin list routes backed
by `listScopeResources("open_hours","main")` and (with cadence-ownership
validation) `listScopeResources("open_hours_cadence", cadenceId)`, the
`OpenHoursResourceMaterials` component, and the cadence-archive cleanup hook —
then Hearth, then the Command Panel placement controls and platform-awareness
copy. The core is ready and verified against live; adapters are now unblocked.
