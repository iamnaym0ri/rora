# Showcase Alternative Layouts — Production Implementation Report

Date: 2026-08-16  
Baseline branch / HEAD: `main` / `4b5fd41cbabd3bfeb22efb56bf6bacdb04c17231`  
Final HEAD: `4b5fd41cbabd3bfeb22efb56bf6bacdb04c17231` (unchanged; no commit was authorized)  
Final status: **GREEN / READY_FOR_OWNER_DEPLOYMENT_AND_REAL_VERSE_TEST**

## 1. Outcome

The Showcase recipe now supports three recipe-scoped, durable presentation layouts through one runtime host and a closed static registry:

| Layout | Stable ID | Production root |
|---|---|---|
| Home Rail (canonical) | `showcase.layout.homeRail.v1` | `ShowcaseHomeRailRoot` |
| Exhibition Promenade | `showcase.layout.promenade.v1` | `ShowcasePromenadeRoot` |
| Catalogue Cabinet | `showcase.layout.cabinet.v1` | `ShowcaseCabinetRoot` |

An absent layout key resolves to Home Rail for backward compatibility. A present but unknown key resolves to the bounded `showcase.layout.unrecognized` unavailable state. Unknown values and path-shaped strings never fall back and cannot select a module dynamically.

The two new roots implement the supplied standalone designs as production React/CSS presentations over the existing Showcase runtime. The standalone HTML harnesses, fixtures, sample data, annotations, and embedded runtimes were not copied into production.

No database migration, new endpoint, RPC change, Design Studio schema/hash change, capability vocabulary change, or service-signature change was required.

## 2. Authority and source reconciliation

The implementation used the authority order declared in `docs/parking3.md`: current repository contracts first; its implementation requirements second; `docs/instructions.md` as the design blueprint; `docs/parking.html` and `docs/parking2.html` as visual/responsive specifications; and the deep-recon brief plus canonical screenshots as supporting evidence.

Editorial corrections from the brief were applied:

- the duplicate blueprint `ShowcaseWorkPlate` row was treated as one primitive;
- the implementation executor is GPT-5.6 Sol, not the blueprint's historical “later Opus pass” wording;
- discussion UI uses server-issued `canComment` / `canReply`, never prototype viewer state.

### Proposed-to-actual source mapping

| Blueprint concept | Actual production source | Reconciliation |
|---|---|---|
| proposed thin `ShowcaseHost` | `rora-frontend/src/blocks/features/showcase/ShowcaseHost.jsx` | Owns the single runtime mount, Resource subscription, routing, capabilities, focus, composer, detail, discussion, and overlays. |
| canonical Home Rail root | `rora-frontend/src/blocks/features/showcase/roots/ShowcaseHomeRailRoot.jsx` | Extracted canonical placement without adding a second runtime owner. |
| Exhibition Promenade | `rora-frontend/src/blocks/features/showcase/roots/ShowcasePromenadeRoot.jsx` and `src/verse-showcase-promenade.css` | Art-first wall, aspect-honest promenade, responsive Rooms dialog, doorway navigation, adjacent strip in detail. |
| Catalogue Cabinet | `rora-frontend/src/blocks/features/showcase/roots/ShowcaseCabinetRoot.jsx` and `src/verse-showcase-cabinet.css` | Provenance mast, index, lead record, structured catalogue, Series register, compact index dialog. |
| proposed aspect/record/shared primitives | `rora-frontend/src/blocks/features/showcase/presentation/ShowcaseLayoutParts.jsx` | Shared normalized Work/media logic; the roots arrange it but do not fetch or grant authority. |
| proposed shared dialog | `rora-frontend/src/blocks/features/showcase/presentation/ShowcaseDialog.jsx` | Initial focus, Tab containment, Escape dismissal, background inertness, exact focus return. |
| closed registry and unavailable state | `showcaseLayoutRegistry.js`, `showcaseLayoutCatalog.js`, `ShowcaseLayoutUnavailable.jsx` | Static imports and exact IDs; the catalog is data-only and safe for Creator. |
| durable recipe selection | `backend-logic/verseArch/showcase/layoutSelection.js` | Validates create input, writes/reads `runtime_flags.showcase.layoutId`, and projects the generic `recipeState.layoutKey`. |
| generic recipe integration | `recipeLayoutSelection.js`, `verseService.js`, `showcaseRuntimeService.js` | Preserves the existing atomic create writer and service signatures. |
| Creator selection | `rora-frontend/src/pages/VerseCreatorFlow.jsx` | Three native radio cards, responsive notes, review summary, and recipe-scoped `recipeLayout` payload. |
| existing Showcase entry point | `rora-frontend/src/blocks/features/showcaseWallBlock.jsx` | Retained as a compatibility re-export of the new host. |

## 3. Architecture and contract proof

`ShowcaseHost` is the sole owner of `useShowcaseRuntime`. It also owns the one Resource list/subscription path and all mutation/navigation state. The registry selects one presentation root after runtime resolution. No root imports the runtime hook, calls a Showcase endpoint, subscribes to Resource events, or derives permissions.

The shared `ShowcaseLayoutParts` model supplies destinations, media descriptors/aspect classification, featured/collection presentation data, setup surfaces, Materials/About, and a single stage gate for composer/detail/error/discussion. Each root consumes the same data and callbacks and changes placement only.

The static registry contains only the three exact IDs above. It has no dynamic import, path interpolation, remote component name, database-driven module reference, or arbitrary component lookup. The authenticated path reads `verse.recipeState.layoutKey`; the public wall reads the same safe layout projection from `runtime.layoutKey`.

### Creation, persistence, and projection

1. Creator keeps Showcase selection in recipe-scoped state and sends `builder_config.recipeLayout` only for `showcase_wall`.
2. Backend validation accepts only the three exact Showcase IDs and rejects malformed, unknown, wrong-recipe, and cross-recipe values.
3. The existing `create_verse_with_recipe_instance` path atomically persists `runtime_flags.showcase.layoutId` with the recipe instance.
4. `projectRecipeStateLayout(instance)` projects the same value as generic `recipeState.layoutKey`.
5. The Showcase runtime/public wall adds the safe layout projection without changing existing request or response meanings.
6. Recipe migration carries the value only when the source and target remain the same Showcase identity; otherwise the recipe-scoped flag is dropped.

The existing Channel Hub and Reader layout selectors remain mutually exclusive. Their contract suites stayed green after the generic projection integration.

## 4. Request and listener ledger

The pre-implementation recon found one semantic Showcase runtime request, one Works page, and one Resource list on authenticated entry, in addition to the existing Verse shell calls; public entry used one wall request. Development StrictMode could replay effects. The host also lacked a main-load generation/abort guard. Historical wording claiming only “2 initial requests” omitted shell and Resource ownership.

After extraction, all three roots share the identical request ledger. The certification test opens each root independently, records every mocked request, asserts exactly one `/showcase/runtime` request, and byte-compares the sorted ledgers. Roots add zero fetches, subscriptions, timers, or invalidation paths. Runtime, Works, and Resource loads now use AbortController/generation protection so an older Verse target cannot replace newer state. The one existing `rora:resource-changed` listener remains host-owned.

The bounded server-side duplication described by recon (runtime summary/setup probes alongside the client Works/Resource reads) was not broadened or multiplied. Consolidating those server reads is a separate performance change and was not necessary for layout correctness.

## 5. Layout behavior and responsive evidence

### Exhibition Promenade

- A 56 px lintel and art-first opening replace Home Rail placement.
- The lead art precedes wall text at compact widths.
- Promenade panels use recorded media dimensions: landscape at ratio `>= 1.15`, portrait at `<= 0.87`, square otherwise; missing dimensions use only the documented `1.28` fallback.
- Panel geometry preserves varied aspect character within bounded widths rather than flattening Works into uniform cards.
- Desktop/tablet and compact navigation are structurally distinct. The compact Rooms dialog is the same accessible shared dialog used elsewhere.
- Work detail preserves a neighboring strip and uses the existing uncropped detail media behavior.

### Catalogue Cabinet

- The root begins with a provenance mast and destination strip.
- The standing index exposes Series, medium, year, material, and artist fields already present in the normalized projection.
- A lead record, structured record catalogue, and Series register create the requested index-first hierarchy.
- Compact layouts replace the standing index with the accessible Catalogue index dialog without changing navigation authority.

### Evidence index

The automated geometry matrix covers 1440, 1280, 1024, 768, 390, 320, and a 640 px viewport at 200% zoom for both roots. Every frame asserts one layout root, one `main`, one Showcase scroll owner, no document/root horizontal overflow, and no visible-overflow descendant wider than its box.

| Layout | Desktop evidence | Phone evidence | Structured measurements |
|---|---|---|---|
| Exhibition Promenade | [promenade-1440.png](showcase-alternative-layouts-implementation-evidence/promenade-1440.png) | [promenade-390.png](showcase-alternative-layouts-implementation-evidence/promenade-390.png) | [measurements.ndjson](showcase-alternative-layouts-implementation-evidence/measurements.ndjson) |
| Catalogue Cabinet | [cabinet-1440.png](showcase-alternative-layouts-implementation-evidence/cabinet-1440.png) | [cabinet-390.png](showcase-alternative-layouts-implementation-evidence/cabinet-390.png) | same ledger |

The durable PNGs are representative visual evidence; the NDJSON is the complete responsive geometry, request-ledger, and Axe result record.

## 6. Authority and security negative proof

- Layout roots receive capabilities and callbacks; they do not infer owner/member/public authority.
- `canComment` and `canReply` are preserved from the server discussion projection as separate capabilities.
- Public Work sharing retains the canonical pathname and `?work=` search state.
- Protected media continues through existing safe descriptors/fresh-access helpers; unavailable media does not expose an internal denial reason.
- Owner-only visibility controls render only when the Work projection itself is present.
- Unknown/path-shaped layout keys fail closed to a typed unavailable root.
- No endpoint, RLS policy, grant, role, moderation rule, auth decision, or capability vocabulary changed.

## 7. Accessibility and focus

The shared dialog provides initial focus, cyclical Tab/Shift+Tab containment, Escape dismissal, inert background content, and exact trigger restoration. Navigation from inside a dialog intentionally transfers focus to the destination heading instead of restoring the obsolete trigger.

Destination changes focus the new destination heading. Opening a Work focuses its heading; browser Back restores the exact Work trigger. Heading hierarchy is logical in canonical and alternative empty/populated states. Coarse-pointer actionable controls have a 44 px minimum target. The launcher gutter is explicit at each canonical breakpoint. Automated Axe scans for representative Promenade and Cabinet frames report zero serious or critical violations.

## 8. Design Studio compatibility

The frozen Showcase Design Studio contract remains unchanged:

- archetype/recipe/version: `gallery_showcase/showcase_wall/1`;
- schema/capability: `1.3.0` / `1.1.0`;
- active hash: `sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936`;
- existing 13 mutable coordinates and protected surfaces remain authoritative;
- layout choice lives in recipe-instance configuration, not presentation configuration.

All roots continue to consume the existing `--swz-*` token projection. No Design Studio source, compiler, preset, binding, hash, apply route, or preview catalogue was modified. The focused frozen-contract suite passed 11/11. The live ingestion-oriented check could not execute in this local shell because `SUPABASE_URL` was absent; that is an environment verification limitation, not a product-code or contract failure.

## 9. SLR disposition

| ID | Final disposition | Evidence / boundary |
|---|---|---|
| SLR-01 | **Fixed** | The 1154-line combined component is now a compatibility re-export; one thin host and three presentation roots own distinct responsibilities. Canonical parity suite passed 21/21. |
| SLR-02 | **Fixed** | Shared dialog implements initial focus, trap, Escape, inert background, and exact restoration. |
| SLR-03 | **Fixed** | Destination, Work-open, dialog-navigation, and browser-Back focus recovery are tested in both new roots. |
| SLR-04 | **Fixed** | Discussion authority uses server `canComment` / `canReply`; roots never derive it from viewer role. |
| SLR-05 | **Fixed** | Public share preserves pathname plus search, including `?work=`. |
| SLR-06 | **Fixed** | Main, Series, load-more, and deep Work loads use abort/generation guards. |
| SLR-07 | **Design-around satisfied; optimization deferred** | One host keeps the request/listener ledger identical across roots. Pre-existing bounded server read consolidation is separate performance work. |
| SLR-08 | **Deferred product decision** | Existing newest-first pagination and page-local `displayOrder` semantics are preserved; no false global-order claim was added. |
| SLR-09 | **Deferred product decision** | No invented stale/offline or independent Artist/Series failure authority was added. Existing truthful states are preserved. |
| SLR-10 | **Fixed** | New roots and canonical coarse-pointer actions meet the 44 px floor. |
| SLR-11 | **Deferred product decision** | Setup dismissal persistence remains session-local; layout work did not create a new persistence contract. |
| SLR-12 | **Audit mismatch recorded** | Tests/report use the current full request ledger, actual focus assertion, and reel topology rather than stale historical prose. |
| SLR-13 | **Audit mismatch recorded** | Series remains the current Work facet; no unsupported entity or Shape Contract successor was invented. |
| SLR-14 | **Audit mismatch recorded** | Frozen Design Studio preview claims were not expanded or its hash changed during layout implementation. |
| SLR-15 | **Deferred product decision** | Owner-only curation remains the exact current authority; no delegated curator role was added. |
| SLR-16 | **Deferred product decision** | Existing Resource descriptor gate and legacy fallback are preserved; no rendition platform was invented. |
| SLR-17 | **Deferred product decision** | Archive/restore/delete, save, Series CRUD, and moderation controls remain excluded. |
| SLR-18 | **Design-around satisfied** | The active Series filter remains visible; navigation does not silently redefine or clear its semantic URL state. |
| SLR-19 | **Fixed** | Canonical mast/lintel/strip reserve an explicit `--sw-launcher-gutter` at responsive placements. |
| SLR-20 | **Fixed** | Canonical and new-root empty states retain logical heading levels; owner-empty canonical tests were corrected to assert the actual hierarchy. |

Status accounting:

- Fixed: SLR-01–06, SLR-10, SLR-19, SLR-20.
- Partially fixed: none.
- Design-around satisfied without contract expansion: SLR-07 and SLR-18.
- Deferred product decisions: SLR-08, SLR-09, SLR-11, SLR-15–17.
- Audit mismatches: SLR-12–14.
- Unresolved implementation blockers: none.

## 10. Verification

### Baseline

- Frontend production build: passed before implementation.
- Core local contracts: passed before implementation.
- Showcase Design Studio ingestion check: not runnable because the backend environment lacked `SUPABASE_URL`; no live database action was attempted.

### Final focused results

| Verification | Result |
|---|---|
| `node backend-logic/tests/showcaseLayoutSelectionContract.mjs` | 9/9 passed |
| `node backend-logic/tests/channelHubLayoutSelectionContract.mjs` | 26/26 passed |
| `node backend-logic/tests/readerLayoutSelectionContract.mjs` | 35/35 passed |
| `node backend-logic/tests/showcaseCanonicalRuntimeContract.mjs` | 36/36 passed |
| `node backend-logic/tests/showcaseDiscussionContract.mjs` | 14/14 passed |
| `node backend-logic/tests/showcaseDesignStudioContract.mjs` | 11/11 passed |
| `npx playwright test tests/visual/showcase-owner-polish-r4.spec.ts` | 21/21 passed |
| `npx playwright test tests/visual/reader-layout-selection.spec.ts --grep "Showcase"` | 3/3 Creator Showcase cases passed |
| `npx playwright test tests/visual/showcase-layouts.spec.ts` | 27/27 passed; clean evidence regenerated from final code |
| focused ESLint over changed Showcase/Creator production sources | passed with zero errors/warnings; the repository ESLint config does not select the TypeScript Playwright files |
| `npm run build` in `rora-frontend` | passed |
| `git diff --check` | passed |

The Vite production build proves all static roots and their isolated CSS compile through the shipped entry graph. The closed-registry test additionally proves one selected root only and fail-closed behavior for unknown/path-shaped keys.

Vite continues to emit its non-failing large-chunk advisory for the existing aggregate application bundles. The build completes successfully; bundle splitting was not broadened into this layout change.

## 11. File ownership and dirty-worktree classification

### Implementation-owned changes

- Shared host/runtime: `ShowcaseHost.jsx`, the `showcaseWallBlock.jsx` compatibility entry, `useShowcaseRuntime.js`, `ShowcaseWorkView.jsx`, `ShowcaseDiscussion.jsx`, `ShowcaseAbout.jsx`, shared presentation modules, and canonical `verse-showcase.css` polish.
- Layout A: `ShowcasePromenadeRoot.jsx` and `verse-showcase-promenade.css`.
- Layout B: `ShowcaseCabinetRoot.jsx` and `verse-showcase-cabinet.css`.
- Creator/selection seam: `VerseCreatorFlow.jsx`, backend `showcase/layoutSelection.js`, `recipeLayoutSelection.js`, `verseService.js`, and `showcaseRuntimeService.js`.
- Tests/evidence: new Showcase layout contract/spec, focused fixture/assertion updates, compatibility updates to Channel Hub/Reader/Showcase contracts, PNG captures, and NDJSON ledger.
- Report: this file.

### Preserved pre-existing/user-provided dirty inputs

`docs/instructions.md`, `docs/parking.html`, `docs/parking2.html`, `docs/parking3.md`, the deep-recon report, and its recon-evidence directory were already modified or untracked inputs at baseline. They were read as authority/context and were not edited by this implementation.

No unrelated backend function or repository area was modified.

## 12. Migration and authorization verdict

**Migration verdict: no migration required.** The existing JSON `runtime_flags` storage, current atomic creation RPC, and generic recipe-state projection fully support the feature.

No commit, push, PR, deployment, migration, database binding/sealing, live database write, or live Verse mutation was performed. Those actions remain for the owner after diff and evidence review.
