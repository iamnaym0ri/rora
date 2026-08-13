# Showcase Wall — Owner Polish Phase Closure

**Recipe:** `gallery_showcase.showcase_wall` · recipe version 1
**Phase:** Owner Polish, Rounds 1–5
**Dates:** 2026-08-09 → 2026-08-11
**Baseline HEAD:** `437e7078` (unchanged — nothing committed)
**Predecessor:** Showcase Logical Authority Closure (2026-08-08, GREEN)
**Successor:** Design Studio integration

---

## 1. Verdict

**GREEN — the polish phase is closed and the recipe is ready for the Design
Studio sequence.**

Five rounds ran against real rendered behaviour, not source inspection. Every
surface in the recipe was recomposed, one new capability (per-Work discussion)
was added on shared authority, one shared cross-recipe primitive was extracted
(the Verse task celebration), and the whole thing certifies at **130/130 browser
tests** with **zero serious/critical accessibility violations**.

Two items block *full production* readiness, both deliberate and both unchanged
since they were introduced:

| Item | State | Effect |
|---|---|---|
| `2026-08-10_showcase_discussion_authority.sql` | authored, proven 18/18 on a disposable cluster, **unapplied** | reading a thread works live; **posting a comment fails** |
| `2026-08-08_showcase_work_mutation_authority.sql` | from logical closure, **unapplied** | typed edit/feature 500s; wall summary degrades to `countKind:"loaded"` |

Neither is a defect in this phase's work. Both are release gates the owner opens.

---

## 2. Round-by-round

Full detail lives in the per-round reports; this is the shape of each.

### Round 1 — the gallery recomposition
[`showcase-owner-polish-round-1-report.md`](showcase-owner-polish-round-1-report.md)

Centred Wall identity, a fluid canvas replacing a hard `1180px` column (+39%
usable width at 1920), a fluid rail, an enlarged Featured anchor, a display
"Works" heading, two-up records, rail navigation cards with honest preview data,
and a capability-driven action island. The duplicate Materials & Artist wall
summary was removed.

**The decision that mattered:** *Story* is the **existing** `showcase.statement`
relabelled — not a new field. It already meant "what this piece is, how it was
made and what it means", so adding a second field would have produced two fields
that ambiguously describe the same Work. Zero schema, RPC or migration change.

### Round 2 — image-led plates and the Work discussion
[`showcase-owner-polish-round-2-report.md`](showcase-owner-polish-round-2-report.md)

The titled Home Rail with merged artist identity, the **one shared
`ShowcaseWorkPlate`** driving every collection, an artwork-dominant Work detail
with borderless metadata, a full-page About profile, and the per-Work discussion.

**The decision that mattered:** the discussion reuses the canonical shared
`rora_comments` store, the shared moderation hooks and the shared block lists.
Only the RPC/service/route layer is Showcase's own, because that layer is
recipe-scoped by design in this codebase. There is deliberately **no per-Work
discussion flag** — eligibility is the Work's own visibility, which is what makes
"every existing Work has a valid empty thread, no backfill" literally true.

### Round 3 — the owner's first visual pass
[`showcase-owner-polish-round-3-report.md`](showcase-owner-polish-round-3-report.md)

Setup checklist → floating bubble opening a horizontal task rail; IBM Plex Sans
for the rail; the Artist destination renamed and unbordered with a large
portrait; shorter plates; `<displayName>'s Works`; a left→right shadow ramp;
Series as playlist racks with their own page; an even Work-detail frame; the
Story in its own scrollable reading panel.

### Round 4 — the reels and the shared celebration
[`showcase-owner-polish-round-4-report.md`](showcase-owner-polish-round-4-report.md)

The picture rail removed; Featured → **Featuring** with an empty state; the
**2×2 sliding reel** replacing the wrapping grid across the wall, the Works
destination and an opened Series; empty states with authority-gated create; the
renamed onboarding task list.

**The decision that mattered:** the task celebration became a **shared,
dependency-free module** wired into all four Verse checklists (Channel Hub,
Reader, Collection Atlas, Showcase), celebrating only a genuine `false → true`
transition so a page load never celebrates old work.

### Round 5 — profile islands, deeper shade, and view counts
*(this report)*

- **Biography isolated** — the Artist page is now three bordered islands
  (Biography, About this wall, In this gallery), each with its label riding the
  island's top edge.
- **Plate shadow deepened** — the ramp runs `0.10α → 0.89α` (was `0.02 → 0.76`),
  keeping the smooth edgeless falloff.
- **Discussion confirmed per Work**, verified from rendered behaviour: two
  different Works each open their own board, addressed by their own id.
- **View count added** — see §4.

---

## 3. What the recipe is now

| Surface | Composition |
|---|---|
| Home Rail | static heading, five destination cards sized by share of available height, one honest preview datum each, Artist identity card, capability-driven Wall-tools island |
| Wall | centred Verse title, **Featuring** section with empty state, 2×2 sliding Works reel, Series playlist rack |
| Works | the same reel and the same shared plate |
| Series | playlist rack → its own page → the same plate → the ordinary Work surface |
| Work detail | artwork-dominant and aspect-aware, Story in a scrollable panel, quiet `<dl>` metadata, materials as references, **discussion beneath**, view count on the plaque |
| Artist | full-page profile in three islands |
| Studio Materials | Resource Core-backed, 44px targets, real filter semantics |
| Composer | page identity, guidance, grouped fields, required/optional distinction |
| Motion | one `sw-enter` stage animation, killed by reduced motion |

---

## 4. The view counter

`rora_posts.view_count` and the `record_post_view` RPC **already existed and are
applied in production** — the rest of the app uses them. Showcase therefore adds
**no counter, no column and no migration**; it reuses the shared primitive, the
same way the discussion reuses `rora_comments`.

- A view is recorded **only** by an explicit `POST …/works/:workId/view` when a
  Work detail opens. Listing a collection never moves a counter.
- Gated by `fetchWorkRow`, so a Work the viewer may not read cannot have its
  count moved and a cross-Verse id is indistinguishable from a missing one.
- Deduped by the shared function, plus once-per-Work-per-session on the client.
- The server's returned count is the number displayed.

The canonical runtime contract's "reads have no side effects" rule was
**tightened, not relaxed**: it now asserts per read function
(`listShowcaseWorks`, `getShowcaseRuntimeProjection`, `getShowcaseWork`,
`getPublicShowcaseWall`) that none of them records a view, and separately asserts
the write path uses the shared primitive.

---

## 5. Files changed

**New — product**

| File | Purpose |
|---|---|
| `showcase/ShowcaseWorkPlate.jsx` | the one shared image-led Work plate |
| `showcase/ShowcaseDiscussion.jsx` | Showcase-skinned discussion presentation |
| `showcase/ShowcaseAbout.jsx` | full-page artist profile |
| `src/utils/verseTaskCelebration.js` | **shared across recipes** — toast + confetti + the completion watcher |
| `scripts/sql/2026-08-10_showcase_discussion_authority.sql` | the one additive write function (**unapplied**) |

**Changed — product**

`showcaseWallBlock.jsx` · `showcase/ShowcaseWorkView.jsx` ·
`showcase/ShowcaseComposer.jsx` · `showcase/useShowcaseRuntime.js` ·
`showcase/showcaseRuntimeModel.js` · `showcase/showcaseImage.js` ·
`verse-showcase.css` · `verseArch/recipes/showcaseRuntimeService.js` ·
`verseArch/recipes/showcaseRoutes.js`

**Changed — other recipes** (celebration wiring only)

`ownerSetupBlock.jsx` (Channel Hub) · `readerArchiveBlock.jsx` (Reader) ·
`collectionAtlasBlock.jsx` (Collection Atlas)

**New — tests**

`showcase-polish.fixture.ts` · `showcase-owner-polish-r1…r4.spec.ts` ·
`showcaseDiscussionContract.mjs` · `showcaseDiscussionPgProof.mjs` ·
`verseTaskCelebrationContract.mjs`

---

## 6. Certification

| Suite | Result |
|---|---|
| Showcase browser suites (r1–r4 + phase5 + phase6) | **130 / 130** |
| `showcaseDiscussionPgProof.mjs` (disposable PostgreSQL) | 18 / 18 |
| `showcaseDiscussionContract.mjs` | 14 / 14 |
| `showcaseCanonicalRuntimeContract.mjs` | 36 / 36 |
| `verseTaskCelebrationContract.mjs` | 10 / 10 |
| `showcaseWorkAdapterContract` · `showcaseMetadataContract` · `showcaseBackendWiringContract` · `showcaseCommandsContract` · `showcaseCatalogCompilerContract` | 37/37 · 106/106 · 11/11 · 48/48 · 63/63 |
| eslint (touched files) · `vite build` | clean · succeeds |

**axe: zero serious/critical violations** on the wall, the Work detail with a
populated discussion, the Series page and the wall with the task list open, at
1440 and 390. No document overflow and no escaping element at 1920, 1440, 1280,
1024, 768, 390 or 320, or at 200% zoom.

**Request bounds:** wall load = 2 endpoints. Opening a Work = 1 bounded
discussion read + 1 view write. About / Materials / Series / composer = 0.
Nothing per plate, per rail datum, per Story excerpt, per comment or per author.

---

## 7. Handoff to Design Studio — the mutable-value ledger

The polish briefs deliberately deferred the ledger so it would be built from
implementation truth. These are the values as they actually ship, with the ones
worth exposing marked.

### Typography roles

| Token | Value | Role | Ledger? |
|---|---|---|---|
| `--gal` | `"Cormorant Garamond", "Spectral", Georgia, serif` | gallery display: Verse title, section headings, Home Rail, artist name | **yes** |
| `--disp` | `"Space Grotesk", "Inter", system-ui` | Work titles, plate titles, numerals | **yes** |
| `--nav` | `"IBM Plex Sans", "Inter", system-ui` | rail labels, form labels, fact values | **yes** |
| `--read` | `"Newsreader", "Spectral", Georgia, serif` | Story prose | **yes** |
| `--serif` | `"Spectral", Georgia, serif` | secondary prose, biography | maybe |
| `--mono` | `"JetBrains Mono", ui-monospace` | metadata, kickers, counts | maybe |
| `--ui` | `"Inter", system-ui` | generic chrome | no |

All four display faces are **already loaded** by `index.html` for other recipes —
no new remote font was added anywhere in this phase.

### Scale and layout

| Token | Value | Notes |
|---|---|---|
| `--sw-rail-w` | `clamp(240px, 18.5vw, 320px)` | **ledger candidate** |
| `--sw-rail-gap` | `10px` | |
| `--sw-canvas-max` | `1720px` | **ledger candidate** |
| `--sw-gutter` | `clamp(18px, 3vw, 60px)` | |
| `--sw-plate-ratio` | `16 / 10` | **ledger candidate** — the most opinionated value in the recipe |
| `--sw-plate-ratio-tall` | `4 / 5` | phone |
| `--sw-plate-radius` | `16px` | **ledger candidate** |
| `--sw-panel-radius` | `14px` | |

### Surface and ink

| Token | Value |
|---|---|
| `--bg` / `--wall` / `--panel` / `--elev` / `--elev2` | `#0b0b0d` / `#0d0d10` / `#111115` / `#17171c` / `#1f1f27` |
| `--tx` / `--dim` / `--faint` / `--chalk` | `#ecebe6` / `0.70α` / `0.53α` / `#e3e0d6` |
| `--line` / `--lineS` / `--lineXS` | `0.085α` / `0.17α` / `0.04α` |
| `--dot` (accent) | `var(--rora-accent, #cf4a3a)` — **already owner-overridable** |

⚠️ **`--dim` and `--faint` are contrast-critical.** They were raised from
`0.60/0.34` to `0.70/0.53` in Round 1 specifically to clear the 4.5:1 floor on
this graphite ground. Any Studio control that exposes them must enforce a
contrast floor, or the recipe silently regresses to ~2.8:1 on every small mono
label.

### Motion, focus and touch

| Token | Value | Notes |
|---|---|---|
| `--sw-motion` | `180ms` | **ledger candidate** |
| `--sw-ease` | `cubic-bezier(.22,.61,.36,1)` | |
| `--sw-focus` / `--sw-focus-w` | `var(--dot)` / `2px` | ⚠️ contrast-critical |
| `--sw-tap` | `44px` | ⚠️ **floor, not a preference** |

### Values that are NOT tokens but behave like them

Worth deciding before the Shape Contract freezes, because they are currently
literals:

1. **The two-up container threshold** — `@container swcanvas (min-width: 880px)`.
2. **The plate shadow ramp** — nine stops, `0.10α → 0.89α`, `100deg`.
3. **The reel order rule** — `[0,2,1,3, …rest]` for column-major fill.
4. **The Story panel cap** — `max-height: min(46vh, 520px)`.
5. **The Featured plate height** — `clamp(480px, 40vw, 680px)`.

---

## 8. Design Studio integration — what it must respect

These are the invariants the polish phase established. A Studio coordinate that
can break one of them is a coordinate that should not exist.

1. **Authority is server-issued.** Every management control renders from
   `runtime.capabilities`. No Studio value may make a control appear.
2. **One shared plate.** The Wall, Works and Series render through
   `ShowcaseWorkPlate`. A per-surface style coordinate would reintroduce drift.
3. **Contrast floors.** `--dim`, `--faint`, `--sw-focus` and the plate scrim all
   sit on measured 4.5:1 decisions.
4. **`--sw-tap: 44px` is a floor.**
5. **Reduced motion must survive.** `--sw-motion` may change; the
   `prefers-reduced-motion` block that zeroes it must not become bypassable.
6. **Story is `showcase.statement`.** A label coordinate is fine. A second field
   is not.
7. **Discussion eligibility is Work visibility.** No Studio toggle should imply a
   per-Work discussion flag — that would reintroduce the backfill this phase
   avoided.
8. **The celebration is shared.** `verseTaskCelebration` is used by four
   recipes; Showcase-specific styling of it would break the other three.

---

## 9. Residual items

1. **Both migrations are unapplied** (§1). Applying the discussion SQL is what
   turns comment posting on.
2. **The Works destination is a horizontal reel.** Fine at six works; worth a
   look at 25+, which the evidence matrix does not yet cover.
3. **Anonymous discussion reads are not exposed** — the shared authority has no
   anonymous read primitive. A public wall shows no thread rather than a guessed
   one.
4. **Comment edit/delete and in-thread moderation** are absent because no server
   descriptor exists for them yet. Moderation runs server-side through the shared
   hook.
5. **Cormorant Garamond now carries four roles.** Deliberate, but the first thing
   to look at if the Studio's typography controls feel constrained.
6. **The floating task bubble** reserves a band at the top of the canvas; content
   still scrolls beneath it.

---

## 10. Explicit statement

Across all five rounds: no deployment, no live migration, no backfill, no
contract registration, no Design Studio binding, no seal, **no commit and no
push**. HEAD remains `437e7078`. The worktree carries the changes in §5 plus the
owner's own `docs/parking3.md`.

The recipe is **not** frozen. The next sequence is: mutable-value ledger (§7) →
controls / previews / presets → Shape Contract freeze → Design Studio
certification → one-Verse bind, test and seal → fleet binding.
