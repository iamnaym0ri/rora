# Phase XR-R1: Cross-Verse Resource Packs — Implementation Report

Date: 2026-06-23
Author: Claude Code / Claude Opus
Phase: XR-R1 — Official Link/Text Resource Pack Imports
Brief: `docs/parking2.md`
Inspection handoff: `docs/reports/platform-reconstruction/cross-verse-resource-packs-inspection-report.md`
Depends on: HC-R2 Hybrid Club Resource Adapters (GREEN, live-certified 2026-06-23)

---

## 1. Verdict

**GREEN.**

The first cross-Verse Resource Pack layer is implemented end-to-end, deliberately narrow per the brief. Official static starter packs (link/text only) preview and import into a target Verse as **normal local `verse_resources` rows** with **normal local `verse_resource_links` placements**. Import is manager-only, idempotent (one completed import per Verse + pack slug + version), provenance-stamped, and compensates on failure. The Command Panel Resource Library gained an "Import starter pack" surface. Backend (37/37), frontend (25/25), and visual (5/5) tests pass; the frontend production build passes; the existing Resource Core contracts (116 + 27 + 23) and frontend resource contract (34) remain green.

The only items not exercised end-to-end are deliberately out of XR-R1 scope (file-backed packs, Verse-creation integration, user-authored/community packs) and the optional live production E2E probe, which is gated on operator authorization and DB migration application (the in-memory contract proves the same lifecycle network-free).

---

## 2. Executive Summary

Implemented an official Resource Pack import layer ("Option C": static official registry + a small DB import-run ledger + per-resource provenance metadata):

- A code-reviewed **official pack registry** of four starter packs (one generic + three recipe-specific), self-validated at module load.
- A pure **placement-intent resolver** that maps declarative intents (`verse.library`, `open_hours.main`, `open_hours.active_cadence`, `hearth.main`, `channel.default`, `channel.named:<slug>`) to concrete Resource Core scopes against the live target Verse, surfacing a warning for every unresolved intent (never silently dropped).
- A pack **compatibility policy** (generic packs import anywhere; recipe-specific packs require a matching recipe; `library_only` mode is the explicit escape for incompatible/recipe placements).
- An **import service** that reuses the certified `verseResourceService` to create local resources + links, stamps provenance, opens/completes an import run, blocks duplicate completed imports, and runs compensating cleanup on failure.
- A new `verse_resource_import_runs` table + durable SQL migration with a partial-unique idempotency index.
- Backend routes mounted under `/verses/:id/resource-packs*` and `/verses/:id/resource-imports`.
- A Command Panel **"Import starter pack"** panel inside the Resource Library: pack list (compatible / incompatible / already-imported), pack preview (item titles/types, visibility, resolved placement badges, skipped-placement warnings), import-mode selector, and success state that refreshes the library.

Imported resources behave exactly like manually-created resources: they appear in the Resource Library and (when placements resolve) the Open Hours / Hearth / Channel shelves; they can be edited / detached / archived / deleted; and they report and remove/restore through the existing resource moderation flow with `target_type = resource`.

---

## 3. Context Re-Gathered

Source inspected before implementation:

- `docs/parking2.md` (the XR-R1 brief) and `docs/reports/platform-reconstruction/cross-verse-resource-packs-inspection-report.md` (XR-R0 handoff).
- Resource Core: `verseResourceModel.js`, `verseResourceService.js`, `verseResourceSchemas.js`, `verseResourceController.js`, `verseResourceRoutes.js`, `verseResourcePermissions.js`, `resourceTypeRegistry.js`.
- Recipe identity + placement primitives: `services/recipeInstanceService.js` (`getActiveRecipeInstanceForVerse`, `extractRecipeIdentity`), `openHoursCadence/cadenceService.js`, `verseModel.js` (`verse_chat_channels` columns + cadence reads).
- Route mounting: `verseController.js` (where `verseResourceRoutes` is mounted under `/`).
- Moderation: `schemas/verseModerationReportCreateSchema.js` (`target_type: resource`, scope context).
- Existing contract style: `tests/hybridClubResourceAdaptersContract.mjs`, `tests/verseResourcesContract.mjs` (in-memory fake supabase client + `db` injection seam).
- Frontend: `api/verseResourcesCore.js` + `api/verseResources.js` (core/axios split), `blocks/features/commandPanelResourcesSection.jsx`, `commandPanelBlock.jsx`, `commands/providers/resourceCommands.js`, `api/resourceAdapterShared.js`.
- SQL style: `scripts/sql/2026-06-20_verse_resources.sql`, `scripts/sql/2026-06-23_verse_resource_adapter_scopes.sql`.
- Visual harness: `tests/visual/channel-hub.spec.ts` + `helpers.ts` + `channel-hub.fixture.json`.

---

## 4. Files Changed

### Created — backend
- `backend-logic/scripts/sql/2026-06-23_verse_resource_import_runs.sql` — durable, idempotent migration for the import-run ledger.
- `backend-logic/verseArch/resourcePacks/resourcePackSchemas.js` — zod validation for pack definitions + import/preview requests; placement-intent recognition.
- `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js` — four official static packs; validated + frozen at load.
- `backend-logic/verseArch/resourcePacks/resourcePackPlacementResolver.js` — pure compatibility policy + placement-intent → scope resolver.
- `backend-logic/verseArch/resourcePacks/resourcePackModel.js` — import-run reads/writes + placement-context reads (active cadence, channels); injectable `db`, missing-table degradation.
- `backend-logic/verseArch/resourcePacks/resourcePackService.js` — list / preview / import / history orchestration; reuses `verseResourceService` for all writes.
- `backend-logic/verseArch/resourcePacks/resourcePackController.js` — HTTP boundary (guard pattern mirrored from Resource Core).
- `backend-logic/verseArch/resourcePacks/resourcePackRoutes.js` — `/:id/resource-packs*` + `/:id/resource-imports`.
- `backend-logic/tests/resourcePacksContract.mjs` — 37-assertion backend contract.

### Created — frontend
- `rora-frontend/src/api/resourcePacksCore.js` — browser-free normalizers + axios-injectable client factory.
- `rora-frontend/src/api/resourcePacks.js` — axios-bound default instance + re-exports (mirrors the `verseResources.js` split).
- `rora-frontend/src/blocks/features/commandPanelResourcePacksPanel.jsx` — pack list / preview / import panel.
- `rora-frontend/src/commands/__tests__/resourcePacks.contract.mjs` — 25-assertion frontend contract.
- `rora-frontend/tests/visual/resource-packs-command-panel.spec.ts` — 5-test Playwright visual spec.

### Modified
- `backend-logic/verseArch/verseController.js` — mount `resourcePackRoutes` under `/`.
- `rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx` — "Import starter pack" createbar button + `showPacks` state + `importPack` action handling + panel render.
- `rora-frontend/src/commands/providers/resourceCommands.js` — `resources:import-pack` command (mod-gated, `resourceAction: "importPack"`).
- `rora-frontend/src/verse-channel-hub.css` — pack panel styles (list rows, preview, mode selector, placement badges, result/info callouts).

### Visual artifacts (generated)
- `docs/reports/platform-reconstruction/cross-verse-resource-packs-import-affordance.png`
- `docs/reports/platform-reconstruction/cross-verse-resource-packs-list.png`
- `docs/reports/platform-reconstruction/cross-verse-resource-packs-preview.png`
- `docs/reports/platform-reconstruction/cross-verse-resource-packs-already-imported.png`
- `docs/reports/platform-reconstruction/cross-verse-resource-packs-mobile.png`

---

## 5. Architecture Implemented

```
Official static Resource Pack registry (backend code)
        │  list / preview (compatibility + placement resolution + warnings)
        ▼
Import into target Verse (manager-only, mode = default | library_only)
        │  open verse_resource_import_runs row (pending)
        ▼
verseResourceService.createResource  → local verse_resources rows (+ provenance metadata)
verseResourceService.attachResource  → local verse_resource_links rows (resolved scopes)
        │  complete import run (summary) | fail+compensate (rolled_back / failed)
        ▼
Imported resources behave like normal local resources
```

Critical rules honored (parking2 §2):
- No runtime cross-Verse resource references — every created row's `verse_id` is the target Verse.
- No source Verse ownership / permission dependency — pack source is static code, not a Verse.
- No live sync — imported rows are independent; later registry edits never mutate them.
- The Resource Core security boundary is untouched — all writes go through the certified service, which re-runs its own manager check, cross-verse fence, schema validation, and cadence-ownership gate.

---

## 6. Pack Registry

`resourcePackRegistry.js` defines four official packs, each validated at module load (a malformed pack throws — asserted by the contract):

| Slug | Recipe / Archetype | Items | Placement intents |
| --- | --- | --- | --- |
| `verse-starter-kit` | generic (`*` / `*`) | welcome note, community guidelines, owner checklist | `verse.library` |
| `open-hours-host-kit` | `hybrid_club` / `open_hours` | host agenda, session norms, prompt bank (link), reflection template | `verse.library`, `open_hours.main`, `open_hours.active_cadence` |
| `hearth-room-starter-kit` | `hybrid_club` / `hearth` | room welcome note, host references (link), warmth guide | `verse.library`, `hearth.main` |
| `channel-hub-starter-kit` | `channel_hub` | channel norms, announcement template, resource guide (link) | `verse.library`, `channel.default` |

Validation (`resourcePackSchemas.js`): item keys unique within a pack; only `link`/`text` item types accepted (`file`/`image`/`pdf` rejected); visibility ∈ `owner_only`/`members`/`public` (Resource Core vocabulary); placements must be recognized intents; `link` requires a `url`; `text` requires a non-empty `body`; slug kebab-case; version semver. No marketplace/owner/ratings/billing fields exist.

---

## 7. Import Run Table

`scripts/sql/2026-06-23_verse_resource_import_runs.sql` adds `verse_resource_import_runs`:

- Columns: `id uuid`, `target_verse_id bigint`, `source_type` (CHECK `'official_resource_pack'`), `source_pack_slug`, `source_pack_version`, `status` (CHECK `pending|completed|failed|rolled_back`), `imported_by_user_id bigint`, `summary jsonb`, `error jsonb`, `created_at`, `completed_at`.
- **Idempotency** — partial unique index `verse_resource_import_runs_completed_uq (target_verse_id, source_type, source_pack_slug, source_pack_version) WHERE status = 'completed'`. Failed/pending/rolled_back runs are not counted, so a failed import retries freely.
- History index `(target_verse_id, created_at DESC)`.
- FK decision: the Resource Core R1 migration does **not** FK `verse_resources.verse_id → verses`, so this migration matches that precedent and leaves `target_verse_id` un-FK'd (service enforces verse scoping). Documented as a deliberate no-op rather than inventing a new FK style.
- Idempotent (`CREATE TABLE/INDEX IF NOT EXISTS`), degrades gracefully when absent (model returns honest "absent", service returns 503 `IMPORT_RUNS_TABLE_ABSENT`, never a 500). **Not yet applied to prod** — requires operator authorization.

---

## 8. Backend Routes

Mounted under `/verses` (in `verseController.js`, alongside `verseResourceRoutes`; distinct prefixes, no collision):

- `GET  /verses/:id/resource-packs` — official packs for this Verse with `compatible`, `compatibilityReason`, `alreadyImported`, `itemCount`.
- `GET  /verses/:id/resource-packs/:packSlug/preview?mode=&version=` — resolved/unresolved placements per item, aggregated warnings, duplicate state, `canImport`, `blockedReason`.
- `POST /verses/:id/resource-packs/:packSlug/import` — body `{ version?, mode? }`; creates local resources + links, returns `importRun`, `createdResources`, `createdLinks`, `warnings`, `summary`.
- `GET  /verses/:id/resource-imports` — import history (Command Panel).

All four are verse-scoped, authenticated, and **manager-only** (owner/cohost/co_host/mod/moderator/admin) — non-managers get `403 FORBIDDEN` from the service before any pack work.

---

## 9. Import Lifecycle

1. Load context (verse row, membership, recipe identity) → manager check.
2. Validate request (`mode` default|library_only, optional semver `version`).
3. Resolve pack by slug (+version) → `UNKNOWN_PACK` / `PACK_VERSION_MISMATCH` / `PACK_INACTIVE`.
4. Compatibility: incompatible + `default` → `422 PACK_INCOMPATIBLE`; incompatible + `library_only` → allowed (forced library).
5. Duplicate gate: a completed run for this Verse+slug+version → return `alreadyImported` (no writes).
6. Build placement context (read active cadence / channels only if the pack references those intents).
7. Open import run (`pending`) — so a crash leaves an auditable row.
8. Per item: resolve placements → create local resource (provenance stamped) → attach each resolved scope (cadence scope routes through the ownership-validating adapter).
9. Complete run with summary (`resourceCount`, `linkCount`, `itemKeys`, `resourceIds`, `linkIds`, `warnings`).
10. On any failure: compensating cleanup (detach created links, soft-delete created resources), mark run `rolled_back` (clean) or `failed` (residue) with inserted ids recorded in `error`, return sanitized `502 IMPORT_FAILED` — no partial resources kept.

---

## 10. Placement Resolution

`resourcePackPlacementResolver.js` (pure) maps intents → scopes against a pre-resolved context:

| Intent | Resolves to | Resolves when |
| --- | --- | --- |
| `verse.library` | `verse` / `null` | always |
| `open_hours.main` | `open_hours` / `main` | recipe = `open_hours` |
| `open_hours.active_cadence` | `open_hours_cadence` / `<activeCadenceId>` | recipe = `open_hours` AND an active cadence exists |
| `hearth.main` | `hearth` / `main` | recipe = `hearth` |
| `channel.default` | `channel` / `<first live channel id>` | a live Channel Hub channel exists |
| `channel.named:<slug>` | `channel` / `<matched channel id>` | a channel matches the slug/name |

Fallbacks: every unresolved intent returns a human warning (never silently dropped). In `default` mode, an item with no resolvable placement still falls back to `verse.library` so it remains editable/visible. In `library_only` mode, every item collapses to `verse.library` and each declared recipe placement is reported as an explicit "skipped (library-only import)" warning.

---

## 11. Command Panel UX

The Resource Library remains the single control room (no separate Pack Library). `commandPanelResourcesSection.jsx` adds an **"Import starter pack"** createbar button (manager-only, alongside Link/Text/File) plus a `resources:import-pack` command (mod-gated). It opens `commandPanelResourcePacksPanel.jsx`, which:

- Lists compatible/incompatible/already-imported packs (`itemCount`, compatibility chip).
- Previews a pack: title, version, item count, author, description, tags; an **import-mode selector** (Default / Library only) with copy; an incompatibility banner (offering Library-only); an already-imported banner; an aggregated "Some placements won't apply" warning; and per-item cards showing type, visibility, description, resolved placement badges (green) and skipped-placement badges (amber).
- Imports → success state ("Imported N resources and M placements"), refreshes the pack list + preview, and calls back into the section to refresh the resource library so imported resources appear immediately as normal resources.

Verified visually on desktop + mobile (see §16).

---

## 12. Provenance

Every imported resource carries provenance under `metadata.provenance` (item-authored metadata such as `tags` is preserved alongside; text items also keep `metadata.body`, and the item's editorial blurb is kept as `metadata.summary`):

```json
{
  "provenance": {
    "source_type": "resource_pack",
    "source_pack_slug": "open-hours-host-kit",
    "source_pack_version": "1.0.0",
    "source_pack_item_key": "host-agenda",
    "import_run_id": "<uuid>",
    "imported_at": "2026-06-23T…Z",
    "imported_by_user_id": 123
  }
}
```

Provenance survives normal edits (the update flow only patches title/description/visibility/metadata when explicitly supplied; it never clears the provenance key on a title/description/visibility edit). The import run also records the full provenance picture (slug/version/status/summary/error) for audit. User-visible provenance copy in the Command Panel is deferred as low-risk polish (preview already shows the source pack; resource cards do not yet print "Imported from …").

---

## 13. Permissions / Security

- Manager-only (owner/cohost/co_host/mod/moderator/admin) list/preview/import/history — same role logic as Resource Core (`canManageResource`). Members/visitors get `403 FORBIDDEN`; the createbar button + panel are hidden behind the section's `canCreate` gate; the palette command is mod-gated and rendered disabled for members.
- Imported resources: `verse_id = target Verse`, `created_by_user_id = importing manager`, `created_by_subaccount_id = importing manager's target-Verse subaccount` (taken from the membership by the reused create path). No source ownership is retained (pack source is static code).
- No cross-Verse runtime references; no source-Verse permission dependency; no live sharing. The cross-verse fence and cadence-ownership gate in the reused service remain authoritative.

---

## 14. Moderation / Reporting

Imported resources use the existing Resource Core moderation flow unchanged: the report `target_type` is `resource` (the resource id rides in `message_id`); placement context travels in `context`; `resource_link` is never a target. Removal/restore via `moderateResource` flips `moderation_status` and the resource disappears from / reappears on shelves and the library. No new moderation target was added; pack previews are official/static and need no pack-level report flow in XR-R1 (the contract asserts an imported resource validates as a `resource` report target and removes/restores normally).

---

## 15. Tests Run

Backend (`node backend-logic/tests/<file>.mjs`):
- `resourcePacksContract.mjs` — **37/37 passed** (registry/schema validation, compatibility, list manager-only, preview placement resolution + warnings for unresolved cadence/channel, manager import, member forbidden, unknown pack, duplicate blocked, failed-run retry, local rows, provenance, correct scopes, generic import, library_only, normal list/shelf/remove-restore/report, import history).
- `verseResourcesContract.mjs` — **116/116 passed** (no regression).
- `hybridClubResourceAdaptersContract.mjs` — **27/27 passed** (no regression).
- `verseResourceModerationContract.mjs` — **23 passed** (no regression).

Frontend (`node rora-frontend/src/commands/__tests__/<file>.mjs`):
- `resourcePacks.contract.mjs` — **25 passed** (route paths, import/preview payloads + query, normalization, mode copy, placement labels, 503/403/incompatible error mapping, manager-only command affordance + visitor exclusion).
- `verseResources.contract.mjs` — **34 passed** (no regression).

Build: `npx vite build` — **passed** (2064 modules transformed, no errors). Lint on all new/modified frontend files — **clean**.

Visual: `npx playwright test resource-packs-command-panel` — **5/5 passed**.

---

## 16. Visual Proof

`tests/visual/resource-packs-command-panel.spec.ts` (route-mocked, mirrors the certified channel-hub harness) generated, under `docs/reports/platform-reconstruction/`:

- `cross-verse-resource-packs-import-affordance.png` — Resource Library with the "Import starter pack" createbar button.
- `cross-verse-resource-packs-list.png` — pack list with compatible / incompatible / already-imported states.
- `cross-verse-resource-packs-preview.png` — Channel Hub Starter Kit preview: mode selector, "Some placements won't apply" warning, item cards with green VERSE LIBRARY / CHANNEL placement badges.
- `cross-verse-resource-packs-already-imported.png` — already-imported preview with the import button disabled.
- `cross-verse-resource-packs-mobile.png` — mobile preview layout.

---

## 17. Live / E2E Verification

Not run. The optional `scripts/probes/resourcePacksLiveProof.mjs` is gated on (a) operator authorization and (b) applying `2026-06-23_verse_resource_import_runs.sql` to the live DB. The in-memory contract proves the same lifecycle network-free (create/import → rows in `verse_resources` + `verse_resource_links`, import run completed, duplicate blocked, member visibility, report, remove/restore). A live multi-member E2E remains the right gate before declaring this prod-certified (consistent with the project's "GREEN contract ≠ real-DB working" lesson); recommended as the immediate follow-up once the migration is applied.

---

## 18. Deferred / Not Implemented

By design (XR-R1 scope locks, parking2 §0):
- File/image/pdf pack items + storage copy/import (XR-R2).
- Verse-creation integration (post-create Command Panel import only).
- User-authored packs, community marketplace, ratings/installs/analytics.
- DB-backed source pack tables (`resource_packs`, `resource_pack_items`, …).
- Live shared cross-Verse resource references / source mutation after import.
- Pack upgrade/sync/version migration; force-reimport UI.
- Pack-level moderation queues; public/community pack publishing.
- Semantic/global search; Verse Studio resource manager; billing/licensing/entitlements.
- Live production E2E probe (gated; see §17).
- User-visible "Imported from …" provenance label on resource cards (low-risk polish; preview already shows the source pack).

---

## 19. Risks / Caveats

- **Migration not yet applied to prod.** Until `2026-06-23_verse_resource_import_runs.sql` is applied, import returns `503 IMPORT_RUNS_TABLE_ABSENT` (honest, never a 500). Apply with operator authorization, then `NOTIFY pgrst, 'reload schema'`.
- **No DB transaction across rows/links.** Failure handling is compensating cleanup (detach links + soft-delete resources) with inserted ids recorded in the failed run for admin cleanup — acceptable for link/text MVP per the brief; a soft-deleted resource leaves a tombstone row (not world-visible). File-backed packs (XR-R2) will need stricter storage-aware rollback.
- **`channel.default` picks the first active channel** (by `sort_index`, then `created_at`). If a Verse wants a specific channel, `channel.named:<slug>` is supported; unresolved channel placements warn rather than guess.
- **Recipe identity** is resolved from the active recipe instance, falling back to the verse's compiled manifest. A Verse with neither resolves to a generic (recipe-less) context — recipe packs are then correctly marked incompatible.

---

## 20. Final Recommendation

XR-R1 is GREEN and safe to ship behind the migration. Recommended next steps, in order:
1. Apply the import-run migration to prod (operator-authorized) and run the live E2E probe for a real-DB certification (zero-residue), closing the "contract ≠ prod" gap.
2. Then **XR-R2 (file-backed official packs)** — the highest-value next layer, but its own phase (storage copy semantics, bucket-by-visibility, checksum + cleanup, live storage E2E). Do not begin it in this phase.
3. **XR-R3 (optional Verse-creation pack selector)** only after XR-R1 is live-stable, keeping import a retryable post-create operation.

Resource-system work can **pause for MVP** after XR-R1's live certification: the local Resource Core is complete + certified, and the cross-Verse import layer now seeds new Verses with official starter content as normal local resources. The remaining resource work (files, creation integration, community packs) is additive and independently phaseable.
