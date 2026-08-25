# Overview realignment — pass 2

**2026-08-24 · follow-on to `docs/reports/overview-realignment-context-2026-08-24.md`**

Read §1 of the earlier report first if you have no memory of this work: it holds
the membership-first spine, the payload architecture, and the control rule that
this pass builds on and does not revisit.

Four asks, in the order the user gave them:

1. every orbit card carries the same facts about its Verse
2. the right-hand panel becomes ONE widget, with owner/member-gated depth
3. the slot editor stops moving slots the user did not touch
4. the "+N" button becomes a circle, aligned to the core, and the list behind
   it puts the Verses you run first
5. an empty slot is see-through, with the orbit lines running through it

---

## 1 · The cards

### What was wrong

The five cards came from a registry keyed on the verse TEMPLATE. That produced
three different card shapes at once — an Aesthetics card with follower/following
counts, a generic card with a name and a handle, and a "minimal" card that was
an initial in a circle for any subaccount with no profile row. Read one at a
time each was defensible. Read five at a time, which is the only way the
Overview is ever read, nothing on any two of them lined up.

### What a card says now, always

    the Verse's picture · the Verse's name · who YOU are there (avatar, display
    name, handle) · how many members it has · how much of its own content it holds

One component: `rora-frontend/src/main/components/renderers/VerseOrbitCard.jsx`.
Its derivations are in `main/utils/verseCardData.js` so the fused widget reads
the same answers.

The content count is the RECIPE's word for it, not a guess. Every recipe profile
in `verseMembershipPayload.js` now declares `contentKey` / `contentLabel`, and
the payload ships `headline: { members, content: { key, label, value } }`:

| recipe | content |
|---|---|
| reader, showcase_wall | Works |
| collection_atlas | Entries |
| channel_hub | Channels |
| hearth | Drops |
| open_hours, discovery_loop, *generic* | Posts |

Counts over 1,000 compact to `1K` / `2.9K` / `1.2M` (`compactCount`).

### The hero

`verseHeroStyle` used to go image → the Verse's palette → its accent → a slate
gradient. Four rules could paint five adjacent cards. It is now **image, or one
neutral radial black-grey** (`NEUTRAL_HERO`). The palette token still ships on
the payload and is still what the Verse's own surfaces use; out here the picture
is the only thing allowed to vary.

### Names

Every Verse name in the Overview uses `.main-verse-name-font` — the
`Edu AU VIC WA NT Pre` face Main already uses for the Rora wordmark, verse
pills, the share sheet and the profile's verse rows. The cards were reading in
the body sans while the panel two inches away used the script face.

---

## 2 · The fused panel

The right side was two stacked things: the membership widget on top, and under
it the old subaccount viewer — a second header with the same Verse name in a
different font, a banner, a bio, and a Profile/Feed/Activity strip that
re-rendered each Verse's NATIVE surfaces (a feed, a post focus view, a board
grid) inside a 380px column. It answered the same question twice, worse the
second time, and the second answer was a reproduction of something that exists
properly one click away.

`VerseMembershipWidget` is now the whole panel. Its body scrolls; the controls
stay pinned. Order:

    hero (name, kicker, role/default/muted chips)
    facts        — what the VERSE is made of, per recipe
    identity     — you, as DATA: avatar, name, handle, bio, posts/boards/followers/following
    details      — ROLE-GATED (below)
    attention    — unchanged: a count and a way in, never an action
    controls     — unchanged

The `...` menu went with the old viewer: Set Default / Pin / Deactivate are all
in `controls` already, so it was a second unlabelled route to three buttons on
screen.

### The role gate

New closed vocabulary `DETAIL` + `resolveDetails` in the contract, so "what may
an owner see that a member may not" has one answer with a test rather than a
branch at the render site.

| row | min role |
|---|---|
| Your role · Visibility · Run by · You joined | member |
| Joined this week · Added this week · Open reports · Waiting to join | owner |

`Run by` is suppressed on your own Verses.

**Details invert the attention rule on purpose.** An attention row drops a zero
(it exists to pull you somewhere and there is nowhere to go); a detail KEEPS a
measured zero, because "Open reports 0" is the sentence someone running a Verse
is looking for and omitting it reads as broken rather than as calm. Distinguishing
the two needs `counters.measured` — a Set naming which reads actually answered,
because a count map cannot tell "no rows for this Verse" from "nobody could read
the table".

### Why not the Command Panel's Insights telemetry

Insights reads the analytics rollups. Those are Verse-scoped, owner-gated, and
**empty on this deployment** (see `command-panel-phase5c-analytics-coordinates`).
Plumbing them through Main to render "not measured" five ways is worse than
counting the rows, which the poll already touches.

---

## 3 · Slots — five separate defects

The user's report was "I change a slot and a different slot moves; the one I
picked doesn't show up; something else beat it to the position." That is four
bugs stacked; a fifth turned up while proving the fix. All five are fixed.

### 3.1 · `Number(null)` is `0`

The load-bearing one. Five places did

```js
const slot = Number(row.displaySlot);
if (Number.isInteger(slot) && slot >= 0 && slot < 5) { /* claims the position */ }
```

`display_slot` is `null` for an unassigned card. **`Number(null)` is `0`, and
`Number.isInteger(0)` is `true`** — so every unassigned card read as a card
claiming position 0. The first one in the sort took Bottom Left away from
whatever the user had actually put there. That is the "beat to it by another
subaccount" symptom, exactly.

Fixed with one guarded reader on each side —
`normalizeDisplaySlot` (`subaccountCockpit.js`, exported and tested) and
`slotPosition` (`OverviewSection.jsx`) — used in all five places:
the cockpit sort, `splitByLayout`, the payload's `viewer.displaySlot`, the
orbit's placement, and the editor's seeding.

### 3.2 · The editor seeded by array index

`toggleEditMode` seeded its draft with `cockpit.visible.slice(0,5)` mapped by
ARRAY INDEX, while the orbit placed cards by `displaySlot`. Those agree only
when all five positions are filled in ascending order. Assign three of five and
the third card is at index 2 but at position 4 — so the row labelled
"Slot 3 · Top Center" was editing the card sitting at Bottom Right. Change it,
save, and a different slot moved.

One seeding function now, `seedSlotDraft`, by position only, re-run every time
the editor opens.

### 3.3 · Empty positions refilled themselves

Both `buildCockpitData` (`active.slice(0, 5)`) and the client's `slotSummaries`
(a loop walking unassigned cards into the holes) meant a position could not be
left empty.

`splitByLayout` is the layout now: **a position holds a card if and only if some
active row claims it.** The client places and does not fill. The only exception
is an account that has never opened the editor — every `display_slot` null,
where honouring it literally means an empty Overview — which seeds the first five
by the sort, *derived and not written*, flagged `slotDerived: true`. The moment
the user saves any layout, their answer takes over completely.

### 3.4 · Clear-then-write destroyed the layout on a partial failure

`updateSlotOrder` cleared every `display_slot` and then wrote the new ones one
row at a time. There is no transaction across PostgREST calls, so a failure in
the middle leaves the account with **no layout at all**. Not hypothetical —
it happened during this pass: a flaky window between the clear and the writes
wiped a live five-slot arrangement, and the client could only say "failed".

It writes first and clears last now. A partial failure leaves a layout that is
stale rather than absent. Checked before relying on it: there is **no unique
index on `display_slot`** (only `id`, `(user_id, verse_id)` and the legacy
`(user_id, versetype)`), so the window where two rows briefly claim one position
is legal — and `splitByLayout` already keeps the first claim and sends the other
to overflow, so even that window renders something sane.

### 3.5 · Synthetic rows could be assigned but never saved

A Verse you joined that never minted you a subaccount carries a NEGATIVE cockpit
id derived from its verse id, and `display_slot` is a column on
`verse_sub_accounts` — there is no row to write it on. The editor offered them;
`updateSlotOrder` matched nothing and failed silently, so the position came back
empty and the choice vanished. They are filtered out of the editor's options and
rejected by `updateSlotOrder`; they still reach the panel through the browser.

### The editor itself

One row per position, position name first (`Bottom Left`, `Top Left`, …) and the
slot number as the subhead — the orbit is a picture, not a numbered list. Options
are owner-first, labelled with the Verse's own name. The copy states the rule:
changing a row changes only that row, and a row left on **Empty** stays empty.

---

## 4 · The empty slot

An unclaimed position is a HOLE, not a panel. `.main-orbit-card.is-empty` has no
fill at all — just the dashed outline — so the orbit's connector line runs
visibly through the frame. Without that it read as a card that had failed to
load rather than as a place with nothing in it.

Four of the five connector polylines already ran from the slot's own centre to
the core; `top-center` started at `55,20`, which is just inside its card's bottom
edge, so its line stopped dead at the frame. It starts at the slot centre now
(`55,9`) like the others. No visible change under a filled card, which is opaque
and hides the line either way.

---

## 5 · The "+N" button, and the list behind it

**Deformed:** `button` in `index.css` sets `padding: .6em 1.2em` app-wide and the
element is content-box, so a declared 55×55 rendered at roughly **89×72** — an
ellipse. `box-sizing: border-box` + `padding: 0` + `aspect-ratio: 1` make it
round.

**Offset:** the core avatar and the button both carried a literal `left: 55%`,
and the `@media (max-width: 1180px)` block moved the core to `50%` **without
moving the button** — 5% adrift at that width. Both now read
`--main-orbit-core-x` off `.main-cockpit-orbit`, and the button hangs a fixed
42px below the core's own centre via `--main-orbit-core-size`. They cannot drift.

**Count:** `+N` is computed against what is actually ON the orbit, not against
`cockpit.visible`. Now that positions can be empty the two differ.

**Order:** the browser splits into "Verses you run" and "Verses you're in", each
alphabetical. Ownership comes off the payload, so a row whose payload has not
arrived sorts as a non-owner rather than jumping when it does. Rows carry the
same `VerseOrbitCard` the orbit uses.

---

---

## 6 · Two defects the fused panel made impossible to ignore

Both pre-date this pass. Both are fixed because the panel is now the whole
right-hand column, so either one wipes the screen rather than flickering under a
second surface.

**Selecting a Verse blanked the entire Overview to a spinner.**
`loadCockpit` is a `useCallback` over `syncPoll`, which is a `useCallback` over
`applySelectionFromCockpit`, which closes over `selectedSubId`. Picking a
different Verse re-created all three, so the mount effect re-ran and
`loadCockpit` set `loading = true`. Clicking a card is the most common thing
anyone does here and it reset the section every time. Guarded with a `bootedRef`
— the dependency list stays honest, the effect becomes idempotent.

**A stale poll could overwrite a fresh save.** `syncPoll` had no request
ordering: saving a layout fires a poll immediately, and a 30-second tick already
in flight — carrying the state from *before* the save — landed after it and
overwrote the answer. Now every poll takes a sequence number and a response
older than one already applied is discarded.

Also folded in while the browser was open: the overflow rows were `<button>`
elements wrapping the card's own `<button>` (nested interactive elements, both
handlers firing on one click) — the row is a `<div>` now and the card is the
control; and the row's recipe/role label rendered *below* its card, where it
read as a heading for the next one.

---

## 7 · Data defects found while measuring

All three were found by reading the live database, not by inference.

**`rora_posts.verse_id` is TEXT and holds two different kinds of thing.** A
self-verse writes its numeric id (`"183"`); a founder Verse writes its SLUG
(`"aesthetics"`). The grouped `.in("verse_id", [numbers])` read matched none of
the latter, so the Aesthetics card showed no post count while the table held
**2,916 rows** for it.

**A founder Verse's population is `verse_sub_accounts`, not
`verse_memberships`.** Measured: Aesthetics has 28 membership rows and 30
subaccounts; Tech, Anime and Car have **zero** membership rows and 2–3
subaccounts each. Counting memberships reported "Members 0" for a Verse the
viewer is visibly standing in.

Both are answered by `countFounderTotals(slug)` — two HEAD counts, no rows
pulled, cached 60s across ALL users because the answer is user-independent. A
failed count is **not** cached, so a bad network window cannot pin "0 posts" on
the Aesthetics card for a minute.

**10 of 107 live subaccounts point at an active Verse with no membership row.**
Three of them are on the account this pass was built against. Because both the
payload service and the cockpit context are membership-first, those cards had
`verseId: null` — and `verseId` is the key everything joins on, so they rendered
a name and blank space beside cards that had everything. Backfilled from both
sides: `loadSubaccountVersesWithoutMembership` (payload) and
`loadVerseContextForUnmappedSubaccounts` (cockpit). The synthesized membership
claims `member`, the weakest true thing; the cockpit's `role` stays **null**,
because no row says what they are.

---

## 8 · Files

### New
| File | Role |
|---|---|
| `main/components/renderers/VerseOrbitCard.jsx` | The one orbit card. |
| `main/utils/verseCardData.js` | `compactCount`, `verseNameOf`, `verseCardIdentity`, `verseCardStats`. |

### Modified
- `roraArch/contracts/verseMembershipPayload.js` — v2; `contentKey`/`contentLabel`; `DETAIL` + `resolveDetails`.
- `roraArch/services/verseMembershipPayloadService.js` — founder counts, post-key map, weekly folds, boards, owner names, always-built facet, subaccount-only backfill.
- `roraArch/contracts/subaccountCockpit.js` — `normalizeDisplaySlot`, `splitByLayout`, guarded `updateSlotOrder`, unmapped-subaccount verse context.
- `main/sections/OverviewSection.jsx` — `slotPosition`, `seedSlotDraft`, strict placement, one-widget panel, owner-first browser, `overflowCount`.
- `main/components/renderers/VerseMembershipWidget.jsx` — the fused panel.
- `main/utils/verseHeroStyle.js` — `NEUTRAL_HERO`.
- `main/main.css` — appended; `--main-orbit-core-x/y/size`; circular `+N`.

### Tests
`npm run test:overview-membership` — **43/43** (was 29). New: the headline pair,
the detail role gate, measured-zero-vs-absent, the no-fill rule, derived seeding,
duplicate-claim handling, synthetic rejection, and the `Number(null)` trap.
`npm run test:overview-poll` — 11/11, unchanged.

---

## 9 · Verified vs not

### Measured live (`pg` over `DATABASE_URL`)
- 39 payloads for user 28, ~1.9–4.7s depending on the network window.
- Aesthetics: Members 30, Posts 2.9K. Anime 3 / Car 2 / Tech 2 members.
- Reader "Works 3", Channel Hub "Channels 8" — recipe labels correct.
- Cockpit visible = exactly the five claimed positions, overflow 34.

### Verified in a browser
- Five cards, each with name (script face), avatar, display name, handle, and
  both counts; hero image where the Verse has one, neutral radial otherwise.
- The fused widget: one hero, facts, identity + substats, role-scoped details,
  controls. `legacyPanelStrip` and `legacyViewer` both absent.
- The "+N" button: 58×58, `border-radius: 50%`, `padding: 0`, centre aligned to
  the core's centre.

### Proven end-to-end through the UI, on the live account
The whole point of the slot work, driven with Playwright and then restored:

    BEFORE  bottom-left=Aesthetics | top-left=Anime | top-center=Car | top-right=Spiders | bottom-right=Quiet Machines
    (empty Top Center in the editor, Save Layout)
    AFTER   bottom-left=Aesthetics | top-left=Anime | top-center=EMPTY | top-right=Spiders | bottom-right=Quiet Machines

    emptied=true   others-unchanged=true   nothing-rushed-in=true

The editor's draft was also asserted to match the rendered orbit position for
position before any edit — the check that fails on the index-vs-position bug.

At the API level, immediately after the POST:

    before       0:1 1:3 2:9 3:216 4:314
    POST empty slot 2 -> 200
    after empty  0:1 1:3     3:216 4:314     ← position 2 gone, nothing moved in
    POST restore -> 200
    restored     0:1 1:3 2:9 3:216 4:314

### NOT verified
- The phone Overview still runs the legacy panel surfaces — deliberately
  untouched this pass.
- Mute / leave / dormancy through the UI (open since pass 1).

## 10 · Environment

Unchanged from pass 1 and still the main time sink: **Supabase reachability from
WSL flaps**, `pg` over `DATABASE_URL` keeps working, and the browser needs the
`.env.recon` + same-origin proxy recipe (log in at `/rora/main/login`). One
addition: **wait on CONTENT, not a timeout** — `page.waitForFunction` on the card
and widget selectors. A fixed `waitForTimeout` caught the LOADING frame on most
attempts, which is the same trap pass 1 recorded.
