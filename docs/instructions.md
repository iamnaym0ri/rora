# Reader recipe — two alternative layouts

**Design key** `reader_alternative_layouts_design_v1` · **Recipe** `editorial_journal.reader/1`
**Artifacts** this blueprint · `Reader Layout A - Reading Room.html` · `Reader Layout B - Broadsheet.html`
(both also written as `… (standalone).html` single-file builds)
**Phase** design blueprint only. No production code, backend, contract, Creator or Design Studio change.

---

## 1. Source and authority statement

Designed against current executable source at `iamnaym0ri/rora@main` (`rora-frontend/src`), not prose:

| Read | Used for |
|---|---|
| `src/verse-reader.css` (1,794 lines) | the whole visual system: token layer, mast/nav vocabulary, topic rail, work row, featured card, curator card, stats, noteboard, setup panel, reading view, Paper mode, Focus, discussion, composer, dialog, responsive rules at 1024/900/680/380 and the coarse-pointer floor |
| `blocks/features/reader/readerPresentationTokens.js` | the `--rdz-*` emit allowlist and the "unbound ⇒ change nothing" rule |
| `blocks/features/reader/readerWork.js` | normalized work shape, topic facets, sorting, reading minutes |
| `designStudio/core/recipes/reader/readerPresetCatalog.mjs` + `…V2.mjs` | canonical base, the six frozen presets, the eighth surface, coordinate accounting |
| `designStudio/core/recipes/reader/readerTokenProjection.mjs` + `…V2.mjs` | polarity, derived chrome/curator/rail ladders, delta-only emission, paint serialization |
| supplied deep-recon report + blocker-closure verdict | measured canonical geometry, request/timer ledger, state machine, R-11 defect, Channel Hub selection precedent |
| supplied canonical captures (13) | current owner/member archive, setup, composer, curator, saved, references, work, profile dialog, phone frames |

Both HTML specs **port** the real projection (colour maths, six presets, derived ladders, delta-only emission) so an appearance change in the spec repaints exactly what production would repaint. Nothing invented: 8 surfaces, 12 coordinates, `sha256:bee5d89a…`, schema `1.3.0` / capability `1.1.0`.

**No contradiction with the brief was found.** Two notes for the implementation pass: (a) the recon's fail-closed unknown-layout precedent (`channelHub/layoutSelection.js`) is the behaviour these designs assume — absent ⇒ canonical, unknown-stored ⇒ typed unavailable, never silent repair; (b) the token-projection header comment still says "eleven-coordinate map" while the successor emits twelve — documentation only.

## 2. Canonical Reader summary — what stays exactly as it is

Canonical ("Ink Archive") remains the **third** option and the default for existing Verses. Unchanged by both alternatives:

* one compiled `readerArchive` feature in a `one_region` full-bleed shell; the Verse shell keeps the single `SelfVerseCommandLauncher` (fixed 48px puck, `right:16px`, z 220; 44px/`right:12px` on phones). Both roots only **reserve** its gutter — 72–76px trailing padding on their chrome, 66–68px on phones.
* exactly one `useReaderRuntime` mount above layout resolution; one request coordinator, one 25s presence heartbeat, one 30s supplementary refresh, one Verse-keyed draft `Map`, one abort/generation model.
* four separate identities: official Verse title · archive display name + description · curator subaccount · ordinary member profile.
* authority: entry requires active membership + active Verse subaccount; owner is only `verse.owner_user_id`; **no public visitor state**; visibility/lifecycle/denied-is-missing/rate limits unchanged; Resource access only through Resource Core grants; discussion enablement is a fixed publication choice.
* URL truth: `section` ∈ {archive, saved, references, curator, archived}, `topic`, `work`; semantic history seal, reload, back/forward, dirty-draft guard, exact return from an open Work. Paper/Ink, Focus, dialogs and discussion composition stay local.
* the frozen appearance envelope and its six presets.
* the reading primitive: one semantic body, measured page stride, Ink/Paper, Focus modal, attached files/references, bounded discussion (roots 10/20, replies ≤100), 12 MB files, 250,000-character body, ≤50 references.

Canonical geometry that the alternatives are free to reinterpret (and do): the three-track 104px mast → two-row mast at 900; the 95% page canvas; identity → setup → curator/notes (7fr/3fr) → Featured → Works order; the 44px horizontal topic rail under the Works heading; the 880/680px reading sheet; destinations as top pills.

---

## 3. The two alternatives

### A — **Reading Room** · proposed `reader.layout.reading_room.v1`

**Thesis.** Orientation before consumption. A **standing editorial index** owns the left edge at every desktop band: official Verse identity at its head, the sanctioned rooms as ruled index entries with folio numerals and counts, then the *whole* topic vocabulary as permanent orientation, then the curator as a footer entry. The canvas is a **reading-room spread**: the archive's own identity, Featured and the Works catalogue in the main column, with the curator dossier, the noteboard and the reference shelf standing **beside** them as persistent context.

**Benefit.** A reader always knows whose archive this is, how it is filed, and where to continue — a promoted work can never hide the catalogue, and a topic switch is one click from anywhere, including from inside a work.

**Audience.** Archives with breadth: many topics, a real reference apparatus, a curator whose voice is part of the value.

### B — **Broadsheet** · proposed `reader.layout.broadsheet.v1`

**Thesis.** The publication leads. The only chrome is a **56px ribbon** (official title · where-you-are · Index · New work · Share). The featured work then opens the archive at full editorial scale — folio margin rail, 44–66px title, standfirst, byline with curator/date/reading time/live presence, and a **Begin reading** path inside the first viewport — with "Also in this edition" and the curator's notes as marginalia beside it. Everything that orients follows in **printed-sheet order**: archive identity strip, the dense three-column catalogue, the curator colophon, the sources. The destination index is **summoned** (right sheet), never standing.

**Benefit.** The archive reads like an edition: the reason to be here is the first thing on screen, and one control begins reading. Browsing is a dense, scannable catalogue rather than a card list.

**Audience.** Publication-shaped archives: a lead essay or paper per cycle, readers who arrive for the current piece and stay for the back catalogue.

## 4. Why they are structurally distinct (blur test)

| Axis | Canonical | A · Reading Room | B · Broadsheet |
|---|---|---|---|
| First-viewport hierarchy | official title mast → archive identity → setup → curator/notes | standing index + archive identity + Featured shelf side-by-side with context | one publication at editorial scale + begin-reading |
| Primary navigation topology | top pill row → two-row at 900 | persistent left index (rooms + topics) → left sheet + bottom dock bar on phones | 56px ribbon + summoned right index sheet at every width |
| Featured ↔ Works | Featured band above a dense index | **parallel shelves** in one spread, catalogue never below a promotion | Featured **is** the stage; Works is a 3-column catalogue below the identity strip |
| Archive ↔ curator | curator/notes band once, above Works | curator dossier + notes **stand** in the context column all the way down | curator is a **colophon** that closes the sheet; notes are marginalia beside the lead |
| Open-Work transition | body replaced under persistent mast | canvas swaps, **the index stays** (desk model): topic/room switching stays live while reading | full-canvas takeover with restrained 180ms rise, ribbon shows the work as crumb, ends in "Next in the archive" |
| Compact information order | every region stacked | identity row (title only) + **bottom dock bar**, index as left sheet, context after Works | ribbon (title + Index) + **lead first**, catalogue, colophon; index as full-height right sheet |
| Scroll owner | `.rd-scroll` | the canvas (`.rd-scroll`); the index column does not scroll, its topic list is a bounded labelled scrollport | the sheet (`.rd-scroll`) |

Screenshots with text blurred read as: a two-plus-one column indexed room (A) versus a single-column broadsheet with one huge block up top and three ruled columns below (B).

## 5. Shared host / runtime topology

```
Verse shell (Verse.jsx)                 official identity · one SelfVerseCommandLauncher
└─ ReaderArchiveHost                    NEW thin host — one useReaderRuntime, design-style
   │                                    resolution, Paper state, global overlays, refs
   ├─ readerLayoutRegistry (static)     absent → canonical · unknown stored → typed unavailable
   └─ exactly ONE resolved root
        ├─ ReaderInkArchiveRoot         canonical geometry, extracted verbatim
        ├─ ReaderReadingRoomRoot        Alternative A
        └─ ReaderBroadsheetRoot         Alternative B
             └─ shared primitives: ReaderView · ReaderComposer · ReaderReferenceShelf ·
                ReaderDialog · work row/featured/topic rail/curator/stats/noteboard/setup ·
                WorksSkeleton · ScopedFailure · ReaderAvatarEditor
```

Every root receives the same grouped model — `{server, semantic, presentation, actions}` plus `{paperMode,setPaperMode}`, resolved design style and focus refs. No root owns transport, cache, polling, drafts, normalization, timers or authority. Layout resolution happens **above** the roots and **below** the runtime, so switching layouts is a creation/reload concern, never a live remount of dirty runtime state.

## 6. Component trees

**Canonical (for reference)** — `.rd` → `renderChrome` → `.rd-scroll` → `main#rd-main` → `renderBody` (composer | ReaderView | fatal | destination) → overlays.

**A · Reading Room**
```
.rd.ra[data-b]                                      token layer + --rdz-* envelope
├─ .rd-skip                                          → #rd-main
├─ .ra-topbar                 (b4–b6 only)           official title (+ b4: Index/New work/Share)
├─ OfflineStrip / BusyStrip    shared state primitives
├─ .ra-shell
│  ├─ aside.ra-index          (b1–b3)                top_mast surface
│  │  ├─ .ra-ihead            official title · New work · Share
│  │  ├─ nav.ra-rooms         section coordinate as ruled entries (folio · label · count)
│  │  ├─ TopicIndex orient=column   topic_rail surface · bounded scrollport
│  │  └─ .ra-ifoot            curator mini → section=curator
│  └─ .ra-canvas.rd-scroll ← SOLE NORMAL SCROLL OWNER
│     └─ main#rd-main.ra-page
│        ├─ view=compose → draft strip + ReaderComposer
│        ├─ view=work    → ReaderView (index still standing)
│        └─ .ra-spread
│           ├─ .ra-main   archive identity band · SetupPanel · Featured shelf · Works index
│           └─ .ra-ctx    NoteBoard · curator dossier (curator_card) · reference rail
├─ nav.ra-dockbar             (b5–b6)                Index · where-you-are · New work/Share
├─ .rd-sheet.ra-sheet         (b4–b6)                the index, as a left ReaderDialog sheet
├─ Overlays (ReaderDialog)    profile · member · discard · note · identity · unavailable
└─ Launcher reserve (shell-owned)
```

**B · Broadsheet**
```
.rd.rb[data-b]
├─ .rd-skip
├─ header.rb-ribbon                                  top_mast surface — the entire chrome
│   official title · crumb (Edition/Reading/Composer) · Back · Index · New work · Share
├─ OfflineStrip / BusyStrip
├─ .rd-scroll ← SOLE NORMAL SCROLL OWNER
│  └─ main#rd-main.rb-page
│     ├─ view=work    → ReaderView + .rb-next continuation
│     ├─ view=compose → draft strip + ReaderComposer
│     └─ section=archive
│        ├─ .rb-stage      featured_work: folio rail · lead · Begin reading · 4-line preview
│        │                 .rb-side: Also in this edition · NoteBoard
│        ├─ .rb-idstrip    archive_identity + counts + Edit identity
│        ├─ SetupPanel     collapsed by default, after the lead
│        ├─ .rb-cat        heading · TopicIndex orient=row (topic_rail) · .rb-cols 3/2/1
│        └─ .rb-colophon   curator_card · Sources (3-up) → reference shelf
├─ .rd-sheet.rb-sheet      summoned index: rooms · topics · publish · sources
├─ Overlays (ReaderDialog)
└─ Launcher reserve
```

## 7. Reuse / placement / new-root classification

| Repository unit | A | B | Note |
|---|---|---|---|
| `useReaderRuntime` + `readerRuntimeModel` + `readerWork` | REUSE_UNCHANGED | REUSE_UNCHANGED | one mount above root selection; never forked |
| `readerPresentationTokens.js` | REUSE_UNCHANGED | REUSE_UNCHANGED | same style envelope applied outside root selection |
| `ReaderView.jsx` | REUSE_UNCHANGED | REUSE_WITH_PLACEMENT_WRAPPER | B wraps it in the takeover canvas and appends a continuation strip; paging/Focus/presence/discussion logic untouched |
| `ReaderComposer.jsx` | REUSE_WITH_PLACEMENT_WRAPPER | REUSE_WITH_PLACEMENT_WRAPPER | placement only (canvas swap); fields, validation, fixed discussion choice, upload retry unchanged |
| `ReaderReferenceShelf.jsx` | REUSE_WITH_PLACEMENT_WRAPPER | REUSE_WITH_PLACEMENT_WRAPPER | A: rail preview in context column + full shelf room. B: 3-up Sources + full shelf room + rail inside the index sheet |
| `ReaderDialog.jsx` | REUSE_UNCHANGED | REUSE_UNCHANGED | mandatory for every overlay **and** for both index sheets |
| work index row / actions | REUSE_WITH_PLACEMENT_WRAPPER | REUSE_WITH_PLACEMENT_WRAPPER | same normalized work + same action meanings; A single column, B column-ruled |
| Featured | REUSE_WITH_PLACEMENT_WRAPPER | LAYOUT_ROOT_NEW (geometry) | B's stage is new geometry; semantics and protected DS status unchanged |
| topic rail | REUSE_WITH_PLACEMENT_WRAPPER | REUSE_UNCHANGED | one primitive, two orientations (`orient=row|column`); every topic reachable + keyboard operable in both |
| curator summary + stats | REUSE_WITH_PLACEMENT_WRAPPER | REUSE_WITH_PLACEMENT_WRAPPER | A context column / B colophon; content, actions and ownership fixed |
| noteboard | REUSE_WITH_PLACEMENT_WRAPPER | REUSE_WITH_PLACEMENT_WRAPPER | all seven notes exposed; hand faces unchanged |
| setup tasks | REUSE_WITH_PLACEMENT_WRAPPER | REUSE_WITH_PLACEMENT_WRAPPER | same six derived tasks; B collapses by default so it cannot delay the lead |
| skeleton / scoped failure / avatar editor | REUSE_UNCHANGED | REUSE_UNCHANGED | never redrawn |
| `verse-reader.css` | split: shared primitives/tokens + `reader-layout-reading-room.css` | + `reader-layout-broadsheet.css` | canonical-only geometry stays in the canonical root's sheet |
| canonical `ReaderArchiveBlock` placement | CANONICAL_ONLY | CANONICAL_ONLY | extract as the canonical root; not a primitive to copy |
| `VerseReaderBlock` (compat) | forbidden | forbidden | never a Reader layout root; its raw `.rd-note-scrim` is out of bounds |

## 8. Exact geometry (7 certified targets)

**A · Reading Room** (bands: ≥1360 · ≥1180 · ≥980 · ≥700 · ≥380 · <380)

| Target | Composition |
|---|---|
| 1440 | index **300** (head 20/20/17, official ramp `clamp(30px, 3.1vw, 44px)`, wrapping masthead) · canvas 34px gutters · spread `1fr + 340` gap 34 · Featured 2-up · Works single list |
| 1280 | index **276** · spread `1fr + 306` gap 28 · Featured 1-up (previews retained) |
| 1024 | index **238** (title ×0.84) · canvas single column · context becomes a 2-up band after Works · coarse floors on |
| 768 | index → **left sheet**; identity row 56 with Index / New work / Share; single column; context band 2-up |
| 390 | identity row carries **only** the official title (68px launcher reserve); bottom **dock bar** = Index · where-you-are · New/Share; context stacks after Works; setup collapsed to header + next step |
| 320 | same model, ramp 20px, title may wrap to 2 lines, page gutters 12px |
| 200% (640) | resolves to the phone model — one main, sole scroller, no horizontal document scroll |

**B · Broadsheet** (bands: ≥1400 · ≥1200 · ≥1000 · ≥700 · ≥360 · <360)

| Target | Composition |
|---|---|
| 1440 | ribbon 56 (`clamp(22px,1.9vw,30px)` title, 76px reserve) · stage `74 + 1fr + 304` · lead title `clamp(30px,4.6vw,66px)` · 4-line preview · identity strip · catalogue **3 columns** (26px rules) · colophon · sources 3-up |
| 1280 | folio rail drops; stage `1fr + 288`; catalogue 3 columns |
| 1024 | stage single column; side band 2-up (Also / Notes); catalogue **2 columns**; sources 2-up |
| 768 | same as 1024 with 22px gutters; ribbon keeps Index + New work |
| 390 | ribbon 52 = title + Back/Index only; lead stacked, actions full-width, preview retained; catalogue **1 column**; colophon stacked; index = full-height right sheet |
| 320 | ribbon becomes **two rows** (title row, then control row, wrapped, intrinsic widths) — no shrink-clipping; lead 30px |
| 200% (640) | phone model with 1-column catalogue; one main, sole scroller, no horizontal document scroll |

Reading geometry (both, from the shared primitive): sheet ≤880px, measure 68ch, column gap 54px (30px on phones), body 18.5px/1.78 (17px/1.72 phone), Focus body `clamp(560px,84vh,1200px)`, Paper re-declares the whole token layer.

## 9. Navigation and URL/history model

| Coordinate | A | B |
|---|---|---|
| `section` | ruled index entries in the standing column (desktop) / index sheet + dock bar (compact); `aria-current="page"` | rows in the summoned index sheet; the ribbon crumb states the current room |
| `topic` | permanent vertical index; horizontal rail also rendered above Works on compact bands | horizontal rail in the catalogue header; vertical list in the index sheet |
| `work` | canvas swaps, index persists; Back to archive returns to the exact section+topic and restores focus to the invoking title | full canvas takeover; ribbon Back + in-view Back to archive; "Next in the archive" moves the `work` coordinate, not history depth |
| topic change while a work is open | closes the work using existing semantics, keeps the topic | same |
| dirty draft | any room/topic/work/back transition raises the discard `alertdialog`; Escape keeps the draft | same |
| Back-seal | outer Verse seal untouched; both roots only read/write the same semantic coordinates | same |
| index sheet | local state only — never a URL coordinate; Escape closes it and returns focus to the Index control | same |

## 10. Destination compositions

| Destination | A | B |
|---|---|---|
| Archive | spread: identity band → setup → Featured shelf → Works; context column standing | lead stage → identity strip → setup → catalogue → colophon → sources |
| Saved | canvas room reusing the Works index primitive, own empty copy | sub-page reusing the catalogue (columns) |
| References | full `ReaderReferenceShelf` room; rail preview always visible in context | Sources 3-up on the archive sheet + full shelf room + rail in the index sheet |
| Curator | full curator page (148px portrait, bio, favourites, stats, both archive actions) | same primitive, entered from the colophon or the index sheet |
| Archived (owner) | index room with Restore actions, read-only reading | same |
| Profile | `ReaderDialog` — own editor (managed avatar only) or other-member view with bounded saved works | same |
| Composer | canvas swap, 680px column, index standing, draft strip | canvas swap, 680px column, draft strip, ribbon crumb "Composer" |
| Work | canvas swap beside the index | full takeover + continuation strip |
| Focus | fixed modal over everything incl. the index column; siblings inert; exit restores trigger | identical primitive; visually the ribbon is also demoted, so ordinary open Work and Focus stay clearly different states |
| Discussion | inside the reading primitive; `discussionBackground` surface; roots + two-level replies + server paging + moderation by descriptor | same |

## 11. State and content-extreme matrix (all rendered in both specs)

| Family | States | Placement |
|---|---|---|
| Authority | owner · active member · permission denied/unavailable (no visitor) | chrome + action sets; denial via alertdialog with coordinate removal |
| Dependency | initial loading · refreshing over content · stale/offline · scoped Works failure · scoped References failure · fatal runtime failure · retry | A: skeleton/failure inside the Works region, context regions independent. B: stage-scoped failure while identity strip/colophon/sources survive |
| Content | empty archive · featured absent/1/2 · 12 topics · dense catalogue · long identity · 7 notes · long reference titles | A: empty keeps context + owner next action. B: empty replaces the stage with the empty state, catalogue heading retained |
| Work | short (1 page) · 3 pages · book length (9) · hostile unbroken token · archived read-only · attached file + references · presence | one measured body in both; hostile token wraps inside the measure, document width never grows |
| Reading modes | Ink · Paper · Focus | shared primitive, all three in both roots |
| Discussion | enabled empty · roots+replies · reply paging · index-row preview · disabled/archived absence | absence means the surface does not exist |
| Composer | create · edit · dirty draft dialog · upload pending · upload failure + retry · offline | Resource-first save, retained upload id, fixed discussion choice |
| Overlays | own profile · member profile · identity/curator editor · text note · discard · unavailable | all through `ReaderDialog`; both index sheets use the same contract |

## 12. Accessibility, keyboard, touch, focus, motion

* one `<main id="rd-main">` per normal state in both roots; skip link to it; landmark set: `header`/`aside`+`nav`/`main`/dialog.
* one modal focus owner at a time: Focus, dialogs and both index sheets inert their siblings, trap Tab/Shift+Tab, close on safe Escape/backdrop, and restore the exact trigger (fallback: main).
* every destination, topic, work action, page control and reading mode is keyboard reachable; selection is text+shape (`aria-pressed`/`aria-current` + filled bed + check glyph or a 2px folio marker), never colour alone.
* coarse-pointer floor ≥44px on every control at ≤1024 (the spec applies the same rule set as `verse-reader.css`'s coarse block, extended to the new index entries and dock buttons).
* authored focus ring `#efdcae` + 4px halo; `outline-offset:-2px` inside clipping beds (stats, noteboard, rails, index column, ribbon); `scroll-padding-block:12px` on the scroll owner so a focused control's ring is never cut at the port edge.
* one normal scroll owner per state; the only additional scrollports are deliberate, labelled and bounded (A's topic list, the horizontal topic rail, sheet bodies) — no nested uncontrolled scrolling.
* motion: hover/press ≤140ms, page turn 280ms, B's stage→reading rise 180ms, sheet slide 200ms; nothing ornamental, nothing continuous. Under `prefers-reduced-motion` (and the spec's REDUCED MOTION switch) all of it becomes immediate — skeleton shimmer, spinner, page settle and the rise are removed, not shortened.
* 200% zoom = the 640 CSS-px reflow; both roots resolve to their phone composition with no horizontal document scroll.

## 13. Design Studio mapping — the same 8 surfaces / 12 coordinates

| Surface · coordinate | A · Reading Room | B · Broadsheet |
|---|---|---|
| `reader_shell.readerBackground` | canvas + index bed derive from it | sheet + stage bed |
| `reader_shell.interfaceFontFamily` | index entries, chips, meta, state copy | ribbon, catalogue meta, state copy |
| `top_mast.mastBackground` | **index column head** (and the compact identity row / dock bar) | **the 56px ribbon** |
| `top_mast.verseTitleColor` | official title in the index head / identity row | official title in the ribbon |
| `archive_identity.displayNameFontFamily / Color / Scale` | canvas identity band, `≤` official title by construction (same ramp × scale) | identity strip below the lead, same construction |
| `topic_rail.railBackground` | the standing vertical topic index (and the compact horizontal rail) | the catalogue's horizontal rail (and the sheet's vertical list) |
| `curator_card.cardBackground` (solid / two-stop) | context-column dossier + curator room | colophon band + curator room |
| `curator_card.curatorNameFontFamily` | dossier name | colophon name |
| `works.workTitleFontFamily` | work index titles + Featured titles | catalogue titles + **the lead title** |
| `discussion.discussionBackground` | discussion surface inside the reading primitive | same |
| `featured_work` (previewable, no coordinate) | Featured shelf cards | the lead stage |

Derived roles (text ladder, hairlines, panel beds, curator button/avatar beds, rail chip roles, discussion ink) stay recipe-fixed and are recomputed from the approved background exactly as `deriveReaderChrome/Curator/TopicRail` do — delta-only, so a bound-clean archive is visually identical to an unbound one. No layout property, spacing, width, position, breakpoint or visibility toggle is added, and layout selection is **not** a Studio control.

## 14. Preset / custom compatibility notes

Both specs ship all six frozen presets plus a representative in-bounds custom set (`montserrat` interface, `newsreader` identity/works, scale 0.72, two-stop curator paint, moved discussion bed) — switchable in the inspector.

* *Ivory Dossier* / *High Legibility* (light polarity): A's index column and B's ribbon become paper planes; the derived ink ladder flips, hairlines become `rgba(24,22,18,…)`, the rail's selected bed inverts and its ink is repaired against it. Both compositions keep hierarchy because identity size is a **ratio of one ramp**, not a second clamp.
* *Scholarly Slate* / *Ember Study*: two-stop curator paint proves A's context dossier and B's wide colophon both survive a gradient — contrast is judged across the whole field, and the card's own button beds/borders are derived, so Share/Edit never dissolve.
* *Independent Press*: an expressive identity face (`deliusSwashCaps`) at the archive name with `archivo` for scanning — B's lead title takes the **works** face, so the identity voice and the scanning voice stay separate in both roots.
* *Field Notes*: the rail is the most distinct plane — A shows why (the standing index becomes the filing instrument); B keeps it a horizontal band, so the same value reads differently without breaking either.

## 15. Error, empty, offline, loading, stale, permission, dirty draft

Identity and chrome resolve first in both roots; a region never claims to be empty while loading. Refresh over known content leaves it readable (a scoped `refreshing` marker on the region only). Scoped failures stay attached to their region with a local retry; a fatal runtime failure keeps the shell and states that authority was unreachable without fabricating content or revealing denied existence. Offline shows one singular status strip, disables mutations, keeps drafts. Permission denial is one unavailable result plus coordinate removal. A dirty draft blocks room/topic/work/back transitions through the shared `alertdialog`, and Escape protects it.

## 16. Canonical R-11 avoidance — and the canonical correction note

The compact defect (390/320 title/action rectangles overlapping by 47px; 5–6 mast labels overflowing their own flex-shrunk pills) is avoided **structurally**, not by tuning:

* **A** — on both phone bands the identity row carries the official title and nothing else (68px launcher reserve), so there is no rectangle to collide with; all controls move to a bottom dock bar whose buttons are `flex:none` (intrinsic width, never shrunk) with one ellipsising *status* label between them.
* **B** — the ribbon holds at most title + Back + Index on phones with `flex:none` controls; at <360 it wraps into two rows (title row, then a wrapped control row) rather than compressing.
* Both — no control label may shrink: every action is `flex:none` or wraps; ellipsis is allowed only on non-control metadata; ≥44px coarse targets; `outline-offset:-2px` in clipping beds; launcher clearance at every band. Verified in-spec: at 320/390/640 the root and the scroll owner report `scrollWidth == clientWidth` and no element with `overflow:visible` exceeds its box.

**Recommended canonical parity correction (not applied here):** recompose `.rd-chrome` at ≤680 into a title row plus a separate control row (or move the actions into the nav scroller), give every `.rd-nav button` intrinsic room inside the horizontal scroller, and add two assertions to `reader-responsive-a11y.spec.ts` — title/action rectangle non-overlap, and per-control `scrollWidth <= clientWidth` at 390/320. Close it deliberately in the implementation pass, not inside the layout work.

## 17. Implementation-pressure map (later Opus pass)

1. **Host extraction with zero canonical diff** — lift `useReaderRuntime`, design-style resolution, Paper state, overlays and refs above a static registry; move canonical placement into `ReaderInkArchiveRoot` unchanged (`readerArchiveBlock.jsx:151-185,231-827`).
2. **Stable root contract** — grouped `{server, semantic, presentation, actions}`; no parallel action bus, DOM events or per-root normalization.
3. **CSS isolation** — split `verse-reader.css` into shared tokens/primitives (+ Focus/Dialog/a11y) and three layout sheets; alternative selectors must not reach canonical output. Note the vw-clamp ramps: they stay CSS in production (the specs only re-evaluate them per frame because a spec frame is not a viewport).
4. **Registry** — one root; absent ⇒ canonical; unknown stored ⇒ typed unavailable surface; lazy loaders are static literals, never a path from stored data.
5. **Creator/server generalization** — recipe-aware catalog + validator; persist `runtime_flags.reader.layoutId` in the existing instance JSONB through the atomic create path; project via generic `recipeState.layoutKey`; Channel Hub behaviour byte-stable; non-Reader recipes omit and reject Reader layout fields.
6. **Proof** — create real Verses under canonical/A/B; verify response → `recipeState.layoutKey` → reload → deep link → one runtime mount → one request/timer ledger → identical 12-token consumption.
7. **Parity** — run every authority/destination/extreme board through all three roots: no layout-specific server call, role inference, raw Resource URL, visibility change or lost draft.
8. **Sequencing** — layout switching only at creation/reload; R-11 canonical correction as its own commit; R-02/R-03 remain separately scheduled.

## 18. Test / evidence matrix

| Check | Targets | Both roots |
|---|---|---|
| document + scroller overflow, launcher clearance | 1440/1280/1024/768/390/320/200% | required |
| per-control label containment (`scrollWidth <= clientWidth`) and title/action non-overlap | 390/320/200% | required (new assertion) |
| one `main`, one scroll owner, landmark + heading order | all 7 | required |
| axe (owner archive, member archive, loading, empty, scoped failure, Ink, Paper, composer, references, curator, archived, dialog, note dialog, index sheet, 200%) | 15 targets | zero serious/critical |
| focus: trap, restore, ring never clipped, inert background (Focus, dialogs, both index sheets) | 1440/768/390 | required |
| coarse floors ≥44px | 1024/768/390/320 | required |
| paging truth: 1/3/9 pages, hostile token, wheel/swipe pass-through at ends | 1440/390 | required |
| appearance: 6 presets + custom × both roots, contrast of derived roles, gradient whole-field | 1440/390 | required |
| history: deep link `section/topic/work`, reload, back/forward, work↔archive return, dirty guard | 1440/390 | required |
| request/timer ledger unchanged (3 initial calls, 25s presence, 30s refresh, batched extras) | — | required |

## 19. Out of scope / forbidden duplication

No production implementation, backend, migration, contract/hash/preset/preview/control/registry/Apply change, no Creator V2 redesign, no live layout switching, no Design Studio layout selector, no new capability, field, route, permission, state or coordinate. Never duplicated: the runtime hook, the request coordinator, presence/refresh timers, the draft store, the paging controller, Focus state, the discussion controller, the Command launcher, the dialog contract. Never used: `VerseReaderBlock` or its raw note scrim. R-02 writer convergence, stale docs/tests and platform chunking stay untouched.

## 20. Creator selection handoff metadata

Layout choice is a **structural creation choice** persisted on the recipe instance (`runtime_flags.reader.layoutId`), projected as `recipeState.layoutKey`. Appearance stays fully editable in Design Studio afterwards; changing layout later is not a Studio action. Recommended selector order beside canonical:

| Order | Layout | Proposed ID | One-line benefit | Three bullets | Desktop / tablet / phone |
|---|---|---|---|---|---|
| 1 | **Ink Archive** (canonical, proposed id from recon — unconfirmed) | `reader.layout.ink_archive.v1` | The published archive as it reads today: masthead, curator, featured, then the works index. | Familiar top navigation · Curator and notes above the index · Proven at every certified frame | Wide masthead / two-row mast / stacked archive |
| 2 | **Reading Room** | `reader.layout.reading_room.v1` | A standing index keeps the whole archive — rooms, topics, curator, sources — beside the reading canvas. | Persistent editorial index and topic list · Featured and Works as parallel shelves · Curator, notes and sources always in view | Index + spread / index + single column / title row + dock bar with a summoned index |
| 3 | **Broadsheet** | `reader.layout.broadsheet.v1` | The current publication leads the page, with the catalogue, curator and sources following like a printed sheet. | One work at full editorial scale with Begin reading · Dense multi-column catalogue · Index summoned, never in the way | 56px ribbon + lead stage + 3 columns / lead + 2 columns / lead first, 1 column |

Selector thumbnails: capture each spec at 1440 in state **A1 · Owner, populated archive** with annotations off (16:9 crop of the frame) — the two HTML artifacts are built to be captured directly. Selector copy must carry the warning: *"Layout is chosen when the Verse is created and changes the structure of the Reader. Colours, faces and the curator card stay editable in Design Studio."* All names above are **proposed**; only repository identities (recipe id, contract hash, coordinate names, component names) are confirmed truth.

---

## Appendix — the spec artifacts

Both HTML files are inspectable design specifications, not mockups: a 7-target frame selector, the eight-preset appearance switcher running the **ported production projection**, a reduced-motion switch, an annotation layer naming surfaces and coordinates, and 36 states across six groups (authority, destinations, work lifecycle, reading, discussion, dependency/system). Shared kernel: `rdl/rdl.css` (token layer + primitive vocabulary transcribed from `verse-reader.css`), `rdl/rdl-tokens.jsx` (projection port + presets), `rdl/rdl-data.jsx` (deterministic archive + state ledger), `rdl/rdl-shared.jsx` (primitives), `rdl/rdl-harness.jsx` (inspector), plus one layout root and one layout stylesheet per alternative.
