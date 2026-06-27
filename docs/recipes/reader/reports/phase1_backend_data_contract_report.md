# Reader Recipe Phase 1 Backend/Data Contract Report

## 0. Phase Context Packet
- **Recipe:** `editorial_journal.reader` · display name **Reader**
- **Current phase:** Phase 1 — Backend/Data Contract
- **Previous report read:** `docs/recipes/reader/reports/phase0_preflight_audit.md` (Phase 0 preflight audit). Also read for context only: `docs/reports/self-verse-recipe-construction/editorial-reader-system-map-report-2026-06-26.md`.
- **Source docs read:** `docs/blueprint.md` (Reader system/data/behavior contract — note: the blueprint and design spec live at the repo-root `docs/` paths, not `docs/recipes/reader/`), `docs/designSpecs.html` (visual contract, not implemented in this phase), `docs/parking3.md` (this phase brief).
- **Repo branch / commit:** `main` / `6143f260`
- **Date:** 2026-06-26
- **Executor:** Claude Code (Opus 4.8)
- **Implementation writes made:** backend code + tests + one live proof script + this report. No catalog/compiler/frontend/CSS changes. No new tables, scopes, routes, or durable migrations. No production schema/RPC changes. The live proof writes to prod under a self-cleaning, zero-residue test-band pattern (authorized; see §10).

## 1. Executive Verdict
- **Overall result:** GREEN. The backend is safe for Reader works. Reader metadata survives create and update, the focused feed item and feed list now expose Reader metadata, same-verse resource validation is enforced, and verse-post share uses Reader title/excerpt — all proven against the live database with zero residue.
- **Backend data contract status:** Complete for Phase 1 scope. Every Phase 1 acceptance gate passes (§13).
- **Biggest remaining blocker:** None for Phase 1. The only structural finding that needed a fix — the self-verse feed-pool RPC omits the `metadata` column — was resolved with a backend projection (no RPC/migration change), consistent with the blueprint rule "prefer projection over schema change."
- **Body mode:** Mode B (excerpt/summary in the post; full paper/PDF lives in Resource Core via `metadata.reader.resourceIds`). Mode A not enabled (§6).
- **Migration / SQL needed:** None. No new tables, scopes, routes, or RPC edits.
- **Recommended next phase:** Phase 2 — catalog/compiler (register `editorial_journal.recipes.reader`, builder presentation, emit `readerArchive`) then begin frontend archive block. The backend contract is green and ready.
- **Recommended next executor:** Codex for the catalog/compiler/presentation registration (mechanical, pattern-following), then Claude Code or Codex for the frontend archive build.

## 2. What Reader Needs From Backend
Reader is an overlay on `editorial_journal`; works are existing `rora_posts` / Feed V2 rows filtered to `contentFamily = text_only`, with Reader fields under `metadata.reader`. The backend must: (1) preserve `metadata.reader` through create; (2) preserve/merge it through update without dropping other metadata; (3) force the text-first Feed V2 semantics (`text_only`/`column`/`reader`) for Reader works; (4) return Reader metadata from `/verses/feed/item` so Reader View can render title/excerpt/topic/source/resourceIds; (5) make Reader metadata available in the `/verses/feed` list for grouping; (6) validate `metadata.reader.resourceIds`/`coverResourceId` belong to the same verse without leaking private resource access; (7) keep all of this behind a server-side guard so non-Reader posts are completely unaffected; (8) let public verse-post shares prefer `metadata.reader.title`/`excerpt`. References live in the existing Verse Resource Library (`verse.library`, `scope_type = verse`, `scope_id = null`); viewer access stays gated by Resource Core. No new tables/scopes/routes.

## 3. Recon Summary
Files inspected and what each proved:
- `backend-logic/verseArch/verseService.js` — `createAestheticPost` / `updateAestheticPost` rebuilt `metadata` from aesthetic-only keys and dropped `meta.reader`; `getFeedItem` whitelisted its response and omitted `metadata`; `getFeed` maps the pool through `withFeedV2Aliases`. `pickFeedV2Fields` / `withFeedV2Aliases` validate/alias the V2 semantic fields and accept `text_only`/`column`/`reader`.
- `backend-logic/shared/sharedModels.js` — `createVersePost`/`updateVersePost` already pass `p_metadata` to the RPCs; `getVersePost` calls `get_verse_post`.
- `backend-logic/verseArch/shared/verseContentSubstrate.js` — self-verses fetch the feed pool via RPC `all_verse_posts_with_users_and_likes_v2`; predefined via legacy `all_verse_posts_with_users_and_likes`.
- `backend-logic/verseArch/shared/verseRuntimeContext.js` — `ensureManifest(ctx)` lazily loads `verses.compiled_payload.manifest` and memoizes it on `ctx`; this is a server-side, client-untrusted source for the Reader guard.
- `backend-logic/verseArch/services/recipeInstanceService.js` — `verse_recipe_instances` carries `archetype_key`/`recipe_key`; an alternate authoritative guard source (used to seed the live proof).
- `backend-logic/verseArch/resources/verseResourceModel.js` — `listResourcesForVerse({ verseId, resourceIds })` is the same-verse validation primitive; selects rows scoped to `verse_id`, defaults to `status=active` + `moderation_status=clean`, and does NOT filter visibility unless asked (so private resources still validate as same-verse).
- `backend-logic/verseArch/resources/verseResourceService.js` — `createResource(ctx, body, file, db)` is the proven create path (role-gated via membership); file access stays signed/permission-gated.
- `backend-logic/shareArch/shareService.js` + `shareModel.js` — `buildVersePostPayload` builds title/description/slug from generic display name/text; `shareModel` already selects `metadata` and gates shareability on `visibility === "public"`.
- **Live read-only RPC recon (run, then probes deleted):** `get_verse_post` **returns** `metadata`; `all_verse_posts_with_users_and_likes_v2` (self-verse pool) and `all_verse_posts_with_users_and_likes` (legacy pool) **do not return** `metadata`. This is the key new fact driving the feed projection fix.

## 4. Changes Made
- **Reader metadata helper (new):** `backend-logic/verseArch/recipes/readerMetadata.js` — single home for Reader metadata logic; DB-free (the one DB-touching helper takes an injected listing fn).
- **post create:** guarded `metadata.reader` normalization + same-verse resource validation; forces `text_only`/`column`/`reader`; relaxes the "must include media or caption" rule for Reader works (title/excerpt carry the entry).
- **post update:** guarded merge — reads existing post metadata, merges `reader` (partial edits don't drop saved fields), and resends the **full** metadata object (the update RPC REPLACES the column — proven live), preserving non-Reader keys. Non-Reader updates unchanged.
- **metadata validation/helper:** `normalizeReaderMetadata`, `mergeReaderMetadata`, `projectReaderMetadata`, `buildReaderShareFields`, `slugifyTopicKey`, guard predicates `isReaderManifest`/`isReaderRecipeInstance`.
- **resourceIds validation:** `resolveReaderResourceIds` validates against `listResourcesForVerse`; cross-verse/missing dropped; fails closed on a malformed-id batch.
- **feed item projection:** `getFeedItem` now (Reader verses only) attaches `metadata` + a sanitized `reader` projection, fetched directly because the pool RPC omits metadata.
- **feed list metadata fix:** `getFeed` (Reader verses only) enriches the page via a batch `id, metadata` fetch + `projectReaderMetadata`. Non-Reader feeds get zero extra work and an identical payload.
- **share payload:** `buildVersePostPayload` prefers `metadata.reader.title`/`excerpt` for title/description/slug; non-Reader falls back exactly as before; visibility/destination unchanged.
- **tests/probes:** `backend-logic/tests/readerMetadataContract.mjs` (59 checks, DB-free) and `backend-logic/scripts/readerBackendDataContractLiveProof.mjs` (23 checks, live, self-cleaning).

## 5. Reader Metadata Contract
Final accepted shape (stored under `metadata.reader`):
```js
{ kind: "work", title, excerpt, topic, topicKey, featured, publishedAt, resourceIds, coverResourceId, sourceLabel }
```
Normalization rules:
- `kind` — always forced to `"work"`.
- `title` — trimmed, max 200; **required** for a Reader work (on update may be inherited from existing).
- `excerpt` — trimmed, max 1200; empty string clears it.
- `topic` — trimmed, max 80.
- `topicKey` — slug-safe (lowercase ascii, hyphenated, max 80); derived from `topic` when absent.
- `featured` — coerced boolean, default `false`.
- `publishedAt` — ISO string; defaults to now on create; preserved on update.
- `resourceIds` — unique string array, capped at 50; **same-verse validated** before persist (shape normalized here, ownership validated by `resolveReaderResourceIds`).
- `coverResourceId` — optional string; same-verse validated; dropped if cross-verse/missing.
- `sourceLabel` — optional trimmed string, max 120.
- **Unknown keys are stripped** — only the contract keys above are ever persisted.

Merge (update) contract: a field present in the incoming payload overrides; a field absent is preserved from the existing value; an explicit empty value clears it. Title is inherited if not supplied.

Omitted/deferred fields: none beyond the documented shape. No taxonomy/topic table, no author table — by design.

## 6. Body Mode Decision
**Phase 1 kept Mode B.** Evidence: the public create/update route validation caps caption at 2000 chars (`versePostUpdateSchema.js:21`, `versePostCreateSchema.js`), and the create/update paths are caption-oriented. `rora_posts.text_content` is `text` (Mode A is DB-possible), but no tested longform body contract exists, so enabling Mode A now would expand scope without coverage. Reader works therefore store title/excerpt/summary in the post and link the full paper/PDF via `metadata.reader.resourceIds` to Resource Core. A Reader work no longer requires a caption/media (its title/excerpt is the entry). Mode A remains an optional future enhancement; it is NOT blocked, but must arrive with its own validated body contract + tests.

## 7. ResourceIds Validation
- **Same-verse validation:** `resolveReaderResourceIds({ verseId, resourceIds, coverResourceId }, { listResourcesForVerse })` queries `verse_resources` scoped to `verseId` for the candidate ids (active + moderation-clean, removed/deleted excluded). The returned row ids are the valid set; everything else (cross-verse, nonexistent, removed) is dropped and reported in `droppedResourceIds`/`coverDropped`.
- **Invalid/cross-verse ids:** silently dropped from the persisted metadata (not an error that fails the whole post), so a stale/foreign id can never be attached. Malformed-id batches (e.g. a non-uuid id that would make the IN-list query reject the batch) **fail closed** — the whole batch is dropped rather than crashing the request or risking a silent cross-verse attach.
- **Private/member-only protection:** visibility is intentionally NOT filtered during same-verse validation, so a members-only resource id may be attached to a work; but the feed projection returns **only ids and metadata — never file URLs, storage keys, or signed access** (proven: the projection's keys contain no `url`/`storage`/`signed`/`bucket`). Resource Core's signed-access route still gates who can actually open a private resource. Same-verse validation is an attachment guard, not viewer access control.

## 8. Feed Item / Feed List Contract
- **`/verses/feed/item`:** for Reader verses it now returns, inside `post`, the raw `metadata` plus a sanitized top-level `reader` projection (`title, excerpt, topic, topicKey, featured, publishedAt, resourceIds, coverResourceId, sourceLabel`). Because the self-verse feed-pool RPC omits `metadata`, the handler fetches the post's metadata directly by id. Non-Reader verses are unchanged.
- **`/verses/feed` (list):** Phase 0 flagged this as "needs verification." **Proven live: the self-verse pool RPC `all_verse_posts_with_users_and_likes_v2` does NOT project the `metadata` column** (and neither does the legacy pool RPC). Fix implemented as a backend projection (no RPC/migration change): for Reader verses (detected from the already-loaded manifest), the page is enriched with each post's `metadata` + `reader` projection via a single batched `id, metadata` fetch. Non-Reader feeds skip this entirely (no extra query, identical payload). This honors blueprint System-Map constraint #9 ("prefer projection over schema change").
- **Guard:** Reader context is determined server-side from `verses.compiled_payload.manifest.recipe.key === "reader"` via the memoized `ensureManifest(ctx)` — never from a client-submitted recipe key.

## 9. Share Contract
- **Reader work:** `buildVersePostPayload` calls `buildReaderShareFields(row.metadata)`; when the post is a Reader work with a title, the share `title = metadata.reader.title`, `description = metadata.reader.excerpt` (truncated, with text/fallback), and `slug` is derived from the title. Destination (`focusPostId`) and the `visibility === "public"` shareability gate are unchanged.
- **Non-Reader fallback:** `buildReaderShareFields` returns `null`, so non-Reader posts keep the exact prior behavior (creator/text-derived title, description, slug). Verified live (a non-reader metadata input yields `null`).

## 10. Tests / Probes Run
1. **`node tests/readerMetadataContract.mjs`** — Result: `59/59 passed`. Proves (DB-free): create defaults + required-title, full field normalization, unknown-key stripping, merge/clear semantics, `resolveReaderResourceIds` keep/drop/cover against an injected fake model, `projectReaderMetadata` safe-subset + non-reader→null, `buildReaderShareFields` reader vs fallback, guard predicates, slugify edge cases. Limitation: no DB — pairs with the live proof below.
2. **`node scripts/readerBackendDataContractLiveProof.mjs`** — Result: `🟢 GREEN — 23/23 checks, residue=0`. Self-cleaning live E2E against prod Supabase using two throwaway test-band verses (`9xx,xxx,xxx`), posts FK-anchored to a real user id but living only inside the throwaway verse, all rows deleted in `finally` with verified zero residue across `rora_posts`, `verse_resources`, `verse_resource_links`, `verse_sub_accounts`, `verse_memberships`, `verses`. Proves live: G1 create persists `metadata.reader` (incl. validated resourceIds/cover, forced `text_only`/`reader`); G2 update merges reader + preserves a non-reader metadata key (and confirmed the update RPC REPLACES the column, validating the full-object resend); G4 feed-item projection renders reader, ids only; G5 pool RPC omits metadata and the enrichment projection recovers it; G7 same-verse kept / cross-verse + missing dropped; G9 members-only id attachable with no access leak; G10 share uses reader title/excerpt; G11 non-reader share falls back.
3. **`npm run check:syntax`** — OK (all listed backend entrypoints `node --check` clean).
4. **`node tests/confidence.mjs`** — 7 passed, 2 failed; both failures are pre-existing and environmental (missing local `backend-logic/migrations/` directory for RLS-inventory checks) and unrelated to Reader; no Reader-touched check regressed.

Read-only recon probes (RPC metadata projection + update REPLACE/MERGE) were run during recon and then deleted; their findings are captured in §3/§8.

## 11. Risks / Deferred Work
- **Reader guard depends on the compiled manifest carrying `recipe.key`.** Severity: low/medium. Evidence: `isReaderVerseContext` reads `manifest.recipe.key`; the Reader recipe is not yet in the catalog, so no live verse currently compiles `recipe.key = "reader"`. The live proof seeded a manifest to exercise the path. Handling: Phase 2 registers `editorial_journal.recipes.reader` so real verses compile the key; verify a real Reader verse end-to-end after Phase 2. Phase: 2.
- **Feed-list/item enrichment adds one batched metadata fetch for Reader verses.** Severity: low. Evidence: an extra `id, metadata` query per Reader feed page / per Reader feed-item. Non-Reader and predefined feeds are untouched. Handling: acceptable; if Reader feeds ever get hot, fold `metadata` into the pool RPC projection. Phase: later optimization, not required.
- **Full HTTP-handler path not invoked via a synthetic Express request.** Severity: low. Evidence: the live proof exercises the real RPCs, real resource model, and the real exported Reader logic the handlers call, but does not build a fake `req/res` through `createAestheticPost`. Handling: the constituent pieces are each proven (RPC round-trip live + handler logic unit-tested + handlers syntax-checked and code-reviewed); an HTTP/integration test can be added in a later phase. Phase: optional Phase 2+.
- **Mode A (longform body) not enabled.** Severity: low (by design). Evidence: §6. Handling: deferred; needs its own validated body contract + tests. Phase: future composer phase.
- **Malformed (non-uuid) resourceId batch fails closed (drops all).** Severity: low. Evidence: §7. Handling: the composer sends real resource ids; documented behavior. A future refinement could pre-filter by id shape to drop only the malformed id. Phase: optional.

## 12. Exact Files Changed
- **New:** `backend-logic/verseArch/recipes/readerMetadata.js`
- **New:** `backend-logic/tests/readerMetadataContract.mjs`
- **New:** `backend-logic/scripts/readerBackendDataContractLiveProof.mjs`
- **New:** `docs/recipes/reader/reports/phase1_backend_data_contract_report.md` (this report)
- **Modified:** `backend-logic/verseArch/verseService.js` (imports; `isReaderVerseContext`/`fetchPostMetadataById`/`enrichReaderFeedItemsMetadata` helpers; `createAestheticPost`, `updateAestheticPost`, `getFeedItem`, `getFeed`)
- **Modified:** `backend-logic/shareArch/shareService.js` (import + `buildVersePostPayload` reader title/excerpt)
- No changes to `sharedModels.js` (already passes `p_metadata`) or `shareModel.js` (already selects `metadata`).

## 13. Acceptance Gate Status
1. Backend create persists `metadata.reader` fields — **passed** (live G1).
2. Backend update preserves/merges `metadata.reader` — **passed** (live G2; non-reader key preserved).
3. Non-Reader create/update behavior unchanged — **passed** (guard returns false → identical path; non-reader share/feed verified unchanged).
4. `/verses/feed/item` returns metadata or reader projection — **passed** (live G4; returns both raw metadata + sanitized reader projection).
5. `/verses/feed` list proven to include Reader metadata, or a fix implemented — **passed** (proven the pool RPC omits metadata; projection fix implemented + live G5).
6. `contentFamily = text_only`, `layoutFamily = column`, `focusMode = reader` accepted/forced — **passed** (live G1: forced + returned via aliases).
7. Same-verse resourceIds pass validation — **passed** (live G7).
8. Cross-verse resourceIds rejected/stripped safely — **passed** (live G7; dropped, not attached).
9. Private/member-only resources don't leak file access/details — **passed** (live G9; projection is ids/metadata only, Resource Core still gates signed access).
10. Public verse-post share can use `metadata.reader.title/excerpt` — **passed** (live G10).
11. Non-Reader share behavior unchanged — **passed** (live G11).
12. No new tables, resource scopes, or Reader-only route families introduced — **passed** (none added).
13. Tests/probes documented — **passed** (§10).
14. Phase 1 report written — **passed** (this file).

## 14. Phase 2 Recommendation
Phase 2 should make a Reader verse real and start its surface:
1. Add `editorial_journal.recipes.reader` to `diversityCatalog.cjs` using the existing recipe-overlay shape (no new tables/scopes). Ensure the compiled `manifest.recipe.key = "reader"` so this phase's server-side guard activates for real verses.
2. Add Reader presentation to `builderPresentationCatalog.cjs`.
3. Emit `readerArchive` from the compiler for `editorial_journal.reader` (keep generic editorial behavior for recipe-less Editorial Verses).
4. Register `ReaderArchiveBlock` (additive) in `blockPayload.js`; begin the archive UI consuming the now-available feed metadata + reader projection and `verse.library` resources.
5. Re-run a live Reader E2E against a real Phase-2 Reader verse to confirm the guard fires from the real compiled manifest (this phase seeded the manifest synthetically).
Defer Reader View enhancement, composer, reference shelf UI, command provider, and share polish to their blueprint-ordered phases.

## 15. Handoff Packet For Next Agent
The Reader **backend data contract is GREEN** and ready. Reader works are `rora_posts` / Feed V2 rows with `contentFamily = text_only`, Reader fields under `metadata.reader` (`{kind:"work", title, excerpt, topic, topicKey, featured, publishedAt, resourceIds, coverResourceId, sourceLabel}`). References are existing Resource Core rows in `verse.library` (`scope_type = verse`, `scope_id = null`).

All Reader-specific backend logic lives in one importable, DB-free module: `backend-logic/verseArch/recipes/readerMetadata.js` (normalize, merge, project, share fields, guards, same-verse resolver). The post create/update/feed-item/feed-list paths in `verseService.js` and the share builder in `shareService.js` call it behind a server-side guard (`verses.compiled_payload.manifest.recipe.key === "reader"`, read via the memoized `ensureManifest`). Non-Reader posts are entirely unaffected.

Key proven facts you can rely on: `get_verse_post` returns `metadata`; the self-verse feed-pool RPC `all_verse_posts_with_users_and_likes_v2` does **not** — hence the backend metadata projection (do not assume feed list rows carry metadata; use the projection or the helpers). The `update_verse_post` RPC **REPLACES** the metadata column, so any reader update must resend the full merged metadata object (the helpers + service already do this). Same-verse validation drops cross-verse ids and never leaks private resource access (projection returns ids only).

What's NOT done (by design, for later phases): the recipe is not in the catalog yet (no live verse compiles `recipe.key = "reader"` — Phase 2), no `readerArchive` emission, no UI, no command provider, Mode A longform not enabled. Verify a real Reader verse end-to-end after Phase 2 registers the recipe.

To re-verify Phase 1 anytime: `cd backend-logic && node tests/readerMetadataContract.mjs` (59/59) and `node scripts/readerBackendDataContractLiveProof.mjs` (🟢 GREEN 23/23, zero residue).
