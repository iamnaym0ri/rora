# Reader alternative layouts — production implementation + Creator integration

**Execution key** `reader_alternative_layouts_production_implementation_v1`
**Recipe** `editorial_journal.reader/1`
**Branch** `main` · **HEAD at start** `e4e4512c`
**Date** 2026-08-15

---

## 1. Final verdict

**GREEN — with seven named residual/deferred items (§14) and one deliberately corrected test
assertion (§9).**

Three selectable Reader layouts now run on one Reader runtime, one semantic model and one
frozen Design Studio appearance contract:

| Order | Layout | Identifier | Role |
|---|---|---|---|
| 1 | **Ink Archive** | `reader.layout.ink_archive.v1` | canonical layout + compatibility default |
| 2 | **Reading Room** | `reader.layout.reading_room.v1` | standing editorial index + reading-room spread |
| 3 | **Broadsheet** | `reader.layout.broadsheet.v1` | publication-led stage + summoned index |

Every completion criterion in §1 of the brief is met:

* Reader Verses with no layout value render canonical Ink Archive with **no data rewrite** —
  proven at the resolver, at the projection, in a real Postgres row and in the browser.
* The Creator shows the three Reader choices **only** when the Reader recipe is selected.
* Creating a Reader Verse with Reading Room or Broadsheet persists the choice **atomically**
  through the existing `create_verse_with_recipe_instance` RPC.
* Reload, deep links, back/forward and subsequent sessions keep the chosen layout.
* All three layouts consume the same data, actions, permissions, routes, drafts, files,
  discussions, presence, profiles and appearance envelope.
* No layout is selectable inside Design Studio.
* Channel Hub selection is **byte-stable**: its 26-assertion contract passes unmodified.
* An unknown stored layout fails closed to a typed unavailable surface and never repairs.

**No migration was required. No production Verse was created, bound, sealed, rotated, migrated
or deleted. Nothing was committed, pushed or deployed.**

---

## 2. Dirty-worktree classification

At start, four files were modified and are **owner-supplied source material for this task**:
`docs/instructions.md`, `docs/parking.html`, `docs/parking2.html`, `docs/parking3.md`.
They were read and **not edited**. No unrelated file was touched, reset, stashed or staged.

---

## 3. Source documents read

| Source | Use |
|---|---|
| `docs/parking3.md` | the execution brief (authority order, phases, verification floor) |
| `docs/instructions.md` | `READER_ALTERNATIVE_LAYOUTS_BLUEPRINT` — composition + behaviour spec |
| `docs/parking.html` | Layout A design specification (self-extracting bundle; unpacked and read as source: `rdl-root-reading-room.jsx`, its layout stylesheet, the shared kernel) |
| `docs/parking2.html` | Layout B design specification (same, `rdl-root-broadsheet.jsx`) |
| `rora-frontend/src/verse-reader.css` (1,793 lines) | the canonical visual system |
| `blocks/features/readerArchiveBlock.jsx` (1,145 lines) | canonical placement, extracted verbatim |
| `blocks/features/reader/*` | runtime, model, work adapter, view, composer, shelf, dialog, tokens |
| `designStudio/core/recipes/reader/*` | frozen contract, presets, token projection |
| `blocks/features/channel-hub/presentation/*` | the layout-selection precedent |
| `backend-logic/verseArch/channelHub/layoutSelection.js` + its contract + PG proof | the server precedent |
| `backend-logic/verseArch/verseService.js` (create path, migration carry, `recipeState`) | the create/projection seam |
| `rora-frontend/src/pages/VerseCreatorFlow.jsx` | the Creator selector precedent |
| `AGENTS.md` | repo rules |

The two HTML specifications are **inspectable design specs**, not mockups. They were unpacked
(they are self-extracting deflate bundles) and their layout roots and stylesheets were read as
source. **Nothing from their bundled runtime ships**: no `rdl-*` module, no harness, no
annotation layer and no standalone HTML symbol appears anywhere in `dist/` (verified by grep).

---

## 4. Identifier and field-name mapping

| Brief name | Repository truth | Confirmed by |
|---|---|---|
| recipe identity | `editorial_journal` / `reader` / `"1"` | `compiler.cjs:115`, `designStudioDefaultBindingPolicy.js:23` |
| frozen contract hash | `sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25` | `designStudioDefaultBindingPolicy.js`, `readerShapeContractV2.mjs` — **unchanged by this pass** |
| canonical layout id | did not exist; `reader.layout.*` appeared nowhere in code | repo-wide grep — no collision |
| durable home | `verse_recipe_instances.runtime_flags.reader.layoutId` | existing jsonb column, existing atomic RPC |
| generic projection | `recipeState.layoutKey` | `verseService.js` — already the Channel Hub's coordinate |
| create request field | `builder_config.recipeLayout` | existing seam, reused unchanged |
| frontend read | `useVerse().recipeState.layoutKey` | `verseNav.jsx:640` |

---

## 5. Files changed

### 5.1 Host + shared primitives

| File | Change |
|---|---|
| `blocks/features/readerArchiveBlock.jsx` | **rewritten as `ReaderArchiveHost`** (1,145 → 200 lines). One `useReaderRuntime` mount, design-style resolution, derived presentation truth, the shared overlay node, layout resolution, one root. |
| `blocks/features/reader/parts/ReaderParts.jsx` | NEW (702). Every shared primitive, extracted verbatim from canonical: work row, works index + its six dependency states, featured card, curator card / page / mini, stats, noteboard, setup panel, topic index (row **and** column), skeleton, scoped failure, offline/busy strips, notice, fatal, avatar editor. |
| `blocks/features/reader/parts/ReaderOverlays.jsx` | NEW (296). The one overlay set, all through `ReaderDialog`. |
| `blocks/features/reader/presentation/readerLayoutCatalog.js` | NEW (119). Data-only vocabulary + user-facing copy. No React, no component, no persistence. |
| `blocks/features/reader/presentation/readerLayoutRegistry.js` | NEW (103). Three **static** imports; fail-closed resolution. |
| `blocks/features/reader/presentation/readerLayoutBands.js` | NEW (120). Element-inline-size band model for the two decisions CSS cannot express honestly (is the index in-flow or modal; does the dock bar exist). |
| `blocks/features/reader/presentation/ReaderLayoutUnavailable.jsx` | NEW (40). Typed fail-closed surface. |

### 5.2 Layout roots

| File | Lines |
|---|---|
| `blocks/features/reader/roots/ReaderInkArchiveRoot.jsx` | 365 — canonical placement, extracted with zero intended visual change |
| `blocks/features/reader/roots/ReaderReadingRoomRoot.jsx` | 570 |
| `blocks/features/reader/roots/ReaderBroadsheetRoot.jsx` | 669 |

### 5.3 CSS isolation

| File | Role |
|---|---|
| `verse-reader.css` | shared tokens, primitives, dialogs, Focus, reading behaviour, a11y floors. Canonical-only geometry **removed**; new shared vocabulary appended (vertical topic index, busy strip, curator mini, the side-anchored sheet variant of `ReaderDialog`, column-ruled rows). |
| `verse-reader-ink-archive.css` | NEW — canonical geometry, every rule scoped to `.rd-ink`, moved in source order + the bounded R-11 correction. |
| `verse-reader-reading-room.css` | NEW — scoped to `.rd-reading-room`. |
| `verse-reader-broadsheet.css` | NEW — scoped to `.rd-broadsheet`. |

Cascade order is declared **once**, in the host's import list, so it can never depend on which
root a Verse mounts. No alternative selector can reach canonical output (they name classes
canonical never renders and are additionally root-scoped), and no root emits a second token layer.

### 5.4 Creator / server

| File | Change |
|---|---|
| `backend-logic/verseArch/reader/layoutSelection.js` | NEW (247). The Reader's own authority — own allowlist, own identifier shape `^reader\.layout\.[a-z0-9_]{1,48}\.v[0-9]{1,3}$`, own `reader` runtime-flags namespace, own typed errors. Pure: no I/O, no env, no request, no role. |
| `backend-logic/verseArch/recipeLayoutSelection.js` | NEW (47). The one generic read-side composition over the two per-recipe authorities. Merges no vocabulary. |
| `backend-logic/verseArch/verseService.js` | bounded: two mutually-masked validation gates before the writer; `readerLayoutRuntimeFlags` merged beside `channelHubLayoutRuntimeFlags`; the create response and the recipe-migration carry cover both; `projectRecipeStateLayout` re-pointed at the generic dispatcher. |
| `rora-frontend/src/pages/VerseCreatorFlow.jsx` | bounded: `ReaderLayoutSelector`, its own `readerLayout` state, reset on recipe change, payload key under the same rule, review summary, typed-refusal recovery. |
| `rora-frontend/src/index.css` | the selector card's benefit lines, responsive summary and the screen-reader "Selected" state. |

### 5.5 Tests / evidence

| File | Change |
|---|---|
| `backend-logic/tests/readerLayoutSelectionContract.mjs` | NEW — **35 assertions**, all passing |
| `backend-logic/tests/readerLayoutCreationPgProof.mjs` | NEW — **11 assertions** against a real embedded Postgres running the real creation SQL, all passing |
| `rora-frontend/tests/visual/reader-layouts.spec.ts` | NEW — **89** browser tests: registry, one-runtime ledger, geometry floors at seven targets × three roots, R-11, composition truth, destinations/authority/dependency matrix, axe, coarse floors, reduced motion |
| `rora-frontend/tests/visual/reader-layout-design-studio-apply.spec.ts` | NEW — **3** browser tests: the real Design Studio Apply → automatic-reload closure, one per layout (§10.1) |
| `rora-frontend/tests/visual/reader-layout-design-studio.spec.ts` | NEW — 17 tests: unbound parity, bound parity across six frozen presets + a custom set, placement, Paper |
| `rora-frontend/tests/visual/reader-layout-selection.spec.ts` | NEW — 12 tests: real Creator → payload → review → refusal recovery → persisted render across reload + deep link |
| `rora-frontend/tests/visual/reader-responsive-a11y.spec.ts` | **added** the two R-11 assertions the brief requires (title/action non-overlap and per-control `scrollWidth <= clientWidth` at 390/320) |
| `rora-frontend/tests/visual/reader-stabilization.fixture.ts` | **added** two options: `layoutKey` and `presentationSurfaces`. Both are omitted unless a scenario asks, so every pre-existing scenario is byte-identical. |
| `rora-frontend/tests/visual/reader-final-polish.spec.ts` | **one assertion corrected** — see §9. |

---

## 6. Canonical extraction and R-11 parity proof

### 6.1 Extraction

Canonical placement moved into `ReaderInkArchiveRoot` **verbatim**: the same three-track mast,
the same ~95% page canvas, the same identity → setup → curator/notes → Featured → Works order,
the same four destination pages, the same copy, the same accessible names, the same pending
wording. The only structural addition is the `rd-ink` class the layout sheet is scoped to.

**The CSS split is declaration-identical.** A rule-level diff of the pre-split canonical sheet
against `verse-reader.css` + `verse-reader-ink-archive.css` (media-query-aware, `.rd-ink`
prefix stripped) shows **533 rule keys, 532 byte-identical**. The single difference is the
deliberate R-11 change: `.rd-chrome .nm { white-space: normal; overflow-wrap: anywhere }` moved
from the `≤380` block to the `≤680` block — a **superset** range, so the computed value at 380
is unchanged and the title now also wraps at 390, which is what closes the defect. All 22
selectors removed from the shared sheet are re-declared in the canonical sheet.

One consumer outside the canonical root also rendered `.rd-page`: the legacy compatibility
block (`verseReaderBlock.jsx`, the `OPEN_VERSE_READER` modal, forbidden as a layout root and
never made one). It keeps its exact prior geometry through a `[data-reader-modal="true"]`
-scoped rule in the shared sheet. No other file renders `.rd-chrome`, `.rd-mast`,
`.rd-works-heading`, `.rd-curator-notes-grid`, `.rd-featured-region` or `.rd-feat-heading`;
Design Studio's Reader previews use their own class vocabulary entirely.

Computed-style parity is asserted directly at 1440/1280/1024/768
(`Canonical Ink Archive R-11 closure › desktop and tablet canonical composition is unchanged`):
`display: grid`, `position: sticky`, `min-height: 104px`, the desktop three-track grid and the
tablet two-row `"title actions" / "nav nav"` composition all hold.

The whole pre-existing canonical suite passes: **`reader-responsive-a11y` 36/36**,
**`reader-stabilization` + `reader-final-polish` 98/98**.

### 6.2 R-11 closure (bounded parity correction)

**Measured defect.** Below 900px the mast inherited `grid-template-areas: "title actions" /
"nav nav"`. The `auto` action track takes its max-content width, the `minmax(0, 1fr)` title
track collapses toward zero, and at 390 the two painted rectangles overlapped by 47px while
five to six `.rd-nav` labels overflowed their own flex-shrunk pills.

**Closure — structural, not tuned.** Below 680px the mast composes as **three stacked
full-width rows** (title, actions, nav scroller). There is no second rectangle on the title's
row to collide with; the title wraps instead of being ellipsed away; every action and nav
control becomes `flex: 0 0 auto` so no label can shrink into clipping. Desktop and tablet
composition above 680px is untouched.

**Assertions added** to `reader-responsive-a11y.spec.ts`, measured from real rendered geometry
at 390 and 320:

* `the title and action rectangles do not overlap` — two rectangles intersect only if they
  overlap on **both** axes; the minimum of the two overlaps is asserted to be 0. **PASS.**
* `no mast control label is clipped` — every `.rd-nav button`, `.rd-mastbtn` and `.rd-iconbtn`
  reports `scrollWidth <= clientWidth`. **PASS.**

One knock-on was found and repaired: the extracted sheet loads after the shared sheet, so the
canonical `min-height: 40px` tablet rule and the shared coarse-pointer 44px floor became
equal-specificity with the canonical rule last. The coarse floor is re-asserted at the end of
the canonical sheet with the same values. `reader-responsive-a11y › coarse-pointer` **PASS**.

---

## 7. One-runtime / request / timer / draft proof

* **Static** (`readerLayoutSelectionContract.mjs`): the host contains exactly one
  `useReaderRuntime({` and layout resolution occurs strictly after it; **no root** imports
  axios, `useReaderRuntime`, `recipeState`, `useVerse` or any storage API; the registry
  contains no dynamic `import(`.
* **Runtime** (`reader-layouts.spec.ts › Reader one-runtime ledger`): all three roots issue a
  **byte-identical** initial network ledger, with exactly **one** `/reader/runtime` resolution
  per mount. Over a 6-second window after settle, **zero** further requests fire in either
  alternative — the 25s presence heartbeat and the 30s supplementary refresh remain the
  runtime's, not a root's.
* **Drafts / history**: no root owns a draft store; the dirty-draft strip is a presentational
  read of `presentation.dirty`, and every room/topic/work transition goes through the existing
  `actions`, so the shared discard `alertdialog` governs all three.

---

## 8. Creator → validation → persistence → projection → registry proof

```
Creator (Reader selected)
  → readerLayoutCatalog (data-only, three ids)
  → builder_config.recipeLayout            [existing field, no new endpoint]
  → validateReaderLayoutSelection()        [before any write]
  → readerLayoutRuntimeFlags()             [merged with the Design Studio default binding]
  → create_verse_with_recipe_instance()    [the EXISTING atomic RPC, one transaction]
  → runtime_flags.reader.layoutId          [existing jsonb column]
  → projectRecipeStateLayout()             [generic dispatcher]
  → recipeState.layoutKey
  → readerLayoutIdFromProjection()
  → readerLayoutRegistry (static)
  → exactly one root
```

**Server contract — 35/35.** Including: absent ⇒ canonical; each registered id accepted
verbatim; a Channel Hub id refused for Reader (on shape, before the allowlist); a Reader id
refused for any other recipe; paths, module specifiers, CSS classes, URLs, oversized blobs and
non-strings all refused without echoing the value; a tampered durable value resolving to a
bounded sentinel that **no client registry knows** and that is deliberately **not** canonical.

**Postgres proof — 11/11**, against the real creation SQL in a throwaway embedded Postgres:
no function, table or column named `%layout%` exists; the coordinate lives in the pre-existing
jsonb column; one request writes exactly one Verse and one instance carrying the exact id;
three Reader Verses hold three different layouts simultaneously; a pre-existing row with no
`reader` namespace resolves to canonical; every rejected selection writes **nothing**; a
Channel Hub Verse never receives the Reader coordinate and is entirely unaffected; a duplicate
slug leaves no partial Verse.

### 8.1 Channel Hub byte-stability

`backend-logic/verseArch/channelHub/layoutSelection.js` and
`blocks/features/channel-hub/presentation/*` were **not edited**. In `verseService.js` the two
gates mask each other by identity, so exactly one authority ever inspects a submitted value:

```js
const readerLayoutSelection = channelHubLayoutEligible ? { ok: true, layoutId: null } : validateReaderLayoutSelection({ … });
const layoutSelection       = readerLayoutEligible      ? { ok: true, layoutId: null } : validateChannelHubLayoutSelection({ … });
```

`tests/channelHubLayoutSelectionContract.mjs` passes **26/26 unmodified**, including every
source-shape assertion about where the authority lives. `channelHubLayoutCreationPgProof.mjs`
passes **11/11 unmodified**.

One behaviour genuinely changes, and only for a **foreign** recipe: a layout id supplied to a
recipe that has none is now refused with `reader_layout_requires_the_reader_recipe` rather than
`channel_hub_layout_requires_the_channel_hub_recipe`. Both are typed, public-safe 400s that
create nothing; the Creator handles both prefixes.

---

## 9. The one corrected test assertion

`reader-final-polish.spec.ts › mast controls clear the reserved Command launcher gutter`
measured the **raw layout box** of every button in `.rd-chrome`. After the R-11 closure, nav
controls keep intrinsic width inside a bounded horizontal scrollport, so a control scrolled out
of view has layout coordinates past the scroller while **painting nothing there**.

Measured at 390: `.rd-chrome` reserves `padding-right: 68px`; `.rd-nav`'s own right edge is at
**265.6px** of a 390px viewport — 124px clear of the launcher puck. Nothing is painted under it.

The assertion now measures the **painted** extent (each control intersected with the scrollport
that clips it), which is what "clears the launcher gutter" means and which still catches a real
regression. It was **not weakened**: the 56px floor is unchanged and all seven frames pass.
Recorded here explicitly because it is the only pre-existing assertion this pass altered.

---

## 10. Design Studio parity — the same 8 surfaces, the same 12 coordinates

`reader-layout-design-studio.spec.ts`, measured from the live Reader root:

* **Unbound** — all three roots emit **zero** `--rdz-*` and carry no `data-design-bound`. An
  unbound archive is byte-identical to before this pass in every root.
* **Bound** — for each of the six frozen presets *and* a representative in-bounds custom set
  (`montserrat` interface, `newsreader` identity/works, scale `0.72`, a two-stop curator paint,
  a moved discussion bed), the emitted token map is **byte-identical across all three roots**,
  every emitted name is on the frozen `READER_EMITTABLE_TOKENS` allowlist, and all twelve owner
  coordinates reach the surface. The two-stop paint serializes as a gradient; the archive-name
  scale stays a **ratio of one ramp** (`0.72`), never a second clamp.
* **Placement** — in every preset each root paints the coordinates the blueprint assigns it:
  `mastBackground` on `.rd-chrome` / `.ra-ihead` / `.rb-ribbon`; `railBackground` on
  `.rd-topics` / `.rd-vtopics` / `.rb-catrail .rd-topics`; `cardBackground` on the canonical
  card / the context dossier / the colophon; `displayNameFontFamily` on the identity band;
  `workTitleFontFamily` on the work titles **and** on the Broadsheet lead title.
* **Paper** re-declares the whole token layer in all three roots.
* No layout control exists anywhere in Design Studio; the contract hash is untouched.

### 10.1 Apply → automatic reload (closure)

**Test** `rora-frontend/tests/visual/reader-layout-design-studio-apply.spec.ts`
**Name** `Design Studio Apply auto-refreshes {ink|room|broad} once and keeps layout, URL and runtime`
**Result** **3 / 3 PASS** · **44 assertions** (14 shared setup/invariant assertions per layout,
plus the per-coordinate URL and surface-set checks)
**Evidence** `…/reader-alternative-layouts-implementation-evidence/reader-layout-design-studio-apply/`
(`measurements.ndjson` + `{ink,room,broad}-{before,after}-apply.png`)
**Production code changed** — **NO**. The Apply/reload integration was already correct; the only
work was writing the proof.

The suite drives the **real** path — nothing injected, no fixture state mutated directly:

```
real Command Panel (Ctrl+K → data-command-id="design:studio")
  → real DesignStudioRuntimeHost / DesignStudioRuntime
  → real designStudioClientCore transport (POST /design-studio/dry-run, /apply)
  → real createDesignStudioApplyConvergence
  → real close + window.location.reload()
  → real Verse bootstrap → recipeState → readerLayoutRegistry → one root
```

Only the HTTP boundary is mocked, as in every other Reader browser suite, and it behaves like the
real server: `apply` commits, and the **next** `recipeState` projects the committed presentation.
That is what makes "the appearance is visibly applied after an automatic reload" a real
measurement rather than a restatement of the request body. The edited coordinate is
`top_mast.mastBackground` — deliberately the coordinate whose **placement differs most** between
the three layouts.

Each Verse is opened on a deep link carrying all three semantic coordinates at once:
`/verse/<slug>/feed?section=archive&topic=papers&work=9001`.

| Measured | `ink_archive` | `reading_room` | `broadsheet` |
|---|---|---|---|
| **1.** automatic document reloads | **1** | **1** | **1** |
| **2.** manual refresh required | none — the test never calls `page.reload()`; a `window` probe that only a real document replacement can clear is what proves it | ← | ← |
| Apply requests | 1 | 1 | 1 |
| **3.** `recipeState.layoutKey` | unchanged | unchanged | unchanged |
| **4.** layout after reload | `ink_archive` | `reading_room` | `broadsheet` |
| **5.** URL after reload | identical, all of `section=archive` · `topic=papers` · `work=9001` preserved, work still open | ← | ← |
| **6.** projected `--rdz-mast-bg` | `#131820` → **`#2B1D46`** | `#131820` → **`#2B1D46`** | `#131820` → **`#2B1D46`** |
| **6.** painted mast surface | `srgb(.075 .094 .125 / .92)` → `srgb(.169 .114 .275 / .92)` on `.rd-chrome` | `rgb(19,24,32)` → `rgb(43,29,70)` on `.ra-ihead` | `rgb(19,24,32)` → `rgb(43,29,70)` on `.rb-ribbon` |
| **7.** runtime resolutions after reload | 1 | 1 | 1 |
| **7.** roots / surfaces / `main` / launchers | 1 / 1 / 1 / 1 | 1 / 1 / 1 / 1 | 1 / 1 / 1 / 1 |

The canonical mast reads as an alpha colour because `.rd-chrome` paints
`color-mix(in srgb, var(--rdz-mast-bg) 92%, transparent)` — the approved value arrives intact and
the recipe's own 92% wash is applied on top, exactly as before this pass.

Two further invariants are asserted inside the open Studio, on the **control set** rather than on
visible text (the fixture archive is itself named "The Ink Archive", so a text scan would report
the archive's own name as a layout offer):

* the surface tabs are exactly the eight frozen surfaces (the `__presets__` tab is Studio chrome,
  not a recipe surface);
* the property rows across all eight are exactly the twelve frozen coordinates;
* no `reader.layout.` identifier appears anywhere in the Studio markup, and no layout id is ever
  present in an Apply payload.

---

## 11. Viewport / state / authority / accessibility matrices

All measured at 1440 · 1280 · 1024 · 768 · 390 · 320 · 640 (the 200% reflow), for all three roots.

| Check | Result |
|---|---|
| document + root horizontal overflow; no element overflows a `overflow: visible` box | PASS at 7 targets × 3 roots |
| exactly one `<main id="rd-main">` | PASS |
| one normal scroll owner (`.rd-scroll` / `.ra-canvas.rd-scroll`) | PASS |
| launcher gutter reserved on every chrome | PASS |
| Reading Room index widths 300 / 276 / 238 | PASS |
| Reading Room spread + persistent context column | PASS |
| Reading Room index becomes a modal sheet below 980 with the shared dialog contract, inert background, Escape, exact trigger restore | PASS |
| Reading Room phone identity row carries **zero** controls; dock bar carries them un-clipped | PASS at 390 and 320 |
| Broadsheet lead + Begin reading inside the first viewport; identity strip **after** the lead | PASS |
| Broadsheet catalogue 3 → 2 → 1 columns (rendered count and grid tracks agree) | PASS at all six widths |
| Broadsheet ribbon wraps at 320 rather than shrinking; no label clipped | PASS |
| Broadsheet work takeover + continuation; Focus still `position: fixed` and distinct | PASS |
| Broadsheet summoned index reaches every room and topic | PASS |
| every destination deep-linkable in every root | PASS (archive, saved, references, curator, archived) |
| member sees no owner-only destination or control | PASS |
| scoped Works failure keeps identity + curator + (alternatives) the reference apparatus | PASS |
| loading never claims to be empty | PASS |
| empty archive keeps the owner's next action | PASS |
| fatal runtime failure keeps the shell and one main | PASS |
| coarse targets ≥ 44px | PASS at 1024/768/390/320 for both alternatives |
| reduced motion **removes** the stage rise and the sheet slide (`animationName: none`), and no Reader element animates | PASS |
| axe, zero serious/critical | PASS — owner 1440, member 390, empty, open work, curator, references, 200% zoom, in each root (21 scans) |

**Browser tallies.**

Counts below are the authoritative Playwright output, reconciled across this report.

| Suite | Tests | Result |
|---|---|---|
| `reader-layouts.spec.ts` | 89 | PASS |
| `reader-layout-design-studio.spec.ts` | 17 | PASS |
| `reader-layout-design-studio-apply.spec.ts` | 3 | PASS |
| `reader-layout-selection.spec.ts` | 12 | PASS |
| `reader-responsive-a11y.spec.ts` (36 pre-existing + 4 new R-11) | 40 | PASS |
| `reader-stabilization.spec.ts` + `reader-final-polish.spec.ts` | 98 | PASS |
| **New Reader layout browser tests, total** | **121** | **PASS** |

**Five test-harness defects were found and corrected in the new suites during certification.
None was a product bug**; each was verified as such rather than assumed:

1. An ambiguous `Index` locator colliding with a fixture resource titled "Field Recording Index".
2. A reference-rail expectation that only holds for the alternatives — canonical reaches
   References as a destination, not as a rail on the archive.
3. `test.use({ reducedMotion: "reduce" })` silently not taking effect. Replaced with an explicit
   `page.emulateMedia` **plus a guard asserting the emulation applied** — without that guard the
   reduced-motion assertions were passing vacuously.
4. A race in the Design Studio placement measurement: identity resolves before content, so the
   measurement could read `null` before the works projection landed. It failed for one preset
   and passed for the other five in the same run, and passed in isolation — the signature of a
   race. Now each placement target is awaited before measurement, which makes the assertion
   **stricter**: an absent target fails loudly instead of being compared against `null`.
5. A genuinely wrong locator (would never have passed): the Creator gallery card's visible title
   comes from the Creator's own hardcoded per-recipe copy, not from the catalogue's
   `userFacingName` the fixture sets. Selection now uses the card's stable `data-recipe-key`.

Recorded evidence from the final runs: **21 axe scans, 0 serious/critical** · **21 geometry-floor
targets, 0 violations** (no document or root horizontal overflow, exactly one `main` everywhere)
· **the three roots' initial network ledgers are identical**, with exactly **1** runtime
resolution each · **0 requests in a 6-second window** after settle in either alternative.

Design Studio parity, from the recorded evidence: **0 emitted tokens unbound in all three
roots**; **37 tokens** (12 owner + 25 derived) for every frozen preset, byte-identical across
all three roots.

---

## 12. Build and bundle isolation

* `npm run build` — **PASS** (the pre-existing >500 kB chunk advisory is unchanged).
* `node --check` on every edited backend file — **PASS**.
* `eslint` on all Reader source and the Creator — **0 errors**. Four `react-refresh` warnings on
  `ReaderParts.jsx` (a module that exports helpers beside components), matching the existing
  baseline in `channel-hub/` for the same rule.
* Bundle isolation — grep over `dist/`: **no** `rdl-*`, `__bundler`, harness, annotation,
  standalone-HTML, fixture or Playwright symbol ships. The three layout ids and the three
  root classes are present, as expected.

---

## 13. Pre-existing failures isolated from this scope

None. Every suite listed above was green before this pass and is green after, except the one
assertion corrected in §9 (which this pass caused, and which is documented rather than silently
adjusted).

---

## 14. Residual risks and deferred items

1. **`ReferenceRailPreview` heading duplication.** The Reading Room's context column shows a
   `.ra-ctxh` "Reference shelf" label above the shared rail's own `<h2>References</h2>`. Both are
   accurate and axe-clean; it is redundancy, not a defect. Worth a copy pass with the owner.
2. **Broadsheet `.rb-srcs` three-up.** The Sources block re-grids the shared rail primitive
   rather than introducing a second one. That is deliberate reuse, but it means a future change
   to `ReferenceRailPreview`'s internal markup would need a look at this grid.
3. **Selector thumbnails.** The Creator cards ship concise text-plus-responsive-summary rather
   than captured images. The brief allowed either; images can be added from the evidence
   screenshots (`reader-layout-selection/verse-*-1440.png`) without touching logic.
4. **Live layout switching remains out of scope** and is not implemented anywhere.
5. The token-projection header comment still says "eleven-coordinate map" while the successor
   emits twelve. Documentation only; carried from the blueprint, not corrected here.
6. **Pre-existing evidence is not durable.** Playwright clears `test-results/` on every run, so
   the older Reader suites' `measurements.ndjson` files only reflect their most recent run. The
   three new suites store evidence beside this report instead; repointing the older ones was out
   of scope.
7. **Owner acceptance is the next step.** Everything here is fixture-driven. Creating one real
   Reader Verse per layout in a live environment requires the owner's deploy and authorization,
   which this pass deliberately did not take.

---

## 15. Explicit out of scope (untouched)

Creator V2 redesign · live layout switching · Design Studio layout selection · new Reader
appearance coordinates, presets, controls, previews or a contract successor · new Reader
content fields or backend capability · new tables, columns, indexes, policies, grants or
migrations · production binding, sealing, rotation, migration, deployment or backfill ·
R-02 writer convergence · R-03 legacy compatibility · Showcase layout work · archived recipes ·
`VerseReaderBlock` and its raw note scrim (never used as a layout root).

---

## 16. Authorization statement

No production mutation was performed. No Verse was created, bound, sealed, rotated, migrated or
deleted in any live environment. No SQL was run against the production database. No commit, push
or deployment was made. The only database exercised was a throwaway embedded Postgres created
and destroyed inside `readerLayoutCreationPgProof.mjs`. All evidence was generated from fixture
data; no production data was used to manufacture it.

---

## 17. Reproduction commands

```bash
# Server authority + client/server parity (35 assertions)
cd backend-logic && node tests/readerLayoutSelectionContract.mjs

# Real creation transaction, real SQL, throwaway Postgres (11 assertions)
cd backend-logic && node tests/readerLayoutCreationPgProof.mjs

# Channel Hub regression floor — both unmodified
cd backend-logic && node tests/channelHubLayoutSelectionContract.mjs
cd backend-logic && node tests/channelHubLayoutCreationPgProof.mjs

# Reader backend contract floor
cd backend-logic && for t in readerCanonicalRuntimeContract readerShapeContract \
  readerShapeContractV2 readerDesignStudioCertification readerMetadataContract \
  readerWorkAdapterContract readerCatalogCompilerContract designStudioDefaultBindingPolicy; \
  do node tests/$t.mjs; done

# Browser certification
cd rora-frontend
npx playwright test tests/visual/reader-layouts.spec.ts
npx playwright test tests/visual/reader-layout-design-studio.spec.ts
npx playwright test tests/visual/reader-layout-design-studio-apply.spec.ts
npx playwright test tests/visual/reader-layout-selection.spec.ts
npx playwright test tests/visual/reader-responsive-a11y.spec.ts
npx playwright test tests/visual/reader-stabilization.spec.ts tests/visual/reader-final-polish.spec.ts

# Build + isolation
cd rora-frontend && npm run build && npx eslint src/blocks/features/reader src/pages/VerseCreatorFlow.jsx
```

### Evidence paths

The three new suites write to a **durable** directory beside this report:

```
docs/reports/self-verse-variant-layer/layouts/reader-alternative-layouts-implementation-evidence/
  reader-layouts/measurements.ndjson              geometry, ledger, R-11, composition, axe
  reader-layout-design-studio/measurements.ndjson unbound/bound/placement/Paper token maps
  reader-layout-design-studio-apply/               Apply→reload measurements + before/after frames
  reader-layout-selection/*.png                   Creator selector + one frame per layout
```

This deliberately differs from the pre-existing Reader suites, which write under
`rora-frontend/test-results/…`. **Playwright clears its `outputDir` (`test-results/`) at the
start of every run**, so evidence stored there survives only until the next run of any spec —
observed directly during this pass, when a later run erased an earlier one's measurements. The
new suites therefore store their evidence next to the report that cites it. Repointing the
pre-existing suites was out of scope and is left as a note for the owner.
