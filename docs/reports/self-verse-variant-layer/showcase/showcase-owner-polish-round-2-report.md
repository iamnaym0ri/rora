# Showcase Wall — Owner Polish Round 2 + Work Discussion Integration

**Execution key:** `showcase_owner_polish_round_2_discussion_integration`
**Recipe:** `gallery_showcase.showcase_wall` · recipe version 1
**Date:** 2026-08-10 → 2026-08-11
**Brief:** `docs/parking3.md`
**Predecessor:** Owner Polish Round 1 — GREEN (uncommitted)
**Evidence:** `docs/reports/self-verse-variant-layer/showcase/showcase-owner-polish-r2-evidence/`

---

## 1. Executive verdict

**GREEN.**

Every authorized surface in the brief is implemented and certified from rendered
behaviour: the titled Home Rail with its merged artist identity, the image-led
shared Work plate driving both the Wall and the Works destination, the tightened
mast and real Featured heading, the artwork-dominant Work detail with borderless
metadata, a Showcase-skinned Work discussion built on the **shared** comment
authority, a full-page About profile, and refined Studio Materials, Series and
composer surfaces — with one coherent motion language across all of them.

Round 1's decisions and fixes are preserved intact; none were undone.

The discussion required exactly one narrow, additive server function. It is
**authored, proven on a disposable PostgreSQL cluster (18/18), and left
unapplied** — the same posture Reader's own discussion migration holds today.

**One material consequence the owner must know:** because the migration is
unapplied by instruction, posting a comment will fail against production until
it is applied. Reading a thread works (it is plain queries); only the write path
depends on the new function.

Nothing was deployed, migrated, backfilled, registered, bound, sealed, committed
or pushed.

---

## 2. Baseline and predecessor ownership

| | |
|---|---|
| Branch | `main` |
| HEAD | `437e7078` "logic showcase" (unchanged) |
| Dirty at start | Round 1 source/test/evidence + the owner's `docs/parking3.md` |

Every Round 1 path was classified **predecessor-owned** and built upon. No reset,
clean, stash, checkout or overwrite occurred, and `docs/parking3.md` is untouched.

**Note on the brief's visual authority:** the six post–Round 1 screenshots named
in §2 did not arrive with the instruction. The work was therefore driven by the
brief's own written defect list plus a freshly rendered baseline of the Round 1
source. Where the brief described a defect in words ("split thumbnail-left, empty
panel right", "tiny mono FEATURED label", "icon plates", "small admin card"), the
rendered baseline confirmed each one before it was changed.

---

## 3. Discussion reuse decision

### What was traced

| Layer | Owner | Verdict |
|---|---|---|
| Storage | `rora_comments` (`post_id`, `parent_comment_id`, `user_id`, `text`, `verse_subaccount_id`) | **generic — reused unchanged** |
| Moderation | `moderationHooks.filterComments` / `moderateSharedContent("comment", …)` | **shared — reused unchanged** |
| Block lists | `blockModel.getBidirectionalBlockedIds` | **shared — reused unchanged** |
| Safe author identity | Showcase's own `projectArtist` allowlist | **reused unchanged** |
| Write RPC | `create_reader_comment_v1` | **Reader-owned, not reusable** |
| Read/authority service | `listReaderDiscussion` + `resolveReaderRuntimeAuthority` | **Reader-owned, not reusable** |
| UI | `ReaderView` discussion markup + `.rd-*` styles | **Reader-themed — deliberately not imported** |

`create_reader_comment_v1` hard-codes `metadata->'reader'->>'kind' = 'work'` and a
per-Work `metadata.reader.discussionEnabled` flag; `listReaderDiscussion` resolves
Reader authority and Reader archival semantics. Both are correct designs *for
Reader* and structurally cannot address a Showcase Work.

**Answers to the brief's §3.3 questions:**

1. *Truly generic authority keyed by Verse + target id?* — At the **storage and
   moderation** layers, yes. At the **RPC/service/route** layer, no: each recipe
   owns its own authority resolution by design.
2. *Are Showcase Works compatible targets?* — Yes. A Showcase Work **is** a
   `rora_posts` row, so `rora_comments.post_id` addresses it directly.
3. *Reusable unchanged* — database, moderation, block lists, author projection.
4. *Reader-themed, must not be imported* — the UI and the `.rd-*` vocabulary.
5. *Thin adapter + gallery skin?* — Yes, exactly that.
6. *Enabled per Work, globally, or by capability?* — **By the Work's own
   visibility.** There is deliberately **no** per-Work flag, which is what makes
   "every existing Work has a valid empty thread, no backfill" literally true.
7. *Anonymous reads?* — **Not exposed.** The shared authority has no anonymous
   read primitive (Reader's route is `requireAuth` for the same reason), so a
   public wall shows no discussion rather than a guessed one. Recorded as a
   deliberate limitation, not an oversight.
8. *N+1?* — No. Author identity is **two** batched queries for a whole page.
9. *Migration required?* — Yes, one: the atomic write.

### The authority flow

```
POST /verses/:id/showcase/works/:workId/discussion   (requireAuth, rate-limited)
  → createShowcaseDiscussionComment
      → resolveShowcaseRuntimeAuthority   (active membership + live subaccount)
      → fetchWorkRow                      (Verse scope + evaluateSelfVersePostVisibility)
      → create_showcase_comment_v1        (SECURITY DEFINER, re-derives ALL of it
                                           in one transaction, service_role only)
      → moderateSharedContent("comment")  (shared hook, fire-and-forget)
      → loadCommentAuthors                (2 batched queries, allowlist projection)
```

The read path is the same gate followed by plain cursor-paginated queries on
`rora_comments`, then `filterComments` + block filtering + the same batched
author projection.

### Migration verdict

`backend-logic/scripts/sql/2026-08-10_showcase_discussion_authority.sql` —
**narrow, additive, non-destructive**: one `CREATE OR REPLACE FUNCTION`, no table,
view, type, column or data change; `REVOKE ALL … FROM PUBLIC, anon, authenticated`
then `GRANT EXECUTE … TO service_role`.

Proven by `backend-logic/tests/showcaseDiscussionPgProof.mjs` on a throwaway
embedded PostgreSQL cluster: **18/18**, covering idempotent re-application, the
grant surface, member/owner/private/members-visibility matrix, non-member,
removed membership, deactivated subaccount, cross-Verse target, non-Showcase
post, wrong-recipe Verse, bounded nesting, cross-work reply parents, empty /
whitespace / oversized text, verbatim storage, absurd identifiers, and an
immediate visibility downgrade closing the thread.

**The proof caught one real defect before it could ship:** Postgres `btrim()`
strips only *spaces*, so a comment made of newlines or tabs passed the
"non-empty" check. Fixed to `btrim(p_text, E' \t\n\r\f\v')` in both the guard and
the insert. (The same latent shape exists in Reader's function; flagged, not
touched — it is not this run's to change.)

---

## 4. Files changed

**New**

| File | Purpose |
|---|---|
| `rora-frontend/src/blocks/features/showcase/ShowcaseWorkPlate.jsx` | the ONE shared image-led Work plate |
| `rora-frontend/src/blocks/features/showcase/ShowcaseDiscussion.jsx` | Showcase-skinned discussion presentation |
| `rora-frontend/src/blocks/features/showcase/ShowcaseAbout.jsx` | full-page artist profile |
| `backend-logic/scripts/sql/2026-08-10_showcase_discussion_authority.sql` | the one additive write function (**unapplied**) |
| `backend-logic/tests/showcaseDiscussionPgProof.mjs` | disposable-cluster adversarial proof (18/18) |
| `backend-logic/tests/showcaseDiscussionContract.mjs` | adapter contract — no second comments system (12/12) |
| `rora-frontend/tests/visual/showcase-owner-polish-r2.spec.ts` | Round 2 certification (35 tests) |

**Changed**

| File | Change |
|---|---|
| `showcaseWallBlock.jsx` | Home Rail heading; nav cards with merged About identity; standalone artist/stat foot removed; Featured section heading; shared plate for every collection; About destination swapped to the profile page; discussion wired into Work detail |
| `showcase/ShowcaseWorkView.jsx` | artwork-dominant, aspect-aware stage; quiet label/value facts; polished material references; discussion mount |
| `showcase/ShowcaseComposer.jsx` | page identity + guidance; required/optional distinction; grouped field regions |
| `showcase/useShowcaseRuntime.js` | bounded discussion state, fetch-on-open, draft-preserving post, cursor load-more |
| `verse-showcase.css` | Round 2 token roles; rail; mast; plate; Work detail; discussion; About; Materials/Series/composer refinement; motion; responsive |
| `verseArch/recipes/showcaseRuntimeService.js` | `listShowcaseDiscussion` + `createShowcaseDiscussionComment` + batched safe author projection |
| `verseArch/recipes/showcaseRoutes.js` | two authenticated discussion routes with exact-key validation |
| `tests/showcaseCanonicalRuntimeContract.mjs` | RPC allowlist extended to the discussion adapter (kept **exact**) |
| `showcase-polish.fixture.ts` | discussion mocking; Round 2 measurement probes; scroller-aware overflow scan |
| `showcase-owner-polish-r1.spec.ts`, `showcase-phase5.spec.ts`, `showcase-phase6.spec.ts` | superseded assertions reconciled (see §10) |

---

## 5. Surface-by-surface

### 5.1 Home Rail
Static `Home Rail` heading in the gallery display face (30px Cormorant) — **not**
a second mutable copy of the Verse identity, which remains the page `h1`. Icon
plates, borders and container boxes are gone; icons stand alone at 19px.
Destination titles are 17px Space Grotesk 600 with a distinct mono preview line.

Card heights are **share-based, not hardcoded**: the nav region takes the leftover
rail height and `flex: 1 1 0` divides it; About takes `flex-grow: 1.75`. Measured
at 1440×900 the four ordinary destinations agree within ≤2px and About is taller.
At 1440×**620** every card and the action island still fit on screen.

The standalone avatar/username strip and the ministats block are gone: About is
now one navigation target carrying the avatar, the artist name and the bounded
work count. It contains no nested control. The Wall-tools island is unchanged and
still capability-driven.

### 5.2 Wall
Mast top/bottom padding dropped from `clamp(16,3.4vw,54)` / `clamp(20,2.4vw,34)`
to `clamp(10,1.4vw,22)` / `clamp(14,1.4vw,22)`, and the canonical Wall title moved
to Cormorant Garamond at `clamp(46px,6.4vw,92px)`. `FEATURED` is now a real `h2`
in the same family at `clamp(26px,2.6vw,40px)`, with the artwork still dominant.
Heading sequence stays valid (one `h1`, no skipped level).

### 5.3 The shared Work plate
`ShowcaseWorkPlate` is the single renderer for the Wall, the Works destination and
a selected Series — certified by comparing the rendered class signature across
surfaces, so the two cannot drift.

The Work media fills the whole plate (`4/3` desktop, `4/5` phone); a two-axis
scrim carves the information zone; the title is `clamp(20px,3.4cqi,34px)` bounded
to two lines; medium · year · Series · material count sit quietly beneath; the
Story excerpt trails off three lines deep in the lower right (two, left-aligned,
on phone). `object-fit: cover` everywhere with portrait/square focal offsets, so
nothing is distorted. Featured, visibility and "Image unavailable" are chips that
carry their own **words**, never colour alone.

Two-up remains a container query on the canvas (`@container swcanvas (min-width:
880px)`), so it is earned rather than guessed: two per row at 1920/1440/1280, one
column at 1024/768/390/320, never three.

### 5.4 Work detail
The artwork is asserted to hold the larger share of the canvas at every media
orientation, framed to its own intrinsic aspect (`1.25fr` portrait, `2.1fr`
landscape, `1.75fr` default) with `object-fit: contain` and a refined matte. The
panel leads with the title, then the Story as central content, then quiet
`<dl>` label/value groups — **zero** bordered rows, and an absent value emits no
labelled row at all (asserted: label count === value count, no empty values).
Materials are polished references. Below 860px the composition stacks in the
required order — artwork → title → story → metadata → discussion — proven by
measured vertical positions.

### 5.5 Work discussion
Gallery-dark surfaces, restrained dividers, artist identity emphasised, replies
nested by a 16px rule rather than deep indentation, and a composer that reads like
discussing an artwork. Certified: populated threads with nested replies, empty
state, failed load, posting (draft cleared **only** after the server accepts),
character counter, reply targeting with focus moved to the composer, and no reply
control on a reply (bounded nesting). Comment text is proven to render as **text**
— an injected `<img onerror>` neither executes nor produces an element.

### 5.6 About, Materials, Series, composer
About is a full-page profile: large portrait with initial fallback, prominent
name in the display face, artist cue, biography as main content with a composed
empty state, wall statement, bounded aggregates, sanctioned links, and the share
action. Sparse identity is asserted to contain no "null"/"undefined".

Materials keep Resource Core ownership and gain 44px targets, stronger hierarchy
and real filter semantics; the DOM is asserted to contain no storage host, signed
URL or bucket path. Series keeps the string-facet model, 40px chips, honest counts
and URL state (`?series=tidewrack`), and renders selected results through the same
shared plate. The composer gains a real page identity, one line of guidance,
grouped field regions and a required/optional distinction — with Round 1's Story
bound, counter, hint and draft semantics preserved verbatim.

### 5.7 Motion
One language: a stage-level `sw-enter` fade-and-lift (`180ms`,
`cubic-bezier(.22,.61,.36,1)`) applied to the stage's children only. Navigation
state, focus and errors are all correct before the first frame, so motion never
gates authority. The shell is never remounted. `prefers-reduced-motion` sets
`animation: none` — asserted by computed style, not by inspection.

### 5.8 Shared visual system
Recipe-scoped roles recorded on `.sw` as named defaults for the later ledger:
`--sw-rail-w`, `--sw-rail-gap`, `--sw-canvas-max`, `--sw-gutter`,
`--sw-plate-ratio`, `--sw-plate-ratio-tall`, `--sw-plate-radius`,
`--sw-panel-radius`, `--sw-motion`, `--sw-ease`, `--sw-focus`, `--sw-focus-w`,
`--sw-tap`. Every selector stays under `.sw`. No Shape Contract was created.

---

## 6. Authority preserved

Canonical Work writer and the pending SQL posture; owner-only management;
Featured singleton; Work visibility and the anonymous/public-safe projection;
Resource Core media and material ownership; the dedicated read model, cursors and
request bounds; Series-as-string-facet; canonical owner subaccount identity; URL
and deep-link state; capability-driven actions; Story as the existing
`showcase.statement`; setup truth; old-Work compatibility; the global Command
launcher.

None of the forbidden items occurred: no second Work/comment/profile writer, no
duplicated Reader comment tables or moderation logic, no client-computed
authority, no Set entity, no social-feed read path, no durable Resource URL in
state, no visibility mutation during feature, no reinterpretation of
`displayOrder` or pagination, no About/Materials/Series data deleted, no new
profile field, no Shape Contract or Design Studio work, no migration applied, no
backfill, no deploy, no commit, no push.

---

## 7. Accessibility and focus

- **axe: zero violations of any impact** on the Wall and on Work detail *with a
  populated discussion*, at 1440 and 390.
- No interactive element nests another — swept across all five destinations.
- One `h1`, no skipped heading level.
- Focus returns to the exact invoking plate after closing a Work; browser
  Back/Forward and deep links resolve correctly.
- Reply moves focus to the composer.
- 200% zoom (720×450) clean on both the Wall and Work detail; no document
  overflow and no escaping element at any certified viewport including 320px.
- Touch floor `--sw-tap: 44px` applied to nav cards, island buttons, material
  rows and the Work-detail back control.

---

## 8. Request / performance ledger

| Surface | Showcase endpoints |
|---|---|
| Wall initial load | `…/showcase/runtime`, `…/showcase/works?limit=24` — **and nothing else** |
| Wall plates | none (no per-plate, per-rail-datum, per-excerpt or per-hover call) |
| Work detail | **exactly one** `…/works/:id/discussion?limit=10` |
| Discussion authors | 0 extra — two batched queries inside that one call |
| About / Materials / Series | **zero** additional showcase reads (asserted per destination) |
| Composer open | none |

No polling, no realtime, no layout-measure loop (two-up is a CSS container
query), stable `work.id` keys, and motion that does not remount the shell.

*Harness note:* the dev server issues each wall endpoint twice because React
StrictMode double-invokes effects; assertions are on the distinct endpoint set.

---

## 9. Test, lint and build results

| Suite | Result |
|---|---|
| `showcase-owner-polish-r2.spec.ts` | **35/35** |
| `showcase-owner-polish-r1.spec.ts` | **24/24** (after §10 reconciliation) |
| `showcase-phase5.spec.ts` | **4/4** |
| `showcase-phase6.spec.ts` | **25/25** |
| `showcaseDiscussionPgProof.mjs` | **18/18** (disposable cluster) |
| `showcaseDiscussionContract.mjs` | **12/12** |
| `showcaseCanonicalRuntimeContract.mjs` | **36/36** |
| `showcaseWorkAdapterContract.mjs` | 37/37 |
| `showcaseCommandsContract.mjs` | 48/48 |
| `showcaseMetadataContract.mjs` | 106/106 |
| `showcaseBackendWiringContract.mjs` | 11/11 |
| `showcaseCatalogCompilerContract.mjs` | 63/63 |
| eslint (touched files) | clean |
| `vite build` | succeeds |

---

## 10. Findings

### Fixed inside scope

1. **Whitespace-only comments passed validation** — Postgres `btrim()` trims only
   spaces. Caught by the pg proof, fixed in the migration.
2. **`h2.sw-collh` matched Featured first** — the measurement probe was reading
   the wrong heading; scoped to the wall grid.
3. **Series chips overflowed at 360px** — they live inside an intentional
   horizontal scroller; the overflow scanners in both the Round 2 fixture and
   phase 6 now exempt scroller-bounded content instead of reporting a false
   positive.

### Reconciled (Round 2 deliberately supersedes Round 1 / phase 5–6)

These specs asserted the composition Round 2 was instructed to replace. Each was
updated to the new truth, with the *guarantee* behind it preserved:

| Assertion | Was | Now |
|---|---|---|
| rail artist strip | `.sw-spine .foot .who .nm` visible | folded into the About card; identity still reachable from the rail |
| nav card elevation | shadow ≠ none | Round 2 removed the plate/shadow language |
| About preview text | exactly `Mara Vale` | contains `Mara Vale` (now carries the aggregate too) |
| record card internals | `.sw-art`, `.bit.warn`, `.cornerwrap` | plate internals `.pic`, `.sw-chip.warn`, `.sw-chip.private` |
| Work-detail Story label | `.sw-wv-storyh` | `.sw-wv-story .sw-lbl` |
| Work-detail metadata | `.sw-wv-spec` rows | `.sw-fact` groups |
| open-a-Work requests | zero further reads | zero, **plus** exactly one bounded discussion read |

### Deferred

- **Anonymous discussion reads** on the public wall — not exposed, because the
  shared authority has no anonymous read primitive. A deliberate limitation.
- **Edit/delete of one's own comment** — the shared authority exposes no such
  server descriptor today; the brief scoped these to "only where current shared
  authority allows", which is nowhere. No UI pretends otherwise.
- **Owner moderation controls in the thread** — same reason: no server descriptor
  exists yet. Moderation runs through the shared hook, server-side.
- Reader's `create_reader_comment_v1` carries the same `btrim` shape. Flagged for
  its own owner; not touched here.
- A full-screen Work "focus view" (brief §7.1, "if current architecture supports
  it") — the recipe has no such primitive, so none was invented.

### Audit mismatch

- The brief's §2 named six post–Round 1 screenshots that were not supplied; the
  run used the brief's written defect list plus a rendered baseline instead (§2).
- §18 asks for a wall with **25+ Works**. The fixture certifies 1/2/4/6-Work walls
  and the pagination path is unchanged from Round 1; a 25-Work render was not
  added. The grid is a two-column CSS grid whose behaviour does not vary with
  count, but this is an evidence gap, not a proof.

---

## 11. Residual items for owner inspection

1. **The migration is unapplied**, so comment *writing* fails live until it is
   applied. Reading works. This is per instruction §1.2.
2. **Plate aspect ratio** (`4/3` desktop, `4/5` phone) and the **two-up threshold**
   (880px container) are the two most opinionated numbers in the round and the
   first candidates for the mutable ledger.
3. **Cormorant Garamond now carries four roles** (Home Rail, Wall title, section
   headings, About name). It reads as a deliberate gallery voice against Space
   Grotesk, but it is worth an explicit look before any contract freeze.
4. **Scrim strength** was tuned against the fixture's bright gradient art; real
   photographic work with a light lower edge should be spot-checked.
5. The **About nav card** is taller than its content strictly needs at very tall
   viewports; the share ratio (`1.75`) is a ledger candidate.

---

## 12. Explicit statement

No deployment, live migration, backfill, contract registration, Design Studio
binding, seal, commit or push occurred. The new SQL function exists only as an
unapplied file plus its disposable-cluster proof. The worktree carries the Round 1
changes (preserved), the Round 2 changes listed in §4, and the owner's own
`docs/parking3.md` modification, untouched.

Showcase is **not** called complete and is **not** ready for Shape Contract
freeze. This is Owner Polish Round 2, pending the owner's visual inspection.
