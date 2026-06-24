# Cross-Verse Resource Packs — XR-R2 File-Backed Official Packs + Live Certification

Phase: **XR-R2** — File-backed official Resource Packs (link/text/file/image/pdf) + the
previously-skipped XR-R1 live E2E.
Date: 2026-06-23
Depends on: XR-R1 (official link/text pack imports), HC-R2 (Hybrid Club resource adapters, GREEN).

---

## 1. Verdict

**GREEN.**

All five Resource Core data types (`link`, `text`, `file`, `image`, `pdf`) are now supported
in official Resource Packs. File/image/pdf items import as normal local target-Verse resources
through the certified Resource Core upload path, open through `getResourceAccess` signed URLs,
honor visibility, stamp provenance, block duplicates, and clean up copied storage bytes on
rollback. The combined XR-R1 + XR-R2 live production E2E passed **24/24 with zero DB residue and
zero storage residue**. No new bucket and no new SQL migration were required.

---

## 2. Executive Summary

XR-R1 shipped official static packs with link/text items that import into a target Verse as
local `verse_resources` rows + `verse_resource_links`. XR-R2 widens the pack item vocabulary to
the full Resource Core type set by adding **file/image/pdf items backed by repo-local official
assets**. At import time the asset bytes are read from the backend repo and handed to the
already-certified `verseResourceService.createResource` upload path, which owns bucket selection
(visibility-driven), storage metadata, the DB content CHECK, and the row write. The pack layer
adds only: the asset descriptor schema, the safe repo-asset reader, file-backed provenance, and
storage-object tracking so a failed import can delete the copied bytes.

The import layer remains **copy/import only** — no live cross-Verse references, no source-Verse
dependency, no parallel storage model.

---

## 3. Context Re-Gathered / Preflight Decisions

A read-only production introspection (`pg` over `DATABASE_URL`) was run before any code change.

- **XR-R1 import-run migration confirmed LIVE in prod.** `verse_resource_import_runs` exists with
  all 11 columns and correct types; all four CHECK constraints present
  (`source_type ∈ {official_resource_pack}`, `status ∈ {pending,completed,failed,rolled_back}`,
  non-empty slug, non-empty version); the partial completed-unique index
  `verse_resource_import_runs_completed_uq` and the history index
  `verse_resource_import_runs_target_idx` both present; 0 rows. **No re-apply needed.**
- **`verse_resources` is already file-ready.** `resource_type` CHECK permits
  `link|text|file|image|pdf`; the content CHECK already requires `storage_object_key` for
  file/image/pdf; `storage_access_mode` exists (NOT NULL, default `public`); and all storage
  columns (`storage_bucket/object_key/public_url`, `mime_type`, `size_bytes`,
  `original_filename`, `checksum`, `metadata`) are present. **No new migration required for
  XR-R2.**
- **Storage strategy chosen: reuse Resource Core.** Manual file uploads create storage rows via
  `uploadResourceObject` (Buffer upload supported) → bucket per access mode; private files live
  in `rora-resource-private` with no public URL and open through a signed URL minted by
  `getResourceAccess` after `canViewResource`; public files live in `rora-media`. Delete cleanup
  uses `deleteResourceObject`. The pack import path reuses all of this verbatim.
- **Asset source strategy: repo-local assets** (parking2 §2.4 preferred). Official bytes are
  committed under `resourcePacks/assets/<packSlug>/<version>/<filename>` and read at import time.
  No new bucket, no cross-Verse source object, easy code review.
- **Bucket availability:** existing `rora-resource-private` (private) and `rora-media` (public)
  are live and certified (R6 + HC-R2). **No new bucket required.**
- **Public file-backed imports:** supported by the shared upload path and contract-tested.
  Official packs ship only `members`/`owner_only` file items (private signed access) for safety;
  no official pack ships a public file item this phase (documented, not a gap).

---

## 4. Files Changed

**Created (backend):**
- `backend-logic/verseArch/resourcePacks/resourcePackAssetService.js` — safe repo-asset reader.
- `backend-logic/verseArch/resourcePacks/assets/generic/1.0.0/owner-onboarding-checklist.md`
- `backend-logic/verseArch/resourcePacks/assets/open-hours-host-kit/1.0.0/session-packet.pdf`
- `backend-logic/verseArch/resourcePacks/assets/hearth-room-starter-kit/1.0.0/warmth-card.png`
- `backend-logic/verseArch/resourcePacks/assets/channel-hub-starter-kit/1.0.0/announcement-kit.md`
- `backend-logic/tests/resourcePackFileBackedContract.mjs` — new file-backed backend contract.
- `scripts/probes/resourcePacksFileBackedLiveProof.mjs` — combined XR-R1 + XR-R2 live E2E probe.

**Modified (backend):**
- `backend-logic/verseArch/resourcePacks/resourcePackSchemas.js` — full type set + asset schema.
- `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js` — file/image/pdf items added.
- `backend-logic/verseArch/resourcePacks/resourcePackService.js` — file import/preview/rollback.
- `backend-logic/tests/resourcePacksContract.mjs` — counts updated + file-backed schema cases.

**Modified (frontend):**
- `rora-frontend/src/api/resourcePacksCore.js` — assetPreview/fileBackedCount normalizers, `formatAssetSize`.
- `rora-frontend/src/api/resourcePacks.js` — re-export the new helpers.
- `rora-frontend/src/blocks/features/commandPanelResourcePacksPanel.jsx` — file-backed preview + persistent success summary.
- `rora-frontend/src/verse-channel-hub.css` — asset metadata row styles.
- `rora-frontend/src/commands/__tests__/resourcePacks.contract.mjs` — file-backed assertions.
- `rora-frontend/tests/visual/resource-packs-command-panel.spec.ts` — file-backed preview/import test + fixtures.

**No SQL migration created or applied** (prod schema already supports everything).

---

## 5. Architecture Implemented

```
official pack item (file/image/pdf)
   └─ asset descriptor { source:"repo", path, filename, mimeType }
         │  (resourcePackSchemas validates shape; pure)
         ▼
resourcePackAssetService.readPackAsset(item)        ← reads repo bytes, re-checks
   └─ { file:{ buffer, mimetype, size, originalname }, checksumSha256 }   mime/size/path safety
         │
         ▼
resourcePackService.importResourcePack
   └─ verseResourceService.createResource(ctx, payload, file, db)   ← CERTIFIED Resource Core path
         └─ uploadResourceObject (bucket per visibility) → row write → content CHECK
   └─ tracks { bucket, objectKey } for rollback
   └─ attachResource(...) for each resolved placement scope
```

File-backed items share the XR-R1 placement resolver, compatibility policy, duplicate gate,
import-run ledger, and provenance. The only file-specific additions are the asset read and the
storage-object tracking/cleanup. **No live cross-Verse references; every row is target-local.**

---

## 6. Pack Registry Changes

One file-backed item added to each of the four official packs (assets are tiny + deterministic):

| Pack | Item key | Type | Visibility | Asset | Placements |
|---|---|---|---|---|---|
| `verse-starter-kit` | `owner-onboarding-checklist-file` | file | owner_only | `owner-onboarding-checklist.md` (805 B) | verse.library |
| `open-hours-host-kit` | `session-packet` | pdf | members | `session-packet.pdf` (667 B) | verse.library, open_hours.main |
| `hearth-room-starter-kit` | `warmth-card` | image | members | `warmth-card.png` (115 B) | verse.library, hearth.main |
| `channel-hub-starter-kit` | `announcement-kit-file` | file | members | `announcement-kit.md` (738 B) | verse.library, channel.default |

Item counts are now generic=4, open-hours=5, hearth=4, channel-hub=4. All link/text items are
unchanged.

---

## 7. Pack Item Schema Changes

`PACK_ITEM_TYPES` now mirrors the full Resource Core set (`link|text|file|image|pdf`). A new
`assetSchema` (`source` ∈ {`repo`}, `path`, `filename`, `mimeType`, optional `sizeBytes`,
optional `checksumSha256`) is required for file-backed items. The item `superRefine` enforces:

- file/image/pdf **require** an asset; link/text **must not** carry one (mismatched shape rejected).
- `asset.path` must be a safe relative path — **rejects** absolute paths, Windows drives, URLs,
  and `..` traversal.
- `asset.filename` must be a single safe segment.
- `asset.mimeType` must be allowed for the declared type (via the Resource Core type registry) —
  e.g. pdf→`application/pdf`, image→safe image set (SVG rejected), file→safe generic set.
- declared `asset.sizeBytes` may not exceed the Resource Core ceiling (12 MB).

The schema stays PURE (zod/string only); real bytes are read/validated by the asset service.

---

## 8. Asset Source Strategy

**Repo-local official assets.** `ASSET_BASE_DIR = resourcePacks/assets`; each item's `asset.path`
is resolved inside that directory (absolute/`..`/URL rejected, defense-in-depth over the schema).
`readPackAsset` reads the Buffer, recomputes the SHA-256, re-validates mime against the type
registry, re-checks the size ceiling, and (if a checksum is declared) verifies it. The on-disk
absolute path is **never** returned to any response-shaping caller; `describeAsset` exposes only
`{ filename, mimeType, sizeBytes, exists, warning }`.

Rationale: no new bucket, no cross-Verse source storage, no vanishing source object, trivially
reviewable official bytes, works in the deployed backend runtime (assets ship with the code).

---

## 9. Storage Import Behavior

The pack import calls `createResource(ctx, payload, file, db)`; Resource Core derives storage:

- **members / owner_only →** `rora-resource-private`, `storage_access_mode = private`, no public
  URL; opens through a signed URL minted by `getResourceAccess` after `canViewResource`.
- **public →** `rora-media`, `storage_access_mode = public`, permanent public URL (shared path;
  not used by any official pack item this phase).

Object key uses Resource Core's standard convention (`verse/<verseId>/resources/<ts>-<uuid><ext>`)
rather than a parallel pack-specific path — the import-run linkage is preserved via
`metadata.provenance.import_run_id` and the run `summary`. Returned/stored storage metadata
(`storage_bucket`, `storage_object_key`, `storage_access_mode`, `mime_type`, `size_bytes`,
`original_filename`) exactly matches manual uploads. Private files never expose a public URL; no
signed URL is ever persisted on the row.

---

## 10. Import Lifecycle

```
create import run (pending)
for each item:
  link/text → existing inline-content behavior
  file/image/pdf:
    readPackAsset(item)               → fail run cleanly if asset missing/invalid
    createResource(..., file)         → local file row (+ uploaded bytes)
    track { bucket, objectKey }
  attach each resolved placement scope (verse.library always; recipe scopes when resolvable)
complete run (summary: resourceCount, linkCount, fileBackedCount, storageObjectCount, warnings)
```

Duplicate: one completed import per (Verse + slug + version); a repeat returns `alreadyImported`
**without re-copying any file**. A prior failed/rolled_back run never blocks a retry.

---

## 11. Rollback / Cleanup

On any mid-import failure the run compensates in order: **detach created links → soft-delete
created resource rows → delete COPIED STORAGE BYTES** (`deleteResourceObject`, since a row
soft-delete never removes bytes). The run is marked `rolled_back` when everything (including
bytes) was removed, else `failed`; the `error` JSON records the inserted resource ids, link ids,
and `insertedStorageObjects`. A missing source asset fails the run before any partial resource is
kept. Proven by `resourcePackFileBackedContract.mjs` (`[rollback]` cases force a mid-import
failure after a file upload and assert the copied object is deleted and no partial rows remain).

---

## 12. Command Panel UX

The pack preview now renders file-backed items with a dedicated icon (file/image/pdf), a
`FILE/IMAGE/PDF` type label, and an asset metadata row (`filename · mimeType · size`). A missing
source asset shows an inline warning chip and blocks import (`canImport=false`,
`blockedReason`). The import success summary persists and counts files, e.g.
*"Imported 4 resources and 2 placements (1 file)."* Storage paths/keys are never shown. The
ordering fix (set the success summary **after** the post-import preview reload) makes the summary
actually visible — previously the preview reload reset it instantly.

---

## 13. Provenance

Imported file resources carry, in `verse_resources.metadata`:

```json
{
  "provenance": {
    "source_type": "resource_pack",
    "source_pack_slug": "open-hours-host-kit",
    "source_pack_version": "1.0.0",
    "source_pack_item_key": "session-packet",
    "source_asset_type": "repo_asset",
    "import_run_id": "<uuid>",
    "imported_at": "<iso>",
    "imported_by_user_id": <id>
  },
  "asset": { "filename": "session-packet.pdf", "mimeType": "application/pdf", "sizeBytes": 667, "checksumSha256": "<hex>" }
}
```

No filesystem path, no bucket/object key, and no signed URL are ever placed in provenance.

---

## 14. Permissions / Security

Manager-only (owner/cohost/mod/admin) list/preview/import — members get `FORBIDDEN` (verified
live). Imported rows are target-Verse-local; visibility is honored (owner_only hidden from
members, verified live with access denied); private/member files open only through
`getResourceAccess`; no source asset path, raw bucket/object key, or signed URL is returned to the
frontend; no source storage object is shared across Verses. Asset path resolution is fenced inside
the assets directory (traversal/absolute/URL rejected at both schema and service layers).

---

## 15. Moderation / Reporting

Imported file-backed resources are normal Resource Core rows: they validate as
`target_type = "resource"` report targets and remove/restore through the existing moderation path
(removed hides them from members; clean restores them). Verified live (steps 20–22) and in
contract.

---

## 16. Tests Run

**Backend contracts (all pass):**

| Test | Result |
|---|---|
| `resourcePacksContract.mjs` (XR-R1, updated) | 41/41 |
| `resourcePackFileBackedContract.mjs` (XR-R2, new) | 32/32 |
| `verseResourcesContract.mjs` | 116/116 |
| `verseResourcePrivateStorageContract.mjs` | 27/27 |
| `verseResourceModerationContract.mjs` | 23/23 |
| `hybridClubResourceAdaptersContract.mjs` | 27/27 |
| `verseChannelResourceCleanup.contract.mjs` | 12/12 |

**Frontend contracts (all pass):**

| Test | Result |
|---|---|
| `resourcePacks.contract.mjs` (updated) | 31 passed |
| `verseResources.contract.mjs` | 34 passed |
| `channelResources.contract.mjs` | 15 passed |
| `verseResourceReporting.contract.mjs` | 29 passed |
| `commandRegistry.contract.mjs` | 153 passed |

**Build:** `npm --prefix rora-frontend run build` → ✓ built (pre-existing chunk-size warning only).

---

## 17. Visual Proof

`tests/visual/resource-packs-command-panel.spec.ts` — **6/6 passed**, capturing:
`cross-verse-resource-packs-import-affordance.png`, `-list.png`, `-preview.png`,
`-already-imported.png`, `-mobile.png`, and the two new XR-R2 shots
`cross-verse-resource-packs-file-backed-preview.png` (asset metadata row) and
`cross-verse-resource-packs-file-backed-import.png` (import success counting files).

The three Resource Core runtime visual specs (`verse-resources-open-hours/hearth/channel-hub`)
currently fail to **collect** in this checkout with a pre-existing Playwright `_currentSuite`
loader error — it reproduces on the committed `verse-resources-channel-hub.spec.ts`, which XR-R2
never modified, so it is unrelated to this phase. The runtime shelf behavior those specs cover
(imported file material appearing on the open_hours/main and hearth/main shelves) is instead
certified by the live E2E (steps 15–16).

---

## 18. Live E2E Verification

**Probe:** `scripts/probes/resourcePacksFileBackedLiveProof.mjs` (marker `[xr-r2-file-packs]`),
run against LIVE production tables + the `rora-resource-private` bucket, on two isolated throwaway
hybrid_club verses (Open Hours #168, Hearth #169) owned by the operator's accounts (owner 28 /
member 50).

**Result: `LIVE_PROOF=PASS`, 24/24 checks**, covering parking2 §15.1:

- import-run ledger readable; manager lists packs; member cannot import (FORBIDDEN).
- preview of generic + Open Hours packs surfaces file/pdf asset metadata + `fileBackedCount`.
- import generic pack (text + **owner_only FILE**, stored private); import Open Hours pack
  (**PDF**, private, no public URL); import Hearth pack (**IMAGE**, `image/png`).
- imported rows + links are LOCAL (9 rows / 15 links on the OH verse); provenance stamped on the
  PDF; duplicate completed import blocked.
- `channel.default` unresolved warning proven via preview; `library_only` import of a file-backed
  pack works.
- Open Hours PDF appears on the **open_hours/main** shelf for the member; Hearth image appears on
  the **hearth/main** shelf for the member.
- private PDF opens through a **signed URL** (member, `mode:private`); **owner_only file hidden**
  from member (and access denied), visible to owner.
- imported PDF reports as `target_type=resource`; **remove** hides it → **restore** shows it.
- **Teardown:** 4 copied private objects deleted; `db residue: {all 0}`; independent storage
  residue check: **0 objects still present**.

```
PASS  ZERO DB RESIDUE after teardown
PASS  ZERO STORAGE RESIDUE after teardown
PASS=24 FAIL=0
LIVE_PROOF=PASS
```

The failure-path **storage rollback** is proven in `resourcePackFileBackedContract.mjs` (forced
mid-import failure deletes the copied object); it is deliberately **not** run live to avoid
intentionally corrupting a production import.

---

## 19. Deferred / Not Implemented

Out of scope for this phase (unchanged): user-authored packs, community marketplace, live shared
resources, existing Verse resource export/import, pack sync/upgrades, force-reimport UI, Verse
creation integration, Verse Studio resource manager, semantic/global search, analytics
dashboards, pack ratings/reviews, billing/licensing, pack-level moderation queues. Public
file-backed **official pack items** are deferred (the code path is supported + contract-tested;
no official pack ships a public file this phase).

---

## 20. Risks / Caveats

- Object key uses the standard Resource Core path (not an import-run-prefixed path) — a deliberate
  choice to avoid a parallel storage model; run linkage lives in provenance + run summary.
- Three pre-existing Resource Core runtime visual specs can't collect in this checkout (Playwright
  loader error unrelated to XR-R2); runtime shelf behavior is covered by the live E2E instead.
- Official assets are tiny fixtures (a real PDF, a real PNG, two markdown files); they are boring,
  contain no personal data, and use no proprietary/copyrighted media or SVG.

---

## 21. Final Recommendation

**Resource-system work can stop for MVP.** The Resource Core (R0–R6), the Hybrid Club adapters
(HC-R2), and Cross-Verse Resource Packs (XR-R1 + XR-R2) are all certified GREEN against live
production, with zero-residue live E2Es at each layer. Official packs now seed every supported
data type — link, text, file, image, and pdf — into a target Verse as normal, moderatable,
permission-gated local resources. The remaining items (user-authored packs, marketplace, Verse
creation integration) are explicitly post-MVP and out of scope.
