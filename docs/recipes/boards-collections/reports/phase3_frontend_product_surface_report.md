# Collection Atlas Recipe Phase 3 Frontend Product Surface Report

## 0. Phase Context
- **Recipe:** `boards_collections.collection_atlas` (product name **Collection Atlas**)
- **Phase:** Phase 3 — Frontend Product Surface
- **Date:** 2026-07-04
- **Executor:** Claude Code
- **Branch / commit:** `main` @ `3832c64d` (worktree, uncommitted)
- **Source docs read:**
  - `docs/parking3.md` (this task brief)
  - `docs/blueprint.md` (Collection Atlas Implementation Blueprint)
  - `docs/designSpecs.html` (Collection Atlas Design Spec — bundle unpacked: `.ca-*` CSS, `:root` tokens, runtime component tree, source-type/region metadata, setup-task backing)
  - `docs/recipes/boards-collections/reports/phase1_backend_data_contract_report.md`
  - `docs/recipes/boards-collections/reports/phase2_catalog_compiler_foundation_report.md`
  - Reader/Showcase precedent: `showcaseWallBlock.jsx`, `showcase/showcaseWork.js`, `showcase/ShowcaseComposer.jsx`, `showcase/ShowcaseMaterialsShelf.jsx`, `verse-showcase.css`, `readerArchiveBlock.jsx`
  - Live source: `compiler.cjs` (collectionAtlas block emission), `verseService.js` (create/update/projection wiring), `collectionAtlasMetadata.js`, `verseNav.jsx` (focus guard), `verseResourcesCore.js`, `blockPayload.js`, `Verse.jsx`
- **Files changed:**
  - **New CSS:** `rora-frontend/src/verse-collection-atlas.css`
  - **Block (rewritten from scaffold):** `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx`
  - **New adapter + components** (`rora-frontend/src/blocks/features/collection-atlas/`):
    `collectionAtlasEntry.js` (pure adapter), `atlasKit.jsx` (icons + marks), `AtlasBar.jsx`,
    `AtlasSectionMap.jsx` (SectionMap/SubFilter/MobileSections/Keystone/PinnedLane/Worktable),
    `AtlasPlate.jsx`, `AtlasEntryLedger.jsx`, `AtlasComposer.jsx`, `AtlasSourceCabinet.jsx`,
    `AtlasSetupStrip.jsx`, `AtlasEmptyState.jsx`
  - **Edited:** `rora-frontend/src/verseNav.jsx` (focus guard += `collection_atlas`),
    `rora-frontend/index.html` (Newsreader / IBM Plex Sans / IBM Plex Mono atlas fonts),
    `backend-logic/tests/collectionAtlasCatalogCompilerContract.mjs` (retired 2 obsolete Phase-2 scaffold guards)
  - **New test:** `backend-logic/tests/collectionAtlasFrontendSourceContract.mjs`
- **Tests run:** frontend adapter+source contract (68/68), Collection Atlas metadata (160/160), backend wiring (17/17), catalog/compiler (97/97), Reader/Showcase regression (metadata, wiring, catalog/compiler, work adapters — all green), builder catalog/consistency/preview (573/99/56), `npm run build` (pass).

## 1. Executive Verdict
- **Overall status:** PASS.
- **Frontend surface status:** PASS — the minimal Phase 2 scaffold is fully replaced with the real product surface (atlas home, section map, worktable, plates, keystone, pinned lane, entry ledger, composer, source cabinet, setup strip, empty/loading/error, mobile).
- **Visual identity status:** PASS — built directly to the design spec's `.ca-*` "Field Table" world (dark felted graticule, cream index plates, section-map legend, source stamps, ledger dossier, card-catalogue drawer, viridian/amber accents). Does not collapse into Showcase/Reader/Pinterest/grungeBoard/generic feed. Passes the distinctiveness test (reads with every image removed).
- **Data adapter status:** PASS — pure `collectionAtlasEntry.js`, read order `collectionAtlas → metadata.collectionAtlas → generic`, IDs-only, 58 pure-behaviour assertions.
- **Resource safety:** PASS — cabinet/cards render only what Resource Core returned for the viewer; IDs only; files/images/PDFs open through `getResourceAccess` on explicit click; no signed URL/storage key ever rendered; unavailable attachments shown as a neutral count.
- **Focus/share status:** PASS — `collection_atlas` added to the `verseNav` generic focus guard; block captures `focusPostId` at mount, opens the Entry Ledger, falls back safely, clears the param. Share reuses existing `SHARE_POST` (public-only) + atlas link copy to `/board`.
- **Mobile status:** PASS — viewport-driven `data-bp` drives the spec's phone/tablet rules verbatim; bottom tab bar + compose FAB; single-column worktable; no fixed drawer; ≥44px targets.
- **Backend/catalog compatibility:** PASS — no backend metadata/catalog/compiler source touched; all Phase 1/2 contracts green.
- **New tables/scopes:** None. No new routes, share types, or resource-pack registry.
- **Biggest blocker:** None. (Live multi-member E2E is Phase 5, per plan.)
- **Recommendation:** Proceed to Phase 4 — Commands / Setup / Resource Pack.

## 2. Implementation Summary
Phase 3 replaces the Phase 2 placeholder `CollectionAtlasBlock` with a full, self-contained recipe surface rendered chrome-less via `SELF_VERSE_BLEED_BLOCKS`. The block fetches feed entries (`GET /verses/feed`, `contentFamily: text_image`) and the verse.library (`listResources(verseId, { scope_type: "verse" })`), normalizes entries through a pure adapter, and renders the atlas world across six views (atlas / sections / sources / setup / entry / compose) selected from a top atlas-bar legend (desktop) and a bottom tab bar (phone). A right-rail Source Cabinet accompanies the atlas/sections views on desktop/tablet. All visuals are ported from the design spec into a single `.ca`-scoped stylesheet; typography (Newsreader / IBM Plex Sans / IBM Plex Mono) is loaded in `index.html` to avoid the silent-Georgia-fallback the Reader phase hit. The generic post-focus guard now yields to the recipe so a shared `?focusPostId=` opens the Entry Ledger, not a feed card.

## 3. Design Spec Fidelity
The surface is the spec's cartographer's **field table**, not a gallery or feed:
- **Felt plane + graticule:** `.ca-table` draws the dark felt with a faint cartographic grid; a viridian/amber vignette sits behind.
- **Index plates:** `.ca-plate` cream vellum cards with a torn-paper edge, a **grid reference** (`A·1`), a rubber **source stamp** (`.ca-stamp`, rotated), a physical **pin** on pinned plates, and a **keystone** ribbon on the featured plate. Text/link/file/reference entries render intentional bodies (quote type for references, note-first for `.noimg`) — never a blank grey well.
- **Section map:** `.ca-mapwrap/.ca-map/.ca-region` — regions read as a **legend** (band code, count, cartographic hue, glyph), not filter chips. A separate `.ca-subfilter` provides All/Pinned/Featured + tags.
- **Keystone + pinned lane:** `.ca-keystone` large plate heading the atlas; `.ca-lane/.ca-lanerail` horizontal rail of pinned evidence.
- **Entry Ledger:** `.ca-ledger/.ca-lplate/.ca-record` — enlarged plate + a provenance **record** (region, source, URL, credit, captured, grid, tags, visibility), attached-source safe list, related entries.
- **Source Cabinet:** `.ca-drawer/.ca-src` — a quiet card-catalogue drawer, never a file manager.
- **Accents:** cartographic viridian `--atlas` and amber provenance stamp `--stamp`.

Explicitly avoided: Showcase `.sw-*` language / gallery spine / caption bar; Reader archive/longform page; Pinterest masonry-of-images; grungeBoard demo pins; generic feed card stack. The `.ca` scoping guarantees none of the atlas vocabulary leaks to other recipes.

## 4. Frontend Architecture
- **Block** `collectionAtlasBlock.jsx`: state `{ view, region, sub, tag, activeEntry, composeSeed, sheetOpen, setupDismissed, toast, textNote }`; entries + resources fetched once and filtered client-side; `data-bp` from `useAtlasBreakpoint()` (matchMedia `≤599.98` phone / `≤980` tablet). Numeric `verseId` resolved as every resource caller does.
- **Adapter** `collectionAtlasEntry.js` (pure, node-testable): `normalizeAtlasEntry`, `normalizeAtlasEntries` (assigns BAND·N grid refs), `buildRegions` (legend incl. presets + synthetic "all"), `sortEntries`/`pickKeystone`/`pinnedEntries`/`filterEntries`/`entriesInRegion`/`collectTags`/`relatedEntries`, `entryKind`, `ATLAS_SOURCE_META`.
- **Views/components:** `AtlasBar` · `SectionMap`/`SubFilter`/`MobileSections` · `Keystone`/`PinnedLane`/`Worktable` · `AtlasPlate` · `AtlasEntryLedger` · `AtlasComposer` · `AtlasSourceCabinet` · `SetupStrip`/`SetupPanel` · `EmptyAtlas`/`EmptyRegion`/`LoadingTable`/`AtlasError` · `atlasKit` (`Ico`, `GridRef`, `Stamp`, `Vis`, `Seg`, `resolveMediaUrl`).
- **API calls (existing only):** `GET /verses/feed`, `GET /verses/feed/item` (focus + post-save), `listResources`/`getResourceAccess` (Resource Core), `POST /verses/aesthetic/posts/create|update` (composer + pin/feature), `SHARE_POST` / `OPEN_COMMAND_PANEL` / `COMPLETE_SETUP_TASK` intents, `rora:resource-changed` / `rora:collection-atlas-action` window events.

## 5. Entry Adapter / Feed Contract
Read order per blueprint §3: **(1)** `post.collectionAtlas` projection → **(2)** `post.metadata.collectionAtlas` → **(3)** generic post fields (degraded only). Normalizes id/postId/title/note/section(Key|Label)/tags/source(Type|Label|Url)/credit/capturedAt/featured/pinned/sortIndex/resourceIds/coverResourceId/visibility/media/caption/kind/gridRef/author/rawPost. `resourceIds` + `coverResourceId` are **IDs only** — never resolved to URLs; `coverUrl` comes exclusively from post media fields. `kind` branches image/note/link/file/reference so text entries look intentional. Unknown source types normalize to a safe default. Pure — no React/DOM.

## 6. Atlas Views
- **Atlas home:** setup strip (owner) · curator note + legend counts · section map (or mobile band) · keystone · pinned lane · "Recent additions" worktable · right-rail source cabinet · empty state when no entries.
- **Sections:** section map + sub-filter (All/Pinned/Featured + tags) + region worktable + per-region empty state.
- **Plates:** image/note/link/file/reference; show title, note snippet, section label, tags, source stamp, credit, resource count, pin/keystone markers, owner-only visibility.
- **Entry Ledger:** enlarged plate + provenance record + attached-source safe list (+ neutral count of unavailable attachments) + owner edit/pin/feature + public share + related-from-region.
- **Composer:** create/edit through existing aesthetic post endpoints; sends `meta.collectionAtlas` + `caption = note || title`; optional cover upload (reuses the media-preservation pattern); fields for title/note/section/tags/source type/label/url/credit/visibility/featured/pinned + advanced attach-sources/capturedAt/sortIndex.
- **Source Cabinet:** verse.library with type/visibility tabs; opens allowed resources safely; owner "add" routes to the Command Panel resources flow; empty + error states.
- **Setup strip / panel:** the seven compiled first-run tasks with data-backed completion.

## 7. Resource Safety
- Cabinet + cards render only `resources` that Resource Core returned for the current viewer (backend-filtered). Private items the viewer can't see are simply absent — no title, thumbnail, body, or tell-tale gap.
- Entry metadata exposes **resource IDs only**; the ledger resolves them against the viewer-visible list. If an entry references more IDs than the viewer can see, a **neutral count** ("N more sources · available to people with access") is shown — never a title/URL.
- Opening: link → open URL; text → in-app note modal (body from returned metadata, no URL); file/image/pdf → `getResourceAccess` re-fetched fresh at click. No signed URL/storage key/bucket is ever stored or rendered.

## 8. Role States
- **Owner/manager** (`MANAGER_ROLES` role OR `viewer.viewerCanManage`): setup strip, add/edit entry, pin/feature, add-source affordance, visibility tags, all accessible entries/resources.
- **Member:** public + member entries and allowed resources, ledger, safe share/open, no owner chrome/setup/edit.
- **Visitor:** public entries + public resources only, no owner controls, no setup, no private hints (empty visitor atlas copy differs from owner).

## 9. Focus / Share
- **Guard:** `verseNav.jsx` generic post-focus effect now returns early for `reader || showcase_wall || collection_atlas`, so `/board?focusPostId=` is owned by the block.
- **Capture:** `initialFocusRef` reads `?focusPostId` once at first render (before route cleanup strips it); once entries load, opens the Entry Ledger (or resolves the single item via `/verses/feed/item`); invalid/inaccessible → safe fallback to atlas home + honest toast; param cleared via `history.replaceState`.
- **Share:** entry share reuses `SHARE_POST` (public-only, honest toast otherwise); whole-atlas share copies `/verse/<slug>/board`. No new share type.

## 10. Mobile / Responsive
`data-bp` drives the spec's `.ca[data-bp=phone|tablet]` rules verbatim. Phone: sticky region band, single-column worktable, source cabinet as full "Sources" view, compose FAB, bottom tab bar (Atlas/Sections/·/Sources/Setup|Share), ledger + composer full-screen. Tablet: 2-column worktable, narrower drawer. Explicit button widths (`.ca-region`, `.ca-task`, `.ca-plate`) avoid the verse.css `button{width:fit-content}` collapse trap; `.ca svg{flex-shrink:0}` avoids the lucide-in-inline-flex collapse. No horizontal overflow in the implemented CSS.

## 11. Tests
| Command | Result |
| --- | --- |
| `node tests/collectionAtlasFrontendSourceContract.mjs` | 68/68 (58 adapter behaviour + 10 source-wiring) |
| `node tests/collectionAtlasMetadataContract.mjs` | 160/160 |
| `node tests/collectionAtlasBackendWiringContract.mjs` | 17/17 |
| `node tests/collectionAtlasCatalogCompilerContract.mjs` | 97/97 (2 Phase-2 scaffold guards retired → Phase-3-aware) |
| `node tests/readerMetadataContract.mjs` | 59/59 |
| `node tests/showcaseMetadataContract.mjs` | 106/106 |
| `node tests/showcaseBackendWiringContract.mjs` | 8/8 |
| `node tests/readerCatalogCompilerContract.mjs` | 66/66 |
| `node tests/showcaseCatalogCompilerContract.mjs` | 63/63 |
| `node tests/showcaseWorkAdapterContract.mjs` / `readerWorkAdapterContract.mjs` | 37/37 · 26/26 |
| `node tests/builderCatalogContract / …Consistency / …PreviewContract` | 573/573 · 99/99 · 56/56 |
| `cd rora-frontend && npm run build` | pass (2 pre-existing reader-CSS comment warnings only) |

## 12. Acceptance Gates
1. Required docs/reports read — **PASS**
2. Repo source inspected before edits — **PASS**
3. Scaffold replaced with real surface — **PASS**
4. `CollectionAtlasBlock` remains registered — **PASS**
5. `collectionAtlas` remains full-bleed allowlisted — **PASS**
6. Adapter exists, pure/testable — **PASS**
7. Adapter prefers `item.collectionAtlas` — **PASS**
8. Falls back to `item.metadata?.collectionAtlas` — **PASS**
9. Generic fallback only safely — **PASS**
10. Atlas home — **PASS**
11. Section map/region nav — **PASS**
12. Entry plates/cards — **PASS**
13. Text-only cards look intentional — **PASS**
14. Keystone/featured — **PASS**
15. Pinned lane/treatment — **PASS**
16. Entry Ledger/detail — **PASS**
17. Composer create/edit — **PASS** (media upload included, optional)
18. Composer sends `meta.collectionAtlas` — **PASS**
19. Composer sends/derives `caption = note || title` — **PASS**
20. Source cabinet/library view — **PASS**
21. Resource list uses `verse.library` — **PASS**
22. Resource open uses explicit Resource Core access — **PASS**
23. Resource metadata leak prevented — **PASS**
24. Setup strip UI — **PASS**
25. Empty/loading/error states — **PASS**
26. Owner/member/visitor role states — **PASS**
27. Mobile layout — **PASS**
28. No obvious overflow/clipping — **PASS**
29. Focus guard includes `collection_atlas` — **PASS**
30. Block captures initial `focusPostId` — **PASS**
31. Invalid/inaccessible focusPostId falls back safely — **PASS**
32. Share UI uses existing share flow only — **PASS**
33. No new backend table/scope/route/share type — **PASS**
34. No Resource Pack registry implementation — **PASS**
35. No saved import — **PASS**
36. No legacy board import — **PASS**
37. No Variant Layer implementation — **PASS**
38. Frontend/source tests pass — **PASS**
39. Backend regression contracts pass — **PASS**
40. Frontend build passes — **PASS**
41. Phase 3 report written — **PASS**
42. Phase 4 handoff included — **PASS** (§15)

## 13. Known Deferrals
- **Command provider** (`collectionAtlasCommands.js` + `recipeProviderRegistry` registration) — Phase 4. (Phase 3 wires only the receiving `rora:collection-atlas-action` window-event bridge inside the block, no provider registry.)
- **Data-backed setup completion hardening** (server persistence beyond the current best-effort `COMPLETE_SETUP_TASK` emits) — Phase 4.
- **`collection-atlas-starter-kit` Resource Pack registry + import** — Phase 4.
- **Saved import / legacy board import / Variant Layer / section-level share / drag-drop `sortIndex` ordering** — deferred (blueprint §13).
- **Live multi-member E2E** (real create/update round-trip, projection, gated resource open, focus/share on a real verse) — Phase 5.
- **Fresh-user polish / full device-matrix screenshots** — Phase 6.

## 14. Risks / Watch Items
| Risk | Severity | Handling |
| --- | --- | --- |
| Contracts + build are no-DB / no-browser; a live wiring bug could still slip (per project's "self-verse verification gap") | Med | Phase 5 live E2E is the gate; block mirrors the live-certified Showcase feed/resource/focus patterns 1:1 |
| Pin/feature metadata-only update must preserve media + visibility | Med | Resends `mediaMeta` + existing `visibility`; backend merge path preserves capturedAt/resourceIds/title (Phase 1 tested) |
| Full-bleed shell relies on `one_region` + self_verse `data-region-policy` | Low | Verified atlas compiles `layoutPreset='one_region'`; `.ca` also self-bounds to 100dvh so internal scroll holds even without the shell override |
| Atlas fonts must be present or identity falls back to Georgia | Low | Newsreader/IBM Plex Sans/IBM Plex Mono added to `index.html` (preempts the Reader silent-fallback bug) |
| Composer media upload path large | Low | Reuses the proven aesthetic multipart create/update + media-preservation pattern; text-first create fully works without media |

## 15. Phase 4 Handoff Packet
**Phase 4 — Commands / Setup / Resource Pack** (Executor: Claude Code)
- **Command provider:** add `rora-frontend/src/commands/providers/collectionAtlasCommands.js`; register `collection_atlas` in `recipeProviderRegistry.js` (+ label map). Emit the intent that dispatches `rora:collection-atlas-action` — **the block already listens** for actions: `new-entry`, `open-atlas`, `open-sections`, `open-sources`, `add-source`, `manage-sections`, `share-atlas`, `view-setup`. Provider actions must map exactly to these (no fake commands).
- **Runtime bridge:** add a `COLLECTION_ATLAS_RUNTIME_ACTION` intent in `verseNav.jsx` that forwards `payload.action` to the `rora:collection-atlas-action` window event (mirror the `SHOWCASE_RUNTIME_ACTION` case already present ~L3217).
- **Role gating:** owner/mod → new-entry/add-source/manage-sections/view-setup; all → open-atlas/open-sections/share-atlas; member+ (visibility-permitting) → open-sources.
- **Setup completion:** the block already computes data-backed completion for `add-first-entry`, `create-first-section`, `add-first-source`, `pin-or-feature-entry`, `add-atlas-description` (description present) and emits `COMPLETE_SETUP_TASK` once per task; Phase 4 should make persistence idempotent + data-backed server-side and wire `import-starter-kit`.
- **Resource pack:** add `collection-atlas-starter-kit` to `resourcePackRegistry.js` (`verse.library`, `owner_only`, types text/link; items per blueprint §9); import lands in verse.library; `import-starter-kit` setup task reflects import history.
- **Resource commands:** reuse global `resources:open-library` / `add-link` / `add-text` / `upload-*` / `import-pack` — do not duplicate Resource Core management.
- **Guards to keep green:** `collectionAtlasCatalogCompilerContract` currently asserts *no* provider/pack yet (L208–212) — those flip to positive assertions in Phase 4. Keep: no new tables/scopes/routes/share types.
