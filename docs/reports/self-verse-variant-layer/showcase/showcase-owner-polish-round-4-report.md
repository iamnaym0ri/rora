# Showcase Wall — Owner Polish Round 4 (+ the shared Verse task celebration)

**Recipe:** `gallery_showcase.showcase_wall` · recipe version 1
**Date:** 2026-08-11
**Source:** owner's notes on five screenshots of the live Verse
**Predecessors:** Owner Polish Rounds 1–3, all GREEN and uncommitted
**Evidence:** `docs/reports/self-verse-variant-layer/showcase/showcase-owner-polish-r4-evidence/`

---

## 1. What was asked, and what was done

| # | Ask | Result |
|---|---|---|
| 1 | Reduce the side padding on the Work; make it even all around | The alcove now **hugs its frame** (`width: fit-content`) with one `clamp(12px,1.1vw,20px)` surround, so all four gaps agree within 1px instead of leaving wide sides and thin top/bottom. |
| 2 | An empty state when the artist has no featured work | `[data-role="featured-empty"]` — the **Featuring** heading still leads the section, then the absence is stated. The owner gets a "Choose a work" route to the Works destination; a visitor gets the statement with no control. |
| 3 | The top bar is messy — remove the top divider | `.sw-picrail` is gone entirely: the line, its three tick marks and its works count. |
| 4 | Remove the meaningless metadata beside it, and the one at the divider's far left | Both gone — the `N WORKS` label and the `THE LEAD WORK` caption. |
| 5 | Featured → **Featuring** | Renamed on the wall. |
| 6 | Increase the Verse title once more | `clamp(46px,6.4vw,92px)` → **`clamp(54px,7.6vw,116px)`**. |
| 7 | Works occupy 2 rows × 2 columns; 1-2 top, 3-4 bottom, then alternating; rows slide like a slideshow showing the next two exactly | The **2×2 reel**. Placement is asserted from the rendered grid: 8101/8102 top, 8103/8104 beneath, 8105 top, 8106 bottom. `scroll-snap-type: x mandatory` with per-column snap points, so one scroll advances exactly one column — one new pair. |
| 8 | Series rows below the works, same 2 rows × 2 columns | The Series rack moved **below** the works collection and now rides the same reel. |
| 9 | Empty states for both, with a + button to the create page | One shared `[data-role="collection-empty"]`, used by Works and Series. The `+ New work` button opens the composer and appears **only** when the server says the viewer may publish. |
| 10 | Onboarding task list: rename, larger heading, circular centred × | Heading reads **Onboarding task list** at 12px (was 10px). The close is a 28px circle with the glyph centred within 1px on both axes. |
| 11 | A toast + confetti when a task is completed, global across Channel Hub, Reader and Showcase | `rora-frontend/src/utils/verseTaskCelebration.js` — see §2. |

---

## 2. The shared celebration

One module, four consumers: Channel Hub's `ownerSetupBlock`, Reader's
`readerArchiveBlock`, Collection Atlas's setup strip and Showcase's onboarding
rail all drive the same thing, asserted by contract.

**It is dependency-free on purpose.** The burst is ~26 absolutely positioned
nodes driven by the Web Animations API and removed when they finish. That keeps a
new package out of the bundle and out of the supply chain, and it means the
module needs no provider, portal or React context to work in any recipe.

The rule that matters is *when* it fires. `createVerseTaskWatcher()` celebrates
only a genuine `false → true` transition:

- the first list it ever sees is silent, so a page load never celebrates work
  finished days ago;
- a task that arrives already-done (a late fetch, a refetch) is not a completion;
- a re-render with the same list does not re-celebrate;
- un-completing is silent, and re-completing celebrates again.

It never decides that a task is done — the recipe's own canonical state does, and
in Showcase that is the server-derived setup list.

Accessibility: the toast is `role="status"` (announced, not interrupting), the
whole layer is `pointer-events: none` so it can never swallow a click, and
`prefers-reduced-motion` drops the confetti while **keeping** the toast — the
toast is the information, the confetti is the flourish.

Finishing the final step says so explicitly rather than repeating the task name.

---

## 3. Defects found during certification

1. **`renderGrid` became dead code.** Unifying every collection on the reel left
   the old wrapping grid unreferenced — removed rather than left to rot.
2. **The hugging alcove could collapse.** With `width: fit-content`, a Work whose
   media is unavailable shrank the stage to its tombstone and the artwork lost
   its share of the canvas. A `min-width: min(100%, 420px)` floor fixes it, caught
   by Round 2's "the artwork dominates" assertion.
3. Three probe bugs of my own: `grid-auto-columns: calc(...)` is returned
   *unresolved* by `getComputedStyle` (measure the rendered column instead), the
   fixture's readiness wait required a work an empty-state test deliberately does
   not have, and the confetti count was picking up the toast's own `<span>`s.

---

## 4. Superseded assertions, reconciled

| Assertion | Was | Now |
|---|---|---|
| collection layout (R1, R2) | two plates per row in a wrapping grid | two **columns in view** in the 2×2 reel; one on phone |
| Works destination rows (R2) | 3 rows for 6 works | 2 rows — it uses the same reel |
| Featured heading (R2) | `Featured` | `Featuring` |
| picture rail (phase 5) | visible | removed |
| measurement probe | `.sw-recgrid` | `.sw-reel .track` |

Each keeps the guarantee the original was protecting — a real display heading, a
shared plate, a bounded collection — and only updates the shape it takes.

---

## 5. Certification

| Suite | Result |
|---|---|
| `showcase-owner-polish-r4.spec.ts` | **18/18** |
| `verseTaskCelebrationContract.mjs` | **10/10** |
| r3 / r2 / r1 / phase5 / phase6 | re-run in full after the reel unification |
| eslint (touched files) | clean — the three remaining repo errors are pre-existing at HEAD |
| `vite build` | succeeds |

axe reports **zero serious/critical violations** on the recomposed wall with the
task list open. No document overflow and no escaping element at 1920, 1440, 1024,
768, 390 or 320; the reel shows two columns above 600px and one below.

---

## 6. Residual notes

1. The floating bubble reserves a band at the top of the canvas so it never
   covers content at rest, but content still scrolls beneath it — inherent to a
   floating marker.
2. The Works destination is now a horizontal reel rather than a vertical list.
   For a very large collection that is more scrolling than a grid; worth a look
   once a wall has 25+ works.
3. `create_showcase_comment_v1` remains **unapplied**, so posting a comment still
   fails live. Unchanged from Round 2.
4. No commit, push, migration, backfill or deploy occurred.
