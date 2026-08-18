# Showcase Alternative Layouts — Empty-State Addendum

Execution key: `showcase_alternative_layouts_empty_state_enrichment_v1`
Date: 2026-08-17
Recipe: `gallery_showcase.showcase_wall/1`
Layouts in scope: `showcase.layout.promenade.v1`, `showcase.layout.cabinet.v1`
Out of scope: `showcase.layout.homeRail.v1` (canonical Home Rail)

This is an **amendment** to the alternative-layout blueprint. It supersedes the
sparse empty boards those layouts shipped with — a single shared dashed panel
floating in an otherwise unpainted canvas — and records the intended truth for
absence, so a later audit measures against this rather than against the
superseded behaviour. It changes nothing about populated composition, layout
selection, permissions, transport, or the Design Studio contract.

---

## 1. The two theses

They are deliberately different, and share only a semantic primitive.

| | **Exhibition Promenade** | **Catalogue Cabinet** |
|---|---|---|
| Thesis | an exhibition hall between shows, prepared and waiting to be hung | a catalogue opened to its first page, before its first accession |
| Axis | **spatial / vertical** — depth, light, hanging height | **tabular / horizontal** — rules, columns, registers |
| Architecture | a picture rail, drop wires, empty frames at numbered hanging positions, a lit floor plane | the record's own shape drawn unfilled: column headings, ruled record slots, blank value cells |
| Where the words sit | in the wall-text column, beside the architecture | in the catalogue front matter, beside the sheet |
| What survives absence | lintel, trail, bounded stage, wall text, picture rail, promenade band | masthead, provenance line, destination strip, standing index, catalogue heading, sort line |
| Voice | hall, hanging, room, promenade | catalogue, record, register, accession |

Neither uses the other's structure, and neither renders the shared `.sw-empty`
dashed panel. The only thing they share is `ShowcaseEmptyBoard` — a semantic
block with no border, background, radius, or alignment of its own.

## 2. The five conditions, and why they never share a message

`showcaseAbsence(model)` is the single classifier. It reads only values the
server already projected and decides no permission.

| condition | predicate | meaning |
|---|---|---|
| `loading` | `model.loading && !works.length` | the truth is not known yet |
| `present` | `works.length > 0` | content exists and is on screen |
| `filtered` | `seriesKey !== "all"` | content may exist; this facet matches none of it |
| `withheld` | `stats.works > 0` | the wall reports works this viewer may not open |
| `empty` | otherwise | nothing has been created |

`worksError` and the denial/fatal postures stay where they already were, in
`ShowcaseStageGate`, and are untouched by this amendment.

Each board carries `data-empty-state` so the distinction is checkable by a test,
not only readable by a person.

## 3. Copy ledger

Action labels name their result. No implementation vocabulary, no promise about
content or timing, no owner-directed language for a viewer who is not the owner,
and no moderation or privacy reason.

### Exhibition Promenade

| state | viewer | label | heading | body | primary | secondary |
|---|---|---|---|---|---|---|
| wall empty | owner | `The wall · nothing hung` | The hall is ready to hang | Your first work sets the tone of this wall. An image and a title are enough — medium, year and series can follow later. | **Hang the first work** | *Write a wall statement* (only when `canEditWallIdentity` and no statement exists) |
| wall empty | member / public | `The wall` | The exhibition has not opened | This hall is prepared, but no work has been hung on it yet. | — | — |
| wall withheld | any | `The wall` | These works are not open to you | This wall holds *n* works, and none of them are open at your level of access. | — | — |
| wall / works filtered | any | `Filtered` | Nothing hangs in this room | No work on this wall carries the series name “X”. | **Walk every work** | — |
| works empty | owner | `Works · nothing hung` | The walls of this room are bare | Every work you publish walks this room end to end. Hang one and the promenade begins. | **Hang the first work** | — |
| works empty | member / public | `Works` | No works are on view | The artist has not hung any work in this room yet. | — | — |
| series empty | owner | `Rooms` | No rooms have opened | A room opens when two works carry the same series name — type the same name on both and they collect here. There is no room to create. | **Hang the first work** (only when the wall is also empty) | — |
| series empty | member / public | `Rooms` | No rooms have opened | The artist has not grouped any works into a room yet. | — | — |
| no lead work | owner | `No lead work` | This wall has no lead work | One work can lead the stage. Open any work and mark it as the lead; until then the promenade carries the collection. | Walk every work | — |
| no lead work | member / public | `No lead work` | No lead work | The artist has not chosen a work to lead the stage. The promenade below carries the collection. | Walk every work | — |

A mono note under the wall board — *“Each work you hang joins the promenade along
the foot of the stage”* — ties the explanation to the band beneath it. Members
and public get the non-directed form of the same sentence.

### Catalogue Cabinet

| state | viewer | label | heading | body | primary | secondary |
|---|---|---|---|---|---|---|
| catalogue empty | owner | `Catalogue · no records` | The catalogue is open and empty | Add the first record and the register begins. An image and a title are enough; medium, year and dimensions can be filled in afterwards. | **Add the first record** | *Record a wall statement* (same authority gate) |
| catalogue empty | member / public | `Catalogue` | Nothing has been accessioned yet | This catalogue is prepared and its front matter is complete, but no record has been published into it. | — | — |
| catalogue withheld | any | `Catalogue` | These records are not open to you | The catalogue lists *n* records, and none of them are open at your level of access. | — | — |
| catalogue filtered | any | `Filtered` | No records under this filter | No record in this catalogue carries the series name “X”. | **Show every record** | — |
| register empty | owner | `Series register` | The register has no groups | A group is a series name repeated across records — write the same name on two of them and it appears here. There is no group to create. | **Add the first record** (only when the catalogue is also empty) | — |
| register empty | member / public | `Series register` | The register has no groups | No series name is repeated across this catalogue's records yet. | — | — |
| index registers | any | — | Medium / Year | *No medium recorded yet* / *No year recorded yet* | — | — |

The sort line survives an empty register as `no records · nothing to filter`, and
as `no records under this filter · <facet> · Clear filter` when a facet is active.

## 4. Action and authority mapping

Every empty-state control consumes an existing host callback. Nothing new was
added to the runtime, and no capability is derived on the client.

| control | callback | authority |
|---|---|---|
| Hang the first work / Add the first record | `model.openCompose(null, …)` | `capabilities.canPublishWorks` |
| Write / Record a wall statement | `model.setup.onTaskClick({ key: "add-wall-statement" })` | `capabilities.canEditWallIdentity` |
| Walk every work / Show every record | `model.selectSeries(null)` | none — a facet reset, available to every viewer |
| Walk every work (no lead) | `model.goSection("works")` | none — navigation |

`canEditWallIdentity` was already projected by
`getShowcaseRuntimeProjection`; this execution only surfaces it on the host model
so a layout never has to approximate it from `viewer.scope`.

## 5. Ownership map

| surface | owner | note |
|---|---|---|
| absence classification | `presentation/ShowcaseLayoutParts.jsx` → `showcaseAbsence` | pure, no DOM, no permission |
| semantic empty board | `presentation/ShowcaseLayoutParts.jsx` → `ShowcaseEmptyBoard` | `.sw-eb`, structure and ink only |
| Promenade architecture | `roots/ShowcasePromenadeRoot.jsx` → `PromenadeHall`, `PromenadeDoorway`, `PromenadeVacant` | `.sp-*`, all `aria-hidden` and pointer-inert |
| Cabinet architecture | `roots/ShowcaseCabinetRoot.jsx` → `CabinetSheet`, `CabinetEmptyRegister` | `.sc-*`, same |
| Promenade copy | `roots/ShowcasePromenadeRoot.jsx` → `wallEmptyCopy` / `roomEmptyCopy` / `seriesEmptyCopy` | |
| Cabinet copy | `roots/ShowcaseCabinetRoot.jsx` → `catalogueEmptyCopy` / `registerEmptyCopy` | |
| setup placement | unchanged — `ShowcaseSetupRegion`, positioned by each root | truth stays on the host |
| Materials / About / work-not-available | unchanged shared surfaces, restyled only inside `.sp-root` / `.sc-root` | canonical output untouched |

## 6. Rules this amendment adds

1. **Absence removes the collection, never the identity or the architecture.**
   Every standing element of the layout stays on screen.
2. **Decorative structure is decorative.** It is `aria-hidden="true"`, takes no
   pointer, and never carries meaning that is not also in the honest copy.
3. **Nothing is fabricated.** No work, thumbnail, count, date, accession number,
   person, or selectable filter that does not exist.
4. **One primary action per destination.** When a collection is absent, the
   destination header suppresses its duplicate create control so the empty board
   owns the single contextual primary; standing chrome (the Promenade lintel, the
   Cabinet masthead) keeps its own.
5. **A non-owner is offered nothing.** No create path, no setup surface, no
   disabled ghost control.
6. **Colour comes from roles.** Every rule, wash, and frame derives from
   `--line` / `--lineS` / `--faint` / `--dim`, which alias `--swz-wall-*`, so the
   whole empty system repaints under every Design Studio preset in both
   polarities. There are no hardcoded hues in the empty system.
7. **No dashed panel.** Inside these two roots the dashed empty rectangle is
   superseded, including for the shared surfaces that still render `.sw-empty`.
