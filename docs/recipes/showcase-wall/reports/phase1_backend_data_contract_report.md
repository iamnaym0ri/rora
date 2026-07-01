# Showcase Wall Recipe Phase 1 Backend/Data Contract Report

## 0. Phase Context Packet
- **Recipe:** `gallery_showcase.showcase_wall` (Showcase Wall)
- **Current phase:** Phase 1 — Backend/Data Contract
- **Previous reports read:**
  - `docs/recipes/showcase-wall/reports/phase0_preflight_audit.md`
  - `docs/recipes/showcase_wall/reports/phase_minus1_recipe_definition_recon.md` (recon, underscore path)
  - Reader Phase 1 source precedent (`readerMetadata.js`, `readerMetadataContract.mjs`); Reader Phase 0–5 reports referenced via Phase 0 handoff.
- **Source docs read:** `docs/blueprint.md` (§1, §2, §6, §7, §8), `docs/parking3.md` (phase brief), `backend-logic/verseArch/recipes/readerMetadata.js`, `verseService.js` (reader create/update/feed paths), `shareArch/shareService.js`, `shared/sharedModels.js` (Feed V2 consumption).
- **Repo branch / commit:** `main` / `a450a4c2`
- **Date:** 2026-06-29
- **Executor:** Claude Code (Opus 4.8)
- **Implementation writes made:**
  - NEW `backend-logic/verseArch/recipes/showcaseMetadata.js`
  - EDIT `backend-logic/verseArch/verseService.js` (imports, guard, feed-list enrich, feed-item projection, create, update)
  - EDIT `backend-logic/shareArch/shareService.js` (import + share enrichment)
  - NEW `backend-logic/tests/showcaseMetadataContract.mjs`
  - NEW `backend-logic/tests/showcaseBackendWiringContract.mjs`
  - NEW this report

## 1. Executive Verdict
- **Overall result:** GREEN (backend contract proven by unit + wiring tests; live proof deferred to Phase 2/5, see §17).
- **Backend data contract status:** Implemented and tested.
- **metadata.showcase status:** Accepted only under the server-side `showcase_wall` manifest guard; normalized, capped, unknown-key-stripped, validated.
- **Create preservation status:** Done — persists `metadata.showcase` + forces gallery Feed V2.
- **Update merge-preservation status:** Done — merges onto existing `metadata.showcase`, preserves siblings, absent `meta.showcase` does not wipe.
- **Feed list projection status:** Done — top-level `showcase` + `visibility` enrichment for Showcase verses only.
- **Feed item projection status:** Done — `metadata` + `visibility` + top-level `showcase` for Showcase verses only.
- **Resource validation status:** Done — same-verse validation via injected `listResourcesForVerse`, fail-closed.
- **Share enrichment status:** Done — title/statement preferred for public Showcase works; cover deferred (see §13).
- **Migration / SQL used:** NONE. No new tables, no new scopes, no schema change.
- **Biggest blocker:** No live `showcase_wall` manifest exists yet (Phase 2 adds catalog/compiler exposure), so end-to-end live proof of the guarded paths is deferred. Mitigated by pure-helper behavior tests + source-guard wiring assertions.
- **Recommended next phase:** Phase 2 — Catalog/Compiler foundation (add `gallery_showcase.recipes.showcase_wall`, compiler `showcaseWall` emission, presentation/roadmap flip).
- **Recommended next executor:** Claude Code.

## 2. What Showcase Wall Is
Showcase Wall is a self-verse recipe under archetype `gallery_showcase` (recipe key `showcase_wall`). It turns a creator's image-dominant posts into framed *works* — each with a title, statement, medium, year, series, credits, featured placement, display order, published date, and attached Resource Core materials — arranged on a calm, full-bleed gallery wall with a dedicated Work View. Its distinctiveness thesis (blueprint §1–2): *remove likes/comments and a meaningful presentation must remain* (titles, statements, credits, materials, featured work, sets); if it collapses into a grid of images, it is "still just a feed." That makes the work-level metadata contract — `metadata.showcase` — the foundation the whole recipe stands on. It is **not** a feed, **not** Pinterest/boards, **not** Reader-with-images (Reader is text-first; Showcase is image-first/display-first), and **not** Reference Library (collection-first). MVP rides entirely on existing posts, media, visibility, Feed V2, Resource Core `verse.library`, share routes, and `focusPostId` — no new tables, no new resource scopes.

## 3. Phase 0 Handoff Summary
Phase 0 found `gallery_showcase` exists as an archetype but `showcase_wall` does not exist as a recipe; the current gallery route compiles to a generic masonry feed. The primary blocker it flagged: **`metadata.showcase` cannot survive normal create/update flows today** because non-Reader create/update rebuild metadata from aesthetic keys only, and the self-verse feed-pool RPC omits `metadata`/`visibility` (only Reader gets enrichment). Phase 0 prescribed Phase 1 to: add a DB-free `showcaseMetadata.js` helper modeled on Reader, wire it into `verseService.js` (guarded create/update preservation, feed-list + feed-item projection) and `shareService.js` (share enrichment), validate `resourceIds`/`coverResourceId` against same-verse Resource Core via the injected `listResourcesForVerse`, and require no SQL/migration/new-scope. All of that is implemented here.

## 4. Recon Summary
Files/source areas inspected before coding:
- `backend-logic/verseArch/recipes/readerMetadata.js` — DB-free helper pattern (normalize/merge/resolve/project/share/guards/feed-v2 constant).
- `backend-logic/verseArch/verseService.js` — imports (L32–38); `withFeedV2Aliases`/`pickFeedV2Fields`; `isReaderVerseContext`/`fetchPostMetadataById`/`enrichReaderFeedItemsMetadata`; `getFeed` manifest load (L9657) + feed-list enrich (L10213); `getFeedItem` reader patch (L11491); `createAestheticPost` (L11913) + `updateAestheticPost` (L12050) reader blocks.
- `backend-logic/shareArch/shareService.js` — `buildVersePostPayload` reader share enrichment (L455–520) and the public guard (`isVersePostShareable`, upstream).
- `backend-logic/shared/sharedModels.js` — `createVersePost`/`updateVersePost` consume **camelCase** Feed V2 keys (`contentFamily`/`layoutFamily`/`focusMode`) → drove the `SHOWCASE_FEED_V2` casing decision (§5).
- `backend-logic/verseArch/resources/verseResourceModel.js` — `listResourcesForVerse` signature for the injected validator.
- `backend-logic/tests/readerMetadataContract.mjs` — test template.
- `docs/blueprint.md` §6 — authoritative `metadata.showcase` field shape + caps.

## 5. Implementation Summary
A new DB-free recipe helper (`showcaseMetadata.js`) owns all Showcase metadata rules. `verseService.js` gained a server-side `isShowcaseVerseContext(ctx)` guard (reads the persisted compiled manifest, never client input) and a `enrichShowcaseFeedItemsMetadata(items)` batch enricher, then wires Showcase into four existing paths exactly where Reader is wired: feed-list projection, feed-item projection, post create, and post update. `shareService.js` now prefers a Showcase work's title/statement for public share payloads. Reader and non-recipe behavior are untouched; Showcase and Reader are mutually exclusive (a verse manifest declares at most one recipe), so the branches never collide.

**Key casing decision (deviation from brief recommendation, documented):** the brief/Phase 0 suggested `SHOWCASE_FEED_V2 = { content_family, layout_family, focus_mode }` (snake_case). The repo's `createVersePost`/`updateVersePost` (`sharedModels.js`) and `pickFeedV2Fields` consume **camelCase** keys, and `READER_FEED_V2` is camelCase for that reason. A snake_case constant spread into `createVersePost` would silently no-op and fail to force the gallery semantics. `SHOWCASE_FEED_V2` is therefore camelCase (`{ contentFamily: "image_dominant", layoutFamily: "masonry", focusMode: "gallery" }`) to match how it is actually consumed. (Authority order rule 1: current repo code is factual ground truth.)

## 6. metadata.showcase Contract
**Fields** (`metadata.showcase`): `kind` (always `"work"`), `title`, `statement`, `medium`, `year`, `series`, `credits`, `featured`, `displayOrder`, `publishedAt`, `resourceIds`, `coverResourceId`, plus optional `client`, `location`, `dimensions`, `processNote`.

**Limits** (exported as `SHOWCASE_METADATA_LIMITS`): title 200, statement 1200, medium 120, year 20, series 120, credits 500, client 120, location 120, dimensions 120, processNote 1200, resourceIds max 50 (deduped).

**Normalization:** strings trimmed + clamped; `featured` coerced to boolean (`true`/`1`/`yes`/`true`bool → true); `displayOrder` coerced to a finite number or `null` (blank/non-numeric/Infinity → null); `publishedAt` normalized to ISO (invalid → fallback; default `now` on create, preserved on update); `resourceIds` deduped/trimmed/capped; `coverResourceId` trimmed-or-null.

**Unknown key handling:** structural strip — normalize only ever reads/writes the keys in `SHOWCASE_FIELD_KEYS`; anything else a client sends (`bogus`, `workId`, `signedUrl`, …) is never copied through and never persisted.

**Required title behavior:** `title` is required for a valid work. On create, a missing/blank title produces `errors: ["showcase.title is required"]` and the service returns HTTP 400 `SHOWCASE_METADATA_INVALID`. On update the title can be inherited from the existing work, so a partial edit that omits title is valid.

**Optional fields:** all optional strings normalize to `""` when absent/blank and **project to `null`** (stable, documented). Empty string is the clear signal on update.

**Projection shape** (`projectShowcaseMetadata` → top-level `item.showcase`): `{ kind, title, statement, medium, year, series, credits, featured, displayOrder, publishedAt, resourceIds, coverResourceId, client, location, dimensions, processNote }`. Only ids + scalar metadata — no URLs/signatures/storage keys.

## 7. Server-Side Guard
- **How eligibility is detected:** `isShowcaseVerseContext(ctx)` calls `ensureManifest(ctx)` (the persisted `verses.compiled_payload.manifest`, memoized on ctx) and returns `isShowcaseManifest(manifest)` — true only when `manifest.recipe.key === "showcase_wall"`.
- **Why client recipe keys are not trusted:** the create/update payload (`meta`) is client-controlled multipart JSON; trusting a client-asserted recipe would let any verse persist `metadata.showcase`. The guard binds acceptance to the server's compiled manifest only, mirroring `isReaderVerseContext`.
- **Behavior on non-Showcase verses:** predefined verses (no verseId) resolve to a `null` manifest → guard returns false; Reader/other recipes return false; any manifest-read error is caught and returns false (fail-safe to "not Showcase"). In all of these, incoming `meta.showcase` is ignored and never persisted, and feed/share behavior is byte-for-byte unchanged.

## 8. Create Path Behavior
`createAestheticPost` (`verseService.js`):
- **Read:** `rawShowcaseCreate = meta.showcase` only when it is a plain object **and** `await isShowcaseVerseContext(ctx)` is true.
- **Validate:** `normalizeShowcaseMetadata(raw, { mode: "create" })`; on `errors` → HTTP 400 `SHOWCASE_METADATA_INVALID`. Then `resolveShowcaseResourceIds(...)` with the injected `verseResourceModel.listResourcesForVerse` rewrites `resourceIds`/`coverResourceId` to the validated same-verse set.
- **Persist:** merged into the post's `metadata` as `{ ...aestheticKeys, showcase: showcaseMeta }`.
- **Feed V2 defaults:** `...(showcaseMeta ? SHOWCASE_FEED_V2 : {})` forces `contentFamily: image_dominant`, `layoutFamily: masonry`, `focusMode: gallery`.
- **Non-Showcase behavior:** unchanged — the aesthetic-only metadata shape and the media/caption requirement are preserved. **Showcase works still require media/caption** (they are image-first; only text-first Reader works bypass that check), so the requirement guard intentionally references `readerMeta` only.

## 9. Update Path Behavior
`updateAestheticPost` (`verseService.js`):
- **Merge behavior:** behind the same guard, fetch the existing post, read `existingMetadata.showcase`, then `normalizeShowcaseMetadata(rawShowcaseUpdate, { mode: "update", existingShowcase })` merges incoming fields onto the existing work; unspecified fields are preserved, empty values clear.
- **Sibling metadata preservation:** the update RPC replaces the whole `metadata` column, so the path resends `{ ...existingMetadataForShowcase, showcase: showcaseUpdateMeta }` — every sibling key on the existing metadata survives.
- **Absent meta.showcase behavior:** if `meta.showcase` is absent, the Showcase branch is not entered, so existing `metadata.showcase` is left intact (the non-recipe branch only runs when neither reader nor showcase applies). **Caveat / watch item:** as with Reader today, a non-recipe edit branch rebuilds aesthetic-only metadata; this is moot for Showcase verses because the guard makes their edits flow through the Showcase branch. (See §18.)
- **Resource validation:** changed `resourceIds`/`coverResourceId` re-validated via `resolveShowcaseResourceIds`.
- **Update RPC replacement concern:** explicitly handled by resending the full merged metadata object (same technique Reader uses).
- **Feed V2:** `...(showcaseUpdateMeta ? SHOWCASE_FEED_V2 : {})` keeps the work image-dominant on every edit.

## 10. Feed List Projection
`getFeed` (`verseService.js`):
- **Top-level showcase projection:** for Showcase verses (`isShowcaseManifest(manifest)`), each page item is passed through `enrichShowcaseFeedItemsMetadata`, attaching a sanitized top-level `item.showcase` (from `projectShowcaseMetadata`).
- **Visibility projection:** the same enricher batch-fetches `metadata` + `visibility` from `rora_posts` (the feed-pool RPC omits both) and attaches `visibility` so the owner UI / share guard can distinguish public/member/private.
- **Metadata enrichment behavior:** raw `metadata` is also attached (parity with Reader) so the frontend adapter has projection → raw fallback.
- **Safety constraints:** projection exposes only ids + scalar metadata; no signed URLs / storage keys. Non-Showcase feeds take the existing `items` branch with **no extra query** and an identical payload.

## 11. Feed Item Projection
`getFeedItem` (`verseService.js`):
- **Top-level showcase projection:** for Showcase verses, `showcaseItemPatch` adds `showcase` (from `projectShowcaseMetadata`).
- **Metadata/visibility behavior:** the patch also carries raw `metadata` and `visibility` (fetched via `fetchPostMetadataById`), needed by the future Work View and the public/private share guard.
- **Future focusPostId readiness:** this is exactly the data a Phase 3 `ShowcaseWorkView` opened via `focusPostId` needs (projection + raw metadata + visibility), mirroring how Reader View consumes the Reader patch. Recipes are mutually exclusive, so at most one of `readerItemPatch`/`showcaseItemPatch` is non-null.

## 12. Resource Validation
- **resourceIds behavior:** normalized (trim/dedupe/cap 50), then validated same-verse via `resolveShowcaseResourceIds` → injected `listResourcesForVerse`. Missing/cross-verse ids are dropped (returned in `droppedResourceIds`), never persisted as valid attachments.
- **coverResourceId behavior:** validated to a same-verse resource or coerced to `null` (`coverDropped` flag set when a supplied cover is rejected).
- **Same-verse validation:** reuses the Reader injected-validator pattern; the helper itself is DB-free and unit-tested with a fake lister.
- **Private/member resource behavior:** a private/member resource that *belongs to the verse* is allowed to be stored as an attachment id — same-verse validation is **not** viewer access control. Resource Core still gates who can mint a signed URL.
- **URL/signature leak protection:** validation and projection only ever handle ids; no URL/signature/storage key is read or emitted. Fail-closed: if the lister throws (e.g. malformed uuid rejecting the IN-list batch), the whole batch is dropped rather than risking a silent cross-verse attach or a 500.

## 13. Share Enrichment
`buildVersePostPayload` (`shareService.js`):
- **Title behavior:** a public Showcase work prefers `metadata.showcase.title` for the share title and slug (via `buildShowcaseShareFields`).
- **Statement/description behavior:** prefers `metadata.showcase.statement` for the description, falling back to post text, then a `"Showcase work on Rora"` default.
- **Cover/media behavior:** **deferred.** `previewImage` continues to use the post's existing media (`pickPreviewImage`). Cover-resource share images would require minting a signed URL from a possibly-private resource inside the share builder — higher risk — so per the brief it is deferred (title/statement only this phase).
- **Public/private guard behavior:** unchanged. `isVersePostShareable` (upstream) blocks non-public verse posts, so `buildVersePostPayload` is only reached for public works — private/member works are never enriched or publicly shared.
- **Reader/non-Reader regression safety:** the enrichment was refactored into a single mutually-exclusive `recipeShare` object; Reader's resulting title/description/slug/fallback strings are byte-for-byte identical to before, and non-recipe posts keep the creator/text fallback. Verified by `readerMetadataContract.mjs` (59/59) and manual diff review of the title/description expressions.

## 14. Tests Added / Updated
- **`backend-logic/tests/showcaseMetadataContract.mjs`** — pure-helper behavior. Proves: create normalization/defaults, required/missing-title, unknown-key strip, caps/clamping, featured/displayOrder/publishedAt coercion, dedupe, update merge-preserve + sibling preserve + clear-by-empty, same-verse resolve (keep/drop/cover/fail-closed/missing-dep), safe projection + no URL/storage leak, share title/statement, manifest/instance guards (incl. reader≠showcase), `SHOWCASE_FEED_V2` shape. **Result: 106/106 passed.**
- **`backend-logic/tests/showcaseBackendWiringContract.mjs`** — source-guard assertions that the helper is consulted in create/update/feed-list/feed-item/share **under the manifest guard** (full behavior wiring test needs a Phase 2 compiled manifest). **Result: 8/8 passed.**
- **`backend-logic/tests/readerMetadataContract.mjs`** — regression (unchanged file). **Result: 59/59 passed.**

## 15. Commands Run
- `node tests/showcaseMetadataContract.mjs` → `106/106 passed` (exit 0). Proves the metadata contract behavior. No DB needed.
- `node tests/showcaseBackendWiringContract.mjs` → `8/8 passed` (exit 0). Proves the guarded service/share wiring at source level. Limitation: source-level, not a live request (Phase 2 prerequisite).
- `node tests/readerMetadataContract.mjs` → `59/59 passed` (exit 0). Proves Reader contract unregressed.
- `npm run check:syntax` → exit 0. Proves `verseService.js`/`shareService.js` (+ all listed entrypoints) parse. (Plus `node --check` on the new helper + shareService → OK.)
- `node tests/builderCatalogCompilerConsistency.mjs` → `99/99 passed`. Proves the recipe was **not** leaked into the catalog/compiler (hard non-goal honored).
- `node tests/resourcePacksContract.mjs` → `45/45 passed`. Proves resource-pack contract unaffected.
- **Not run:** any live Showcase E2E (no live `showcase_wall` manifest until Phase 2); frontend build (no frontend files changed).

## 16. Exact Files Changed
- **NEW `backend-logic/verseArch/recipes/showcaseMetadata.js`** — the DB-free Showcase metadata helper (normalize/merge/resolve/project/share/guards/constants).
- **EDIT `backend-logic/verseArch/verseService.js`** — (a) import the helper; (b) `isShowcaseVerseContext` guard + `enrichShowcaseFeedItemsMetadata`; (c) feed-list projection branch; (d) feed-item `showcaseItemPatch` + response spread; (e) create-path guarded preservation + `SHOWCASE_FEED_V2`; (f) update-path guarded merge-preservation + `SHOWCASE_FEED_V2`.
- **EDIT `backend-logic/shareArch/shareService.js`** — import `buildShowcaseShareFields`; recipe-aware `recipeShare` enrichment in `buildVersePostPayload`.
- **NEW `backend-logic/tests/showcaseMetadataContract.mjs`** — behavior contract.
- **NEW `backend-logic/tests/showcaseBackendWiringContract.mjs`** — source-guard wiring contract.
- **NEW `docs/recipes/showcase-wall/reports/phase1_backend_data_contract_report.md`** — this report.

## 17. Deferred / Not Done
- **Live proof:** deferred — no compiled `showcase_wall` manifest exists until Phase 2, so a guarded create/update/feed/share live round-trip cannot run yet. Run `showcaseBackendDataContractLiveProof.mjs` (to be authored) after Phase 2 exposes the recipe, or in Phase 5, against a controlled Showcase recipe instance. (`Needs live verification`.)
- **Catalog/compiler exposure:** intentionally NOT done (Phase 2). No `diversityCatalog.cjs`/`compiler.cjs`/`builderPresentationCatalog.cjs`/`blockPayload.js` changes.
- **Frontend surface:** NOT done (Phase 3) — no `ShowcaseWallBlock`, Work View, composer, adapter, materials shelf.
- **Command provider:** NOT done (Phase 4).
- **Resource pack:** NOT done — `showcase-wall-starter-kit` deferred to a later phase.
- **Share cover image:** deferred (title/statement implemented; cover-resource signed-URL preview is higher risk — §13).
- **Edge case — order:** the blueprint's *ordering* rule (featured → displayOrder → publishedAt) is a frontend/adapter concern (Phase 3); Phase 1 only persists/normalizes the fields it needs.

## 18. Risks / Watch Items
- **Live verification gap** — *Severity: medium.* Why: in-memory contract green ≠ real-DB green (Reader's own Phase 4 caught a feed-pool metadata/visibility omission live). Handling: run the live proof once Phase 2 exposes the recipe; explicitly verify both `/verses/feed` (list) and `/verses/feed/item` return the `showcase` projection + `visibility` on a real verse. Phase: 2 or 5.
- **Feed-V2 casing** — *Severity: low (mitigated).* Why: a snake_case `SHOWCASE_FEED_V2` would silently fail to force gallery semantics. Handling: camelCase chosen to match `sharedModels` consumption; documented + asserted in the contract test. Phase: closed.
- **Update non-recipe branch** — *Severity: low.* Why: the generic update branch still rebuilds aesthetic-only metadata, but Showcase-verse edits never hit it (guard routes them to the merge branch). Handling: monitor if a future path edits a Showcase post outside `updateAestheticPost`. Phase: watch.
- **Cover share leak (if implemented later)** — *Severity: medium.* Why: minting a signed URL for a possibly-private cover inside the public share builder could leak access. Handling: keep deferred; if added, gate on public visibility + Resource Core access. Phase: later.
- **Resource fail-closed UX** — *Severity: low.* Why: a malformed id silently drops the whole batch. Handling: acceptable for safety; frontend should validate ids before submit. Phase: 3.

## 19. Acceptance Gate Status
1. Required docs/reports read or missing paths documented — **passed**.
2. Phase 0 report read — **passed**.
3. Reader backend pattern inspected — **passed**.
4. `showcaseMetadata.js` helper exists — **passed**.
5. normalizes valid metadata — **passed** (contract test).
6. strips unknown keys — **passed**.
7. enforces length caps — **passed**.
8. handles missing/invalid title safely — **passed**.
9. featured/displayOrder/publishedAt normalize correctly — **passed**.
10. resourceIds dedupe + same-verse validate — **passed**.
11. coverResourceId validates same-verse — **passed**.
12. Non-Showcase verses cannot persist incoming meta.showcase — **passed** (guard + tests).
13. Showcase create preserves metadata.showcase — **passed**.
14. Showcase update merge-preserves metadata.showcase — **passed**.
15. Update without meta.showcase does not wipe — **passed** (branch not entered).
16. Sibling metadata keys preserved — **passed** (full-object resend).
17. Feed list exposes safe top-level showcase projection — **passed**.
18. Feed item exposes safe top-level showcase projection — **passed**.
19. Visibility for UI/share guard available — **passed** (enricher + item patch).
20. Projection does not expose signed/private URLs/storage internals — **passed** (test asserts no leak).
21. Share title/description uses Showcase fields — **passed** (cover deferred).
22. Reader metadata behavior still passes — **passed** (59/59).
23. Non-Reader/non-Showcase behavior not intentionally changed — **passed**.
24. No SQL/migration used — **passed**.
25. No new table — **passed**.
26. No new Resource Core scope — **passed**.
27. Required backend tests pass — **passed**.
28. Backend syntax check passes — **passed**.
29. Phase 1 report written — **passed**.
- **Partial/not tested:** live E2E of the guarded paths — **not tested** (deferred; needs Phase 2 manifest). All other gates passed.

## 20. Handoff Packet For Phase 2
**Objective:** expose `gallery_showcase.showcase_wall` through the catalog/compiler so the (now-proven) backend data contract becomes reachable by a real verse — then a live proof can run.

**Start here:**
- Add the recipe overlay `gallery_showcase.recipes.showcase_wall` to `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` (mirror Reader/Hearth/Open-Hours overlay shape). The recipe key **must** be exactly `showcase_wall` and archetype `gallery_showcase` — that is what `isShowcaseManifest`/`isShowcaseRecipeInstance` (already shipped) check.
- Force gallery presentation defaults (don't inherit the archetype's `minimal` list/stack); bind `contentFamily: image_dominant`, `metadataPath: metadata.showcase`, `resourceScope: verse`, `shellKind: showcaseWall`, no social chrome.
- `compiler.cjs`: add an `isShowcaseRecipe` branch (parallel to `isReaderRecipe`) so `routeMode: gallery` + recipe `showcase_wall` emits a `showcaseWall` feature instead of the generic cloned feed; ensure the compiled manifest exposes `recipe.key = "showcase_wall"` (the guard depends on it).
- `builderPresentationCatalog.cjs`: flip Showcase Wall roadmap planned → implemented; add work-first copy + capabilities (`showcaseWorks`, `materialsShelf`). Audit `rora-frontend/src/verseBuilderCatalog.js` static fallback.

**Already done in Phase 1 (Phase 2 can rely on it):** `metadata.showcase` is normalized/validated/preserved on create+update, projected on feed-list + feed-item as top-level `showcase` (+ `visibility`), same-verse resource-validated, and used for public share title/statement — **all gated on `manifest.recipe.key === "showcase_wall"`**. The instant Phase 2's compiled manifest carries that key, every Phase 1 path activates with no further backend change. After Phase 2, author + run `backend-logic/scripts/showcaseBackendDataContractLiveProof.mjs` (adapt `readerBackendDataContractLiveProof.mjs`) to live-verify create/update/feed-item/feed-list/share/resource validation, self-cleaning, zero residue.

**Do not:** add new tables/migrations/scopes; build the frontend wall; add commands. Those are Phases 3–4.
