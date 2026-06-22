# Verse Resources — R0 Decision Lock + Implementation Readiness Report

Date: 2026-06-20
Phase: R0 — Decision Lock (no implementation)
Report path: `docs/reports/platform-reconstruction/verse-resources-r0-decision-lock-report.md`
Predecessor: `docs/reports/platform-context/verse-resources-current-state-report.md`

No code was written. No migration was created. No schema was changed. No route or UI was added. No production write probe was run. This pass used checked-in repository evidence and prior reports only; it did not introspect production schema directly.

---

## 1. Verdict

**LOCKED.**

Every R0 decision required by the brief can be made safely from current repo truth. The repo still matches the assumptions in the Verse Resources current-state report: there is no generic resource core, storage is public-only with no signed/private path, moderation is `target_type`-driven and gated by an edge enum that does not yet include `resource`, and the Command Panel group registry is trivially extensible. None of the BLOCK conditions in §9 of the brief are present.

The one decision that carries real product weight — storage privacy — resolves cleanly to **public-safe files only in v1**, because no signed-URL capability exists anywhere in the backend. This is a deliberate scope cut, not a blocker.

---

## 2. Executive Summary

- The corrected v1 architecture is locked: **Hybrid Resource Core + Typed Adapters**, with two new tables (`verse_resources`, `verse_resource_links`), verse-owned-only ownership, a code-config type registry, and Channel Hub as the first runtime adapter behind a Command Panel management surface.
- Repo truth re-confirmed: **no** `verse_resources`, `verse_resource_links`, `resource` moderation target, resource storage-metadata table, or resource provider exists. The blueprint is building on clean ground.
- **Storage is public-only.** `uploadToBucket` writes to the public `rora-media` bucket and returns `getPublicUrl(...)`. There is **no** `createSignedUrl`/signed-URL helper anywhere in `backend-logic`. Therefore v1 ships links/text plus **public-safe files only**; private/member file *bytes* are an explicit non-goal until a signed-URL layer is built. Visibility metadata (`owner_only`/`members`/`public`) is still enforced at the API/list layer, but the underlying file URL is not itself a secret — this distinction is documented as the central storage risk.
- **Moderation target** locks to `target_type = resource` / `target_id = resource_id`. The service already resolves recipe targets through an overloaded object-id column (`message_id`/`post_id`); adding `resource` requires a coordinated change to the edge schema enum + service resolver + report sheet, exactly as the audit-mismatch note predicts.
- **Scope cleanup** is locked: every polymorphic scope must define cleanup. v1 supports `verse` and `channel` scopes only; channel deletion must tombstone/remove channel-scoped links while leaving resource rows intact, via a `removeResourceLinksForScope` helper.
- **R1 CAN BEGIN.** R1 builds the backend substrate (tables, model, service, routes, audit), R2 builds the Command Panel resource library, R3 builds the Channel Hub runtime adapter.

---

## 3. Context Re-Gathered

### Reports read

- `docs/reports/platform-context/verse-resources-current-state-report.md` (full)
- `docs/parkingLot.md` (original context-gathering brief; predecessor of the current-state report — confirms `parkingLot.md` is *not* a blueprint v2, it is the brief that produced the current-state report)
- `docs/parking3.md` (this R0 brief)
- Hearth GA / Open Hours migration headers as architecture precedent

No separate "Verse Resources blueprint v2" file exists in the repo. Searched `docs/blueprints/` (empty), `docs/reports/platform-reconstruction/`, and `docs/parkingLot.md`. The corrected architecture summary embedded in this R0 brief (parking3.md §2, §7) is therefore the governing blueprint, as the brief anticipates in §3 ("If no blueprint file exists, rely on the architecture summary embedded in this brief").

### Files inspected

Backend:
- `backend-logic/shared/mediaUpload.js` — upload helper (public URL only)
- `backend-logic/shared/storageUrl.js` — public URL resolver (no signed path)
- `backend-logic/middlewares/multer.js` — `upload` + `uploadChat` limits/MIME
- `backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js` — edge enum
- `backend-logic/verseArch/services/verseModerationService.js` — `target_type` resolver
- `backend-logic/scripts/sql/2026-06-16_hearth_ga_pins_drops.sql` — migration convention
- `backend-logic/scripts/sql/` directory listing (5 checked-in migrations)
- `backend-logic/shared/supabaseAdmin.js` — Supabase client (admin; capable of signed URLs but no helper wired)

Frontend:
- `rora-frontend/src/commands/commandGroups.js` — group registry (`DEFAULT_GROUPS`)

### Searches performed

```
grep -R "verse_resources|verse_resource_links|verse_resource" backend-logic rora-frontend   → 0 hits
grep -R "createSignedUrl|signedUrl|getSignedUrl|signed_url" backend-logic                    → 0 hits
grep -R "uploadToBucket"  backend-logic                                                      → many (all public-URL)
grep -R "target_type" backend-logic/verseArch/services/verseModerationService.js            → resolver confirmed
grep -irl "resource" backend-logic/scripts/sql/                                              → only NEGATIVE mentions
                                                                                              ("adds NO ... Verse Resources tables")
```

### Important repo facts confirmed

1. No generic resource core, link table, moderation subject, or storage-metadata table exists. The only `resource` strings in SQL are explicit *exclusions* in the Hearth GA migration ("This phase adds NO ... Verse Resources tables").
2. Storage is a single public bucket (`rora-media`); URLs are `.../object/public/rora-media/...`. No private bucket, no signed-URL helper.
3. The migration convention is date-prefixed `.sql` files in `backend-logic/scripts/sql/`, applied manually via the Supabase SQL editor / psql, with `NOTIFY pgrst, 'reload schema'`. Tables are *not* auto-migrated by the app at boot — this matters for the verification gap risk (§11).
4. Repo-native key types: `verses.verse_id` = `bigint`, `verse_sub_accounts.id` = `bigint`, `verse_recipe_instances.id` = `uuid`. New resource tables should use `gen_random_uuid()` PKs to match the Hearth/Open Hours precedent.
5. The Command Panel group registry is a frozen declarative array; adding a `resources` group is a one-row addition merged through `mergeGroupConfig`.

---

## 4. Current Repo Truth Check

| Check | Result |
| --- | --- |
| Generic resource core exists? | **No.** No `verse_resources`, `verse_resource_links`, model, service, route, or provider. Ground is clean; blueprint is not contradicted. |
| Upload/storage stance | **Public-only.** `uploadToBucket` → public `rora-media` bucket → `getPublicUrl`. `storageUrl.js` resolves `/object/public/` only. No signed/private path anywhere. `upload` multer: 8 MB, ≤6 files, images+video. `uploadChat` multer: 12 MB/file, ≤3 files, images+video+audio+pdf+text. |
| Moderation target support | **`target_type`-driven**, but gated at the API edge. `verseModerationReportCreateSchema` enum = `["message","channel","user","verse","post"]` — **no `resource`**. The service resolver (`verseModerationService.js`) already handles `cadence`, `hearth_drop`, `open_hours_featured_response`, etc. by reading the object id out of the overloaded `message_id`/`post_id` columns. Adding `resource` is a known, bounded 3-surface change (schema + service + report sheet). |
| Command Panel extension path | **Clean.** `commandGroups.js` `DEFAULT_GROUPS` is a frozen array merged via `mergeGroupConfig`; a `resources` group is one row. The current-state report confirms the provider composition path (`commandRegistry.js`) takes a new provider without rework, and the manifest can gate it via `runtime.commandPanel.capabilities`. |
| Channel Hub integration path | **Available.** Per current-state report: `channelStageBlock.jsx` already renders a pinned strip from `recipeState.pins`, and channels carry read/write policy — a natural host for channel-scoped resource links. No blocking unknowns. |
| Verse Studio status | **Out of scope for v1.** Catalog-driven, declares support systems presentationally, does not create/manage uploaded resources. Explicit non-goal for R1–R3. |

No BLOCK condition from brief §9 is met.

---

## 5. Locked Decisions Table

| Decision | Locked value | Evidence | Implications for R1/R2/R3 |
| --- | --- | --- | --- |
| Architecture option | **C — Hybrid Resource Core + Typed Adapters** | Current-state report §17–18 recommends C; no repo evidence contradicts it. | R1 builds `verse_resources` + `verse_resource_links`; recipes integrate via adapters, never replacement. |
| Reuse meaning | **Platform/system reuse yes; live cross-verse content reuse no** | No cross-verse association table exists; all recipe primitives are `verse_id`/instance scoped. | Cross-verse reuse deferred to a later clone/import/template layer. R1 enforces single-verse. |
| Ownership | **Every resource requires `verse_id`; no cross-verse, no user/org/global library** | Matches Hearth/Open Hours/prompt scoping precedent. | `verse_id bigint NOT NULL` column; all reads/writes verse-scoped and fail-closed on membership. |
| Resource types | **`link`, `text`, `file`, `image`, `pdf`** (file/image/pdf constrained by storage stance) | Multer already permits image/video/audio/pdf/text; storage is public. | Registry seeds these 5. `video`/`audio`/`doc` deferred. `file`/`image`/`pdf` are public-safe only (see storage). |
| Storage stance | **Option A — links/text + public-safe files only. No private/member file byte privacy in v1.** | No `createSignedUrl` helper anywhere; `rora-media` is a public bucket. | R1 stores object metadata (bucket, key, mime, size, filename, uploader) but file *bytes* are world-readable by URL. Private bytes deferred until a signed-URL layer ships. |
| Visibility enum | **`owner_only`, `members`, `public`** — **reject `channel_policy`; reject `unlisted` in v1** | Brief §5.6; existing channels carry policy but it is not a resource concept. | Visibility filters list/read results. For public-safe files, `owner_only`/`members` narrow *listing/discovery*, not the raw URL secrecy (documented limitation). |
| Link access restriction | **`verse_resource_links.access_restriction` — may only narrow, never widen** | Brief §5.7; current-state report §15 ("associations should not widen visibility silently"). | A `members` resource linked into a `public` channel stays `members`. Name `access_restriction`, not `visibility_override`. |
| Lifecycle status | **`active`, `archived`, `deleted`** (`draft`/`hidden` later) | Hearth precedent uses `visible/hidden/deleted`; resources adopt the cleaner `active/archived/deleted`. | CHECK constraint on `status`. Soft-delete via `deleted`. |
| Moderation status | **`clean`, `removed`** (`flagged`/`under_review`/`restricted` later) | Brief §5.9; keeps v1 moderation binary and honest. | CHECK constraint on `moderation_status` default `clean`. Read filters hide `removed`. |
| v1 scopes | **`verse`, `channel`** — reject `prompt`/`cadence`/`hearth_pin`/`board`/`post`/`message`/`room` in v1 | Brief §5.10; Channel Hub is the only v1 runtime adapter. | `verse_resource_links.scope_type` CHECK = `('verse','channel')` in v1; widen later per adapter. |
| Scope cleanup | **Every scope defines cleanup. Channel delete tombstones/removes channel links; resource rows remain. Verse lifecycle handles verse-scope.** | Brief §5.11; channels are deletable today. | Helper `removeResourceLinksForScope({ scopeType, scopeId, verseId })`. R1 implements verse-scope behavior; R3 wires channel-delete to call it. |
| Creator roles | **owner/cohost/mod create/manage/attach/archive/delete; members view+report permitted; visitors view public permitted. Member contribution deferred.** | Current-state report §15 role model; matches all recipe services. | Mutations fail-closed on owner/cohost/mod. Reads evaluate membership + visibility. |
| Moderation target | **`target_type = resource`, `target_id = resource_id`. Reject `resource_link` as a target.** Report placement context when reported from a link. | Brief §5.13; service is already `target_type`-driven. | Add `resource` to edge enum + service resolver + report sheet together. When reported from a link, carry the link/scope as report *context metadata*, not as the target. |
| Type registry | **Code config module `resourceTypeRegistry`, not a DB table** | Brief §5.14. | R1 ships a JS module defining each type's allowed inputs, storage requirement, and MIME set. |
| Search | **Simple local query only (title/description/type/uploader/scope).** No semantic/global search. | Brief §5.15; current-state report §13. | R1/R2 list endpoint supports a basic filter; no embeddings, no cross-verse index. |
| Analytics | **Owner audit events required; engagement analytics deferred** | Current-state report §12 (`recordOwnerAuditEvent` pattern). | R1 emits audit on create/update/archive/delete/attach/detach/moderate. View/open counters deferred. |
| Non-goals | **Per §5.17 / §7** | See §6 below. | Hard scope fence for R1–R3. |
| First runtime adapter | **Channel Hub** (management surface = Command Panel Resources section) | Brief §5.18, §5.10; current-state report §8–9. | R3 = Channel Hub. Not Hearth, not Verse Studio. |

No decision required a deviation from the brief's expected locks. All expected values held against repo evidence.

---

## 6. v1 Contract

### Tables expected in R1

**`verse_resources`**
- `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
- `verse_id bigint NOT NULL`
- `recipe_instance_id uuid NULL` (nullable; resources are verse-owned, not instance-owned)
- `resource_type text NOT NULL` CHECK in (`link`,`text`,`file`,`image`,`pdf`)
- `title text NOT NULL`
- `description text NULL`
- `url text NULL` (link type, or public file URL)
- `storage_bucket text NULL`
- `storage_object_key text NULL`
- `mime_type text NULL`
- `size_bytes bigint NULL`
- `original_filename text NULL`
- `created_by_subaccount_id bigint NULL`
- `created_by_user_id bigint NULL`
- `visibility text NOT NULL DEFAULT 'members'` CHECK in (`owner_only`,`members`,`public`)
- `status text NOT NULL DEFAULT 'active'` CHECK in (`active`,`archived`,`deleted`)
- `moderation_status text NOT NULL DEFAULT 'clean'` CHECK in (`clean`,`removed`)
- `metadata jsonb NULL`
- `created_at timestamptz NOT NULL DEFAULT now()`
- `updated_at timestamptz NOT NULL DEFAULT now()`
- content CHECK: `link`/`text` require `url`/body in metadata; `file`/`image`/`pdf` require `storage_object_key`

**`verse_resource_links`**
- `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
- `verse_id bigint NOT NULL`
- `resource_id uuid NOT NULL` (FK-by-convention to `verse_resources.id`)
- `scope_type text NOT NULL` CHECK in (`verse`,`channel`) in v1
- `scope_id text NULL` (null for `verse` scope; channel id for `channel` scope — text to stay polymorphic)
- `access_restriction text NULL` CHECK in (`owner_only`,`members`) — may only narrow, never widen; null = inherit resource visibility
- `label text NULL`
- `sort_index int NULL`
- `pinned boolean NOT NULL DEFAULT false`
- `created_by_subaccount_id bigint NULL`
- `created_at timestamptz NOT NULL DEFAULT now()`
- `updated_at timestamptz NOT NULL DEFAULT now()`

(Exact column finalization is an R1 task; this is the locked shape, not a migration.)

### Backend services expected in R1

- `verseResourceService` — create/update/archive/delete resource; attach/detach/list links; list resources; permission evaluation (verse + role + visibility); owner-audit emission.
- `verseResourceModel` — Supabase data access, verse-scoped, fail-closed.
- `resourceTypeRegistry` — code-config type definitions.
- `removeResourceLinksForScope` — scope cleanup helper (used by R3 channel delete).
- Storage reuse: `uploadToBucket` (public bucket) for `file`/`image`/`pdf`. **Do not** reuse profile-media or chat-attachment endpoints as the resource upload API (different contracts/lifecycles, per current-state report §14).

### APIs expected in R1

- `GET  /verses/:id/resources` — list (verse-scoped, visibility-filtered, simple query)
- `POST /verses/:id/resources` — create link/text (json) or upload file (multipart)
- `PATCH /verses/:id/resources/:resourceId` — update metadata/status/visibility
- `DELETE /verses/:id/resources/:resourceId` — soft-delete (status=deleted)
- `POST /verses/:id/resources/:resourceId/links` — attach to scope
- `DELETE /verses/:id/resources/:resourceId/links/:linkId` — detach
- (Moderation report target `resource` is added in R4, not R1.)

### Role model

- owner / cohost / mod: create, update, attach, detach, archive, delete.
- member: list/view permitted resources; report (once R4 ships).
- visitor: list/view `public` permitted resources only.
- Member contribution: deferred (non-goal in v1).

### Storage limits (v1)

- File types: `image`, `pdf`, and generic `file` (a constrained MIME set defined in `resourceTypeRegistry`).
- Size: reuse a dedicated resource multer config; start at the chat precedent (≤12 MB/file) or define a resource-specific limit in R1. Do **not** silently inherit the 8 MB post limit or the 3-file chat cap — resources get their own config.
- All file bytes are world-readable by public URL (Option A). Visibility governs listing/discovery, not byte secrecy.

### Scope limits (v1)

- `verse` and `channel` only. No prompt/cadence/hearth/board/post/message/room scopes.

### Moderation expectations (v1)

- R1 ships `moderation_status` column + read filtering (`removed` hidden).
- Report flow (`target_type=resource`) is R4, not R1.

### Audit expectations (v1)

- Owner-audit events on create/update/archive/delete/attach/detach (and moderate, in R4) via `recordOwnerAuditEvent`, non-fatal side effects per existing pattern.

---

## 7. Storage Decision

**Decision: Public-safe files only in v1 (Option A).**

Evidence:
- `backend-logic/shared/mediaUpload.js` uploads to bucket `rora-media` and returns `supabaseAdmin.storage.from(BUCKET).getPublicUrl(objectKey)`. There is no private-bucket or signed-URL branch.
- `backend-logic/shared/storageUrl.js` resolves only `/storage/v1/object/public/rora-media/...` URLs. The bucket is public by construction.
- `grep -R "createSignedUrl|signedUrl|getSignedUrl|signed_url" backend-logic` returns **zero hits**. The Supabase admin client *could* call `createSignedUrl`, but no helper, no expiry policy, and no private bucket exist. Building that is out of R0/R1 scope.

Consequence and the central caveat (do not handwave): **a public file URL is not privacy.** v1 resources may carry `visibility = owner_only | members | public`, and the list/read API will enforce that for *discovery* — i.e. who sees the resource in the library and who can fetch its metadata row. But anyone who obtains the underlying `rora-media` public URL can fetch the bytes regardless of visibility. Therefore:

- `link`, `text`, and **public-safe** `file`/`image`/`pdf` ship in v1.
- Private/member file **bytes** are an explicit **non-goal** until a signed-URL access layer (private bucket + `createSignedUrl` + expiry + access check on every fetch) is designed and built. This is a deferred layer, not a blocker for R1.
- R1 must store object metadata (`storage_bucket`, `storage_object_key`, `mime_type`, `size_bytes`, `original_filename`) so a future signed-URL layer can flip private files on without a data backfill.

Signed/private access is therefore **required but unavailable**, so private files are **deferred** — and links/text/public files proceed now.

---

## 8. Scope Cleanup Decision

**Why polymorphic scope links need cleanup.** `verse_resource_links` is polymorphic: `(scope_type, scope_id)` can point at a verse or a channel today, and prompts/cadences/boards/hearth pins later. Polymorphic associations have no database-level foreign key to cascade, so when a scope object is deleted (e.g. a channel), its resource links become orphans pointing at a dead `scope_id`. Without an explicit contract these rows leak, surface in lists as broken associations, and corrupt "where is this resource used?" answers.

**v1 cleanup behavior for channel deletion.** When a channel is deleted:
- All `verse_resource_links` with `scope_type='channel'` and `scope_id=<channelId>` are removed (or tombstoned).
- The underlying `verse_resources` rows **remain** — a resource is verse-owned and may be linked elsewhere; deleting a channel must not delete the resource itself.

**Verse-scope cleanup.** `scope_type='verse'` links and all resource rows are handled by the broader verse lifecycle (verse deletion/archival), not by per-scope cleanup.

**Required helper/service contract.**

```
removeResourceLinksForScope({ scopeType, scopeId, verseId })
  → deletes/tombstones verse_resource_links matching (verse_id, scope_type, scope_id)
  → never touches verse_resources rows
  → idempotent; safe to call on already-clean scopes
  → returns count removed (for audit)
```

**What R1 vs R3 must implement.**
- **R1**: implement `removeResourceLinksForScope` in `verseResourceService`, plus verse-scope lifecycle handling. Define the tombstone-vs-hard-delete choice (recommend hard-delete of the *link* row in v1, since the resource row preserves history).
- **R3**: wire the existing channel-delete path in the Channel Hub backend to call `removeResourceLinksForScope({ scopeType: 'channel', scopeId, verseId })` as a non-fatal side effect, mirroring how recipe services emit audit events.

---

## 9. R1 Readiness

**Phase R1 CAN BEGIN.**

R1 should build, in order:

1. Migration `backend-logic/scripts/sql/<date>_verse_resources.sql` creating `verse_resources` + `verse_resource_links` with the locked enums/CHECK constraints, following the Hearth/Open Hours migration convention (uuid PKs, `bigint verse_id`, `uuid recipe_instance_id`, manual-apply header, rollback block).
2. `resourceTypeRegistry` code-config module (5 v1 types + their input/storage/MIME rules).
3. `verseResourceModel` (verse-scoped, fail-closed data access).
4. `verseResourceService` (CRUD + attach/detach + permission evaluation + audit emission + `removeResourceLinksForScope`).
5. Resource upload path reusing `uploadToBucket` with a dedicated resource multer config (do not reuse post/chat endpoints).
6. Routes under `/verses/:id/resources` + `/links` wired into `verseController`/`verseRoutes`.
7. Minimal backend tests around permission (role fail-closed), visibility filtering, status filtering, and scope-cleanup idempotency.

No blockers. The single deferred dependency (signed URLs) is explicitly out of v1 scope and does not gate R1.

---

## 10. Recommended Phase Plan

Confirmed, with R1–R3 ordering unchanged from the brief:

- **R1 — Core Backend Resource Substrate.** Tables, registry, model, service, routes, audit, scope-cleanup helper, tests. (No UI.)
- **R2 — Command Panel Resource Library.** `resources` group + provider, resource library sheet/surface, create-link / create-text / upload-file, list/filter, archive/delete. Verse-scope first.
- **R3 — Channel Hub Runtime Adapter.** Channel-scoped resource attach/detach, channel resource strip/sidebar, wire channel-delete → `removeResourceLinksForScope`.
- **R4 — Resource Moderation + Reporting.** Add `resource` to `verseModerationReportCreateSchema` enum + `verseModerationService` resolver + frontend report sheet; carry link/scope as report context; read filters for `removed`.
- **R5 — Certification + Light Platform Awareness.** Live multi-member E2E gate (see §11 risk), owner overview/support resource counts, optional catalog capability display. No Hearth/Open Hours/boards/saved/share integration in this arc.

No adjustment required.

---

## 11. Risks

1. **Storage privacy (highest).** Public bucket means `owner_only`/`members` file *bytes* are not actually secret in v1. Mitigation: ship Option A, document the limitation in the resource UI copy, defer private bytes to a signed-URL layer, and store object metadata now so the future flip needs no backfill.
2. **Permission evaluator complexity.** Visibility × role × link `access_restriction` (narrow-only) is the subtlest logic in R1. Mitigation: a single shared `canViewResource`/`canManageResource` evaluator with explicit tests for the narrow-only rule (a `members` resource never becomes `public` via a public-channel link).
3. **Ad hoc associations.** If any later phase stores resource ids in metadata/target fields instead of `verse_resource_links`, the "where is this used?" guarantee and scope cleanup both break. Mitigation: lock `verse_resource_links` as the *only* association mechanism; reject ad hoc storage in review.
4. **Moderation schema mismatch.** The edge schema enum blocks `resource` today; the service resolves the id from the overloaded `message_id`/`post_id` column. R4 must change schema + service + frontend report sheet *together*, or reports fail at the edge (the exact audit mismatch already documented for cadence/hearth targets).
5. **Scope cleanup orphaning.** If R3 forgets to call `removeResourceLinksForScope` on channel delete, channel links orphan. Mitigation: make it a non-fatal side effect in the channel-delete service path with a test asserting links are gone after delete.
6. **Public file misunderstanding.** Owners may assume `members` files are private. Mitigation: explicit UI copy + the documented non-goal; never imply byte privacy in v1.
7. **Future cross-verse reuse pressure.** Product may push for cross-verse libraries before the clone/import/template layer exists. Mitigation: hold the single-`verse_id` ownership lock; cross-verse is a later layer, not a v1 column.
8. **Verification gap (process).** Per project memory, migrations are applied manually to production and the backend test harness is backend-only with no-DB contracts, so "GREEN" phases have shipped live bugs (wrong-column/wrong-scope). Mitigation: R5 must include a **live multi-member E2E gate** (owner creates → member views permitted/denied → visibility/scope enforced in the real DB), not just contract tests.

---

## 12. Open Questions

Only questions that genuinely gate later phases (R4+); none block R1–R3:

1. **(R1/R4) Tombstone vs hard-delete for `verse_resource_links`?** R0 recommends hard-deleting the link row on scope cleanup (resource row preserves history). Confirm before R3 wires channel delete. *Does not block R1* — R1 can implement hard-delete and revisit.
2. **(R5) When does the signed-URL / private-bucket layer get scheduled?** Determines when `owner_only`/`members` files gain real byte privacy. Pure product timing; no v1 dependency.
3. **(post-R3) Member-contributed resources** — allowed eventually, and under what per-channel/per-library policy? Deferred non-goal; revisit after runtime is stable.

No already-locked decision is reopened here.

---

## 13. Files Most Important for R1

R1 should read these first:

Backend:
- `backend-logic/scripts/sql/2026-06-16_hearth_ga_pins_drops.sql` — migration convention template (header, types, CHECK constraints, rollback)
- `backend-logic/scripts/sql/2026-06-16_open_hours_cadence.sql` — second migration precedent
- `backend-logic/verseArch/verseController.js` — route wiring
- `backend-logic/verseArch/verseService.js` — service patterns (load verse → instance → membership → fail-closed; audit side-effects)
- `backend-logic/verseArch/verseModel.js` — model/data-access patterns
- `backend-logic/verseArch/hearthGA/*` — closest existing adapter precedent (drops/pins service+model+routes)
- `backend-logic/shared/mediaUpload.js` — `uploadToBucket` (storage reuse)
- `backend-logic/shared/storageUrl.js` — public URL resolution
- `backend-logic/middlewares/multer.js` — upload config precedent (define a resource-specific config)
- `backend-logic/verseArch/services/verseModerationService.js` + `backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js` — for the R4 `resource` target (read now to plan, change in R4)
- the `recordOwnerAuditEvent` helper used by recipe services — audit emission

Frontend (R2/R3, read after R1):
- `rora-frontend/src/commands/commandGroups.js`
- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/channelStageBlock.jsx`

---

## 14. Final Recommendation

**R1 CAN BEGIN.**

The corrected v1 architecture is locked, repo assumptions are confirmed against current truth, the storage stance is explicit (public-safe files only; private bytes deferred), no conflicting generic resource core exists, and the R1 build target is unambiguous. Proceed to R1 — Core Backend Resource Substrate.
