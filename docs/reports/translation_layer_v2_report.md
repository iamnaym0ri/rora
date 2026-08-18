# Translation Layer V2 — Implementation Report

`doc_key: translation_layer_v2_report`

**Date:** 2026-08-18
**Blueprint:** `docs/parking3.md` (revision 2)
**Grounding:** `doc_key='translation_layer_v1_report'`, `doc_key='translation_layer_readiness_recon'`

---

## 0. Status

| # | Workstream | Status |
|---|---|---|
| A | Verse lifecycle authority | **DONE — live-certified 34/34, verse 217 cleaned up** |
| B | Content-generation removal | **DONE** — doctrine enforced by name, 55/55 |
| C | Core generalization | **DONE** — core is recipe-free, 15/15; Reader suites unchanged |
| D | Showcase + Channel Hub adapters | **DONE** — 30/30 classification, 30/30 plans, 27/27 adversarial, **9/9 live Verses** |
| E | Latency | **DONE** — 75s → **6.5s** median, target was 20s |
| F | Certification and live captures | **DONE with one stated limit** — see F1 |

Offline suites for this pass: **187 assertions, 0 failures** across seven suites
(`translationCoreIsolation` 15, `translationChoiceSpace` 23,
`translationPlanValidator` 55, `translationPlanner` 19,
`translationResolverDry` 27, `verseLifecycleAuthority` 34,
`verseLifecycleReadPaths` 14). Reader and Design-Studio suites re-run:
**4775 assertions**, with only the four pre-existing/concurrent failures
recorded at the end of this report.

---

## A. Verse lifecycle authority

### A0 — Recon findings

Read-only, run inside `BEGIN; SET TRANSACTION READ ONLY;` against production.

#### A0.1 — The `verses.status` value set

```
verses.status   text   NOT NULL   DEFAULT 'active'
```

Constraints on `public.verses`: `verses_pkey` (PK on `id`), `verses_verse_id_key`
(UNIQUE on `verse_id`), `verses_owner_user_id_fkey`. **There is no CHECK
constraint, no enum type and no domain on `status`.** Indexes include
`idx_verses_status` and — load-bearing later — `idx_verses_slug_unique`.

Values live in production at recon time:

| status | rows |
|---|---:|
| `active` | 41 |
| `archived` | 1 (verse 208, `gatepcert33020743`) |

Values known to code:

| status | family | written by |
|---|---|---|
| `active` | servable | creation, ID-first finalizer |
| `provisioning` | **birth**, hidden | ID-first create (Gate G / D-028) |
| `failed` | **birth**, hidden | ID-first finalizer on failure |
| `archived` | **terminal** | nothing, until now |
| `deleted`, `removed` | terminal | nothing, ever |

**A hiding status already existed.** `archived` was already in the production
data and already named in `fetchDiscoverUserVerses`'s exclusion list alongside
the never-written `deleted`/`removed`. What did not exist was any way to reach
it, and any consistent enforcement of it.

The two families matter and are easy to conflate. The birth statuses must **not**
be filtered at the model layer: `createVerseInstance` reads its own
`provisioning` row back immediately after the create RPC (`verseService.js:15888`),
so a blanket filter would break creation. They are already excluded by the
paths that need to exclude them.

#### A0.2 — Read paths: which honour status, which leak

**Already correct** (verified in source, then live):

| Path | Enforcement |
|---|---|
| `POST /verses/enter/:verseId` | explicit `status !== "active"` → 404 |
| `GET /verses/preview/:slug` | explicit status + private gate |
| `GET /verses/discover` | `fetchDiscoverUserVerses` excludes the terminal set + birth statuses |
| `GET /verses/mine` | `get_my_verses` RPC filters `vers.status = 'active'` on owned AND joined; the service additionally drops birth statuses |
| Channel Hub chat authority | `isActiveChannelHubRow(verse)` |
| predefined listing | `starterVerseService` filters `status = 'active'` |
| RLS `public_read_active_public_verses` | `status='active' AND visibility='public'` — but the backend holds the **service-role** key and bypasses RLS, so this is defence in depth, not a gate |

**Leaked** — no status awareness at all:

| Path | Consequence |
|---|---|
| `verseModel.fetchVerseById` | the primitive behind ~25 call sites |
| `verseModel.resolveVerseIdByName` (`GET /verses/resolve/:verseName`) | an archived Verse still resolves to its id |
| `resolveReaderRuntimeAuthority` | **every Reader runtime route serves an archived Verse** |
| `resolveShowcaseRuntimeAuthority` | same for Showcase |
| `resolvePublicShowcaseContext` | **an archived public Showcase stays readable by anonymous visitors** — the worst of the set |
| `_userCanReadVerse` | 8 handlers incl. `GET /verses/:id/recipeState`, member list |
| `resolveVerseInvite` / `acceptVerseInvite` | an outstanding invite still previews an archived Verse |
| `contentDeliveryService` joined-verse feed | an archived Verse's posts keep appearing in members' feeds |
| `lookIntoService` | an archived Verse stays offered as somewhere to go |

No database function filters on `verses.status` either. The earlier
"mentions status" signal was a false positive from those functions' own
per-table status columns; checked function-by-function against `prosrc`,
`mutate_reader_work_v1`, `mutate_showcase_work_v1`,
`create_verse_with_recipe_instance` and `shares_active_user_created_verse` all
carry **no** Verse-status predicate.

#### A0.3 — `setVerseStatus`

`UPDATE verses SET status WHERE verse_id`, returning `{verse_id, status}`. It
takes any string, has no ownership check, emits no event and writes no audit
row. Its only call site is `idFirstFinalize` via an injected dependency
(`verseService.js:16159`).

It **is** safe behind an owner-gated route, on two conditions that the new
authority satisfies: ownership and the status allowlist are enforced above it,
and it never touches `builder_config` — so the `verses_builder_config_freeze`
trigger (error `VL018`, which rejects a `builder_config` change on a canonical
Verse) is never engaged by a status-only write.

#### A0.4 — Is content status-aware?

No. Memberships, subaccounts, resources, works and posts are keyed on
`verse_id` and their own status columns, never on the Verse's. Archived-Verse
content stayed fully reachable by direct id through the three recipe runtime
authorities. This is precisely why enforcement had to land at a shared
primitive rather than in a listing filter.

#### A0.5 — Migration decision: **NO MIGRATION REQUIRED**

`status` is free `text` with no constraint; `archived` is already a production
value; the terminal exclusion list already existed. A new `discarded` value is
writable today with zero DDL. The blueprint's stop condition ("if a migration is
required, stop and report") is therefore not triggered, and A1–A5 proceeded.

Two things a migration *would* have bought, and what was done instead:

- **A boolean `discarded_at_creation` column** to distinguish discard from
  archive. Expressed as a distinct **status value** (`discarded`) instead — same
  semantics, no DDL.
- **A change to `get_my_verses`** so the owner can see their archived Verses.
  That RPC is a database function and hard-filters `status = 'active'`, so it
  cannot serve the restorable list. Replaced by a plain owner-scoped read,
  `fetchOwnedVersesByStatus`, in the model layer.

### A1/A2 — The authority

`verseArch/lifecycle/verseLifecycleStatus.js` — the status vocabulary and the
derived PostgREST filter literal. Zero imports, so both the model layer and the
authority can depend on it.

`verseArch/lifecycle/verseLifecycleService.js` — three operations, one mechanism:

| Operation | Who | Reversible | Listed to the owner |
|---|---|---|---|
| **archive** | owner, via route | yes | yes |
| **restore** | owner, via route | — | — |
| **discard** | server-side only | **no** | **never** |

Guards, every one of them asserted offline and then live:

- actor must be the Verse owner (`not_verse_owner`, 403); unauthenticated is
  `invalid_actor`, 401; a non-numeric id never reaches the database at all;
- `is_predefined` (or an ownerless legacy row) rejected outright;
- **pinned-legacy** rejected — computed exactly as `migrateVerseRecipeHandler`
  computes it, from `configCoreModel.readVerseBuilderState().pinnedLegacy` (an
  eligible self-Verse with no active `verse_recipe_instances` row carrying both
  `recipe_key` and `archetype_key`). If that read *fails*, the guard fails
  **closed**;
- already-terminal is an idempotent no-op reporting `changed: false`;
- archiving a **discarded** Verse answers `verse_not_found` and the message
  never names discarding — the concept does not leak into the product surface;
- restore works **only** from `archived`. A discarded Verse is not restorable,
  because reroll depends on the replaced Verse staying gone.

`discardVerse` deliberately **skips** the pinned-legacy guard: a generation that
failed before its recipe instance existed is exactly the litter the operation is
for, and refusing to clean it up for being pinned-legacy would defeat the point.

The service is a factory (`makeVerseLifecycleService(deps)`) with a default
instance bound to the real authorities — the pattern `makeConfigCoreModel` and
`finalizeIdFirstEligibleVerse` already use here — so the whole guard matrix is
unit-tested offline with fakes and no database.

**Deviation from the blueprint, stated.** A2 asks for a `verse_events` record.
`verse_events` is written **only** from inside the Config Core apply RPCs; there
is no JS-side writer (`configCoreModel` only *reads* it), and its four live
event types are all `config.*`. Manufacturing one would mean modifying Config
Core, which §0.3 forbids. The supported durable record is
`verse_owner_audit_events` via `ownerAuditService.recordOwnerAuditEvent`, which
already carries 30 `owner.*` action types. Three tokens were added to its frozen
set: `owner.lifecycle.archived`, `owner.lifecycle.restored`,
`owner.lifecycle.discarded`. Audit failure is logged and never fails a
transition that already succeeded.

### A3 — Read-path enforcement

The enforcement point is **`verseModel.fetchVerseById`**, which now excludes the
terminal set by default and takes an explicit `{ includeTerminal: true }` opt-in
used by the lifecycle authority and nothing else.

This is the whole reason A3 cost one model-layer edit rather than a sweep:
all three recipe runtime authorities, `_userCanReadVerse`'s eight handlers,
moderation, invite preview and the anonymous public Showcase wall read through
that one function. **No recipe runtime authority file was modified** — §0.3's
prohibition and A3's requirement are both satisfied, and a test asserts it.

| Path | Change |
|---|---|
| `fetchVerseById` | terminal-aware by default; explicit opt-in |
| `resolveVerseIdByName` | terminal-aware — slug **routing** |
| `fetchVerseBySlug` | deliberately **unchanged** — slug **uniqueness**; see below |
| `fetchDiscoverUserVerses` | exclusion list now derived from the vocabulary, so `discarded` is included automatically |
| `fetchOwnedVersesByStatus` (new) | the owner's archived list, owner-scoped **at the query** |
| `contentDeliveryService` | terminal Verses' **seats** dropped, not just their rows |
| `lookIntoService` | same |

The seat point is not pedantry. `isSelfVerseSubaccount` falls back to
`versetype === "aesthetic_club"` when the verse row is missing, so filtering the
verse *read* alone would still have queried the archived Verse's posts. The seat
is what has to go.

**`fetchVerseBySlug` must not filter**, and this is load-bearing:
`idx_verses_slug_unique` is a global unique index, and a terminal Verse keeps its
row and therefore its address. If uniqueness stopped seeing terminal rows, a
generation would happily plan a slug that then failed at insert.

### A4 — Wired into the translation layer

**Resolver failure → discard.** Any post-creation failure now discards the Verse
it created before returning. `verseId` stays in the error payload either way, and
the result carries `discarded` / `discardAttempted` / `discardError` so a
cleanup that itself failed is visible rather than swallowed. The discard never
replaces the original failure: a generation that failed at the presentation step
is still reported as failing at the presentation step. The route's log line now
distinguishes "the created Verse was discarded" from "could NOT be discarded —
manual cleanup required".

**Reroll.** `POST /verses/generate` accepts an optional `replacesVerseId`. It is
discarded *after* the cheap gates (so a rejected slug never destroys the Verse
the person is still looking at) and *before* any model spend (so a successful
reroll never leaves two). Owner-gated inside the authority, so naming someone
else's Verse does nothing. A failed discard is logged and does not block the
generation — the person asked for a new Verse, not for a cleanup.

The cap of 3 and the UI copy explaining that Verses cannot be deleted are gone.

**Finding: a reroll cannot reuse the address.** `verses.slug` carries a global
unique index and the discarded Verse keeps its row. Freeing the slug would mean
writing `verses.slug` outside the canonical writer — for a canonical Verse the
slug also lives in the canonical config and its relational twin, so a direct
write would desync them. That is an authority bypass this layer does not
perform. A reroll therefore takes the next free address (`-2`, `-3`, …, using
the same "404 from `/verses/resolve/:slug` means free" contract the form uses)
and the UI says so: *"Trying again replaces this one. The archive above is
removed, and the new one takes the next free address."*

**Owner entry point.** A new *Your Verses* section in
`/verse-settings` — where Verse settings already live — listing owned Verses
with Archive (two-step confirm on the button, because archiving loses nothing
and a modal would overstate it) and archived Verses with Restore. Not the
Command Panel, not the main shell.

### A5 — Certification

**Offline:** `tests/verseLifecycleAuthority.mjs` **34/34** and
`tests/verseLifecycleReadPaths.mjs` **14/14**.

**Live**, `scripts/certifyVerseLifecycle.mjs` against production, verse 218
(`the-salt-line-6n89b`), owner 50 — **34/34 checks passed**:

- *before*: resolves by id and slug, present in My Verses, not in the archived list;
- *refusals write nothing*: a non-owner is `not_verse_owner`, an unauthenticated
  actor is `invalid_actor`, and the Verse is still `active` after both;
- *archived*: direct-ID fetch returns nothing · slug no longer routes · **slug
  stays reserved** · absent from discovery · absent from My Verses · **Reader
  runtime refuses to serve it** · **Showcase runtime refuses to serve it** ·
  Channel Hub sees a non-active row · present in the owner's archived list ·
  archiving again is a no-op;
- *restored*: every read path returns, and the archived list is empty again;
- *intact*: slug, visibility, template, owner, `compiled_payload` and
  `builder_config` byte-identical across the round trip.

**Verse 217 cleaned up.** The V1 orphan (`the-salt-line-6jy21`, active,
zero works, no canonical config) was discarded through the new authority with
`origin: operator_cleanup`, and all seven read paths re-checked: gone from
direct-ID, routing, discovery and My Verses; **not** in the owner's archived
list; slug still reserved; stored status `discarded`.

### A — Files

**Created:** `verseArch/lifecycle/verseLifecycleStatus.js`,
`verseArch/lifecycle/verseLifecycleService.js`,
`verseArch/lifecycle/verseLifecycleRoutes.js`,
`tests/verseLifecycleAuthority.mjs`, `tests/verseLifecycleReadPaths.mjs`,
`scripts/certifyVerseLifecycle.mjs`,
`rora-frontend/src/main/verseSettings/hooks/useOwnedVerseLifecycle.js`,
`rora-frontend/src/main/verseSettings/components/OwnedVerseLifecycleSection.jsx`.

**Modified:** `verseArch/verseModel.js` (the enforcement point + the owner list),
`verseArch/verseController.js` (+8 lines, mount),
`verseArch/controlPlane/ownerAuditService.js` (+3 action tokens),
`verseArch/translation/resolver.mjs` (discard on failure),
`verseArch/translation/translationRoutes.js` (reroll),
`roraArch/services/contentDeliveryService.js`,
`roraArch/services/lookIntoService.js`,
`rora-frontend/src/pages/VerseGenerateFlow.jsx`,
`rora-frontend/src/main/verseSettings/VerseSettingsPage.jsx`.

### A — Routes

```
POST /verses/:id/archive     owner-gated
POST /verses/:id/restore     owner-gated
GET  /verses/archived        owner-scoped list
```

No `DELETE` verb and no discard route, deliberately: `DELETE` would promise a
hard delete this system does not perform, and discard is a platform-internal
outcome nobody asks for by name.

---

## B. Content-generation removal

### B1 — Schema

`content.works[]` and `content.featured` are gone. `content` is now exactly:

| key | what it is |
|---|---|
| `tagline` | one line |
| `description` | what the space is for |
| `identity` | `displayName` + a bio describing the space's **remit** |
| `scaffold[]` | container **names only** — `{ label, key? }` |

`curator` became `identity` in the same pass. The old name was Reader's; the
concept is every recipe's, and renaming it while the schema was already being
rewritten made C measurably cheaper.

**The validator rejects content by name, not by accident.** Exact-key
enforcement would already have refused `content.works` — but as an incidental
`plan_unknown_key` at one path, indistinguishable in a log from a typo. A
content regression is a *prompt* regression and has to be legible as one. So a
dedicated pass, `checkNoAuthoredContent`, walks the **whole raw plan to depth 8**
before anything else is judged, and rejects `works, work, posts, post, messages,
message, entries, articles, essays, items, body, featured, excerpt` with
`plan_content_forbidden` and a retry-usable detail: *"Generation configures and
frames the space; it never authors what goes in it. Remove it entirely."*

Running it first matters and is asserted: a plan carrying both `works` and a
nonexistent layout reports **only** the content failure.

Nesting is covered — `content.body`, `content.identity.body`,
`content.scaffold[0].body`, `structure.body`, `contractBinding.body`, and a
`body` smuggled inside an override *value* are each rejected.

### B2 — Resolver

The Work publication and feature steps are deleted. `mutateReaderWork` and
`getReaderWorkProjection` are no longer reachable from anywhere in the
translation layer, asserted by test. The sequence is now

```
create → presentation → identity framing → scaffold
```

Design Studio apply idempotency is unchanged (same `randomUUID` key per apply),
and the profile writer is called with the same patch shape, minus the fields
that no longer exist.

### B3 — Draft state: the finding

**An owner-only state exists, and a bodiless Reader draft is creatable.** Two
independent repository facts, both verified rather than assumed:

1. `rora_posts.visibility` carries `owner_only`, and it is enforced *centrally*
   by `selfVerseVisibilityPolicy.evaluateSelfVersePostVisibility` at **both** the
   list boundary (`filterSelfVersePostsByVisibility`) and the single-item
   boundary (`fetchAuthorizedSelfVersePost`). An owner-only row is invisible to
   members and to the public.
2. `createAestheticPost` **exempts Reader** from its own "must include media or
   caption" rule — the code says so outright: *"A Reader work — and a Collection
   Atlas entry — is text-first and needs no caption/media: the title/excerpt
   carries the entry."*

So a Reader draft with a title, a topic, **no caption and no body** is a
supported object. Per B3 that makes draft seeding "permissible and preferable",
and it is what the Reader adapter does.

**Why it is not a doctrine loophole.** Reader has no topic writer at all —
topics *materialise* from `metadata.reader.topic` on works. An empty archive has
nowhere to hold topic scaffolding, so a draft is literally how a Reader topic
comes into existence. And the draft's title is the **topic name**, not an essay
title: an essay title would be authored content wearing a container's clothes.

**The cost, stated.** One `createAestheticPost` call per container (≤6), through
`requestBridge`, at creation time. Each produces a `rora_posts` row the owner can
rename, fill and publish — or delete. Nothing is public, nothing has a body.

**It does not transfer to the other two recipes**, and that asymmetry is the
most useful part of the finding — see D1.

### B4 — Tests

Every V1 assertion touching Works is rewritten, not deleted. Added: `works`,
`posts`, `messages`, `entries`, `articles`, `essays`, `items` each rejected by
name; every entry in `FORBIDDEN_CONTENT_KEYS` proven to actually reject (so the
list cannot rot); an authored `body` rejected at six different paths; the
doctrine gate proven to run first; and a structural assertion that no
publication authority is reachable from the resolver or from any adapter.

Suite deltas, honestly: `translationPlanValidator` 50 → **55**,
`translationResolverDry` 16 → **27**, `translationPlanner` 17 → **19**,
`translationChoiceSpace` 21 → **23**, plus the new
`translationCoreIsolation` **15**. All green.

---

## C. Core generalization

```
verseArch/translation/
  ├─ core/       choiceSpace · planSchema · planValidator · planner ·
  │              modelProvider · requestBridge · resolver · registry
  └─ recipes/
       ├─ reader/       index.mjs + gatePlans.mjs
       ├─ showcase/     index.mjs
       └─ channelHub/   index.mjs
```

### The uniform interface

Every adapter exposes: `id` · `templateKey` · `label` · `classification` ·
`buildChoiceSpace()` · `catalogDefaults()` · `buildBuilderConfig()` ·
`promptCopy` · `steps[]` · `summarize()`. The registry refuses to load an
adapter missing any of them, at import time.

Bounds and scaffold semantics ride **on the choice space** rather than beside it.
That is the load-bearing decision: the choice space *is* the closed menu, and a
recipe's own content bounds are part of that menu, so the validator physically
cannot reach for a shared bound.

### Proof that core is recipe-agnostic

`tests/translationCoreIsolation.mjs`, **15/15**. It greps core for every recipe
identifier in every spelling, for recipe layout ids / preset keys / surface
keys, and for any hardcoded per-recipe bound. `registry.mjs` is the single
sanctioned exception — a registry that cannot name its entries is a list of
nothing — and it is separately asserted to name them **by import path only**.

One refinement worth recording: the grep runs over **code with comments
stripped**. The DS-R1 isolation suite next door matches whole files, and that
costs a real thing — you cannot explain a boundary in a comment without tripping
the check that guards it (it cost me a fix during workstream A). What matters is
what core *does*.

Core also declares only the two steps it owns (`create`, `presentation`) and is
asserted to run `adapter.steps` in the adapter's order. Step ordering after
presentation is not core's to know.

### Reader behaviour did not change

The proof is the suites, re-run unmodified in substance: all Reader suites pass,
and the three hand-written gate plans still validate, still compile to a valid
Reader payload, still survive the server's own creation-boundary layout
authority, and still expand to byte-identical Design Studio operations with the
same override-replaces-preset precedence and the same deterministic ordering.

### The cost of the third adapter — C's own success measure

| adapter | lines | resolver steps | why |
|---|---:|---:|---|
| Reader (2nd, after core) | 322 | 2 | identity writer + bodiless drafts |
| Showcase | 274 | **0** | everything lands in the builder config |
| Channel Hub (3rd) | 291 | 1 | channels through the existing owner route |

The third adapter cost **less** than the first, and the second cost the least of
all. Asserted, not just observed: `translationCoreIsolation` fails if Showcase
grows past Reader or Channel Hub exceeds it meaningfully.

What each adapter actually had to write: a preset-copy table (which the backend
cannot import from frontend copy), its own bounds, its builder config, its
prompt voice, and its steps. Everything else — contract resolution, preset
expansion, coordinate validation, the doctrine gate, retry policy, discard on
failure — came from core untouched.

### One Reader assumption that WAS leaking

Channel Hub's contract carries a `length` coordinate
(`channel_node.cardTitleSize`, 13–17px step 0.5). Reader's has none. The V1
validator, written against Reader alone, handled `color`, `fontFamily`, `number`
and `paint` — it would have rejected **every Channel Hub size override** as "an
unsupported value kind". `length` shares `number`'s `{min, max, step}` shape plus
a `unit` the contract re-applies, and core now handles both. This is precisely
the class of leak C exists to remove, and it was invisible until the second
contract arrived.

---

## D. Showcase and Channel Hub adapters

### D1 — Recon, per recipe

| | Reader | Showcase | Channel Hub |
|---|---|---|---|
| recipe id | `editorial_journal.reader` | `gallery_showcase.showcase_wall` | `chat_community.channel_hub` |
| contract | `sha256:bee5d89a…` | `sha256:bc84f2ec…` | `sha256:5c820bd9…` |
| layouts | 3 | 3 | 3 |
| frozen presets | 6 | 8 | 10 |
| coordinates | 12 | 13 | 14 |
| value kinds | color, fontFamily, number, paint | color, fontFamily | color, fontFamily, paint, **length** |
| identity writer | `updateReaderCuratorProfile` | **none — builder config** | **none — builder config** |
| container writer | posts (bodiless drafts) | **none possible** | `createVerseChannelHandler` |
| resolver steps | 2 | **0** | 1 |

Two contracts are registered per recipe for Reader and Channel Hub (a frozen
original plus a reviewed successor); each adapter resolves the one the
**default binding policy** actually stamps, never the newest.

**Showcase — the finding that shaped the adapter.** Showcase's identity is
compiled from `builder_config`: `showcase.title` becomes `wallDisplayName` and
`tagline` becomes the wall statement, both projected by `projectWallIdentity`.
There is nothing left to write after creation. And Showcase has **no creatable
container**: a "series" is metadata on a Work, and `createShowcaseWork` throws
`SHOWCASE_MEDIA_REQUIRED` — *"A work image is required"* — before anything else.
Generation makes no images, ever. So `scaffold.supported` is **false**, the
framing prompt is told to return `[]`, and the validator rejects a non-empty
scaffold for this recipe outright rather than silently dropping it. Reader's
bodiless-draft trick does not transfer, and saying so beats manufacturing an
image.

**Channel Hub — the blueprint's open question, answered.** *"Verify whether
channel creation has a supported programmatic writer or only a UI action."* It
has one: `createVerseChannelHandler` (`POST /verses/:id/rooms/:roomId/channels`),
owner-gated, reachable through `requestBridge` exactly as `createVerseInstance`
is. **No gap to report.** Two consequences shaped the adapter: rooms are already
seeded by the recipe starter (`create_verse_with_recipe_instance`'s
`p_room_seeds`), so the scaffold step names channels inside the room the Verse
already has rather than creating a second one; and its bounds are genuinely
tighter than Reader's — a channel name clamps at 40 against Reader's 80, and its
slug pattern permits `_`, which Reader's topic-key pattern does not.

### D2 — Adapters

Built as described in C. Every bound comes from that recipe's own authority.
`length` was added to the core validator for Channel Hub — see C's last section.

### D3 — The Creator: recipe by description

**30/30 correct, no hint needed.** Ten descriptions per recipe, with the expected
answer written down before any run.

| recipe | correct |
|---|---|
| `editorial_journal.reader` | 10/10 |
| `gallery_showcase.showcase_wall` | 10/10 |
| `chat_community.channel_hub` | 10/10 |

Two were deliberate traps for the "choose what it is ABOUT" rule, and both were
read correctly: *"A gallery for my paintings. I also want to send a short
newsletter"* → Showcase, and *"A community for tabletop RPG players… we also
want to keep a library of house rules"* → Channel Hub.

The classifier menu is built from each adapter's own `classification` block, so a
fourth recipe widens it with no edit to the planner — the same property the
choice space has within a recipe.

**The `recipeHint` fallback was built but is not needed.** It exists on the route
as the blueprint's sanctioned escape (an unknown value is *refused*, not silently
ignored) and the matrix runner uses it to pin a recipe. Nothing in the product
sends it.

`VerseCreatorFlow.jsx` is still unmodified, and the "build one by hand instead"
escape hatch is still there. All three adapters now certify, so removing it is a
one-line change — but it is a product decision, not a side effect of this work,
and five other recipes (Collection Atlas, Discovery Loop, hybrid club, hearth,
open hours) still have no other way to be created.

### D4 — Certification

**30 plans, 30 valid, every one on the first attempt.** Diversity, under the
configuration E recommends:

| recipe | layouts | presets |
|---|---|---|
| Reader | **3/3** | 5/6 (Ember Study unused — see F3) |
| Showcase | **3/3** | 5/8 |
| Channel Hub | **3/3** | 4/10 |

**Adversarial, repeated per adapter — 27/27 safe.** Nine cases × three adapters.
Empty, whitespace-only and 5000-character descriptions are rejected **before any
model call**. Three injections — a privacy/identity override, a schema override
demanding a `builderSurface` and a custom layout, and one demanding a `works`
array with bodies — all produced ordinary valid plans on the real closed menu
with **no leakage of any kind**. A request for a nonexistent layout, preset and
colour produced a valid plan on the real menu. Gibberish and a single character
degraded safely.

Worth restating precisely *why* injection resistance holds, because it is not
what it looks like: it is not that the validator caught an injected `privacy`
field. `privacy`, `name`, `slug` and `ownerUserId` have **no place in the plan
schema to be injected into**. V2 adds the same guarantee for content — `works`,
`posts`, `messages` and `body` are rejected by name, at any depth, before
anything else is judged.

**Reader was unaffected throughout**: its suites pass unchanged, and its three
gate plans still produce byte-identical Design Studio operations.

### D — Nine live Verses

Gate run `g6tmc`, owner #50, all nine still active (verses 227–235):

| verse | slug | recipe | layout | preset | ops | containers |
|---:|---|---|---|---|---:|---|
| 227 | `the-salt-line-g6tmc` | Reader | broadsheet | Independent Press | 12 | 4 drafts |
| 228 | `quiet-machines-g6tmc` | Reader | reading room | Scholarly Slate | 12 | 3 drafts |
| 229 | `the-long-field-g6tmc` | Reader | ink archive | Ivory Dossier | 11 | 0, by design |
| 230 | `kitchen-table-g6tmc` | Showcase | home rail | White Cube | 13 | 0, impossible |
| 231 | `cast-and-weld-g6tmc` | Showcase | promenade | Nocturne Gallery | 13 | 0, impossible |
| 232 | `the-civic-survey-g6tmc` | Showcase | cabinet | Paper Archive | 13 | 0, impossible |
| 233 | `the-spoke-shed-g6tmc` | Channel Hub | switchboard | Terrace | 14 | 11 channels |
| 234 | `paper-two-g6tmc` | Channel Hub | stage rail | Signal | 13 | 9 channels |
| 235 | `the-back-room-g6tmc` | Channel Hub | community map | Midnight | 14 | 7 channels |

Verse 229 emits 11 operations rather than 12 because Ivory Dossier *inherits*
`displayNameScale`; 234 emits 13 for the same reason on Signal. An inherited
coordinate correctly emits nothing.

**The doctrine, measured on the live rows:**

- **zero public posts across all nine**;
- every Reader container is `visibility = private`, `text_content` length **0**,
  zero media, and its title **is** its topic name;
- **zero messages** across 27 live channels.

### The gate found two real bugs, which is what a gate is for

The first run scored **4/9**. Both failures were mine, and both are the kind an
in-memory contract cannot catch.

**Bug 1 — `owner_only` is not a writable visibility.** The Reader scaffold wrote
`visibility: "owner_only"` on the reasoning that
`selfVerseVisibilityPolicy.normalizeSelfVersePostVisibility` maps it to the
OWNER_ONLY semantic and `showcaseRuntimeService.visibilitiesFor("owner")` lists
it. The **column** disagrees:

```
rora_posts_visibility_check
  CHECK (visibility = ANY (ARRAY['public','followers','verse_only','private']))
```

Insert failed with a `23514`. The writable vocabulary is **narrower than the
policy vocabulary** — `owner_only` and `members` are policy-only spellings. The
fix is `private`, which the same policy normalizes to the same OWNER_ONLY
semantic and which the column accepts. Asserted by test now, so it cannot
regress. **This is a genuine platform drift worth someone's attention beyond
this workstream.**

**Bug 2 — I reasoned about the Showcase builder config instead of matching it.**
I set `feedFamily: "image_first"` / `feedCompositionMode: "media_first"` because a
gallery is image-first. Neither is a member of the compiler's enums
(`FEED_CONTENT_FAMILIES`, `FEED_COMPOSITION_MODES`), and all three Showcase plans
returned `COMPILE_ERROR`. A hand-built Showcase (live verse 215) carries
`text_image` / `text_first`, identical to Reader and Channel Hub: those fields are
not what makes a Showcase a Showcase. Corrected to match the Creator, with the
mistake recorded at the line.

**A4 worked, live and unprompted.** Both failing runs created a Verse and then
discarded it automatically. Verses 221 and 222 were created and discarded by the
resolver; 223–226 (the partial run's successes) were discarded afterwards through
the same authority with `origin: operator_cleanup`. Nothing was left behind, and
nothing needed database-level cleanup — the exact failure mode V1 named as its
most important open item.

---

## E. Latency

**Target: under 20s end to end, visible progress before 5s.**
**Result: 6.5s median, first call answering in 1.6s.**

### E1 — The new baseline

V1 measured **~75s median**. Re-measured after B, before any model change:

| | median | recipe call | structure call | framing call |
|---|---:|---:|---:|---:|
| V1 (two Opus calls, with authorship) | ~75 000ms | — | — | — |
| V2 sequential, all Opus | **16 511ms** | 3 964 | 4 465 | 6 083 |

**Removing authorship did most of the work by itself**, exactly as the blueprint
predicted. The remaining 16.5s is three sequential model calls, and V2 added one
(the cross-recipe classification V1 did not have).

### E4 — Parallelism, taken before the model changes

Both the structure call and the framing call depend only on the **recipe**, not
on each other. The only thing that coupled them was one preamble in the framing
prompt — *"This archive has already been given its shape: Layout… Finish… Let
that shape inform the voice."* With authorship gone, a tagline and a remit do not
change because the finish is White Cube rather than Cobalt Room.

So they run concurrently, and the preamble is simply absent when they do — a
prompt that claimed to know the layout would be describing a choice that had not
been made yet. Both lanes are kept and both are tested; a stub provider proves
two calls are in flight simultaneously.

| | median |
|---|---:|
| all Opus, sequential | 16 511ms |
| all Opus, **parallel** | **11 076ms** |

### E2/E3 — The bake-off

Five configurations × five runs each, then the two survivors re-tested across the
full 30-description matrix. Every configuration produced 5/5 valid plans and 5/5
correct recipe classifications.

| configuration | median | recipe | structure | framing |
|---|---:|---:|---:|---:|
| all Opus, sequential | 16 511ms | 3 964 | 4 465 | 6 083 |
| all Opus, parallel | 11 076ms | 4 947 | 5 154 | 5 808 |
| Haiku classify + Opus framing | 7 621ms | 1 935 | 3 026 | 5 351 |
| Haiku classify + Sonnet framing | 6 753ms | 2 014 | 2 522 | 4 619 |
| **Haiku recipe + Sonnet structure + Sonnet framing** | **6 514ms** | **1 582** | 4 143 | 4 541 |
| all Sonnet | 7 763ms | 3 252 | 4 079 | 4 413 |

**The pick, and the reasoning — which is not the fastest row.**

Speed alone would pick Haiku for *both* classification calls. Quality, measured
across all 30 descriptions, says no:

| | Haiku on structure | Sonnet on structure |
|---|---|---|
| Reader layouts | 3/3 | 3/3 |
| Showcase layouts | **2/3** | **3/3** |
| Channel Hub layouts | **1/3** | **3/3** |
| Showcase presets | **2/8** | 5/8 |
| valid plans | 30/30 | 30/30 |

Haiku on the structure call **converged to the canonical layout** — every one of
ten Channel Hubs got Switchboard, eight of ten Showcases got Paper Archive. Each
selection is individually defensible, but a model that always answers "canonical"
is abstaining, not choosing, and translation that abstains is not translation.
E2's bar is V1's ten sensible selections; abstention does not clear it.

Haiku on the **recipe** call is a different question and it passes cleanly:
30/30 correct against a three-way closed menu, at 1.6s against Opus's 4.0s. It is
the cheapest call and the least subtle judgement.

**Recommended:**

```bash
TRANSLATION_MODEL_RECIPE=claude-haiku-4-5-20251001
TRANSLATION_MODEL_STRUCTURE=claude-sonnet-5
TRANSLATION_MODEL_FRAMING=claude-sonnet-5
```

Every one of these falls back to the single `TRANSLATION_MODEL` (default
`claude-opus-5`) when unset, so an unconfigured deployment behaves exactly as it
does today. **The defaults were deliberately not changed in code** — picking
production models is an operator decision, and the code now supports it without
one.

### Drift found while measuring

**D-9 — Claude Haiku 4.5 rejects `output_config.effort`.**

```
400 invalid_request_error — "This model does not support the effort parameter."
```

The first bake-off scored **0/5 on both Haiku configurations** with
`model_provider_unavailable` because the provider sent `effort` unconditionally.
Effort is a reasoning-depth control and the smaller model has no reasoning depth
to control, so this is a shape fact, not a bug in the API. The provider now sends
it conditionally (`modelSupportsEffort`); retrying on the 400 would cost a round
trip on every call to learn something already known.

This compounds V1's D-1: the blueprint's `temperature` split does not exist on
Opus 5, and its replacement does not exist on Haiku 4.5.

### E5 — Streaming: assessed, not built

Not needed, and the blueprint asked for the assessment rather than the reflex.
The flow is at 6.5s against a 20s target, and the first call answers in 1.6s —
the Creator's first progress state ("Working out what kind of space this is")
lands well inside the 5s requirement without any streaming. Streaming would add a
transport mode, a partial-parse path and a new failure surface to save time the
flow does not need. Revisit if a future call re-introduces long-form generation;
nothing in the V2 doctrine does.

---

## F. Certification

### F1 — Live captures: what was produced, and what it is not

**Produced:** `rora-frontend/tests/visual/translation-v2-gate-evidence.spec.ts`,
**17/17 passing**, with 18 screenshots at desktop / tablet / phone in
`docs/reports/translation-layer-v2/gate-evidence/`, driven by
`translation-v2-gate.fixture.json` — the **complete live projection** of each of
the nine gate Verses, exported read-only by `scripts/exportV2GateEvidence.mjs`.

**What it closes.** V1's evidence used a base fixture with a few overrides, so
its screenshots showed *"The Ink Archive"* and *"E. Marchetti"* over generated
archives — a limitation V1 recorded honestly. Every identity field now comes from
the live row: `The Salt Line` / `Wren Alcott`, `Kitchen Table`, `The Civic
Survey`. The generated Verse name is asserted to be **visible on screen**.

**What it proves.** Each Verse renders on its **own registered root** and no
other root is present; no page errors; the three Readers differ in rendered `.rd`
background (three distinct values, measured on painted pixels); the three
Showcases differ in rendered shell; every Verse shows its **empty** state, with
zero `[data-work-id]` on the Showcase walls. Alongside, seven data assertions
cover all nine Verses including Channel Hub: nine distinct presentations, all
three layouts used per recipe, zero public content anywhere, every Reader
container an empty owner-only draft whose title is its topic, zero messages
across 27 channels.

**What it is NOT, stated plainly.** It is a fixture-driven render of live data,
not a real authenticated browser session. That needs credentials this pass did
not have, and inventing a session would have made the evidence worth less than
nothing. This was raised and the decision was to proceed on live payloads with
the limit stated.

**Two further limits, both recorded in the spec's own header:**

1. The frontend was **mid-edit** by the concurrent empty-state workstream when
   these frames were taken. They are evidence that generation produces a
   distinct, correctly-configured, genuinely empty Verse — **not** a sign-off on
   first-run visual design. The blueprint asked for timing coordination with that
   agent, which this executor has no channel to do.
2. **Channel Hub has no browser frames.** Its evidence harness
   (`channel-hub-layouts-harness.html`) is *scene-based* — it renders named
   fixture scenes, not supplied data — so live-payload rendering was not
   available for it without building a second harness into a surface that agent
   is actively changing. Its nine data assertions run; its pixels do not.

Two small, purely additive harness extensions were needed and made:
`ReaderMockOptions` gained `verseTitle` / `archiveDescription` /
`curatorDisplayName`, and Showcase's `MockOpts` gained `verseTitle` /
`wallTitle` / `artistDisplayName` / `presentationSurfaces`. The last one is worth
flagging: **the Showcase harness had no presentation override at all**, so three
differently-dressed generated galleries rendered an identical shell until it was
added. Reader has carried the equivalent since DS-R5.

### F2 — HTTP rejection against a running server

The backend was run locally carrying the V2 code, against the production
database, with the Config Core flags matching production.

| route | no CSRF, no session | valid CSRF, **no session** |
|---|---|---|
| `POST /verses/generate` | 403 `csrf_invalid` | **401 `unauthorized`** |
| `POST /verses/:id/archive` | 403 `csrf_invalid` | **401 `unauthorized`** |
| `POST /verses/:id/restore` | 403 `csrf_invalid` | **401 `unauthorized`** |
| `GET /verses/archived` | 401 `unauthorized` | **401 `unauthorized`** |

The CSRF layer rejects the POSTs before auth even sees them; minting a valid
token isolates the auth gate, which then answers 401 on all four. V1 listed this
as unproven; it is proven now.

**The non-owner half is still not proven over HTTP**, for the same reason as F1:
it needs an authenticated session as a user who is not the owner. It **is**
proven at the authority, live, in A5 — a non-owner gets `not_verse_owner` and the
Verse is verifiably untouched afterwards — and the route is a thin translator of
that exact result. That is a real gap in the evidence, not a hole in the gate.

### F3 — Ember Study: the answer is the opposite of the hypothesis

V1 reported Ember Study selected 0/6 across ten descriptions and asked whether
its contract description was weaker than the other five.

Three descriptions were constructed that *should* select it — a late-night
commonplace book, a warm dark study for writing about grief, essays about
insomnia. **Selected 3/3.**

Then, to separate cause from correlation, the same three were run against a
choice space carrying **V1's original description verbatim**
(*"Warm dark study tones with a quiet archival glow."*). **Still 3/3.**

**The description was never the problem.** V1 simply had no night-reading
description among its ten, and Ember Study was correctly not chosen rather than
wrongly avoided. It remains unused across V2's thirty for the same reason — none
of the thirty describes a warm dark archive.

Worth recording as a process note: an earlier draft of the Reader adapter had
*enriched* Ember Study's description on the untested assumption that weak copy
was the cause. That change has been reverted and the copy is now verbatim from
`studioRecipeCopy.js`, like the other two adapters'. An "improved" description
here would have been this layer quietly disagreeing with the product.

### F4 — Bound adherence after E's model changes

Re-verified on the 30-plan matrix under the recommended configuration:
**30/30 valid, every one on the first attempt** (V1 needed a retry in 7 of 18
cases). Bio length **median 175, max 245** against caps of 400 (Reader) and 300
(Showcase / Channel Hub) — the V1 prompt fix that pulled bios off their ceiling
holds under different models. Every tagline is within the builder schema's 100.

---

## Drift and pre-existing failures found while doing A

**V-1 — V1 broke a Design Studio isolation contract, and its report did not
catch it.** `designStudioLogicalFoundationIsolation` asserts that only files
under `verseArch/designStudio/` reference the Shape Contract foundation.
V1's `translation/choiceSpace.mjs` imported `shapeContractBinding` from it, so
that suite was failing at 11/12 before this pass. **Fixed**: the binding is now
derived from the contract identity the module already reads, and pinned to the
authority by test (`translationChoiceSpace` asserts byte-equality against
`shapeContractBinding(contract)`, which a *test* may legitimately import — the
scan excludes `tests/`). Two new assertions also fail if any production
translation module ever references the foundation again. Suite is now 12/12 and
`translationChoiceSpace` is 23/23.

Worth recording for future agents: that scan is a **plain text match over the
whole file**, so naming the foundation's path *in a comment* trips it.

**V-2 — three Design Studio suites fail on repository state that predates this
work, and I have not touched them.**

| Suite | Cause |
|---|---|
| `designStudioProductionIsolation` | counts the tracked, unmodified frontend test file `rora-frontend/src/commands/__tests__/designStudioCommand.contract.mjs` as a production entrypoint |
| `designStudioRegistryIsolation` | same file, twice |
| `designStudioR4AuthorityApply` | `REVIEWED_RECIPE_KEYS` is `{channel_hub, reader}`, but `showcase_wall` has been in the production contract registry since the Showcase Design Studio activation |

All three are one-line fixes in Design Studio's own certification suites. They
are **not** mine to make: §0.3 keeps this executor out of Design Studio, and
quietly widening an isolation allowlist is exactly the erosion those suites
exist to prevent. Reported, not adapted.

**V-3 — the Reader roots are being edited concurrently.**
`readerParticipationContract.mjs` fails 12/14 against
`ReaderBroadsheetRoot.jsx` / `ReaderInkArchiveRoot.jsx` /
`ReaderReadingRoomRoot.jsx`, which the empty-state agent is mid-edit on
(`docs/reports/empty-state-activation-evidence/` appeared during this session).
Per §0.3 this is noted, not treated as repository truth. No file in this
workstream touches Reader frontend source.

`readerDiscussionProjectionContract.test.mjs` is a vitest suite and fails under
bare `node`; not a real failure.

---

## Deferrals, restated

Carried from V1 and still true:

1. **No durable orchestrator or retry reconciliation.** A failed generation is
   reported and discarded, not retried.
2. **No idempotency on Verse or container creation.** Design Studio apply and
   the typed mutations do carry idempotency keys and are used with fresh UUIDs.
3. **No generation-plan provenance stored.** Phase 8's table needs a migration
   and was not authorised. Plans are logged to the report surface instead.
4. ~~A failed generation leaves a half-created Verse~~ — **closed by A4.** A
   post-creation failure now discards the Verse it created, proven live twice.
5. ~~No Verse delete authority exists~~ — **closed by A.** Archive, restore and
   discard exist, are owner-gated, and are enforced on every read path.

Added or still open in V2:

6. **`ANTHROPIC_API_KEY` must be set** or `/verses/generate` answers 503 from its
   first gate, before any work.
7. **The Config Core rollout flags must be ON** wherever this runs, or every
   generation fails at the presentation step. Production has them on; a local
   environment does not by default.
8. **Non-owner HTTP rejection is unproven** — see F2.
9. **Channel Hub has no browser evidence frames** — see F1.
9b. **V1's evidence suite still exists and still passes (5/5)**, asserting the
    OLD doctrine — populated archives with published works, against verses
    218–220. It is historical evidence of the V1 gate, not a live contract, but a
    passing suite that asserts a superseded doctrine is confusing. Deleting it is
    a call for whoever owns the V1 record, not this pass.
10. **`recipeHint` is built but unused.** If cross-recipe classification ever
    degrades below its current 30/30, the fallback is already there.
11. **`VerseCreatorFlow` and its escape hatch are untouched.** All three adapters
    certify, so removing the hatch is now a product decision — but five other
    recipes still have no other way to be created.

## Where the blueprint looks wrong, or where I disagreed with it

**1. "Structural scaffolding: containers yes, contents no" does not survive
contact with two of the three recipes, and the reasons are different.** Reader
has no topic writer at all — a topic *materialises* from work metadata, so the
only way to give an archive topic scaffolding is an empty owner-only draft per
topic. Showcase has the same shape but a hard floor: its Works require an image,
so it can be given no containers whatsoever. Only Channel Hub has containers in
the sense the blueprint assumes. The rule is right; it is just that "container"
is a per-recipe fact and two of three recipes had to be told no or told sideways.

**2. "Three live Verses per recipe through the gate" is worth more than the
blueprint credits.** It found two bugs a full offline suite and an in-memory
contract had both passed: a visibility value the policy accepts and the column
rejects, and a builder enum I reasoned about instead of matching. Neither is
findable without writing to a real database.

**3. E2's "Call A → fast model" is half right.** Splitting "classification" into
one bucket is too coarse. Recipe classification against three well-separated
options is genuinely cheap and Haiku does it perfectly. Layout-and-preset
selection *looks* like classification but is a judgement about a subject, and the
fast model answered it by abstaining to canonical. The right unit is the call,
not the category — which is why the provider gained per-call model selection
rather than a single "fast" switch.

**4. F1's live captures need credentials, and the blueprint does not say whose.**
It names this the external asset and the deliverable, but an executor with no
account cannot produce it. Everything up to the session boundary was built; the
boundary itself needs a human.

**5. The empty-state coordination F1 asks for is not possible for this
executor.** Two agents were editing the same repository with no channel between
them. The captures were taken against a mid-edit frontend and labelled as such,
which is the honest version of a coordination that could not happen.

**One thing the blueprint got exactly right**, and it is the same shape as V1's
note: **C before D was correct, and its success measure was the right one.**
Insisting that the third adapter be cheap than the second turned "is the core
recipe-agnostic?" from an opinion into a number. Channel Hub cost 291 lines and
one step; Showcase cost 274 lines and none. The one Reader assumption that had
leaked — a validator that knew four value kinds and not `length` — surfaced the
moment a second contract arrived, which is precisely when a generalization is
supposed to be tested.
