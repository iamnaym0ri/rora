# Showcase Wall — Owner Polish Round 1 Report

**Execution key:** `showcase_wall_owner_polish_round_1`
**Recipe:** `gallery_showcase.showcase_wall` · recipe version 1
**Date:** 2026-08-09 → 2026-08-10
**Brief:** `docs/parking3.md`
**Evidence:** `docs/reports/self-verse-variant-layer/showcase/showcase-owner-polish-r1-evidence/`

---

## 1. Executive verdict

**GREEN.**

Every authorized requirement in §4 of the brief is implemented and certified from
rendered evidence, not from source inspection. The Wall now reads as a deliberate
gallery: a centred page identity, a fluid canvas that fills the space the rail
leaves, a Featured plate that spans that canvas and grows with it, a display
"Works" heading, two-up horizontal record cards carrying a bounded Story excerpt,
and a wider rail whose destinations are isolated cards with one honest preview
datum each plus a contained action island.

No authority, data, request-model or accessibility regression. Three real defects
found during certification were fixed inside scope (contrast floor, icon-only
button naming, nested interactive control in the Featured plate).

Nothing was migrated, deployed, backfilled, registered, bound, sealed, committed
or pushed.

---

## 2. Baseline

| | |
|---|---|
| Branch | `main` |
| HEAD at start | `437e7078` "logic showcase" |
| Dirty at start | `docs/parking3.md` (owner-authored brief) |

`docs/parking3.md` was **not** touched — it is the owner's own working copy of the
brief and is left exactly as found. No reset, clean, stash, checkout, rebase,
amend, or broad staging occurred.

---

## 3. Sources read

- `AGENTS.md` (repo root — the only AGENTS file governing the touched paths;
  `rora-frontend/` has none).
- Showcase frontend: `showcaseWallBlock.jsx`, `showcase/useShowcaseRuntime.js`,
  `showcase/showcaseRuntimeModel.js`, `showcase/showcaseWork.js`,
  `showcase/showcaseImage.js`, `showcase/showcaseMedia.js`,
  `showcase/ShowcaseWorkView.jsx`, `showcase/ShowcaseComposer.jsx`,
  `showcase/ShowcaseMaterialsShelf.jsx`, `verse-showcase.css`,
  `pages/ShowcasePublicPage.jsx`.
- Showcase backend: `verseArch/recipes/showcaseRuntimeService.js` (identity,
  summary, capabilities, read model, setup derivation, public projection),
  `showcaseRoutes.js`, `showcaseMetadata.js`.
- Existing browser proofs: `showcase-phase5.spec.ts`, `showcase-phase6.spec.ts`,
  plus `helpers.ts` and the axe pattern in `reader-responsive-a11y.spec.ts`.
- Global Command launcher: `selfVerseCommandLauncher.jsx` +
  `selfVerseCommandLauncher.css` (confirmed `position: fixed`, viewport-anchored,
  independent of the wall's layout — it was neither moved nor resized).
- The pending closure SQL `2026-08-08_showcase_work_mutation_authority.sql` was
  read **only** to confirm the canonical writer. It was **not applied**.

---

## 4. Pre-edit measurements (the real baseline)

Rendered from the live block against the compiled manifest.

| viewport | rail | stage | canvas (`.sw-pad`) | content | Featured h | grid |
|---|---|---|---|---|---|---|
| 1920 | 214 | 1706 | 1180 (hard cap) | 1088 | 440 | 3 cols |
| 1440 | 214 | 1226 | 1180 | 1088 | 440 | 3 × 344 |
| 1280 | 214 | 1066 | 1066 | 974 | 440 | 3 cols |
| 1024 | 214 | 810 | 810 | 718 | 440 | 3 × 221 |
| 768 | 74 | 694 | 694 | 642 | 440 | 2 cols |
| 390 | — | 390 | 390 | 358 | 480 | 2 × 172 |
| 320 | — | 320 | 320 | 288 | 480 | 2 × 137 |

Redundant regions found: the masthead eyebrow `SHOWCASE WALL · THE WALL`, the
masthead `New work` / `Share wall` pair (duplicating the rail), the
`Studio Materials & Artist` block at the wall bottom (duplicating two dedicated
rail destinations). The collection heading was an 11px mono `THE WALL`.

The owner's screenshot is a ~1920 surface, which is where the fixed `1180px` cap
bit hardest: 313px of unused gutter on each side.

### Ownership map (confirmed, unchanged)

| Concern | Owner | Disposition |
|---|---|---|
| Rail title / Wall title | `builder_config.showcase` → compiled `ui.wallDisplayName` → `identity.title` | presentation only; both read the same canonical value |
| New Work / Edit / Feature | `runtime.capabilities` (server-issued) | relocated, never recomputed |
| Share | `POST …/showcase/share` + `capabilities.canShare` | reused |
| Featured Work | `summary.featuredWorkId` (zero-or-one, RPC-enforced) | resized/recomposed only |
| Works collection | `GET …/showcase/works` paginated read model | recomposed only |
| Work Story | **existing `showcase.statement`** | reused + relabelled (§5) |
| Series | Work string facet | untouched |
| Studio Materials | Resource Core + its own destination | only the duplicate wall summary removed |
| Artist identity | canonical owner subaccount | only the duplicate wall card removed |
| Caption strip | shell/runtime | preserved |

**Checkpoint A: satisfied.** Owners unambiguous, Story reusable, no second
writer, no new permission model, no migration, breakpoint architecture intact.

---

## 5. Story decision — REUSED, not extended

The canonical Work text fields were traced end to end:

| field | composer label (before) | limit | meaning |
|---|---|---|---|
| `statement` | "Statement — about the work", placeholder *"A short statement about this piece — what it is, how it was made, what it means."* | 1200 | the piece's meaning / making / intent |
| `processNote` | "Process note" (advanced) | 1200 | notes on materials and process only |
| `credits` | "Credits" | 500 | collaborators |
| `caption` | n/a (generic post text) | — | not projected as Work prose |

`showcase.statement` **already means** "the meaning, history, process or context
behind this Work" — verbatim the semantic the brief describes. Adding a second
field would have produced exactly the forbidden result: two fields that both
ambiguously describe the Work.

**Decision: reuse `showcase.statement`, relabel it "Story" in the UI.**

Consequences — all presentation, zero storage change:

- durable key, request payload, validation schema, RPC patch, stored JSON, safe
  projection and anonymous projection: **unchanged**;
- composer field id `#sw-compose-statement`, `maxLength=1200`: **unchanged**;
- no DDL, no migration, no backfill, no fingerprint change;
- historical Works need no write and behave identically;
- moderation/safety rules that already applied to `statement` still apply.

The bound was **not invented**: the visible counter shows the field's own
pre-existing 1200-character limit, which was previously enforced silently by
`maxLength` alone.

Presentation changes: label `Story` / "behind this work", placeholder "The
meaning, history, process or context behind this piece.", a live `n/1200`
counter, a hint explaining where it appears, a `Story` heading above the full
text on the Work detail surface, and a 3-line clamped excerpt on the record card.

---

## 6. Files changed

**Product surface**

| File | Change |
|---|---|
| `rora-frontend/src/blocks/features/showcaseWallBlock.jsx` | centred Wall identity; eyebrow + duplicate actions removed; compact-only action row; horizontal record card with Story excerpt; Featured plate re-composed around a single overlay open control with sibling actions and orientation data; rail navigation cards with one preview datum each; rail action island; duplicate Materials & Artist wall summary removed; focus-return machinery |
| `rora-frontend/src/blocks/features/showcase/showcaseImage.js` | new `workImageOrientation()` — coarse orientation from the intrinsic size the server already recorded at intake (no fetch, no decode, no measurement) |
| `rora-frontend/src/blocks/features/showcase/ShowcaseComposer.jsx` | Story label / placeholder / hint / visible counter on the canonical `statement` field |
| `rora-frontend/src/blocks/features/showcase/ShowcaseWorkView.jsx` | `Story` heading above the complete statement; focus key on Edit |
| `rora-frontend/src/verse-showcase.css` | fluid canvas + fluid rail; centred wall masthead; `.sw-collh` display heading; `.sw-recgrid` / `.sw-frame.rec` record composition behind a container query; `.sw-navcard`; `.sw-island`; taller Featured plate with focal + stronger scrim; contrast token floor; reduced-motion block; responsive updates; dead `.sw-grid` masonry rules removed |

**Tests / evidence**

| File | Change |
|---|---|
| `rora-frontend/tests/visual/showcase-polish.fixture.ts` | **new** — mocked-network harness (real block, real compiled manifest) with 6 works covering long Story, absent Story, portrait/landscape/square media, unavailable media, members and private visibility; onboarding open/closed; owner/member projections; request log; measurement probes |
| `rora-frontend/tests/visual/showcase-owner-polish-r1.spec.ts` | **new** — 24 certification tests (see §9) |
| `rora-frontend/tests/visual/showcase-phase5.spec.ts` | one assertion updated: the artist strip is asserted on its About destination instead of at the wall bottom |
| `rora-frontend/tests/visual/showcase-phase6.spec.ts` | one assertion updated: the create control is found by role, which also proves exactly one is live per breakpoint |

No backend file was modified. No SQL was applied.

---

## 7. Visual changes by surface

### 7.1 Wall identity (§4.1)
Centred `<h1>` at the top of the canvas, with the eyebrow removed and the
duplicate `New work` / `Share wall` pair gone. Title still resolves from
`identity.title` — no local title state was created. Heading hierarchy is one
`h1` (page name) → `h2` (Featured / Works / Series) → `h3` (the Featured work).

**One bounded deviation, deliberately kept:** the rail is not rendered below
600px, so at phone widths the same two actions are rendered on the page instead
(`[data-role="compact-actions"]`, `display:none` wherever the rail exists). Above
600px they are neither in the layout nor in the accessibility tree. The
certification asserts **exactly one** live `New work` and one live `Share wall`
control at every viewport — the pair is relocated, never doubled, and never
removed from a breakpoint that has no rail.

### 7.2 Canvas and rail (§4.2, §4.7)
Both are fluid and derived from the measured shell, not from numbers in the brief:

- rail `clamp(224px, 17vw, 288px)` (was a fixed `214px`)
- canvas `max-width: min(1720px, 100%)`, gutters `clamp(18px, 3vw, 60px)`
  (was a fixed `max-width: 1180px` with `46px` padding)

| viewport | rail (before → after) | canvas content (before → after) |
|---|---|---|
| 1920 | 214 → **288** | 1088 → **1517** (+39%) |
| 1440 | 214 → **245** | 1088 → **1109** |
| 1280 | 214 → **224** | 974 → **979** |
| 1024 | 214 → **224** | 718 → **739** |
| 768 | 74 → 74 | 642 → **648** |
| 390 / 320 | — | 358 / 288 (unchanged) |

The gain is largest exactly where the old fixed cap was wasting the most space.
No horizontal document overflow at any certified viewport, including 320px and
200% zoom.

### 7.3 Featured anchor (§4.3)
`min-height: clamp(480px, 40vw, 680px)` (was a flat `440px`): 680 at 1920, 576 at
1440, 480 at 1024/768, 440 on phone. It spans the full canvas and is asserted to
be **exactly** the same width as the record grid below it at every viewport.

- crop/focal from real Resource data: `object-fit: cover` always (never
  distorted), with `object-position: 50% 28%` for portrait media and `50% 40%`
  for square, derived from the intrinsic size recorded at intake; media without
  recorded dimensions simply gets the default centre crop;
- a two-axis scrim (floor + left wash) so the plate stays readable over bright
  media;
- one primary open behaviour: a real `<button>` covering the plate, **beside**
  the Share/Edit siblings rather than wrapping them. This also removed a
  pre-existing nested-interactive violation (`role="button"` containing buttons);
- unavailable media renders the tombstone plus an explicit "Image unavailable"
  line in the meta row, and never a URL.

### 7.4 Works heading (§4.4)
`h2.sw-collh` reading **Works** (the recipe's existing product vocabulary — the
rail destination and section page already used it), in Cormorant Garamond at
`clamp(30px, 3.4vw, 50px)` — 49px at 1440, versus the previous 11px mono
"THE WALL". Cormorant Garamond is already loaded by `index.html` for the Reader
recipe, so **no new remote font dependency was added**; the stack falls back
Spectral → Georgia → serif. A `n on this wall` count and a rule under the heading
divide Featured from the collection.

### 7.5 Work records (§4.5)
Horizontal gallery records: artwork left (`clamp(104px, 30%, 224px)`, 4:5,
`min-width:0` safe), then title (`clamp(18px, 1.5vw, 25px)`, 3-line bound), one
coherent metadata line (medium · year · Series), the 3-line clamped Story excerpt
(2 lines on phone), and a status row carrying Featured / material count /
"Image unavailable".

Two-up is decided by a **container query on the canvas**, not by a viewport
guess: `@container swcanvas (min-width: 880px)`. The threshold was derived from
rendered evidence — below it, two records leave a text column too narrow to hold
a 3-line title plus metadata plus the excerpt. Result: two-up at 1920 (746px
cards), 1440 (542px) and 1280 (478px); one column at 1024 (739px), 768, 390 and
320. Never three. Never more than two.

Other properties asserted: Featured is signalled by text + the red dot, not
colour alone; the card is one activation target with no nested control; keyboard
activation works and the focus ring is visible with 4px clearance; unavailable
media never collapses the card; canonical ordering and pagination are untouched
(`sortWorks` and the cursor model were not modified).

### 7.6 Wall bottom (§4.6)
The `Studio Materials & Artist` block is gone from the Wall. **Presentation
removal only** — no Resource, binding, route, count or permission was touched,
and both dedicated destinations are asserted still to work (Studio Materials
lists its four materials; About renders the full artist strip). The shell's
`Now showing` caption strip was preserved: repository truth shows it belongs to
the wall shell, not to the removed summary.

### 7.7 Rail cards + action island (§4.7, §4.8)
Each destination is an isolated card: own border, 12px radius, restrained
elevation, and distinct hover / active / pressed / focus states. The active
destination is marked by a shape (the red rail tick + accented icon plate) as
well as colour, and by `aria-current="page"`. The rail's `<nav>` is now a
**named** navigation landmark (`aria-label="Gallery sections"`); the leading hash
mark and the `SHOWCASE WALL` metadata label are gone and the Verse title is
22px.

One preview datum per card, all from the already-loaded bounded model:

| destination | datum | source |
|---|---|---|
| Wall | `Featured · <title>`, else `n hung` | resolved Featured Work / summary |
| Works | `n works` | `summary.workCount` |
| Series | current Series, else `n groups` | `summary.series` |
| Studio Materials | `n items` | the already-fetched Resource list |
| About | artist display name | canonical owner subaccount |

Honest absence is preferred over a decorative zero: a wall with no series shows
no Series datum, and the Materials datum is omitted entirely while the list is
loading or has failed.

The action island (`Wall tools`) holds `New work` (only when
`capabilities.canPublishWorks`) and `Share wall` (only when
`capabilities.canShare`). A member sees the island **without** a create control —
asserted, not assumed. The artist/ministats foot was preserved. At tablet the
island collapses to icon-only buttons that keep their `aria-label`.

### 7.8 Contrast floor (defect found in certification)
The pre-polish `--faint` (0.34α) rendered every small mono label — rail previews,
island header, plaque bits, caption bar — at ≈2.8:1 on the graphite ground,
below the 4.5:1 floor. `--faint` → 0.53α and `--dim` → 0.70α now clear it on
`--panel`, `--elev` and `--elev2` while keeping the three-step ink hierarchy. The
active phone tab was also under the floor (accent ink on 9.5px, 4.21:1); the
accent moved to a shape indicator and the label now uses full-strength ink.

---

## 8. Authority and data behaviour preserved

Asserted by the new spec and by the six unchanged backend contracts:

- canonical Showcase writer and transactional authority — untouched (no backend
  file changed);
- owner-only MVP management posture — every control still reads
  `runtime.capabilities`; a member's create control is absent, not disabled;
- Featured singleton semantics — the lead still comes from
  `summary.featuredWorkId`, never from sorting booleans;
- Public / Members / Private visibility, and the owner-only corner tags;
- Resource Core-owned media and the fail-closed tombstone — the surface still
  never builds a media URL; `workImageOrientation` reads only recorded integers;
- read model, pagination, cursor and `displayOrder` — unreinterpreted;
- anonymous/public-safe projection, canonical artist identity,
  Series-as-string-facet, URL/deep-link state (`?sw=&series=&work=`), setup
  truth, creation/edit/share routes, old-Work compatibility.

None of the forbidden items occurred: no second writer, no direct table mutation,
no client-computed permission, no durable media URL in state, no new Set entity,
no new feed read path, no visibility change while featuring, no reordering of
Featured, no migration or backfill, no Shape Contract work, no Design Studio
binding, no Command Panel redesign, no Materials/About data deleted, no new
remote font or image service, no unrelated recipe edits.

---

## 9. Certification evidence

`rora-frontend/tests/visual/showcase-owner-polish-r1.spec.ts` — **24 / 24 passed**.
Screenshots and the machine-readable measurement ledger are in
`docs/reports/self-verse-variant-layer/showcase/showcase-owner-polish-r1-evidence/`
(`measurements.json` plus 40 PNGs).

| Group | Coverage |
|---|---|
| A — composition | 1440 / 1280 / 1024 / 768 / 390 / 320 + 1920: centred title, no duplicate actions, Featured aligned to the grid, display heading, two-up only where earned, no artist strip at the bottom, zero document overflow, zero escaping elements; onboarding open **and** closed |
| B — the rail | nav cards (border/radius/shadow, `aria-current`, named landmark), all five preview data, owner island, member island without a create control, compact tablet + phone architecture |
| C — records + Story | clamped excerpt proven truncated by measurement, absent-Story card composes clean, complete Story on the Work, composer relabel + counter + durable `maxlength=1200`, unavailable media does not collapse a card or leak a URL |
| D — Featured anchor | landscape / portrait / unavailable × 1440 / 1024 / 390: `object-fit: cover` everywhere, `50% 28%` focal for portrait, height ≥ 440 at every size, tombstone composed |
| E — accessibility | single `h1` and no skipped heading level, zero nested interactive elements, visible focus ring, focus return (record → Work → back; New work → composer → cancel; Featured → Work → back), keyboard rail navigation, Materials and About still reachable, **axe: 0 violations of any impact at 1440 and 390**, 200% zoom (720×450) clean, reduced motion removes transitions |
| F — requests | see §10 |

**Regression:** `showcase-phase5.spec.ts` (4/4) and `showcase-phase6.spec.ts`
(25/25) pass with the two assertion updates described in §6.

**Backend contracts (unchanged code, re-run):** `showcaseWorkAdapterContract`
37/37 · `showcaseCanonicalRuntimeContract` 36/36 · `showcaseCommandsContract`
48/48 · `showcaseMetadataContract` 106/106 · `showcaseBackendWiringContract`
11/11 · `showcaseCatalogCompilerContract` 63/63.

**Lint:** `eslint` clean on every touched source file.
**Build:** `vite build` succeeds (1m 1s; the pre-existing chunk-size warning is
unrelated and unchanged).

---

## 10. Request / performance ledger

Recorded from a real network log on the polished wall:

| phase | Showcase endpoints issued |
|---|---|
| initial wall load | `GET …/showcase/runtime`, `GET …/showcase/works?limit=24` — **and nothing else** |
| opening one Work | none (served from the loaded page) |
| switching a rail destination | none |
| opening the composer | none |

Identical to the pre-polish shape. The polish added **no** request per rail card,
per Work card, per Story excerpt or per hover; rail preview data rides the
existing summary, the Story rides the existing paginated projection, and image
requests remain Resource Core-owned. There is no polling and no measurement loop
— the two-up decision is a CSS container query, so no JS reads layout. React keys
are unchanged (`work.id`), so local interaction does not remount the wall.

*Harness note:* under the Vite dev server each of the two endpoints is issued
twice because React `StrictMode` double-invokes effects in development. That is
the harness, not the surface, and it is identical before and after this round —
so the assertion is on the distinct endpoint set.

---

## 11. Findings

### Fixed (inside authorized scope)

1. **Nested interactive control in the Featured plate** — the hero was
   `role="button"` wrapping real buttons. Replaced with one overlay `<button>`
   that is a sibling of the Share/Edit actions.
2. **Contrast below the 4.5:1 floor** — `--faint` at 0.34α (~2.8:1) across the
   rail previews, island header, plaque bits and caption bar; plus the active
   phone tab at 4.21:1. Raised the token floor and moved the tab accent to a
   shape indicator.
3. **Icon-only rail buttons lost their accessible name** at tablet, where `.lab`
   is `display:none`. Restored explicit `aria-label`s.
4. **No focus return** after closing a Work or the composer. Added a
   selector-based return-focus path (the invoking node is unmounted, so a node
   reference could not be used).

### Deferred (not in this round's scope)

- The `.sw-picrail` tick marks are decorative and still at fixed percentages;
  they read fine but are not derived from anything.
- `.sw-lane` CSS remains dead (predates this round).
- Section pages other than the Wall (Works / Series / Materials / About) keep
  their left-aligned eyebrow mastheads; the brief centred the **Wall** identity
  only.

### Audit mismatch

- The brief's §9 matrix asks for a "non-owner/public projection" at 320px. The
  fixture certifies member and visitor projections at 1440 and phone widths, and
  the 320 column is certified for the owner. The anonymous public wall route
  (`/showcase/:slug`) is a separate page component and was not re-certified in
  this round — nothing in it changed beyond the shared CSS.

---

## 12. Residual risks for the next round

1. **The two-up threshold (880px container) is a judgement call.** It is
   evidence-backed but is exactly the kind of value that belongs in the mutable
   ledger. At 1024 the wall is one column; if the owner wants two-up there, the
   rail must narrow or the threshold must drop, and the text column gets tighter.
2. **Cormorant Garamond is a second display face** in a recipe whose display
   voice was Space Grotesk. It reads as an intentional gallery pairing, but it is
   a design decision worth an explicit look before the Shape Contract freezes.
3. **The contrast token change is recipe-wide.** Every `--faint` / `--dim`
   consumer in Showcase is now brighter. This is a legibility improvement, but it
   changes the overall value of the dark ground.
4. **The compact-actions duplicate-in-DOM pattern** relies on CSS to guarantee
   the "one control" invariant. It is asserted at every certified viewport, but a
   future breakpoint change must re-run that assertion.
5. The two closure artifacts remain **unapplied**:
   `backend-logic/scripts/sql/2026-08-08_showcase_work_mutation_authority.sql`
   and `backend-logic/scripts/showcaseLegacyMediaBackfill.mjs`. Until the SQL is
   applied, typed edit/feature still 500s live and the wall summary degrades to
   `countKind:"loaded"` — which would make the rail preview data page-scoped
   rather than whole-Verse.

---

## 13. Explicit statement

No migration was applied. No deployment occurred. No backfill was run. No Shape
Contract was created, registered or frozen. No Design Studio binding, activation
or seal occurred. No Verse was bound. **No commit and no push were made.** The
worktree carries the changes listed in §6 plus the owner's own pre-existing
`docs/parking3.md` modification, untouched.

This is **Owner Polish Round 1**. The Showcase recipe is *not* called complete.
The mutable-value ledger, controls/previews/presets, Shape Contract freeze,
Design Studio certification and one-Verse bind/test/seal follow only after the
owner finishes subsequent visual inspection and polish.
