# Showcase Wall — Owner Polish Round 3

**Recipe:** `gallery_showcase.showcase_wall` · recipe version 1
**Date:** 2026-08-11
**Source:** owner's direct notes on five screenshots of the live Verse, plus three
mid-run adjustments
**Predecessors:** Owner Polish Round 1 (GREEN) and Round 2 (GREEN), both uncommitted
**Evidence:** `docs/reports/self-verse-variant-layer/showcase/showcase-owner-polish-r3-evidence/`

---

## 1. Verdict

**GREEN.** Every requested change is implemented and certified from rendered
behaviour. Round 1 and Round 2 decisions are preserved; where Round 3 deliberately
supersedes an earlier assertion, the earlier spec was reconciled rather than
weakened (§5).

No migration, deployment, backfill, contract registration, binding, seal, commit
or push. HEAD is still `437e7078`.

---

## 2. What was asked, and what was done

| # | Ask | Result |
|---|---|---|
| 1 | Setup checklist → a floating dancing bubble that expands into a horizontal rectangle of every item, each deep-linking to its task | `.sw-hang` — a 56px bubble carrying live `3/7` progress that bobs on a 3.6s loop and opens a horizontal task rail. Every task still runs the **same** `onTaskClick` handler it always did, so the deep links are the original ones, not new ones. |
| 2 | A separate clean font for the rail, not so thick | Nav labels moved from Space Grotesk 600 to **IBM Plex Sans 500** — already loaded by `index.html` for Collection Atlas, so no new remote font. |
| 3 | Make each section title stand out | Rail labels 17px → **19px**, and 21px on the Artist card. |
| 4 | Bigger icons | Rail icons 19px → **24px**, still plateless. |
| 5 | Artist card: remove the border, expand the pfp, rename About → Artist | Border is transparent at rest, portrait 46px → **68px**, destination reads **Artist** (label and `aria-label`). |
| 6 | Reduce the height of the works section | Plate aspect `4/3` → **`16/10`**. |
| 7 | Title → "displayName's Works" | `Mara Vale’s Works`, built from the canonical owner subaccount the runtime already projects. A wall whose artist has not resolved falls back to plain `Works` — never `undefined’s Works`. Applies to the Works and Series destinations too. |
| 8 | The works display darkens left→right, no clear beginning or end, like a shadow | A nine-stop `100deg` ramp from `0.02α` to `0.76α`; the largest single step is asserted ≤ `0.14` so there is no visible band, start or finish. A very soft floor keeps the lower-left title legible without hiding the artwork. |
| 9 | Increase the Featured title | `clamp(26px,2.6vw,40px)` → **`clamp(32px,3.2vw,52px)`** (37px → 46px at 1440). |
| 10 | Series as a collection shown like a YouTube playlist; clicking opens a page of its works; clicking a work opens it as usual | `.sw-playlist` racks — stacked sheets behind a cover, a count badge, name and work count. Opening one is a real destination change to the Series page. |
| 11 | Reduce the padding around the work; make it an even frame | One `14px` padding on all four sides, and the **rendered** gaps now agree within 1px (§4). |
| 12 | Refine the Story: a display area for long copy, a different, larger, less rigid font — not the metadata font | Its own bordered panel with an accent edge; long copy scrolls **inside** the panel instead of pushing the plaque down. Face moved from Spectral 17px to **Newsreader 20px**, asserted different from the metadata face. |
| 13 | The information area should take up way more vertical space | The plaque is no longer sticky; `min-height: clamp(420px, 52vw, 760px)`, larger gaps between fact groups. Measured **> 560px** at 1440. |

**Mid-run adjustments (all applied):**

| Ask | Result |
|---|---|
| Bubble at the top-left of the page | Anchored to the stage column's top-left, clear of both the rail and the Command launcher. `row-reverse` lets the task rail grow rightward from it. |
| Centre the "Home Rail" title | `text-align: center` on the rail's brand block. |
| Bubble background semi-transparent | `rgba(23,23,28,0.42)` with a backdrop blur — asserted `0 < alpha < 1`. |
| Remove the pulse animation | The halo ring element and its `sw-halo` keyframes are gone. The bob remains, since the bubble was asked to dance. |
| The panel that opens should be opaque | `#14141a`, asserted `alpha === 1`. |
| Completed items first | A display sort that puts `done` first and preserves the server's order **within** each group. It is a sort, not a reinterpretation of setup truth. |

---

## 3. Series: a playlist, not a new entity

The rack is presentation over the **existing** Series string facet. No Set entity,
no new table, no new read path:

- covers come from works **already loaded** for the current page, so a rack costs
  zero requests — a series with nothing loaded simply shows its count;
- counts come from the whole-Verse summary, as before;
- opening a series is the recipe's own `?sw=series&series=<key>` URL state, so a
  deep link lands directly on the opened series and browser Back moves between
  the rack, the opened series and a work correctly — all asserted;
- opening a series issues **exactly one** server-filtered works page.

The Series destination is now two views behind one coordinate: the rack when
nothing is selected, the opened series when something is.

---

## 4. Defects found during certification

1. **The frame was 2px uneven.** `max-height: 74vh` sat on both the bordered art
   wrapper *and* the image, so the picture was 1px taller than its wrapper's
   content box and spilled past the bottom border. The bound now lives on the
   image alone, and the wrapper hugs it (`width: auto`). Rendered gaps: 16 / 16 /
   16 / 16.
2. **Making the panel opaque exposed a contrast shortfall.** With a translucent
   background axe could not compute the "HANG THIS WALL" label; opaque, it reads
   4.1:1 — under the 4.5:1 floor. The accent moved to a leading dot and the label
   took full-strength ink, the same fix the phone tab bar received in Round 1.
3. Two test-side parser bugs of my own (a `rgb()` blue channel read as an alpha,
   and a modal intercepting a click) — fixed in the spec, not the product.

---

## 5. Superseded assertions, reconciled

Round 3 deliberately changes things earlier rounds asserted. Each was updated to
the new truth with the original *guarantee* preserved:

| Assertion | Was | Now |
|---|---|---|
| collection heading (R1) | exactly `Works` | contains `Works` — the possessive form |
| Works / Series destination headings (R2) | `Works` / `Series` | `Mara Vale’s Works` / `Mara Vale’s Series` |
| Series selection (R2) | `.sw-set` chip strip | `.sw-playlist` rack; URL state and shared plate unchanged |

---

## 6. Certification

| Suite | Result |
|---|---|
| `showcase-owner-polish-r3.spec.ts` | **20/20** |
| `showcase-owner-polish-r2.spec.ts` | 35/35 |
| `showcase-owner-polish-r1.spec.ts` | 24/24 |
| `showcase-phase5.spec.ts` / `showcase-phase6.spec.ts` | 4/4 · 25/25 |
| `showcaseDiscussionContract.mjs` | 12/12 |
| `showcaseCanonicalRuntimeContract.mjs` | 36/36 |
| `showcaseWorkAdapterContract.mjs` · `showcaseCommandsContract.mjs` | 37/37 · 48/48 |
| eslint (touched files) · `vite build` | clean · succeeds |

**axe: zero serious/critical violations**, including with the task rail open and
on the Series page. No document overflow and no escaping element at 1920, 1440,
1024, 768, 390 or 320. The bubble stays inside the surface at every width, and
reduced motion stops the bob.

**Request bounds unchanged:** the wall still reads two endpoints; the playlist
rack costs nothing; opening a series is one filtered page; Work detail is still
one bounded discussion read.

---

## 7. Residual notes

1. The opened task rail overlays the wall title while it is open. It is transient
   — a task click, Escape or × closes it — but it is a deliberate overlay rather
   than a reflow, so it does cover content briefly.
2. The bubble is owner-only and only while setup is incomplete; it disappears
   once every step is done, which is also when it stops being useful.
3. Plate aspect (`16/10`), the two-up threshold (880px container) and the shadow
   ramp remain the most opinionated numbers in the recipe and the first
   candidates for the mutable-value ledger.
4. `create_showcase_comment_v1` is still **unapplied**, so posting a comment
   fails live. Unchanged from Round 2, and still per instruction.
