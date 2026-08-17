Showcase recipe — two alternative layouts

Blueprint · design key showcase_alternative_layouts_design_v1
Recipe gallery_showcase.showcase_wall/1 · schema 1.3.0 / capability 1.1.0
Frozen appearance contract sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936 · applicability all_frames
Artifacts Showcase Layout A - Exhibition Promenade.html · Showcase Layout B - Catalogue Cabinet.html (+ (standalone) bundles) · this document
Phase design and implementation blueprint only. No production source, contract, Creator, registry, runtime flag or Verse was changed.

1. Source and authority statement

Read at repository HEAD 4b5fd41cbabd3bfeb22efb56bf6bacdb04c17231 (branch main):

Source

Used for

rora-frontend/src/verse-showcase.css (1,048 lines)

the entire token layer, primitive vocabulary, scroll/z ownership, motion, reduced-motion and responsive topology transcribed into swl/swl.css

blocks/features/showcase/ShowcaseWorkPlate.jsx

the plate contract (one activation target, scrim sibling, visibility rule)

blocks/features/showcase/ShowcaseWorkView.jsx

detail composition, action bar, facts that emit nothing when absent, attached-material references

blocks/features/showcase/ShowcaseDiscussion.jsx

thread/reply/draft/notice/paging presentation over the shared comment authority

blocks/features/showcase/ShowcaseMaterialsShelf.jsx

Resource rows, the four type filters, rail preview, empty/locked states

blocks/features/showcase/ShowcaseAbout.jsx

Artist islands, aggregates, links, identity separation

blocks/features/showcase/showcaseWork.js

normalizeWork, sortWorks, buildSeriesFacets, worksForSeries, mediumYearLine, slugifySeries

blocks/features/showcase/showcaseImage.js

the three descriptor kinds and orientation/focal derivation

blocks/features/showcase/showcasePresentationTokens.js

the emit allowlist and the "complete or nothing" rule

designStudio/core/recipes/showcase/showcaseTokenProjection.mjs

ported verbatim: font stacks, contrast gate, accessibleTone, deriveSurface, delta-only aliases

designStudio/core/recipes/showcase/showcasePresetCatalog.mjs

canonical base + all eight frozen presets at their exact values

designStudio/core/recipes/showcase/showcaseShapeContract.mjs

archetype/recipe/version, schema/capability, surface order, hash

supplied deep-recon report + owner screenshots

semantic truth, request/timer ledger, measured seven-target geometry, findings SLR-01…SLR-20

Discrepancies found: none that alter semantic architecture or the appearance envelope. Two recon statements were re-verified against source and are carried forward as written: the frozen contract's series structure is declarative grouping only (runtime has a Work facet — SLR-13), and the canonical Wall is a two-row horizontal reel rather than "two per row" (SLR-12). Authority order used: owner commission → executable source at HEAD → frozen contract/registry → recon → tests → screenshots.

Every module, endpoint, field, token and control name below is repository truth. Anything not yet in the repository is marked proposed.

2. Canonical Showcase, and what does not change

Canonical reads as standing Home Rail (clamp(240px,18.5vw,320px)) + centred full-canvas Featured stage + two-row horizontal Works/Series reels + bottom caption bar, compacting to a 76px icon rail at ≤980px and five bottom tabs below 600px.

Unchanged by both alternatives:

one gallery_showcase.showcase_wall/1 recipe, one useShowcaseRuntime instance, one runtime model;

URL coordinates sw=wall|works|series|materials|about, series=<slug>, work=<int>; Wall canonicalised to omission; legacy section=sets, set, focusPostId read once and canonicalised away; __showcaseSemanticV1 history entries;

viewer visibility, owner-only publication, shared comment authority, the single 404 posture, rate limits, idempotency, CAS, zero-or-one Featured;

normalized Work / Series-facet / Resource / Artist / Comment shapes; Resource-owned images and grants; view recording; share semantics; server-derived setup truth;

all 15 Design Studio surfaces, the same 13 mutable coordinates, the eight presets, token projection, binding policy and Apply→reload;

exactly one shell-owned Command launcher, and a reachable exit/control plane;

one main semantic region, clear scroll ownership, focus containment/restoration, reduced motion, reflow at 200%, and a 44×44 coarse-pointer floor.

Absent capabilities stay absent: no Series CRUD, no archive/restore/delete, no save/bookmark, no delegated curator, no Showcase-local comment moderation, no member-profile overlay, no invented stale/offline authority.

3. The two alternatives

Alternative A — Exhibition Promenade

Proposed id showcase.layout.promenade.v1 · user-facing "Exhibition Promenade"

Thesis. The art is the first spatial anchor and the route through the body of work is a walk, not a dashboard. A 56px lintel is the only standing chrome; navigation is a summoned labelled Rooms sheet. One resolved Featured work bleeds across the stage beside its wall text (official name, wall name, statement, curatorial signature, plaque, actions). Along the foot of the stage runs the promenade: a bounded horizontal strip of aspect-honest panels hung from a picture rail — a portrait piece is narrow and tall, a landscape piece wide, nothing is cropped into a common rectangle. Opening a work replaces the stage in place and keeps the promenade as neighbouring context.

Benefit. For an artist whose work must be met before it is indexed: the wall opens like a room, and every other destination is one labelled step away instead of permanently occupying 240px of canvas.

Alternative B — Catalogue Cabinet

Proposed id showcase.layout.cabinet.v1 · user-facing "Catalogue Cabinet"

Thesis. The archive orients first. An archive front-matter masthead carries identity plus a provenance line (artist · works · series · materials · wall statement); a destination strip sits directly beneath it; a standing index column holds series, medium and year facets, a materials index and an artist provenance card. The canvas is a catalogue of records — aspect-honest plate plus structured label/value provenance — led by one bounded lead band for the Featured work. Opening a work turns the canvas into an inspection desk while the index stays exactly where it was.

Benefit. For an artist with a deep, grouped body of work: breadth, provenance and comparison are legible in the first viewport, and filtering never loses your place.

Canonical, offered third

Proposed id showcase.layout.homeRail.v1 — "Home Rail (canonical)". Absent stored value must resolve to it.

4. Blur test — structural distinction

Axis

Canonical

A · Exhibition Promenade

B · Catalogue Cabinet

First-viewport hierarchy

rail + centred Featured stage + reel headings

one bleeding work + wall text column + promenade strip

masthead + provenance + destination strip + index + lead band + records

Primary navigation topology

standing left rail of destination cards

56px lintel + summoned Rooms sheet (modal, focus-trapped)

top destination strip + standing left facet index (sheet below 1024)

Featured / Works relationship

Featured owns the canvas; Works is a separate reel below

Featured is the stage; Works is the same promenade given the whole room

Featured is one marked, bounded lead record; the catalogue is the canvas

Series expression

horizontal playlist rack of stacked covers

doorways → walking into a room (filtered promenade)

a facet table with counts, year span, medium and thumb strip → filters the catalogue

Artist / Materials placement

rail Artist card + About page; Materials a rail destination

curatorial signature beside the stage; Materials a labelled room

provenance card + materials index in the standing column

Work-detail transition

destination swap into a two-column view

stage replacement, neighbours retained beneath

canvas becomes an inspection desk under a sticky record bar; index retained

Compact information order

five bottom tabs; caption hidden

one art promise → scrim plaque → promenade → one labelled Rooms summoner

compressed masthead → scrolling strip → filter bar → generous single records

Scroll ownership

one vertical .sw-scroll + reel horizontal

Wall: no vertical scroll (bounded horizontal promenade); rooms: one vertical canvas

one vertical catalogue canvas; strip/filter bars bounded horizontal

Blurred, A is a wide dark plane with a ribbon of unequal rectangles; B is a masthead, a column and a dense ledger of paired blocks; canonical is a tall left stack with a centred block and two equal rows.

5. Shared host / runtime topology

Verse shell (one_region / full bleed)
  ├─ resolve slug · enter Verse · recipeState · Verse settings
  ├─ resolve Design Studio presentation  → showcasePresentationStyle()
  ├─ resolve recipeState.layoutKey       → showcase layout registry (static imports)
  └─ ShowcaseHost  (PROPOSED thin host, extracted from ShowcaseWallBlock — SLR-01)
       ├─ useShowcaseRuntime({verseId|publicSlug})   ← exactly one
       ├─ URL/history/semantic route state + legacy inbound aliases
       ├─ Work pages · active Work · Series facets · normalized models
       ├─ discussion load/mutation (server canComment/canReply carried — SLR-04)
       ├─ Resource Core list · access grants · rora:resource-changed listener
       ├─ Composer draft + idempotency · setup · toast · dialog state
       ├─ focus-return registry + one scroll-transition contract
       ├─ request generation / AbortController (SLR-06)
       └─ ONE selected root:  HomeRailRoot | PromenadeRoot | CabinetRoot
  └─ SelfVerseCommandLauncher (shell sibling, z=220, exactly one)

The root receives one grouped contract and nothing else:

server        { verse, artist, stats, phase, materialsLoading, materialsError }
semantic      { dest, seriesKey, work, composer, url }
presentation  resolved --swz-* style object + data-design-bound
actions       { canEdit, canFeature, canCompose, canManageMaterials, canShare,
                canDiscuss, showVisibility, showMaterials } + bound action set
uiState       { setup, dialog, toast, upload, stale, denied, sheet, tasks }

No root may call Axios, useShowcaseRuntime, Resource Core, comments, Config Core, profile services or Design Studio. In the HTML specifications the harness plays the host (swl/swl-harness.jsx) and each root is swl/swl-a.jsx / swl/swl-b.jsx — placement only.

6. Component trees

Canonical (HomeRailRoot, extracted from today's ShowcaseWallBlock)

.sw → .sw-body[ .sw-spine[brand · sw-navcard ×5 · sw-island(New work, Share wall)] ,
      .sw-stagecol[ .sw-scroll[ .sw-pad[ mast.wall · sw-feat · reel(Works 2×2) · reel(Series) ] ] , .sw-caption ] ]
      + .sw-hang (setup) + toast + note scrim

A · PromenadeRoot

.sx.sxa
 ├─ .sxa-lintel        Rooms summoner · trail · New work · Share · launcher reserve
 ├─ .sxa-setupband     SetupRegion (server tasks, one instance)
 ├─ Wall: .sxa-body[ .sxa-stage[ .sxa-walltext[ identity · ArtistSignature · FeaturedBody|NoFeatured ] ,
 │                              .sxa-artpane[ art · wash · open ] ] ,
 │                   Promenade(.sxa-prom[ head · .sxa-track[ PromPanel ×n ] ]) ]
 ├─ Works / Series-room: .sxa-galleryscroll[ room head · FacetChips · ActiveFacet ·
 │                        .sxa-bigtrack[ big panel + plaque ×n ] · .sxa-rail · position line ]
 ├─ Series index: .sxa-room-canvas[ .sxa-doorways[ .sxa-door ×n + Ungrouped ] ]
 ├─ Materials / Artist / Composer / WorkDetail: .sxa-room-canvas[ .sxa-pad[ shared primitive ] ]
 ├─ WorkDetail: WorkDetail + Promenade(neighbours, active marked)
 ├─ .sxa-bottom (phone: one labelled Rooms summoner + now-showing)
 ├─ .sxa-sheet (Rooms: destinations + series facets + owner tools)
 └─ Dialog · Toast · Launcher

B · CabinetRoot

.sx.sxb
 ├─ .sxb-mast          kick · identity h1 · provenance line · owner tools · launcher reserve
 ├─ .sxb-strip         destination tabs (aria-current=page) [+ Index & filters below 1024]
 ├─ .sxb-filterbar     compact only: the persisting series coordinate, with clear
 ├─ .sxb-body[ .sxb-index[ series · medium · year · materials index · artist card ] ,
 │             .sxb-canvas[ Wall/Works: cat head · SetupRegion · .sxb-lead · sort line · .sxb-records[ Record ×n ] · Load more
 │                          Series: .sxb-grouprow ×n (facet table)
 │                          Materials / Artist / Composer: shared primitives
 │                          WorkDetail: .sxb-deskbar (sticky) + WorkDetail + Discussion ] ]
 ├─ .sxb-sheet (Index & filters, compact)
 └─ Dialog · Toast · Launcher

7. Reuse / placement classification

Existing unit

Class

A placement

B placement

ShowcaseWallBlock

ALTERNATIVE_ROOT_MAY_RECOMPOSE (monolith to split first)

not copied

not copied

useShowcaseRuntime, showcaseRuntimeModel

RUNTIME_SHARED_UNCHANGED + FORBIDDEN_TO_DUPLICATE

host only

host only

semantic rail destinations

CANONICAL_PLACEMENT_ONLY → extract one nav model (DESTS)

Rooms sheet rows + phone summoner

destination strip tabs + sheet rows

Featured renderer

REUSE_WITH_PLACEMENT_WRAPPER

full-bleed stage + wall-text plaque

bounded lead band with fact grid

ShowcaseWorkPlate

SEMANTIC_PRIMITIVE_REUSABLE

reused as-is in room canvases; promenade adds an aspect-honest wrapper (proposed ShowcasePromenadePanel)

proposed ShowcaseWorkRecord wrapper over the same normalized Work

2×2 reels

CANONICAL_PLACEMENT_ONLY

replaced by promenade geometry, same list/cursor/actions

replaced by record grid, same list/cursor/actions

Series rack/detail

ALTERNATIVE_ROOT_MAY_RECOMPOSE

doorways → filtered room

facet table → filtered catalogue

ShowcaseMaterialsShelf (+ MaterialsRailPreview)

SEMANTIC_PRIMITIVE_REUSABLE

Materials room, 1–2 columns

Materials destination + rail preview in the index column

ShowcaseAbout

REUSE_WITH_PLACEMENT_WRAPPER

Artist room; signature card beside the stage

Artist destination; provenance card in index; provenance line in masthead

ShowcaseWorkView

REUSE_WITH_PLACEMENT_WRAPPER

stage replacement, media-dominant

inspection desk under sticky bar

ShowcaseComposer + Resource picker

RUNTIME_SHARED_UNCHANGED + FORBIDDEN_TO_DUPLICATE

room canvas container

canvas container

ShowcaseDiscussion

SEMANTIC_PRIMITIVE_REUSABLE

below detail

below desk, full canvas width

setup bubble/task rail

REUSE_WITH_PLACEMENT_WRAPPER

integrated band under the lintel (collapses to a bubble)

band above the catalogue head

caption / "now showing"

CANONICAL_PLACEMENT_ONLY

lintel trail + phone now-showing

masthead provenance + desk record line

toast / note scrim

CANONICAL_PLACEMENT_ONLY → proposed ShowcaseDialog

shared dialog

shared dialog

image/work helpers

SEMANTIC_PRIMITIVE_REUSABLE

unchanged

unchanged

loading/empty/failure blocks

REUSE_WITH_PLACEMENT_WRAPPER → extract LoadingRegion/EmptyWall/FatalRegion/ScopedFailure

placed per room

placed per canvas

Command launcher

SHELL_OWNED + FORBIDDEN_TO_DUPLICATE

74px reserve on the lintel

74px reserve on masthead + desk bar

legacy sets/set/focusPostId

LEGACY_COMPATIBILITY_ONLY

never emitted

never emitted

8. Seven-target geometry

A · Exhibition Promenade

Target

Chrome

Stage

Promenade

Notes

1440×900

lintel 56

wall text 400 + bleeding art (gutter 34)

196 (art ≈141 + caption)

identity cap 60px; setup band 10px pad

1280×800

lintel 56

wall text 360 + art

186

identity cap 54

1024×768

lintel 56

wall text 320 + art

172

identity cap 46; canonical still shows a 240px rail here — A does not

768×1024

lintel 56

one vertical canvas: art panel 420 then wall text in flow

158

Rooms sheet full-width overlay; setup collapses to a bounded chip

390×844

lintel 52 + bottom rooms bar 56

one vertical canvas: art panel 388 then wall text, identity 36

136

one labelled summoner; no five-tab bar

320×720

lintel 52 + bottom bar 56

art panel 331 then wall text, gutter 14, identity 32

120

every target ≥44×44; nothing truncated

zoom 200% (720×450)

lintel 56

short-frame art panel 135 then wall text

126

one main, no horizontal document scroll

Work detail: 1.55fr / 0.95fr (1440–1280), 1.35fr / 1fr (1024), single column ≤768; media capped at 52% of frame height (42% when stacked).

B · Catalogue Cabinet

Target

Chrome

Index

Catalogue

Notes

1440×900

masthead (identity ≤54 + provenance) + strip 44

260 standing

lead band 0.9fr/1.1fr + 2 record columns, thumb 140

gutter 32

1280×800

same

240

2 record columns, thumb 130

gutter 28

1024×768

same

224

1 record column, thumb 120

records get full measure

768×1024

masthead + strip 44 + "Index & filters"

sheet (bottom, 88% max)

1 column, thumb 118

active facet stays on a filter bar outside the sheet

390×844

compressed masthead (identity 30) + scrolling strip

sheet

1 generous column, thumb 104

lead band stacks

320×720

as 390, gutter 14

sheet

thumb 92

no truncation; metadata wraps to its own rows

zoom 200% (720×450)

masthead + strip

sheet

1 column, thumb 118

reflow proof

Inspection desk: 1.15fr / 1fr (1440–1280), 1fr / .95fr (1024), single column ≤768; sticky record bar; discussion full canvas width; media capped at 54% frame height (44% compact).

9. Navigation, URL, history, return position, focus

Coordinates are unchanged and remain the only route state. Local panels (Rooms sheet, Index sheet, material filters, setup expansion, toast, dialog, Composer fields) never enter the URL.

Opening a Series sets sw=series&series=<key>; moving to Works keeps the coordinate — both roots keep the active filter visible with a one-tap clear (A: ActiveFacet line; B: sort line + compact filter bar) — SLR-18 made honest without a silent clear.

Public Work share copies the complete canonical URL including ?work= (SLR-05).

Focus contract (one rule, layout-aware): destination change → focus the destination heading (tabIndex=-1); Work open → focus the Work h1; Back/close → requestAnimationFrame then focus the exact invoking [data-work-id] panel/record; Composer open → focus Title; Composer cancel → focus the invoker when one was supplied, else the destination heading; dialog → initial focus inside, Tab trapped, Escape closes, focus returns to [data-mat-id]; browser Back is treated as a destination/Work change and recovers focus the same way (SLR-03).

One modal focus owner at a time: Rooms sheet (A), Index sheet (B) and the material dialog are role="dialog" aria-modal="true"; background is inert only for those.

A promenade/track is a focusable horizontal group (tabIndex=0, role=group); every panel and record is a real <button> with no nested interactive element.

10. Region compositions

Wall. A: identity (official kick + wall h1 + statement) → curatorial signature → Featured plaque with Approach/Share/Edit → bleeding art → promenade with "Every work →". B: masthead front matter → "Featuring" heading + lead band (art, h3, story excerpt, four provenance facts, Open/Share/Edit) → sort line → records.
Works. A: room head + facet chips + active facet + full-height promenade + picture rail + position line. B: catalogue head + records grid + cursor "Load more records" with "24 of n shown".
Series. A: doorway portals (stacked lead art, name, count) + an "Ungrouped" doorway + "Walk every work". B: facet rows (name, count, year span, mediums, 4 thumbs) + ungrouped row; both filter the same list.
Studio Materials. Shared shelf: type filters (All / Files & PDFs / Links / Notes), rows with visibility tags, owner "Add material", scoped empty and scoped failure. B additionally shows a four-row index preview with "All n materials".
Artist. Shared AboutPanel: portrait, kick, name, wall line, Share wall, Biography island, About-this-wall island, Elsewhere links, "In this gallery" aggregates.
Work detail. Shared WorkDetail: back + Feature/Edit/Share, intrinsic-aspect alcove in a matte, h1, plaque line (medium · year · series · visibility · views), Story panel, facts that emit nothing when absent, attached materials, then discussion.
Composer. One instance: image drop (busy/filled), Title (required, autofocused), Story with counter, Medium/Year, Visibility segmented, plaque group (Series with the "no series object" hint, Credits), material attachment checkboxes with the 50-id note, publish/cancel, stale-conflict and upload-failure notices.
Discussion. Compose (or a server-issued notice), error with draft retained, roots + replies, empty, loading, "Load earlier comments".
Setup. A: band under the lintel — a horizontal task row at 1440–1024, and a bounded labelled chip (n/7 · Set up your wall) that expands on demand at and below 768, so the art promise keeps the stage. B: band above the catalogue head. Server-derived count, session-local dismissal, absent when complete.
Status. A: lintel trail + phone now-showing. B: masthead provenance + desk record line.

11. Viewer, state and content-extreme matrix

Every board in the specs (swl/swl-data.jsx STATES) maps to a destination and component:

Board

Destination · component

Behaviour

A1 owner

all · full action set

setup, New work, Edit, Feature, visibility chips, Materials management

A2 member

all · read/share/comment

owner affordances absent, not disabled

A3 public

wall/works/series · no Materials, no discussion

shelf and thread projections never rendered

A4 denied/missing

Work · DeniedWork

one unavailable posture; existence never revealed

A5 owner sees restricted

Works · plate/record chips

Private/Members chips only in the owner projection

B1–B11

Wall, Works, Series index, selected facet, persisting facet, Materials, Artist, Work detail, portrait+long Story, New/Edit Composer

one URL coordinate each; Composer/detail single-instance

C1–C2 featured / none

Featured wrapper

zero-or-one invariant; owner "choose a work", non-owner "No featured work"; A never promotes another work into the stage

C3–C4 empty owner / member

EmptyWall

h1 → h2 → h3 preserved (SLR-20); no owner promise for members

C5 one work

collection

collapses to one honest record, no phantom grid

C6 dense 24

Works

cursor page + Load more; page-local order stated as such (SLR-08)

C7 mixed + unavailable media

plate/panel/record/alcove

calm tombstone, never a broken picture or raw URL

C8 many series + ungrouped

Series

four facets + ungrouped route

C9–C10 no / dense materials

Materials

scoped empty and 12-row dense with filters

D1–D6 discussion

detail

empty, populated+replies, loading, failure with draft, reply focus, absent projection

E1–E2 loading / fatal

canvas

honest region status; retry with shell reachable

E3 scoped Materials failure

Materials

scoped retry, other destinations intact

E4–E6 upload pending / failure / stale

Composer

busy, retry with same idempotency coordinate, typed SHOWCASE_STALE_WRITE

E7 text-note dialog

Materials

shared accessible dialog

E8–E9 setup partial / complete

setup region

server-derived; complete removes the region

E10 offline/stale

—

honest absence: no fabricated freshness state (SLR-09)

12. Accessibility, keyboard, touch, scroll, motion

One <main>-equivalent content region per state; landmark headings per destination; aria-current=page on the active destination in both roots.

Coarse-pointer floor: every control is authored at ≥44×44 (--sw-tap) — tabs, facet rows, chips, shelf filters, ghost buttons, dialog close, task chips (canonical's 24–34px controls are not reproduced — SLR-10).

Focus rings: 2px accent with 2–4px offset, never clipped; tracks and cards show the ring on the art element so overflow cannot cut it.

Scroll ownership: A — at 1440–1024 the Wall has no ordinary vertical scroller (the promenade is a bounded horizontal group and the wall-text column takes the stage height); at and below 768 the Wall becomes one vertical canvas carrying the art panel then the wall text in normal flow, with the promenade still pinned — no nested vertical scroller and no clipped plaque. Every other destination uses one vertical canvas. B — one vertical catalogue canvas; strip, filter bar and thumbs are bounded horizontal. The Story panel is the only nested scroller (bounded, overscroll-behavior:contain).

Motion: 180ms stage/enter, 140ms controls, 180–200ms sheet; no parallax, no endless motion, no animation carrying information. prefers-reduced-motion removes entry animation, hover lift, shimmer and spinner (the harness exposes a REDUCED MOTION switch that applies the same result).

Hover is polish only: every open/action is click and keyboard reachable.

Text: mono plaque labels ≥9px only for uppercase metadata on their own bed at ≥4.5:1; prose ≥13px; text-wrap and overflow-wrap:break-word on long identity, title and Story.

13. Design Studio — the same 13 coordinates in both roots

Surface.coordinate

Token

A role

B role

showcase_shell.interfaceFontFamily

--swz-interface-font (+ -nav-font alias when moved)

all interface text

all interface text

home_rail.railBackground

--swz-rail-bg (+ ink/dim/faint/line/compact ladder when moved)

lintel, Rooms sheet, phone rooms bar

masthead, destination strip, index column, filters sheet

home_rail.railTitleFontFamily

--swz-rail-title-font

lintel trail wall name + "Rooms" sheet title

sheet title "Index & filters"

rail_sections.sectionBackground

--swz-section-bg (+ elevated/selected/artist/compact when moved)

Rooms sheet room cards, lintel Rooms button

destination tab bed, index facet rows, artist provenance card

rail_sections.sectionTitleFontFamily

--swz-section-title-font (+ compact alias)

room labels

destination tab labels

rail_sections.sectionTitleColor

--swz-section-title-color (+ compact alias)

room labels

destination tab labels

wall_canvas.wallBackground

--swz-wall-bg (+ ink/dim/faint/line/panel/elevated when moved)

every destination canvas, stage bed, promenade bed

catalogue canvas, records, desk

verse_identity.verseTitleFontFamily/Color

--swz-verse-title-*

wall h1 in the wall text; Artist name

masthead h1; Artist name

works_heading.worksTitleFontFamily/Color

--swz-works-title-* (+ destination aliases when moved)

Series/collection display headings and the Works room h1

catalogue heading "…'s catalogue / Works"

featuring_heading.featuringTitleFontFamily/Color

--swz-featuring-title-*

Featured plaque title on the stage

"Featuring" + lead-record title

Rules honoured verbatim: unbound → null, no marker, no tokens; bound-clean → the 13 mandatory properties; derived aliases emitted only when their governing base moved; malformed or sub-4.5:1 projections dropped atomically (the harness shows the refusal message rather than a partial paint); no gradients; no coordinate, spacing, width, position, breakpoint or visibility control added; layout selection is not a Design Studio control.

Protected surfaces stay protected: Work plate, Work detail/Story, Series, Artist, Studio Materials, Composer, discussion, composition — media pixels, spacing, layout, motion, focus, story/mono roles, Resources, comments, identity content and lifecycle.

14. Preset and custom appearance compatibility

Both specs ship all eight frozen presets plus one in-bounds custom set, switchable live:

Nocturne Gallery / Ink Monochrome / Cobalt Room / Moss Atelier / Lilac Exhibition / Vermilion Salon — dark polarity; derived ladders recompute, plate veils and stage washes continue to carry the information zone.

White Cube / Paper Archive — light polarity (luminance ≥ 0.18): derived ink repairs toward black, hairlines flip to rgba(24,22,18,…), the primary button inks from the wall background so it never renders dark-on-dark, and the empty-state bed derives from --swz-wall-elevated. Scrims over artwork remain dark because they sit over media, not over the wall.

Custom (owner values) — montserrat interface, warm rail #1A1712 / section #241F17 / wall #0F0D0A, ink #F6EEDF, newsreader/spectral heading roles: 13 coordinates, no preset, every title colour above 4.5:1.

Hierarchy, legibility and navigation survive every set because each root maps roles, not literals: the navigation region is always painted by home_rail, its entries by rail_sections, the canvas by wall_canvas, and the three heading roles keep their meaning wherever they moved.

15. Loading, empty, failure, denial, upload, conflict, unsupported

Region-level honesty: chrome + identity always render; the collection region carries the status. Fatal runtime/Works failure gives "Could not load this wall" + retry with the shell and launcher reachable. Materials failure is scoped (and, in B, reported in the index column without stealing the canvas). Empty owner keeps one truthful first action; empty member/public promises nothing. Denied/missing/foreign Work share one posture. Upload pending/failure and stale-write keep the draft and the submission coordinate. Unsupported states (archive/restore/delete, save/bookmark, Series CRUD, comment moderation, profile overlay, offline/stale badges) are not drawn anywhere.

16. Mandatory defect-avoidance ledger

Finding

How the design accounts for it

SLR-01 monolithic 1,154-line host

both roots are placement-only; the host contract in §5 is the extraction target, canonical root first

SLR-02 note dialog not accessible

one shared Dialog: initial focus, Tab trap, Escape, exact trigger restoration

SLR-03 focus not moved/recovered

the single focus contract in §9, applied to destinations, Work open/close, Back, Composer, dialogs

SLR-04 canDiscuss derived locally

discussion capability arrives in actions from the server projection; roots never infer it from viewer shape

SLR-05 public share drops ?work=

share copies the canonical URL with search intact

SLR-06 no abort/generation guard

host-level request generation stated in the topology; roots cannot fetch

SLR-07 duplicate reads

one runtime, one Resource list, one presentation for all three roots

SLR-08 page-local displayOrder

ordering stated honestly ("featured, then newest… page-local order hint only")

SLR-09 no refreshing/stale/offline authority

no freshness or connectivity UI invented

SLR-10 sub-44px controls

every control authored at ≥44×44

SLR-11 session-local setup dismissal

placement changes only; no persistence claim

SLR-12 stale prose

geometry taken from measured source, not historical shorthand

SLR-13 contract calls Series an entity

runtime truth followed: facet only, with "a facet, not a folder" stated in the UI

SLR-14 preview-coverage drift

state boards live in the layout specs; no contract/preview change

SLR-15 no delegated curator

not designed

SLR-16 no renditions

descriptor gate preserved; tombstones calm

SLR-17 absent lifecycle

not designed

SLR-18 persisting Series coordinate

always visible with a one-tap clear

SLR-19 launcher gutter

explicit 74px reserve at every band (--sx-launch), never title-width dependent

SLR-20 owner-empty heading skip

h1 → h2 → h3 preserved in both empty compositions

Also not reproduced: clipped focus rings, hover-dependent actions, multiple active details/discussions/Composers/listeners, cropped artwork without a full-image route (the detail alcove always shows the whole piece at its intrinsic aspect), and any public UI exposing Materials or discussion the server does not project.

17. Implementation-pressure map (for the later Opus pass)

Extract the host (ShowcaseHost + HomeRailRoot) and prove canonical parity before adding roots; close SLR-01…06 in that pass.

Extract shared primitives in this order: navigation model (DESTS) → collection primitive separate from the reel → Featured wrapper → destination header → Artist context card → loading/empty/failure blocks → ShowcaseDialog → Work-detail shell.

Aspect-honest geometry is the only genuinely new maths: A computes panel width from the recorded intrinsic size (clamped 84–360 strip / whole-room height × ratio), B computes thumb width from the same ratio (clamped 72–230). Both must fall back to a 1.28 default ratio when the descriptor has no dimensions (legacy media).

Bounded horizontal scrollers need keyboard parity (group focus + arrow keys) and overscroll-behavior-x: contain.

Sheets (A Rooms, B Index) share one modal implementation with the dialog.

Light-polarity presets need the inverted primary-button ink and derived beds shown in §14 — verify against White Cube and Paper Archive at every target.

Layout registry with literal static imports; absent → canonical, unknown → typed unavailable.

18. Seven-target test / evidence matrix

Target

A boards to certify

B boards to certify

1440×900

Wall (owner/member/public), Works dense, Series doorways, detail, Composer, setup band

Wall + lead band, Works dense 2-col, Series facet table, desk, Composer, index

1280×800

Wall, Works, detail

Wall, records 2-col, desk

1024×768

Wall (no rail), Works room, detail 1.35/1fr

Wall, records 1-col, desk 1fr/.95fr

768×1024

stacked stage + scrim wall text, Rooms sheet, detail single column

Index sheet, filter bar, records, desk single column

390×844

art promise, rooms bar + sheet, promenade, detail, discussion, Composer, dialog

compressed masthead, scrolling strip, records, desk, discussion, Composer, dialog

320×720

no truncation/collision, 44px targets

no truncation/collision, 44px targets

zoom 200%

one main, no horizontal document scroll

one main, no horizontal document scroll

Per target also certify: all 8 presets + custom (13 tokens, derived aliases, refusal path), reduced motion, owner/member/public authority, URL/history/return-focus, request counts unchanged, Resource grant on open, discussion capability from server, upload/stale flows, and Axe with zero serious/critical findings.

19. Out of scope / forbidden duplication

Out of scope here: production React/CSS, backend, migrations, shape changes, new fields or capabilities, route/writer/permission changes, Series CRUD, save/archive/curator/moderation/profile-overlay features, Resource Core changes, any change to the frozen contract/hash/presets/previews/controls/projection/binding/Apply, making Design Studio choose layouts, Creator V2 redesign, production registry or selector implementation, and fixing source/tests/docs.

Never duplicated: useShowcaseRuntime, the runtime model, the Resource listener, the Composer/draft, the active Work detail, the Work discussion, the Design Studio projection, and the shell Command launcher/Exit.

20. Creator selection handoff metadata

Layout choice belongs to Verse creation and recipe-instance configuration, not Design Studio. Durable namespace (proposed, per shipped Channel Hub/Reader precedent): verse_recipe_instances.runtime_flags.showcase.layoutId; create field builder_config.recipeLayout (payload key recipeLayout); read projection the existing generic recipeState.layoutKey via projectRecipeStateLayout(instance); atomic writer the existing create_verse_with_recipe_instance. No migration or RPC change indicated. Absent → canonical; present-unknown → bounded typed unavailable (proposed diagnostic showcase.layout.unrecognized), never a silent fallback; malformed, wrong-recipe and cross-recipe values rejected.

Order

Name

Proposed id

Benefit (one line)

Three bullets

Desktop / tablet / phone

1

Home Rail (canonical)

showcase.layout.homeRail.v1

A standing index beside a featured stage — the balanced default.

Standing rail of destinations · Featured stage leads · two-row work reels

rail + stage / icon rail / five bottom tabs

2

Exhibition Promenade

showcase.layout.promenade.v1

Your work opens like a room and the collection is a walk, not a grid.

One work fills the first viewport · summoned Rooms navigation · aspect-honest promenade

bleeding stage + promenade / stacked stage + sheet / one art promise + rooms bar

3

Catalogue Cabinet

showcase.layout.cabinet.v1

Breadth first: an indexed catalogue with provenance on every record.

Series/medium/year index · one bounded lead record · inspection-desk detail

masthead + index + records / filters sheet / generous single records

Layout controls structure; Design Studio controls appearance. The same eight presets and any in-bounds custom values repaint all three layouts identically in meaning.

16:9 selector thumbnails: capture the Wall board of each spec at 1440×900 with ANNOTATIONS off (Showcase Layout A…html / Showcase Layout B…html, board B1) — both files are artboard-ready.

21. Responsive art direction for media

Media

A

B

Both

landscape (ratio ≥ 1.15)

wide promenade panel; stage crop centred

wide record plate; lead band fills its cell

detail alcove shows the whole piece, object-fit: contain

portrait (ratio ≤ 0.87)

narrow, tall panel — never letterboxed into a common box

tall plate, metadata takes the freed width

focal 50% 26% on cropped surfaces only

square

balanced panel

balanced plate

focal 50% 40%

no recorded dimensions (legacy)

default 1.28 ratio, centred crop

same

no opinion invented

unavailable descriptor

calm tombstone panel with reason text

tombstone plate + "Image unavailable" chip on the record

never a broken picture, never a derived URL; the plaque still reads

owner-restricted

Private/Members chip in the owner projection only

same, on the record tag row

member/visitor projections never receive the row

Cropping rule: any surface that crops (panel, plate, lead band, stage) is accompanied by a route to the uncropped piece — the detail alcove, which frames the work to its own intrinsic aspect inside a matte.

22. Series: facet, not entity

A Series is a bounded string on a Work, aggregated server-side into counts (buildSeriesFacets / worksForSeries). Therefore, in both alternatives: series appear as facets (A: doorways and sheet chips; B: index rows and a facet table); selecting one only changes series=<slug> and filters the same cursor-backed list; ungrouped works always keep an honest route; the Composer's Series field is the only place a series name is authored, with the hint that typing the same name on two works groups them; and no surface offers create, rename, reorder, archive or delete. Copy avoids "collection", "folder" and "album" for series in favour of "group" and "room/facet".

End of blueprint.