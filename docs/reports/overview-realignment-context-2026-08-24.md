# Overview realignment — context report

**2026-08-24 · committed in `dabb08a5` ("rora main realignment v1"), pushed to `origin/main`**

Written to be re-read cold. If you are picking this up with no memory of it,
read §1 and §8 first: §1 is what changed and why, §8 is what is still open and
what will waste your time.

---

## 1 · The problem, and the shape of the answer

The Overview exists so someone can see every Verse they belong to in one place —
what it is, what is waiting for them, and how to get in — **without hopping into
each Verse one at a time**.

It answered that with a `verse_sub_accounts` row. That worked while every Verse
was one of four founder templates and a subaccount was a real profile with an
avatar, a bio and follower counts. A self-verse breaks all of it:

- **Measured live:** 106 self-verse subaccounts. None empty, none nameless — and
  **50 with no avatar**. They are not blank, they are *thin and identical*,
  because a Reader archive or a Channel Hub has no reason to ask a member for a
  profile.
- The cockpit was built **subaccount-first**, so a membership with no subaccount
  row produced **no card at all**.
- The detail panels came from a registry keyed on the verse **template**, whose
  own comment admitted it was provisional — so a Reader archive was offered a
  **Messages panel for messaging it does not have**.

**The unit changed.** It is no longer "your profile in a Verse". It is **your
MEMBERSHIP of a Verse**: what the Verse is, what your standing in it is, what is
waiting for you, and the few things you can do from outside.

### The one rule (enforced by test, not comment)

> **The Overview can change YOUR RELATIONSHIP to a Verse, and can TELL you what
> the Verse needs from you. It cannot change the Verse.**

Anything needing context the card cannot show — approving a join request,
resolving a report, editing a room, assigning a role, touching design — is an
`attention` row: a **count and a way in**, never an action. Approving a join
request is a judgement about a person; making it from a card that shows you
nothing about that person is how a wrong call gets made quickly.

`verseMembershipPayload.contract.mjs` fails the build if a control key ever
reads as a Verse mutation (`approve`, `resolve`, `ban`, `assign-role`, …), and
asserts the widget performs no `axios.post/patch/delete` of its own.

### Decisions the user made (do not silently revisit)

| Question | Chosen | Rejected |
|---|---|---|
| Card spine | **Membership-first** | keep subaccount-first and enrich |
| "Always in sync" | **Keep polling, tighten it** | realtime push; hybrid |
| Control scope | **The line above** | read-only-only; let owners act on the queue |

---

## 2 · Architecture as it now stands

```
verse_memberships (the spine)
   │
   ├── verseMembershipPayloadService.buildMembershipPayloads(userId)
   │      ├── one projected membership read      (NOT compiled_payload — see §5)
   │      ├── loadCounters()  → 6 grouped reads, whole membership set
   │      ├── verseHeroImage.resolveHeroFromParts()   ← shared with Verse preview
   │      └── verseMembershipPayload.{resolveControls, resolveAttention,
   │                                  resolveRecipeProfile}
   │
   └── GET /rora/main/overview/poll
          ├── cockpit            (layout: slots, pins, default)
          └── membershipPayloads (keyed by verseId)   ← shipped ALONGSIDE
```

**Payloads sit beside the cockpit, never merged into it.** The cockpit owns the
Overview's own layout; a payload owns the Verse's answer. Folding one into the
other would make it impossible to tell which of them is wrong when a card
renders badly.

**Failure is contained.** If the payload build throws, the poll still returns
the cockpit and the Overview renders exactly as it did before any of this
existed. The client also keeps its previous payload map on a failed poll rather
than blanking every widget — a stale fact beats a card that empties itself.

### Payload shape (`MEMBERSHIP_PAYLOAD_VERSION = 1`)

```js
{
  version, verseId, slug, recipeKey, recipeLabel, templateKey, isPredefined,
  available,                       // false + reason when the Verse is unreadable
  identity:  { name, tagline, heroImageUrl, backgroundImageUrl,
               heroPalette, accentColor, fontClass, defaultSurface },
  viewer:    { role, customRole, standing, muted, joinedAt,
               isDefault, isPinned, displaySlot, subaccount },
  surfaces:  { profile, feed, activity },   // which detail panels this recipe has
  facts:     [ { key, label, value } ],     // ONLY what was measured
  attention: [ { key, label, count, section } ],   // read-only, role-gated
  controls:  [ { key, label, destructive, primary, order } ],
}
```

---

## 3 · Files

### New

| File | Role |
|---|---|
| `backend-logic/roraArch/contracts/verseMembershipPayload.js` (306) | The contract: closed control vocabulary, attention vocabulary, per-recipe profile registry, `resolveControls` / `resolveAttention`. Mirrors `joinedVerseFeed.js` deliberately — Main is becoming recipe-aware in two places and should learn **one** vocabulary. |
| `backend-logic/roraArch/services/verseMembershipPayloadService.js` (430) | Builds payloads from memberships. Batched counters. Also holds `setVerseMuted`. |
| `backend-logic/verseArch/shared/verseHeroImage.js` (132) | The **one** hero chain. `resolveVerseHeroImages(verse)` for a full row, `resolveHeroFromParts({builderConfig, heroUi})` for a projected one — asserted byte-identical. |
| `rora-frontend/src/main/components/renderers/VerseMembershipWidget.jsx` (195) | The widget. Renders a payload; owns no recipe knowledge; hands every write to its caller. |
| `rora-frontend/src/main/utils/verseHeroStyle.js` (59) | Paints a hero: image → palette → accent → neutral. Shared by orbit cards, overflow rows and the widget. |
| `backend-logic/tests/verseMembershipPayload.contract.mjs` (395) | 29 checks. The control rule lives here. |
| `backend-logic/tests/overviewPollEfficiency.contract.mjs` (186) | 11 checks. Badge fold + orphan guard. |

### Modified

- `roraArch/contracts/subaccountCockpit.js` — selects `role`; carries `verseStatus`; drops dead Verses and orphans; backfills membership-only rows; **projected** verse select.
- `roraArch/services/overviewService.js` — `computeBadgesForSlots` (batched) + pure folds; ships `membershipPayloads` on the poll.
- `roraArch/mainController.js` — `POST /rora/main/overview/verse-mute`.
- `verseArch/verseService.js` — preview now uses the shared hero chain.
- `main/sections/OverviewSection.jsx` — payload state; widget render; hero on cards; **slot positioning fix**; recipe-gated panels; overflow rows.
- `main/components/renderers/RendererFamilies.jsx` — slot renderers accept `heroStyle`.
- `main/main.css` — `.main-vmw-*`, `.main-overflow-row-*`.

### Test scripts

```
npm run test:overview-membership   # 29/29
npm run test:overview-poll         # 11/11
```

---

## 4 · Defects found and fixed (all measured, not inferred)

**Cards for deleted Verses.** Discarding a Verse changes `verses.status` and
leaves the subaccount *and* membership rows untouched; the subaccount-first
cockpit never looked. One live account: **31 cards → 19**, twelve pointing at
Verses that no longer exist.

**A phantom duplicate "Aesthetics Verse".** Subaccount 323:
`versetype = aesthetic_club`, `verse_id = NULL` — no verse row, no membership.
It pointed at nothing, and because `aesthetic_club` is a self-verse *template*
(not a predefined verse type) the dedupe never saw it, while `getVerseMeta`
labelled it "Aesthetics Verse".
**Population checked before fixing: 3 orphans total; two are `aesthetics`, a real
founder verse that must stay.** The guard therefore keeps a `verse_id IS NULL`
row only when its versetype names an actual predefined verse.

**The slot editor's layout was never honoured.** `displaySlot` (0–4, labelled
"Bottom Left"…"Bottom Right") was written and stored, but `slotSummaries` mapped
cards to positions by **array index**. Drop a card into "Bottom Right" and it
rendered wherever it sorted; a slot could never be left deliberately empty. Both
the orbit *and* the editor's draft now seed by position.

**Every card showed the viewer's own banner.** `resolveSlotBanner` fell back to
TEMPLATE metadata (identical across a template) and then to the **main account
banner**. Five cards for five Verses rendered one image.

**Role was never read.** `loadMembershipContextBySubaccount` selected
`verse_id, subaccount_id, status, verse(...)` — **no `role`** — so nothing
downstream could gate on anything.

**Three roles that don't exist.** Live census: only `owner` (56) and `member`
(41). `mod` is in the DB vocabulary but unused; custom roles ride
`metadata.custom_role`.

---

## 5 · Performance

Measured with `process.hrtime.bigint()` — **the WSL wall clock jumps**, and an
early `Date.now()` reading came back *negative*. Do not trust `Date.now()` deltas
on this box.

Before/after run back-to-back against the same network (39 slots, user 28):

```
badges   OLD = 3723 / 3637 / 3745 ms      NEW = 520 / 469 / 524 ms
cockpit      1225–1522 ms          →          739–895 ms
poll total   ≈ 5.5 s               →          ≈ 1.9 s          (~3x)
```

Three separate wins:

1. **Badges were per-subaccount** — 2–3 round trips each. `Promise.allSettled`
   does not help; the pool serialises them and each still pays full latency.
   **72 requests → 2–3, constant in N** (counted with a stubbed transport, so
   the number does not move when the network does). Tables involved are tiny
   (`verse_activity_events` 15 rows, `dm_members` 10, `dm_threads` 5) — checked
   *before* deciding batching was safe.

2. **`compiled_payload` was being hauled for a handful of values.** 966,682 →
   51,248 bytes (**19×**), 1312 → 269 ms on that one query. Fixed in *two*
   places: the payload service and — later, and easy to miss — the cockpit's own
   membership context query.

3. The badge **fold** is extracted as pure functions (`foldActivityRows`,
   `foldMessageRows`, `foldBadgeRows`) and tested directly. Request count proves
   the *shape* changed; only the fold proves the *answer* did not.

> **Correction to an earlier claim in this work:** I said `getVerseMetadata` was
> an N+1 in the payload service. **It is not** — it is cached with a TTL, so the
> dedupe there was harmless but not a win. The 19× byte reduction is real; that
> one was not.

---

## 6 · Judgements worth preserving

**A fact is emitted only when it was measured.** A Verse whose room count could
not be read shows *no* room fact — not "0 rooms". A measured zero *is* emitted.
Same rule for attention counts: `0` is dropped (nothing to attend to) and `null`
is dropped (nothing measured), for different reasons.

**A key absent from `setup_progress`/counters means "not observed", not "not
done".** `copy-invite` is the standing example — creating a link leaves no trace
on the Verse.

**A suppressed subaccount facet is `null`, not an emptied object.** A Reader
subscriber has no public face in the archive; rendering the absence of one fills
the card with a thing nobody was asked for.

**An unknown recipe gets a *working* generic profile**, and is given *every*
surface. One panel too many is a smaller wrong than the old failure, which was
handing unknown recipes the four-founder default including Messages.

**A starter channel is not "a channel of your own"**, and a starter's own topic
is not the owner's topic — both compare against what the starter shipped.

**An unreadable Verse still gets a card** that says so. A Verse *vanishing* from
your Overview is far more alarming than one admitting it has a problem.

**Owners are not offered `leave` or `deactivate`** — the backend already refuses
with `VERSE_OWNER_CANNOT_LEAVE`, and offering a button that will be refused is
worse than not offering it. A **dormant** member is not offered `Enter`.

**Per-verse mute lives on `verse_memberships.metadata`.** The obvious-looking
`verse_user_settings` is keyed on `verse_type` — a TEMPLATE — so muting one
Channel Hub would mute every Channel Hub. One live account holds 12 Verses on a
single template.

---

## 7 · Verified vs unverified

### Verified against live data
- Payloads build for real accounts; roles, facts, controls, heroes all correct.
- Controls role-gate correctly (member+predefined → no `leave`, no `invite`).
- Orphans 0, no duplicate Aesthetics, names/roles/`defaultSurface` intact after
  the query projection.
- Discarded Verses dropped (31 → 19 cards).
- Poll timings above.

### Verified in a browser — **once**
One capture landed in a healthy window and returned:
```
widget: { verseId "1", "Aesthetics Verse", kicker "Verse · Rora",
          facts ["Members 28"], controls [enter, mute, unpin, deactivate],
          heroStyle "…url(…)", subaccount "missMakim4" }
slots:  bottom-left = verseId 1 (displaySlot 0)   ← slot fix confirmed
overflow: "+35"
```

### NOT verified
- **A clean screenshot.** Every later attempt caught a LOADING frame or a dead
  network window.
- **The widget on a self-verse (recipe) card.** Only the predefined path has
  been seen render.
- The mute / leave / deactivate controls end-to-end through the UI.

---

## 8 · Environment — read this before spending an hour

**Supabase reachability from this WSL box FLAPS.** Not down, not up —
alternating, on the order of seconds to minutes. `curl` and `fetch` both time
out on 443 during a bad window (`connect=0.000000s`), with the sandbox on *and*
off. `api.rorasocial.com` stays reachable throughout; `github.com` also fails.
Direct `pg` over `DATABASE_URL` **keeps working** (different transport) — use it
for any read you can.

Consequences:
- A browser capture needs ~60–170 s. Windows are often shorter. Expect to retry.
- Any wall-clock measurement taken during a bad window is **timeout noise**
  (`cockpit=17216ms` is a 10 s connect timeout, not work). Gate measurements on
  a health check and discard runs over ~9 s.
- The local backend self-heals when the path returns; nodemon is watching.

**Getting a browser in (the recipe that works):**
1. `.env.recon` in `rora-frontend/` with empty `VITE_BACKEND_URL` /
   `VITE_API_BASE_URL` / `VITE_API_URL`, then
   `npx vite build --mode recon --outDir dist-recon`.
   (`.env.recon` beats `.env.local`, which deliberately points at prod.)
2. Serve `dist-recon` from a **same-origin** node proxy that forwards
   `/rora|/verses|/api|/uploads` to `127.0.0.1:5000`, rewriting Origin/Referer
   and stripping `Secure`/`Domain` from `Set-Cookie`. Prod CORS refuses
   localhost and port 5173 is usually held by another agent.
3. **Log in at `/rora/main/login`** — *not* `/auth/login`. Body is
   `{ identifier, password }`. Needs the `XSRF-TOKEN` cookie plus an
   `x-csrf-token` header from `GET /rora/main/csrf`.
   The wrong route cost an entire pass to a "bad credentials" theory that was
   false — the credentials in `backend-logic/.env` are correct.
4. Read those creds by **parsing the file**, not `grep | cut` — the password
   contains a shell-special character.
5. Authenticate via `request`, then
   `context.addCookies(...map(c => ({name, value, url})))` — spreading the
   stored cookie carries a `domain` that conflicts with `url`.

**Shared tree.** Two other agents work here (Messages, Feed/Profile). Expect:
mid-write syntax errors that crash nodemon (seen: `profileVerseLibrary.js`
mid-rename); a stray `backend-logic/rora-frontend/src` directory that will
swallow a `cd`; and someone else committing your work in a bundled commit —
which is what `dabb08a5` is.

---

## 9 · Open work

1. **Screenshot + self-verse widget render.** Only thing blocking a clean sign-off
   on the visual result.
2. **Poll is ~1.9 s, not fast.** Remaining split: cockpit ~0.8 s, payloads
   ~0.6 s, badges ~0.5 s. Next lever is probably an ETag/version on the poll so
   an unchanged Overview costs nothing — the user already chose "keep polling,
   tighten it".
3. **Controls are unexercised in the UI.** `mute` is a new endpoint;
   `deactivate` reuses the existing prompt; `invite` currently navigates into
   the Verse rather than opening the share sheet built earlier in this session —
   that is a deliberate stop, not an oversight, but it could be better.
4. **`attention` rows never fire in practice yet** — `verse_moderation_reports`
   and `verse_channel_access_requests` are both **0 rows live**, so the
   owner/mod half of the widget has never rendered with real content.
5. **Legacy detail panels still sit below the widget.** They are now
   recipe-gated, but they are the old surface; whether they survive at all is a
   product call nobody has made.
