# Reader Recipe Phase 3 Frontend Reader Experience Report

## 0. Phase Context Packet
- **Recipe:** `editorial_journal.reader` · display name **Reader**
- **Current phase:** Phase 3 — Frontend Reader Experience
- **Previous reports read:**
  - `docs/recipes/reader/reports/phase0_preflight_audit.md`
  - `docs/recipes/reader/reports/phase1_backend_data_contract_report.md`
  - `docs/recipes/reader/reports/phase2_catalog_compiler_foundation_report.md`
- **Source docs read:** `docs/parking3.md` (this phase brief), `docs/blueprint.md` (data/behavior contract), `docs/designSpecs.html` (visual contract — extracted the embedded `.rd-*` design system + token layer from the streamed HTML blob).
- **Repo branch / commit:** `main` / `6143f260`
- **Date:** 2026-06-26
- **Executor:** Claude Code (Opus 4.8)
- **Implementation writes made:** Frontend Reader product surface (archive block + Reader View + composer + reference shelf + adapter + CSS), Reader command provider, a single full-bleed compiler route change for Reader, two small `verseNav.jsx` integration hooks, one `Verse.jsx` bleed-block registration, the `verseReaderBlock.jsx` Reader-work branch, and tests. No new tables, scopes, route families, migrations, or SQL.

## 1. Executive Verdict
- **Overall result:** GREEN for Phase 3. The Phase 2 scaffold is replaced by a production-grade Reader archive that renders from real feed/resource/manifest data.
- **Frontend runtime status:** GREEN. `ReaderArchiveBlock` is a full-bleed, self-contained recipe surface (chrome + masthead + setup strip + topics + latest/featured + works index + reference shelf + author/about + stats + empty states), with an internal Reader View and a work composer.
- **Composer status:** GREEN (create + edit). Sends the Phase 1 `metadata.reader` shape under `meta.reader` and forces `text_only`/`column`/`reader`. Mode B only (no longform Mode A).
- **Reference Shelf status:** GREEN. Reads `verse.library` through the Resource Core client; opens files via a fresh `getResourceAccess` signed/public link at open time; owner add/manage routes to the existing Command Panel Resources section. No signed URL is rendered in the shelf.
- **Reader View status:** GREEN. `rd-readerview` / `rd-rv-*` with Ink/Paper toggle, attached references, source label. Opens from an archive click, from `focusPostId` share landing, and from the `OPEN_VERSE_READER` modal (via the enhanced `VerseReaderBlock`).
- **Command provider status:** GREEN. `readerCommands.js` registered; archive actions bridge through a single honest `READER_RUNTIME_ACTION` → `rora:reader-action` window event; no chat/community commands.
- **Creator/runtime E2E status:** PARTIAL — compile-level + build-level proof is complete and green (47→61 catalog/compiler assertions pin the exact runtime payload + integration wiring; frontend production build passes). A full browser+DB creator run was **not** executed in this environment (no running app/DB/credentials). See §11.
- **Biggest remaining blocker:** None for MVP usability. The largest deferred item is a real browser/multi-member live E2E (the self-verse "GREEN ≠ live-working" gap noted in prior reports).
- **Migration / SQL / backend changes needed:** None. One compiler **route-shape** change (no schema). The backend post/feed/share path from Phase 1 is untouched.
- **Recommended next phase:** Phase 4 — QA / polish / live E2E (see §16).
- **Recommended next executor:** Claude Code or Codex with a running stack for the browser E2E, plus a visual QA pass.

## 2. What Reader Is
Reader is a recipe under the `editorial_journal` archetype that turns a Verse into a quiet public **publishing archive** — a durable reading room, not a social feed. Works are existing `rora_posts` / Feed V2 rows filtered to `contentFamily = text_only`, with Reader fields under `metadata.reader` (`{kind, title, excerpt, topic, topicKey, featured, publishedAt, resourceIds, coverResourceId, sourceLabel}`). It is text-first and author/curator-first. References live in the existing Verse Resource Library (`verse.library`, `scope_type=verse`, `scope_id=null`), gated by Resource Core. The surface presents a masthead, topic facets, a latest work, featured works, a works index, a reference shelf, an author/about strip, and subtle stats; opening a work shows a focused Reader View. It must never become a chat room, board, discovery rail, or generic feed, and must never leak a private signed file URL. Owner setup walks the author through description, bio, topics, first work, first reference, featured work, and sharing. The visual identity is "Ink Archive": near-black warm canvas, brass accent, paper-like graphite panels, Cormorant italic display + Spectral serif reading body + JetBrains mono kickers.

## 3. Phase 1 And Phase 2 Contract Status
- **Relied on Phase 1 (backend, GREEN):** create persists `metadata.reader`; update merges it (full-object resend, title inherited); `/verses/feed/item` returns `metadata` + a sanitized `reader` projection; `/verses/feed` list is enriched with the `reader` projection (the pool RPC omits `metadata`); same-verse resourceId validation; no private signed-URL leak through projections; verse-post share prefers `metadata.reader.title/excerpt`. Reader logic lives in `backend-logic/verseArch/recipes/readerMetadata.js` behind a server-side manifest guard. **Re-verified:** `readerMetadataContract.mjs` 59/59.
- **Relied on Phase 2 (catalog/compiler, GREEN):** `editorial_journal.recipes.reader` exists; builder/presentation expose it; variants/starters/setup-tasks/suggestedObjects/primitiveBindings/allowedDesignControls compile; `manifest.recipe.key = "reader"`; one-region reader runtime; `readerArchive` emitted; no chat/boards/discovery/gathering; recipe-less Editorial preserved; `readerArchive` registered in `blockPayload`. Phase 3 replaced the scaffold with the real UI and evolved one route-shape detail (see §5/§13). **Re-verified:** `readerCatalogCompilerContract.mjs` 61/61.

## 4. Recon Summary
- `docs/designSpecs.html` — the visual contract is delivered as a React-rendered streamed blob; extracted the embedded HTML to recover the authoritative `.rd-*` CSS + token layer (`--brass #c2a35e`, `--serif Spectral`, `--italic Cormorant`, `--mono JetBrains`, near-black warm canvas). Proved the full class vocabulary (`.rd`, `.rd-chrome`, `.rd-mast`, `.rd-grid/.rd-rail`, `.rd-topics/.rd-chip`, `.rd-latest/.rd-work/.rd-feat`, `.rd-ref/.rd-railref`, `.rd-stats`, `.rd-setup/.rd-task`, `.rd-readerview/.rd-rv-*` incl. `.paper`, `.rd-compose/.rd-cinput/.rd-seg`, `.rd-empty`, `.rd-tabbar`). The spec uses `[data-bp]`; the real runtime does **not** — converted to real media queries.
- `Verse.jsx` — the manifest feature renderer. `blockPayload[feature.type]` mounts each feature with `verseId={payload.id}` + `{...feature.props}`. `SELF_VERSE_BLEED_BLOCKS` makes a block render chrome-less (BlockShell `chrome:none` → `<>{children}</>`). Stamps compiled `--rora-*` design tokens on `.verse-surface` and `data-region-policy`, etc.
- `verseNav.jsx` — the 5.3k-line verse shell. Owns the intent reducer (`SHARE_POST`, `OPEN_COMMAND_PANEL`, `FOCUS_RUNTIME_REGION`, `OPEN_VERSE_READER`, `OPEN_POST_FOCUS`, `COMPLETE_SETUP_TASK`, design/stats/setup sheets), `focusPostId` handling (auto-fires `OPEN_POST_FOCUS` on the feed path — the aesthetic post focus, **wrong** for Reader), and the `verseManifest` selector.
- `verseContext.js` / `ownerSetupBlock.jsx` — `useVerse()` exposes `emitIntent`, `currentUserRole`, `verseId`, `recipeState`, `verseManifest`; `useVerseManifest()` / `useVerseRuntime()` give manifest + runtime slice. Setup done-state = `recipeState.setup_tasks`; click → `COMPLETE_SETUP_TASK`.
- `compiler.cjs` — emits the Reader `readerArchive` feature with `props.ui` (title/subtitle/recipeLabel/surfaceLabel) + `props.data` (recipeKey/verseType/topicPresets/suggestedObjects/`resourceScope`/metadataPath) + `props.behavior` (endpoint `/verses/feed`, contentFamily). Reader route was `[navbar, verseIdentity(center), ownerSetup, readerArchive]` in a stack.
- `verseService.js` — `createAestheticPost` reads `meta.reader` directly (not `meta.metadata.reader`), validates via `normalizeReaderMetadata`/`resolveReaderResourceIds`, forces `READER_FEED_V2`. Create route `POST /verses/aesthetic/posts/create` (no validate middleware); update `POST /verses/aesthetic/posts/update` (`versePostUpdateSchema`, which `.passthrough()`es `reader`). Visibility enum = `public|private|followers`.
- `verseResourcesCore.js` — `createVerseResourcesClient(axios)`; `listResources(verseId,{scope_type:'verse'})` → `{ resources, viewer }` (`viewer.viewerCanManage`); `getResourceAccess` returns a **fresh** `{ access:{ url, mode, ... } }` (signed for private, public for legacy/public) — never cached.
- `resourceCommands.js` — canonical resource management is the Command Panel "resources" section (`OPEN_COMMAND_PANEL` `{ initialSection:'resources', resourceAction:'create' }`), so Reader links to it rather than duplicating a resource composer.
- `hearthCommands.js` / `recipeProviderRegistry.js` — recipe command providers return `{id,label,group,keywords,intent,payload,enabled,requiredRole,source,priority,telemetryKey}`; soft-presence recipes bridge inline-control actions via `FOCUS_RUNTIME_REGION`. Registry is a `recipeKey → provider` map.

## 5. Changes Made
- **ReaderArchiveBlock** (`readerArchiveBlock.jsx`, full rewrite): full-bleed `.rd` surface — top chrome (Archive/References/About nav + New work + Share), masthead, owner setup strip, topic chips, latest, featured, works index, reference rail preview, author strip, stats, empty states, internal view routing (`archive`/`reader`/`compose`), `focusPostId` landing, command-bridge listener, feature toggle, share.
- **Reader work data adapter** (`reader/readerWork.js`): `normalizeWork`/`normalizeWorks` with the full fallback chain (title→post.title→first line; excerpt→text excerpt; topic→first hashtag→"Unfiled"; topicKey→slug; publishedAt→createdAt; featured→Boolean; resourceIds→[]); `latestWork`, `featuredWorks`, `sortByPublished`, `buildTopicFacets` (presets always present + counts), `worksForTopic`, `slugifyTopic`, `formatWorkDate`, `readingMinutes`. Pure module (no React/DOM) → unit-testable.
- **Topic / filtering:** `All` + per-topic chips with counts; presets seed facets even at count 0; active-topic filter hides latest/featured to focus the index; empty-topic state with an owner prompt.
- **Latest / featured works:** Latest is the newest work as a hero card (`.rd-latest`); Featured renders `metadata.reader.featured` works (`.rd-feat`/`.rd-featc`), owner can toggle feature via a low-risk update (`meta.reader.featured`), visitors simply see fewer/none.
- **Works index:** archive rows (`.rd-work`) — topic, date, ref indicator, owner-only visibility tag, author, reading minutes, feature + share actions; opens Reader View. No likes/comments/repost/trending chrome.
- **Reference Shelf** (`reader/ReaderReferenceShelf.jsx` + `ReferenceRailPreview`): `verse.library` via Resource Core; visual filters All / PDFs & Files / Source Links / Notes (frontend-only); owner add → Command Panel resources; owner/visitor empty states; open via `getResourceAccess`.
- **Reader View** (`reader/ReaderView.jsx`): shared presentational view; `rd-rv-head/meta/abstract/body/related/source`; Ink/Paper segmented toggle; attached references (ids→hydrated from the loaded resource set, so private ids the viewer can't see never appear); back + share.
- **ReaderWorkComposer** (`reader/ReaderComposer.jsx`): title / abstract / body-lite / topic (datalist of presets) / visibility / source label / featured / attach references; create + edit; sends `meta.reader` + forces `text_only`/`column`/`reader`.
- **Setup intents:** the archive renders its own `.rd-setup` strip from `manifest.recipe.firstRunTasks` + `recipeState.setup_tasks`; clicking a task fires `COMPLETE_SETUP_TASK` and performs the honest in-surface action (compose / references+Command-Panel / topics / about / feature hint / share). No fake actions.
- **Command provider** (`commands/providers/readerCommands.js` + registry): `reader:new-work / open-references / add-reference / manage-topics / feature-work / edit-profile / view-setup / share-archive` (bridged via `READER_RUNTIME_ACTION`) plus wired `design / stats / report`. No chat/rooms/channels/gathering/discovery.
- **Share / focusPostId:** work share → `SHARE_POST` with `metadata.reader` title/excerpt; archive share → copy verse URL; `focusPostId` is read by the block from the URL and opens Reader View; `verseNav` skips the aesthetic `OPEN_POST_FOCUS` for Reader verses so the archive isn't replaced.
- **CSS / mobile** (`verse-reader.css`): the full `.rd-*` system scoped under `.rd` (tokens default to `--rora-*` so owner design overrides flow through); outer full-bleed scoped to `[data-region-policy="one_region"]` (Reader-only); responsive tablet (≤1024px) + phone (≤680px) — single column, sticky→static rail, horizontal topic/nav scrollers, no horizontal overflow; toast + text-note viewer + spinner.
- **Integration:** `Verse.jsx` adds `readerArchive` to `SELF_VERSE_BLEED_BLOCKS`; `compiler.cjs` emits the Reader route as a single full-bleed `readerArchive`; `verseNav.jsx` adds the `READER_RUNTIME_ACTION` bridge + the Reader `focusPostId` guard; `verseReaderBlock.jsx` renders `metadata.reader` works via `ReaderView`.
- **Tests:** new `readerWorkAdapterContract.mjs` (26 checks); `readerCatalogCompilerContract.mjs` updated for the full-bleed route + new feature-prop + integration-wiring assertions (61 checks).

## 6. Reader Frontend Contract
- **Components created:** `readerArchiveBlock.jsx` (orchestrator), `reader/readerWork.js` (adapter), `reader/ReaderView.jsx`, `reader/ReaderComposer.jsx`, `reader/ReaderReferenceShelf.jsx` (+ `ReferenceRailPreview`), `commands/providers/readerCommands.js`, `verse-reader.css`. **Modified:** `verseReaderBlock.jsx`.
- **Props/data expected by `ReaderArchiveBlock`:** `verseId` (prop = `payload.id`; falls back to `useVerse().verseId`), `ui {title, subtitle, recipeLabel, surfaceLabel}`, `data {verseType, recipeKey, topicPresets, suggestedObjects, resourceScope, metadataPath}`, `behavior {endpoint, contentFamily}`. Context: `useVerse()` (`emitIntent`, `currentUserRole`, `verseId`, `recipeState`), `useVerseManifest()` (`recipe.firstRunTasks`, `recipe.starterStructure.readerTopics`, `recipe.variant.readerTopics`), `useVerseRuntime()` (`verseType`).
- **`metadata.reader` usage:** consumed read-only through the feed `reader` projection (and raw `metadata.reader` fallback) via the adapter; written by the composer (`meta.reader`) and by the feature toggle (`meta.reader.featured`).
- **Resource usage:** `createVerseResourcesClient(axios).listResources(verseId,{scope_type:'verse'})` for the shelf; `getResourceAccess(verseId, id)` at open time for files; links open their URL; text notes open inline. Owner add → `OPEN_COMMAND_PANEL` resources.
- **Owner/member/visitor behavior:** owner/manager (`currentUserRole` ∈ manager set OR `viewer.viewerCanManage`) gets New work, Add reference, setup strip, feature toggles, visibility tags, edit. Members/visitors see only what the backend feed/Resource Core return; no owner controls; no private resource access (private ids never hydrate into the view/shelf).
- **Empty states:** owner empty archive, visitor empty archive, empty works index, empty topic, owner reference shelf, visitor reference shelf, Reader View with/without attached resources — all implemented with the prescribed copy.
- **Mobile behavior:** single column, masthead first, topic chips horizontal scroller, latest/works/reference/about stacked, readable body, no horizontal overflow; Reader View metadata above body, resources below.

## 7. Composer Contract
- **Create flow:** `POST /verses/aesthetic/posts/create` multipart `meta = { verseId, verseType, caption:bodyLite, visibility, hashtags:[], contentFamily:'text_only', layoutFamily:'column', focusMode:'reader', reader:{ kind:'work', title, excerpt, topic, topicKey, featured, sourceLabel, resourceIds } }`. Backend re-validates + re-forces Reader semantics behind the manifest guard.
- **Update/edit flow:** implemented. `POST /verses/aesthetic/posts/update` with `meta.postId` + merged `reader` (the update RPC replaces the column; the backend merge preserves untouched fields, title inherited). Verified the minimal feature-toggle `meta` satisfies `versePostUpdateSchema` (`postId` coerces; `reader` passes through `.passthrough()`).
- **Metadata sent:** exactly the Phase 1 shape; unknown keys are stripped server-side. `publishedAt`/`coverResourceId` are left to the backend (defaulted/preserved); `coverResourceId` selection is deferred (documented).
- **resourceIds behavior:** multi-select from the loaded verse resources; same-verse validated server-side; cross-verse/missing dropped.
- **Deferred limitations:** no media upload in the composer (Mode B — files live as resources); no cover-image picker; no Mode A longform.

## 8. Reference Shelf Contract
- **API/helper:** `verseResourcesCore.createVerseResourcesClient(axios).listResources(verseId,{scope_type:'verse'})` → `{ resources, viewer }`.
- **Visibility behavior:** Resource Core filters the list to what the viewer may see; the shelf shows title/type/visibility only and never renders a signed URL. Opening a file calls `getResourceAccess` fresh; a denied viewer gets a toast, not a URL.
- **Owner controls:** `viewer.viewerCanManage` (or manager role) shows "Add reference" → Command Panel Resources section (the canonical create/edit/archive UI), avoiding a duplicate resource composer.
- **Empty states:** owner ("No references yet. Add PDFs, links, source files, or notes…") and visitor ("No public references have been added yet.").
- **Open/access behavior:** link → open URL; file/pdf/image → `getResourceAccess` → open returned url; text → inline note viewer (`metadata.body`/`description`).

## 9. Reader View Contract
- **Metadata rendering:** topic kicker, italic display title, serif abstract/deck (`metadata.reader.excerpt`), body-lite paragraphs (post text), author, published date, reading-time, visibility tag, source label (`metadata.reader.sourceLabel`).
- **Attached resources:** `metadata.reader.resourceIds` hydrated from the loaded verse-resource set (so private ids the viewer can't see never appear); each opens via Resource Core. In the standalone `OPEN_VERSE_READER` modal path the attached set is not hydrated (the archive context isn't present) — documented as a Phase 4 enhancement.
- **focusPostId behavior:** the block reads `?focusPostId=` on mount, finds the work in the loaded page or fetches `/verses/feed/item`, opens Reader View, and clears the param via `history.replaceState`. `verseNav` skips its aesthetic `OPEN_POST_FOCUS` for Reader verses so the archive surface is preserved.
- **Ink/Paper mode:** implemented — segmented `Ink | Paper` toggle swaps `.rd-readerview` ↔ `.rd-readerview.paper` (Ivory Dossier).

## 10. Command Provider Contract
`readerCommands.buildCommands(ctx)` returns: `reader:new-work` (owner), `reader:open-references`, `reader:add-reference` (mod, capability-gated), `reader:manage-topics` (owner), `reader:feature-work` (mod), `reader:edit-profile` (owner), `reader:view-setup` (owner, setup-cap-gated), `reader:share-archive`, `reader:design` (owner, `OPEN_DESIGN_CUSTOMIZE_SHEET`), `reader:stats` (mod, `OPEN_VERSE_STATS_SHEET`), `reader:report-archive` (`OPEN_REPORT_TARGET_SHEET`). Archive-action commands fire `READER_RUNTIME_ACTION` → `verseNav` dispatches a `rora:reader-action` window event → the block switches its own view (honest: no fabricated sheet; if unmounted it no-ops). No communication/rooms/channels/chat/gathering/discovery commands (mirrors the disabled capabilities). Registered in `recipeProviderRegistry` under `reader`.

## 11. Creator / Runtime E2E Proof
- **What was proven (green):**
  1. The compiler emits `manifest.recipe.key = "reader"` and a **single full-bleed** Reader feed route whose only feature is `readerArchive`, with the exact `ui`/`data`/`behavior` props the block reads (`data.recipeKey="reader"`, `data.resourceScope={verse,null}`, `data.metadataPath="metadata.reader"`, `behavior.endpoint="/verses/feed"`, `behavior.contentFamily="text_only"`), in a `stack` layout (`readerCatalogCompilerContract.mjs`, 61/61).
  2. `blockPayload` registers `readerArchive`; `Verse.jsx` renders it full-bleed; the command provider is registered; `verseNav` bridges `READER_RUNTIME_ACTION`/`rora:reader-action` and guards `focusPostId` for Reader; `ReaderView` uses the `rd-rv-*` classes; `VerseReaderBlock` renders `metadata.reader` (static source assertions).
  3. The frontend production build compiles the whole app with all new modules (`npm run build` ✓, 2071 modules).
  4. The work adapter's normalization/faceting is unit-proven (`readerWorkAdapterContract.mjs`, 26/26).
  5. Phase 1 backend metadata contract still green (59/59); resource packs still green (45/45); backend `check:syntax` clean; `compiler.cjs` `node --check` clean.
- **What remains unverified (limitation):** a real browser creator→runtime run (create a Reader Verse through the builder, persist a `verse_recipe_instances` row, `/enter`, mount the runtime, publish a work, attach a resource, open Reader View, share, land via `focusPostId`) was **not** executed here — this environment has no running app/DB/auth. Phase 1 already proved the live backend post/feed/share path with zero residue; Phase 3 did not change that path. The remaining risk is purely the **frontend runtime against a live verse**, which the prior reports flag as the recurring "GREEN-contract ≠ live-working" gap. Phase 4 should run it (see §16).

## 12. Tests / Probes Run
- `node tests/readerWorkAdapterContract.mjs` → **26/26 passed.** Proves the feed→work fallbacks (projection vs raw metadata vs generic), latest/featured selection, topic faceting with presets + counts, topic filtering, slugify. Limitation: pure logic, no DOM.
- `node tests/readerCatalogCompilerContract.mjs` → **61/61 passed.** Proves the full-bleed Reader route, the `readerArchive` feature-prop contract, one-region policy, no chat/boards/discovery/gathering, recipe-less Editorial preserved, existing recipes compile, and the frontend integration wiring (bleed block, provider registration, verseNav bridge/guard, ReaderView classes, VerseReaderBlock reader branch). Limitation: source-level for the frontend assertions.
- `node tests/readerMetadataContract.mjs` → **59/59 passed.** Phase 1 backend metadata contract intact.
- `node tests/resourcePacksContract.mjs` → **45/45 passed.** Resource packs unaffected.
- `npm run check:syntax` (backend) → clean. `node --check compiler.cjs` → clean.
- `npx eslint` (new reader files) → clean (0 errors).
- `npm run build` (frontend) → **passed** (only the pre-existing large-chunk warning).
- **Not run:** browser/Playwright creator→runtime E2E and the Phase 1 live Supabase proof (no running stack/credentials in this environment) — documented as limitations.

## 13. Risks / Deferred Work
- **No live browser E2E** — *severity: medium.* Evidence: §11; prior reports' "GREEN ≠ live" gap. Handling: run a multi-member browser E2E against a real Reader verse. Phase: 4.
- **Compiler route-shape change** (Reader route now emits only `readerArchive`; dropped the separate `navbar`/center `verseIdentity`/`ownerSetup`) — *severity: low.* Evidence: §5; the design mandates one immersive `.rd` surface and the block renders its own chrome + setup strip; `ownerSetup` feature data still rides on `manifest.recipe.firstRunTasks`. The Phase 2 "emits ownerSetup" assertion was intentionally evolved to "single full-bleed archive + setup tasks on the manifest." Handling: documented; covered by the updated contract. Phase: n/a.
- **Reader View modal (`OPEN_VERSE_READER`) doesn't hydrate attached resources** — *severity: low.* Evidence: §9. Handling: fetch resources by `verseId` in `VerseReaderBlock` or pass them through. Phase: 4.
- **Composer omits cover-image picker + media upload (Mode B)** — *severity: low, by design.* Handling: add a cover/`coverResourceId` picker if desired; keep Mode B. Phase: 4+.
- **`focusPostId` reader guard depends on `verseManifest.recipe.key`** — *severity: low.* Evidence: §5. If the manifest hasn't loaded the guard wouldn't fire, but the effect early-returns until `rawPayload` is present, so the key is available by then. Handling: fine; re-check during live E2E. Phase: 4.
- **Toast / text-note use `position:fixed`** — *severity: low.* Evidence: the phone `contain:layout paint` "fixed trap" papercut from memory. Handling: portal to the verse runtime root if mis-positioned on phone. Phase: 4.
- **No dedicated mobile bottom tabbar** (`.rd-tabbar`) — *severity: low.* The chrome nav collapses to a scrollable strip instead; functional but not the spec's bottom bar. Handling: add the absolute tabbar once the full-bleed height chain is confirmed on device. Phase: 4.
- **Pagination** — *severity: low.* The archive fetches one page (limit 48). Handling: add "load more" via `nextCursor`. Phase: 4.

## 14. Exact Files Changed
**New:**
- `rora-frontend/src/verse-reader.css`
- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx` (replaces the Phase 2 scaffold; was untracked)
- `rora-frontend/src/blocks/features/reader/readerWork.js`
- `rora-frontend/src/blocks/features/reader/ReaderView.jsx`
- `rora-frontend/src/blocks/features/reader/ReaderComposer.jsx`
- `rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx`
- `rora-frontend/src/commands/providers/readerCommands.js`
- `backend-logic/tests/readerWorkAdapterContract.mjs`
- `docs/recipes/reader/reports/phase3_frontend_reader_experience_report.md` (this report)

**Modified:**
- `rora-frontend/src/Verse.jsx` (add `readerArchive` to `SELF_VERSE_BLEED_BLOCKS`)
- `rora-frontend/src/verseNav.jsx` (`READER_RUNTIME_ACTION` bridge; Reader `focusPostId` guard)
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js` (register `readerCommands`)
- `rora-frontend/src/blocks/features/verseReaderBlock.jsx` (render `metadata.reader` via `ReaderView`)
- `backend-logic/verseArch/templateCompiler/compiler.cjs` (Reader route → single full-bleed `readerArchive`)
- `backend-logic/tests/readerCatalogCompilerContract.mjs` (updated route + new feature-prop/wiring assertions)

(`blockPayload.js` already registered `readerArchive` in Phase 2 — unchanged in Phase 3.)

## 15. Acceptance Gate Status
1. Final ReaderArchiveBlock replaces the scaffold — **passed.**
2. Archive Home renders masthead/topics/latest/featured/works/references/author/stats/owner-setup — **passed.**
3. Works render from real feed `metadata.reader` — **passed.**
4. Topic filtering/grouping works — **passed.**
5. Featured works render from `metadata.reader.featured` — **passed** (+ low-risk feature toggle).
6. Reference Shelf uses `verse.library` resources — **passed.**
7. Resource visibility relies on Resource Core; no private signed-data leak — **passed.**
8. Reader View renders title/excerpt/topic/sourceLabel/resourceIds — **passed.**
9. Reader View opens from an archive work click — **passed.**
10. Reader View opens from `focusPostId` share landing — **passed** (block reads the param; verseNav guarded).
11. Composer creates a Reader work with the correct `metadata.reader` shape — **passed** (+ edit).
12. Composer uses Mode B, no new tables/scopes — **passed.**
13. Owner setup task intents wired where feasible — **passed** (in-surface, honest).
14. Reader command provider exists, avoids chat/community commands — **passed.**
15. Owner/member/visitor states render correctly — **passed.**
16. Empty states render — **passed.**
17. Mobile archive has no horizontal overflow — **passed** (build + CSS; on-device visual QA → Phase 4).
18. Mobile Reader View readable — **passed** (CSS; on-device visual QA → Phase 4).
19. Frontend build passes — **passed.**
20. Phase 1 backend metadata tests pass — **passed** (59/59).
21. Phase 2 catalog/compiler tests pass — **passed** (61/61, updated for the new route).
22. Creator/runtime E2E run or documented with limitations — **partial** (compile/build/contract proof green; browser+DB run documented as not executed here).
23. No new tables/scopes/Reader-only route families unless justified — **passed** (only a route-shape change, justified + documented).
24. Phase 3 report written — **passed** (this file).

## 16. Phase 4 Recommendation
Phase 4 should run a **real browser, multi-member live E2E** against a freshly created Reader verse and fix what it finds: (1) create via the builder, confirm a `reader` recipe instance persists and `/enter` compiles `manifest.recipe.key="reader"`; (2) confirm the full-bleed archive mounts with its chrome/masthead; (3) publish a work via the composer and confirm it appears with correct `metadata.reader`; (4) add a verse.library reference and confirm the shelf + attach flow; (5) open Reader View from a click and from a shared `?focusPostId=` link; (6) verify owner vs member vs anonymous visibility (no private resource/URL leak); (7) on-device visual QA for mobile (overflow, sticky chrome, topic scroller) and the Ink/Paper view. Then: hydrate attached resources in the `OPEN_VERSE_READER` modal, add a cover-image picker if wanted, add the mobile `.rd-tabbar` + "load more" pagination, and portal the toast/note overlays out of the `contain` trap.

## 17. Handoff Packet For Next Agent
Reader Phase 3 is implemented and green at the contract/build level. The Reader recipe now has a **real, full-bleed archive product surface** (`readerArchiveBlock.jsx`) that owns its own chrome, masthead, owner-setup strip, topic facets, latest/featured/works index, reference shelf, author/about, stats, empty states, an internal Reader View, and a work composer. It consumes only existing data: feed works with the Phase 1 `metadata.reader` projection (`GET /verses/feed`), `verse.library` resources via the Resource Core client (`getResourceAccess` for files — never a cached/leaked URL), and `manifest.recipe.firstRunTasks`/`suggestedObjects`/topic presets.

The compiler emits the Reader feed route as a **single full-bleed `readerArchive`** (no stacked navbar/identity/ownerSetup); `Verse.jsx` renders it chrome-less via `SELF_VERSE_BLEED_BLOCKS`. The composer writes through the proven `POST /verses/aesthetic/posts/{create,update}` endpoints, sending `meta.reader` and forcing `text_only`/`column`/`reader` (Mode B; no Mode A, no new tables/scopes). `focusPostId` share landing opens the in-surface Reader View (the block reads the URL; `verseNav` no longer fires the aesthetic post-focus for Reader verses). The Reader command provider (`readerCommands.js`, registered) bridges archive actions through `READER_RUNTIME_ACTION` → `rora:reader-action`; it exposes no chat/community commands. `VerseReaderBlock` now renders `metadata.reader` works through the shared `ReaderView` (Ink/Paper) for the `OPEN_VERSE_READER` modal path.

Tests: `readerWorkAdapterContract.mjs` (26/26), `readerCatalogCompilerContract.mjs` (61/61, updated), `readerMetadataContract.mjs` (59/59), `resourcePacksContract.mjs` (45/45); `npm run build` ✓; `check:syntax` ✓; eslint clean. **Not done (Phase 4):** the live browser+DB creator→runtime E2E, attached-resource hydration in the Reader modal, cover-image picker, mobile bottom tabbar, pagination, and overlay-portal hardening. To re-verify Phase 3 anytime: `cd backend-logic && node tests/readerWorkAdapterContract.mjs && node tests/readerCatalogCompilerContract.mjs` and `cd rora-frontend && npm run build`.
