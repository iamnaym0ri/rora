# Collection Atlas Recipe Phase 1 Backend / Data Contract Report

## 0. Phase Context
- **Recipe:** `boards_collections.collection_atlas` (Collection Atlas)
- **Phase:** Phase 1 — Backend / Data Contract
- **Date:** 2026-07-04
- **Executor:** Claude Code
- **Branch / commit:** `main` @ `3832c64d` (pre-change HEAD; Phase 1 changes uncommitted in working tree)
- **Source docs read:**
  - `docs/blueprint.md` (Collection Atlas Implementation Blueprint — the required `collection-atlas/blueprint.md`/`designSpecs.html` live at repo-root `docs/blueprint.md` + `docs/designSpecs.html`)
  - `docs/parking3.md` (this phase brief)
  - `docs/recipes/boards-collections/reports/phase0_preflight_audit.md`
  - `docs/recipes/boards-collections/reports/phase_minus1a_archetype_systems_recon.md` / `phase_minus1b_collection_atlas_deep_fit_audit.md` (context)
  - Source precedent: `backend-logic/verseArch/recipes/readerMetadata.js`, `showcaseMetadata.js`, `verseService.js`, `shareArch/shareService.js`, plus the Reader/Showcase contract tests.
- **Files changed:**
  - **NEW** `backend-logic/verseArch/recipes/collectionAtlasMetadata.js`
  - **MOD** `backend-logic/verseArch/verseService.js`
  - **MOD** `backend-logic/shareArch/shareService.js`
  - **NEW** `backend-logic/tests/collectionAtlasMetadataContract.mjs`
  - **NEW** `backend-logic/tests/collectionAtlasBackendWiringContract.mjs`
  - **NEW** this report
- **Tests run:** new metadata contract (160/160), new wiring contract (20/20), Reader metadata (59/59), Showcase metadata (106/106), Showcase wiring (8/8); `node --check` on all three source files.

## 1. Executive Verdict
- **Overall status:** ✅ PASS — Phase 1 backend/data contract complete.
- **Backend contract status:** Complete. `collectionAtlasMetadata.js` implements the full §3 shape + limits.
- **Metadata persistence:** `metadata.collectionAtlas` persisted on create; merge-preserved on update; siblings + media preserved.
- **Feed projection:** Top-level `collectionAtlas` + raw `metadata` + `visibility` on both feed list and feed item, Atlas verses only.
- **Resource validation:** Same-verse via injected lookup; **fail-closed + reject (400)** on any foreign/missing/archived/unverifiable ID (stricter than Reader/Showcase).
- **Share enrichment:** verse-post payload prefers Atlas title → note → sourceLabel. No new share type.
- **New tables/scopes:** None. No SQL, no migrations, no new scopes, no new routes.
- **Biggest blocker:** None functional. Full end-to-end behavior can only be exercised once Phase 2 compiles a `collection_atlas` manifest; until then the guarded paths are proven by source-level wiring assertions (same posture Showcase Phase 1 used).
- **Recommendation:** Proceed to Phase 2 (Catalog / Compiler Foundation, Codex).

## 2. Implementation Summary
Added a pure, DB-free metadata helper (`collectionAtlasMetadata.js`) modeled exactly on `readerMetadata.js` / `showcaseMetadata.js`, then wired it into the four existing recipe seams in `verseService.js` (context guard, create branch, update branch, feed-list + feed-item enrichment) and the verse-post share builder in `shareService.js`. All Atlas handling sits **behind the server-side manifest guard** (`isCollectionAtlasVerseContext` → `ensureManifest`), so non-Atlas posts/feeds/shares are byte-identical to before. No catalog/compiler/frontend/command/pack files were touched.

## 3. collectionAtlasMetadata.js Contract
**Exports (all required + recommended):**
`normalizeCollectionAtlasMetadata`, `mergeCollectionAtlasMetadata`, `resolveCollectionAtlasResourceIds`, `projectCollectionAtlasMetadata`, `buildCollectionAtlasShareFields`, `isCollectionAtlasManifest`, `isCollectionAtlasRecipeInstance`, `COLLECTION_ATLAS_FEED_V2`, `COLLECTION_ATLAS_METADATA_LIMITS`, `COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES`, plus `COLLECTION_ATLAS_RECIPE_KEY`, `COLLECTION_ATLAS_ARCHETYPE_KEY`, `COLLECTION_ATLAS_FIELD_KEYS`, `COLLECTION_ATLAS_KIND`, `dedupeResourceIds`, `slugifySectionKey`.

**Metadata shape** (exactly the 16 keys in `COLLECTION_ATLAS_FIELD_KEYS`): `kind, title, note, sectionKey, sectionLabel, tags, sourceType, sourceLabel, sourceUrl, credit, capturedAt, featured, pinned, sortIndex, resourceIds, coverResourceId`.

**Limits / normalization:**
- `kind` — constant `"entry"`, always emitted.
- `title` — required on create (error if empty); inherited on update; trim; clamp 200.
- `note` — optional; trim; clamp 1200; empty clears.
- `sectionKey` — slug-safe (`slugifySectionKey`), clamp 80, default `"uncategorized"`; derived from `sectionLabel` when key omitted.
- `sectionLabel` — trim; clamp 120; derived from `sectionKey` (title-cased) when omitted.
- `tags` — trim, drop blanks, dedupe case-insensitively (first casing kept), cap 16, cap 40 chars each.
- `sourceType` — enum of 10 (`note, link, text, image, file, pdf, resource, saved, reference, other`); default `note`; unknown → `other`. (`text`/`pdf` included per Phase 0 widening.)
- `sourceLabel` — optional/null; clamp 160.
- `sourceUrl` — optional/null; **`http`/`https` only** via `new URL()`; invalid scheme/malformed pushes a field error → 400; clamp 2000.
- `credit` — optional/null; clamp 160.
- `capturedAt` — ISO; default now on create, preserved on update; **malformed explicit value → error (400)**; absent/empty inherits/defaults.
- `featured` / `pinned` — boolean coercion; default false.
- `sortIndex` — finite number or null.
- `resourceIds` — unique, cap 50 (shape only here).
- `coverResourceId` — id-or-null (shape only here).
- **Unknown keys** — structurally stripped (normalize only ever writes known keys).

**Merge behavior:** `mergeCollectionAtlasMetadata(existing, incoming)` = update-mode normalize. Absent fields inherit from existing; explicit empty (`""`, `[]`, `null`) clears; `title`/`capturedAt`/`resourceIds`/`coverResourceId`/section/tags all preserved when omitted.

**Projection:** `projectCollectionAtlasMetadata` returns only the 16 safe display fields, resource **IDs only** — never signed URLs, storage keys, bucket names, or resource bodies. Returns null for non-Atlas metadata. Hostile injected keys (`signedUrl`, `storageKey`, `bucket`, `resourceBody`) proven stripped.

**Share fields:** `buildCollectionAtlasShareFields` → `{ title, note, sourceLabel, sourceType }` for Atlas entries with a title, else null. No resource data.

**Guards:** `isCollectionAtlasManifest` true only for `recipe.key === "collection_atlas"`; `isCollectionAtlasRecipeInstance` requires both `recipe_key` and `archetype_key === "boards_collections"`.

## 4. verseService Wiring
- **Import:** `normalizeCollectionAtlasMetadata`, `resolveCollectionAtlasResourceIds`, `projectCollectionAtlasMetadata`, `isCollectionAtlasManifest`, `COLLECTION_ATLAS_FEED_V2` from `./recipes/collectionAtlasMetadata.js` (next to Reader/Showcase imports).
- **Guard:** `isCollectionAtlasVerseContext(ctx)` → `ensureManifest(ctx)` → `isCollectionAtlasManifest(manifest)`. Reads the persisted compiled manifest only; never trusts client recipe key. Predefined verses (null manifest) are never Atlas.
- **Create (`createAestheticPost`):** parses `meta.collectionAtlas`; only enters the branch behind the guard; normalizes (400 on `COLLECTION_ATLAS_METADATA_INVALID`); resolves same-verse resources and **rejects with 400 `COLLECTION_ATLAS_RESOURCE_INVALID` if any id was dropped** (fail-closed reject, not silent drop); persists under `metadata.collectionAtlas`; forces `COLLECTION_ATLAS_FEED_V2`; preserves aesthetic sibling metadata. The generic no-content guard was widened to `!readerMeta && !collectionAtlasMeta` so a valid title/note-first Atlas entry is accepted even without media (least-invasive; mirrors the Reader precedent; composer still sends `caption = note || title`).
- **Update (`updateAestheticPost`):** reads the existing row, merges `metadata.collectionAtlas` via `existingCollectionAtlas`, inherits title, preserves `capturedAt`/resources/section/tags/siblings; re-resolves resources with the same fail-closed 400; rebuilds the full metadata object (`{ ...existingMetadataForAtlas, collectionAtlas: collectionAtlasUpdateMeta }`) since the update RPC replaces the whole column; re-forces `COLLECTION_ATLAS_FEED_V2`. An update that omits `meta.collectionAtlas` never enters the branch and leaves existing metadata intact.
- **Feed list:** dispatch chain extended → `isCollectionAtlasManifest(manifest) ? enrichCollectionAtlasFeedItemsMetadata(items) : …`. Enrichment batch-fetches `metadata`+`visibility` and attaches top-level `collectionAtlas` (projection), `metadata`, `visibility`.
- **Feed item:** `collectionAtlasItemPatch` behind `isCollectionAtlasVerseContext`; attaches `metadata`, `visibility`, top-level `collectionAtlas`; spread into the whitelisted post response.
- **Mutual exclusivity:** Reader/Showcase/Atlas branches are ternary-chained; at most one fires.

## 5. shareService Wiring
- Imported `buildCollectionAtlasShareFields`.
- In `buildVersePostPayload`, added `atlasShare` to the `recipeShare` chain: `readerShare → showcaseShare → atlasShare → null`. Atlas maps to `{ title: atlasShare.title, summary: atlasShare.note || atlasShare.sourceLabel, fallback: "Collection Atlas entry on Rora" }`, feeding the existing `title`/`description`/`slug` derivation.
- **Unchanged:** public/private shareability gates (`isVersePostShareable` upstream — only public posts reach the builder), destination routing, legacy board share, share types. No new share type. No resource/signed-URL/storage data included.

## 6. Resource Safety
- Same-verse validation is delegated to `resolveCollectionAtlasResourceIds`, which uses the **injected** `listResourcesForVerse` (no DB in the helper). It confirms each id exists + belongs to the verse + is active/moderation-clean; visibility is intentionally not filtered here (Resource Core gates who can open a private/member resource — attachment ≠ access).
- **Fail-closed:** a throwing/malformed batch drops the whole set and reports it dropped. The create/update path converts **any** dropped id into a 400 (`COLLECTION_ATLAS_RESOURCE_INVALID`) — Collection Atlas never persists a foreign/missing/archived/unverifiable reference, and (unlike Reader/Showcase which silently keep the safe subset) surfaces a clear validation failure per blueprint §3.
- **Projection excludes:** signed URLs, storage keys, bucket names, private resource bodies, and any private resource metadata — only resource IDs are ever emitted. Proven by the projection leak test.

## 7. Compatibility / Regression Notes
- **Reader:** metadata + wiring untouched; `readerMetadataContract` 59/59; imports/branches asserted still present.
- **Showcase:** metadata + wiring untouched; `showcaseMetadataContract` 106/106; `showcaseBackendWiringContract` 8/8.
- **Generic aesthetic posts:** `meta.collectionAtlas` is only ever read behind `isCollectionAtlasVerseContext`; a generic/Reader/Showcase verse ignores it entirely and keeps the legacy aesthetic-only metadata shape and the standard content requirement. Non-recipe feed/item/share payloads are byte-identical (no extra query fires).
- **Feed V2 casing:** `COLLECTION_ATLAS_FEED_V2` is camelCase to match how `createVersePost`/`pickFeedV2Fields` consume the keys (documented; mirrors `SHOWCASE_FEED_V2`).

## 8. Tests
```
node backend-logic/tests/collectionAtlasMetadataContract.mjs      → 160/160 passed
node backend-logic/tests/collectionAtlasBackendWiringContract.mjs  → 20/20 passed
node backend-logic/tests/readerMetadataContract.mjs                → 59/59 passed
node backend-logic/tests/showcaseMetadataContract.mjs              → 106/106 passed
node backend-logic/tests/showcaseBackendWiringContract.mjs         → 8/8 passed
node --check backend-logic/verseArch/recipes/collectionAtlasMetadata.js  → OK
node --check backend-logic/verseArch/verseService.js                     → OK
node --check backend-logic/shareArch/shareService.js                     → OK
```
Metadata contract covers: create defaults, required title, caps/clamps, section derivation (both directions), tags dedupe/cap, sourceType enum incl. `text`/`pdf`, sourceUrl accept/reject matrix, capturedAt default/preserve/reject, boolean/sortIndex coercion, unknown-key stripping, merge preserve/clear, resource same-verse keep/drop/dedupe/cover/fail-closed/missing-dep-throw, projection leak-proof, share builder, guards, Feed V2 shape. Wiring contract asserts every seam + no-regression + Phase-1-forbidden files carry no `collection_atlas` declaration.

## 9. Acceptance Gates
All 38 Phase 1 gates in `docs/parking3.md` §"Phase 1 Acceptance Gates":
1–18 (helper): **PASS** — exists, pure/DB-free (injected lookup only), all required exports, shape matches, create requires title, update inherits title, invalid sourceUrl rejects, unknown sourceType → other, tags normalize/cap, section derivation, capturedAt default/preserve, boolean/sortIndex, resourceIds + coverResourceId same-verse, unsafe not persisted, projection safe/IDs-only, no URL/storage/bucket/body leak, share prefers Atlas fields.
19–29 (wiring): **PASS** — verseService imports helper; create accepts `meta.collectionAtlas` only behind guard; persists `metadata.collectionAtlas`; forces text_image/masonry/contextual; supports text/title/note-first entry; update merge-preserves; preserves unrelated metadata; feed list + item return `collectionAtlas`/`metadata`/`visibility`; shareService enriches public verse-post; private/member share still blocked by existing gates.
30–32 (regression): **PASS** — Reader + Showcase metadata + Showcase wiring tests green.
33–36 (scope): **PASS** — no catalog/compiler, frontend, command/setup/pack, or SQL/migration/table/scope/route/share-type changes.
37–38 (docs): **PASS** — report + Phase 2 handoff below.

## 10. Known Deferrals
Catalog/compiler recipe declaration + `/board → collectionAtlas` branch, `collectionAtlas` block registration + full-bleed allowlist, frontend product surface (adapter/views/plates/ledger/cabinet/composer), command provider + runtime bridge, data-backed setup tasks, `collection-atlas-starter-kit` resource pack, `focusPostId` frontend capture/guard, saved import, legacy `verse_boards` import, section sharing, drag/drop ordering, Variant Layer / permission-model evolution, command panel evolution — all out of Phase 1 scope.

## 11. Phase 2 Handoff Packet (for Codex)
- **Recipe identity:** `archetype: boards_collections`, `recipeKey: collection_atlas`, `metadataPath: metadata.collectionAtlas`, `projectionKey: collectionAtlas`, `resourceScope: verse.library ({scopeType:"verse", scopeId:null})`, Feed V2 = `{ contentFamily: "text_image", layoutFamily: "masonry", focusMode: "contextual" }` (camelCase — importable as `COLLECTION_ATLAS_FEED_V2`).
- **Guard contract:** backend recognizes Atlas via `isCollectionAtlasManifest(manifest)` = `manifest.recipe.key === "collection_atlas"`. Phase 2 must compile a manifest whose `recipe.key` is exactly `collection_atlas` (and set `manifest.runtime.defaultSurface = "board"`), or none of the Phase 1 create/update/feed/share paths activate.
- **`/board` branch:** add `isCollectionAtlasRecipe` parallel to Reader/Showcase; emit the full-bleed `collectionAtlas` block only; **suppress** `grungeBoard` + generic recent-post feed + discovery rails for this recipe; base `boards_collections` must still emit `grungeBoard`.
- **Command panel capabilities** (blueprint §6): explicit set with `setup/design/stats/resources/recipe/owner/moderation/support/verse/diagnostics = true`, channel/chat/gathering/discovery = false.
- **Metadata is ready now:** posts created in an Atlas verse already round-trip `metadata.collectionAtlas` + forced Feed V2; feed list/item already project `collectionAtlas`. Phase 3 frontend should read in order `item.collectionAtlas` → `item.metadata?.collectionAtlas` → generic post fields.
- **Composer contract:** send `caption = note || title` (no metadata-only create relied upon); attach resources by ID (same-verse, ≤50) — any invalid id returns 400 `COLLECTION_ATLAS_RESOURCE_INVALID`.
- **Do not** add new tables/scopes/routes/share types; reuse `verse.library` + `verse-post` share + `focusPostId`.
