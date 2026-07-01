# Showcase Wall Recipe Implementation Blueprint

> Companion to **designSpecs.html** (the authoritative *look*). This document is the authoritative *behaviour* and system contract. Build to both.

---

## 0. Context Packet

- **Archetype:** `gallery_showcase`
- **Recipe key:** `showcase_wall`
- **Full recipe key:** `gallery_showcase.showcase_wall`
- **User-facing name:** Showcase Wall
- **Source docs:** Showcase Wall Recon Report (recon packet); Claude Design Task brief; Reader recipe reports (Phase 0–5) as the process precedent.
- **Repo assumptions:** `iamnaym0ri/rora@main`. Feed V2 posts, media storage, visibility, share, Resource Core (`verse.library`), boards, the builder catalog/compiler, and the command-panel provider registry all already ship. The `gallery_showcase` archetype exists with `routeMode: gallery` but **no recipe** today; the builder roadmap already names a planned **Showcase Wall**.
- **Date:** 2026-06-29
- **Author:** Design + system blueprint (definition-to-design handoff)

**Scope of this blueprint:** define and sequence the recipe. It does **not** modify the repo. All file paths below are *likely-touched* targets for implementation agents, grounded in the recon packet's exact file:line citations.

---

## 1. Executive Definition

**One-sentence definition.** Showcase Wall turns a creator's image-dominant posts into framed *works* — title, statement, medium, year, series, credits, featured placement, and supporting materials — arranged on a calm, full-bleed gallery wall with a dedicated work-detail view.

**Product promise.** *A gallery wall for presenting visual work with context — not a feed for posting images.*

**Distinctiveness thesis.** The recipe earns its name only if the work-level contract is real. The acceptance test: **remove likes and comments. If a meaningful presentation remains (titles, statements, credits, materials, featured work, sets), it is Showcase Wall. If it collapses into a grid of images, it is still just a feed.** Everything in this blueprint exists to keep that test passing.

**Core user jobs.**
- *Owner:* "Build a wall, not post into a feed." Add a work with context, feature a piece, group works into sets, keep a press kit nearby, share the wall or a single work.
- *Visitor:* "Understand this wall." Know whose it is, what to open first, what each work is about, reach allowed materials, and share a single public piece — without social-feed noise.

**MVP outcome.** A fresh `gallery_showcase.showcase_wall` verse where an owner publishes a visual work with metadata, features it, attaches a material, opens it in a dedicated Work View, and shares it — proven live across owner/member/visitor on desktop and mobile, with no new tables or resource scopes.

---

## 2. What Showcase Wall Is Not

- **Not a feed.** The current gallery route emits a generic feed (`compiler.cjs` `routeMode==='gallery'`). Showcase Wall must emit a dedicated `showcaseWall` surface with a work contract, not a renamed feed.
- **Not Pinterest.** Boards collect/save *other people's* images. Showcase Wall presents the *owner's* work with context. Boards are optional Sets support only.
- **Not Instagram.** No profile-grid engagement energy. Social metrics are secondary and quiet, or hidden.
- **Not Reader with images.** Reader is text-first / archive-first (`metadata.reader`, `contentFamily: text_only`). Showcase Wall is visual-first / display-first (`metadata.showcase`, `contentFamily: image_dominant`).
- **Not Reference Library.** `boards_collections.reference_library` is collection/resource-first. Showcase Wall is work/display-first; materials and sets are support.
- **Not a marketplace.** No checkout, sales, commission intake, CRM, or discovery/trending race in MVP.

---

## 3. Product Surfaces

All surfaces are drawn in `designSpecs.html` (interactive runtime + static frames). Copy uses gallery language (work, wall, statement, materials, set, series, featured); technical terms stay out of the product UI.

1. **Wall Home** — full-bleed landing built on a different architecture than Reader's reading column. A left **gallery spine** carries navigation (wall name → The Wall / Works / Sets / Materials → artist + quiet stats → owner Add-work), the **stage** fills the rest: masthead statement (wall vinyl text) → owner setup strip → a **picture rail** the works hang from → a **full-bleed featured wall hero** → sets strip → the wall grid → Materials + artist paired beneath. A persistent **caption bar** (gallery wall-text) runs along the bottom. Must not read as a feed.
2. **Featured Work** — one (or up to three) owner-*selected* works as a cinematic panel with the gallery red "Selected" dot. Featured ≠ trending.
3. **Work Grid / Wall** — framed works in a loose masonry. Each card = matted frame + museum plaque (title · medium · year · series), a featured marker, an owner-only visibility tag, open action. Likes/comments never lead.
4. **Showcase Work View** — dedicated detail. Large framed image on a lit stage + plaque: title, statement, medium, year, series, credits, client, location, dimensions, process note, attached materials, share (if public), owner edit/feature, back-to-wall. Replaces social post focus. Opens via `focusPostId`.
5. **Materials / Press Kit Shelf** — `verse.library` resources with visual filters (All / Documents / Links / Notes). Per-variant label (Press Kit / Studio Materials / Exhibit Materials). Title, type, description, visibility cue, open action, owner add/manage. **Never** raw signed/private URLs.
6. **Sets / Series** — light grouping: series chips + gallery-room lanes. MVP works on a `series` metadata label; existing boards can back richer sets later. Must function with series alone.
7. **Composer** — image + title + statement + medium/year + visibility (primary); series + credits + attached materials + feature toggle (secondary); client + location + dimensions + process note + display order (advanced, folded). Forces `image_dominant`, writes `metadata.showcase`.
8. **Owner Setup Strip** — checklist shown to owner/admin until complete. Tasks in §12.
9. **Empty States** — owner (action) + visitor (calm) variants for wall / set / materials.
10. **Share / Focus State** — public work shareable; private/member work not publicly shareable; shared link lands in the wall and opens the Work View via `focusPostId`; visitor sees the safe public version.

---

## 4. Roles And Permissions

| Capability | Owner / admin | Member | Logged-in visitor | Anonymous (if permitted) |
|---|---|---|---|---|
| See public works & materials | ✓ | ✓ | ✓ | ✓ |
| See member-only works & materials | ✓ | ✓ | — | — |
| See private works & materials | ✓ | — | — | — |
| Owner setup strip | ✓ | — | — | — |
| Add / edit / delete work | ✓ | — | — | — |
| Feature / unfeature, arrange wall | ✓ | — | — | — |
| Add / manage materials | ✓ | — | — | — |
| Edit wall statement / profile | ✓ | — | — | — |
| Share wall / share public work | ✓ | ✓ | ✓ | ✓ |
| Report content | — | ✓ | ✓ | ✓ |

**Resource access behaviour.** All material access goes through Resource Core gated access (`verseResourceService` resolves a public/signed URL **only after** permission validation). The wall renders titles/types/descriptions from the list endpoint; it requests an access URL lazily on open. Private/member resources are filtered out for unauthorised viewers and never appear (no count leak beyond an optional "N more available to members" affordance). Signed URLs are never embedded in wall cards.

---

## 5. Variants And Starters

Picked at verse creation. Same wall + work contract; different emphasis, starter tasks, and materials label.

| Variant | Starter key | For | Emphasis | Materials label |
|---|---|---|---|---|
| **Artist Portfolio** | `starter_portfolio_wall` | Artists, photographers, illustrators, makers | Featured work, statement, medium/year, press kit | **Press Kit** |
| **Studio Lookbook** | `starter_studio_lookbook` | Studios, agencies, fashion/product teams | Project series, client & credits, lookbook PDF, sets | **Studio Materials** |
| **Exhibition Wall** | `starter_exhibit_wall` | Gallery shows, school showcases, curated archives | Exhibit statement, works in sequence, catalogue, featured piece | **Exhibit Materials** |

**Starter first-run tasks** (per variant copy, same keys §12): add your first work · add a wall statement · feature one work · add a material · create a series (only if boards exposed) .

**Starter resource pack** — `showcase-wall-starter-kit` (placements in `verse.library` **only**, mirroring the Reader Reference Starter Kit): wall-statement template · credits template · press/contact note · licensing/usage note · project-PDF placeholder · exhibit-statement template · process-note template.

---

## 6. Data Contract

**Reuse existing post fields:** `contentFamily: image_dominant`, `layoutFamily: masonry|grid`, `focusMode: gallery`, `media`/`mediaUrls`, caption/`text_content` (fallback description), `hashtags`, `visibility`, author/subaccount, existing engagement counts (available but de-emphasised).

**Add guarded showcase metadata:**

```js
metadata.showcase = {
  kind: "work",
  title:        "string, required, max 200",
  statement:    "string, optional, max 1200",
  medium:       "string, optional, max 120",
  year:         "string, optional, max 20",
  series:       "string, optional, max 120",
  credits:      "string, optional, max 500",
  featured:     false,            // boolean
  displayOrder: null,             // finite number | null
  publishedAt:  "ISO timestamp | null",
  resourceIds:  [],               // same-verse Resource Core IDs
  coverResourceId: null,          // same-verse Resource Core ID | null
  // optional expansion (low-risk, ship if easy):
  client:       "string, optional, max 120",
  location:     "string, optional, max 120",
  dimensions:   "string, optional, max 120",
  processNote:  "string, optional, max 1200"
}
```

**Validation.**
- Allow `metadata.showcase` **only** when the active self-verse recipe is `gallery_showcase.showcase_wall` (mirror the Reader-only guard in `verseService.js` post create/update).
- Strip unknown keys; clamp string lengths; coerce booleans; coerce `displayOrder` to finite number or null; validate `publishedAt` as ISO or null.
- Validate `resourceIds` + `coverResourceId` against **same-verse** Resource Core resources (mirror Reader same-verse resource validation).
- **Do not** confuse with `builder_config.showcase` (verse preview/showcase fields normalised in `verseService.js`) — that is verse-preview metadata, unrelated to work-level `metadata.showcase`.

**Create / update preservation.** Post create persists `metadata.showcase` behind the recipe guard. Post update RPC replaces the metadata column, so update must **merge-preserve** `metadata.showcase` (and any sibling metadata) exactly as Reader does — otherwise work metadata drops on edit.

**Projection (required).** Add a normalised `showcase` projection to **both** feed-list and feed-item responses so the frontend never depends on raw metadata. Reader's Phase-4 live E2E caught a self-verse feed pool that omitted metadata + visibility — Showcase must add the projection *and* verify list/item endpoints live.

**Frontend adapter output** (`showcaseWork`): `{ id, title, statement, medium, year, series, credits, client, location, dimensions, processNote, featured, displayOrder, publishedAt, resourceIds, coverResourceId, coverUrl, mediaUrls, visibility, author, rawPost }`. Adapter prefers projection → raw metadata → generic post fields (Reader `readerWork.js` pattern).

**Ordering.** featured first → `displayOrder` ascending (when present) → `publishedAt`/latest fallback.

**Share enrichment (MVP-if-low-risk).** Public work share uses `metadata.showcase.title` + `statement` for title/description (mirror Reader's share fields in `shareService.js`). Private/member work is not publicly shareable.

**Do not add yet:** `workId`/`exhibitId` entity IDs, `work`/`exhibit` resource scopes, commerce fields, inquiry/contact payloads.

---

## 7. Resource Strategy

- **MVP scope:** `verse.library` only (`scope_type=verse`, `scope_id=null`). No new Resource Core scopes — adding `work`/`exhibit` scope would require backend + frontend allowlists, check constraints, route validation, attach/list/ownership/cleanup behaviour, placement-resolver additions, commands, and tests. Reader proved a recipe feels complete on `verse.library` + metadata references.
- **Materials shelf:** adapt `RecipeResourceMaterials` (already avoids private URLs). Variant-labelled. Filters are visual only (All / Documents / Links / Notes) — no new backend categories.
- **Attached materials:** represented by validated `resourceIds` in `metadata.showcase`; surfaced in the Work View.
- **Permission safety:** list endpoint feeds titles/types/descriptions; access URL is requested on open via gated access; no signed/private URL ever embedded in a card.
- **Future (post-MVP):** work-scoped resources, exhibit-scoped resources, downloadable press package, public inquiry attachments.

---

## 8. Boards / Sets Strategy

- **MVP:** Sets = `metadata.showcase.series` label. Series chips filter the wall; series lanes group it. Functions with zero boards.
- **Optional (low-risk):** surface existing boards as Sets when present (boards APIs exist: list/get/create/add-item/remove-item). Board creation is **not** required for first-run success.
- **Post-MVP:** deep board-backed sets, board cover curation, board↔resource integration. Defer until the work contract + wall surface are proven; avoid drifting into `boards_collections.reference_library` territory (board-first), which Showcase Wall is explicitly not.

---

## 9. Catalog / Compiler Plan

- **Recipe overlay** — add `gallery_showcase.recipes.showcase_wall` to `diversityCatalog.cjs` (mirror the Reader / Hearth / Open Hours overlay shape): recipe meta, region policy, primitive bindings, command capabilities, setup checklist, variants/starters. Bind: `shellKind: showcaseWall`, `contentFamily: image_dominant`, `resourceScope: verse`, `metadataPath: metadata.showcase`, facets (featured / set / latest), materials shelf, **no social-engagement chrome by default**.
- **Presentation defaults** — explicitly define Showcase presentation so it doesn't inherit the archetype's `minimal` (list/stack) default. Force masonry/roomy gallery presentation (the `gallery` style profile already defines masonry + quiet chrome).
- **Builder presentation** (`builderPresentationCatalog.cjs`) — work-first copy ("show your work as a wall, not a feed"; "turn image posts into framed works with statements, credits, materials"; "feature a piece, group works into sets, keep a press kit nearby"). Add capabilities analogous to Reader's `readerWorks`/`referenceShelf` (e.g. `showcaseWorks`, `materialsShelf`) alongside `mediaFeed`, `boards`, `sharedResources`, `designControls`, `commandPanelSetup`. **Flip the roadmap entry** for Showcase Wall from planned → implemented. Audit the static frontend fallback (`verseBuilderCatalog.js`) so its copy doesn't contradict the backend.
- **Allowed design controls** — palette/typography within the Atrium dialect, a **light “white-cube” mode** toggle (bright limestone-plaster wall, mat-white frames) vs the default graphite gallery, wall density (comfortable/tight), featured on/off, social-chrome quiet/hidden. No structural drag/drop in MVP.
- **Compiler route emission** (`compiler.cjs`) — for `routeMode: gallery` + recipe `showcase_wall`, emit `showcaseWall` (verseIdentity + navbar + the wall feature) instead of the generic cloned `feed` feature.
- **Block registration** (`blockPayload.js`) — register `ShowcaseWallBlock` + the Work View block behind the recipe.

---

## 10. Frontend Plan

- **`ShowcaseWallBlock`** — full-bleed self-contained surface (Reader `readerArchiveBlock` pattern, but its own spatial model): a left **gallery spine** for navigation (not top tabs), a stage holding the masthead + **picture rail** + **full-bleed featured hero** + sets strip + wall grid + paired Materials/artist, and a bottom **caption bar**. Fetches works from `/verses/feed` (filtered `image_dominant`, read `showcase` projection), materials from Resource Core (`verse.library`), recipe state for setup. Avoids social chrome + signed-URL leaks. Supports a light/white-cube design-control mode.
- **`showcaseWork` adapter** — Feed V2 post → work (projection → metadata → post fields).
- **`ShowcaseWorkView`** — dedicated detail (Reader `verseReaderBlock` pattern): fetch `/verses/feed/item`, render lit stage + plaque + specs + materials; hydrate `resourceIds` via gated Resource Core; share/`focusPostId` aware.
- **`ShowcaseComposer`** — create/edit via existing post endpoints with `metadata.showcase`; forces `image_dominant`; progressive disclosure; same-verse `resourceIds`.
- **`ShowcaseMaterialsShelf`** — adapt `RecipeResourceMaterials`; variant label; visibility-gated.
- **`SetsStrip` / `SetsLanes`** — series filter + lanes; board-optional.
- **States** — owner/member/visitor; empties for wall/set/materials; skeletons; permission-denied; broken-media keeps the work openable.
- **Mobile** — the spine collapses to a quiet bottom tab bar (The Wall / Works / Sets / Kit) and the caption bar hides; single column: masthead → scrollable sets → featured → two-up framed grid → materials; Work View full-screen; targets ≥ 44px; no horizontal overflow; lazy/windowed media decode.

---

## 11. Command Provider Plan

- **Add a provider** `showcaseCommands.js` + a line in the recipe provider registry + a display label (mirror Reader). Recipe commands are skipped when no recipe key resolves; role-gate to self-verse/recipe + non-visitor for owner actions.
- **Runtime bridge** — `SHOWCASE_RUNTIME_ACTION` event bridged in `verseNav.jsx` (mirror Reader's runtime-action bridge) so command-panel intents drive local wall UI.
- **Commands:** `showcase:new-work`, `showcase:feature-work`, `showcase:manage-wall`, `showcase:open-sets`, `showcase:open-materials`, `showcase:add-material`, `showcase:edit-statement`, `showcase:share-wall`, `showcase:share-work`, `showcase:design-wall`, `showcase:view-setup`, `showcase:report-wall`.
- **Resource commands** stay generic (open/search/add link/add text/upload/import pack), but Showcase setup copy points owners at add-work / feature / add-material.
- **Avoid:** chat-room, channel-management, discovery-rail, scheduler/cadence, prompt/gathering, marketplace commands.

---

## 12. Setup Journey

Setup tasks reuse the existing `setup_tasks` / `COMPLETE_SETUP_TASK` system. Keys → labels:

| Task key | Owner-facing label | Intent |
|---|---|---|
| `add-wall-statement` | Add a wall statement | `SHOWCASE_EDIT_STATEMENT` |
| `publish-first-work` | Publish your first work | `SHOWCASE_NEW_WORK` |
| `add-work-details` | Add work details | `SHOWCASE_EDIT_WORK` |
| `feature-first-work` | Feature one work | `SHOWCASE_FEATURE_WORK` |
| `add-first-material` | Add a material | `SHOWCASE_ADD_MATERIAL` |
| `create-first-series` | Create a series | `SHOWCASE_MANAGE_SETS` |
| `share-showcase` | Share the wall | `SHOWCASE_SHARE_WALL` |

**Completion behaviour.** The strip shows for owner/admin until all tasks complete (or dismissed), then collapses. `create-first-series` appears only when boards are exposed (otherwise series is satisfied by a work carrying a series label). Copy stays plain — no jargon.

---

## 13. Share / Focus Plan

- **Share wall** — verse-level share, unchanged destination; title/description from wall name + statement.
- **Share public work** — verse-post share; title/description from `metadata.showcase.title` + `statement`.
- **Block private share** — private/member works expose no public share affordance; Work View shows a safe "not shareable" / "members only" state.
- **focusPostId** — a shared work link lands inside the wall and opens the **Showcase Work View** (not social post focus). Visitor sees only the public version; gated materials stay gated.

---

## 14. Testing And QA Plan

- **Backend contract tests** — `metadata.showcase` validation (allow only under recipe; strip/clamp/coerce); create persistence; update merge-preserve; same-verse `resourceIds`/`coverResourceId` validation; feed-list + feed-item `showcase` projection; visibility projection; share enrichment.
- **Catalog/compiler tests** — recipe materialises (variants, setup, command capabilities, primitive bindings); compiler emits `showcaseWall` for the gallery route under the recipe; roadmap flips to implemented; builder copy consistent (backend vs `verseBuilderCatalog.js`).
- **Frontend build/unit** — adapter normalisation; shelf visibility gating; composer writes `metadata.showcase`; ordering (featured → displayOrder → latest).
- **Resource privacy** — no signed/private URLs in DOM/cards; gated access only; unauthorised viewers never receive private/member resources.
- **Browser acceptance** — desktop/tablet/phone; owner/member/visitor; empties; Work View; focusPostId landing; share wall + share public work; private-not-shareable.
- **Live proof** — see §15 Phase 5.
- **Fresh-user UX pass** — see §15 Phase 6.

---

## 15. Implementation Phases

> Mergeable, ordered. Each phase ships its own report under `docs/recipes/showcase-wall/reports/`. Do not bundle phases.

### Phase 0 — Preflight Audit
- **Purpose:** verify current `gallery_showcase`, feed, media, share, resource, board, command contracts before writing code.
- **Answer:** Can image posts preserve showcase metadata today? (No — create/update only handle Reader metadata.) Which feed endpoints omit metadata/visibility? Does Resource Core support Materials with `verse.library` only? (Yes.) Does the generic gallery route need replacement? (Yes.) Are boards safe for MVP Sets? (Optional only.) What live proof is required?
- **Executor:** backend-leaning recon agent. **Files (read-only):** `diversityCatalog.cjs`, `compiler.cjs`, `verseService.js`, `verseResourceSchemas.js`, `verseResourceService.js`, `resourcePackRegistry.js`, boards model/service, command registry.
- **Acceptance gate:** a written audit confirming no new tables/scopes needed and listing exact insertion points. **Report:** `phase0_preflight_audit.md`.

### Phase 1 — Backend / Data Contract
- **Purpose:** add guarded `metadata.showcase` support.
- **Includes:** showcase metadata helper (validate/strip/clamp/coerce under recipe guard); create preservation; update merge-preserve; same-verse `resourceIds`/`coverResourceId` validation; feed-list projection; feed-item projection; visibility projection; share title/statement enrichment (if low-risk); backend contract tests; live data proof if credentials available.
- **Executor:** backend agent. **Files:** `verseService.js` (post create/update, feed list/item, projection), `schemas/versePostUpdateSchema.js`, `shareArch/shareService.js`, `sharedModels.js`.
- **Acceptance gate:** metadata survives create + update; projection present on list + item; resource validation rejects cross-verse IDs; tests green. **Report:** `phase1_backend_data_contract_report.md`.

### Phase 2 — Catalog / Compiler Foundation
- **Purpose:** make Showcase Wall a real recipe in catalog/compiler/builder.
- **Includes:** add `gallery_showcase.recipes.showcase_wall` (variants/starters/setup/primitive bindings/command capabilities); builder presentation copy; roadmap planned→implemented; presentation defaults force masonry; compiler emits `showcaseWall`; frontend block-registration scaffold; resource pack metadata (`showcase-wall-starter-kit`); contract tests.
- **Executor:** catalog/compiler agent. **Files:** `diversityCatalog.cjs`, `builderPresentationCatalog.cjs`, `builderCatalog.cjs`, `compiler.cjs`, `resourcePackRegistry.js`, `resourcePackPlacementResolver.js`, `blockPayload.js`, `verseBuilderCatalog.js`, `recipeInstanceService.js`.
- **Acceptance gate:** recipe selectable in builder; compiler route emits `showcaseWall`; copy consistent. **Report:** `phase2_catalog_compiler_report.md`.

### Phase 3 — Frontend Product Surface
- **Purpose:** build the real Showcase Wall UI (to `designSpecs.html`).
- **Includes:** `ShowcaseWallBlock` (left gallery spine nav, picture rail, full-bleed featured hero, bottom caption bar); `showcaseWork` adapter; wall grid of hung framed works; sets strip/lanes; Materials/Press Kit shelf; `ShowcaseWorkView`; composer; owner/member/visitor states; empties; light/white-cube mode; mobile (spine → bottom tabs); share/`focusPostId`.
- **Executor:** frontend agent. **Files (new):** `blocks/features/showcaseWallBlock.jsx`, `blocks/features/showcase/showcaseWork.js`, `ShowcaseComposer.jsx`, `ShowcaseMaterialsShelf.jsx`, `verseShowcaseWorkBlock.jsx`. **Files (touched):** `feedBlock.jsx` (route open → Work View for showcase posts), `Verse.jsx`, layout/region.
- **Acceptance gate:** matches the design spec across breakpoints + roles; no social-feed UI reused unchanged; no signed-URL leaks. **Report:** `phase3_frontend_surface_report.md`.

### Phase 4 — Commands / Setup / Resource Pack
- **Purpose:** wire owner workflows + starter supports. (May merge into Phase 3 if small, but must be accounted for.)
- **Includes:** `showcaseCommands.js` provider + registry line + label; `SHOWCASE_RUNTIME_ACTION` bridge in `verseNav.jsx`; setup task actions; materials/resource commands; starter resource pack import; design/stats/report commands.
- **Executor:** frontend/commands agent. **Files:** `commands/providers/recipes/showcaseCommands.js`, `recipeProviderRegistry.js`, `commandRegistry.js`, `verseNav.jsx`.
- **Acceptance gate:** every command is honest (no unhandled intent); role-gated; setup advances correctly. **Report:** `phase4_commands_setup_report.md`.

### Phase 5 — Live E2E QA + Hardening
- **Purpose:** prove the recipe works live and patch bugs.
- **Includes:** create a fresh Showcase Wall verse; enter runtime; publish a visual work; edit it; feature it; attach a material; open Work View; share work/wall; `focusPostId` landing; owner/member/visitor tests; resource-privacy test; mobile/browser acceptance; zero-residue cleanup.
- **Executor:** QA agent with live credentials. **Acceptance gate:** all flows pass live; the Phase-1-style feed metadata/visibility omission is specifically re-checked on the live self-verse feed pool. **Report:** `phase5_live_e2e_report.md`.

### Phase 6 — Fresh-User UX Acceptance
- **Purpose:** prove a normal user understands and uses the recipe. (May merge with Phase 5.)
- **Includes:** creator-option clarity; first owner screen; no jargon; not over-explained; composer friendliness; materials-shelf clarity; visitor comprehension; mobile first-use; copy cleanup.
- **Executor:** UX-acceptance agent. **Acceptance gate:** the §1 "I walked into a quiet gallery…" bar is met with three works. **Report:** `phase6_fresh_user_ux_report.md`.

---

## 16. MVP Boundary

**Must include.** Catalog recipe entry; builder copy + roadmap flip; compiler `showcaseWall` emission; `ShowcaseWallBlock`; work adapter; Work View; guarded `metadata.showcase` create/update preservation; feed-list + feed-item projection; image-dominant works on existing posts; featured behaviour; base fields (title, statement, medium, year, series, credits); materials via `verse.library`; materials/press-kit shelf with permission-gated access; owner setup checklist; Showcase command provider; safe public share + focus; owner/member/visitor states; empties (wall/materials); mobile; fresh-verse acceptance proof; browser visual proof.

**Should include if low-risk.** Optional board-backed Sets display; `displayOrder`; `coverResourceId`/cover selection if media helpers make it easy; showcase-specific share title/description; starter resource pack; basic stats via existing analytics.

**Post-MVP.** Work-scoped resources; exhibit-scoped resources; drag-and-drop wall ordering; advanced wall sections; downloadable press package; public inquiry/commission CTA; work-view analytics; first-class Work/Exhibit tables; deep board/resource integration; rich curator tools.

**Must not include in MVP.** New DB tables; new Resource Core scopes; marketplace/sales; chat rooms/channels; discovery rails; scheduler/cadence/prompt/gathering; generic feed-only surface; hardcoded production starter posts; any private/signed URL leak; internal implementation terminology in product copy.

---

## 17. Risks And Mitigations

| Risk | Severity | Evidence | Mitigation |
|---|---|---|---|
| Shipping a renamed feed | High | Gallery route emits generic feed today | Dedicated `showcaseWall` block + `ShowcaseWorkView`; enforce the §1 distinctiveness test in QA |
| Showcase metadata not preserved | High | Create/update handle Reader metadata only | Guarded `metadata.showcase` helper + update merge-preserve (Phase 1) |
| Feed responses omit metadata/visibility | High | Reader Phase-4 live bug | Add `showcase` projection on list + item; re-verify live (Phase 5) |
| Private resource leak | High | Resource access is permission-gated; shelves must not expose signed URLs | Use Resource Core gated access only; never embed signed/private URLs |
| Boards pull toward Reference Library | Medium | `boards_collections` is board-first | Boards are optional Sets, not the MVP backbone |
| Style defaults don't guarantee masonry | Medium | Archetype defaults to `minimal` (list/stack) | Recipe explicitly sets gallery/masonry presentation defaults |
| Share copy stays generic | Medium | Reader-only share fields today | Add showcase title/statement enrichment (MVP-if-easy) |
| Product copy overpromises | Medium | Roadmap only says planned | Keep MVP copy to works/wall/materials/featured/sets |
| Naming collision with `builder_config.showcase` | Low–Med | Verse-preview showcase normalisation exists | Keep work-level `metadata.showcase` distinct from verse-preview showcase |

**Open questions for product** (decide before Phase 1): exact required `metadata.showcase` fields; Sets in MVP or post-MVP; hide vs quietly show social engagement; share enrichment in MVP; which starter variant ships first.

---

## 18. Design Spec Mapping

How `designSpecs.html` maps to implementation:

| Design spec element | Implementation component |
|---|---|
| Wall Home runtime (spine, masthead, picture rail, featured hero, grid, caption) | `ShowcaseWallBlock` |
| Left gallery spine navigation (rooms, not top tabs) | `ShowcaseWallBlock` nav region + recipe route |
| Picture rail + hung framed work + plaque, red "Selected" dot | `FramedWork` / `FeaturedPanel` (within the block) |
| Full-bleed featured wall hero | `FeaturedPanel` |
| Bottom caption bar (gallery wall-text, updates per screen) | `ShowcaseWallBlock` caption region |
| Work View (lit stage, plaque, specs, materials) | `ShowcaseWorkView` (`verseShowcaseWorkBlock.jsx`), opened via `focusPostId` |
| Materials / Press Kit shelf (All / Documents / Links / Notes) | `ShowcaseMaterialsShelf` over `verse.library` (adapt `RecipeResourceMaterials`) |
| Sets strip + gallery-room lanes | `SetsStrip` / `SetsLanes` on `metadata.showcase.series` |
| Composer (primary/secondary/advanced) | `ShowcaseComposer` writing `metadata.showcase` |
| Owner setup strip | existing setup-task system + §12 keys |
| Empty states (owner/visitor) | `ShowcaseEmptyStates` |
| Visibility tags, red dot, status chips (icon + label) | shared atoms; never colour-only |
| Atrium graphite palette (+ optional light white-cube mode) / type roles | recipe design-control defaults; quiet chrome so works carry colour |
| Audience / device / content toggles | runtime role + breakpoint + populated/empty states |

---

## 19. Handoff Packet

**For the first implementation agent (start at Phase 0 → Phase 1):**

Build `gallery_showcase.showcase_wall` as a *real recipe surface*, not a prettier feed. The platform reuses almost all plumbing — Feed V2 posts, media, visibility, Resource Core (`verse.library`), share, command panel, optional boards. The value is the **work-level contract** (`metadata.showcase`) plus the **wall/work presentation layer**. Apply Reader's implementation discipline to a visual portfolio product.

1. **Phase 0:** confirm insertion points; confirm no new tables/scopes.
2. **Phase 1:** add guarded `metadata.showcase` create/update preservation, same-verse resource validation, feed list + item projection, share enrichment if low-risk. This is the foundation everything else reads.
3. **Phase 2:** add the recipe overlay + variants/starters/setup/commands; emit `showcaseWall`; flip the roadmap; force gallery presentation defaults.
4. **Phase 3:** build `ShowcaseWallBlock`, the `showcaseWork` adapter, the Work View, materials shelf, composer, empties, mobile — to `designSpecs.html`.
5. **Phase 4:** wire the Showcase command provider + runtime bridge + starter pack.
6. **Phase 5–6:** prove live across owner/member/visitor on desktop + mobile; resource-privacy + `focusPostId` proofs; fresh-user clarity pass.

**Keep resources at `verse.library`. No new tables. No new scopes. No social-feed dominance. No signed-URL leaks. Gallery language in all product copy.**

The bar: *a visitor walks into a quiet gallery, knows whose wall it is and what it shows, knows which piece to open first, understands each work, can reach the press materials, and can share a single piece — and it feels intentional with only three works.*
