# Reader — Final UI/UX Closeout, Reading-Surface Correction, and Integrated Defect Sweep

Date: 2026-08-06 — 2026-08-07
Brief: `docs/parking3.md`
Execution key: `reader_final_ui_ux_closeout_and_defect_sweep`
Baseline HEAD: `7be3b9d8ee62fe18783adf3ef3807a8e80a21161`
Recipe: `editorial_journal.reader` version 1
Evidence: `docs/reports/self-verse-variant-layer/reader/reader-closeout-evidence/`

> **Status note (added 2026-08-07, after this report's final certification run).**
> The Reader reading surface was revised again *after* the 214/214 run recorded
> below. `ReaderView.jsx` and the `.rd-rv-page` / `.rd-rv-body.rd-paged` rules
> now implement a **slide deck** rather than a horizontal scroller: the deck is
> `overflow: hidden`, a wheel notch or a horizontal swipe turns exactly one page
> through `goToPage`, the stride is measured from fractional box widths, and the
> sheet and body scale (`--rd-sheet`, 19px) differ from the values measured here.
>
> Everything below is an accurate record of the closeout **as certified at its
> final run**. Sections 12 and 13, and the 214/214 total, therefore describe that
> state and have **not** been re-verified against the current working tree. The
> defect analyses, root causes and the other sections remain valid; the paging
> and canvas *numbers* should be re-measured before this report is used as the
> certification of record.

## 1. Executive verdict

All ten named defects (A–J) were reproduced against the live implementation in
the repository's own browser harness, root-caused in source, corrected, and
re-measured at every certified frame. Eight additional bounded defects were
found by the sweep and fixed, three of which were real bugs rather than polish:
a page-level horizontal overflow at 320, a WCAG contrast failure on the Paper
reading bed, and a settle-on-stall defect in this pass's own new paging logic
that the certification run caught before the final state.

The Reader is still recognizably the accepted Reader. Nothing was redesigned.

Certification is green as one final state, not as a collection of focused
reruns. The closeout suite and all five existing Reader suites were run together
in a single command as the last action of this pass:

**214 passed, 0 failed (31.2m).**

Reader backend contracts add **251/251** across seven suites, including both
Shape Contract hash suites. The production Vite build, bundle isolation, scoped
ESLint and `git diff --check` are all clean.

The D-040 twelve-coordinate contract is untouched and both frozen hashes still
resolve. No production migration, deployment, binding, rotation, seal, commit or
push occurred.

## 2. Baseline and worktree ownership

The worktree was already substantially dirty. It carried the predecessor Sol
participation/presence/discussion/longform pass — the successor Shape Contract
modules, the participation policy, the two unapplied migrations, the
participation contracts and browser suite, and two untracked reports — on top of
the earlier Reader polish work. All of it was treated as predecessor-owned and
preserved. No reset, clean, stash, rebase or broad checkout was performed.

This closeout owns exactly these paths:

| Path | Ownership |
|---|---|
| `rora-frontend/src/verse-reader.css` | closeout edits |
| `rora-frontend/src/blocks/features/readerArchiveBlock.jsx` | closeout edits |
| `rora-frontend/src/blocks/features/reader/ReaderView.jsx` | closeout edits |
| `rora-frontend/tests/visual/reader-stabilization.fixture.ts` | closeout edits (two override options) |
| `rora-frontend/tests/visual/reader-closeout.fixture.ts` | new |
| `rora-frontend/tests/visual/reader-closeout.spec.ts` | new |
| `docs/reports/.../reader-closeout-evidence/` | new |
| this report | new |

No backend file, no migration, no Design Studio module, no Shape Contract, no
preset and no preview component was modified.

## 3. Sources read

`docs/parking3.md`; `AGENTS.md`; `docs/variant-layer/DECISIONS.md`; the
predecessor Sol report and the polish/freeze report before it; the Reader Shape
Contract v1/v2 modules, preset catalogs and token projections in both the
frontend and backend copies; `contractHashInput.mjs`;
`readerArchiveBlock.jsx`, `ReaderView.jsx`, `useReaderRuntime.js`,
`readerRuntimeModel.js`, `readerWork.js`, `readerPresentationTokens.js`,
`verse-reader.css`, `verse.css`, `index.html`; the Reader backend
metadata/routes/runtime service; and all six existing Reader browser suites plus
the shared fixture.

## 4. Pre-edit defect and recon ledger

Every named defect was rendered and measured at 1440 / 1280 / 1024 / 768 / 390 /
320 before any edit. Values are from the live surface, not from the brief's
screenshots.

| Defect | Reproduced | Owning source | Root cause | Contract impact |
|---|---|---|---|---|
| A checklist oversized/unfinished | Yes — 1368px wide inside a 1368px page at 1440; gradient bed; 10px mono title; close 34×28 | `verse-reader.css` `.rd-setup*`, `readerArchiveBlock.renderSetup` | no `inline-size` cap, `repeat(auto-fill, minmax(210px,1fr))` stretched tracks, `linear-gradient` bed, kicker-class title, `margin-left:auto` metadata with the close control as a loose sibling | none (fixed chrome) |
| B mast/title did not grow | Yes — mast 75px, title 27.36px at 1440 | `.rd-chrome`, `--rd-verse-title-size` | `min-height:72px; padding-block:16px`; ramp `clamp(23px,1.9vw,31px)` — the previous pass nudged tokens without changing the class of value | none (`mastGeometry` is a protected semantic) |
| C Notes reads as a system card | Yes — 11px JetBrains Mono uppercase heading, left aligned; 14px Spectral body, left aligned | `.rd-note-board`, `.rd-note-list`, `renderHome` | the board reused the generic `.rd-sec` kicker heading and the serif body role; no board minimum height | none (fixed presentation) |
| D rail effectively full-width | Yes — 1251px of a 1368px header at 1440, not scrollable with 6 topics | `.rd-works-heading .rd-topics` | `flex: 1` made the rail consume all remaining header width; no cap existed | none (`topic_rail.railBackground` retained) |
| E Featured hierarchy too quiet | Yes — 11px JetBrains Mono against a 44px Works heading | `renderFeatured`, `.rd-sec` | the Featured heading used plain `.rd-sec`, not `.rd-sec.major` | none |
| F wrong section order + double rule | Yes — DOM order was setup → curator/notes → Works heading → Featured → rows; two stacked 1px rules under the featured region | `renderHome` | `renderFeatured()` was called inside the works-index block; `.rd-work:first-child` never matched because the first row was not its parent's first child | none |
| G discussion preview not proving itself | Partly — the projection DOES render; the accepted fixture carried one enabled work with one preview line | fixture, not runtime | fixture omission (see §11) | none |
| H reading canvas is a column, not a page | Yes — 680px body at 19px floating in a 1094px frame; no page bounds | `.rd-readerview`, `.rd-rv-body` | the outer frame widened but the body kept `min(100%, 68ch)` at 19px and had no canvas of its own | none |
| I paging does not snap | Yes — `scroll-snap-type: none`, `onScroll` only moved the indicator | `ReaderView` | no quantization existed at all; CSS anonymous column boxes cannot be snap targets, so a `scroll-snap-type` would have been inert | none |
| J Focus occluded by the mast | Yes — the mast painted fully over the Focus toolbar; the exit control was invisible but still clickable | `.rd > *`, `.rd-chrome`, `.rd-readerview.focus` | `.rd > * { z-index: 1 }` makes `.rd-scroll` a stacking context at 1, so the layer's `z-index: 1200` was scoped inside it and lost to the mast's context at 6 | none |

The deliberate sweep additionally covered Archive, Saved, References, Curator,
Archived, the profile overlay, owner edit surfaces, work detail, longform paging,
Focus, discussion empty/populated, notes empty/populated, a long topic rail, long
titles and content, owner vs member controls, and the loading/empty/failure
states of the touched regions.

## 5. Defect A — the setup checklist

**Correction.** `.rd-setup` is now a bounded panel: `inline-size: min(100%,
720px)` with `margin: 0 auto`; a solid `--rd-panel` bed (the brass survives only
as the panel edge); an `<h2>` Cormorant italic heading at
`clamp(23px, 2.1vw, 29px)`; one aligned trailing `.meta` group holding the
completion count, the phone steps toggle and the dismiss control; and an
`<ol role="list">` task grid of `repeat(2, minmax(0, 316px))` with
`justify-content: center`, collapsing to one column below 760px.

Each task carries an ordinal (`01`…`06`) beside — not instead of — the completion
marker. The ordinal is `aria-hidden`, because the list already conveys position:
announcing "01" next to "item 1 of 6" would be the same information twice.

**Measured.**

| Frame | Panel width | Page width | Left/right free space | Task group offset | `background-image` |
|---|---|---|---|---|---|
| 1440 | 1368 → **720** | 1368 | 324 / 324 | 1.0 / 1.0 | `none` |
| 1280 | 1216 → **720** | 1216 | 248 / 248 | 1.0 / 1.0 | `none` |

Header: title 29px `<h2>` vs 11px completion metadata and 13px task labels;
close control 34×34 with a glyph centre offset of **0.00, 0.00** px and an
accessible name. At 390 and 320 the completion text and the close control never
overlap and the page never overflows. Six unique ordinals in the six-task
fixture; every task keeps a readable label plus its "— done" / "— not done yet"
state text.

**Setup logic preserved.** With the closeout catalog the panel reports exactly
five done and one outstanding, keeps the "Next:" action, and dismissal still
removes it. Share Reader completion logic is untouched.

## 6. Defect B — mast height and the official Verse title

**Correction.** `.rd-chrome { min-height: 94px; padding-block: 21px }` and
`--rd-verse-title-size: clamp(26px, 2.45vw, 36px)`.

**Measured, before → after.**

| Frame | Mast height | Verse title | Archive display name |
|---|---|---|---|
| 1440 | 75 → **94** | 27.36 → **35.28** | 30.34 |
| 1280 | 75 → **94** | 24.32 → **31.36** | 26.97 |
| 1024 | 75 → **94** | 23 → **26** | 22.36 |
| 768 | 126 → **136** | 23 → **26** | 22.36 |
| 390 | 112 (unchanged) | 20 (unchanged) | 17.20 |
| 320 | 153.2 (unchanged) | 18 (unchanged) | 15.48 |

The desktop increase is +19px, inside the requested 10–20px class, and the title
moved a full size class rather than a token nudge. The phone/tablet ramp is
deliberately unchanged: the brief asks for the desktop increase and for 320 and
long Verse names to stay usable, and the certified two-row recomposition and the
`max-width: 380px` title wrap depend on the current phone floor.

**Invariance.** The mast's `top` is exactly 0 at rest and at `.rd-scroll` depths
120 / 400 / 900 / 2000, with the long-identity fixture. Nav and action groups
share the title's Y axis to within 1px at 1440/1280/1024. No horizontal overflow
at any frame, including with the 38-character Verse name.

**Hierarchy.** The archive display name is `verseTitle × 0.86` at every frame
(the contract's `displayNameScale`, capped at 1), so the relationship the
contract guarantees is preserved by construction rather than re-tuned.

## 7. Defect C — the curator noteboard

**Correction.** The board is a centred flex column with `min-block-size: 260px`
(200px below 900px). The heading is set in `--rd-hand` and centred; note text is
set in `--rd-hand-body`, centred, at 14.5px/1.65; a hairline separates entries
rather than underlining every row; the empty state is centred and quiet; the
owner's "Edit notes" control sits in its own footer slot.

**Font source justification.** Both faces are already-approved Reader registry
identities — `courgette` and `deliusSwashCaps` in `READER_IDENTITY_FONT_KEYS`
(`readerTokenProjection.mjs`) — and both are already loaded by
`rora-frontend/index.html`. Nothing is downloaded, self-hosted, injected, or
turned into a Studio coordinate. Courgette carries the heading because it is the
most playful registry face that still scans at display size; Delius Swash Caps
carries note BODY text because it keeps a plain humanist lowercase skeleton, so a
long multi-line note stays readable where Courgette or Pacifico would become
decoration. This is fixed Reader presentation; no Notes typography coordinate was
added.

**Measured across the four required states, at 1440 and 390.**

| State | Heading | Centre offset | Note body | Board height | Entries kept |
|---|---|---|---|---|---|
| no notes | Courgette 28.8 / 24 | 0.00 | Delius Swash Caps 14, centred | 296 / 200 | — |
| one short | Courgette 28.8 / 24 | 0.00 | 14.5, centred | 296 / 200 | 1 |
| one long/multiline | Courgette 28.8 / 24 | 0.00 | 14.5, centred | 296 / 247 | 1 |
| max (7) | Courgette 28.8 / 24 | 0.00 | 14.5, centred | 487 / 481 | **7** |

No board overflows; no entry is discarded to centre a single fixture. The
seven-entry / 500-character bounds and plain-text safety from the Sol pass are
untouched (this pass changed no notes logic).

## 8. Defect D — the compact topic rail

**Correction.** `.rd-works-heading .rd-topics { flex: 0 1 auto; inline-size:
min(100%, 420px) }`, stacking to full width below 900px where the header itself
stacks. "All" keeps its sticky leading-edge position and the rail keeps its
single boundary, contained overscroll and inside-drawn focus ring.

**Measured with a deterministic 10-topic fixture (12 chips including All).**

| Frame | Rail viewport | Works header | Share of header | Fully visible non-All chips | Scroll |
|---|---|---|---|---|---|
| 1440 | 1251 → **420** | 1368 | 30.7% | **3** | 1200 / 418 |
| 1280 | 1100 → **420** | 1216 | 34.5% | **3** | 1200 / 418 |

"All" stays pinned at the leading edge and remains visible when the rail is
scrolled to its end. All 12 chips are individually focusable, so horizontal
scrolling removes nothing from the tab order, and the chip focus ring is drawn at
`outline-offset: -2px` inside the clipping container. Filtering, counts and
`aria-pressed` are unchanged: selecting `Ledgers` yields exactly its one work and
hides the Featured spotlight; `All` restores it. No page-level horizontal
overflow.

A note for future work: the window is expressed in **px, not rem**. The shell
scales the root font size per breakpoint, so a `26rem` window silently measured
416px at 1440 and 390px at 1280 and dropped the third visible topic.

## 9. Defect E — Featured hierarchy

**Correction.** The Featured region now uses `.rd-sec.major` plus a
`.rd-feat-heading` rule that puts a 26px star inside the heading's own inline
box.

| Frame | Featured heading | Works heading | Card kicker | Marker | Family |
|---|---|---|---|---|---|
| 1440 | 11 → **44px** | 44px | 10px | 26px | Cormorant Garamond |
| 390 | 11 → **30px** | 30px | 10px | 26px | Cormorant Garamond |

Featured and Works now read as peer sections, `text-transform` is `none`, and the
heading is 4.4× the metadata kicker it used to match. The featured card's title,
excerpt and metadata are untouched. The heading level ladder over the whole page
is `1,2,2,2,2,2,3,3,…` with no skipped level. The face and size remain
renderer-owned; no mutable property was added.

## 10. Defect F — section order and dividers

**Correction.** `renderFeatured()` was promoted out of the works-index block to a
sibling `<section class="rd-block rd-featured-region">`. The rendered order is
now:

```
masthead → setup panel → Curator + Notes → Featured heading → Featured hero
        → Works heading + compact rail → work index
```

**Divider root cause.** The doubled rule under the featured region was not two
authored borders. `.rd-work:first-child { border-top: none }` never matched,
because the first work row was not the first child of the works block — the
heading and the featured region were. The featured region's `border-bottom` and
the first row's `border-top` therefore stacked. The index is now wrapped in
`.rd-worklist` and the exemption is `.rd-worklist > .rd-work:first-child`, which
is structural rather than positional. Saved and Archived received the same
wrapper, which also removed a stray leading rule directly under their section
headings.

**Measured.** DOM order asserted by semantic identifiers at all six frames, with
Featured painted above the Works header at each. Divider census:
featured-region bottom = 1, Works header top + bottom = 0, first row top = **0**,
each of the nine later rows = 1. Feature-first server ordering
(`sortByPublished`) and topic filtering are unchanged.

## 11. Defect G — discussion previews in work rows

**Finding: a fixture omission, not an integration bug.** The runtime already
renders `work.discussion.preview` whenever `discussionEnabled` is true and the
projection returned entries; the adapter maps the field correctly. The accepted
fixture carried a single discussion-enabled work whose one preview line sat on
the featured hero, so ordinary rows had nothing to show. Correct runtime logic
was left unchanged and the evidence fixture was added.

The closeout catalog carries the full matrix, and the measured result is:

| Work | Discussion | Preview container | Lines |
|---|---|---|---|
| Open Methods in Quiet Systems | enabled, 5 comments | yes | 2 |
| Marginalia as Method | enabled, 1 comment | yes | 1 |
| Notes Toward a Reference Shelf | enabled, 0 comments | **no** | 0 |
| The Quiet Ledger | disabled | **no** | 0 |
| six further works | disabled | no | 0 |

Each quoted comment is clamped to one line with `text-overflow: ellipsis`, shows
only the author context the certified projection already includes, and the whole
preview occupies under 35% of its row's height. **Zero** per-row
`/works/*/discussion` requests are issued for the index, and the preview text is
byte-identical across a reload, so nothing is chosen client-side.

The preview's own presentation was restrained as part of this pass: the panel bed
was removed in favour of a single left rule, and the type dropped to 12.5px. That
change also exposed a real bug — see §14.1.

## 12. Defect H — the document reading canvas

**Correction.** The work route now has a real page. `.rd-rv-page` is the bounded
canvas — `inline-size: min(100%, 860px)`, its own bed, a 1px edge, a soft
drop shadow and generous internal margins — and `.rd-rv-body.rd-paged` inside it
is the padding-free multicolumn scroller. Keeping the scroller free of inline
padding is what makes one page exactly one column box plus one gap, which is what
the exact page stride in §13 depends on.

The reading measure stays capped inside the page, so the extra width went into
page margins rather than into line length. That is deliberate: it is what makes
the surface read as paper rather than as a full-bleed column, and it keeps the
recipe's certified 55–75ch band intact.

**Measured, before → after.**

| Frame | Canvas | Body | Page margins | Type | Measure | Article bodies |
|---|---|---|---|---|---|---|
| 1440 | none → **860 × 656** | 680 → 612 | 124 / 124 | 19 → **17px** / 29.58 | 68ch | 1 |
| 1280 | **860 × 585** | 612 | 124 / 124 | 17px / 29.58 | 68ch | 1 |
| 1024 | **770 × 548** | 612 | 79 / 79 | 17px / 29.58 | 68ch | 1 |
| 768 | **722 × 693** | 612 | 55 / 55 | 17px / 29.58 | 68ch | 1 |
| 390 | **358 × 519** | 320 | 19 / 19 | 17px / 29.58 | 36ch | 1 |
| 320 | **296 × 406** | 258 | 19 / 19 | 17px / 29.58 | 29ch | 1 |

The desktop canvas is 860px, inside the requested 760–900 band. Margins are
symmetric to within 1px at every frame. Leading is 1.74. Below 900px the page
keeps its bounded-sheet identity but trades print margins for a phone-safe inset
so the measure does not collapse.

**Prose per page:** 15 → **18** lines at 1440, a 20% increase, because the type
dropped a class while the page grew taller.

**Semantics:** exactly one `.rd-rv-body` exists in every state. Pages are a
layout of one article, never a copy of it; nothing is persisted.

**Content fixtures certified:** short prose (1 page), multi-page prose (4 pages),
book-scale prose (11 pages) and a 220-character unbroken token. In all four the
canvas stays at 860px and the document never overflows horizontally — the hostile
token wraps instead of widening the page.

## 13. Defect I — exact page snapping

**Correction.** `ReaderView` now has one `metrics()` stride source
(`clientWidth + columnGap`) that every caller uses; `scrollToPage()` for every
programmatic move, so no caller can invent its own arithmetic; and a 110ms
post-interaction settle that quantizes to the nearest whole stride. The settle is
idempotent — its correcting scroll fires more scroll events, but the next settle
already finds an exact position — so it converges rather than oscillating. A
`ResizeObserver` re-anchors to `pageIndex × newStride` after a reflow, because
the same page number lives at a different offset once the stride changes.
Reduced motion resolves with `behavior: "auto"`.

No `scroll-snap-type` was added: CSS anonymous column boxes are not snap targets,
so it would have been an inert declaration that looked like a fix.

**A real defect the certification pass found in this logic, and the correction.**
The first implementation armed the settle on *event silence*: 110ms after the
last `scroll` event. Under CPU load the browser can stall mid-scroll for longer
than that without emitting an event, so the timer fired against a position the
viewport was still travelling through, quantized to the page it had just left,
and yanked the reader backwards. It reproduced three times in a loaded full-floor
run — a drag to 90% of a page, a wheel flick and a Page Down all ended at
`scrollLeft: 0` — and it would have reproduced for a real reader on a busy
machine.

The window now closes on *position* stillness, not on event silence: the settle
records the offset when it arms and, if the offset moved while the timer was
pending, treats the gap as a stall and re-arms instead of snapping. This is why
the paging assertions were also split into "the action moved the viewport" and
"it then came to rest" — so a control that does nothing fails loudly instead of
being measured before it started.

**Measured (drift = distance from an exact page boundary).**

| Check | 1440 | 1024 | 390 |
|---|---|---|---|
| Next ×1 | 666 = 1×666, "Page 2 of 4" | 666 = 1×666, "Page 2 of 4" | 354 = 1×354, "Page 2 of 6" |
| Next ×2 | 1332 = 2×666, "Page 3 of 4" | 1332 = 2×666, "Page 3 of 4" | 708 = 2×354, "Page 3 of 6" |
| Previous | 666 | 666 | 354 |

Partial-drag settle at 1440, from 18% / 42% / 63% / 90% of a page:
resting positions 0 / 0 / 666 / 666, **drift 0 in all four cases**. A real wheel
flick over the page turns it and settles with drift 0. A 1440 → 1180 resize
re-anchors with drift 0. Reduced motion lands on 666 with no tween. The page
indicator matches the snapped page in every sample.

**Two adjacent bugs were fixed here as well.**

- The wheel-to-horizontal handler was a React `onWheel`. React routes wheel
  through a passive root listener, so its `preventDefault()` was ignored and a
  vertical wheel over the page scrolled the archive instead of turning the page.
  It is now a native non-passive listener on the body.
- The page keys were bound to `window` unconditionally, so Reader swallowed Page
  Up / Page Down for the whole document whenever a work was open. They now act
  only when the reading surface is the active context. Proven: with nothing
  focused, Page Down leaves `scrollLeft` at 0; with the body focused it turns
  exactly one page and Arrow Left returns to page one.

Touch keeps `touch-action: pan-x pan-y` and `overscroll-behavior-x: contain`, so
a horizontal drag turns pages and a vertical drag still scrolls the route.

## 14. Defect J — Focus mode and back-control reachability

**Root cause.** `.rd > * { z-index: 1 }` gives every shell row a z-index, which
makes `.rd-scroll` a stacking context at 1 and `.rd-chrome` one at 6. The Focus
layer's `z-index: 1200` was therefore scoped *inside* the z=1 context and could
never beat the mast, no matter how large it grew. The mast painted straight over
the Focus toolbar. The exit control stayed hit-testable only because the mast is
also made `inert` — invisible but clickable, which is the worst form of the
defect and exactly why a naive hit-test would have called it healthy.

**Correction.** The mast is demoted for the duration rather than the layer being
raised inside a context it cannot win:
`.rd:has(.rd-readerview.focus) .rd-chrome { z-index: 0 }`, plus
`.rd-scroll { overflow: hidden }` so the archive behind the modal has no second
scroll owner. The Focus toolbar is sticky inside the layer's own safe inset
(`max(14px, env(safe-area-inset-top))`), and the pager is a sticky full-bleed
footer so page state stays with the reader.

**Measured at 1440 / 1024 / 390:** layer z-index 1200; mast z-index 6 → **0**;
mast `inert` true; `.rd-scroll` overflow `hidden`; **no mast pixel paints in the
Focus toolbar band** at three sample points; the exit control is visible, inside
the viewport and hit-testable at its own centre; the toolbar is `position:
sticky`; the pager is present; `role="dialog"` and `aria-modal="true"`. After
scrolling 600px inside Focus the exit control is still on screen and hit-testable.

Escape and the Close control both exit, and both restore focus to the exact
trigger. On exit the mast returns to z-index 6, `inert` false, and `.rd-scroll`
to `overflow-y: auto`.

**Normal work route.** Clearance is structural, not an ad-hoc margin: `.rd-scroll`
is a sibling *below* the mast, not a scrolling box the mast floats over, so
content leaving the port is clipped and nothing can slide underneath. Measured at
1440 / 768 / 390 and depths 0 / 200 / 600: the scrollport never overlaps the
mast, clearance is ≥ 0 at every sample, the back control never paints in the mast
band, and it is hit-testable whenever it is inside the port.

## 15. Adjacent defects found and fixed

1. **Page-level horizontal overflow at 320 (real bug).** `.rd-work` used a bare
   `1fr` grid track, which keeps an `auto` minimum, so the row could not shrink
   below the min-content of its widest child. The discussion snippet is
   `white-space: nowrap`, making its min-content the entire comment: one
   realistic comment pushed the archive past the viewport
   (`.rd-scroll` scrollWidth 432 vs clientWidth 320). Fixed with
   `minmax(0, 1fr)` plus `min-width: 0` and `max-width: min(72ch, 100%)` on the
   preview. This was latent before the closeout fixture supplied a realistic
   comment length.
2. **Paper-mode contrast failure (real bug).** `.rd-alink` is worn by `<button>`
   elements and declared no `background`, so it kept the UA `ButtonFace` bed,
   which resolves to opaque black under `color-scheme: dark`. On the Ink canvas
   that is invisible; on the Paper reading bed it painted a black pill carrying
   slate ink at **2.31:1**. Fixed with `background: none`. Every other
   Reader control class was audited for the same pattern; `.rd-alink` was the
   only one.
3. **Class collision.** The noteboard heading reused `.rd-note-head`, which
   already belongs to the text-note *dialog* header, inheriting `padding: 14px
   18px` and a `border-bottom` and painting a stray divider under "Notes".
   Renamed to `.rd-nb-head`.
4. **Passive-wheel page turning** (§13).
5. **Global Page Up / Page Down hijack** (§13).
6. **Sticky Focus pager strip** painted only at measure width, leaving page text
   visible either side of its own background. Made full-bleed inside the focus
   inset.
7. **Stacked separator under the featured region** (§10).
8. **Settle-on-stall in the new paging logic** (§13) — found by the certification
   run itself, not by inspection, and fixed before the final state.

`display: contents` was deliberately *not* used for the checklist's `<li>`
elements — it is a known accessibility footgun for list items — so they are real
grid items and list semantics survive.

**Nothing crossing the authorization line was discovered.** No new database
authority problem, missing migration, cross-recipe architecture issue or security
problem was found, so nothing had to be escalated out of this pass.

## 16. Verification evidence

### One final end-to-end browser state

The closeout suite and every existing Reader suite were executed in one command
as the final action of the pass:

```
reader-closeout · reader-final-polish · reader-stabilization
reader-responsive-a11y · reader-phase5 · reader-participation
→ 214 passed (31.2m)
```

| Suite | Behaviours |
|---|---|
| Reader closeout (new) | 71 |
| Reader final polish | 58 |
| Reader stabilization | 40 |
| Reader responsive accessibility | 36 |
| Reader Phase 5 | 6 |
| Reader participation | 3 |
| **Total** | **214, all passing in the final state** |

Three earlier full runs were needed to reach it, and each one found something
real rather than being re-run until it agreed:

1. the first full floor (142/143) found the pre-existing Paper-mode `.rd-alink`
   contrast defect (§15.2) — fixed in source, not weakened;
2. the second (210/214) surfaced two closeout measurements that raced the
   projections they measured, plus two paging failures; the spec now waits for
   the works / featured / setup projections instead of assuming they arrived;
3. the third (211/214) isolated the remaining paging failures to a **real
   product defect in the settle logic** (§13) rather than to test timing — the
   most valuable finding of the certification pass;
4. the fourth, after that fix, is the 214/214 state above.

### Reader backend contracts

| Suite | Result |
|---|---|
| `readerShapeContract` | 60/60 |
| `readerShapeContractV2` | 10/10 |
| `readerMetadataContract` | 61/61 |
| `readerWorkAdapterContract` | 26/26 |
| `readerCanonicalRuntimeContract` | 16/16 |
| `readerCatalogCompilerContract` | 67/67 |
| `readerParticipationContract` | 11/11 |
| **Total** | **251/251** |

No disposable-PostgreSQL proof was required: this pass changed no backend,
database or authority code.

### Evidence captured

`docs/reports/self-verse-variant-layer/reader/reader-closeout-evidence/` holds
**85 measurement rows** (`measurements.ndjson`) and **20 screenshots**: Archive
at 1440 / 1280 / 1024 / 768 / 390 / 320; populated Notes at desktop and phone;
the compact topic rail at start and scrolled to the end; ordinary work rows with
the discussion preview; the work page at 1440 and 390; a long multi-page work at
page 1 and at a later snapped page; Focus at 1440 / 1024 / 390 with unobstructed
exit controls; and 200% zoom for both the archive and the work route.

## 17. Logic and integration invariants re-proved

- setup checklist completion count and action mapping (five done / one
  outstanding on the closeout catalog; "Publish first work" still opens the
  composer);
- Share Reader completion still recorded only after a successful share/copy
  (untouched);
- topic selection and filtering, including the empty-topic branch and "Clear
  filter";
- featured-first canonical ordering (`sortByPublished`) unchanged;
- Save / Unsave, profile overlay entry points, presence copy;
- discussion disabled / empty / populated render branches;
- discussion preview served by the existing batched projection with zero per-row
  queries;
- work deep links (`?work=9001` opens the reading surface directly);
- pager current/total correctness after resize;
- Focus exit and back navigation;
- owner-only edit/feature/archive controls, and a member seeing none of them
  after the recomposition while still receiving Featured and the compact rail —
  presentation is not privilege;
- no browser-supplied role string became authority: every capability still comes
  from `runtime.capabilities`.

## 18. Contract, Design Studio, build and lint stability

**No contract was edited.** Both hash suites pass and both digests still resolve:

- predecessor `sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9`
- successor `sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25`

The twelve-coordinate ledger is unchanged; there is no coordinate 13, no new
preset, and the six preset values were not touched. Everything this pass changed
— mast block-size, fixed section-heading typography, the section order, noteboard
chrome, the rail window, the page canvas and the paging geometry — falls under
the `mastGeometry`, `mastheadGeometry` and renderer-owned protected semantics the
contract already declares.

**One frozen-contract descriptor was checked and deliberately left alone.**
`readerShapeContract.mjs` justifies holding `top_mast.verseTitleColor` to the
4.5:1 normal-text floor because the mast title renders "at `clamp(23px, 1.9vw,
31px)` … BELOW the 24px large-text threshold at its phone floor". The ramp is now
`clamp(26px, 2.45vw, 36px)`, but the phone overrides still pin the title to 20px
and 18px, so the phone floor remains below 24px and the accessibility derivation
that comment states is unchanged. The digest is computed over the canonicalized
contract *data* (`contractHashInput.mjs`), not over source bytes, so the comment
is not hashed — it was nonetheless left unedited so the frozen module stays
byte-identical. **This is a stale comment, not a conflict**, and it is recorded
here rather than silently rewritten.

**Design Studio.** No Studio module, registry entry, control, preset, projection
or preview component was modified, so no preview asset needed regeneration.

Build / bundle / lint / diff results are recorded in §19.

## 19. Build, bundle, lint and diff

- **Production Vite build:** exit 0, **2,335 modules transformed**, built in
  21.7s. The only warnings are the pre-existing chunk-size advisories.
- **Bundle isolation:** no closeout fixture identity reaches the shipped bundle.
  `reader-stabilization`, `CLOSEOUT_WORKS` and the closeout topic names appear
  nowhere in `dist`. The only synthetic Reader strings in `dist` are the
  predecessor's deterministic Studio preview literals in
  `readerPreviewPrimitives-*.js`, which is reachable only through the lazy
  `DesignStudioRuntime` chunk and is not referenced by the entry chunk — the
  same single lazy Studio edge the predecessor recorded. This pass added nothing
  to it.
- **Scoped ESLint:** `src/blocks/features/readerArchiveBlock.jsx`,
  `src/blocks/features/reader/` and `src/designStudio/core/recipes/reader/` —
  **0 errors, 0 warnings**. (`tests/` is outside the ESLint configuration, as
  before.)
- **`git diff --check`:** clean across the whole tree.

## 20. Deployment, migration and live-mutation statement

No production migration was applied. The two Sol-authored migrations
(`2026-08-06_self_verse_membership_identity_authority.sql`,
`2026-08-06_reader_discussion_authority.sql`) remain unapplied, exactly as the
brief requires. No deployment, no Reader binding, no rotation, no seal, no live
data mutation, no commit and no push occurred. Every mutable environment used in
this pass was a synthetic browser fixture; no disposable PostgreSQL cluster was
needed because no backend or database logic was changed.

## 21. Remaining blockers

None from this pass. The release prerequisites recorded by the predecessor Sol
report (apply both migrations, run the invariant probe dry-run, deploy backend
then frontend, then optionally bind a Reader to the successor hash) remain the
owner-controlled sequence and are unchanged by this closeout.

Pre-existing repository debt that this pass deliberately did not touch, as
instructed: the repository-wide ESLint baseline (25 errors / 75 warnings in
unrelated files such as Collection Atlas, Grunge, FeedSection, `verseContext` and
the Vite config) and the generic backend confidence harness's 7/9, which assumes
a removed `backend-logic/migrations` directory.
