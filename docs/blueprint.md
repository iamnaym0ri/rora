# Collection Atlas Implementation Blueprint

> Companion to `designSpecs.html`. That file is the authoritative **look**; this file is the authoritative **behaviour + build plan**. Where they disagree, the design spec wins on visuals and this blueprint wins on contracts. Where either disagrees with current repo source, **repo source wins** — Phase 0 exists to prove it.

---

## 0. Blueprint Context

- **Recipe:** `boards_collections.collection_atlas` (product name **Collection Atlas**)
- **Archetype:** `boards_collections`
- **Date:** 2026-07-02
- **Author:** Claude Design
- **Source reports:**
  - `docs/recipes/boards-collections/reports/phase_minus1a_archetype_systems_recon.md`
  - `docs/recipes/boards-collections/reports/phase_minus1b_collection_atlas_deep_fit_audit.md`
  - Showcase Wall Phase 1/3/4/5/6 reports (process + runtime precedent)
- **Repo commit inspected (by recon):** `main` @ `3832c64d`
- **Deliverable purpose:** The durable source packet future phases (Codex + Claude Code) execute from. Design + blueprint only — **no code, no migrations, no tests, no catalog/compiler/runtime edits in this task.**

**Authority order:** (1) current repo code → (2) Phase −1B deep fit audit → (3) Phase −1A recon → (4) Showcase Phase 6 acceptance → (5) Showcase Phase 5 E2E → (6) Reader/Showcase source → (7) older plans.

---

## 1. Executive Summary

- **What Collection Atlas is:** the first true `boards_collections` recipe — a curated, sectioned, source-aware **atlas of collected entries** (posts, notes, links, files, images, references). The loop is *collect → group → annotate → source → revisit → share meaning.*
- **MVP storage stance:** post-backed entries. Every atlas entry is a `rora_posts` row carrying `metadata.collectionAtlas`; supporting materials are Resource Core `verse.library` items referenced by ID.
- **New tables/scopes:** **none.** No `collection_entries`, `atlas_sections`, `recipe_item_links`, or new Resource Core scope for MVP.
- **Runtime block:** `collectionAtlas` (full-bleed, no card chrome).
- **Default route:** `/board` (default surface `board`, surface label “Atlas”).
- **Major implementation areas:** metadata helper + create/update/feed/share wiring (backend) · catalog recipe + compiler `/board` branch (catalog) · `CollectionAtlasBlock` + views (frontend) · command provider + runtime bridge + setup + starter pack.
- **Biggest risks:** metadata loss on update; `focusPostId` falling into generic post focus; private-resource leakage; text-only create being rejected; `/board` still emitting `grungeBoard`; the surface drifting into a Pinterest/Showcase look.

---

## 2. Product Definition

- **Promise:** a curated map of collected meaning. Entries are **sourced reference cards**, not social posts. Sections are **atlas regions**; resources are **supporting sources**. The collection stays valuable with likes/comments hidden.
- **Users:** visual researchers, designers, artists, collectors, students, writers gathering references, teams collecting source material, curators, anyone organising ideas around a project.
- **Core objects:**
  - **Atlas Entry** (primary) — post + `metadata.collectionAtlas` (+ optional media, + optional resource IDs).
  - **Section** (secondary) — metadata-derived grouping (`sectionKey` / `sectionLabel`). No table.
  - **Tag** — lightweight metadata strings.
  - **Source** — provenance fields (`sourceType`/`sourceLabel`/`sourceUrl`/`credit`/`capturedAt`), plus attached Resource Core items.
  - **Resource** — owned by Resource Core (`verse.library`); referenced by ID only.
- **Distinctiveness (the visual world):** a cartographer’s **field table** — a dark felted plane under a faint graticule, scattered with **cream index plates**. Navigation is a **section map** of regions read across the top (a legend, not filter chips). Each plate carries a **grid reference** and a rubber-stamped **source mark**. Sources live in a card-catalogue **drawer**; entries open into a **ledger** (dossier). Two signatures: a cartographer’s **viridian** and an **amber provenance stamp**.
- **Non-goals:** Pinterest clone; generic image feed; Showcase Wall gallery-spine/picture-rail/framed-work/caption-bar language; Reader archive-page/longform language; the legacy `grungeBoard` placeholder; a file-library-of-cards; a saved-content drawer; new tables/scopes; drag/drop ordering; section-level share; saved import; legacy board import (all deferred).

**The distinctiveness test:** strip images off every card. If titles, notes, sections, sources, credits and the legend still read as a navigable collection → it is Collection Atlas. If it collapses into a masonry of images → it failed.

---

## 3. Final Data Contract

### `metadata.collectionAtlas`

```js
metadata.collectionAtlas = {
  kind: "entry",              // required constant
  title: "string",           // required on create, inherited on update
  note: "string",            // optional body note
  sectionKey: "string",      // required/default "uncategorized", slug-safe
  sectionLabel: "string",    // optional display label
  tags: ["string"],
  sourceType: "note|link|image|file|resource|saved|reference|other",
  sourceLabel: "string | null",
  sourceUrl:   "string | null",  // http/https only
  credit:      "string | null",
  capturedAt:  "ISO string",
  featured: false,           // global keystone
  pinned:   false,           // section/card priority
  sortIndex: null,           // finite number or null
  resourceIds: ["resource-id"],
  coverResourceId: "resource-id | null"
}
```

### Limits / normalization

| Field | Rule |
| --- | --- |
| `kind` | Constant `"entry"`. |
| `title` | Required on create; inherited on update; trim; max **200**. |
| `note` | Optional; max **1200**. |
| `sectionKey` | Default `"uncategorized"`; slug-safe; max **80**; derive from `sectionLabel` if omitted. |
| `sectionLabel` | Optional; max **120**; derive from key if omitted. |
| `tags` | Trim, drop blanks, dedupe case-insensitively; max **16**; max **40** chars each. |
| `sourceType` | Enum above; default `"note"`; **unknown normalizes to `"other"`** (resilient imports). |
| `sourceLabel` | Optional; max **160**. |
| `sourceUrl` | Optional; max **2000**; `http`/`https` only; **invalid → validation error (400)** (user-visible field). |
| `credit` | Optional; max **160**. |
| `capturedAt` | ISO; default now on create; **preserved on update** unless explicitly changed. |
| `featured` / `pinned` | Boolean, coerced. |
| `sortIndex` | Finite number or `null`. |
| `resourceIds` | Unique; max **50**; same-verse validated; **fail closed** on lookup error. |
| `coverResourceId` | Optional; same-verse validated; stored as ID only. |

**Deferred fields:** `quote` (copyright/excerpt risk — `note` covers it), `relationNote` (needs an item-graph to be meaningful).

### Invalid cases

- Missing `title` on create → 400.
- Malformed `sourceUrl` → 400.
- `resourceIds` containing a foreign-verse / missing / archived resource → reject (fail closed), do not silently drop.
- Unknown metadata keys → structurally stripped (not an error).

### Projection

- Top-level `item.collectionAtlas` on feed list **and** feed item, plus `item.metadata` and `item.visibility`.
- Projection returns **resource IDs only** — never signed URLs, storage keys, or private resource bodies.
- Block read order: `item.collectionAtlas` → `item.metadata?.collectionAtlas` → generic post fields (degraded fallback only).

### Feed V2

```js
COLLECTION_ATLAS_FEED_V2 = Object.freeze({
  contentFamily: "text_image",
  layoutFamily:  "masonry",
  focusMode:     "contextual"
})
```

Rationale: Atlas is **not** a pure gallery (contrast Showcase `image_dominant/masonry/gallery`). It must carry notes, links, files, references first-class → `text_image`.

### Create / update behavior

- **Create:** accept `meta.collectionAtlas` **only** when the server-side manifest confirms `manifest.recipe.key === "collection_atlas"`. Validate metadata, force `COLLECTION_ATLAS_FEED_V2`, validate same-verse `resourceIds`, persist under the post’s `metadata`, preserve aesthetic sibling metadata. **Content requirement:** composer sends `caption = note || title` — no new no-content create exception in MVP.
- **Update:** merge new `metadata.collectionAtlas` into existing metadata; inherit `title` when omitted; preserve `capturedAt`, `resourceIds`, and media on metadata-only edits; preserve metadata siblings; re-force Feed V2 fields. (Reader/Showcase proved the default update path rebuilds metadata from aesthetic keys only and would otherwise **drop** `collectionAtlas` — this merge path is mandatory.)

---

## 4. Resource Strategy

- **`verse.library` only** (`scope_type=verse`, `scope_id=null`). No collection/board/atlas scope.
- **`resourceIds`** on entry metadata; **`coverResourceId`** optional. Store IDs only.
- **Signed URL safety:** never store or render signed/public/private URLs, storage keys, or bodies in entry metadata or cards. Files/images/PDFs open **only** through Resource Core gated access (`getResourceAccess`) on explicit click.
- **`sourceUrl` vs Resource Core link:** `sourceUrl` is a plain public citation (http/https, not access-controlled, shown mainly in the ledger). Reusable/private/file-backed sources become Resource Core `link`/`file` items, attached by ID.
- **Public entry + private resource:** the entry can be public while an attached resource is private. The projection exposes only the ID; the UI **omits/neutralises** unavailable private material (no title, no thumbnail, no signed URL, no tell-tale gap).
- **Starter pack:** one generic `collection-atlas-starter-kit` (see §9).

---

## 5. Share / Focus Strategy

- **Entry share:** reuse existing **`verse-post`** share with `focusPostId`. Route: `/verse/<slug>/board?focusPostId=<postId>`. Share metadata prefers `collectionAtlas.title`, then `note`, then `sourceLabel` (via `buildCollectionAtlasShareFields`). Never include private/signed resource URLs, owner-only titles/bodies, or storage keys.
- **`focusPostId` ownership:** add `collection_atlas` to the `verseNav` focus guard so the block owns focused entry rendering (do **not** fall into generic post focus). **Capture `focusPostId` at mount** before parent route cleanup (the fix Showcase needed), open the Entry Ledger once entries load, and **fall back safely** to atlas home if the id is invalid/inaccessible.
- **Whole-atlas share:** route/link copy to `/verse/<slug>/board`. No new backend share type in MVP.
- **Section share:** deferred. If added later use `/board?section=<sectionKey>` — **never `?board=`** (owned by legacy board share).
- **Privacy:** public entries shareable; member/private entries not publicly shareable (show a safe non-shareable state). Attached private resources excluded from previews.

---

## 6. Catalog / Compiler Plan

- **Recipe declaration:** add `boards_collections.recipes.collection_atlas`:

```js
{
  key: "collection_atlas",
  label: "Collection Atlas",
  userFacingName: "Collection Atlas",
  archetypeKey: "boards_collections",
  defaultSurfaceKey: "board",
  defaultSurfaceLabel: "Atlas",
  shellKind: "collectionAtlas",
  metadataPath: "metadata.collectionAtlas",
  resourceScope: { scopeType: "verse", scopeId: null },
  contentFamily: "text_image",
  layoutFamily: "masonry",
  focusMode: "contextual",
  socialEngagementChrome: false
}
```

- **Primitive binding:** bind `collectionAtlas` with `workContentFamily: text_image`, `layoutFamily: masonry`, `focusMode: contextual`, `sort: latest`, `resourceScope {verse,null}`, `metadataPath`, `facets: [section, tags, featured, pinned]`, features `{featuredEntries, sectionFilters, tagFilters, sourceShelf, savedImport:false, socialEngagementChrome:false}`.
- **Variants:** `moodboard_studio`, `reference_library`, `research_collection` (§ design spec). Each supplies section presets + first-run copy + library label. Same visual world.
- **Starters:** `collection-atlas-starter-kit` compatibility declared (see §9).
- **Setup tasks:** the seven keys in §8.
- **`commandPanelCapabilities`** (must be explicit — non-channel recipes don’t get setup/design/stats by default):

```js
{ navigation:true, communication:false, resources:true, recipe:true, owner:true,
  moderation:true, support:true, stats:true, design:true, setup:true, verse:true,
  diagnostics:true, rooms:false, channels:false, chat:false, gathering:false, discovery:false }
```

- **`/board` route behavior:** add `isCollectionAtlasRecipe` (parallel to Reader/Showcase). Emit the full-bleed `collectionAtlas` block only. **Suppress** `grungeBoard`, the generic recent-post feed, and discovery rails for this recipe. `manifest.runtime.defaultSurface = board`.
- **Base `grungeBoard` preservation:** non-recipe `boards_collections` must still compile `grungeBoard` (`boards_preview`/`immersive`) unchanged.
- **Tests:** recipe declared & resolves without unknown-recipe warning; default surface `/board`; `/board` contains `collectionAtlas` not `grungeBoard`; base `boards_collections` still emits `grungeBoard`; block data carries `recipeKey`/`metadataPath`/`resourceScope`/variant/starter/section presets; `manifest.runtime.commandPanel.recipeKey === collection_atlas`; frontend full-bleed registration present.

---

## 7. Frontend Architecture

- **`collectionAtlas` block:** register in `blockPayload.js`; add to `SELF_VERSE_BLEED_BLOCKS`; treat as full-bleed in `Verse.jsx` (no card chrome). Class root `.ca`.
- **Adapter:** `collectionAtlasEntry.js` (pure) — Feed V2 post → atlas entry; prefer projection, then raw metadata, then post fields. Mirrors `readerWork.js` / `showcaseWork.js`.
- **Views:** `atlas` (home) · `sections` · `entry` (ledger) · `sources` · `compose` · `setup`. Selected via the top **atlas bar** legend (desktop) / bottom tab bar (phone).
- **Components (design-spec class contract):**
  - `AtlasBar` → `.ca-atlasbar` + `.ca-legend`
  - `CuratorNote` → `.ca-curator`
  - `SectionMap` (regions as legend) → `.ca-mapwrap .ca-map .ca-region`
  - `SubFilter` (All/Pinned/Featured + tags) → `.ca-subfilter .ca-fchip`
  - `Worktable` → `.ca-worktable` (CSS columns masonry)
  - `AtlasPlate` (image/note/link/file/reference/saved) → `.ca-plate` (`.noimg`, `.pinned`), `.ca-stamp`, `.ca-pin`, `.ca-key`, `GridRef`
  - `Keystone` → `.ca-keystone` · `PinnedLane` → `.ca-lane .ca-lanerail`
  - `EntryLedger` → `.ca-ledger .ca-lplate .ca-record` (replaces social post focus)
  - `SourceCabinet` → `.ca-drawer .ca-src` (right rail desktop; bottom sheet `.ca-sheet` phone; full view on `sources`)
  - `Composer` → `.ca-compose .ca-drop .ca-cinput`
  - `SetupStrip` → `.ca-setup .ca-task` · `EmptyAtlas`/`EmptyRegion` → `.ca-empty .ca-preset`
  - Mobile: `.ca-tabbar`, `.ca-fab`
- **State model:** `{ view, region, sub, tag, activeEntry, sheetOpen, setupOpen }` in the block; entries/resources/recipeState fetched once and filtered client-side. `focusPostId` captured at mount → sets `view:'entry'`.
- **API calls:** `GET /verses/feed` (entries) · `GET /verses/feed/item` (ledger) · `GET /verses/:id/resources?scope_type=verse` (cabinet) · `POST posts/create|update` (composer) · `GET /verses/:id/recipeState` (setup) · `POST setupTasks/:key/done` · share (verse-post). No new endpoints.
- **Role behavior:** owner sees setup + add/edit/pin/feature/manage + visibility tags + all content; member sees public+member entries, allowed resources, ledger + safe share, no owner chrome; visitor sees public only, public resources only, no setup/edit, **no private titles or gaps**.
- **Mobile behavior:** top atlas header, sticky region band, one-column plate stack, compose FAB, source cabinet as bottom sheet, ledger + composer as full-screen flows, compact bottom tabs. No horizontal overflow; targets ≥44px.

---

## 8. Commands / Setup Plan

- **Command provider:** `rora-frontend/src/commands/providers/collectionAtlasCommands.js`; register `collection_atlas` in `recipeProviderRegistry.js` (+ label map).
- **Runtime event:** intent `COLLECTION_ATLAS_RUNTIME_ACTION` → window event `rora:collection-atlas-action`, forwarded by `verseNav` to the mounted block (Reader/Showcase pattern).
- **Commands & role gating:**

| Command | Role | Runtime action |
| --- | --- | --- |
| `collection-atlas:new-entry` | owner/mod | `new-entry` |
| `collection-atlas:open-atlas` | all | `open-atlas` |
| `collection-atlas:open-sections` | all | `open-sections` |
| `collection-atlas:open-sources` | member+ (if visibility allows) | `open-sources` |
| `collection-atlas:add-source` | owner/mod | `add-source` |
| `collection-atlas:manage-sections` | owner | `manage-sections` |
| `collection-atlas:share-atlas` | all | `share-atlas` |
| `collection-atlas:view-setup` | owner | `view-setup` |

- **Resource commands:** reuse global `resources:open-library`, `add-link`, `add-text`, `upload-*`, `import-pack` — do **not** duplicate Resource Core management.
- **Setup tasks & completion model (data-backed, no fake completion):**
  - `add-atlas-description` — acknowledgement / config-backed
  - `add-first-entry` — ≥1 collectionAtlas entry exists
  - `create-first-section` — ≥1 entry with `sectionKey ≠ "uncategorized"`
  - `add-first-source` — ≥1 resource exists **or** an entry has `resourceIds`
  - `pin-or-feature-entry` — any entry `pinned || featured`
  - `import-starter-kit` — import history if available, else on successful import command
  - `share-atlas` — acknowledgement on copy/share
- **Tests:** provider returns only actions the block handles (no fake commands); role gates match; runtime bridge dispatches the window event; setup completion is data-backed + idempotent; resource commands open existing Resource Core UI.

---

## 9. Starter Pack Plan

- **Pack key:** `collection-atlas-starter-kit`
- **Placement:** `verse.library` (`library_only` import mode)
- **Visibility:** `owner_only`
- **Types:** `text`, `link`
- **Items:** atlas brief template · section plan template · source log template · credit & rights checklist · first-entry checklist · saved-import notes · collection sharing note
- **Compatibility:** `boards_collections` + `collection_atlas`. No variant-specific packs in MVP (variants supply section presets/copy only).
- **Tests:** registry entry resolves; import lands all items in `verse.library`; compatible-recipe gate passes; `import-starter-kit` setup task reflects import.

---

## 10. Phase Plan

- **Phase 0 — Preflight Audit** · *Codex.* Broad read-only repo audit: catalog/compiler, verseService create/update/feed item/feed list, shareService, Resource Core, resource pack registry, block registration, verseNav focus, commands, Reader/Showcase precedent, legacy boards, saved content. Confirm insertion points + any drift from recon. → `reports/phase0_preflight_audit.md`.
- **Phase 1 — Backend / Data Contract** · *Claude Code.* `collectionAtlasMetadata.js` (+ exports in §11), create/update preservation & merge, feed list + item projection, resourceId validation, share enrichment, unit tests. No surface.
- **Phase 2 — Catalog / Compiler Foundation** · *Codex.* Recipe declaration, variants, starters, setup tasks, primitive binding, `/board → collectionAtlas` branch, `collectionAtlas` block placeholder + registration, full-bleed allowlist, compiler tests. Non-crashing scaffold only.
- **Phase 3 — Frontend Product Surface** · *Claude Code.* `CollectionAtlasBlock`, adapter, section map, worktable, plates, keystone, pinned lane, Entry Ledger, composer, source cabinet, role/empty/loading/error states, mobile, `focusPostId` capture, resource safety, tests + build.
- **Phase 4 — Commands / Setup / Resource Pack** · *Claude Code.* `collectionAtlasCommands.js`, registry registration, runtime bridge, data-backed setup completion, `collection-atlas-starter-kit`, resource command integration, tests.
- **Phase 5 — Live E2E QA + Hardening** · *Claude Code.* Prove a real atlas verse end-to-end.
- **Phase 6 — Fresh-User UX Acceptance + Visual Polish** · *Claude Code.* Fresh creator flow, all devices, clipping/overlap, cabinet cleanliness, composer, ledger, visitor/member views, final MVP verdict.

**Recommended Phase 0 executor: Codex.**

---

## 11. Phase Acceptance Gates

**Phase 0** — Report lists exact files/line ranges for every insertion point; flags any recon assumption that changed; no source modified.

**Phase 1** —
- `collectionAtlasMetadata.js` exports: `normalizeCollectionAtlasMetadata`, `mergeCollectionAtlasMetadata`, `resolveCollectionAtlasResourceIds`, `projectCollectionAtlasMetadata`, `buildCollectionAtlasShareFields`, `isCollectionAtlasManifest`, `isCollectionAtlasRecipeInstance`, `COLLECTION_ATLAS_FEED_V2`, `COLLECTION_ATLAS_METADATA_LIMITS`, `COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES`.
- Create requires title; update inherits title + omitted fields; unknown keys stripped; strings trim/clamp; `sectionKey` slugifies → `uncategorized`; tags trim/dedupe/cap; unknown `sourceType` → `other`; bad `sourceUrl` → 400; booleans coerce; `sortIndex` finite|null; `capturedAt` default/preserve; resourceIds dedupe/cap/fail-closed; projection returns IDs only (no signed URLs).
- Feed list + item return `collectionAtlas`, `metadata`, `visibility` for recipe posts.

**Phase 2** — recipe resolves without warning; `/board` emits `collectionAtlas` (not `grungeBoard`); base boards_collections still emits `grungeBoard`; command capabilities present; block data carries recipe fields; full-bleed registration present.

**Phase 3** — atlas renders fresh/empty/loading/error; entries render all kinds without broken wells; sections read as regions; ledger opens from card **and** `focusPostId` with safe fallback; composer writes metadata + `caption=note||title`; cabinet never leaks signed/private data; mobile has no overflow, targets ≥44px; owner/member/visitor chrome correct.

**Phase 4** — provider actions all handled by block; role gates correct; runtime bridge fires; setup completions data-backed + idempotent; starter kit imports to `verse.library`.

**Phase 5** — live proof of metadata create/update round-trip, projection, media + text entries, resource attach + gated open, share/focus, commands, setup, roles, cleanup.

**Phase 6** — fresh creator can build a meaningful atlas; all device surfaces clean; no clipping/overlap; visitor/member views safe; final MVP verdict recorded.

---

## 12. Required Test Matrix

- **Backend contracts:** normalize/merge/resolve/project/share unit tests; create/update preservation; resourceId same-verse + fail-closed.
- **Compiler contracts:** recipe declared; `/board` branch; grungeBoard suppressed for recipe, preserved for base; command capabilities; block data.
- **Frontend adapter:** projection-first read order; degraded fallback; kind branching (image/note/link/file/reference/saved).
- **Command provider:** action set matches block handlers; role gating; runtime bridge dispatch.
- **Resource pack:** registry resolve; `verse.library` placement; compatibility gate.
- **Live proof (Phase 5):** real verse E2E.
- **Playwright visual proof:** desktop/tablet/phone screenshots; empty/loading/error; ledger via focusPostId; no horizontal overflow.
- **Regression:** Reader, Showcase, Resource Core, saved content, legacy board APIs keep current request/response contracts.

---

## 13. Deferrals

- **Recipe Item Graph** (`recipe_item_links`) — generic reusable item system; extract only after ≥2 recipes prove the abstraction.
- **Saved import** — owner conversion from saved snapshots into new post-backed entries; provenance-preserving; not live storage.
- **Legacy board import** — one-way conversion from `verse_boards`; never shared storage; never `?board=`.
- **Section sharing** — needs a section object type; if added use `/board?section=`.
- **Drag/drop ordering** — `sortIndex` reserved now; collaborative ordering later.
- **Resource-only first-class entries** — resources stay attachments in MVP.
- **Variant-specific packs** — one generic pack in MVP.
- **SEO / public unauthenticated landing** — Resource routes stay authenticated.
- **Advanced citation/quote system** — `quote` field deferred.

---

## 14. Risks / Mitigations

| Risk | Severity | Mitigation |
| --- | --- | --- |
| Metadata dropped on update | **High** | Mandatory `mergeCollectionAtlasMetadata` on the update path; unit + E2E round-trip test. |
| `focusPostId` → generic post focus | **High** | Add `collection_atlas` to verseNav focus guard; capture id at mount; safe fallback. |
| Private resource leakage (titles/signed URLs) | **High** | Projection returns IDs only; cabinet/cards neutralise unauthorised items; open via gated access only. |
| Text-only create rejected | **Med** | Composer sends `caption = note || title`; no metadata-only create in MVP. |
| `/board` still emits grungeBoard | **Med** | Compiler `isCollectionAtlasRecipe` branch + test that base still emits grungeBoard. |
| `?board=` collision with legacy share | **Med** | Use `focusPostId`; if section routing needed use `?section=`. |
| Surface drifts into Pinterest/Showcase look | **Med** | Distinctiveness test in QA; section map (not chips), index plates (not frames), no gallery spine/caption bar. |
| Feed V2 filter hides mixed entries | **Med** | Force `text_image`; block fetches by verse/recipe metadata, not generic card semantics. |
| Setup “click optimism” | **Low** | Data-backed completion from entries/resources/import history. |
| Legacy boards reused as storage | **Low** | Explicit non-goal; boards are import-only/future. |

---

## 15. Handoff Rules For Future Agents

- **Read source first.** Phase 0 re-verifies every insertion point against live repo before any code.
- **Produce reports.** Each phase writes its report under `docs/recipes/boards-collections/reports/`.
- **Preserve prior recipes.** No regression to Reader, Showcase, Resource Core, saved content, or legacy boards contracts.
- **No silent metadata loss.** Create/update must preserve `metadata.collectionAtlas` + siblings + media + resource IDs + capturedAt + section fields + tags.
- **No private resource leaks.** Never emit signed URLs, storage keys, or private titles to unauthorised viewers; open files only through Resource Core gated access.
- **No grungeBoard regression.** `/board` emits `collectionAtlas` for the recipe; base `boards_collections` keeps `grungeBoard`.
- **No new tables/scopes** without a separately approved architecture phase.
