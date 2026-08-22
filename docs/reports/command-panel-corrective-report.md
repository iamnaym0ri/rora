---
doc_key: command_panel_corrective_report
title: Command Panel Corrective Pass — Diagnosis and Plan (GATE)
date: 2026-08-22
status: gate_open
---

# Command Panel Corrective Pass — Diagnosis and Plan

**This document is the §4 gate report. §3 is complete; nothing in §5, §6 or §7 has
been executed.** The one exception the brief authorises — a live access
regression — was found, fixed and proven, and is reported first in §C.

**Brief location correction.** The session was pointed at `docs/parking3.md`.
That file is the *Sheet Elimination* brief and was delivered on 2026-08-21
(`doc_key='sheet_elimination_report'`). The corrective-pass brief is
`docs/parking2.md`, modified 2026-08-22 11:18. This report answers `parking2.md`.

---

## Disposition

Eight of the owner's nine observations reproduce. **Three of them — O2, O3 and
O5 — are one defect**, and it is not in the panel: every live Verse is serving a
`compiled_payload` that predates Phase 2's operations contract, so
`operationalControls` does not exist in production and the entire Sheet
Elimination delivery is dark. **O1 is a single stringified object** violating a
live CHECK constraint. **O8 is not the security closure** — the closure is
clean, and the audit that proves it is in §C2 — it is Phase 7.2's wire widening
meeting a strict client parser.

The pattern across all four is the same and it is worth naming before the
detail: **every one of these passed its own phase's tests, because every one of
them lives in the gap between two things that were each tested alone.**

| | Observation | Reproduced | Cause | Class |
|---|---|---|---|---|
| **O8** | Member cannot see channels | **yes** | Phase 7.2 widened the wall payload; the client parser rejects unknown keys | **FIXED THIS SESSION** |
| **O1** | Channel Hub Insights all `Unavailable` | yes | `withSlices` stringifies an object into `coordinate_key`; the CHECK rejects it; the whole rollup batch fails | same class, fix it |
| **O2** | "Create room" opens an external modal | yes | stale manifest → no declared control → legacy sheet | same class, fix it |
| **O3** | Recipe Controls empty | yes, **all 7 recipes** | same stale manifest | same class, fix it |
| **O4** | Service attach in the wrong place | yes (in **Insights**, not Verse Home) | placement decision | same class, fix it |
| **O5** | Commands close the panel | yes — **71 of 194 rows** leave the panel body | 42 of them shouldn't | product work, §6 |
| **O6** | Illegible | yes — measured: most panel text is **9–11px**; **16** identical unavailable cards on one screen; 5 distinct internal identifiers on screen | design work, §7 |
| **O7** | Charts oversized | yes — a **one-bar** chart in a full-width card | design work, §7 |
| **O9** | Member sees a command panel | yes, and worse than described — the member surface is *already* the §5A.5 failure mode | new surface, §5A |

---

# A — Diagnosis

## A0. How this was measured, and what could not be

Everything below was measured against **production**: `api.rorasocial.com`
reports `deployedSha 3c70d9f0540daa2f…`, which is `HEAD` and `origin/main`
exactly. The browser evidence was taken against `https://rorasocial.com` with a
real authenticated session as the owner's own account (user 28), which stands in
three relationships to live Verses — owner of 25, ordinary member of 6, outsider
to the rest.

**One environment constraint shaped the method and is a finding in itself.**
`supabase-js` over HTTPS from this WSL2 host is intermittently unreachable: a
local `node server.js` served `/health` `200` for twenty minutes and then
`503 supabase unhealthy`. Every metric read run locally is therefore untrustworthy,
and two of them produced a *plausible but wrong* answer before that was noticed
(a Reader Verse reported `read_failed` locally while production reported `ok`).
The `pg` path over `DATABASE_URL` is reliable from the same host. **Every
numeric claim in this report comes from `pg` or from production HTTP, never from
a local `supabase-js` read.** The recursive closure's §G3 recorded this
constraint as "intermittent, not resolved"; it is still intermittent, and it is
still capable of producing a smaller, wrong answer rather than an error.

**A production write this session made and reversed.** Starting a local
`node server.js` arms `startPlatformHeartbeat()` and the platform probe runner
**with no environment gate**. Before that was noticed it had written 12
heartbeats and 43 probe observations to production as writer `local.10827`. All
55 rows were deleted and the deletion verified. **Two earlier `local.*` writers
are still there and are not mine** — `local.424043` (5 heartbeats, 20 probes,
04:11–04:31) and `local.435419` (3 heartbeats, 10 probes, 04:45–05:00). They are
left in place because deleting production rows this session did not create is
not this session's call, but they are a live correctness problem: the coverage
attestation says *at least one backend instance was alive and recorded it*, and
a developer's laptop is not a backend instance. **See F1.**

## A1. Every section, every recipe, every tier

Ten sections render, not eleven. The rail is: Verse Home, Insights, Resources,
Recipe Controls, Analytics, Members, Moderation, Design, Setup, Diagnostics.
Moderation and Design are absent for `collection_atlas` and `discovery_loop`;
Moderation is absent for `showcase_wall`.

Measured across all seven recipes as operator, plus `channel_hub` as member:

| Section | reader | showcase | atlas | discovery | hearth | open_hours | channel_hub | member tier |
|---|---|---|---|---|---|---|---|---|
| Verse Home | values | values | values | values | values | values | **16× Unavailable** | *"This actor cannot read these metrics"* |
| Insights | values + charts | values | values | values | values | values | **16× Unavailable** | *(absent)* |
| Resources | renders | renders | renders | renders | renders | renders | renders | read-only, empty |
| **Recipe Controls** | **empty** | **empty** | **empty** | **empty** | **empty** | **empty** | **empty** | **empty** |
| Analytics | values | values | values | values | values | values | **16× Unavailable** | *"You cannot view Verse analytics."* |
| Members | roster | roster | roster | roster | roster | roster | roster | roster |
| Moderation | rows | — | — | — | rows | rows | rows | 2 of 3 **DISABLED** |
| Design | rows | rows | — | — | rows | rows | rows | both **DISABLED** |
| Setup | tasks | tasks | tasks | tasks | tasks | tasks | tasks | **the owner's checklist** |
| Diagnostics | dense | dense | dense | dense | dense | dense | dense | *"You cannot view Verse diagnostics."* |

**Recipe Controls is empty in every cell of this table.** That is A3.

## A2. O1 — the Channel Hub data failure, traced end to end

**Reproduced deterministically on production.** Four Channel Hub Verses (151,
152, 209, 236), each requested twice: `16/16 current metrics unavailable/read_failed`,
every time. Every other recipe: `15/15` or `16/16` `ok`, every time. The failure
is wholesale, not per-metric, and it takes the recipe-independent
`platform.*` and `moderation.*` gauges down with the recipe's own.

**The read path is not the problem.** `readCanonicalMetricSnapshots` returns
correct values for verse 151 when called directly (`rooms 3, channels 7,
messages 6`, every platform gauge `ok`). The panel does not call it; the panel
reads *stored rollups*.

**There are no stored rollups for any Channel Hub Verse.** Measured over
`verse_operational_rollups`: 139 `current` rows and 139 `day` rows exist, spread
across nine Verses — `hearth`, `open_hours`, three `reader`, two `showcase_wall`,
`collection_atlas`, `discovery_loop`. **Not one Channel Hub Verse has a single
rollup row of any bucket kind.** Meanwhile `verse_operational_events` holds 416
`entity.snapshot` events for verse 151 alone, the most recent written by this
session's own probe. **The event write succeeds and the rollup write fails.**

**The failing row, and why it is Channel Hub only.**

`operationalMetricSources.js`:

```js
function withSlices(metric, counts, presentKeys = []) {
  const merged = new Map();
  for (const key of presentKeys) merged.set(coordinateKeyOf(key), 0);
  …
}
```

`coordinateKeyOf(value)` is `String(value ?? "").trim().toLowerCase()`. Both
call sites pass **objects**:

```js
withSlices(metric, messageSlices, channels.map((row) => ({ id: String(row.id), name: row.name })))
const channelList = channelRows.map((row) => ({ id: String(row.id), name: row.name }));
```

So every present key becomes the literal string `"[object object]"`. The live
CHECK is:

```
verse_operational_rollups_coordinate_key_format
  CHECK (coordinate_key ~ '^[a-z0-9][a-z0-9_.:-]{0,79}$')
```

Verified against the live database: `'[object object]'` → **false**; `'35'` →
true; `'none'` → true. One row per sliced metric violates the constraint, the
batch upsert is a single statement, **the batch fails, and nothing at all is
persisted for that Verse** — including the fifteen metrics that had nothing to
do with slices.

**Channel Hub is the only recipe with `metricDimensions`.** `slicedMetricKeys`
is empty for the other six, `withSlices` is never reached, and their batches
land. That is the entire recipe-specificity.

**Two further defects fall out of the same function.**

- `withSlices` emits `{ coordinateKey, envelope }` and **never a `label`**, but
  the persist path reads `slice.label` to build `coordinateLabels`. Phase 5c's
  whole "the row carries a key and a number, the response carries the name"
  mechanism has therefore never produced a single label. It is visible on the
  wire today: the `channel` dimension ships as `"values":{}`.
- The read reports `unavailable/read_failed` for a metric that was **never
  written**. `read_failed` says *we tried to read it and failed*; the truth is
  *nothing was ever stored*. Under §0.4 that is not a legibility problem, it is
  a claim that is wrong — and it is the reason this looked like a read bug for
  the first hour of diagnosis. The honest reason is `not_computed`.

**Confirmed unaffected:** all six other recipes, at both tiers.

## A3. O3 — Recipe Controls, and the defect underneath O2 and O5

Recipe Controls renders `This recipe declares no operational controls.` for
**all seven recipes and both tiers**. It is not a per-recipe gap and it is not a
derivation bug in the panel.

The panel reads `readOperationalControls(verseManifest)`, and `verseManifest`
comes from `rawPayload.manifest` — the Verse's stored `compiled_payload`.

**Measured over every active Verse in production:**

| artifact | carries `commandPanel` | carries `operationalControls` | carries `optionSources` |
|---|---|---|---|
| `verses.compiled_payload` (25 owner Verses sampled, all active) | **yes, all** | **no, none** | **no, none** |
| `verse_recipe_instances.compiled_recipe_snapshot` (52 rows, all active) | no, none | **no, none** | no, none |

The stored `commandPanel` block for verse 151 is the **pre-Phase-2 shape**:
`groups`, `hotkey`, `enabled`, `archetype`, `recipeKey`, and a `capabilities`
object that is a map of booleans. Phase 2's `capabilities.operationalControls`,
`capabilities.sections` and `countableEntities` are simply not in it. Every live
`verse_recipe_instances` row is `catalog_version 2 / recipe_version 1` — one
uniform, stale generation.

**The compiler is correct.** `npm run test:command-panel-phase2` is green,
9121/9121 freeze cases and 15/15 contract checks, including *"a synthetic eighth
recipe declares a working control surface with no panel edits"*. The catalog
declares `operationalControls` for all seven recipes
(`diversityCatalog.cjs` lines 205, 399, 766, 1015, 1216, 2153, 2425).

**So the contract, the compiler, the catalog and the renderer are all right, and
production has never seen any of them.** Nothing recompiles a Verse when the
catalog changes, and no Verse has been recompiled since Phase 2 landed.

**This is also the cause of O2 and O5.** Twenty rows carry a declared
`panelControlSurface` in the freeze. Fifteen of them still record `sheet` as
their destination shape, because the sheet remains the fallback for a control
whose declaration is absent. Since **no** manifest carries a declaration, every
one of those fifteen takes the fallback in production. `owner:create-room` is
one of them.

**Browser evidence (O2), production, owner session, verse 151:** clicking
"Create room" in the panel body removes the panel and opens a separate
`role="dialog"` titled **"New chatroom"** over the Verse. Panel rail gone, recipe
modal up. That is precisely the owner's report, and it is the declared control
falling back.

## A4. O2/O5 — the full handoff inventory

From the current freeze (`frozen/command-inventory.json`, 194 rows):

| destination shape | rows | what it means |
|---|---:|---|
| `embedded` | 98 | renders in the panel body |
| `runtime-dispatch` | 34 | leaves the panel into the recipe runtime |
| `sheet` | 19 | opens a sheet |
| `focus-inline` | 18 | focuses something already in the panel |
| `focus-inline` + `runtime-dispatch` | 10 | setup rows; both |
| `navigate` | 8 | goes somewhere |
| `client-state` | 4 | local |
| `direct-api` | 3 | fires and reports |

**71 of 194 rows leave the panel body.** The brief's figure of 34 is the pure
`runtime-dispatch` count; adding the combined rows, the sheets and the
navigations gives the number the owner is actually experiencing.

Per recipe: `discovery_loop` 13, `collection_atlas` 10, `reader` 12,
`showcase_wall` 9, `channel_hub` 15, `hearth` 6, `open_hours` 6.

Full classification against §6.2's rule is §D.

## A5. O4 — where the service controls actually are

The `ATTACHED SERVICES` block renders in **Insights**, not Verse Home. It is
identical in all seven recipes: a heading, one sentence of prose, `No platform
service is attached to this Verse.`, an `AVAILABLE TO ATTACH` list, and two
`Attach` buttons. No Verse in production has a service attached.

The correction matters for sizing: moving it means moving one block out of
Insights into two, not editing the home screen.

## A6. O6/O7 — the legibility audit, measured

**Type sizes**, computed from the live DOM of the open panel at 1440×900 (leaf
text nodes only):

| px | occurrences | example |
|---:|---:|---|
| 9.3 | 2 | badge count `4` |
| 9.9 | 8 | `Esc` |
| 10.2 | 1 | the whole footer hint line |
| 10.4 | 5 | every row description |
| 10.6 | 10 | every metric label |
| 10.9 | 10 | **every rail section name** |
| 11.5 | 2 | `Exit Verse` |
| 12.5 | 7 | the word `Unavailable` |
| 16.0 | 5 | row titles |

**Thirty-eight of forty-five text nodes are under 12px.** The only 16px text in
the panel is the five quick-action titles.

**Repetition.** `The source could not be read right now.` appears **7 times on
Verse Home, 16 times on Insights, and 16 times on Analytics** for a Channel Hub
Verse. The owner counted seven; the worst screen has sixteen.

**Internal identifiers on screen**, counted across the captured sections of all
seven recipes:

| identifier | occurrences |
|---|---:|
| `declared maximum 900s` | 14 |
| `database.primary` / `storage.attachments` | 14 |
| `platform_heartbeat` | 7 |
| `platform_probe_observations` | 7 |
| `write probe not authorized` | 7 |

Plus, in Diagnostics: `platform_heartbeat · platform scope · every 5 min ·
2026-08-21T19:23:15.168Z → 2026-08-22T19:23:15.168Z`, and
`0/35 covered days` inside a withheld-rule line.

**Engineer-facing phrasing**, counted the same way: `not telemetry` ×24,
`declared maximum` ×28, `not a claim` ×14, `is not probed` ×14,
`PLATFORM-SCOPED` ×14, `NOT TELEMETRY` ×8, `Configuration state` ×8,
`never inferred` ×8, `Loaded placement records` ×8, `UNATTESTED` ×7,
`owning surface` ×7.

`DIRECTORY ROWS (NOT TELEMETRY): 2` is the Members section's heading for a
two-person roster.

**O7, charts.** On a Reader Verse with working telemetry, `Observed activity`
renders as a full-width card roughly 1030px across containing **one bar**, about
16px wide, centred in empty space. There is no horizontal overflow at 1440 —
the problem is the inverse of what the brief guessed: not a chart too wide for
its card, but a card far too wide for its chart.

**Insights and Analytics show the same sixteen gauges.** Analytics adds a
`BY CHANNEL` block and a one-line pointer back to Insights. Two sections, one
question.

## A7. O9 — the member tier, measured

Launcher label is already `Open Verse menu`; `data-tier` is already `member`.
What renders behind it, in full:

- **Verse Home** — `Unavailable / This actor cannot read these metrics / RETRY`,
  then 4 quick actions.
- **Insights** — absent.
- **Resources** — a read-only library, empty, with the storage note.
- **Recipe Controls** — `This recipe declares no operational controls.`
- **Analytics** — `You cannot view Verse analytics.`
- **Members** — `DIRECTORY ROWS (NOT TELEMETRY): 2`, then the roster.
- **Moderation** — 3 rows, **2 disabled** (`Your role doesn't include this.`,
  `Owner only.`).
- **Design** — 2 rows, **both disabled** (`Owner only.` twice).
- **Setup** — **the owner's setup checklist**: `Pin a welcome`, `Copy invite`,
  `Post first message`, all `NOT DONE`, plus `Open setup checklist — Owner only.`
- **Diagnostics** — `You cannot view Verse diagnostics.`

Nine sections. **Four say "you can't". Four rows say "Owner only."** One shows
the owner's unfinished chores to a guest. The count of things a member can
actually do is **four**: open the member directory, open the resource library,
report the Verse, view Verse info.

**This is not "a settings panel is needed in future". §5A.5's named failure mode
is already shipped.** It is also a measurable discrepancy with Phase 6, which
recorded "a member already sees 10–16 enabled rows in every recipe — it was
never empty, it was mislabelled." Four is not ten. Either Phase 6 counted
declared rows rather than enabled ones, or something narrowed since. **Worth one
line of the owner's attention because it means the tiering measurement that
justified keeping the panel for members was optimistic.**

## A8. Things the owner did not report

1. **`getChannelHubWallSummary` has no default `limit`.** `{ verseId, actorUserId,
   cursor = null, limit }` — omit `limit` and `slice(0, limit + 1)` is
   `slice(0, NaN)`, which returns an empty page with **HTTP 200 and no error**.
   The HTTP controller always supplies one so production is safe, but the
   service is one careless caller away from silently serving an empty wall. It
   cost about twenty minutes of this diagnosis, because the first in-process
   probe reported "everyone sees 0 channels, including the owner" and that read
   as a catastrophic authorization bug.
2. **Insights and Analytics are duplicates** (A6).
3. **`coordinateLabels` is always empty** (A2), so even after O1 is fixed the
   by-channel breakdown will render numeric channel ids with no names.
4. **Setup shows the owner's checklist to members** (A7).
5. **`read_failed` is used where `not_computed` is true** (A2).
6. **No env gate on the heartbeat/probe writers** (A0/F1).
7. **The Setup section's own rows say `Open this control in its owning surface.`**
   — the handoff, spelled out to the user as an instruction.

---

# B — Plan

Deferred to authorization; sequencing in §H.

---

# C — Correctness

## C1. O8 — FIXED, and it is not the security closure

### The blast radius, first

**Every non-owner member of every Channel Hub in production sees no channels at
all.** Not a degraded list — the wall renders `The wall is temporarily
unavailable` and `No channels to show here yet.`

Measured live:

- **16 Verses** carry at least one channel that restricts a plain member
  (47 channels are `write_policy owner / posting_mode announcements`; 76 are
  `members/free`; 2 are `mod/free`).
- Every Channel Hub instance created from the starter manifest has three such
  channels — `start-here`, `announcements`, `rules` — so **every** Channel Hub
  is affected, including every future one.
- Of the three non-owner member relationships that currently have any channels
  at all, **all three lose all of them**: verse 234 (9 channels), verse 151
  (7), verse 216 (7).

### The cause

Phase 7.2 §5.3 widened `switchboardReadableChannelSummarySchema` with
`postingRestriction` and `postingRestrictedUntil`, and reasoned in its own
comment that *"a client that ignores these two behaves precisely as it did
before."*

**The client does not ignore unknown keys. It rejects them.**

`rora-frontend/.../runtime/wallSummaryContract.js`:

```js
function exactObject(value, allowed, path) {
  if (!isObject(value)) fail(`${path}:object_required`);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) fail(`${path}.${key}:unknown_field`);
  }
  return value;
}
```

`fail` throws `WallSummaryContractError`, the transport maps it to a **synthetic
`503`** (`status: 503, code: WALL_SUMMARY_CONTRACT_INVALID`), and the runtime
renders the unavailable state. **There is no failing HTTP request to see** —
the server returned `200` with a correct body.

**Proven against the real production payloads, both directions:**

```
BEFORE-FIX  MEMBER 216   THREW WALL_SUMMARY_CONTRACT_INVALID :: wall.rooms[2].channels[0].postingRestriction:unknown_field
BEFORE-FIX  MEMBER 234   THREW WALL_SUMMARY_CONTRACT_INVALID :: wall.rooms[0].channels[2].postingRestriction:unknown_field
BEFORE-FIX  OWNER  151   PARSED OK channels=7

AFTER-FIX   MEMBER 216   PARSED OK rooms=3 channels=7  withRestriction=3 (channel_policy)
AFTER-FIX   MEMBER 234   PARSED OK rooms=3 channels=9  withRestriction=3 (channel_policy)
AFTER-FIX   OWNER  151   PARSED OK rooms=3 channels=7  withRestriction=0
```

**Why nobody saw it.** An owner is never posting-restricted, so an owner's
payload never carries the field — and the owner is who tests. Every backend
suite passed because the server was right. Phase 7.2's own certification
(`§5.3 L8 — both wire contracts widened ADDITIVELY, and both services carry it`)
checked the two Zod schemas, both services, and the frontend view model's
prose — **and nothing in between.** The transport parser that stands between the
wire and that prose was never in the assertion's field of view.

There is a second consequence worth stating: because the parser returns only
whitelisted fields, `postingRestrictionLabel` in `switchboardViewModel.js` has
been unreachable since Phase 7.2 shipped. The member-facing prose that phase
existed to deliver has never once rendered.

### The fix

`rora-frontend/src/blocks/features/channel-hub/runtime/wallSummaryContract.js`:
`postingRestriction` and `postingRestrictedUntil` added to the readable-channel
allow-list, validated against the same enum and timestamp rules the server uses,
and **carried through to the output** rather than merely tolerated — the view
model reads them by name.

Nothing on the server changed. No route, no payload, no authority, no migration.

### Browser proof

Local frontend (fixed) against a local backend at the same commit, real session,
verse 216 as an ordinary member:

> The Floor — MEDIA 1: drops · COMMUNITY 3: introductions, questions, general ·
> WELCOME 3: rules **READ-ONLY FOR YOUR ROLE**, announcements **READ-ONLY FOR
> YOUR ROLE**, start-here **READ-ONLY FOR YOUR ROLE**

All 7 channels, and Phase 7.2's restriction label rendering for the first time.
Screenshots: `corrective-pass-evidence/01-verse-216-member.png` (before, the
unavailable wall) and `03-verse-216-member-FIXED.png` (after).

*(The label text itself — shouty, and "your role" is jargon — is a §7 item, not
a correctness one.)*

### The guard

`backend-logic/tests/healthProbes.contract.mjs` gains
**`§5.3 L8 — and the CLIENT parser accepts every field the wall schema can send`**,
placed beside the check that missed it. It asserts a **superset relation**, not
two field names: every field the server's readable-channel schema can emit must
appear in the client parser's allow-list. A future server-side widening fails
here instead of blanking a member's wall.

Proven to catch the defect rather than merely pass — with the fix reverted:

```
FAIL §5.3 L8 — and the CLIENT parser accepts every field the wall schema can send
  ✗ the client parser rejects postingRestriction, postingRestrictedUntil — a payload carrying one blanks the whole wall
Command Panel Phase 7.2 probes + latency contract — 43/44 checks passed
```

With the fix in place: **44/44**.

### Deployment

**This is a frontend-only change and it is not deployed.** The fix is in the
working tree; production is still serving the broken build. Until
`rora-frontend` is deployed, every Channel Hub member still sees no channels.

## C2. The audit of every policy the recursive closure repaired

O8 turned out not to be the closure's doing, but §3.6a asks for the audit
regardless, and it is worth having on the record.

**The structural answer, measured rather than inherited:**

- `service_role` and `postgres` both carry `rolbypassrls = true`;
  `authenticated` and `anon` do not. Every backend read bypasses RLS.
- The browser's Supabase client issues **zero PostgREST reads**. Its only uses
  are `.channel()` subscriptions in four files, bound to `friend_activity_events`,
  `connector_activity`, `user_verse_activity_events`, `main_messages` and
  `dm_messages`.
- `pg_publication_tables` for `supabase_realtime` contains exactly those five
  tables. **None of the eleven the closure repaired is in it.**

So no repaired policy sits on any live product read path, and none of them can
produce a member-visibility regression. The eleven policies were re-read from
`pg_policies` and match the artifact:

| table | SELECT predicate now | verdict |
|---|---|---|
| `verse_invites` | owner of the Verse (the `USING(true)` policy is gone) | intended tightening |
| `verse_chat_channels` | owner **or** `read_policy IN ('members','mod') AND is_active_verse_member(...)` | intended; admits all 9/7/7 to real members — verified by running the real service |
| `rora_posts` | `visibility='public' OR user_id = me` | intended |
| `rora_comments` / `_likes` / `_shares` | own row, or a row on a visible post | intended |
| `user_presence` | self or friend | intended |
| `verse_chat_presence` | **no policy** — RLS denies all | intended; nothing reads it over PostgREST |
| `user_profiles` | `USING (true)`; `privacy_settings` revoked at the column | intended |
| `verse_chat_rooms` | owner; members read public; room members read private | intended |
| `verse_chat_room_members` | own row or Verse owner | intended |

**And the specific worry the brief raised is disproved by the data.** All 97
`verse_memberships` rows are `status='active'` — there is no non-`active` join
state in production, so `is_active_verse_member()` cannot be refusing a
legitimately joined member. The role census is `owner 56 / member 41 / mod 0`,
unchanged.

Finally, the end-to-end check: as user 28 over real HTTPS to
`api.rorasocial.com`, `/verses/216/channel-hub/wall-summary` and
`/verses/216/rooms` both return **7 channels**, `/verses/234/*` return **9**, and
an unrelated actor is refused `CHAT_ACCESS_DENIED (403)`. **The backend has been
serving members their channels correctly the whole time.**

---

# D — Handoffs, classified against §6.2

The rule: *producing or consuming content lives in the Verse; configuring,
curating and administering lives in the panel; acting on content is
administration; editing configuration is not editing content.*

Applied to all **71** rows that leave the panel body:

| verdict | rows | meaning |
|---|---:|---|
| **PANEL** | **42** | should render in the panel body |
| **NAVIGATION** | 15 | the point is to go somewhere; closing is correct, but must be announced first (§6.3) |
| **VERSE** | 4 | authoring; navigate to the recipe's composer |
| **EXEMPT** | 4 | Design Studio |
| **ASK** | 6 | the rule does not decide — §G |

### PANEL — 42

- **Channel Hub configuration (5)** — `owner:create-room`, `owner:create-channel`,
  `owner:edit-room`, `owner:edit-channel`, `owner:access-requests`. Channel and
  room name, topic, policies, posting mode are configuration by the rule's own
  worked example. These are also five of the fifteen that already have a
  declared control surface.
- **Moderation (5)** — `moderation:report-channel`, `moderation:report-verse` ×3
  recipes, `reader:report-archive`. Acting on content.
- **Membership (4)** — `comms:invite` ×3 recipes, `comms:request-access`.
- **Setup (10)** — `runtime:setup-progress` ×7, `setup:open-checklist` ×3. The
  Setup section already renders the tasks; only the row's action leaves.
- **Verse information (7)** — `verse:info` ×7. Information *about* the Verse; it
  is also the single thing A7 shows a member most needs.
- **Curation and configuration (7)** — `collection-atlas:manage-sections`,
  `discovery-loop:feature-media`, `reader:edit-profile`, and the four `share-*`
  rows (`share-atlas`, `share-loop`, `share-archive`, `share-wall`) — a share
  produces a link, which is administration, not authoring.
- **Recipe setup views (4)** — `collection-atlas:view-setup`,
  `discovery-loop:view-setup`, `reader:view-setup`, `showcase:view-setup`.

### NAVIGATION — 15

`collection-atlas:open-atlas`, `open-sections`, `open-sources`;
`discovery-loop:open-discover`, `open-featured`, `open-fresh`, `open-prompts`,
`open-signals`; `reader:open-curator`, `open-references`;
`showcase:open-materials`, `open-sets`, `open-works`; `nav:room:<roomId>`;
`nav:open-rules`.

Each is "show me the X view". All 15 need §6.3's *announced before it happens*
treatment; none needs to move.

### VERSE — 4

`collection-atlas:new-entry`, `discovery-loop:new-media-post`,
`reader:new-work`, `showcase:new-work`. Composers. **These reclassify from
`IN_PANEL_POSSIBLE` to `NAVIGATION`** under §6.2 — the panel must not duplicate
a composer — and must be announced as navigation.

### EXEMPT — 4

`design:customize` ×3, `reader:design`. Design Studio.

---

# E — Legibility

Deferred to authorization. §4.5's two worked examples and the principles that
produce them:

### Diagnostics — the worst offender

**Today** (`before-chatc-DIAGNOSTICS-1440x900.png`): opens with a coverage
attestation, three probe cards, and a withheld-rules paragraph. Every claim is
correct. On screen at 10–11px: `platform_heartbeat · platform scope · every
5 min · 2026-08-21T19:23:15.168Z → 2026-08-22T19:23:15.168Z`,
`declared maximum 900s` twice, `database.primary: available`,
`storage.attachments: available`, `platform_probe · platform scope ·
platform_probe_observations`, `0/35 covered days`.

**Proposed.** Verdict line first — *"Everything is responding"* or *"Two things
need attention"* — derived from the same rules, asserting nothing they do not.
The coverage attestation becomes a second line in plain words (*"We can't tell
whether the last 24 hours were quiet or unobserved"*) with the pinned claim text
(`at least one backend instance was alive and recorded it`) moved **verbatim**
behind a "how we know" disclosure, not paraphrased. Probe cards collapse to one
line each with the substrate names and `declared maximum 900s` behind the same
disclosure. `write probe not authorized` becomes *"Write health isn't checked
directly"* with the existing explanation retained underneath, unchanged in
meaning.

**Nothing is strengthened.** `score: null` stays absent; the four kinds of
silence stay four.

### Members — the most human

**Today**: `MEMBERS / REFRESH / ROLES / + INVITE /
DIRECTORY ROWS (NOT TELEMETRY): 2 / missMakim4 · you / @iamnaym0ri / OWNER / …`

**Proposed**: `2 people` as the count. The `(NOT TELEMETRY)` disclaimer exists
because Phase 4 needed roster counts never to be mistaken for a metric — that
distinction belongs in the code and the test, not in the heading. Names at a
legible size; role as a quiet chip.

Also to verify here, per §5B: the kick/ban/unban confirmations were added late
and must be exercised in a browser rather than trusted from the catalogue; and
the `comms:request-access` flow the sheet elimination stranded is, by A7, a
**member-surface** control, not an owner one.

### The floor

Nothing below **13px**; rail and body labels at 14; row titles at 16; one step
of real hierarchy above that. Today 38 of 45 text nodes are under 12px.

### The member-tier surface (§5A)

**Proposal.** A settings surface, not a filtered panel. Same shell, same
keyboard behaviour, settings glyph. Sections, in order:

1. **You here** — your display name and avatar in this Verse (the subaccount,
   which is already Verse-scoped and already editable), your role, when you
   joined.
2. **This Verse** — what it is, who runs it, its rules/pinned content
   (`nav:open-rules` already exists and currently opens a sheet).
3. **What you can do here** — the enabled capabilities as plain sentences, and
   for the ones you cannot, *why*, once, rather than four rows saying
   `Owner only.` Where a restriction lifts by itself, say when — the
   `postingRestriction` / `postingRestrictedUntil` pair now reaching the client
   is exactly this.
4. **Your things** — your resources, your posts in this Verse.
5. **Report a problem** — the existing report rows.
6. **Leave** — and **Exit Verse stays in the header**, per §5A.3.

Removed for a member: Insights, Analytics, Diagnostics, Design, Setup, Recipe
Controls, Moderation-queue rows. **Nothing is replaced by a disabled row.**

**Visitor tier (§5A.4):** no `visitor` actor exists in production to measure —
every membership is `active`, so the tier is reachable only for a non-member
viewing a public Verse. Recommendation: **two surfaces, not three** — visitor
gets the same settings surface with sections 1 and 4 absent and a "join" action
where "leave" sits. This needs the owner's confirmation because it is a product
choice, not a derivation.

---

# F — Findings that change what the deployment needs

**F1 — the heartbeat writer has no environment gate.** Any developer running
`node server.js` writes into the production health plane, and the coverage
attestation then claims a backend instance was alive when it was a laptop. Two
such writers are in the data right now. This is the §G4 defect of the recursive
closure recurring through a different door.

**F2 — stale compiled manifests are the single highest-leverage repair in this
pass.** One recompile of every active Verse turns on Phase 2's operations
contract, Phase 5's coordinates, and all 20 of the Sheet Elimination's declared
controls, in production, for the first time. **It also means the Sheet
Elimination's delivered value is currently zero in production** — the phase is
correct and dark. Recompiling 52 recipe instances and ~64 Verses is a
production write and needs its own preflight, a diff of before/after manifests,
and the owner's authorization; it is not a migration but it is the same weight
as one.

**F3 — a contract test that checks both ends of a boundary and not the middle
will pass while the boundary is broken.** Phase 7.2's assertion named the server
schema, the server services, and the client view model. The one file between
them was the one that was wrong. The new guard asserts a relation between the
two ends rather than the presence of two strings, which is the shape that
survives the next widening.

**F4 — the brief's O8 hypothesis was wrong, and following it would have cost
the fix.** The brief named the recursive security closure as the most likely
cause and listed four candidate mechanisms, all in the database. The defect is
in a frontend parser and has nothing to do with authorization. Every one of the
four candidates was checked and disproved (§C2). Recording it because §1.1 asks
for it: this is the fourth consecutive pass in which the brief's own guess at a
cause was not the cause.

---

# G — Questions for the owner

Six controls the §6.2 rule genuinely does not decide. Each would either
duplicate a recipe surface badly or strand a control the owner expects to find:

1. **`reader:edit-curator` — "Edit curator profile."** A curator bio and links
   are authored prose, but they are also the archive's identity. `reader:edit-profile`
   ("Edit archive identity") is clearly panel. Are these one thing or two?
2. **`reader:add-reference`**, **`showcase:add-material`**,
   **`collection-atlas:add-source`** — resource-adds. Placing a resource is
   panel; but each of these flows can include a file upload, which is
   producing content. Panel with upload, or navigate for the upload step?
3. **`discovery-loop:import-starter-kit`** — bulk-creates content from a
   template. Configuration that produces content.
4. **`discovery-loop:open-media-library`** — the panel already has a Resources
   section. Is the recipe's media library the same thing, or a separate one that
   should stay in the Verse?

And two decisions outside §6.2:

5. **The visitor tier** — two surfaces or three (§E).
6. **The two stray `local.*` telemetry writers** — delete them (they are false
   coverage), or leave them and gate the writer only going forward?

---

# H — Sequencing, and an honest answer about §7

**Round 1 — correctness, all mechanical, no product decisions.**
`O1` (one function, plus the `label` and the `not_computed` reason),
the manifest recompile (`F2`, gated on its own preflight), `O4`,
and A8's items 1, 4, 5, 7.

**Round 2 — handoffs.** The 42 PANEL rows, easiest first: the 10 Setup rows and
7 `verse:info` rows are the cheapest and prove the mechanism; then the 5 Channel
Hub configuration controls, which are the ones the owner has actually hit; then
moderation and membership. The 15 NAVIGATION rows get §6.3's announcement.
**Nothing in this round can be verified until the recompile in round 1 lands**,
because a declared control that no manifest carries renders nowhere.

**Round 3 — the member surface (§5A).** New surface; needs Q5 answered.

**Round 4 — legibility (§7).**

**The honest answer: §7 does not fit in this session, and rounds 2 and 3
probably do not either.** §3 alone consumed this session, and it found that the
largest item is not on the brief's list. Round 1 is the correct next unit of
work: it is bounded, it is all mechanical, and until the recompile lands, round
2 cannot be proven at all.

**Recommended immediate action, independent of the gate:** deploy
`rora-frontend`. Every Channel Hub member in production currently sees no
channels, and the fix is sitting in the working tree.

---

# I — Verification status

| | |
|---|---|
| `test:command-panel-phase2` | **green** — isolation 14 files, contract 15/15, freeze 9121/9121 |
| `test:command-panel-phase3` | **green** — 17 tests, 0 fail |
| `test:command-panel-phase4` | **green** — contract 15/15, resources 130/130 |
| `test:command-panel-phase6` | **green** — 37/37, authority 51/51 |
| `test:command-panel-phase7` | **green** — 8 tests, 0 fail |
| `test:command-panel-phase71` | **green** — 39/39 |
| `test:command-panel-phase72` | **green — 44/44** (was 43/43; +1 new guard) |
| `test:command-panel-phase8` | **green** — 407/407 |
| `test:confirmation-boundary` | **green** — 27/27 |
| `npm run e2e:panel` | **not run** — needs a local backend, and `supabase-js` from this host is intermittently unreachable (A0). Must run before any round-1 change ships. |
| Freeze | **unchanged**; no row moved this session |
| Isolation grep | **unchanged**; no recipe identifier added |

**Files changed this session — two, both for O8:**

- `rora-frontend/src/blocks/features/channel-hub/runtime/wallSummaryContract.js`
- `backend-logic/tests/healthProbes.contract.mjs`

**Evidence:** `docs/reports/corrective-pass-evidence/` — 26 screenshots across
three viewports, the panel section sweep as JSON, and the before/after member
walls.
