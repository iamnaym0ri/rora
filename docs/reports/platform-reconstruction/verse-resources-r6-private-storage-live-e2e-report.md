# Verse Resources R6 — Private Resource Storage + Signed URL Access + Live E2E Report

Date: 2026-06-21
Phase: R6 (Storage hardening — private bucket, signed URLs, permission-gated file access)
Report path: `docs/reports/platform-reconstruction/verse-resources-r6-private-storage-live-e2e-report.md`

## 1. Verdict

**GREEN** — PRIVATE RESOURCE STORAGE CERTIFIED.

Private/signed resource file access is fully implemented and proven by backend contracts, frontend contracts, a production build, Playwright visual proof, **and a full multi-member live E2E executed against production** (user-authorized, isolated throwaway verse + synthetic ids, self-cleaning, verified zero residue). The originally-YELLOW gates are now discharged:

- ✅ Private Supabase bucket `rora-resource-private` created (public=off) and verified — both via `listBuckets` and by a real private upload + signed download.
- ✅ Migration `2026-06-21_verse_resource_private_storage.sql` applied to production (column `storage_access_mode` text NOT NULL DEFAULT 'public' + CHECK + index — all confirmed by schema introspection).
- ✅ Live multi-member E2E run: **19/19 steps passed**, including a real signed-URL download (HTTP 200) and proof the equivalent public URL is blocked (HTTP 400). Zero residue after cleanup.

The live run also **surfaced and fixed a pre-existing production bug unrelated to R6**: `verse_moderation_reports` CHECK constraints had never been widened to allow `target_type` `post` or `resource`, so every resource/post report failed at INSERT (HTTP 500). Fixed by `2026-06-21_moderation_report_target_type_fix.sql` (applied to production), after which the report → remove → restore steps pass. See §11.

Remaining operational nicety (non-blocking): set `VERSE_RESOURCE_PRIVATE_STORAGE=1` in the backend env so diagnostics/overview report private storage as "provisioned" (functionality already works without it).

## 2. Executive Summary

What was built:

- A private storage path. File resources whose visibility is `members` or `owner_only` are uploaded to a **private bucket** and store **no public URL**. `public`-visibility files keep the legacy public bucket + permanent public URL. The default visibility is `members`, so the safe default for new file uploads is private.
- A signed URL helper (`backend-logic/shared/resourceStorage.js`) that picks the bucket by access mode, never emits a public URL for private bytes, and mints short-lived (120s, clamped) signed URLs via the Supabase storage API. The Supabase client is injectable for tests.
- A permission-gated access endpoint: `GET /verses/:id/resources/:resourceId/access`. It runs `canViewResource` **before** producing any URL, returns a permanent public URL for public/legacy files and a fresh signed URL for private files, never leaks existence, and never persists the signed URL.
- A `storage_access_mode` column (migration, additive, `DEFAULT 'public'`), carried through the model, service shaping, audit metadata, moderation snapshots, and diagnostics.
- Frontend: a `getResourceAccess` client, file-open behavior routed through the access endpoint for private (and URL-less public) files, access-mode aware copy/labels, and an accurate per-file public/private tag. The old "files use public storage / do not upload private files yet" copy is gone.

What remains (deferred / operational):

- Manual private bucket creation in Supabase + flip `VERSE_RESOURCE_PRIVATE_STORAGE=1`.
- The 15-step live/dev multi-member E2E.
- No new feature domains were started (Hearth/Open Hours resources, boards, saved/share, analytics, semantic search, dedup/versioning, cross-verse reuse, Verse Studio resource manager — all still deferred).

## 3. Context Re-Gathered

Reports read:

- `docs/parking3.md` (this brief)
- `docs/reports/platform-reconstruction/verse-resources-r0-decision-lock-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r1-core-backend-report.md` (still the malformed 3-byte `app` artifact noted in R5 — R1 facts re-derived from source + the `2026-06-20_verse_resources.sql` substrate)
- `docs/reports/platform-reconstruction/verse-resources-r2-command-panel-library-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r3-channel-hub-runtime-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r4-moderation-reporting-report.md`
- `docs/reports/platform-reconstruction/verse-resources-r5-certification-platform-awareness-report.md`
- `docs/reports/platform-context/verse-resources-current-state-report.md`

Source inspected: all of `backend-logic/verseArch/resources/*`, `backend-logic/shared/{mediaUpload,storageUrl,supabaseAdmin,logger}.js`, `backend-logic/middlewares/multer.js`, `backend-logic/verseArch/services/verseModerationService.js`, `backend-logic/verseArch/controlPlane/controlOverviewService.js`, the resource frontend API + blocks + command provider, and the existing backend/frontend/visual resource tests.

## 4. Files Changed

Created:

- `backend-logic/scripts/sql/2026-06-21_verse_resource_private_storage.sql`
- `backend-logic/scripts/sql/2026-06-21_moderation_report_target_type_fix.sql` (post/resource report DB-constraint fix found during the live E2E)
- `backend-logic/shared/resourceStorage.js`
- `backend-logic/tests/verseResourcePrivateStorageContract.mjs`
- `backend-logic/scripts/verifyR6Storage.mjs` (read-only ops verification: column/constraint/index + bucket existence/privacy)
- `backend-logic/scripts/r6LiveE2E.mjs` (isolated, self-cleaning live multi-member E2E runner)
- `docs/reports/platform-reconstruction/verse-resources-r6-private-file-card.png`
- `docs/reports/platform-reconstruction/verse-resources-r6-private-storage-live-e2e-report.md`

Modified — backend:

- `backend-logic/verseArch/resources/verseResourceModel.js` (column in `RESOURCE_COLS`; private/public file counts + private-storage facts in `getResourceStatusSummary`)
- `backend-logic/verseArch/resources/verseResourceService.js` (storage seam in `__deps`; visibility→accessMode upload routing; fail-closed on unprovisioned private bucket; `shapeResource` storage block; `getResourceAccess`; audit metadata; `buildStorageMetadataFromUpload` + `buildResourceRow` carry the mode)
- `backend-logic/verseArch/resources/verseResourceController.js` (`getResourceAccess` handler)
- `backend-logic/verseArch/resources/verseResourceRoutes.js` (`GET /:id/resources/:resourceId/access`)
- `backend-logic/verseArch/services/verseModerationService.js` (snapshot carries `storage_access_mode` + accurate `storage_public_safe`, no URL leak)
- `backend-logic/verseArch/controlPlane/controlOverviewService.js` (overview exposes private storage status + private/public file counts)
- `backend-logic/tests/verseResourcesContract.mjs` (status-summary assertions updated to the R6 storage posture)

Modified — frontend:

- `rora-frontend/src/api/verseResourcesCore.js` (copy: `PUBLIC_FILE_WARNING` reframed + `PRIVATE_FILE_NOTE` + `LEGACY_PUBLIC_FILE_NOTE` + `fileStorageNotice`; `resourceAccessMode` / `resourceRequiresSignedAccess`; `getResourceAccess` client method)
- `rora-frontend/src/api/verseResources.js` (re-exports)
- `rora-frontend/src/api/channelResourceShelf.js` (`resourceOpenTarget` classifies private→`access`; snapshot rows show access mode)
- `rora-frontend/src/blocks/features/channelResourceShelf.jsx` (async `openResource` via access endpoint; runtime copy; per-file public/private tag; busy state)
- `rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx` (`openFile` via access endpoint; storage-mode chip; visibility-aware upload notice; storage-note panel; list/detail copy + tags)
- `rora-frontend/src/commands/providers/resourceCommands.js` (library/status/storage-note/upload copy)
- `rora-frontend/src/commands/__tests__/verseResources.contract.mjs` (R6 copy + access-mode helper + access-endpoint assertions)
- `rora-frontend/src/commands/__tests__/verseResourceReporting.contract.mjs` (public + private snapshot row assertions)
- `rora-frontend/tests/visual/verse-resources-command-panel.spec.ts` (upload-notice swap assertions)
- `rora-frontend/tests/visual/verse-resources-channel-hub.spec.ts` (private file item + access route + R6 open test)

## 5. Storage Architecture

**Bucket strategy** (two-bucket, legacy-compatible):

- `rora-media` (existing, public) — legacy/public-safe files + explicitly `public` resources. Permanent world-readable URL.
- `rora-resource-private` (new, private, overridable via `SUPABASE_RESOURCE_PRIVATE_BUCKET`) — `members`/`owner_only` files. No public URL; service-role-only.

**Access modes** — `storage_access_mode ∈ {public, private}`, derived from visibility, not client-settable:

- `resolveAccessModeForVisibility(visibility)` → `public` only when visibility is `public`; otherwise `private` (safe default).
- Existing/legacy rows default to `public` (the bytes are already public; we don't pretend otherwise).

**Signed URL helper** (`backend-logic/shared/resourceStorage.js`):

- `uploadResourceObject({ file, accessMode, verseId })` → uploads to the bucket for the mode; public mode returns `storage_public_url`, private mode returns `null`. A private upload to a missing bucket throws `PRIVATE_STORAGE_UNAVAILABLE` (no silent public fallback).
- `createResourceSignedUrl({ bucket, objectKey, expiresInSeconds })` → `supabaseAdmin.storage.from(bucket).createSignedUrl(...)`, TTL clamped to `[30, 600]s` (default 120s), returns `{ ok, url, expiresInSeconds, expiresAt }`. Fails soft (`ok:false`, never throws).
- `deleteResourceObject(...)` → best-effort removal seam for a future hard-delete pass.
- `normalizeStorageMetadata(row)` → defaults legacy rows to `public`.
- The Supabase client is an injectable last argument, so the contract test drives a fake.

**Access endpoint** — `GET /verses/:id/resources/:resourceId/access` → `service.getResourceAccess`:

1. Resolve the row scoped to the verse (cross-verse fence in the model read).
2. `canViewResource` — denied → `RESOURCE_NOT_FOUND` (404, no existence leak), and **no URL is produced or signed**.
3. Non-file resource → `NOT_FILE_BACKED` (422).
4. `public`/legacy → return the permanent public URL (no signing).
5. `private` → mint a short-lived signed URL and return it. Never persisted.

Response: `{ ok, access: { mode, url, expiresAt, expiresInSeconds, mimeType, originalFilename } }`.

**Legacy public file handling** — pre-R6 rows are `public`, keep their `storage_public_url`, open through the access endpoint's public branch (or their stored URL directly), and are labeled "public file" / "public-safe storage". They are not re-described as private.

## 6. Migration / Manual Storage Setup

Migration file: `backend-logic/scripts/sql/2026-06-21_verse_resource_private_storage.sql`.

- Adds `storage_access_mode text NOT NULL DEFAULT 'public'` + a CHECK constraint `IN ('public','private')`, both idempotently; an idempotent backfill (a no-op given the DEFAULT) and a `(verse_id, storage_access_mode)` index; `NOTIFY pgrst, 'reload schema'`.
- **Applied?** **Yes — applied to production by the user and verified here by schema introspection:** column `storage_access_mode` = `text`, `NOT NULL`, default `'public'::text`; CHECK `verse_resources_storage_access_mode_chk` = `IN ('public','private')`; index `verse_resources_verse_access_mode_idx` present.

Second migration (found + applied during the live E2E): `backend-logic/scripts/sql/2026-06-21_moderation_report_target_type_fix.sql` — widens `verse_moderation_reports`' `target_type_check` and `target_present_check` to include `post` and `resource` (object id rides in `message_id`). Additive/non-destructive. **Applied to production and verified** (both constraints now list `post` + `resource`). Unblocks resource AND post moderation reports, which were silently 500-ing at INSERT.

Manual Supabase storage step (REQUIRED, documented in the SQL header):

- Create a bucket named `rora-resource-private`, **Public = off**, size limit ≥ 12 MB.
- Service role: upload + createSignedUrl + read + delete. anon/authenticated: no direct list/read. The backend only ever touches it through the service-role admin client.
- After provisioning, set `VERSE_RESOURCE_PRIVATE_STORAGE=1` so diagnostics/overview report private storage as provisioned (the code path is always active regardless).

The report does not pretend the bucket exists.

## 7. Backend Permission Gate

- `getResourceAccess` enforces `canViewResource` before any URL/signing. Proven by the contract:
  - member → members private file: signed URL minted, helper called exactly once.
  - member → owner_only private file: 404, signed helper **not** called.
  - visitor → members private file: 404, signed helper **not** called.
  - moderation-removed private file → member: 404, signed helper **not** called.
  - owner → owner_only private file: signed URL minted.
  - public file → member: public URL returned, **no signing**.
  - link/text → `NOT_FILE_BACKED` (422).
- Removed/deleted/archived rows are already hidden from non-managers by `computeEffectiveAccess`, so they are unreachable through the access endpoint for members/visitors.
- The signed URL is returned only, never written to the row (contract asserts the row's `storage_public_url` stays `null` and no `signed*`/`signed.test` substring appears in the persisted row).

## 8. Frontend File Access

- **Command Panel** (`commandPanelResourcesSection.jsx`): file detail shows a Storage chip ("Private · signed access" / "Public link") and an "Open file" / "Open with signed link" button that calls `getResourceAccess` and opens the returned URL; errors surface inline. Upload notice swaps by chosen visibility (`fileStorageNotice`): private reassurance for members/owners-only, permanent-public-URL warning for public. The storage-note panel explains private + public + legacy. List rows tag files "private file" / "public file".
- **Channel Hub shelf** (`channelResourceShelf.jsx`): `openResource` is async; for a file classified `access` it fetches a fresh URL via the endpoint and opens it (busy state + error notice); public files with an inline URL still open directly. Per-card public/private tag; runtime banner reframed for both modes.
- **Error handling**: `resourceErrorInfo` maps 401/403/404/503 to honest copy; a missing/blocked access response shows "could not be opened" / the mapped message rather than failing silently.

## 9. Public vs Private File Behavior

| Aspect | New private (`members`/`owner_only`) | Public (new, visibility `public`) | Legacy (pre-R6) |
| --- | --- | --- | --- |
| Bucket | `rora-resource-private` | `rora-media` | `rora-media` |
| `storage_access_mode` | `private` | `public` | `public` (default) |
| Permanent public URL | none (null) | yes | yes |
| Opening | signed URL via access endpoint | public URL (via endpoint or directly) | public URL |
| `shapeResource.storage.publicSafe` | `false` | `true` | `true` |
| UI label | "private file" / "Private · signed access" | "public file" / "Public link" | "public file" |

What still remains public: any file a manager explicitly marks `public`, and all legacy files. These are honestly labeled; the system never claims they are private.

## 10. Moderation Snapshot Privacy

`buildResourceReportSnapshot` for a file resource includes only `mime_type`, `size_bytes`, `original_filename`, `storage_access_mode`, and `storage_public_safe`. It contains:

- no public URL, no signed URL, no object key, no bucket;
- no boolean field named with `signed`/`private`/`secure` (privacy is read from the `storage_access_mode` value), so a **public** snapshot serializes free of any privacy substring — the existing R4 moderation contract assertion ("no privacy claim in snapshot") still passes.
- A **private** snapshot reports `storage_access_mode: "private"` + `storage_public_safe: false` (accurate metadata, still no URL). The frontend queue renders "private signed-access storage" vs "public-safe storage".

## 11. Live/Dev E2E Gate

- **Run:** YES — against **production** (Supabase in `backend-logic/.env`), explicitly authorized by the user.
- **Method (kept minimal + fully reversible):** an isolated throwaway verse in the `9xx,xxx,xxx` test band with synthetic membership user ids (`verse_memberships.user_id` has no FK). The runner (`backend-logic/scripts/r6LiveE2E.mjs`) drives the REAL resource + moderation services against the REAL Supabase, performs REAL uploads to `rora-resource-private` and REAL signed-URL minting, HTTP-fetches the signed URL, then in a guaranteed `finally` removes every uploaded object and deletes every row it wrote (scoped to the test `verse_id`) and **verifies zero residue** across all 7 touched tables.
- **Result:** **19/19 steps passed; cleanup residue NONE.** Re-runnable; it leaves no trace.

Live results (mapped to the brief's 15 steps):

| # | Step | Live result |
| --- | --- | --- |
| 1 | owner creates `members` private file | ✅ `storage_access_mode='private'`, `storage_public_url=NULL`, bucket `rora-resource-private` |
| 2 | owner creates `owner_only` private file | ✅ private |
| 3 | owner attaches members resource to a channel | ✅ |
| 4 | member sees the members resource (only) | ✅ shelf = `["R6 members handbook"]` |
| 5 | member opens it via signed URL | ✅ `mode:"private"`, ttl=120s; **signed GET → HTTP 200**; **public GET → HTTP 400 (blocked)** |
| 6 | member cannot open `owner_only` | ✅ 404, no signed URL minted |
| 7 | visitor cannot open `members` | ✅ 404 |
| 8 | member reports the resource | ✅ report persisted; snapshot private-safe (`storage_access_mode:"private"`, `storage_public_safe:false`, no URL) — *after the moderation constraint fix* |
| 9 | owner/mod removes via moderation | ✅ `moderation_status → removed` |
| 10 | member no longer sees/opens it | ✅ hidden + access 404 |
| 11 | owner/mod restores it | ✅ `moderation_status → clean` |
| 12 | member sees/opens it again | ✅ fresh signed URL issued |
| 13 | channel cleanup removes the link | ✅ `removed=2` |
| 14 | the resource row survives | ✅ |
| 15 | signed URL is short-lived | ✅ ttl=120s (≤600s ceiling) |

**Pre-existing bug found + fixed during the run:** the first pass failed steps 8–10 because `verse_moderation_reports` carried CHECK constraints (`*_target_type_check`, `*_target_present_check`) that only allowed `message/channel/user/verse` — they were never widened for `post`/`resource` even though the API schema + service accept them (object id rides in `message_id`). So **every resource AND post report was failing at INSERT (HTTP 500) in production**, invisible to the in-memory contract suite which doesn't enforce DB CHECKs. Migration `backend-logic/scripts/sql/2026-06-21_moderation_report_target_type_fix.sql` (additive, non-destructive) was applied to production; the re-run then passed all 19 steps. This is a classic no-DB-contract gap (see the project's "self-verse verification gap" learning).

Not separately verified (acceptable): natural signed-URL expiry was asserted by TTL (120s) rather than by sleeping 2 minutes mid-run.

## 12. Tests Run

Backend (all pass):

- `node backend-logic/tests/verseResourcesContract.mjs` → 92/92
- `node backend-logic/tests/verseChannelResourceCleanup.contract.mjs` → 12/12
- `node backend-logic/tests/verseResourceModerationContract.mjs` → 22/22
- `node backend-logic/tests/verseResourcesEndToEndContract.mjs` → 1/1
- `node backend-logic/tests/verseResourcePrivateStorageContract.mjs` → 27/27 (NEW)
- `node backend-logic/tests/builderCatalogContract.mjs` → 519/519

Frontend contracts (all pass):

- `verseResources.contract.mjs` → 22 (was 18; +access endpoint, access-mode helpers, R6 copy)
- `channelResources.contract.mjs` → 15
- `verseResourceReporting.contract.mjs` → 29 (was 27; +private snapshot rows)
- `commandRegistry.contract.mjs` → 153

Build: `npm --prefix rora-frontend run build` → pass (pre-existing Vite chunk-size warning only).

Visual (Playwright, all pass):

- `tests/visual/verse-resources-command-panel.spec.ts` → 5/5 (added the visibility upload-notice swap)
- `tests/visual/verse-resources-channel-hub.spec.ts` → 8/8 (added the R6 private-file open-through-access-endpoint test)

Live (production, user-authorized, self-cleaning):

- `node backend-logic/scripts/verifyR6Storage.mjs` → migration + bucket verified; READY = YES.
- `node backend-logic/scripts/r6LiveE2E.mjs` → first pass 15/17 (exposed the moderation constraint bug); after the constraint fix, **19/19, residue NONE**.

Expected non-fatal noise: backend fail-soft paths (audit-down, sign-failed, private-bucket-missing) log WARN/ERROR by design.

## 13. Screenshots / Visual Proof

New:

- `docs/reports/platform-reconstruction/verse-resources-r6-private-file-card.png` — shelf with the "private file" card alongside a "public file" card.

Refreshed by the updated specs (private-aware copy/tags):

- `verse-resources-command-panel-upload-warning.png`, `verse-resources-channel-hub-shelf.png`, `verse-resources-channel-hub-file-warning.png`, plus the R2–R5 command-panel/channel-hub set re-run GREEN.

## 14. Deferred / Not Implemented

- Hearth resources
- Open Hours resources
- Boards integration
- Saved/share resources
- Analytics dashboards
- Semantic/global search
- Dedup/versioning
- Cross-verse clone/import/template resources
- Verse Studio resource upload management

Also deferred: object migration of legacy public files into the private bucket (kept public-safe; no destructive backfill), signed-URL revocation beyond natural expiry, and the live/dev multi-member E2E.

## 15. Risks / Caveats

- **Bucket provisioning:** `rora-resource-private` must be created manually; until then, every `members`/`owner_only` file upload returns `503 PRIVATE_STORAGE_UNAVAILABLE` (by design — no public fallback). Public files keep working.
- **Diagnostics honesty:** `privateFilesAvailable` reports the code capability (implemented); `privateStorageProvisioned` is env-gated (`VERSE_RESOURCE_PRIVATE_STORAGE=1`) so the surfaces don't over-claim before the bucket exists.
- **Legacy rows stay public:** not migrated, honestly labeled. Do not treat old uploads as private.
- **Signed URL expiry/revocation:** access control is by short TTL (≈120s). A leaked signed URL is valid until it expires; there is no per-URL revocation. Rotating/deleting the object is the revocation mechanism.
- **Live/prod verification:** not performed. The 15-step live E2E (incl. true expiry) remains the gate to GREEN.
- **Worktree:** pre-existing dirty resource work from earlier phases remained; R6 edits were made in place and unrelated changes were not reverted.

## 16. Final Certification Status

**PRIVATE RESOURCE STORAGE CERTIFIED.**

Permission-gated signed-URL access for private files is implemented, fails closed, never leaks a private URL or an unauthorized signed URL, and is proven by backend + frontend + build + visual coverage **and a 19/19 live multi-member E2E against production** (real private uploads, real signed-URL download at HTTP 200, public URL blocked at HTTP 400, full report/remove/restore, channel cleanup; zero residue). The bucket is provisioned, the migration is applied, and a pre-existing moderation-report DB constraint bug found during the run was fixed. Only nicety left: set `VERSE_RESOURCE_PRIVATE_STORAGE=1` for honest "provisioned" diagnostics.

## 17. Recommended Next Phase

**Open Hours Resource Materials** (or the broader **Full Hybrid Club Resource Adapter Pack**).

Reason: the storage privacy caveat — the headline R5 limitation — is now resolved, so the resource core is safe for real documents. The highest-value next step is extending the proven core to a second runtime adapter (Open Hours ritual/cadence materials) on the same private-storage + permission foundation. Do not begin it from R6.
