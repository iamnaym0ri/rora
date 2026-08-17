# Showcase Alternative Layouts — Independent Fidelity and Implementation Audit

Execution key: `showcase_alternative_layouts_fidelity_audit_v1`
Date: 2026-08-16
Recipe: `gallery_showcase.showcase_wall/1`
Layouts audited: `showcase.layout.promenade.v1` (Exhibition Promenade), `showcase.layout.cabinet.v1` (Catalogue Cabinet)
Branch / HEAD at entry: `main` / `e24a4a8c85c49638c55ef51db08abacbf12127d4`
Evidence: [`showcase-alternative-layouts-fidelity-evidence/`](./showcase-alternative-layouts-fidelity-evidence/README.md)

> **Status: CLOSED.** Every finding in this audit was corrected by the
> design-fidelity realignment pass — see
> [`showcase-alternative-layouts-fidelity-realignment-report.md`](./showcase-alternative-layouts-fidelity-realignment-report.md).
> This document is retained as the measured record of the defects and the
> methodology that found them; the `production-*` frames it cites are now under
> `production-before/`.

---

## 1. Executive verdicts

### Exhibition Promenade — `STRUCTURAL_REIMPLEMENTATION_REQUIRED`

The production root does not implement the approved composition. In matched
states the design's first viewport is *one bleeding work + a wall-text column +
a pinned promenade band*; production renders a bordered two-column card with a
letterboxed picture, and puts the promenade **below the fold of a canvas that
cannot scroll vertically**. `.sw .sp-scroll` is declared `overflow: auto hidden`
— the two-value shorthand is `overflow-x overflow-y`, so the destination canvas
scrolls sideways and clips its vertical axis. Measured against the same fixture
the design uses, **227–804 px of the Wall and 862–2194 px of an opened Work are
unreachable at every certified target** — the whole promenade band, the Story,
the facts, the Materials and the entire discussion. The Works room, the Series doorways,
the lintel trail/tools, the setup placement and the empty-wall identity are all
absent rather than adapted. This is not polish drift; the root's spatial thesis,
scroll ownership and destination compositions have to be rebuilt.

### Catalogue Cabinet — `LOGIC_GREEN_VISUAL_CLOSURE_REQUIRED`

The Cabinet's *topology* is right — masthead, destination strip, standing index
column, catalogue canvas, lead record, Series register, compact index dialog all
exist and are wired to the correct model. Its *contents and geometry* are not.
The same inverted `overflow: auto hidden` on `.sw .sc-scroll` makes
**1251–4284 px of catalogue records unreachable on the wall, and 19 108 px of a
dense twenty-four-work page at 390 px**; the masthead identity is not a
heading, its provenance line is centred in its own grid column instead of sitting
under the identity, and the wall statement is printed as the literal words
`wall statement`; records are not aspect-honest; the index is missing the artist
provenance card and materials index and renders two of its rows with a wrapped
grid; the compact persistent filter line does not exist. These are correctable
inside one root file and one stylesheet without changing the architecture.

### Combined architecture — `GREEN`

The one-host architecture the blueprint asked for is real and correct.
`ShowcaseHost` is the sole `useShowcaseRuntime` mount, the sole Resource
subscription, the sole URL/history/dialog/toast/setup owner; the registry is
closed and statically imported; both roots receive a model and callbacks and
infer no authority; the shared dialog's focus contract is sound; the request
ledger is byte-identical across the three roots. **Every finding below is a
presentation defect inside the two new roots and their two stylesheets, plus one
host-owned placement defect.** Nothing in the selection seam, the backend
validation, the projection, or the contract needs to change.

> The layouts are not "unfinished because the Verse is empty". The owner's empty
> Verse explains exactly one of the reported symptoms — the absent Featured art
> and collection. The obscured title and the clipped canvas both reproduce with
> the fully populated fixture, and the bare empty panel is a defect against the
> design's **own empty board**, which renders the identity, statement and
> collection heading around the same shared panel.

---

## 2. Baseline, ownership, and authorization

At entry the branch was `main`, HEAD `e24a4a8c85c49638c55ef51db08abacbf12127d4`
("Showcase alt layouts complete"), and the only dirty path was the owner's
`docs/parking3.md`, which was preserved untouched.

This pass created **only**:

- `docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-fidelity-audit.md` (this report);
- `docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-fidelity-evidence/**` (harnesses, screenshots, ledgers).

No production React, CSS, backend, Creator, Design Studio, test, contract,
fixture, registry datum or migration was modified. No commit, push, stage,
stash, reset, rebase, clean, deployment, database write, Verse creation/binding/
sealing, or Config Core Apply occurred. The existing implementation- and
recon-evidence directories were not rewritten.

**Note on the brief.** The repository root also contains a stale `parking3.md`
(2026-07-26) holding an unrelated Design Studio DS-R2 brief. The governing brief
for this pass is `docs/parking3.md`, which is the Showcase fidelity-audit brief
and was updated in the audited commit.

---

## 3. Sources read

**Design authority.** `docs/parking.html` and `docs/parking2.html` are Claude
artifact bundles, not flat HTML: their real source is gzip+base64 inside a
`__bundler/manifest` script. The audit decompiled both bundles and read the
actual design source rather than a rendering of it —

| Module | Bytes | Role |
|---|---|---|
| Layout A root (`LayoutA`, `Promenade`, `PromPanel`) | 17 466 | Promenade composition |
| Layout B root (`LayoutB`, `Record`) | 18 513 | Cabinet composition |
| shared semantic primitives | 33 314 | identical in both bundles |
| token layer + `--swz-*` projection port | 20 972 | identical in both bundles |
| deterministic fixture + state ledger | 23 707 | identical in both bundles |
| spec harness | 7 061 | identical in both bundles |
| layout-specific CSS | 21 780 / 17 332 | `.sxa-*` / `.sxb-*` |
| shared kernel + harness CSS | 48 827 + 32 485 | identical in both bundles |

**Blueprint / recon / claims.** `docs/instructions.md` §§3–22 (the blueprint,
including §4 blur test, §8 seven-target geometry, §13 the thirteen Design Studio
coordinates and their per-root roles, §15 state honesty),
`showcase-alternative-layouts-deep-recon-report.md`,
`showcase-alternative-layouts-production-implementation-report.md` and its
evidence directory, `docs/parking3.md`.

**Production source.** `ShowcaseHost.jsx`, `useShowcaseRuntime.js`,
`showcaseRuntimeModel.js`, `showcaseWork.js`, `showcaseImage.js`,
`showcasePresentationTokens.js`, `roots/ShowcaseHomeRailRoot.jsx`,
`roots/ShowcasePromenadeRoot.jsx`, `roots/ShowcaseCabinetRoot.jsx`,
`presentation/ShowcaseLayoutParts.jsx`, `presentation/ShowcaseDialog.jsx`,
`presentation/showcaseLayoutRegistry.js`, `presentation/showcaseLayoutCatalog.js`,
`verse-showcase.css`, `verse-showcase-promenade.css`, `verse-showcase-cabinet.css`,
`designStudio/core/recipes/showcase/*`, `tests/visual/showcase-layouts.spec.ts`,
`tests/visual/showcase-polish.fixture.ts`, `backend-logic/verseArch/showcase/layoutSelection.js`.

---

## 4. Matched-state methodology

Nothing here compares a populated prototype with an empty production Verse.

Both sides were driven through the **same nineteen states** at the **same seven
certified targets**, with layout id, viewport, viewer relationship, Work count,
Featured state, Series facet, setup progress, Materials data, media mix,
discussion state and appearance preset held constant:

- the design side runs the approved artifacts through their own harness at
  **scale 1** with annotations off (`capture-design-spec.mjs`, 138 rows);
- the production side mounts the **real** `ShowcaseHost` and the
  registry-selected roots over the existing mocked-network fixture
  (`showcase-fidelity.spec.ts`, 138 rows);
- `compare.mjs` joins them on `(layout, state, target)`.

`emptyOwner` is the exact condition of the owner's two screenshots — an owner
viewing a new Verse with zero Works and setup still incomplete — and is compared
only against the design's own `C3 Empty wall · owner` board. `wall`, `works`,
`series`, `seriesSel`, `materials`, `artist`, `work`, `discPop`, `composeNew`,
`public`, `member`, `dense`, `media`, `denied`, `loading`, `fatal`,
`setupPartial` and `setupDone` are compared populated-to-populated.

Targets: `1440×900`, `1280×800`, `1024×768`, `768×1024`, `390×844`, `320×720`,
and the blueprint's 200 %-zoom equivalent `720×450` CSS viewport (recorded as a
CSS viewport, not as a narrower ordinary window).

---

## 5. Source ownership map (Checkpoint A)

### Exhibition Promenade

| Design region | Spec owner | Production owner | Production selector | Drift |
|---|---|---|---|---|
| Standing chrome | `.sxa-lintel` — Rooms summoner · trail (wall · room · work) · New work · Share · launcher reserve | `ShowcasePromenadeRoot` header | `.sp-lintel` | trail, New work and Share absent; identity became a button |
| Owner setup | `.sxa-setupband` band under the lintel (or bounded `.sxa-setupbubble`) | **`ShowcaseHost.renderSetup`** | `.sw-hang` `position:absolute; left:22px; top:18px; z-index:24` | not layout-owned; overlaps the identity |
| Wall identity / statement / signature / featured plaque / actions | `.sxa-walltext` + `ArtistSignature` + `FeaturedBody` | `PromenadeWall` | `.sp-wall-text` | kicker is a hardcoded layout name; plaque loses statement/series; Featured Share/Edit absent |
| Featured art | `.sxa-artpane` — bleeds, `object-fit:cover`, orientation focal, left wash | `PromenadeWall` | `.sp-lead-art > .sp-lead-open > .sw-alt-art` | letterboxed `object-fit:contain` on `#09090b`; no wash, no focal |
| Promenade band | `.sxa-prom` `flex:none; height:var(--a-prom)` pinned to the foot + `.sxa-promhd` mono label row + "Every work →" | `PromenadeStrip` | `.sp-promenade` in normal flow | not pinned; fixed 224 px panels; serif h2 replaces the label row; link absent |
| Works room | `.sxa-galleryscroll` + `.sxa-roomhd` + `FacetChips` + `ActiveFacet` + `.sxa-bigtrack` + `.sxa-rail` + `.sxa-position` | `PromenadeWorks` | `.sp-destination-head` + the small `PromenadeStrip` | whole composition absent |
| Series rooms | `.sxa-doorways` / `.sxa-door` arched portal with the lead work's image + count badge | `PromenadeSeries` | `.sp-doorways` / `.sp-doorway` | portals replaced by icon cards in a 3-column grid |
| Rooms sheet | `.sxa-sheet` bottom sheet: destinations + **series rooms** + New work/Share | `ShowcaseDialog` + `.sp-room-nav` | `.sw-note` centred modal | centred modal not sheet; series rooms absent |
| Phone bar | `.sxa-bottom` 56 px band: Rooms + "Now showing …" | `.sp-phone-rooms` | absolute pill | caption absent; overlays instead of reserving |
| Work detail | `.sxa-wv .sx-wvgrid` 1.55/0.95 → 1.35/1 → single; neighbours keep `aria-current` | `ShowcaseStageGate` → `ShowcaseWorkView` | canonical `.sw-wv` | no layout geometry; neighbours unmarked |
| Empty wall | room header (kicker + h1 + statement) + "Works" label + `sw-empty` | `ShowcaseCollectionEmpty` alone | `.sw-empty` | identity, heading and label dropped |
| Scroll ownership | bounded stage; `.sxa-room-canvas { overflow-y:auto }` | `.sp-scroll` | `overflow: auto hidden` | vertical axis clipped |

### Catalogue Cabinet

| Design region | Spec owner | Production owner | Production selector | Drift |
|---|---|---|---|---|
| Masthead | `.sxb-mast` — kicker `officialTitle · Catalogue of works`, `<h1>`, `.sxb-prov` under the identity (artist link · counts · **wall statement text**), tools | `ShowcaseCabinetRoot` header | `.sc-mast` 3-column grid | kicker hardcoded "Catalogue cabinet"; identity is `<strong>`, not `<h1>`; provenance centred in its own column; statement replaced by the literal words "wall statement"; artist not a link |
| Destination strip | `.sxb-strip` / `.sxb-tab` — icon + label + count, plus "Index & filters" at compact | `.sc-strip` | labels only | icons, counts and the compact index entry absent |
| Standing index | `.sxb-index` — Series (+ facet note), Medium, Year chips, **Materials index list**, **Artist card** (avatar, bio, provenance link) | `CabinetIndexContents` | `.sc-index` | note, materials list and artist card absent; `wallStatement` substituted for the artist bio; two rows wrap |
| Compact filter | `.sxb-filterbar` persistent active facet + clear, outside the sheet | — | — | absent |
| Sort line | `.sxb-sortline` count · active filter · clear · order | `.sc-records-head span` | count only | filter, clear and order absent |
| Featured | `.sw-sec` "Featuring · one lead record" + `.sxb-lead` bounded band + `.sxb-leadfacts` + Open/Share/Edit | `Record … lead` | `.sc-record.lead` | section heading and action row absent |
| Records | `.sxb-rec` `auto minmax(0,1fr)` with an **aspect-honest plate** (`height = --b-thumb`, `width = thumb × ar`) + tags + excerpt + `dl` | `Record` | `.sc-record` fraction columns | plates are a fixed grid fraction; `showcaseAspectRatio` is never imported by this root; visibility/unavailable tags absent; accession numbering invented |
| Series register | `.sxb-grouprow` name + count · year span · mediums + `.sxb-thumbs` | `CabinetSeries` | `.sc-series-table` | thumbs, year span and medium summary absent |
| Inspection desk | `.sxb-desk` + sticky `.sxb-deskbar` + 1.15/1 grid | `ShowcaseStageGate` → `ShowcaseWorkView` | canonical `.sw-wv` | desk absent |
| Index sheet | `.sxb-sheet` bottom sheet, 88 % max height, rise | `ShowcaseDialog` | `.sw-note` centred modal | centred modal not sheet |
| Scroll ownership | `.sxb-canvas { overflow-y:auto }` | `.sc-scroll` | `overflow: auto hidden` | vertical axis clipped |

---

## 6. Root-cause analysis

### 6.1 The scroll-axis inversion

```css
/* canonical, correct — verse-showcase.css:205 */
.sw-scroll { overflow-y: auto; overflow-x: hidden; flex: 1; min-height: 0; }

/* verse-showcase-promenade.css:10 */
.sw .sp-scroll { flex: 1; min-height: 0; overflow: auto hidden; }
/* verse-showcase-cabinet.css:28  */
.sw .sc-scroll { min-width: 0; min-height: 0; overflow: auto hidden; }
```

`overflow: <x> <y>`. Both new roots therefore declare `overflow-x: auto;
overflow-y: hidden` — the exact inverse of the canonical scroll owner they
replaced. The element carrying `data-showcase-scroll-owner` is the only vertical
scroller either root has, so when its content exceeds the viewport the remainder
is silently destroyed: not scrollable, not focusable by pointer, reachable only
by keyboard-scrolling a focused descendant into view.

The design does the opposite in both roots: the Promenade *bounds* its stage
(`.sxa-stage { flex:1; min-height:0 }`, `.sxa-prom { flex:none; height:var(--a-prom) }`,
`.sxa-walltext { overflow-y:auto }`) so the wall genuinely needs no vertical
scroll, and gives every room `.sxa-room-canvas { overflow-y:auto }`; the Cabinet
gives the canvas `.sxb-canvas { overflow-y:auto }`. Production instead built a
tall stacked composition and then hid the axis that would have made it reachable.

### 6.2 The setup indicator

`ShowcaseHost.renderSetup()` renders one `.sw-hang` for every layout, and
`verse-showcase.css:559` fixes it at `position:absolute; left:22px; top:18px;
z-index:24`. Canonical reserves the space it occupies —
`verse-showcase.css:558`: `.sw[data-hang="true"] .sw-pad { padding-top: 92px; }` —
but `.sw-pad` exists only in the Home Rail root. Neither `verse-showcase-promenade.css`
nor `verse-showcase-cabinet.css` contains a single `[data-hang]` rule, so the
56 px bubble lands on top of `.sp-mark` / `.sc-title`, which both begin at
x ≈ 20–22 px. `elementsFromPoint` at the bubble's centre returns the bubble's own
children in every affected frame: the overlap intercepts pointer input as well as
sight. Below 600 px the host stretches `.sw-hang` to `left:12px; right:12px` and
the row-reverse layout parks the bubble on the right, which is why the collision
is desktop/tablet-only.

This is the literal cause of the owner's "the circular progress indicator
overlaps the upper-left identity" and "titles appear clipped against the left
edge". The title is not clipped; it is covered.

### 6.3 The empty state

The empty panel itself is *not* the defect — the design's own `EmptyWall` is the
same shared `sw-empty` primitive. The defect is what production removed around
it. `PromenadeWall` returns `<ShowcaseCollectionEmpty …/>` as its entire output
when `works.length === 0`, and `CabinetWall → CabinetCatalogue` does the same, so
the kicker, the `<h1>`, the wall statement, the "Works"/catalogue heading and the
`[data-showcase-destination-heading]` focus target all disappear. The design and
the blueprint both require the opposite — §15: *"chrome + identity always render;
the collection region carries the status."* Measured: production emits **no `h1`
at all** on an empty owner wall in either root at all seven targets, while the
design emits one in every frame.

### 6.4 Design Studio reach

The thirteen frozen coordinates project into `--swz-*` custom properties that
`verse-showcase.css` consumes through **canonical-only selectors**:

| Coordinate | Consumer in `verse-showcase.css` | Reaches the new roots? |
|---|---|---|
| `showcase_shell.interfaceFontFamily` | `.sw { --ui, --nav }` | **yes** |
| `wall_canvas.wallBackground` (+ derived ink/dim/faint/line/panel/elevated) | `.sw { --wall, --tx, --dim, --faint, --line, --lineS, --panel, --elev }` | **yes** |
| `home_rail.railBackground` | `.sw-spine` | no |
| `home_rail.railTitleFontFamily` | `.sw-spine .brand .rail-h` | no |
| `rail_sections.sectionBackground` / `sectionTitleColor` / `sectionTitleFontFamily` | `.sw-navcard`, `.sw-navcard .lab` | no |
| `verse_identity.verseTitleFontFamily` / `verseTitleColor` | `.sw-mast.wall .sw-verse-title` | no |
| `works_heading.worksTitleFontFamily` / `worksTitleColor` | `.sw .sw-works-title`, `.sw-mast .sw-works-destination-title` | no |
| `featuring_heading.featuringTitleFontFamily` / `featuringTitleColor` | `.sw .sw-featuring-title` | no |

Neither new root renders `.sw-spine`, `.sw-navcard`, `.sw-mast`, `.sw-verse-title`,
`.sw-works-title` or `.sw-featuring-title`. **Eleven of the thirteen coordinates
therefore have no effect on either alternative layout**, against blueprint §13,
which assigns each of them an explicit A-role and B-role (railBackground → "lintel,
Rooms sheet, phone rooms bar" / "masthead, destination strip, index column,
filters sheet"; verseTitle → "wall h1 in the wall text" / "masthead h1"; and so on).

Compounding it, the two stylesheets paint chrome with hardcoded literals rather
than roles: `.sp-lintel { background: rgba(13,13,16,.96) }`,
`.sc-strip { background:#0b0b0d }`, `.sp-phone-rooms` / `.sc-index-trigger
{ background: rgba(23,23,28,.96) }`, `.sp-lead-art` / `.sw-alt-art` /
`.sc-record-open { background:#09090b }`, `.sp-plaque { background: rgba(255,255,255,.025) }`.
Because the derived ink *does* follow `wall_canvas`, the two light-polarity
presets repair ink toward black while the chrome stays near-black.

### 6.5 Shared-primitive granularity

`ShowcaseLayoutParts` is shared at the right semantic level for data
(`showcaseDestinations`, `showcaseAspectRatio`, `ShowcaseArtwork`,
`ShowcaseStageGate`), but three surfaces were shared at too coarse a level and
flattened the two theses:

1. **`ShowcaseStageGate`** hands both roots the identical canonical
   `ShowcaseWorkView`. The Promenade's "stage replacement with neighbouring
   context" and the Cabinet's "inspection desk with a sticky record bar and a
   standing index" therefore do not exist — Work detail looks the same in all
   three layouts.
2. **`ShowcaseCollectionEmpty`** is used as a whole destination rather than as
   the collection region inside one (§6.3).
3. **`ShowcaseArtwork`** forces `object-fit: contain` on `#09090b` for every
   consumer, which is why the Promenade's bleeding stage is letterboxed. Its
   rule lives in `verse-showcase-promenade.css` although the Cabinet depends on
   it — a cross-layout stylesheet ownership inversion.

---

## 7. Implementation-report claim audit

| Claim (production implementation report) | Verdict | Evidence |
|---|---|---|
| §3 "`ShowcaseHost` is the sole owner of `useShowcaseRuntime`… No root imports the runtime hook, calls a Showcase endpoint, subscribes to Resource events, or derives permissions." | **PROVEN** | Source: neither root imports `useShowcaseRuntime`, `axios`, or a resources client. |
| §3 "The static registry contains only the three exact IDs… no dynamic import, path interpolation…" | **PROVEN** | `showcaseLayoutRegistry.js` is a literal `Map` over three static imports. |
| §4 "all three roots share the identical request ledger" | **PROVEN** | Existing certification test byte-compares sorted ledgers; re-read and sound. |
| §5 "Promenade panels use recorded media dimensions… preserves varied aspect character" | **PROVEN (Promenade only)** | `showcaseAspectRatio` drives `--sp-panel-width`; distinct widths measured. |
| §5 "The root begins with a provenance mast and destination strip." | **PARTIALLY_PROVEN** | The regions exist; the provenance line is a centred simplified substitute and prints the literal string `wall statement`. |
| §5 "The standing index exposes Series, medium, year, material, and artist fields" | **PARTIALLY_PROVEN** | Fields present as rows; the specified materials index list and artist provenance card are not, and two rows render with a wrapped grid. |
| §5 "A lead record, structured record catalogue, and Series register create the requested index-first hierarchy." | **PARTIALLY_PROVEN** | Present but missing aspect-honest plates, the Featuring heading, the sort line, the lead action row and the register's thumbs/year-span/medium summary. |
| §5 "Every frame asserts one layout root, one `main`, one Showcase scroll owner, no document/root horizontal overflow, and no visible-overflow descendant wider than its box." | **PROVEN — and this is the blind spot** | All four assertions hold *because* the canvas absorbs overflow horizontally and hides it vertically. No assertion measures the vertical axis. |
| §5 "Work detail preserves a neighboring strip and uses the existing uncropped detail media behavior." | **PARTIALLY_PROVEN** | The strip renders, but without the active marker, and the whole detail is inside the clipped canvas. |
| §7 "Heading hierarchy is logical in canonical and alternative empty/populated states." | **CONTRADICTED** | Empty owner wall emits no `h1` in either root at any target; Cabinet renders record `h2`s before its only `h1` and gives the masthead identity no heading role. |
| §7 "The launcher gutter is explicit at each canonical breakpoint." | **PROVEN** | `verse-showcase.css:935-938` reserves `--sw-launcher-gutter` on `.sp-lintel`, `.sc-mast` and `.sc-strip`. |
| §7 "The shared dialog provides initial focus, containment, Escape, inert background, exact restoration." | **PROVEN** | `ShowcaseDialog.jsx` read line by line; behaviour is correct. |
| §8 "All roots continue to consume the existing `--swz-*` token projection." | **CONTRADICTED** | Only 2 of the 13 coordinates reach the alternative roots (§6.4); the rest are consumed by canonical-only selectors the new roots never render. |
| §8 "the existing 13 mutable coordinates and protected surfaces remain authoritative" | **PROVEN for the contract, UNSUPPORTED for the roots** | The contract/hash is unchanged; the roots do not honour eleven of its coordinates. |
| SLR-18 "The active Series filter remains visible" | **PARTIALLY_PROVEN** | Visible on desktop Cabinet via the index's pressed state; below 768 px the index is `display:none` and no filter bar replaces it, so a persisting `series` coordinate is invisible and has no clear control. |
| SLR-20 "new-root empty states retain logical heading levels" | **CONTRADICTED** | See §7 row above. |
| §12 "no migration required" | **PROVEN** | Recipe-scoped `runtime_flags.showcase.layoutId` + generic `recipeState.layoutKey` projection; no schema change is implied by any finding here. |

---

## 8. Mismatch ledger

Ordered F0 → F3. Machine-readable copy:
[`ledger/mismatch-ledger.json`](./showcase-alternative-layouts-fidelity-evidence/ledger/mismatch-ledger.json).

| ID | Sev | Layout | State / target | Expected → Actual | Root cause | Owner | Fix class |
|---|---|---|---|---|---|---|---|
| SX-F0-01 | **F0** | both | every populated state, all 7 targets | bounded stage + `overflow-y:auto` room/catalogue canvas → `overflow: auto hidden` on the only scroll owner | COMPONENT_STRUCTURE_DRIFT (scroll ownership) | `verse-showcase-promenade.css:10`, `verse-showcase-cabinet.css:28` | CSS/token correction (+ recomposition for the Promenade wall) |
| SX-F1-01 | F1 | both | `emptyOwner`, `setupPartial` @ 1440–768 + zoom200 | layout-placed setup band/bubble → host `.sw-hang` fixed at `left:22px; top:18px` with no per-root reservation | SHELL_OR_SETUP_COLLISION | `ShowcaseHost.jsx:388`, `verse-showcase.css:559` | host placement correction |
| SX-F1-02 | F1 | both | `emptyOwner`, all 7 targets | chrome + identity always render → the empty panel replaces the whole destination | EMPTY_STATE_FLATTENING | `ShowcasePromenadeRoot.jsx:39`, `ShowcaseCabinetRoot.jsx:71,85` | bounded component recomposition |
| SX-F1-03 | F1 | promenade | `wall`, all targets | bleeding `cover` art + 400/360/320 wall text + pinned promenade band → bordered card, letterboxed `contain` art, promenade in flow | COMPONENT_STRUCTURE_DRIFT + HARDCODED_GEOMETRY | `verse-showcase-promenade.css:12-43`, root `:38-73` | bounded recomposition + responsive rewrite |
| SX-F1-04 | F1 | promenade | `works`, `series` | big-track + plaques + facet chips + rail + position line; arched Series portals → the small strip; icon cards in a 3-col grid | COMPONENT_STRUCTURE_DRIFT | `ShowcasePromenadeRoot.jsx:75-111` | bounded component recomposition |
| SX-F1-05 | F1 | promenade | all | lintel trail + New work + Share → title button + counts + Rooms only | COMPONENT_STRUCTURE_DRIFT | `ShowcasePromenadeRoot.jsx:131-138` | bounded component recomposition |
| SX-F1-06 | F1 | cabinet | all | `officialTitle · Catalogue of works` kicker, `<h1>`, provenance under the identity with the real statement → hardcoded kicker, `<strong>`, centred column, literal text `wall statement` | COMPONENT_STRUCTURE_DRIFT + MISSING_OR_DIFFERENT_PROJECTION | `ShowcaseCabinetRoot.jsx:139-148` | bounded component recomposition |
| SX-F1-07 | F1 | cabinet | `wall`, `works`, `series` | aspect-honest plates (`thumb × ar`) → fixed grid fractions; `showcaseAspectRatio` never imported by this root | COMPONENT_STRUCTURE_DRIFT | `ShowcaseCabinetRoot.jsx:48-67` | bounded component recomposition |
| SX-F1-08 | F1 | cabinet | all | index materials list + artist card (avatar/bio/link) + facet note → one Archive row and `wallStatement` used as the artist bio | COMPONENT_STRUCTURE_DRIFT + MISSING_OR_DIFFERENT_PROJECTION | `ShowcaseCabinetRoot.jsx:24-46` | recomposition + safe projection wiring |
| SX-F1-09 | F1 | cabinet | `seriesSel` @ 768/390/320 | persistent filter bar outside the sheet with a one-tap clear → nothing; the index is `display:none` | RESPONSIVE_RULE_DRIFT | `verse-showcase-cabinet.css:69` | bounded component recomposition |
| SX-F1-10 | F1 | both | every state, every preset | 13 coordinates with explicit A/B roles → 11 of 13 have no consumer in either root; chrome painted with hardcoded literals | CSS_TOKEN_DRIFT | both alternative stylesheets (0 `swz` refs) | CSS/token correction |
| SX-F2-01 | F2 | promenade | 769–999 px and 600–699 px | stack < 1000, phone < 700, band ladder 196…120 → stack ≤ 768, phone ≤ 599.98, fixed 224 px | RESPONSIVE_RULE_DRIFT | `verse-showcase-promenade.css:12-16,37,65-87` | responsive rewrite |
| SX-F2-02 | F2 | cabinet | 1024–1150 px and 769–999 px | index 260/240/224 then sheet < 1000; records 1-up ≤ 1024 → index to 768, 2-up to 1150 | RESPONSIVE_RULE_DRIFT | `verse-showcase-cabinet.css:14,49,61-69` | responsive rewrite |
| SX-F2-03 | F2 | both | compact navigation | bottom sheets (88 % max, rise) → the shared centred `.sw-note` modal; Cabinet's entry is a FAB, not a strip button | SHARED_PRIMITIVE_TOO_COARSE | `verse-showcase.css:926-927` | shared primitive split |
| SX-F2-04 | F2 | cabinet | index sheet, coarse pointer | 44 px facet rows → 36 px, and not in the coarse-pointer block | CSS_TOKEN_DRIFT | `verse-showcase-cabinet.css:19-20` | CSS/token correction |
| SX-F2-05 | F2 | cabinet | all | 2-column index rows → 3 children auto-place, wrapping the count under the icon and right-aligning the artist name | COMPONENT_STRUCTURE_DRIFT | `verse-showcase-cabinet.css:19-26` | CSS/token correction |
| SX-F2-06 | F2 | cabinet | `wall`, `works` | h1 identity → h2 catalogue → h3 records → identity has no heading role and record `h2`s precede the only `h1` | COMPONENT_STRUCTURE_DRIFT | `ShowcaseCabinetRoot.jsx:55,76,140` | bounded component recomposition |
| SX-F2-07 | F2 | cabinet | `wall` | `Featuring` heading + sort line + lead Open/Share/Edit → none of the three | COMPONENT_STRUCTURE_DRIFT | `ShowcaseCabinetRoot.jsx:48-83` | bounded component recomposition |
| SX-F2-08 | F2 | cabinet | `series` | register rows with year span, mediums and a thumb strip → a 4-column table | COMPONENT_STRUCTURE_DRIFT | `ShowcaseCabinetRoot.jsx:104-115` | bounded component recomposition |
| SX-F2-09 | F2 | both | `work`, `discPop` | stage replacement (A) / inspection desk with sticky record bar (B) → the identical canonical `ShowcaseWorkView` in both | SHARED_PRIMITIVE_TOO_COARSE | `ShowcaseLayoutParts.jsx:162-204` | shared primitive split |
| SX-F2-10 | F2 | promenade | 390/320 | 56 px in-flow bar with Rooms + "Now showing …" → an absolute pill, no caption | COMPONENT_STRUCTURE_DRIFT | `ShowcasePromenadeRoot.jsx:145` | bounded component recomposition |
| SX-F3-01 | F3 | promenade | all | mono caption + label row + "Every work →" → invented accession numbers and a 28 px serif `h2` | CSS_TOKEN_DRIFT | root `:20-33`, css `:31-43` | CSS/token correction |
| SX-F3-02 | F3 | promenade | `wall` | kicker = the Verse's official title → hardcoded "Exhibition promenade" | MISSING_OR_DIFFERENT_PROJECTION | `ShowcasePromenadeRoot.jsx:50` | missing safe projection wiring |
| SX-F3-03 | F3 | both | all | a shared primitive's styles live in a shared sheet → `.sw .sw-alt-art` (used by both roots) is defined only in the Promenade sheet | CSS_CASCADE_LEAK | `verse-showcase-promenade.css:28-30` | CSS/token correction |
| SX-F3-04 | F3 | promenade | coarse pointer | 44 px floor → `.sp-mark` measures 34 px (1440) / 29 px (≤1024) | CSS_TOKEN_DRIFT | `verse-showcase-promenade.css:4-5` | CSS/token correction |
| SX-F3-05 | F3 | both | Rooms / index dialog | initial focus on the first destination → the header Close button | MOTION_OR_FOCUS_DRIFT | `ShowcaseDialog.jsx:42-44` | motion/focus correction |
| SX-NA-01 | N/A | both | `emptyOwner` | absent Featured art, panels, records and counts — the Verse has no Works; the design's own empty boards show the same | CONTENT_STATE_MISMATCH | — | no change |
| SX-NA-02 | N/A | both | `denied`, `loading`, `fatal` | one shared unavailable/failure posture — matched | ACCEPTED_PRODUCTION_ADAPTATION | — | no change |
| SX-NA-03 | N/A | both | `public` | no launcher reserve on the anonymous wall, which does not render the launcher | ACCEPTED_PRODUCTION_ADAPTATION | — | no change |

---

## 9. Seven-target comparison

### 9.1 Unreachable content — the F0, measured

`lostPx = scrollHeight − clientHeight` on `[data-showcase-scroll-owner]`, which
in both roots is `overflow-y: hidden`. **84 of the 138 matched frames lose
content.** The design side loses nothing in any frame: its only
`overflow-y:hidden` elements with excess are deliberate `-webkit-line-clamp`
excerpts and one `sr-only` label.

| Layout · state | 1440 | 1280 | 1024 | 768 | 390 | 320 | zoom200 |
|---|---|---|---|---|---|---|---|
| Promenade · wall (owner) | 277 | 278 | 232 | 312 | 464 | 574 | 804 |
| Promenade · wall (member / public) | 227 | — | — | 312 | 464 | — | — |
| Promenade · work detail | 900 | — | — | 862 | 954 | — | — |
| Promenade · work + discussion | **1430** | — | — | **1743** | **2194** | — | — |
| Cabinet · wall (owner) | 1251 | 1264 | 1768 | 1681 | 4284 | 4276 | 2066 |
| Cabinet · works | 942 | — | — | 1626 | 4477 | — | — |
| Cabinet · dense (24-work page) | **5100** | — | — | **8162** | **19108** | — | — |
| Cabinet · work detail | 625 | — | — | 648 | 671 | — | — |
| Cabinet · work + discussion | 1346 | — | — | 1527 | 1922 | — | — |
| Cabinet · Composer | 668 | — | — | 461 | 1142 | — | — |

At 200 % zoom the Promenade wall loses 804 px of an 1198 px canvas — two thirds
of the page. The Cabinet's dense catalogue at 390 px loses 19 108 px of a
19 902 px canvas: **one screenful of a twenty-four-work archive is reachable and
the rest does not exist for the user.**

The Promenade has no working vertical scroller anywhere: `verticalScrollers = 0`
in all 69 of its frames. The Cabinet has exactly one — `aside.sc-index`, the
standing index column, which is correctly `overflow-y: auto` — in 21 frames, and
none at all in the other 48. In neither root is the destination canvas ever a
vertical scroller.

### 9.2 Standing chrome height (design vs production)

| Layout | 1440 | 1280 | 1024 | 768 | 390 | 320 | zoom200 |
|---|---|---|---|---|---|---|---|
| Promenade lintel — design | 56 | 56 | 56 | 56 | 52 | 52 | 56 |
| Promenade lintel — production | 56 | 56 | 56 | 56 | 50 | 50 | 56 |
| Cabinet masthead — design | 150.9 | 145.7 | 161.1 | 156.5 | 205.5 | 228.4 | 171.2 |
| Cabinet masthead — production | 96 | 96 | 96 | 78 | 68 | 97.3 | 78 |

The Promenade lintel is the one geometry production reproduces (2 px short on
phone). The Cabinet masthead is 36–67 % shorter than designed at every target —
the geometric signature of SX-F1-06: the provenance line was moved out from
under the identity into a middle grid column instead of stacking beneath it, so
the archive front matter never occupies the band the blueprint reserved for it.

### 9.3 Responsive topology

| Width band | Design (Promenade / Cabinet) | Production | Verdict |
|---|---|---|---|
| ≥ 1400 | stage 400 + promenade 196 / index 260 + 2 record columns | stage ≤ 400 + 224 / index 260 + 2 columns | close (SX-F2-01/02 fixed panel height) |
| 1200–1399 | stage 360 + 186 / index 240 + 2 columns | stage ≤ 400 + 224 / index 260 + 2 columns | drift |
| 1000–1199 | stage 320 + 172 / index 224 + **1 column** | stage ≤ 400 + 224 / index 220–260 + **2 columns** | drift |
| 700–999 | **stacked** + 158 / index → **sheet** | two-column stage to 769 / standing index to 769 | drift |
| 360–699 | **phone** + 136 + 56 px rooms bar / sheet | tablet chrome to 600 | drift |
| < 360 | 120 / gutter 14 | phone rules | close |
| 200 % zoom (720×450) | short-frame art 135 + promenade 126 | unchanged desktop rules | drift |

---

## 10. Design Studio and preset comparison

`ledger/preset-polarity.ndjson` applies each preset's **real** projected token
set to `.sw` exactly as `showcasePresentationStyle` does, then measures computed
paint. Canonical Home Rail is included as the control.

| Root · element | Nocturne (dark) | White Cube (light) | Paper Archive (light) |
|---|---|---|---|
| **Home Rail** `.sw-spine` | 16.66:1 | **17.65:1** | **14.57:1** |
| **Home Rail** `.sw-navcard .lab` | 12.49:1 | 15.03:1 | 12.46:1 |
| **Home Rail** `.sw-mast.wall h1` font | Cormorant Garamond | **Space Grotesk** | **Newsreader** |
| **Promenade** `.sp-lintel` | 17.03:1 | **1.01:1** | **1.01:1** |
| **Promenade** `.sp-mark` font | Space Grotesk | Space Grotesk | **Space Grotesk** (should be Newsreader) |
| **Cabinet** `.sc-strip` | 17.26:1 | **1.02:1** | **1.02:1** |
| **Cabinet** `.sc-strip button.on` | 17.26:1 | **1.02:1** | **1.02:1** |
| **Cabinet** `.sc-title strong` font | Cormorant Garamond | **Cormorant Garamond** (should be Space Grotesk) | **Cormorant Garamond** (should be Newsreader) |

Canonical inverts polarity correctly and moves the title font with the
coordinate. Both alternative roots do not: their chrome is painted by hardcoded
literals (`rgba(13,13,16,.96)`, `#0b0b0d`) while the derived ink follows
`wall_canvas` and repairs toward black, so **under both light presets the
Promenade's lintel identity and the Cabinet's entire destination strip render at
approximately 1:1 contrast — invisible.** Blueprint §14 requires the opposite:
"Hierarchy, legibility and navigation survive every set because each root maps
roles, not literals."

Contract-side, nothing is wrong: archetype/recipe/version, schema `1.3.0` /
capability `1.1.0`, the frozen hash, the eight presets, the atomic refusal rule
and the protected surfaces are all unchanged, and layout selection correctly
lives outside the Studio. The failure is entirely on the consumption side —
which is why `showcaseDesignStudioContract.mjs` can pass 11/11 while eleven
coordinates do nothing.

### 10.1 Coordinate reach

| Surface · coordinate | Reaches Promenade | Reaches Cabinet |
|---|---|---|
| `showcase_shell.interfaceFontFamily` | ✅ via `.sw { --ui, --nav }` | ✅ |
| `wall_canvas.wallBackground` (+ derived ink/dim/faint/line/panel/elevated) | ✅ via `.sw` aliases | ✅ |
| `home_rail.railBackground` | ❌ (`.sw-spine` only) | ❌ |
| `home_rail.railTitleFontFamily` | ❌ | ❌ |
| `rail_sections.sectionBackground` | ❌ (`.sw-navcard` only) | ❌ |
| `rail_sections.sectionTitleColor` | ❌ | ❌ |
| `rail_sections.sectionTitleFontFamily` | ❌ | ❌ |
| `verse_identity.verseTitleFontFamily` | ❌ (`.sw-mast.wall .sw-verse-title` only) | ❌ |
| `verse_identity.verseTitleColor` | ❌ | ❌ |
| `works_heading.worksTitleFontFamily` | ❌ (`.sw .sw-works-title` only) | ❌ |
| `works_heading.worksTitleColor` | ❌ | ❌ |
| `featuring_heading.featuringTitleFontFamily` | ❌ (`.sw .sw-featuring-title` only) | ❌ |
| `featuring_heading.featuringTitleColor` | ❌ | ❌ |

**2 of 13 reach; 11 do not.**

---

## 11. Empty-state, accessibility, motion and focus

### 11.1 Empty state

| | Design | Production |
|---|---|---|
| Promenade empty wall | kicker "THE WALL" → `h1` wall title → statement → rule → "WORKS" label → bounded `sw-empty` panel | `sw-empty` panel alone, filling the canvas |
| Cabinet empty wall | mast + strip + full index (materials list, artist card) → `h2` "…'s catalogue" → description → New work → setup band → bounded `sw-empty` panel | mast + strip + reduced index → `sw-empty` panel alone |
| `h1` present | yes, all 7 targets, both roots | **no, all 7 targets, both roots** |
| `[data-showcase-destination-heading]` | present | absent |

The panel itself is the design's own shared `sw-empty` primitive, so "a generic
dashed rectangle" is not the defect — losing everything around it is. Because
the destination heading is also the focus contract's target, an owner who lands
on an empty wall has no `h1` to receive focus and no identity to read.

The Cabinet additionally emits no `h1` in the `denied` and `fatal` states, where
the design still shows its masthead identity — a consequence of SX-F1-06 (the
masthead identity is not a heading at all).

### 11.2 Accessibility, motion, focus

| Axis | Result |
|---|---|
| One `main` per root | ✅ both, all targets |
| Dialog focus trap / Escape / inert background / exact restoration | ✅ `ShowcaseDialog` is correct; only the initial-focus target is off (SX-F3-05) |
| Destination-change focus | ✅ where a destination heading exists — ❌ on the empty wall, which has none (SX-F1-02) |
| Heading order | ❌ Cabinet: record `h2` before the only `h1`; identity not a heading (SX-F2-06) |
| 44 px coarse-pointer targets | ❌ `.sc-index-content button` 36 px (SX-F2-04); `.sp-mark` 34/29 px (SX-F3-04). The coarse-pointer block covers `.sp-rooms-button`, `.sp-phone-rooms`, `.sc-index-trigger` and the shared buttons |
| State by colour alone | ✅ selected states carry a dot/underline plus `aria-current`/`aria-pressed` |
| Reduced motion | ✅ neither new stylesheet introduces motion; `verse-showcase.css` retains its two `prefers-reduced-motion` blocks |
| Keyboard reachability of clipped content | ❌ a consequence of SX-F0-01: content below the clip can only be reached by tabbing a descendant into view, and non-focusable content (statements, provenance, discussion text) cannot be reached at all |
| CSS isolation | ✅ `.sp-*` / `.sc-*` prefixes do not collide, and Home Rail styles do not leak — except the shared `.sw-alt-art` living in the Promenade sheet (SX-F3-03) |
| One runtime / Resource list / draft / detail / discussion / URL / dialog / toast / launcher owner | ✅ all host-owned; zero root-owned fetches or permission inference |

---

## 12. Which differences came solely from the owner's empty new Verse

Genuinely explained by emptiness (**not defects**):

- no Featured artwork on the stage / no lead record — there is no Work to feature;
- no promenade panels / no catalogue records — the collection is empty;
- `0 works · 0 rooms` in the lintel meta and `0 works · 0 series` in the mast;
- no Series doorways / register rows;
- the Rooms sheet and index show empty previews.

**Not** explained by emptiness (they reproduce with the populated fixture):

- the setup indicator covering the layout identity;
- the missing wall identity, statement, kicker and `h1` on the empty wall;
- the empty panel occupying the full canvas with no surrounding composition;
- the clipped canvas;
- the literal string `wall statement` in the Cabinet provenance line;
- every Design Studio, typography, responsive-threshold and composition finding.

---

## 13. Tests that passed but could not detect this

| Test | What it actually measures | Why the drift survived |
|---|---|---|
| `showcase-layouts.spec.ts` geometry matrix | `docScroll ≤ docClient`, `rootScroll ≤ rootClient`, one `main`, one scroll owner, one root, and descendants whose `overflowX === "visible"` | Every probe is horizontal. `overflow-x:auto` on the canvas *absorbs* horizontal overflow, so hiding the vertical axis makes these assertions easier to pass, not harder. |
| the same matrix's screenshots | `page.screenshot({ fullPage: true })` | With the canvas clipped, the document never grows, so a "full page" capture is exactly the viewport — `promenade-1440.png` and `cabinet-1440.png` in the implementation evidence are both cut mid-content and read as if that were the whole layout. |
| `openLayout(...)` in every layout test | opens with `{ role: "owner", onboarding: false }` | Setup tasks are all complete in every layout test, so `.sw-hang` never renders and the collision cannot be observed. |
| Promenade aspect assertion | `new Set(panelWidths).size > 2` | True for the Promenade; nothing asserts the equivalent for Cabinet records, which are not aspect-honest at all. |
| Axe scans | serious/critical rules only, on the Wall frame of a populated owner Verse | `heading-order` is *moderate*; "empty state has no `h1`" is not an axe rule; the 36 px index rows are inside a dialog that the scanned frame never opens. |
| `showcaseDesignStudioContract.mjs` 11/11 | the contract's own shape, hash, presets and refusal semantics — **no DOM** | Contract conformance says nothing about whether a root's CSS consumes the tokens the contract projects. |

Two structural gaps, both worth closing regardless of the correction scope:

1. no test measures `scrollHeight > clientHeight` on an `overflow-y:hidden`
   ancestor — the single assertion that would have caught the F0;
2. no test renders either alternative root with `onboarding: true`.

---

## 14. Recommended correction scope

This audit does not write the fix. The phases below are the smallest safe
ordering; each is independently verifiable.

**Phase C1 — stop losing content (F0, ~2 lines).**
`.sw .sp-scroll` and `.sw .sc-scroll` → `overflow-y: auto; overflow-x: hidden`.
Add one contract assertion: for every target and state, no element inside
`[data-showcase-layout-root]` with `overflow-y: hidden` may have
`scrollHeight > clientHeight + 4`. Regenerate the implementation evidence PNGs
afterwards — the current ones are truncated.

**Phase C2 — host-owned setup placement (F1).**
Give the setup indicator a layout-owned slot: either a `[data-hang]` reservation
per root (mirroring `.sw[data-hang="true"] .sw-pad`) or, preferably, the design's
own arrangement — a band under the Promenade lintel and a bounded block at the
top of the Cabinet canvas. Add an `onboarding: true` frame to the layout matrix
and assert zero intersection between `.sw-hang-bubble` and `.sp-mark`/`.sc-title`.

**Phase C3 — restore identity in every state (F1).**
Make the empty collection a *region* inside the destination in both roots, so the
kicker, `h1`, statement and `[data-showcase-destination-heading]` always render.
Fix the Cabinet heading order and promote the masthead identity to `<h1>`.

**Phase C4 — Cabinet content and index (F1/F2).**
Provenance line under the identity with the real wall statement and a linked
artist; strip icons + counts + compact "Index & filters"; index artist card,
materials list and facet note; 44 px index rows and the three-child grid fix;
aspect-honest record plates via `showcaseAspectRatio`; Featuring heading, sort
line, lead action row; register thumbs/year-span/medium summary; the compact
persistent filter bar.

**Phase C5 — Promenade recomposition (F1, the largest).**
Rebuild the wall as a bounded stage (`flex:1` stage + `flex:none` promenade band
at the designed per-band heights) with a bleeding `object-fit: cover` art pane
and its own scrolling wall-text column; restore the lintel trail and tools; build
the Works room's big-track composition and the Series portals; add the phone
"Now showing" caption.

**Phase C6 — Design Studio roles (F1).**
Introduce role-scoped aliases so `home_rail.*` paints the Promenade lintel/sheet/
phone bar and the Cabinet mast/strip/index/sheet, `rail_sections.*` paints their
entries, and the three heading roles reach the wall/works/featuring titles in
both roots; remove the hardcoded chrome literals. Re-verify all eight presets
plus one custom set at both polarities. **The frozen contract and its hash must
not change** — this is a consumption fix in CSS/JSX only.

**Phase C7 — responsive thresholds and compact sheets (F2).**
Align the breakpoints with the design's bands (stack < 1000, phone < 700; Cabinet
index → sheet < 1000, records 1-up ≤ 1024) and make both compact panels real
bottom sheets.

---

## 15. Statement of non-mutation

No production code, stylesheet, test, fixture, contract, preset, registry datum,
Creator surface, backend module, migration, environment variable or flag was
changed by this audit. No Verse was created, bound, sealed or deleted. No live
database, Config Core Apply, deployment, commit, push or stash occurred. The
only new files are this report and its evidence directory.

The owner's pre-existing dirty path `docs/parking3.md` was read and preserved
byte-for-byte. The existing `showcase-alternative-layouts-implementation-evidence/`
and `showcase-alternative-layouts-recon-evidence/` directories were read and not
rewritten.

---

> **Exhibition Promenade: `STRUCTURAL_REIMPLEMENTATION_REQUIRED`. Catalogue
> Cabinet: `LOGIC_GREEN_VISUAL_CLOSURE_REQUIRED`. Combined architecture: `GREEN`.**
> The one-host, one-registry, one-runtime architecture is sound and needs no
> change; the two presentation roots and their two stylesheets do. One F0
> (an inverted `overflow` shorthand that makes 84 of 138 matched frames lose
> vertical content), ten F1s, ten F2s and five F3s are recorded with matched-state
> evidence. Three differences are genuine empty-Verse content differences and are
> not defects. No production code, contract, migration, deployment or live datum
> was changed by this pass.
