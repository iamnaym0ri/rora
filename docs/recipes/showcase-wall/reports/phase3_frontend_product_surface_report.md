# Showcase Wall Recipe Phase 3 Frontend Product Surface Report

## 0. Phase Context Packet
- **Recipe:** `gallery_showcase.showcase_wall` (Showcase Wall)
- **Current phase:** Phase 3 — Frontend Product Surface
- **Previous reports read:**
  - `docs/recipes/showcase_wall/reports/phase_minus1_recipe_definition_recon.md`
  - `docs/recipes/showcase-wall/reports/phase0_preflight_audit.md`
  - `docs/recipes/showcase-wall/reports/phase1_backend_data_contract_report.md`
  - `docs/recipes/showcase-wall/reports/showcase-wall-phase2-catalog-compiler-foundation-report-2026-06-30.md`
  - Reader Phase 3 precedent via source (`readerArchiveBlock.jsx`, `reader/*`); Reader reports referenced through Phase 2 handoff.
- **Source docs read:** `docs/parking3.md` (phase brief), `docs/blueprint.md` (showcase sections), `docs/designSpecs.html` (decoded the embedded `.sw-*` design CSS + structure).
- **Repo branch / commit:** `main` / `a450a4c2`
- **Date:** 2026-06-29
- **Executor:** Claude Code (Opus 4.8)
- **Implementation writes made:**
  - NEW `rora-frontend/src/blocks/features/showcase/showcaseWork.js` (adapter, pure module)
  - NEW `rora-frontend/src/blocks/features/showcase/showcaseMedia.js` (media URL resolver)
  - NEW `rora-frontend/src/blocks/features/showcase/ShowcaseWorkView.jsx`
  - NEW `rora-frontend/src/blocks/features/showcase/ShowcaseComposer.jsx`
  - NEW `rora-frontend/src/blocks/features/showcase/ShowcaseMaterialsShelf.jsx`
  - REWRITE `rora-frontend/src/blocks/features/showcaseWallBlock.jsx` (scaffold → real surface)
  - NEW `rora-frontend/src/verse-showcase.css` (the `.sw-*` gallery stylesheet)
  - EDIT `rora-frontend/index.html` (load Space Grotesk display font)
  - NEW `backend-logic/tests/showcaseWorkAdapterContract.mjs`
  - NEW this report

## 1. Executive Verdict
- **Overall result:** GREEN (frontend product surface built; build + adapter + all backend contracts pass). Live in-browser proof against a real Showcase verse is deferred to Phase 5 (`Needs live verification`).
- **Frontend surface status:** Implemented — the Phase 2 scaffold is fully replaced by a real gallery wall.
- **Work adapter status:** Implemented + unit-tested (37/37).
- **Wall Home status:** Implemented (masthead, picture rail, setup strip, featured hero, series strip, hung wall grid, materials+artist section, caption bar).
- **Featured work status:** Implemented (owner-featured first, fallback to first work, full-bleed hero with Open/Share/Edit).
- **Work grid status:** Implemented (framed cards with plaques, not social posts; visibility corner for owner).
- **Work View status:** Implemented (dedicated `ShowcaseWorkView`, not `postFocusBlock`).
- **Composer status:** Implemented (create + full edit with `meta.showcase`, progressive disclosure, media preservation).
- **Materials shelf status:** Implemented over `verse.library` (Resource Core gated, no signed-URL leak).
- **Owner/member/visitor state status:** Implemented (role-aware controls + visibility gates).
- **Mobile status:** Implemented (spine → bottom tab bar, caption hidden on phone, 2-col grid, no horizontal overflow).
- **focusPostId status:** Implemented (opens Showcase Work View; generic post focus untouched elsewhere).
- **Biggest blocker:** No automated in-browser/live render proof this phase (no live Showcase verse + auth harness available here). Mitigated by green production build, pure-adapter contract, and structural verification of the height/region/role contract.
- **Recommended next phase:** Phase 4 — Commands / Setup completion / Resource Pack.
- **Recommended next executor:** Claude Code.

## 2. What Showcase Wall Is
Showcase Wall is a self-verse recipe under archetype `gallery_showcase` (recipe key `showcase_wall`). It turns a creator's image-dominant posts into framed **works** — each with a title, statement, medium, year, series, credits, featured placement, display order, and attached Resource Core materials — arranged on a calm, full-bleed gallery wall ("The Atrium") with a dedicated Work View. Its architecture is deliberately different from Reader: navigation lives on a left **spine** (gallery rooms, not top tabs), works **hang** from a picture rail, the featured piece is a full-bleed wall **hero**, and a wall-text **caption bar** runs along the bottom. The distinctiveness thesis: remove likes/comments and a meaningful presentation must remain (titles, statements, credits, materials, featured work, sets); if it collapses into a grid of images, it is "still just a feed." It is **not** an image feed, **not** Pinterest/boards, **not** Reader-with-images, **not** Reference Library, and **not** a marketplace. MVP rides entirely on existing posts, media, visibility, Feed V2, Resource Core `verse.library`, share routes, and `focusPostId` — no new tables, no new resource scopes.

## 3. Phase 1 + Phase 2 Contract Summary
- **Phase 1 (backend/data):** `metadata.showcase` is normalized/validated/preserved on create + update behind a server-side manifest guard (`manifest.recipe.key === "showcase_wall"`), projected on feed-list + feed-item as a sanitized top-level `item.showcase` (+ raw `metadata` + `visibility`), same-verse resource-validated (`resourceIds`/`coverResourceId` ids only, no URLs), and used for public share title/statement. Create + update force the gallery Feed V2 (`image_dominant`/`masonry`/`gallery`).
- **Phase 2 (catalog/compiler):** `gallery_showcase.recipes.showcase_wall` exists with variants (`artist_portfolio`/`studio_lookbook`/`exhibition_wall`), starters, seven setup tasks, and work-first bindings. The compiler emits a one-region full-bleed route with a single `showcaseWall` feature carrying `ui`, `data`, `behavior` props; `regionPolicy.shape === "one_region"`; `showcaseWall` is in `SELF_VERSE_BLEED_BLOCKS` and registered in `blockPayload.js`. Phase 3 preserves this route-level contract.

## 4. Recon Summary
Files/areas inspected before coding:
- **Scaffold/runtime:** `showcaseWallBlock.jsx` (Phase 2 scaffold), `blockPayload.js` (registration), `Verse.jsx` (`SELF_VERSE_BLEED_BLOCKS`, `resolveBlockShell`, block render path), `blockShell.jsx` (chrome:"none" → no wrapper), `layout.jsx` (`StackLayout` renders `regions.center` directly into `.layout-stack`).
- **Compiler/catalog:** `compiler.cjs` (`isShowcaseRecipe`, `showcaseWallFeature` props, one_region route, layoutPreset/feedFamily/feedSort), `diversityCatalog.cjs` (variants/starters/`firstRunTasks`/`suggestedObjects`).
- **Reader precedent:** `readerArchiveBlock.jsx`, `reader/readerWork.js`, `reader/ReaderView.jsx`, `reader/ReaderComposer.jsx`, `reader/ReaderReferenceShelf.jsx`, `verseReaderBlock.jsx`; `readerWorkAdapterContract.mjs`.
- **APIs/context:** `verseContext.js` (`useVerse`/`useVerseManifest`/`useVerseRuntime`, `currentUserRole`, `recipeState`, `emitIntent`), `api/verseResourcesCore.js` (`listResources`/`getResourceAccess`, null-scope handling), `feedBlock.jsx` (media-field extraction), `verseService.js` create/update media contract (`upload.array("media")`, `buildMediaFromMetaAndFiles`).
- **Design:** decoded the JSON-embedded HTML in `docs/designSpecs.html` to extract the full `.sw-*` stylesheet + component anatomy (the JSX itself ships as external babel bundles and was not retrievable; the CSS fully describes the structure).
- **CSS chain:** `verse.css` (`.verse-surface` 100dvh, `.layout-stack`), `verse-reader.css` (token-scoping + one_region full-bleed precedent).

## 5. Implementation Summary
The Phase 2 scaffold is replaced by a real, full-bleed gallery wall. A new **pure adapter** (`showcaseWork.js`) normalizes feed items into stable work objects and owns ordering/series logic. The main block (`showcaseWallBlock.jsx`) renders the design spec's **Atrium** architecture: a left gallery **spine** (Wall / Works / Sets / Materials / About with counts + artist foot), a scrolling **stage** (masthead, picture rail, owner setup strip, featured full-bleed hero, sets/series strip, hung masonry wall grid, materials + artist section), and a fixed bottom **caption bar** ("Now showing …"). It owns three views — `wall`, `work` (the dedicated `ShowcaseWorkView`), and `compose` (`ShowcaseComposer`) — plus a `ShowcaseMaterialsShelf` over `verse.library`. All visual classes are scoped under `.sw` in `verse-showcase.css`; design tokens are pinned and only the accent (the gallery red dot) stays owner-overridable via `--rora-accent`. Social chrome (likes/comments/trending) is never rendered. Resource access is always re-fetched fresh through Resource Core at open time — no signed URL is ever rendered.

## 6. Showcase Work Adapter
- **File:** `rora-frontend/src/blocks/features/showcase/showcaseWork.js` (pure, React/DOM-free).
- **Input precedence:** `post.showcase` (Phase 1 top-level projection) → `post.metadata?.showcase` → generic post fields. (`showcaseSlice`.)
- **Output shape (stable):** `{ id, title, statement, medium, year, series, seriesKey, credits, featured, displayOrder, publishedAt, resourceIds, coverResourceId, client, location, dimensions, processNote, coverUrl, mediaUrls, caption, visibility, author, rawPost }`.
- **Ordering behavior:** `sortWorks` = featured first → ascending `displayOrder` (nulls last via `+Infinity`) → newest `publishedAt`. `featuredWork` = first explicit-featured else first sorted (owner-selected, never trending). `featuredWorks` = all featured in order.
- **Series grouping:** `buildSeriesFacets` (distinct series only, works without series excluded), `worksForSeries(works, key)` (filter, `all` returns everything in wall order), `groupWorksBySeries` (named lanes + a final ungrouped lane so nothing hides).
- **Fallback behavior:** title falls back to a single caption line (not the whole body, so it never reads like a caption feed); media URLs come from post media fields only; **`coverResourceId` is carried as an id and NEVER resolved into a URL** (no private-resource leak).
- **Tests:** `backend-logic/tests/showcaseWorkAdapterContract.mjs` — 37/37 (precedence, coverResourceId-never-resolved, ordering, featured selection/fallback, series facets/filter/grouping, helpers).

## 7. ShowcaseWallBlock
- **File:** `rora-frontend/src/blocks/features/showcaseWallBlock.jsx`.
- **Runtime props consumed (safely, all optional):** `verseId` (prop, but resolved numeric via `useVerse().verseId` first), `ui.{title,subtitle,recipeLabel,surfaceLabel,materialsLabel}`, `data.{recipeKey,verseType,variant,starter,topicPresets,materialsLabel,resourceScope,metadataPath}`, `behavior.{recipe,endpoint,autoFetch,contentFamily,defaultLayoutFamily,defaultFocusMode,sort,featuredWorks,seriesFilters,materialsShelf,socialEngagementChrome}`. Also reads `manifest.recipe.firstRunTasks`, `currentUserRole`, `recipeState.setup_tasks`.
- **Feed loading:** `GET behavior.endpoint||/verses/feed` with `{ verseId, verseType, limit:48, contentFamily: behavior.contentFamily||"image_dominant", sort: behavior.sort||"latest" }` → `normalizeWorks`. Materials: `resourceClient.listResources(verseId, { scope_type:"verse" })`.
- **Layout structure:** `.sw` (flex column, pinned 100dvh) → `.sw-body` (spine + `.sw-stagecol`) → `.sw-scroll` (internal scroll) → `.sw-page/.sw-wallplane/.sw-pad` → section → `.sw-caption` (fixed) + `.sw-tabbar` (phone).
- **Owner/member/visitor:** `canManage = managerRole || resource viewerCanManage`. Owner sees setup strip, New work, Add material, Edit/Feature, visibility corners. Member/visitor see only published works + allowed materials, no owner controls.
- **Loading/error/empty:** `Hanging the wall…` loading, `Could not load this wall` + retry on error, role-aware empty wall, and per-section empties (works/sets/materials).

## 8. Visual Design Fidelity (`docs/designSpecs.html`)
Implementation maps to the decoded `.sw-*` spec:
- **Left spine** — `.sw-spine` brand + `.sw-snav` (active red-dot rail, counts) + foot (New work, artist `.who`, `.ministats`). Desktop 214px; tablet 74px icon-only; phone hidden. ✓
- **Masthead** — `.sw-mast` red kicker + Space Grotesk h1 + Spectral statement + actions. ✓
- **Setup strip** — `.sw-setup` (`.sh` progress + `.sw-tasks`/`.sw-task` checkboxes). ✓
- **Picture rail** — `.sw-picrail` (hairline + ticks + "N works" meta). ✓
- **Featured hero** — `.sw-feat` full-bleed scrimmed hero (`.ctx` title/statement/meta/acts). ✓
- **Wall grid** — `.sw-grid.masonry` (3-col desktop / 2-col tablet+phone) of `.sw-frame.hung` matte frames + `.sw-plaque`. ✓
- **Materials/artist section** — `.sw-matcols` with `MaterialsRailPreview` + `.sw-artist` strip. ✓
- **Caption bar** — `.sw-caption` "Now showing" wall-text, hidden on phone. ✓
- **Mobile bottom tabs** — `.sw-tabbar` (Wall/Works/Sets/Materials), phone-only. ✓
- **Typography** — Space Grotesk (display, **newly loaded in index.html**), Spectral (statements), JetBrains Mono (plaques/labels), Inter (UI). Accent (red dot) overridable via `--rora-accent`.

## 9. Featured Work / Wall Grid
- **Featured selection:** `featuredWork(works)` — owner-featured first, fallback to first work in wall order (never "trending"). Rendered as the full-bleed hero with image, title, statement, medium/year, series, **Open work** + **Share** (public only) + **Edit** (owner).
- **Card fields:** image (or placeholder), title plaque, featured red-dot marker, medium·year, series, material count; owner sees a private/members corner tag for non-public works.
- **Social chrome handling:** none — no likes/comments/reply counts/trending anywhere (`behavior.socialEngagementChrome === false` is honored by simply not rendering it).
- **Visibility tags:** owner-only corner badges on cards; visibility row in Work View; tags in the materials shelf.
- **Open behavior:** clicking any card/hero/featured opens the Showcase Work View.

## 10. Showcase Work View
- **File:** `rora-frontend/src/blocks/features/showcase/ShowcaseWorkView.jsx`.
- **Open behavior:** opens on card/hero click and on `focusPostId`. Replaces generic social post focus for Showcase works (never `postFocusBlock`).
- **focusPostId behavior:** on mount (after works load) the block reads `?focusPostId`, opens the matching loaded work, else fetches `GET /verses/feed/item` and opens it, then strips the param via `history.replaceState`. Guarded by a `focusHandledRef` so it fires once.
- **Feed item loading:** uses the existing `/verses/feed/item` path (top-level `showcase` projection + metadata + visibility) via `normalizeWork`.
- **Fields displayed:** large framed image (lit alcove), series kicker, title, statement, and a plaque of medium/year, series, credits, client, location, dimensions, process, published, plus an owner-only visibility row.
- **Materials displayed:** attached `verse.library` resources (filtered by `work.resourceIds`), opened through Resource Core gated access.
- **Controls:** Back to wall; Share (public only); owner Edit + Feature/unfeature.

## 11. Materials / Press Kit Shelf
- **File:** `rora-frontend/src/blocks/features/showcase/ShowcaseMaterialsShelf.jsx` (+ `MaterialsRailPreview`).
- **Resource API:** `createVerseResourcesClient(axios).listResources(verseId, { scope_type:"verse" })`; access via `getResourceAccess(verseId, id)` re-fetched fresh at open time.
- **Scope behavior:** **PHASE 0 watch item satisfied** — the client is passed `{ scope_type:"verse" }` with NO `scope_id` key, so the shared helper (`buildListParams`) never serializes a null scope_id as the string `"null"`.
- **Materials label:** from `ui.materialsLabel`/`data.materialsLabel` (variant-driven: Press Kit / Studio Materials / Exhibit Materials / Materials).
- **Permission/signed-URL safety:** the shelf only renders title/type/description/visibility and calls `onOpenResource`; **no signed URL is ever rendered**. Links open directly; text notes render in a local scrim; files/pdfs/images mint a fresh access link via Resource Core (denied → silent honest toast, no leak).
- **Owner/visitor:** owner sees an **Add material** affordance routed to the Command Panel Resources section (the canonical resource UI); visitors see only what Resource Core returns to them.

## 12. Showcase Composer
- **File:** `rora-frontend/src/blocks/features/showcase/ShowcaseComposer.jsx`.
- **Create/edit behavior:** create requires title + image (image-first); edit requires only title and keeps the existing image. Both POST multipart to `/verses/aesthetic/posts/create|update` with `meta` JSON + an optional `media` file.
- **Payload shape:** `meta = { verseId, verseType, caption:"", visibility, hashtags:[], contentFamily:"image_dominant", layoutFamily:"masonry", focusMode:"gallery", showcase:{…}, [postId], [mediaMeta] }`.
- **`meta.showcase` payload:** `{ kind:"work", title, statement, medium, year, series, credits, featured, displayOrder?, client, location, dimensions, processNote, resourceIds }` (Phase 1 contract; backend re-validates + re-forces gallery semantics behind the manifest guard).
- **Validation/errors:** client requires title (+ image on create); surfaces backend `SHOWCASE_METADATA_INVALID`/error messages inline.
- **Fields implemented:** Primary (image, title, statement, medium, year, visibility), Secondary (series, credits, attached materials, featured), Advanced via progressive disclosure (client, location, dimensions, displayOrder, processNote).
- **Media preservation:** an edit with no new image resends the existing media as `meta.mediaMeta` (and feature/unfeature toggles do the same) so a metadata-only update never blanks the work — see §19 (smallest-safe-fix for a real update-path media-wipe gap).
- **Deferred fields:** `coverResourceId` UI (the wall cover currently uses the work's own post media; cover-from-resource needs a permission-gated image picker — deferred to a later phase, documented).

## 13. Setup Strip
- **Tasks displayed:** `manifest.recipe.firstRunTasks` (Phase 2): `add-wall-statement`, `publish-first-work`, `add-work-details`, `feature-first-work`, `add-first-material`, `create-first-series`, `share-showcase`. Owner-only; hidden when all complete or dismissed.
- **Completion logic:** reads `recipeState.setup_tasks` (`completed_at`/`done`) merged with optimistic `pendingTasks`; emits `COMPLETE_SETUP_TASK` on click (the existing setup system persists). No faked completion.
- **Actions wired:** publish-first-work → composer; add-first-material → Command Panel resources; create-first-series → composer (with a series hint); add-wall-statement → About; share-showcase → copy link. add-work-details / feature-first-work guide the user to a work's Edit/Feature (honest guidance — see §18).

## 14. Mobile / Responsive Behavior
- **Phone (`max-width: 599.98px`):** spine hidden → `.sw-tabbar` bottom tabs (Wall/Works/Sets/Materials); caption bar hidden; single-column masthead → series → featured → grid → materials; 2-col grid (no masonry transform → no overflow); series strip becomes a horizontal scroller; Work View single-column; composer single-column. Tap targets ≥ 44px on tabs/buttons.
- **Tablet (`max-width: 980px`):** 74px icon-only spine; 2-col grid with a gentle alternating masonry offset; Work View 1.2fr/1fr — stays close to the spec.
- **Bottom tabs:** phone-only, fixed at the bottom of the stage column.
- **Overflow handling:** internal scroll is bounded (`.sw` pinned to 100dvh, `.sw-scroll` flex:1 min-height:0); grid columns `min-width:0`; long text uses `overflow-wrap:break-word`/ellipsis. No obvious horizontal overflow.

## 15. Tests Added / Updated
- **`backend-logic/tests/showcaseWorkAdapterContract.mjs`** (NEW) — pure-node contract over the frontend adapter. Proves precedence, coverResourceId-never-resolved (leak guard), ordering, featured selection + fallback, series faceting/filter/grouping, and helpers. **Result: 37/37 passed.**
- No existing tests weakened. Backend Showcase/Reader/builder contracts re-run green (§16). Frontend has no unit-test runner (no vitest/jest — only Playwright visual); the adapter test rides on the same node pattern as `readerWorkAdapterContract.mjs`. A block render/smoke and live proof are deferred (§18).

## 16. Commands Run
- `cd rora-frontend && npm run build` → **✓ built in ~20s, exit 0.** Proves the whole app (incl. all new Showcase JSX + CSS) compiles/bundles. Limitation: two pre-existing `css-syntax-error` warnings originate in `verse-reader.css` comment text (`--rora-font-*` `*/`), not in new files.
- `node tests/showcaseWorkAdapterContract.mjs` → **37/37.** Adapter behavior.
- `node tests/showcaseMetadataContract.mjs` → **106/106.** Phase 1 metadata unregressed.
- `node tests/showcaseBackendWiringContract.mjs` → **8/8.** Guarded wiring unregressed.
- `node tests/showcaseCatalogCompilerContract.mjs` → **63/63.** Catalog/compiler unregressed.
- `node tests/builderCatalogCompilerConsistency.mjs` → **99/99.**
- `node tests/builderCompilePreviewContract.mjs` → **56/56.**
- `node tests/readerCatalogCompilerContract.mjs` → **66/66.**
- `node tests/readerMetadataContract.mjs` → **59/59.**
- `node tests/readerWorkAdapterContract.mjs` → **26/26.** Reader adapter unregressed.
- `npm run check:syntax` (backend) → **exit 0.**
- `git diff --check` → **exit 0** (no whitespace errors).
- **Not run:** live in-browser proof against a real Showcase verse (no live verse + auth harness here) — deferred to Phase 5.

## 17. Exact Files Changed
- **NEW `rora-frontend/src/blocks/features/showcase/showcaseWork.js`** — pure work adapter (precedence/ordering/series).
- **NEW `rora-frontend/src/blocks/features/showcase/showcaseMedia.js`** — media URL resolver (env-aware, kept out of the pure adapter).
- **NEW `rora-frontend/src/blocks/features/showcase/ShowcaseWorkView.jsx`** — focused work alcove.
- **NEW `rora-frontend/src/blocks/features/showcase/ShowcaseComposer.jsx`** — create/edit with `meta.showcase` + media preservation.
- **NEW `rora-frontend/src/blocks/features/showcase/ShowcaseMaterialsShelf.jsx`** — `verse.library` materials shelf (+ `MaterialsRailPreview`).
- **REWRITE `rora-frontend/src/blocks/features/showcaseWallBlock.jsx`** — scaffold → real full-bleed wall surface (spine/stage/caption, views, role/empty/loading states, focusPostId, share, feature toggle).
- **NEW `rora-frontend/src/verse-showcase.css`** — the `.sw-*` gallery stylesheet (scoped tokens, full-bleed one_region shell, responsive spine→tabbar).
- **EDIT `rora-frontend/index.html`** — load **Space Grotesk** (showcase display font; otherwise titles silently fall back, per the Reader-font precedent).
- **NEW `backend-logic/tests/showcaseWorkAdapterContract.mjs`** — adapter contract.
- **NEW `docs/recipes/showcase-wall/reports/phase3_frontend_product_surface_report.md`** — this report.

## 18. Deferred / Not Done
- **Command provider** — NOT built (Phase 4). A `rora:showcase-action` window-event bridge is wired in the block (new-work/open-works/open-sets/open-materials/add-material/share-wall/view-setup) so a future provider drops in with no block change.
- **Resource starter pack** (`showcase-wall-starter-kit`) — deferred.
- **`coverResourceId` composer UI** — deferred (wall cover uses the work's own media; resource-cover needs a permission-gated picker).
- **Full browser/visual + live multi-role E2E proof** — deferred to Phase 5 (`Needs live verification`): verify on a real Showcase verse that feed-list/item return the `showcase` projection + visibility, images render, owner/member/visitor gating, composer create/edit round-trip, materials access, and mobile layout.
- **Advanced setup persistence / board-backed sets / design-control integration** — out of Phase 3 scope (series are metadata-first).
- **`add-work-details` / `feature-first-work` setup tasks** — surfaced as honest guidance (toast pointing to a work's Edit/Feature) rather than direct one-click actions, since both require selecting an existing work first.

## 19. Risks / Watch Items
- **Metadata-only update media-wipe (FIXED here)** — *Severity: high if unhandled.* The shared `/verses/aesthetic/posts/update` rebuilds media from `mediaMeta + files`, so a Showcase metadata-only edit (feature toggle, field edit with no new image) with empty media would blank the work's image. **Fix:** the composer and the feature-toggle resend the existing media as `meta.mediaMeta` (`preserveMediaMeta` prefers raw `rawPost.media` with storagePath, falls back to `mediaUrls`). *Recommended handling:* Phase 5 live-verify that an edit preserves the image and storagePath. *Phase: verified-in-code, live-confirm in 5.*
- **Live render gap** — *Severity: medium.* In-memory/build green ≠ real-DB/browser green (Reader's own Phase 4 caught live feed/visibility + font gaps). *Handling:* run a live multi-role proof in Phase 5; specifically confirm the self-verse feed returns image media for `image_dominant` works and the `showcase` projection on both list + item. *Phase: 5.*
- **Feed media field shape** — *Severity: low.* `Inference` — the adapter reads `mediaUrls`/`media[]`/cover fields (same as the live aesthetic feed). If the self-verse pool RPC names media differently for some rows, a work could render plaque-only. *Handling:* confirmed against `feedBlock` extraction; live-verify in 5.
- **`button { width: fit-content }` global leak** — *Severity: low (mitigated).* Every `.sw` button sets its own width (auto for pills, 100% for cards/rows); a blanket `.sw button{width:auto}` was intentionally **not** added (it would out-specify the card classes and collapse them — the known width-less-button trap). *Phase: closed.*
- **Cover-resource share image** — *Severity: low.* Still deferred from Phase 1 (public-only, signed-URL risk). *Phase: later.*

## 20. Acceptance Gate Status
1. Required docs/reports read or missing paths documented — **passed**.
2. Phase 1 and Phase 2 reports read — **passed**.
3. Current Showcase scaffold inspected — **passed**.
4. Reader frontend precedent inspected — **passed**.
5. Showcase work adapter exists — **passed**.
6. Adapter prefers `item.showcase` over raw metadata — **passed**.
7. Adapter output shape stable — **passed** (tested).
8. Featured/ordering implemented — **passed**.
9. Series grouping implemented — **passed**.
10. Scaffold replaced by real surface — **passed**.
11. Wall Home renders as a wall, not a feed — **passed**.
12. Left gallery spine on desktop/tablet — **passed**.
13. Mobile bottom tab bar — **passed**.
14. Masthead/statement area — **passed**.
15. Owner setup strip — **passed**.
16. Featured work — **passed**.
17. Work grid/wall — **passed**.
18. Materials shelf over `verse.library` — **passed**.
19. Materials access avoids signed/private URL leaks — **passed**.
20. Showcase Work View — **passed**.
21. focusPostId opens Showcase Work View — **passed** (`Needs live verification`).
22. Generic post focus preserved outside Showcase — **passed** (focus handled inside the block only; nothing global changed).
23. Showcase Composer — **passed**.
24. Composer sends `meta.showcase` — **passed**.
25. Owner/member/visitor states — **passed**.
26. Empty states — **passed**.
27. Loading/error states — **passed**.
28. Mobile layout no obvious horizontal overflow — **passed** (structural; live-confirm in 5).
29. Social engagement chrome hidden/secondary — **passed** (none rendered).
30. No SQL/migration — **passed**.
31. No new table — **passed**.
32. No new Resource Core scope — **passed**.
33. Frontend build passes — **passed**.
34. Backend Showcase/Reader/catalog tests pass — **passed**.
35. Phase 3 report written — **passed**.
- **Partial/not tested:** automated in-browser/live render proof — **not tested** (deferred to Phase 5); all other gates passed.

## 21. Handoff Packet For Phase 4 (Commands / Setup / Resource Pack)
**Objective:** add the Showcase command provider, complete setup-task wiring, and (optionally) a tiny `verse.library`-only starter pack — without changing the route-level prop contract.

**Start here:**
- **Command provider:** the block already listens on `window` event `rora:showcase-action` with actions `new-work`, `open-works`, `open-sets`, `open-materials`, `add-material`, `share-wall`, `view-setup`. Build the provider in `rora-frontend/src/commands/providers/` to dispatch these (mirror the Reader `rora:reader-action` provider). The friendly "Showcase Wall" command label already exists (`recipeProviderRegistry.js`).
- **Setup completion:** `add-work-details` and `feature-first-work` currently guide the user to a work's Edit/Feature (a work must be selected first). If desired, add a "pick a work" affordance so these become one-click. Completion already persists via the `COMPLETE_SETUP_TASK` intent + `recipeState.setup_tasks`.
- **Composer `coverResourceId`:** add a permission-gated cover-from-resource picker if the wall should support resource-backed covers (today the cover is the work's post media).
- **Live proof (do this):** author/run a `showcaseFrontendLiveProof` (adapt the Reader live proof) against a controlled Showcase verse — verify feed-list/item `showcase` projection + visibility, image rendering, owner/member/visitor gating, create/edit round-trip (including **media preservation on metadata-only edits**, §19), materials access (no signed-URL leak), focusPostId → Work View, and mobile spine→tabbar.

**Already done in Phase 3 (Phase 4 can rely on it):** a complete full-bleed wall surface (`showcaseWallBlock.jsx` + `verse-showcase.css`), a pure tested adapter (`showcase/showcaseWork.js`), Work View, Composer (`meta.showcase` create/edit + media preservation), Materials shelf (null-scope-safe, no URL leak), role/empty/loading states, focusPostId handling, share wiring, and the Space Grotesk font load. The route-level `ui`/`data`/`behavior` contract from Phase 2 is unchanged.

**Do not:** add tables/migrations/scopes; rewrite generic Feed V2; add global post-focus behavior; build marketplace/discovery/drag-drop ordering. Those remain out of scope.
