# Collection Atlas Recipe Phase 6 Fresh-User UX Acceptance + Visual Polish Report

## 0. Phase Context
- **Recipe:** `boards_collections.collection_atlas` (Collection Atlas — "The Field Table")
- **Phase:** Phase 6 — Fresh-User UX Acceptance + Visual Polish (final MVP verdict phase)
- **Date:** 2026-07-04
- **Executor:** Claude Code (Opus 4.8)
- **Branch / commit:** `main` @ `3832c64d` (the whole Collection Atlas build — Phases 1–5 — remains uncommitted in the working tree, per Phase 5 §0; Phase 6 adds frontend polish + one new browser spec + this report, also uncommitted)
- **Source docs read:** `docs/parking3.md` (this brief); repo-root `docs/blueprint.md` + `docs/designSpecs.html` (the `.ca-*` Field-Table spec); all Collection Atlas Phase 0–5 + Phase −1A/−1B reports; Showcase Phase 6 fresh-user precedent (`tests/visual/showcase-phase6.spec.ts` + its report) and Reader Phase 5 precedent.
- **Files changed:**
  - **FIX** `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx` — surface the setup strip on the empty owner atlas (first-load guidance); drop the keystone entry from the "More in the atlas" worktable so the featured entry isn't shown twice.
  - **FIX** `rora-frontend/src/blocks/features/collection-atlas/AtlasComposer.jsx` — **CSS-collision fix** (toggle switch class `sw` → `caswitch`; a bare `.sw` collided with the Showcase Wall root class); expose the Source URL field for `reference` entries and whenever a URL already exists (not only `link`).
  - **FIX** `rora-frontend/src/verse-collection-atlas.css` — rename `.ca-toggle .sw` → `.ca-toggle .caswitch` (the collision fix) with a guard comment.
  - **FIX** `rora-frontend/src/blocks/features/collection-atlas/AtlasBar.jsx` — `aria-label`/`title` on the compose + share buttons (they are icon-only on phone).
  - **FIX** `rora-frontend/src/blocks/features/collection-atlas/AtlasEntryLedger.jsx` — remove the redundant ternary (`isReference ? (entry.note ? entry.title : entry.title) : entry.title` → `entry.title`), the unused `onOpenResource` prop, and the unused `GridRef` import (the dead code Phase 5 §20 flagged).
  - **FIX** `rora-frontend/src/blocks/features/collection-atlas/atlasKit.jsx` — remove the twin redundant ternary + unused `plate` param in `Vis`.
  - **NEW** `rora-frontend/tests/visual/collection-atlas-phase6.spec.ts` — a 26-test fresh-user acceptance + device-matrix + overflow/collapse scan + Command-Panel click-through spec.
  - **NEW** this report + `rora-frontend/test-results/collection-atlas-phase6/` (25 device/state screenshots).
  - **Zero backend / catalog / compiler / metadata / share / resource changes.** No SQL, migrations, tables, scopes, routes, or share types added.
- **Tests run:** the new 26-test Playwright spec (real block × real compiled manifest × owner/member/visitor, mocked network) + all 6 Collection Atlas contracts + Resource Pack contracts + Reader/Showcase regression + builder/compiler regression + frontend `npm run build` + `git diff --check` + the Phase 5 self-cleaning live probe re-run (78/78, zero residue).
- **Fresh test verse:** a compiled `boards_collections.collection_atlas` fixture (`research_collection` variant, slug `ca-phase6-browser`, verse id `990701`) mounted in-browser against a mocked API — **no DB writes** from the browser pass. The live-probe re-run used its own self-cleaning throwaway verse in the 950M band.
- **Screenshot/device artifacts:** `rora-frontend/test-results/collection-atlas-phase6/*.png` (25 shots across 7 viewports + empty/error/composer/sources/ledger/command/role states).
- **Cleanup status:** browser pass wrote nothing to any DB; the live-probe re-run left **zero residue** across all 7 tables.

## 1. Executive Verdict
- **Overall status:** 🟢 **GREEN — Collection Atlas MVP complete.**
- **Fresh-user UX:** PASS — a fresh owner lands on the Field Table, immediately sees the setup checklist **and** the "Start the atlas with one entry" CTA, understands the collect → group → source → revisit loop, and can walk the whole first-use path (first entry → section → source → pin/feature → import starter kit → share) from the surface + Command Panel.
- **Visual fidelity:** PASS — the `.ca` Field-Table identity holds across every viewport (dark felt + graticule, cream index plates, section-map legend with bands, keystone, pinned lane, card-catalogue source drawer, entry dossier). No Showcase `.sw-*` / Reader / Pinterest / grungeBoard language.
- **Device matrix:** PASS — 1440 / 1280 / 1024 / 820 / 430 / 390 / 360 all render with **zero true horizontal overflow** and **zero collapsed controls** (automated scan on every surface); intentional scroll rails excluded.
- **Composer UX:** PASS after fix — one real layout bug (Feature/Pin toggles ballooning to full viewport height from a cross-recipe CSS collision) found by the screenshot pass and fixed; title-gated submit, friendly URL validation, progressive advanced disclosure, usable phone/tablet.
- **Source cabinet UX:** PASS — card-catalogue drawer, typed rows, visibility marks, long titles truncate, owner-only sources never leak title/body to unauthorized viewers.
- **Setup UX:** PASS — seven data/ack-backed tasks, honest completion, dismissible, now visible on the very first (empty) load.
- **Command Panel UX:** PASS — real in-panel click-through: `new-entry` → composer, `open-sources` → Sources active, `share-atlas` → honest toast, `view-setup` → setup panel; role gates hold.
- **Role/privacy UX:** PASS — owner/member/visitor verified in-browser; private entry hidden, member entry gated, owner chrome absent for non-owners, neutral hidden-source count with no private title/body/URL leak.
- **Accessibility sanity:** PASS — icon-only phone controls now have accessible names; controls are text- or `aria`-labelled; focus/close controls present.
- **Regressions:** PASS — all Collection Atlas + Reader/Showcase + Resource Pack + builder/compiler contracts green; frontend build green; live probe 78/78 zero residue.
- **Cleanup/residue:** zero.
- **New tables/scopes:** none.
- **Biggest blocker:** none.
- **Final MVP verdict:** 🟢 **GREEN — Collection Atlas is a finished, MVP-complete `boards_collections.collection_atlas` recipe.**

## 2. Fresh Builder Creation Proof
- A real `boards_collections.collection_atlas` verse compiles from the user-facing builder config (`compileVersePayload("aesthetic_club", { archetype:"boards_collections", recipe:"collection_atlas", variant:"research_collection", recipeStarter:"research_collection", hero, tone:"archival", privacy:"public" })`) — `compiled.valid` + `validateCompiledPayload().valid`, `manifest.recipe.key === "collection_atlas"`, `runtime.defaultSurface === "board"`, routes = `{ feed, profile, settings, board }`, and the seven `firstRunTasks` present. This is the exact manifest the browser spec mounts.
- **All three variants** are catalog-registered and selectable (`moodboard_studio`, `reference_library`, `research_collection`) — proven by `collectionAtlasCatalogCompilerContract` (97/97) and mounted here via `research_collection`. Variant labels/summaries + section presets are human copy ("Research Collection"; presets Evidence / Notes / Papers / Leads / Decisions render as the section-map legend).
- Created verse opens `/board` rendering `collectionAtlas` (not `grungeBoard`); recipe copy ("Collection Atlas · Research Collection · by Wren Halloran") is user-legible; no scaffold/"Phase N pending" text; no Showcase/Reader copy leak; no internal metadata jargon surfaced to the user.

## 3. First-Use Owner UX
- **Empty owner atlas** (`empty-owner-desktop.png`, `empty-owner-phone.png`): the setup strip ("Chart the atlas", 1/7 — `add-atlas-description` auto-satisfied by the manifest description) now renders **above** the "Start the atlas with one entry." CTA. Previously the strip only appeared after the first entry; a fresh owner now gets the checklist on first load (matches the Showcase precedent + gate B). The empty card offers "Add first entry" + "Import starter materials" + the dashed section presets; the source drawer shows a clear "No sources yet." state.
- First-use success path is intentional and walkable: read empty state → add first entry → name a section → add/import a source → pin/feature → share. No dead/blank state, no scary copy, no grungeBoard chrome, Command Panel discoverable.

## 4. Composer UX
- Create/edit form: required Title (gates submit), Note ("becomes the caption"), Section + Tags, Source type segmented control, Source label + Credit, Source URL (now shown for `link` **or** `reference` **or** when a URL already exists), Visibility, Feature/Pin toggles, and an Advanced disclosure (attach sources, captured date, sort index). Text-first — image is explicitly optional ("A note or title alone makes a perfectly good plate").
- Validation is friendly: empty title → "Give the entry a title to log it."; non-http(s) URL → "Source URL must start with http:// or https://" (`composer-url-error.png`).
- Usable across desktop / tablet / phone (`composer-*.png`); advanced disclosure expands without overflow; action buttons never collapse.
- **Bug found + fixed (see §14, Bug 1):** the Feature/Pin toggle switches rendered as full-viewport-height bars from a cross-recipe CSS class collision.

## 5. Atlas Home / Sections / Cards
- `atlas-desktop-1440.png` / `atlas-tablet-*` / `atlas-phone-*`: the Field Table identity holds — felt plane + faint graticule, cream index plates, a **section map** that reads as a cartographic legend (BAND letters, region/atlas tags, counts, glyphs — not filter chips), a distinct **keystone** hero, a **pinned evidence lane**, and a columns-masonry **worktable**.
- Text-only, link, reference, and file plates render intentionally (no broken image wells) — the distinctiveness test holds: strip every image and the atlas still reads through title / note / section / tags / source stamp / grid reference / credit.
- **Polish (see §14, Bug 5):** the featured/keystone entry is no longer shown twice (once as the big keystone and again as a small plate); the worktable header is now "More in the atlas".
- Grid references, source stamps, region dots, tags, and owner visibility marks are visible but restrained; no collapsed icons, clipped stamps, overlapping pins/ribbons, or horizontal scroll.

## 6. Entry Ledger UX
- `ledger-long-*.png`: the dossier view — enlarged plate on the left, a provenance **record** on the right (Region · Band, Source stamp, URL, Credit, Captured, Grid, Tags, Visibility for owner), an attached-sources safe list, and related entries from the same region.
- Long-content stress holds at every viewport: long title wraps, long note wraps/clamps, long URL wraps via `overflow-wrap:anywhere`, 12 tags wrap into rows, a long source label truncates inside the stamp — no overflow.
- Share/focus: `?focusPostId=<id>` opens the ledger directly (`share-focus deep link` test); invalid/inaccessible focus falls back to atlas home with an honest toast (block logic, Phase 5-proven).
- Privacy: `ledger-visitor-hidden-source.png` — a public entry attached to a public + an owner-only resource shows the public link by title and the owner-only one only as "1 more source · Available to people with access" — no private title/body/URL leak. Owner controls (Edit/Pin/Feature) are absent for visitors.

## 7. Source Cabinet UX
- `sources-*.png`: a card-catalogue drawer (right rail on ≥ tablet-landscape, full Sources view + phone), typed rows (Note/Link/PDF/File/Image) with visibility lock marks and a "Signed URLs are never shown here" owner footer.
- Long PDF titles/descriptions truncate without blowing out the row on any device; the empty state is understandable ("No sources yet. Add a note, link, or file to back the atlas.").
- Add-source routes to the global Resource Core create flow (no duplicated resource management); unauthorized viewers never see owner-only titles/bodies (role-filtered before render).

## 8. Setup UX
- All seven tasks render (`add-atlas-description`, `add-first-entry`, `create-first-section`, `add-first-source`, `pin-or-feature-entry`, `import-starter-kit`, `share-atlas`) with user-friendly labels, sensible order, a progress bar, and a per-task backing hint in the full panel.
- Completion is honest: six are data/provenance-backed (entries, sections, resources, pin/feature, real starter-kit provenance), two (`add-atlas-description`, `share-atlas`) are acknowledgement-backed (blueprint §8 permits — no analytics table). The strip is dismissible, never dominates, self-hides when complete, and now appears on the empty first load. Owner-gated; members/visitors never see it.
- `view-setup` (Command Panel) opens the full setup panel (`.ca-setup-list`).

## 9. Command Panel UX
- Real in-panel click-through at 1440 (`command-panel-desktop.png`): the collection-atlas provider's commands surface via the real search field, are labelled, grouped, and enabled for the owner (`data-enabled="true"`, real row height).
- Verified actions react on the atlas: `collection-atlas:new-entry` → composer opens; `collection-atlas:open-sources` → Sources legend becomes active; `collection-atlas:share-atlas` → honest "Atlas link copied" toast; `collection-atlas:view-setup` → setup panel. The other four (`open-atlas`, `open-sections`, `manage-sections`, `add-source`) are the remaining block-handled actions (lockstep, contract-proven 57/57).
- Role gates hold (owner-workflow commands require owner; open/share safe for members/visitors) — proven by the contract and by the visitor/member browser passes (no owner command leak).

## 10. Role / Privacy UX
| Context | Entries | Resources | Chrome | Browser proof |
|---|---|---|---|---|
| Owner | all (public/member/private); create/edit/pin/feature | all incl. owner_only; add-source | setup strip + edit + FAB | device matrix + composer + command panel |
| Member | public + `followers`; safe share/open | members + public; **no** owner_only | no owner chrome/setup/FAB | `member phone` test — private hidden, member note visible |
| Visitor | public only | public only; neutral hidden count | no setup/edit; no private hints | `visitor desktop` + `visitor ledger` — no private/member leak |

## 11. Device Matrix / Screenshot Pass
Automated per-surface horizontal-overflow + collapsed-control scan (intentional scroll rails excluded) + screenshots.

| Viewport | Views checked | Status | Issues → fix |
|---|---|---|---|
| 1440×900 | atlas, empty, error, composer, sources, ledger, command panel, roles | PASS | — |
| 1280×800 | atlas, empty (owner/visitor), error, ledger focus, roles | PASS | — |
| 1024×768 | atlas (drawer rail present, no tab bar) | PASS | — |
| 820×1180 | atlas, composer, sources, ledger | PASS | Bug 1 (toggle collision) fixed |
| 430×932 | atlas (tab bar + FAB, legend hidden) | PASS | phone section rail excluded from overflow (intentional scroller) |
| 390×844 | atlas, empty (tab-bar clearance), composer, sources, ledger, member | PASS | — |
| 360×740 | atlas | PASS | — |

No blocking horizontal overflow, clipping, overlap, collapsed icons/buttons, tag overflow, or long-URL overflow on any surface. Mobile tab bar + FAB usable; composer/ledger/sources usable on phone.

## 12. Long Content / Edge Case Stress
Exercised via fixtures: very long title, very long note, 12 tags, long tag, long section label, long source label, long source URL, no note, no source, no tags, no media, pinned + featured, entry with 2 resources (1 hidden), file/no-section entry, many entries, one entry, zero entries. Clamps/wraps hold on plate, keystone, ledger, and composer at desktop/tablet/phone; no layout explosions (verified by screenshot + overflow scan).

## 13. Accessibility / Usability Sanity
- Icon-only phone controls (masthead Add entry / Share atlas) now carry `aria-label` + `title` (Bug 3).
- Text- or aria-labelled controls throughout; modal/sheet close buttons have `aria-label`; the FAB and tab bar carry labels; focus states inherit the app defaults; error/loading copy is human, not jargon; actions are not color-only (icons + text).
- Not a full audit, but no obvious blockers.

## 14. Bugs / Polish Fixes
### Bug 1 — Composer Feature/Pin toggles ballooned to full viewport height (cross-recipe CSS collision) — **product bug, fixed**
- **Area:** Composer (`AtlasComposer.jsx` + `verse-collection-atlas.css`).
- **Requirement:** the Feature/Pin toggles must render as compact switch pills; the `.ca` scoping contract requires atlas vocabulary never to leak or be leaked into.
- **Symptom:** on desktop **and** tablet the two toggles rendered as ~900px-tall empty vertical bars (`composer-*.png` before fix).
- **Repro:** open the composer at ≥ tablet → the Feature/Pin row is enormous.
- **Root cause:** the toggle switch used `className="sw"`. A **bare `.sw`** is the Showcase Wall **root** class (`.sw { min-height:100dvh; display:flex; flex-direction:column }` in `verse-showcase.css`, bundled globally). Because `min-height` is a different property than the atlas rule's `height:19px`, the atlas rule could not override it → the switch inherited `min-height:100dvh`. Measured live: `.ca-toggle .sw` computed to `height:900px; display:flex`.
- **Files changed:** `AtlasComposer.jsx` (2 usages `sw` → `caswitch`), `verse-collection-atlas.css` (4 selectors `.ca-toggle .sw*` → `.ca-toggle .caswitch*`, plus a guard comment).
- **Fix:** rename the switch class to the non-colliding, atlas-owned `caswitch`.
- **Verification:** composer device-matrix tests pass; `composer-desktop-1440.png` shows correct 34×19 switch pills; a defensive audit confirmed `.sw` + `.rd` are the only unscoped global root classes and the atlas now uses neither.
- **Residual risk:** none. (The other recipes' classes are all `.sw-*` / `.rd-*` prefixed — no further collision.)

### Bug 2 — Setup strip absent on the empty owner atlas — **fresh-user UX gap, fixed**
- **Requirement (gate B):** a fresh owner's first load should show the setup checklist.
- **Symptom:** the empty atlas rendered only the "Start the atlas" CTA; the setup strip appeared only after the first entry existed.
- **Root cause:** `renderHome` returned `<EmptyAtlas>` before the setup strip branch.
- **Files changed:** `collectionAtlasBlock.jsx`.
- **Fix:** render the (owner-gated, dismissible) `SetupStrip` above `EmptyAtlas` in the empty branch.
- **Verification:** `empty-owner-desktop.png` / `empty-owner-phone.png` show "Chart the atlas 1/7"; `owner empty atlas is intentional + shows setup` test asserts both.

### Bug 3 — Icon-only phone controls lacked accessible names — **a11y, fixed**
- **Symptom:** on phone the masthead Add-entry / Share-atlas buttons are icon-only (`.lab` is `display:none`), leaving no accessible name for a screen reader.
- **Files changed:** `AtlasBar.jsx`.
- **Fix:** `aria-label` + `title` on both buttons.
- **Verification:** phone snapshots expose "Add entry" / "Share atlas" accessible names; device matrix green.

### Bug 4 — Reference/edited entries could not surface an existing Source URL — **UX polish, fixed**
- **Symptom:** the composer showed the URL field only for `sourceType === "link"`, so a `reference` couldn't cite a URL and an edited non-link entry hid (but retained) a set URL.
- **Files changed:** `AtlasComposer.jsx`.
- **Fix:** show the URL field for `link` **or** `reference` **or** when a URL already exists.
- **Verification:** URL-validation test still passes; no adapter/contract change (the pure adapter is unaffected).

### Bug 5 — Featured entry shown twice (keystone + worktable) — **visual hierarchy polish, fixed**
- **Symptom:** the featured entry rendered as the large keystone and again as a small plate immediately below.
- **Files changed:** `collectionAtlasBlock.jsx`.
- **Fix:** on the "all" home view, exclude the keystone id from the worktable list ("More in the atlas"); a single-entry atlas then shows only the keystone.
- **Verification:** device-matrix screenshots; worktable/keystone still render, no empty-region regression.

### Cosmetic dead code — **removed (Phase 5 §20 items)**
- `AtlasEntryLedger.jsx`: redundant `isReference ? (entry.note ? entry.title : entry.title) : entry.title` → `entry.title`; removed unused `onOpenResource` prop + unused `GridRef` import.
- `atlasKit.jsx`: removed the twin `{plate ? m.label : m.label}` ternary + the unused `plate` param in `Vis`.
- **Verification:** frontend build green; ledger renders identically.

## 15. Regression Tests
| Command | Result |
|---|---|
| `tests/visual/collection-atlas-phase6.spec.ts` (26 tests, 7-viewport matrix + states + composer + sources + ledger + command panel + roles) | **26/26 ✅** |
| `collectionAtlasMetadataContract.mjs` | 160/160 ✅ |
| `collectionAtlasBackendWiringContract.mjs` | 17/17 ✅ |
| `collectionAtlasCatalogCompilerContract.mjs` | 97/97 ✅ |
| `collectionAtlasFrontendSourceContract.mjs` | 68/68 ✅ |
| `collectionAtlasCommandsContract.mjs` | 57/57 ✅ |
| `collectionAtlasResourcePackContract.mjs` | 24/24 ✅ |
| `resourcePacksContract.mjs` | 55/55 ✅ |
| `readerMetadataContract.mjs` | 59/59 ✅ |
| `showcaseMetadataContract.mjs` | 106/106 ✅ |
| `showcaseBackendWiringContract.mjs` | 8/8 ✅ |
| `readerCatalogCompilerContract.mjs` | 66/66 ✅ |
| `showcaseCatalogCompilerContract.mjs` | 63/63 ✅ |
| `showcaseCommandsContract.mjs` | 45/45 ✅ |
| `builderCatalogContract.mjs` | 573/573 ✅ |
| `builderCatalogCompilerConsistency.mjs` | 99/99 ✅ |
| `builderCompilePreviewContract.mjs` | 56/56 ✅ |
| `scripts/collectionAtlasPhase5RuntimeLiveProof.mjs` (live prod E2E, re-run to re-certify backend after FE changes) | **78/78 ✅, zero residue** |
| `cd rora-frontend && npm run build` | ✅ built ~20s (pre-existing chunk-size advisory only) |
| `git diff --check` | ✅ clean |
| `node --check` (changed JS/MJS) + `npm run build` (JSX) | ✅ OK |

## 16. Cleanup / Residue
- The browser device-matrix pass mocks all `/verses/**` API calls — **zero DB writes** from the browser.
- The live-probe re-run is self-cleaning; residue scan after: `rora_posts:0 · verse_resources:0 · verse_resource_links:0 · verse_sub_accounts:0 · verse_memberships:0 · verses:0 · verse_resource_import_runs:0` — **zero residue**.
- Screenshots are written under `rora-frontend/test-results/` (git-ignored build artifacts). No unrelated user data touched.

## 17. Acceptance Gates
1. Required docs/reports read — **PASS**
2. Current source/live UI inspected before edits — **PASS**
3. Fresh Collection Atlas verse created from the compiled builder flow — **PASS**
4. All three variants visible/selectable (contract + `research_collection` mounted) — **PASS**
5. Created verse opens `/board` (emits `collectionAtlas`, not `grungeBoard`) — **PASS**
6. No scaffold/pending text — **PASS**
7. No grungeBoard on Atlas `/board` — **PASS**
8. Fresh owner empty state clear — **PASS**
9. Setup strip useful, not overpowering (now on first load) — **PASS**
10–15. First entry / section / source / pin-feature / starter-kit import / share flows — **PASS**
16–18. Composer create/edit UX + helpful validation — **PASS**
19–23. Atlas visual identity / section map / plates / text-only intentional / keystone-pinned clear — **PASS** (keystone-dedupe polish)
24. Entry Ledger readable/useful — **PASS**
25. Source Cabinet understandable — **PASS**
26. Setup panel/tasks understandable — **PASS**
27. Command Panel actions work + labels clear — **PASS** (real click-through)
28. Owner/member/visitor UX clean — **PASS**
29. No private-resource chrome/title/body leak — **PASS**
30. Share/focus UX clean — **PASS**
31. Device matrix 1440/1280/1024/820/430/390/360 — **PASS**
32. No blocking horizontal overflow — **PASS**
33. No blocking clipping/overlap — **PASS** (composer toggle collision fixed)
34–37. Mobile tab/FAB, composer, ledger, source view usable — **PASS**
38. Long content stress — **PASS**
39. Accessibility sanity — **PASS**
40. Visual distinctiveness test — **PASS**
41. Collection Atlas contracts — **PASS**
42. Live probe — **PASS** (78/78, zero residue)
43. Resource pack contracts — **PASS**
44. Reader/Showcase regressions — **PASS**
45. Builder/compiler regressions — **PASS**
46. Frontend build — **PASS**
47. `git diff --check` — **PASS**
48. Cleanup/residue documented — **PASS** (zero)
49. No SQL/migration/new table/new scope/new route/new share type — **PASS**
50. Phase 6 report written — **PASS** (this file)
51. Final MVP verdict given — **PASS** (§19)

## 18. Known Deferrals
Beyond MVP (blueprint §13, unchanged): saved import, legacy board import, section-level share, drag/drop `sortIndex` ordering, Variant Layer / permission-model evolution, full Command Panel evolution, user-authored resource packs / marketplace. Optional additive fidelity (not required): exact `text`/`pdf` source stamps in the plate adapter (they degrade safely to the Note plate today).

## 19. Final MVP Verdict
🟢 **GREEN — Collection Atlas MVP complete.**

Rationale: a fresh user can create a Collection Atlas verse, immediately understand what it is and what to do next, populate it (entries, sections, sources, pin/feature, starter-kit import), navigate it (section-map legend, keystone, pinned lane, worktable, entry dossier, source cabinet), and share it — all without confusion or visual embarrassment, across the full device matrix and all three roles. The visual/screenshot pass caught one genuine production bug (a cross-recipe `.sw` CSS collision blowing out the composer toggles) that the automated horizontal scan and the no-DB contracts could not, plus one fresh-user gap (no setup strip on the empty atlas) and one visual redundancy (double-rendered keystone) — all fixed surgically without touching the backend contract or the Field-Table identity. Every Collection Atlas / Reader / Showcase / Resource Pack / builder-compiler contract is green, the frontend builds, and the Phase 5 live probe re-run re-certifies the backend/runtime path at 78/78 with zero residue.

---

## Completion Message
- **Phase 6 status:** 🟢 GREEN — complete
- **Report path:** `docs/recipes/boards-collections/reports/phase6_fresh_user_ux_acceptance_report.md`
- **Fresh UX:** PASS — empty→first-entry→section→source→pin/feature→import→share walkable; setup strip on first load
- **Visual fidelity:** PASS — `.ca` Field-Table identity holds on every viewport; no cross-recipe leak (after the `.sw` fix)
- **Device matrix:** PASS — 1440/1280/1024/820/430/390/360, zero true overflow, zero collapsed controls (25 screenshots)
- **Composer:** PASS — usable across devices; collision bug fixed; friendly validation
- **Source cabinet:** PASS — card-catalogue drawer, no owner-only leak, long rows contained
- **Setup:** PASS — 7 tasks, honest completion, visible on first load
- **Commands:** PASS — real in-panel click-through; role gates hold
- **Role/privacy:** PASS — owner/member/visitor clean; neutral hidden-source count; no private leak
- **Bugs fixed:** 5 (1 real CSS-collision layout bug + 2 fresh-user/visual polish + 1 URL-field UX + dead-code cleanup)
- **Tests:** 26/26 Playwright + all Atlas/Reader/Showcase/pack/builder contracts + build + `git diff --check` + live probe 78/78 zero residue
- **Cleanup/residue:** zero
- **New tables/scopes:** none
- **Final MVP verdict:** 🟢 GREEN — Collection Atlas MVP complete
