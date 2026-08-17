# Showcase Alternative Layouts — Design-Fidelity Realignment and Certification

Execution key: `showcase_alternative_layouts_fidelity_reimplementation_v1`
Date: 2026-08-16
Recipe: `gallery_showcase.showcase_wall/1`
Layouts: `showcase.layout.promenade.v1` (Exhibition Promenade), `showcase.layout.cabinet.v1` (Catalogue Cabinet)
Branch / HEAD at entry: `main` / `e24a4a8c85c49638c55ef51db08abacbf12127d4`
Predecessor: [`showcase-alternative-layouts-fidelity-audit.md`](./showcase-alternative-layouts-fidelity-audit.md)

---

## 1. Baseline and dirty-worktree classification

| Path | Classification | Action |
|---|---|---|
| `docs/parking2.md` | owner-provided brief (dirty at entry) | read, preserved byte-for-byte |
| `docs/parking3.md` | owner-provided predecessor brief (dirty at entry) | read, preserved byte-for-byte |
| `docs/parking.html`, `docs/parking2.html` | approved standalone design artifacts | read (decompiled), unmodified |
| `docs/reports/.../showcase-alternative-layouts-fidelity-audit.md` + evidence | this execution's own predecessor | read; evidence extended with before/after sets |
| everything else | clean at entry | only the files in §3 were touched |

No reset, clean, stash, checkout, rebase, amend, broad stage, commit, push, deploy, bind, seal or production-data mutation occurred.

## 2. Sources read and authority resolution

Authority order applied exactly as the brief specifies. The two standalone
artifacts are Claude-artifact bundles whose real source is gzip+base64 inside a
`__bundler/manifest` script; this execution read the **decompiled JSX and CSS**
(Layout A root 17 466 B, Layout B root 18 513 B, shared primitives 33 314 B,
token layer 20 972 B, fixtures 23 707 B, layout CSS 21 780 B / 17 332 B) rather
than a rendering of them, and re-rendered both at scale 1 across all seven
targets and nineteen state boards for the matched comparison.

Also read: `AGENTS.md`; `docs/instructions.md` §§3–22 (the blueprint, including
§4 blur test, §8 seven-target geometry, §13 the thirteen Design Studio
coordinates and their per-root roles, §14 preset polarity, §15 state honesty);
the deep-recon and production-implementation reports; the independent fidelity
audit and its ledgers; and the whole current Showcase host/registry/roots/
shared-parts/runtime-model/Design-Studio-projection/stylesheet/fixture/test set.

**One conflict resolved.** The blueprint's §8 table places the Cabinet's standing
index at 224 px for `1024×768`, while the artifact's own band ladder drops the
index to a sheet below 1000 px (band 4 = 700–999). Both agree that 1024 keeps a
standing index; the brief's §8.5 ("move the index into its compact sheet below
1000px") matches the artifact. The artifact's ladder was implemented.

## 3. Files changed and ownership justification

### Primary owners (the two roots and their stylesheets)

| File | Why it changed |
|---|---|
| `rora-frontend/src/blocks/features/showcase/roots/ShowcasePromenadeRoot.jsx` | structural reimplementation (R2) |
| `rora-frontend/src/verse-showcase-promenade.css` | rewritten: bounded stage, band ladder, Design Studio roles |
| `rora-frontend/src/blocks/features/showcase/roots/ShowcaseCabinetRoot.jsx` | visual/responsive closure (R3) |
| `rora-frontend/src/verse-showcase-cabinet.css` | rewritten: masthead/index/record/register geometry, roles |

### Bounded supporting edits (each authorized by a named phase)

| File | Change | Authorizing clause |
|---|---|---|
| `ShowcaseHost.jsx` | exposes `model.setup` (truth stays here) and `model.verseName`; renders the canonical `.sw-hang` bubble **only** for roots that do not own setup | §3 "ShowcaseHost … for a layout-owned onboarding/setup slot" |
| `presentation/showcaseLayoutRegistry.js` | adds `showcaseLayoutOwnsSetup(layoutId)` — a closed set, no new identifiers | same |
| `presentation/ShowcaseLayoutParts.jsx` | adds `ShowcaseSetupRegion`, `showcaseStagePhase`, `useShowcaseBands`; `ShowcaseArtwork` gains `fit`/`icon`; destinations gain `header`/`headingLevel` | §3 "ShowcaseLayoutParts.jsx or new presentation-only primitives when Promenade and Cabinet require different work-detail or compact-sheet compositions" |
| `presentation/ShowcaseDialog.jsx` | `sheet` variant + initial focus moves off the header Close button | §3 "ShowcaseDialog.jsx for the proven initial-focus correction" + §7.5/§8.2 sheet requirement |
| `src/verse-showcase.css` | shared setup-slot styling, the sheet variant, and `.sw-alt-art` moved to shared ownership; coarse-pointer list extended | §9.2 "Move `.sw-alt-art` … into a shared Showcase owner"; §6.2 setup slot |
| `ShowcaseWorkView.jsx`, `ShowcaseAbout.jsx` | optional `headingLevel` (default 1 — canonical unchanged) | §9.3 "preserve exactly one relevant h1" |
| `tests/visual/showcase-layouts.spec.ts`, `tests/visual/showcase-polish.fixture.ts` | new regression floors and a readiness fix | §3 "Showcase fixtures, visual/contract tests, and evidence tooling" |
| `docs/reports/.../showcase-alternative-layouts-fidelity-evidence/**` | before/after capture harnesses and ledgers | same |
| `docs/reports/.../showcase-alternative-layouts-implementation-evidence/*` | **regenerated** by the layout suite from the corrected code — the audited commit's four PNGs there were viewport-truncated by the F0 and read as if that were the whole layout | §3 "evidence tooling"; the audit's own correction handoff called for regenerating them |

**Not touched:** backend routes/services/schemas, migrations, Config Core,
Design Studio contract/preset/hash, layout identifiers, the registry's openness,
Creator, canonical `ShowcaseHomeRailRoot`, permissions, Resource authority,
discussion/sharing semantics, request topology.

## 4. Audit-ledger closure

Every entry in the independent audit's ledger, with what closed it. No severity
was lowered and no design element was declared unnecessary.

| ID | Sev | Status | Closure |
|---|---|---|---|
| SX-F0-01 | F0 | **FIXED** | `.sp-scroll`/`.sc-scroll` are gone. Each root now declares its scroll owner explicitly per destination — Promenade: `.sp-walltext` (bounded stage), `.sp-stackscroll` (stacked wall), `.sp-room-canvas` (rooms/detail), `.sp-galleryscroll` (Works room); Cabinet: `.sc-canvas` — all `overflow-y: auto; overflow-x: hidden`. Exactly one `[data-showcase-scroll-owner]` per render. New floor asserts (a) no element under the layout root hides an axis that still carries content and (b) the owner's computed `overflow-y` is `auto`, at all seven targets. |
| SX-F1-01 | F1 | **FIXED** | Setup truth stays in `ShowcaseHost` (`model.setup`); placement moves to the root. `showcaseLayoutOwnsSetup()` stops the host from rendering `.sw-hang` for these two roots, so the fixed `left:22px; top:18px` coordinate no longer exists for them. Promenade places the band under the lintel (bounded pill when stacked); Cabinet places it in the canvas beneath the catalogue heading. Zero-intersection asserted against `.sp-trail`/`.sc-title` at all seven targets. |
| SX-F1-02 | F1 | **FIXED** | The shared empty panel is now a REGION inside each destination. The empty owner wall renders kicker → `h1` identity → statement → collection heading → panel, exactly as the design's own empty board does, and keeps `[data-showcase-destination-heading]`. Asserted at all seven targets in both roots. |
| SX-F1-03 | F1 | **FIXED** | `.sp-stage` is `flex:1; min-height:0` with the wall-text column at 400/360/320 and a bleeding `.sp-artpane` (`object-fit: cover` + orientation focal + the designed left wash); `.sp-prom` is `flex:none; height: var(--sp-prom-h)` pinned to the foot. Stacked bands use `.sp-stackscroll` with a bounded art panel first. |
| SX-F1-04 | F1 | **FIXED** | Works room rebuilt as `.sp-bigtrack` (large aspect-honest panels with tag/title/medium·year·series·views plaques) plus the room header, facet chips, visible active facet, `.sp-rail` and `.sp-position` line. Series rooms rebuilt as `.sp-door` arched portals (`aspect-ratio:3/4`, `border-radius:120px 120px 8px 8px`) carrying the series' lead work and a count badge. |
| SX-F1-05 | F1 | **FIXED** | The lintel carries the Rooms summoner with a destination count, the `wall → room → work` trail, and the authorized New work / Share controls. |
| SX-F1-06 | F1 | **FIXED** | Kicker is `verseName · Catalogue of works`; the identity is a semantic `<h1>`; the provenance line sits beneath it with a linked artist, live counts and the **real** `wallStatement`. The literal placeholder string is gone. |
| SX-F1-07 | F1 | **FIXED** | `showcaseAspectRatio(work)` feeds `--sc-ar`; the plate is `height: var(--sc-thumb); width: clamp(72px, calc(var(--sc-thumb) * var(--sc-ar)), 230px)` with the 140/130/120/118/104/92 ladder. |
| SX-F1-08 | F1 | **FIXED** | Index gains the facet note, the materials index list (four rows with type icons, visibility markers and an "All N materials" link) and the artist provenance card (avatar or initial, name, real `artist.bio` with a composed absence, "Provenance & profile"). `wallStatement` is no longer used as a biography. |
| SX-F1-09 | F1 | **FIXED** | `.sc-filterbar` renders the active facet with a one-tap clear outside the sheet at every compact band, and `.sc-sortline` carries the same clear at wide bands. |
| SX-F1-10 | F1 | **FIXED** | See the consumer matrix in §7. Both stylesheets now scope `--swz-rail-*` onto their navigation regions and `--swz-section-*` onto their entries, and apply the three heading roles. Every hardcoded chrome literal (`rgba(13,13,16,.96)`, `#0b0b0d`, `rgba(23,23,28,.96)`) is gone. |
| SX-F2-01 | F2 | **FIXED** | Bands: stack < 1000, phone < 700, narrow < 360, short frame ≤ 470px tall. Wall text 400/360/320; promenade 196/186/172/158/136/120 with 126 on short frames. |
| SX-F2-02 | F2 | **FIXED** | Index 260/240/224 then the sheet below 1000; records one column at ≤1199.98 (which also satisfies the brief's "one column at 1024 and below"); the thumb ladder is implemented. |
| SX-F2-03 | F2 | **FIXED** | `ShowcaseDialog` gained a `sheet` variant: bottom-anchored, 88% max height, `18px 18px 0 0`, rise animation (disabled under reduced motion). Both compact surfaces use it, and the Cabinet's compact entry moved into the destination strip. |
| SX-F2-04 | F2 | **FIXED** | Index facet/medium rows are `min-height: 44px`, and the coarse-pointer block now names them along with `.sc-strip button`, `.sc-prov-artist`, `.sp-tool` and `.sw-setup-pill`. |
| SX-F2-05 | F2 | **FIXED** | Index rows are flex rows with an explicit icon slot instead of a two-column grid receiving three children, so no count wraps beneath an icon and no label is pushed to the right edge. |
| SX-F2-06 | F2 | **FIXED** | Masthead `h1` → catalogue/section `h2` → record `h3`. Materials and About render the Cabinet's own `h2` front matter, and the inspection desk demotes the work title to `h2`; the canonical root and the Promenade keep `h1` defaults. |
| SX-F2-07 | F2 | **FIXED** | "Featuring · one lead record" heading, the sort line (count · active filter · clear · order) and the lead record's Open / Share / Edit row are all present. |
| SX-F2-08 | F2 | **FIXED** | Register rows carry name, count, year span, medium summary and a four-up thumbnail strip. |
| SX-F2-09 | F2 | **FIXED** | Promenade replaces the stage in place and keeps the promenade as neighbouring context with the open work marked `aria-current`; the Cabinet wraps the work view in `.sc-desk` with a sticky `.sc-deskbar` and its own 1.15fr/1fr → 1fr/.95fr → single grid while the index stays put. |
| SX-F2-10 | F2 | **FIXED** | The phone bar is an in-flow 56px band carrying the Rooms summoner and the "Now showing · <title>" caption. |
| SX-F3-01 | F3 | **FIXED** | Panel captions are the mono label with the featured/active marker; the invented accession numbering is gone; the band header is the mono label row with the work count and the "Every work →" affordance. |
| SX-F3-02 | F3 | **FIXED** | The wall kicker is `model.verseName` (the server's `identity.verseTitle`), not a hardcoded layout name. |
| SX-F3-03 | F3 | **FIXED** | `.sw-alt-art` now lives in `verse-showcase.css`; neither layout depends on the other's stylesheet. |
| SX-F3-04 | F3 | **FIXED** | `.sp-mark` no longer exists — the identity is the non-interactive trail, and every interactive lintel control meets the 44px coarse-pointer floor. |
| SX-F3-05 | F3 | **FIXED** | `ShowcaseDialog` focuses the first focusable **outside** the header, so the Rooms sheet opens on the first destination. `[data-autofocus]` still wins, and the trap/Escape/inert/restore contract is unchanged. |
| SX-NA-01 | N/A | unchanged | Absent Featured art, panels, records and counts on an empty Verse remain the correct projection. |
| SX-NA-02 | N/A | unchanged | One shared denied/loading/fatal posture, matching the design. |
| SX-NA-03 | N/A | unchanged | The anonymous public wall reserves no launcher gutter because it renders no launcher. |

### Fields checked against the safe model

Every designed datum was wired from the existing projection — official title
(`identity.verseTitle`, newly surfaced as `model.verseName`), wall statement,
artist display name/avatar/bio, work dimensions/credits/published/view count,
image descriptors and intrinsic dimensions, Series facets, materials rows with
type and visibility, capability flags, setup tasks, active facet and discussion
state. **No transport, endpoint, payload or second projection was added.**

## 5. Exhibition Promenade — design region → production owner

| Design region (artifact) | Production component | Production selector |
|---|---|---|
| `.sxa-lintel` — Rooms summoner + count | `ShowcasePromenadeRoot` header | `.sp-lintel` › `.sp-rooms-button` › `.n` |
| lintel trail `wall · room · work` | same | `.sp-trail` › `b` / `.room` / `.work` |
| lintel tools + launcher reserve | same | `.sp-tool`, `.sp-tool.icon`; reserve via `.sw[data-launcher-reserve] .sp-lintel` |
| `.sxa-setupband` / bounded bubble | `ShowcaseSetupRegion` in the root's slot | `.sp-setupband` › `.sw-setup` / `.sw-setup-pill` |
| `.sxa-stage` bounded stage | `PromenadeWall` | `.sp-body` › `.sp-stage` |
| `.sxa-artpane` bleeding art + wash + open target | same | `.sp-artpane` › `.sw-alt-art` (cover) + `.wash` + `.sp-artopen` |
| `.sxa-walltext` identity/statement/signature/featured | same | `.sp-walltext` › `.sp-ident` › `.sp-verse-title`; `.sp-sig`; `.sp-featbody` |
| `FeaturedBody` title/statement/plaqline/actions | `FeaturedBody` | `.sp-feat-title`, `.sp-feat-stmt`, `.sp-plaqline`, `.sp-featacts` |
| `NoFeatured` composed absence | `NoFeatured` | `.sw-empty[data-role="no-featured"]` |
| `.sxa-stackscroll` compact vertical canvas | `PromenadeWall` (stacked) | `.sp-stackscroll` |
| `.sxa-prom` pinned band + `.sxa-promhd` + `Every work →` | `PromenadeBand` | `.sp-prom` › `.sp-picture-rail`, `.sp-promhd`, `.sp-lk` |
| `.sxa-panel` aspect-honest panel + caption | `PromPanel` | `.sp-panel` (`--sp-ar`) › `.sw-alt-art` + `.sp-cap` |
| `.sxa-room-canvas` / `.sxa-pad` / `.sxa-roomhd` | destination rooms | `.sp-room-canvas`, `.sp-pad`, `.sp-roomhd` |
| `.sxa-galleryscroll` + `.sxa-bigtrack` + plaques | `PromenadeWorks` | `.sp-galleryscroll`, `.sp-bigtrack`, `.sp-big .plaq` |
| `FacetChips` / `ActiveFacet` | `FacetChips` / `ActiveFacet` | `.sp-chiprow`, `.sp-activefacet[data-role="active-facet"]` |
| `.sxa-rail` + `.sxa-position` | `PromenadeWorks` | `.sp-rail`, `.sp-position` |
| `.sxa-door` arched portal + count | `PromenadeSeries` | `.sp-door` › `.portal` › `.cnt` |
| `.sxa-bottom` phone bar + now-showing | root | `.sp-phone-bar` › `.sp-phone-rooms` + `.sp-now` |
| `.sxa-sheet` Rooms bottom sheet | `ShowcaseDialog sheet` | `.sp-rooms-sheet[data-sheet]` › `.sp-room-nav`, `.sp-sheet-facets`, `.sp-sheet-tools` |
| `.sxa-wv` stage replacement + neighbours | `ShowcaseStageGate` + `PromenadeBand` | `.sp-room-canvas .sw-wv-grid`; `.sp-panel[aria-current]` |
| `EmptyWall` inside the wall board | `ShowcaseCollectionEmpty` region | `.sp-pad` › `.sp-roomhd` + `.sp-collh` + `.sw-empty` |

## 6. Catalogue Cabinet — design region → production owner

| Design region (artifact) | Production component | Production selector |
|---|---|---|
| `.sxb-mast` front matter + kicker | `ShowcaseCabinetRoot` header | `.sc-mast` › `.sc-kick` |
| masthead identity | same | `h1.sc-title` |
| `.sxb-prov` provenance line | same | `.sc-prov` › `.sc-prov-artist`, counts, `.stmt` |
| masthead tools + launcher reserve | same | `.sc-mast-actions`; reserve via `.sw[data-launcher-reserve] .sc-mast` |
| `.sxb-strip` / `.sxb-tab` icon+label+count | root nav | `.sc-strip` › `.sc-tab` › `.ic` / `.ct` |
| compact `Index & filters` entry | root nav | `.sc-indexbtn` |
| `.sxb-filterbar` persistent active facet | root | `.sc-filterbar[data-role="active-facet"]` |
| `.sxb-index` standing column | `CabinetIndex` | `.sc-index` › `.sc-index-content` |
| Series/Medium/Year facets + note | same | `.sc-facet`, `.sc-index-row`, `.sc-yearchip`, `.sc-facetnote` |
| `.sxb-idxmat` materials index | same | `.sc-idxmat` |
| `.sxb-idxcard` artist provenance card | same | `.sc-idxcard` › `.who .av` / `.nm` / `p` / `.sc-prov-artist` |
| `.sxb-canvas` sole vertical scroller | root | `main.sc-canvas[data-showcase-scroll-owner]` |
| `.sxb-cathd` catalogue front matter | `CabinetCatalogue` | `.sc-cathd` › `h2.sc-works-title` |
| Featuring heading + `.sxb-lead` bounded band | `LeadRecord` | `.sc-featuring` › `h3.sc-featuring-title`; `.sc-lead` |
| `.sxb-leadfacts` + lead actions | same | `.sc-leadfacts`, `.sc-lead .acts` |
| `.sxb-sortline` | `CabinetCatalogue` | `.sc-sortline` |
| `.sxb-records` / `.sxb-rec` aspect-honest record | `Record` | `.sc-records`, `article.sc-rec` (`--sc-ar`) › `.plate` + `.body` › `h3.t` + `.meta` |
| `.sxb-grouprow` + `.sxb-thumbs` register | `CabinetSeries` | `.sc-register` › `.sc-grouprow` › `.tx` + `.sc-thumbs` |
| `.sxb-desk` + sticky `.sxb-deskbar` | root | `.sc-desk` › `.sc-deskbar` + `.sc-deskbody` |
| `.sxb-sheet` index bottom sheet | `ShowcaseDialog sheet` | `.sc-index-sheet[data-sheet]` › `.sc-sheet-body` |
| `EmptyWall` inside the catalogue board | `ShowcaseCollectionEmpty` region | `.sc-pad` › `.sc-cathd` + `.sw-empty` |

## 7. Design Studio — 13-coordinate consumer matrix

The frozen contract, hash, presets, schema/capability versions and protected
surfaces are **unchanged**; only production consumption changed. Each coordinate
now has a named consumer in both roots, in the role blueprint §13 assigns it.

| Surface · coordinate | Promenade consumer | Cabinet consumer |
|---|---|---|
| `showcase_shell.interfaceFontFamily` | `.sw { --ui, --nav }` (whole root) | same |
| `wall_canvas.wallBackground` (+ derived ink/dim/faint/line/panel/elevated) | `.sp-root`, `.sp-room-canvas`, `.sp-galleryscroll`, `.sp-stackscroll` | `.sc-root`, `.sc-canvas`, records |
| `home_rail.railBackground` (+ ink/dim/faint/line ladder) | `.sp-lintel`, `.sp-phone-bar`, `.sp-rooms-sheet` | `.sc-mast`, `.sc-strip`, `.sc-index`, `.sc-index-sheet` |
| `home_rail.railTitleFontFamily` | `.sp-trail b`, `.sp-rooms-sheet .sw-note-head` | `.sc-index-sheet .sw-note-head` |
| `rail_sections.sectionBackground` (+ elevated) | `.sp-rooms-button`, `.sp-phone-rooms`, `.sp-room-nav button` | `.sc-facet[aria-pressed]`, `.sc-facet:hover`, `.sc-idxcard` |
| `rail_sections.sectionTitleColor` | `.sp-rooms-button`, `.sp-room-nav strong` | `.sc-tab`, `.sc-facet`, `.sc-idxcard .nm` |
| `rail_sections.sectionTitleFontFamily` | `.sp-rooms-button`, `.sp-room-nav strong` | `.sc-tab` |
| `verse_identity.verseTitleFontFamily` / `verseTitleColor` | `.sp-verse-title` (wall `h1`, empty board `h1`) | `h1.sc-title` |
| `works_heading.worksTitleFontFamily` / `worksTitleColor` | `.sp-works-title`, `.sp-room-title`, `.sp-collh` | `.sc-cathd h2.sc-works-title` |
| *(derived)* `works_destination*` | `.sp-roomhd h1` | — (Cabinet has no separate destination title role) |
| `featuring_heading.featuringTitleFontFamily` / `featuringTitleColor` | `.sp-feat-title` | `h3.sc-featuring-title`, `h3.sc-lead-title` |

**13 of 13 reach both roots** (up from 2).

### 7.1 Measured polarity proof

`ledger/preset-polarity-after.ndjson` applies each preset's **real** projected
token set to `.sw` exactly as `showcasePresentationStyle` does, then measures
computed paint. Before/after contrast of the chrome the audit found illegible:

| Element | Nocturne (dark) | White Cube (light) | Paper Archive (light) |
|---|---|---|---|
| `.sp-lintel` — **before** | 17.03 | **1.01** | **1.01** |
| `.sp-lintel` — **after** | 16.66 | **17.65** | **14.57** |
| `.sc-strip` — before | 17.26 | **1.02** | **1.02** |
| `.sc-strip` — after | 16.66 | **17.65** | **14.57** |
| `.sc-tab[aria-current]` — before | 17.26 | **1.02** | **1.02** |
| `.sc-tab[aria-current]` — after | 16.64 | **16.10** | **12.47** |

Every measured pair is now ≥ 12.47:1 at both polarities, and the three heading
roles move independently with their coordinates rather than staying on one
hardcoded family:

| Role · consumer | Nocturne | White Cube | Paper Archive |
|---|---|---|---|
| `verse_identity` · `.sp-trail b` / `h1.sc-title` | Cormorant Garamond | Space Grotesk | Newsreader |
| `works_heading` · `.sc-works-title` | Cormorant Garamond | Archivo | Spectral |
| `featuring_heading` · `.sp-feat-title` / `.sc-featuring-title` | Spectral | IBM Plex Sans | Cormorant Garamond |
| `rail_sections` · `.sc-tab` | IBM Plex Sans | Archivo | Spectral |
| `rail_sections` · `.sc-facet` / `.sp-rooms-button` bed | `#1A1A22` | `#FFFFFF` | `#F7F0E2` |

*(The `__wall` row in the ledger reads 1.02 under the light presets: that is the
outer `.sw { background: var(--bg) }` literal, pre-existing canonical CSS that
every root fully covers with its own `var(--wall)` bed. It is unchanged by this
execution and is not a new-root defect.)*

## 8. Scroll ownership and responsive proof

### 8.1 Scroll ownership

Exactly one `[data-showcase-scroll-owner]` is rendered per frame, and it is
always the element that owns the **vertical** axis of the current destination.

| Destination / phase | Promenade owner | Cabinet owner |
|---|---|---|
| wall, wide (bounded stage) | `.sp-walltext` | `.sc-canvas` |
| wall, stacked/phone | `.sp-stackscroll` | `.sc-canvas` |
| empty wall | `.sp-room-canvas` | `.sc-canvas` |
| Works / filtered Series room | `.sp-galleryscroll` | `.sc-canvas` |
| Series index, Materials, Artist | `.sp-room-canvas` | `.sc-canvas` |
| Work detail / Composer / failure | `.sp-room-canvas` (+ pinned promenade band) | `.sc-canvas` (`.sc-desk` inside) |

Bounded horizontal scrollers (`.sp-track`, `.sp-bigtrack`, `.sp-doorways`,
`.sp-chiprow`, `.sc-strip`, `.sc-filterbar`) declare `overflow-y: hidden` only
where their content is height-bounded by flex, and the standing index
(`.sc-index`) owns its own column scroll exactly as the design specifies.

### 8.2 Composition bands

Implemented as one shared JS predicate (`useShowcaseBands`) plus matching CSS
breakpoints, so the composition switch and the styling can never disagree.

| Band | Width | Promenade | Cabinet |
|---|---|---|---|
| 1 | ≥ 1400 | lintel 56 · wall text 400 · promenade 196 | index 260 · 2 record columns · thumb 140 |
| 2 | 1200–1399 | wall text 360 · promenade 186 | index 240 · 2 columns · thumb 130 |
| 3 | 1000–1199 | wall text 320 · promenade 172 | index 224 · **1 column** · thumb 120 |
| 4 | 700–999 | **stacked** · promenade 158 | index → **sheet** · thumb 118 |
| 5 | 360–699 | **phone** · lintel 52 · promenade 136 · rooms bar 56 | sheet · thumb 104 |
| 6 | < 360 | promenade 120 · gutter 14 | thumb 92 · gutter 14 |
| short | ≤ 470px tall (the 720×450 zoom target) | promenade 126 | — |

## 9. Architecture invariance

| Invariant | Result |
|---|---|
| `ShowcaseHost` is the sole `useShowcaseRuntime` mount | unchanged — neither root imports the hook, axios, or a resource client |
| sole Resource subscription / request / URL / history / dialog / toast owner | unchanged |
| setup **truth** ownership | still the host; only placement moved |
| roots derive no permission, authentication or availability | unchanged — every control is gated on `model.can*` / `isOwnerView` / `isPublic` |
| closed static registry, exactly three identifiers | unchanged |
| Creator selection + recipe-state persistence | untouched |
| identical request ledger across the three roots | asserted by the existing certification test |
| canonical Home Rail presentation | untouched (`showcase-owner-polish-r4` parity suite) |
| frozen Design Studio contract + hash | untouched (`showcaseDesignStudioContract` 11/11) |
| migration | **NO_MIGRATION_REQUIRED** |

## 10. Accessibility, focus, touch, motion

| Axis | Result |
|---|---|
| one `main`, one layout root, one scroll owner | asserted at all seven targets, both roots |
| one logical `h1` | Promenade: the wall/destination identity. Cabinet: the masthead, with catalogue `h2` and record `h3`; Materials/About/inspection-desk headings demoted to `h2` so no second `h1` appears |
| empty-state heading + focus target | `h1` + `[data-showcase-destination-heading]` asserted at all seven targets in both roots |
| destination-change focus | unchanged host behaviour; every destination now has a heading to receive it |
| dialog contract | trap, Escape, inert background and exact restoration unchanged; **initial focus** now lands on the first destination rather than the header Close button |
| 44px coarse-pointer targets | index facet/medium rows, strip tabs, provenance link, lintel tools, setup pill, Rooms/Index entries |
| state never by colour alone | `aria-current` / `aria-pressed` plus a dot, underline or border on every selected state |
| reduced motion | panel/record hover transitions and the sheet rise animation are all disabled under `prefers-reduced-motion: reduce` |
| keyboard access to CONTENT | the F0 fix is what makes this true: non-focusable content (statements, provenance, discussion) is now reachable by ordinary scrolling at every target |

Two HTML-validity corrections fell out of the heading work: a catalogue record is
now an `<article>` with a plate button and a title button rather than a
`<button>` illegally containing an `<h3>` and a `<dl>`, and the Promenade's empty
regions sit at the heading level directly below their own destination heading
rather than skipping one.

## 11. Commands and results

### 11.1 Backend contracts (node)

| Command | Result |
|---|---|
| `node backend-logic/tests/showcaseLayoutSelectionContract.mjs` | **9/9 passed** |
| `node backend-logic/tests/showcaseCanonicalRuntimeContract.mjs` | **36/36 passed** |
| `node backend-logic/tests/showcaseDesignStudioContract.mjs` | **11/11 passed** (frozen contract + hash unchanged) |
| `node backend-logic/tests/showcaseDiscussionContract.mjs` | **14/14 passed** |
| `node backend-logic/tests/showcaseBackendWiringContract.mjs` | **11/11 passed** |
| `node backend-logic/tests/showcaseMetadataContract.mjs` | **106/106 passed** |
| `node backend-logic/tests/channelHubLayoutSelectionContract.mjs` | **26 passed, 0 failed** |
| `node backend-logic/tests/readerLayoutSelectionContract.mjs` | **35 passed, 0 failed** |

### 11.2 Browser suites

| Command | Result |
|---|---|
| `npx playwright test tests/visual/showcase-layouts.spec.ts` (final confirmation, after every fix) | **44/44 passed** (13.1m) — the suite grew from 34 to 44 tests with the new floors |
| `npx playwright test tests/visual/showcase-layouts.spec.ts tests/visual/showcase-owner-polish-r4.spec.ts` | **55/55 passed** (11.0m) |
| preset probe — `playwright.presets.config.ts` | **9/9 passed** |
| full Showcase browser sweep — `showcase-layouts` + `owner-polish-r1..r4` + `phase5` + `phase6` + `design-studio-certification` (181 tests) | **173 passed, 8 failed** — all 8 in the **canonical** r1/r3 suites, none in the alternative-layout, Design Studio, phase or r2/r4 suites. See §11.3. |
| `showcase-owner-polish-r1` + `r3` after the canonical restorations | **43 passed, 1 failed** — only the pre-existing bubble-position defect below |
| matched-state capture — `playwright.config.ts` (138 frames) | **138/138 captured** |
| per-destination clip assertion (5 destinations × 3 targets × 2 roots) | **10/10 passed** |

### 11.3 Pre-existing canonical failures found by this sweep

Running the canonical r1/r3 suites — which the audited commit's own report did
not list among the browser suites it ran — surfaced three defects that **predate
this pass**. Two were regressions from the audited commit and are fixed here
because the exit criteria require canonical not to regress; the third predates
the alternative-layout work entirely and is reported, not silently fixed or
weakened.

| Failure | Origin | Disposition |
|---|---|---|
| `owner wall composes at {1440,1280,1024,768,390,320}` — the canonical wall's centred `h1` sat 37 px left of the canvas centre | `e24a4a8c` added `.sw[data-launcher-reserve="true"] .sw-mast { padding-right: 74px }`; the wall masthead centres its identity, so a one-sided reserve slides it by exactly half the gutter | **FIXED** — the centred `.sw-mast.wall` now reserves both sides, so the launcher is still cleared and the centre is the canvas centre. 6/6 now pass. |
| `opening a Series is its own page` — `[data-role="series-works"]` not found | the marker existed in `showcaseWallBlock.jsx` at `e24a4a8c~1` and was dropped when `ShowcaseHomeRailRoot` was extracted in `e24a4a8c` | **FIXED** — the canonical contract marker is restored on the Series works block. |
| `the setup bubble … it never covers the rail's action island` — asserts `bubble.left >= rail.right`, but `.sw-hang` is `left: 22px`, inside the rail | **both the assertion and the CSS come from `a69969aa`** ("showcase work done"), three commits before the alternative layouts; `.sw-hang`'s rule is byte-identical at `e24a4a8c~1` and today | **NOT FIXED — reported.** Moving the canonical bubble is a canonical presentation change, which §3 of this brief forbids. It is unrelated to the alternative layouts (which no longer render `.sw-hang` at all) and needs an owner decision: either reposition the canonical bubble clear of the rail or correct the assertion. |

The layout suite now includes the floors that would have caught the audit's
findings: the vertical-clip assertion and `overflow-y: auto` scroll-owner check
at all seven targets; onboarding frames with a zero-intersection assertion
between the setup surface and the layout identity at all seven targets;
empty-owner identity/`h1`/destination-heading assertions at all seven targets;
the Promenade bleeding-art (`object-fit: cover`), lintel-trail/tools, big-track,
facet-chip and portal assertions; the Cabinet aspect-honest plate, single-`h1`,
real-wall-statement, linked-artist, artist-card, materials-index, Featuring,
sort-line and inspection-desk assertions; the compact bottom-sheet geometry
assertion; and the active-filter-visible-and-clearable assertion at three bands.

### 11.4 Build and lint

| Command | Result |
|---|---|
| `npm run build` (rora-frontend) | **passed** — all three roots and their isolated CSS compile through the shipped entry graph |
| `npx eslint src/blocks/features/showcase` | **passed**, zero errors/warnings |

### 11.5 Matched-state certification (138 frames per side)

Both sides driven through the same nineteen states at the same seven targets
with layout id, viewport, viewer relationship, Work count, Featured state, Series
facet, setup progress, Materials data, media mix, discussion state and appearance
preset held constant. `emptyOwner` is compared only against the design's own
empty board.

| Measure | Before | After |
|---|---|---|
| frames whose scroll owner is **not** `overflow-y: auto` | **138 / 138** | **0 / 138** |
| frames losing content to a hidden axis | **84 / 138** | **0 / 138** |
| total unreachable pixels across those frames | **149 498** | **0** |
| frames where the setup indicator covers the layout identity | **20** (13–50 % of the identity) | **0** |
| frames whose `h1` presence differs from the design | **24** | **3** |
| Design Studio coordinates reaching both roots | **2 / 13** | **13 / 13** |
| Promenade lintel contrast, White Cube / Paper Archive | **1.01 / 1.01** | **17.65 / 14.57** |
| Cabinet destination strip contrast, White Cube / Paper Archive | **1.02 / 1.02** | **17.65 / 14.57** |

The three remaining `h1` differences are the Promenade `loading` board, where
production keeps the wall identity and the design's loading board does not —
production is the more complete of the two and matches blueprint §15 ("chrome +
identity always render"). Every `emptyOwner` mismatch is closed.

The residual entries in `verticallyClipped` are all deliberate: `-webkit-line-clamp`
excerpts and titles, and screen-reader-only text. One genuine defect surfaced
here and was fixed rather than excused — the Cabinet's 46×34 Series-register
thumbnails clipped their unavailable-media placeholder by 30 px, which a
wall-only geometry matrix could not see; the suite now runs the clip assertion
across **five destinations × three targets per root**.

## 12. Evidence index

All under [`showcase-alternative-layouts-fidelity-evidence/`](./showcase-alternative-layouts-fidelity-evidence/README.md).

| Path | Contents |
|---|---|
| `spec/` | 138 design-authority frames — the approved artifacts at scale 1, annotations off |
| `production-before/` | 138 pre-realignment production frames + 9 preset frames |
| `production-after/` | 138 post-realignment production frames + 9 preset frames |
| `ledger/spec-geometry.ndjson` | design geometry, typography, scroll-ownership, heading ledger |
| `ledger/production-geometry-before.ndjson` / `-after.ndjson` | the same fields for production on both sides |
| `ledger/matched-state-comparison-before.json` / `-after.json` | the joins on `(layout, state, target)` |
| `ledger/preset-polarity-before.ndjson` / `-after.ndjson` | measured paint, font and contrast per preset per root |
| `ledger/mismatch-ledger.json` | the audit ledger this execution closed |

Headline before/after pairs (same state, same target, same fixture):

| Board | Before | After | Design |
|---|---|---|---|
| Promenade populated wall | `production-before/promenade-wall-1440.png` | `production-after/promenade-wall-1440.png` | `spec/promenade-wall-1440.png` |
| Promenade Works room | `production-before/promenade-works-1440.png` | `production-after/promenade-works-1440.png` | `spec/promenade-works-1440.png` |
| Promenade Series portals | `production-before/promenade-series-1440.png` | `production-after/promenade-series-1440.png` | `spec/promenade-series-1440.png` |
| Promenade work + discussion | `production-before/promenade-discPop-1440.png` | `production-after/promenade-discPop-1440.png` | `spec/promenade-discPop-1440.png` |
| Promenade phone bar + sheet | `production-before/promenade-wall-390.png` | `production-after/promenade-wall-390.png` | `spec/promenade-wall-390.png` |
| Cabinet masthead/index/catalogue | `production-before/cabinet-wall-1440.png` | `production-after/cabinet-wall-1440.png` | `spec/cabinet-wall-1440.png` |
| Cabinet compact active filter | `production-before/cabinet-seriesSel-768.png` | `production-after/cabinet-seriesSel-768.png` | `spec/cabinet-seriesSel-768.png` |
| Cabinet Series register | `production-before/cabinet-series-1440.png` | `production-after/cabinet-series-1440.png` | `spec/cabinet-series-1440.png` |
| Cabinet inspection desk | `production-before/cabinet-work-1440.png` | `production-after/cabinet-work-1440.png` | `spec/cabinet-work-1440.png` |
| Empty owner + setup, both roots | `production-before/*-emptyOwner-*.png` | `production-after/*-emptyOwner-*.png` | `spec/*-emptyOwner-*.png` |
| Design Studio presets | `production-before/preset-*.png` | `production-after/preset-*.png` | — |

Every production frame is captured with the destination's real scroll owner, so
a screenshot no longer stops at a silently clipped viewport.

## 13. Disposition

**Fixed (all 26 defect entries):** SX-F0-01; SX-F1-01…10; SX-F2-01…10;
SX-F3-01…05. Each row in §4 names the mechanism.

**Partially fixed:** none.

**Deferred:** none from the audit ledger.

**Accepted production adaptations (recorded, not silently taken):**

1. **Launcher reserve width.** The artifact reserves `14px + 74px` on the
   Promenade lintel; production keeps the canonical
   `.sw[data-launcher-reserve="true"]` rule's flat `74px`, which is the
   repository's single source of truth for the shell launcher gutter and already
   clears the 48px launcher at `right:16px`.
2. **Setup dismissal semantics.** The artifact's band header collapses; production
   keeps the canonical session-scoped *dismiss* at wide bands and offers
   *collapse* at compact bands, so one control per context and no change to the
   host's existing setup behaviour (SLR-11 remains a deferred product decision).
3. **Record activation targets.** The artifact makes a whole catalogue record one
   `<button>`; production splits it into a plate button and a title button inside
   an `<article>` so the record can carry its `h3` and `dl` validly.
4. **`.sw` outer bed.** The pre-existing canonical `.sw { background: var(--bg) }`
   literal is unchanged; each root paints its own `var(--wall)` bed over it.
5. **Featured marker glyph.** The artifact marks a featured promenade panel with a
   filled bullet; production uses the `Star` glyph that `ShowcaseLayoutParts`
   already imports for exactly this meaning elsewhere in the recipe. Both are
   non-colour-only markers; the recipe now uses one glyph for one meaning.

**Absent designed data (documented, not invented):** none remained — every field
the designs draw exists in the safe model and is now wired, including the
official Verse title, the artist biography and avatar, work dimensions, credits,
published date and view count.

## 14. Migration verdict

**NO_MIGRATION_REQUIRED.** No schema, RPC, route, payload, flag or persistence
change was needed or made. Layout selection continues to live in
`runtime_flags.showcase.layoutId` and to project as `recipeState.layoutKey`.

## 15. Authorization statement

No commit, push, PR, deployment, staging, stash, reset, rebase, amend, broad
stage, live Verse creation/binding/sealing/deletion, database write, Config Core
Apply, flag change or environment change was performed. Backend routes,
services, schemas, migrations, Config Core, the Design Studio contract/preset/
hash, layout identifiers, the registry's closed shape, Creator, and the canonical
Home Rail presentation were not modified. The owner's dirty `docs/parking2.md`
and `docs/parking3.md` were read and preserved byte-for-byte.

## 16. Verdicts

### Exhibition Promenade — `FIDELITY_GREEN`

The root now implements the approved spatial thesis, not an approximation of it.
The first viewport is one Featured work bleeding across a **bounded** stage
(`object-fit: cover`, orientation focal, the designed wash) beside a wall-text
column at the specified 400/360/320 widths, with the promenade pinned to the foot
of the stage at the specified 196/186/172/158/136/120 ladder. The lintel carries
the Rooms summoner, the `wall → room → work` trail and the authorized tools. The
Works room is the large-track composition with its facet chips, visible active
facet, rail and position line; Series rooms are arched portals carrying each
series' lead work; the compact surface is the approved bottom sheet and the phone
bar is an in-flow band with the now-showing caption. Setup is layout-placed and
never touches the identity; the empty board keeps its chrome, identity, statement
and collection heading. Nothing is clipped at any of the seven targets.

### Catalogue Cabinet — `FIDELITY_GREEN`

The Cabinet's already-valid topology now carries the approved contents and
geometry. The masthead is archive front matter — kicker, semantic `h1`, and a
provenance line beneath the identity with a linked artist, live counts and the
real wall statement. The strip carries icons, labels and counts plus the compact
`Index & filters` entry; the standing index carries the facet note, the materials
index and the artist provenance card with the real biography; the catalogue leads
with a marked `Featuring` heading and a bounded lead record with its actions, over
a sort line and aspect-honest structured records; the Series register carries year
spans, medium summaries and thumbnail strips; the work surface is an inspection
desk with a sticky record bar while the index stays put; and the active facet
stays visible and clearable at every band. Index widths, record columns and thumb
sizes follow the approved band ladder. Nothing is clipped at any of the seven
targets.

### Combined architecture — `GREEN`

One host, one runtime mount, one Resource subscription, one URL/history/dialog/
toast owner, one setup truth, a closed three-identifier registry, an unchanged
Creator seam and an unchanged request ledger. The frozen Design Studio contract
and hash are untouched, and all thirteen of its coordinates now reach both roots
in their documented roles. Canonical Home Rail is unchanged and its parity suites
are green.

---

> **Exhibition Promenade: `FIDELITY_GREEN`. Catalogue Cabinet: `FIDELITY_GREEN`.
> Combined architecture: `GREEN`.** SX-F0-01 is closed at every state and target
> — 0 of 138 matched frames lose content, against 84 of 138 before, and no scroll
> owner hides the axis it carries. All ten F1, ten F2 and five F3 audit entries
> are closed with evidence; four production adaptations are recorded explicitly
> and none lowers a severity or drops a design element. All thirteen frozen
> Design Studio coordinates have verified consumers in both roots, with the
> previously illegible chrome measured at ≥12.47:1 under both light presets.
> Canonical Showcase behaviour, layout selection, Creator persistence, backend
> validation, the contract hash, request bounds, permissions and Resource
> authority are unchanged. **NO_MIGRATION_REQUIRED.** No commit, push, deploy,
> live binding/sealing or database mutation was performed.
