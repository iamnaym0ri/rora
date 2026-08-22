---
doc_key: moderation_service_report
title: Command Panel V2 — Phase 5b, Content Events and Moderation as a Bound Service
date: 2026-08-20
status: complete
---

# Command Panel V2 — Phase 5b: Content Events and Moderation as a Bound Service

Section A records repository truth, read before anything was designed. Sections
B–F were written before the code they describe and record afterwards what
actually landed. Every number in §I was measured, not estimated.

**Headline corrections to the brief, stated first because three of them change
what was built:**

1. **`attachmentMode` is `owner`, not `platform`** — the platform's own catalog
   already declares this service owner-toggled, and shipping `platform` would
   have silently removed a control owners have today (§E2).
2. **A monotonic sequence does NOT close the visibility gap** — it fixes
   *ordering*, not *visibility*, so the safety horizon stays. Proven against a
   real PostgreSQL rather than argued (§B5).
3. **Vision is not where the brief says, and cannot be called at all** — it
   lives in the Python embed worker, has no classify endpoint, and *fails open*.
   That single fact decided the whole shape of the classifier (§A5, §G).
4. **The Verse moderation plane cannot express a non-human reporter**, and the
   brief did not anticipate it. `reporter_user_id` is `NOT NULL` (§A4, §J3).

---

## A — Recon

### A1 — Every content write path

Traced to the canonical writers, not the routes. The surface is **much smaller
than seven recipes suggests**, because four recipes share one writer.

| Content | Canonical writer | Recipes it serves |
|---|---|---|
| **post** (`rora_posts`) | `shared/sharedModels.js` → `createVersePost` / `updateVersePost`, both RPCs (`create_verse_post`, `update_verse_post`) | Reader works, Showcase works, Discovery Loop media posts, Collection Atlas entries — **four recipes, one pair of call sites** |
| **chat message** (`verse_chat_messages`) | `verseService.sendChatMessage` → `verseModel.sendRoomMessageByRoomId` / `sendRoomMessage` (two shapes of one write, both under one service function) | Channel Hub |
| **resource** (`verse_resources`) | `verseResourceService` → `createResource`, `updateResource`, `archiveResource`, `deleteResource`, all funnelling through one `emitResourceEvent` | every recipe (Resource Core is shared) |
| comment (`rora_comments`) | Reader/Showcase discussion writers | Reader, Showcase |
| prompt / prompt_response (`verse_prompts`, `verse_prompt_responses`) | `promptEngineModel` | Hearth, Open Hours |
| presence trace (`verse_presence_traces`) | `presenceTraceModel` | Hearth |
| hearth drop (`verse_hearth_drops`) | `hearthGAModel` | Hearth |
| cadence (`verse_cadences`) | `cadenceModel` | Open Hours |

**The first four rows are instrumented; the last five are not, and the reason is
a live constraint rather than a scoping choice.** See A4 and §J1.

Two of the three instrumented writers already carry a fire-and-forget
best-effort hook (`moderateSharedContent`, `moderateVerseChatMessage`), which is
the exact discipline §4.5 demands and the precedent this phase followed rather
than invented.

### A2 — What identifies a piece of content durably

**One shape covers all three instrumented kinds, and it is a pair.**

| Kind | Durable id | Type | Verse scope |
|---|---|---|---|
| post | `rora_posts.id` | `bigint` | `rora_posts.verse_id` — **text**, holding the numeric Verse id for self-Verses and the verse *type* for predefined ones |
| message | `verse_chat_messages.id` | `uuid` | **no `verse_id` column at all** — resolved through `channel_id → verse_chat_channels.verse_id` or `room_id → verse_chat_rooms.verse_id` |
| resource | `verse_resources.id` | `uuid` | `verse_resources.verse_id` — `bigint`, direct |

So the coordinate is `(contentKind, contentId)` as text, plus the Verse the
hydrant already knows. Types differ (`bigint` vs `uuid`), which is why the
coordinate is carried as a string and never as a number.

**The message case is the trap.** `verse_chat_messages` has no `verse_id`, and
`verseModerationService` records having learned that the hard way — selecting it
returned `42703` and turned every message report into a 500. The resolver
re-derives the binding through channel or room and **fails closed** when a
message is bound to neither, rather than evaluating it against the wrong Verse.

### A3 — Whether content updates in place

Measured on live data.

| Table | Mutates in place? | Evidence |
|---|---|---|
| `rora_posts` | **Yes** | `update_verse_post` RPC rewrites the row; `updated_at > created_at` on **4 of 2,923** rows |
| `verse_resources` | **Yes** | `updateResourceRow`, plus `status`/`archived_at`/`deleted_at` soft lifecycle |
| `verse_chat_messages` | **Effectively append-only** | no update path exists in `verseModel`; a message is written once |
| `verse_operational_events` | **Append-only** | Phase 3's own design |
| `verse_events` (Config Core) | **Append-only, enforced** | a trigger raises `VL099` on UPDATE/DELETE |

5a's flag is confirmed and extended: **`rora_posts` and `verse_resources` both
mutate in place with no revision history anywhere.** Nothing stores a previous
version of a post's text. That is what makes §C2's "an update event cannot
honestly say what changed" a fact rather than a preference.

Reader's archive is *also* an in-place update — `metadata.reader.archivedAt` —
not a delete. Showcase has no archive coordinate at all today.

### A4 — The existing moderation flow, end to end

**Tables.** `verse_moderation_reports` (18 columns) and
`verse_moderation_actions` (10). The only foreign key in either is
`actions.report_id → reports.id ON DELETE CASCADE`. Both were **empty in
production** at the start of this phase.

**Creation.** `verseModerationService.createReport` validates the target through
`ensureTargetBelongsToVerse`, inserts the report, inserts a `created` action, and
writes a `verse_audit_events` row. If the action insert fails, the report is
deleted — the codebase's own compensating delete.

**Transitions.** `open → reviewing|resolved|dismissed|escalated`,
`reviewing → resolved|dismissed|escalated`, `escalated → resolved|dismissed`
(owner only), and `resolved`/`dismissed` are terminal.

**Who may act.** Owner or mod through `moderationRoutes`, re-verified
server-side.

**Audit.** `verse_audit_events` (moderation/trust actions, `actor_user_id`
nullable) — **not** `verse_owner_audit_events`, which carries owner/control-plane
actions and is where the *service binding* lifecycle writes.

**Two live constraints the brief did not carry, both load-bearing:**

- **`verse_moderation_reports_target_type_check` admits exactly
  `message | channel | user | verse | post | resource`.** But
  `ensureTargetBelongsToVerse` accepts six *more* target types —
  `prompt`, `prompt_response`, `presence_trace`, `hearth_drop`, `cadence`,
  `open_hours_featured_response`. **Every one of those would fail at INSERT with
  `23514`.** This is a pre-existing defect of exactly the shape the
  `2026-06-21_moderation_report_target_type_fix.sql` migration was written to
  cure for `post` and `resource`, and it was never extended. See §J1.
- **`reporter_user_id bigint NOT NULL`**, with `verse_moderation_actions.actor_user_id`
  likewise. The Verse plane has **no representation for a non-human reporter**.
  The platform plane does — `moderation_events.actor_type` / `actor_id` are
  nullable text. See §J3.

### A5 — The Vision integration as it exists

**The brief's §2.5 premise is wrong in a way that determined this phase's
design.** It describes Vision as "used platform-side in the admin panel". It is
not.

- **Where.** `embed-worker/rora_embed_worker.py` — a separate Python/FastAPI
  service, deployed separately from the Node backend.
- **What it classifies.** `SAFE_SEARCH_DETECTION` on image URLs. `evaluate_safety`
  maps the annotation to `remove` (adult or violence at `VERY_LIKELY`),
  `review` (adult/violence `LIKELY`, or racy `VERY_LIKELY`), or `pass`.
- **Where it is called from.** Inside the worker's own `/process` job loop, as it
  embeds a post's images, and in `process_seed_asset_job`.
- **Synchronous?** Yes, inside the worker (a 10-second `requests.post`), but the
  worker itself is queue-driven and asynchronous relative to the write.
- **What it costs.** One Vision API call per image URL per job.
- **What happens when it fails.** `check_image_safety` catches everything and
  returns `{}`. The caller counts a `safety_error` and **skips the image**. It
  **fails open**, and no row records that the image was never looked at.
- **Where its verdict lands.** `moderation_subject_state` — the platform plane —
  as `visibility_state` / `decision_state` / `reason_codes` /
  `confidence_scores: {vision_api: …}`. **6,447 rows live**, including 13 posts
  and 99 seed assets quarantined and 6 removed.

**The decisive fact: the worker exposes exactly three endpoints —
`/embed/text`, `/embed/image`, `/process`. There is no classify endpoint.**
Nothing in the Node process can ask "is this image safe". It can only read a
verdict the worker already reached. Combined with 5a §I12 (an out-of-process
service needs an in-process host), reading `moderation_subject_state` is the
only shape that does not require adding an HTTP surface to the tap or a new
endpoint to a separately deployed worker.

**And that constraint turned out to be a gift** — see §G.

**Also live and relevant:** `moderationArch/moderation/decisionService.js` runs
*in process* at write time, doing hard-policy checks, text pattern matching and
rate-abuse heuristics, with thresholds in `moderation_policy_versions`. Its
`mediaScanning` classifier is `false` by default and `asyncMediaReview.js` is an
explicit placeholder.

### A6 — The two moderation planes

Confirmed: **no bridge exists.**

| | Verse plane | Platform plane |
|---|---|---|
| Reports | `verse_moderation_reports` — **0 rows** | `content_reports` — **0 rows** |
| State | (status on the report) | `moderation_subject_state` — **6,447 rows** |
| Audit | `verse_audit_events` — 80 rows | `moderation_events`, `privilege_audit_log` |
| Subjects | Verse-scoped ids in overloaded columns | `(subject_type, subject_id)` across `post`, `comment`, `seed_asset`, `verse_chat_message`, `verse_dm_message`, `main_dm_message`, `user_profile`, `verse_profile` |
| Actors | `bigint` user ids, NOT NULL | `privileged_accounts` uuids; `moderation_events.actor_type`/`actor_id` nullable text |
| Who reads | Verse owner and mods, through the Command Panel | Admin portal, privilege tiers |

Nothing promotes a Verse report to the platform queue, and nothing surfaces a
platform verdict in a Verse. **This phase reads across the boundary in one
direction and writes across it in neither.** See §H.

---

## B — Migration

### B1 — Design, written before application

**Artifact:** `backend-logic/scripts/sql/2026-08-19_command_panel_content_events.sql`
**SHA-256:** `f40c9c7423bcacb8dd60bf10347a41b255cbe600807b62928639ed6ac6f1329a`

One transaction, four objects, on two tables that held **zero rows**:

1. **`verse_operational_events.event_family` CHECK widened** to admit `content`.
2. **`verse_operational_events.event_seq bigint GENERATED ALWAYS AS IDENTITY`**,
   plus a unique index on it.
3. **`verse_operational_events_outlet_seq_idx` on `(verse_id, event_family, event_seq)`.**
4. **`verse_service_taps.cursor_seq` and `.served_through_seq`**, both `bigint`,
   both nullable, with a shape CHECK.

**Object 3 is a third change beyond the two the brief names, and it is called
out rather than slipped in.** The outlet's producer read is Verse-scoped and
family-filtered and deliberately carries **no** recipe coordinate, so none of
Phase 3's three existing indexes — all led by `(verse_id, recipe_instance_id, …)`
— can serve it. A sequence cursor with no index on the sequence is not a usable
cursor. It is non-destructive, on a zero-row table, and it is what makes the
authorized change actually work.

**Object 4 is required by §3.2's own text.** Storing an integer position needs
somewhere to store it. `verse_service_taps` is a 5a table holding zero rows.
5a's `cursor_at` / `cursor_id` / `served_through_at` / `served_through_id` are
**kept and still written**: retention is time-based, so the replay window and the
gap logic must stay time-based, and the panel still shows a real timestamp. Only
*order* and *position* moved.

### B2 — Interrogation, before applying

**Which type or constraint is expensive to change once rows exist?**

- **`GENERATED ALWAYS` versus `BY DEFAULT`.** `ALWAYS` was chosen so the
  application *cannot write a position*. That is the same property as "the Verse
  holds the cursor", one layer down: a compromised producer cannot backdate a row
  into a range a consumer has already passed. Proven — an insert naming
  `event_seq` raises `428C9`.
- **`bigint` versus `int`.** A sequence is monotonic forever; `int` would exhaust
  at 2.1bn events and the ALTER would then rewrite a large table.
- **Adding an identity column to a non-empty table rewrites it.** The table held
  zero rows, measured immediately before the apply. On a populated table this
  would have been a very different migration.
- **`cursor_seq` nullable.** The same reasoning 5a applied to `cursor_at`: a tap
  that has never pulled has no position, and a sentinel would make "never pulled"
  indistinguishable from "at zero" — which, for a sequence, would mean "replay
  everything".
- **Widening a CHECK versus dropping it.** `DROP CONSTRAINT IF EXISTS` then `ADD`
  is a full validation scan on a populated table. Zero rows, so free; recorded
  because it will not be next time.

**What does a future class need that this does not admit?** A class over a
*different* producer needs nothing here at all. What this still cannot admit
without another reviewed migration: a new `event_family`, and a new
`target_type` — which is precisely why content events use `target_type = 'verse'`
rather than inventing a `content_item` target (§C1).

**Does anything reproduce a NOT NULL a legitimate case cannot satisfy?** Checked
deliberately. Both new tap columns are nullable. `event_seq` is NOT NULL but is
database-assigned, so no caller can fail to satisfy it. The CHECK
`cursor_seq <= served_through_seq` is satisfied vacuously when either is null.

**What happens if it runs twice?** Every statement is guarded — `DROP … IF EXISTS`
before `ADD CONSTRAINT`, a `DO` block guarding the identity column,
`IF NOT EXISTS` on both indexes and both tap columns. It was run twice against
production, successfully, and a second time against a disposable server in the
pg proof, with an explicit assertion that the column was not duplicated.

### B3 — Applied and read back

Applied to the live production database through
`backend-logic/scripts/applyCommandPanelContentEvents.mjs`, which has explicit
`preflight | apply | verify` modes so a bare run never writes.

**Preflight, before anything ran** — the empty-table claim, measured rather than
assumed:

```
✓ 'content' is NOT yet admitted
✓ verse_operational_events.event_seq absent
✓ verse_service_taps.cursor_seq absent
✓ verse_service_taps.served_through_seq absent

verse_operational_events 0   verse_operational_rollups 0
verse_service_bindings   0   verse_service_taps        0   verse_service_results 0
verse_moderation_reports 0   verse_moderation_actions  0
self_verse_signal_events 13  self_verse_target_signal_stats 2
self_verse_interest_profiles 1   verse_recipe_instances 52   verse_owner_audit_events 463
```

Every one of those is **identical to the baselines 5a recorded**, and every one
is unchanged after apply.

**Catalog read-back, from the database rather than from the design:**

| Check | Result |
|---|---|
| `event_family` CHECK admits `content` | ✓ |
| …and still admits `activity`/`entity`/`health`/`command` | ✓ (all four) |
| `event_seq` exists, `bigint`, identity | ✓ |
| `event_seq` is `GENERATED ALWAYS` | ✓ |
| `event_seq` unique index | ✓ |
| Outlet index is `(verse_id, event_family, event_seq)` | ✓ |
| Phase 3's four indexes intact | ✓ (scope_time, fold, retention, correlation) |
| `verse_service_taps.cursor_seq` / `served_through_seq` `bigint`, **nullable** | ✓ |
| Tap seq shape CHECK present | ✓ |
| 5a's `cursor_at`/`cursor_id`/`served_through_at`/`served_through_id` intact and nullable | ✓ |
| `anon`/`authenticated` grants on either table | **0** |
| RLS still enabled on both | ✓ |
| Rows in either table | **0, 0** |

**The live smoke inside a rolled-back transaction** — because a catalog read
cannot prove the thing works:

```
✓ a 'content' family row now inserts
✓ event_seq is assigned by the database — seq=1
✓ the sequence is monotonic across inserts
✓ an undeclared family is still refused by the CHECK (23514)
✓ the application cannot write its own position (428C9)
✓ the smoke left nothing behind — 0
```

**Design versus landed: identical.** There is no difference to record. The
reason is Phase 3's own lesson, applied preventively — this artifact adds no
table and therefore inherits no grant problem, and the one runtime-visibility
hazard it *does* have (PostgREST caching a schema without the new column) is
handled by `notify pgrst, 'reload schema'` in the artifact itself. The real
client read `event_seq` successfully in §I3's smoke, which is the check that
would have caught it.

### B4 — Backfill

**None, and none was possible to get wrong.** Both tables held zero rows before
and after — measured in preflight, in apply, and again in verify. "What is an
existing row's sequence" has no instances; "could any cursor be affected" has no
cursors. Phase 3's precedent (no backfill) is followed, and this is the last
moment at which it is free.

### B5 — The cursor change, and 5a's failure paths re-proven

**What changed.** `serviceOutletContract.planPull` now returns `fromSeq` instead
of `fromId`; `planAcknowledgement` takes `{ seq, at }` and refuses either
half missing; `serviceOutletModel.listOutletEvents` orders by `event_seq` and
filters with a strict `>` (the old `gte` + JS overlap filter is gone);
`serviceOutletProducers.projectOutletEvent` exposes `seq` on every item;
`serviceOutletService` writes `cursor_seq` / `served_through_seq` and clears the
sequence on a gap clamp and on `resetTap`.

**A SEQUENCE DOES NOT CLOSE THE VISIBILITY GAP, AND THE BRIEF SAYS IT DOES.**

§3.2 calls the sequence "the proper fix" and says it "removes the timestamp
comparison entirely". The second half is true. **The first half is not**, and
this is the most important finding in §B.

A sequence value is allocated at `INSERT` and becomes visible at `COMMIT`. A
transaction holding seq 100 open while seq 101 commits makes 100 appear *after* a
reader has passed 101 — the identical hazard 5a §I8 described for timestamps,
unchanged by moving to an integer. **The safety horizon therefore stays, and the
honest guarantee is exactly what 5a stated: at-least-once for any event whose
transaction commits within `safetyLagMs` of its own `created_at`.**

This is not argued; it is **proven against a real PostgreSQL** in
`contentEventsPgProof.mjs`:

```
✓ a sequence is NOT monotonic with visibility, which is why the safety horizon stays
```

— two concurrent connections, the first holding the earlier position open, the
second committing the later one, and a reader seeing only the later.

**What the sequence genuinely buys**, stated so the migration is not mistaken
for a no-op:

1. **A total order that cannot tie.** Two rows can share a microsecond; when they
   do, the old `(created_at, uuid)` pair ordered by a uuid, which is not
   insertion order at all.
2. **An order that cannot reverse.** A clock step backwards reordered the old
   cursor. A sequence cannot go backwards.
3. **One integer** instead of a pair, with no JS-side overlap filter.
4. **Holes become visible.** A missing 100 between 99 and 101 is observable.
   Timestamps can never offer that, and it is what a later phase would need to
   *close* the residual rather than bound it (§J6).

**5a's five failure paths, re-run after the change — all pass, and the suite is
back to 34/34.**

| Path | Result |
|---|---|
| Dies mid-pull | ✓ `cursor_seq` null, `cursor_at` null, only `served_through_seq` recorded; the same rows are served again |
| Returns after an outage | ✓ mid-batch acknowledgement by sequence; after an hour, exactly the one unread item |
| Past the replay window | ✓ still `gap`, still serves nothing, still one gap per crossing, receipt still durable |
| A class it is not granted | ✓ `class_not_granted`, per class |
| Revocation mid-flow | ✓ `binding_paused`, cursor kept, resume continues |

Two clamp behaviours were re-derived rather than inherited: **acknowledging a
gap now clears `cursor_seq`** (a sequence identifies a row at the original
position and means nothing at the window edge, exactly as 5a §I6 argued for the
cursor id), and **`planPull` returns `fromSeq: null` when clamped**, leaving the
time floor as the only bound.

**One new rule the change forced.** `planAcknowledgement` now **requires**
`position.at` alongside `position.seq`. A service that acknowledged only a number
would leave `cursor_at` frozen while the sequence advanced, and the replay window
— which is time-based — would eventually gap a service that was perfectly caught
up. That is 5a §I7's decaying posture in a new costume, and every served item
carries `occurredAt` precisely so it cannot happen. **A service acknowledges an
item, not a number.**

---

## C — Content events

### C1 — What an event carries: a REFERENCE

**Decided: a reference. The snapshot was rejected, and not on balance.**

An event carries `content_kind`, `content_id`, `content_change`, and two bounded
facets (`has_media`, `visibility`). **No title, no body, no filename, no URL.**

The reasoning, in order of weight:

1. **A snapshot breaks Phase 3's own stated discipline.** Its report says the
   metadata column is bounded, application-owned, and "never stores command
   messages or user content". §4.1 required that a snapshot be argued rather than
   assumed — and the argument fails on its own terms.
2. **It would create a second content store that no deletion path reaches.** A
   member who deletes a post would leave its text in a telemetry table for 90
   days, with its own privacy surface, reachable by any service granted the
   class. That is a data-protection defect, not a trade-off.
3. **The stated cost of a reference does not apply to moderation.** "The service
   may read a *later* edit than the one that fired the event" is the *correct*
   behaviour here: moderation cares whether what is live now is acceptable. If it
   changed again, another `content.updated` is already queued behind.
4. The size profile of stored post bodies is nothing like anything else in that
   table.

The cost paid: the service must fetch, which is `moderationContentResolver` —
Verse-scoped, three-outcome, and the subject of §C5.

**Why `target_type = 'verse'`.** Phase 3's target-type CHECK is closed
(`verse | countable_entity | health_signal | command | platform_metric`) and
widening it would be a **second** reviewed migration this phase is not
authorized to make. `countable_entity` was the other candidate and was rejected
deliberately: its target keys are validated against the recipe's Phase 2
declaration, and a content *kind* is not a declared countable, so reusing it
would either break that invariant or silently disable it. `target_key` therefore
carries the kind — bounded, and exactly the column Phase 3's fold index is keyed
by — and the identity rides in metadata.

**The metadata allowlist was extended by exactly five keys**
(`content_kind`, `content_id`, `content_change`, `has_media`, `visibility`) and
is asserted: a caller passing `text_content`, `title`, `url`, `caption` or
`filename` has all five silently dropped, proven in the contract suite.

### C2 — Whether updates emit, and what they carry

**They emit**, as `content.updated`. The "posted clean, edited dirty" case is
real and a consumer that only sees creation is trivially defeated.

**An update event says "this item changed; look at it again" and claims nothing
more.** It does not say what changed, and it cannot: §A3 established that
`rora_posts` and `verse_resources` both mutate in place with **no revision
history anywhere in the system**, so nothing could compute a diff without storing
the previous content — which is exactly what §C1 rejected.

That is sufficient for the consumer this phase built. A service that re-resolves
and re-classifies on every update needs to know *that* something changed, not
*what*.

### C3 — Removal

`content.removed` is emitted from `verseResourceService`'s single
`emitResourceEvent` seam for both `archiveResource` and `deleteResource`.

For posts, removal is **not** a separate emitter, because a Reader archive is an
in-place metadata update (`metadata.reader.archivedAt`) rather than a delete —
so it arrives as `content.updated`, and the *resolver* returns `gone`. This is
the reference design working as intended: the service asks the canonical row
whether the item is still published, rather than trusting an event to have
guessed. It also means a hard delete that emits nothing at all still resolves to
`gone` on the next update, and a pending finding never points at nothing.

`content.removed` is a **decided** outcome for the runner — the cursor passes it
without classification, because evaluating something nobody can see is
meaningless and stalling on it would trap the tap forever.

### C4 — Actor identity: SERVED, and decided rather than inherited

**`content` carries actor coordinates.** The reasoning, recorded as §4.4
demands:

1. **A finding must name the author to be actionable.**
   `verse_moderation_reports.reported_user_id` exists for exactly this, and an
   owner cannot warn, restrict or remove a member they cannot identify.
2. **The claim is narrower than `activity`'s, not broader.** `activity` is a
   per-request trace of everything every member does. `content` is the author of
   one *published* item — information the owner and moderators can already see on
   the item itself.
3. **Being a separate class is what bounds it.** A service granted `content` does
   not thereby hold a request trace; moderation asks for `content` and *nothing
   else*, and asking for `activity` is refused by name. That is enforced, not
   promised, and it is asserted in the contract suite.
4. It is the **stronger** posture of the two the split offers, so it was made
   deliberately rather than defaulted.

### C5 — Where the emitters live, and why not where Phase 3 put its own

**At the canonical writers.** Phase 3's reasoning — a response observer plus the
command seam, arguing against editing every canonical writer — was right for what
Phase 3 observes and **does not transfer**, for one decisive reason:

> A response observer sees a path, a method and a status code. **It never sees the
> row that was written.**

§2.2 requires a finding to point at something durable. A content event whose
subject is "some POST to `/reader/works` succeeded" names no item and is
worthless. Only the writer knows the id.

The command seam is equally unsuitable: it is client-observed and covers
commands, while content is created by runtime routes.

**What this actually cost: three call sites, covering all seven recipes.**
Phase 3's fear was coupling to seven service implementations; measured, the
surface is one shared post writer (four recipes), one chat send (one recipe), and
one resource lifecycle hook (all recipes). That is the finding — the write paths
were far more consolidated than the brief's "determine whether the write paths
are the right place after all" anticipated.

**Emission is best-effort and can never fail the operation it observes.**
`contentEventEmitter` catches everything, returns a result object instead of
throwing, and exposes a `void` fire-and-forget form that the writers call in the
same style they already call `moderateSharedContent`. Proven twice in the
contract suite: an emitter that throws returns `{ emitted: false, reason:
"content_emission_threw" }` when awaited, and produces **no unhandled rejection**
when not.

**One honest exclusion.** Phase 3 requires a recipe instance on every event, so a
Verse with no active instance emits nothing rather than something unattributable.
Predefined Verses have no recipe instance — and no Command Panel — so the content
class covers self-Verses, which is what a service is bound to in the first place.
`sharedModels` also filters to numeric `rora_posts.verse_id` for the same reason.

---

## D — The `content` class

| Property | Value | Why |
|---|---|---|
| Key | `content` | |
| Producer | `verse_operational_events`, family `content` | the same store behind the other two classes |
| Replay window | **90 days** | a class may never promise more than its producer retains, and Phase 3 hard-deletes at 90 |
| `carriesActorIdentity` | **true** | §C4 |
| `defaultMaxBatch` | **100** (versus 500) | a consumer of this class does per-item work — resolve, then classify — behind every pull, so 500 rows is a 500-item workload |
| `defaultMinPullIntervalMs` | 10,000 | unchanged from the shipped classes |
| Rollups produced | **none** | Phase 3's `metric_family` CHECK has no content family, and widening it is 5c's |

**It is a registration, not a migration**, exactly as 5a predicted: a descriptor
in `serviceOutletContract` and one line in `CLASS_EVENT_FAMILIES`. The migration
alongside it was for the **producer** — Phase 3's `event_family` CHECK had to
admit a content family before anything could emit one — not for the class
registry. That distinction is the design's central claim and this phase is its
first test.

**A `rollups` class was not built.** 5a §G4 names it as the most valuable
extension the design admits and assigns it to 5d. Nothing here touches
`verse_operational_rollups`.

---

## E — The moderation service

### E1 — The declaration

```
serviceKey           moderation_pipeline
version              1.0.0
label                "Moderation pipeline"
summary              "Reviews content published in this Verse and files findings
                      into the moderation queue for a human to decide."
attachmentMode       owner
requiredClasses      [content]
optionalClasses      []
outletSchemaVersion  1
results
  moderation.items_reviewed        "Items reviewed"    counter
  moderation.items_awaiting_review "Awaiting review"   gauge
  moderation.findings_filed        "Findings filed"    counter
  moderation.classifier_state      "Content review"    state
  moderation.last_reviewed_at      "Last reviewed"     timestamp
```

**The key is `moderation_pipeline`, not `moderation`.** 5a §I3 says to read
`roraSupportCatalog` before inventing a second description, and the catalog
already names this service: `RORA_SERVICE_KINDS.MODERATION_PIPELINE`. One
platform, one name. The service-key isolation grep already guarded that token.

**It asks for `content` and nothing else.** Not `activity` — a moderation queue
has no business holding a per-member request trace. Not `operations` — a Verse's
health is not its content. The per-class grant makes both a refusal rather than a
promise.

`moderation.classifier_state` is a `state` result on purpose: it is the field
that makes *unreviewed* and *clean* different **tokens** rather than a number and
its absence (§G).

### E2 — Attachment mode: `owner`, against the brief's guess

§6.1 calls `platform` plausible and asks for it to be argued. **Repository truth
says `owner`, and this is the phase's most direct correction.**

1. **The catalog already says so.** `moderation_pipeline` is declared
   `mode: opt_in`, `ownerInteraction: toggle`,
   `roraAuthority: owner_mutable_within_bounds`, with an owner-facing governance
   field `governance.moderation.roraAssist`. Declaring `platform` here would
   create exactly the second, contradictory description 5a warned against.
2. **It would take away a control owners already have.**
   `isVerseModerationAssistEnabled` is live and owners can turn it off today. A
   `platform` binding is one an owner may *see* but not detach or pause, so
   shipping it would silently remove a working owner control under the banner of
   adding a service.
3. **The non-optional part of moderation is not this binding.** Hard-policy
   takedown at write time (`moderationArch/decisionService`) and the image safety
   scanner in the embed worker run for every Verse regardless of any binding, are
   not detachable, and are not reached through the outlet. **That** is what "the
   platform decides a Verse gets moderation" actually means, and it is already
   true. This binding is the Verse-*local* review queue layered on top, which has
   always been the owner's to opt into.

**The consequence, stated.** An actor holding `verse.services.manage`
(owner-exclusive) attaches, pauses and detaches it; an operator may still do all
of those through the service-role path. Detaching stops the Verse-local queue and
changes nothing about the platform floor. Had it been `platform`, an
owner-initiated write would have been refused by name with `platform_managed` —
that path exists and is exercised by 5a's `watcher` fixture, but this service
does not use it.

A contract assertion pins the alignment: if the catalog entry ever changes to
`auto`, the disagreement surfaces as a test failure rather than as drift.

### E3 — What it computes

Per item, in the served order:

1. **Resolve** the coordinate to the current canonical row — `found`, `gone`, or
   `unresolved`. `gone` and `unresolved` are deliberately different: a database
   hiccup must never read as "the content is not there", because that would
   silently approve everything during an outage.
2. **Classify.** Text goes through `moderationArch`'s own `decisionService`, in
   process, so this phase grows no second policy. Media is **read**, not
   computed — see §G.
3. **File a finding** if the verdict is `flagged`, through
   `verseModerationService.createReport` — the same canonical writer a human
   reporter uses, with the same target validation, the same action row, the same
   `verse_audit_events` audit.
4. **Publish a summary** as five Verse-scoped, keyed, three-state results.
5. **Acknowledge** through the last contiguously completed item.

**Findings versus summary.** Per-item findings go to
`verse_moderation_reports` — 5a §G3 is explicit that they belong where they
already live, and no parallel findings store was invented. Only the *summary*
comes back as a service result.

**Dedupe, because at-least-once is a property of the outlet.** Before filing, a
scoped read checks for an existing `open`/`reviewing`/`escalated` report at the
exact `(verse_id, target_type, message_id)` coordinate. A duplicate would turn a
useful queue into noise. **A failed dedupe read does not file** — it is `failed`,
which stalls rather than duplicates.

### E4 — The panel surface

**Nothing was rebuilt.** Phase 4's moderation section already reads canonical
rows and renders three-state envelopes, and its queue with keep/remove/inspect is
where an owner acts. This phase adds **findings into the rows that section
already renders**, and a **summary into the service-results surface 5a already
built** (`GET /verses/:id/services` →
`rora-frontend/src/commands/serviceBindings.js`).

No panel component was touched. `npx vite build` transforms **2,420 modules** —
the identical count Phase 4 and 5a recorded.

---

## F — Automatic action

**This service performs no automatic destructive action. None.** It files
findings in `open` and stops.

§6.3 calls this the most consequential decision in the phase and asks for the
full reasoning. Here it is.

### F1 — The threshold already exists, one layer down

The owner's framing — "a clear violation is taken down by the system; everything
else goes to the owner" — **describes something that already runs**:

- **Text**, at write time: `moderationArch/decisionService.checkHardPolicies`
  removes on a hard-policy match, before the content is ever visible. Thresholds
  live in `moderation_policy_versions` (`autoQuarantineThresholds.confidenceScore
  0.9`, `autoFlagThresholds 0.6`, `autoRemovePatterns`, `textBlocklist`).
- **Images**, at embed time: the worker's `evaluate_safety` removes at adult or
  violence `VERY_LIKELY` and quarantines at `LIKELY`, writing
  `visibility_state: removed, decision_state: actioned` into
  `moderation_subject_state`. **Six seed assets in production carry
  `visibility_state: removed` from this path**, and 112 subjects (13 posts, 99
  seed assets) are quarantined.

**It is platform-wide, and it should be**: a per-Verse takedown threshold would
let a Verse owner opt out of the platform floor, which is the one thing a floor
cannot allow.

### F2 — Why a second automatic remover would be worse than none

1. **Two takedown authorities that can disagree.** The platform floor decides at
   write and embed time from `moderation_policy_versions`. A per-Verse service
   deciding again, later, from a binding an owner can detach, produces a system
   where "why was this removed" has two answers and "why was this *not* removed"
   has none.
2. **It would be unattended, behind a detachable binding.** Phase 0 established
   that destructive actions confirm at a boundary. There is no human at this one,
   and — worse — the binding's *presence* would change whether content survives.
   Content moderation outcomes must not depend on a Verse's service
   configuration.
3. **The tap grants no write authority, and §0.4 forbids inventing one.** An
   automatic takedown from here would require reaching `verseModerationService.patchReport`
   or `verseResourceService.moderateResource` — precisely the escalation surface
   5a's §G3 says must not exist. It is asserted absent: the service directory
   imports none of `patchReport`, `moderateResource`, `moderationRoutes`,
   `updateSubjectState`, `upsertSubjectState`, `applyDecision`, `restoreSubject`.
4. **Reversibility is not the property that saves it.** A removal is reversible in
   the database and *not* reversible in the member's experience — they saw it
   disappear. Reversibility is what makes an automatic *finding* safe; it is not
   what would make an automatic *removal* safe.

### F3 — What makes the action this service DOES take safe

Filing an `open` report is safe because:

- **It is non-destructive.** The content stays exactly as published — asserted
  against the live database in §I3 ("THE CONTENT ITSELF IS UNTOUCHED").
- **It is fully reversible.** `dismissed` is one transition away, and a deleted
  report cascades its actions.
- **It is audited.** `verse_moderation_actions` records the `created` action and
  `verse_audit_events` records `moderation.report.created`.
- **A human is the decision point.** Phase 4's moderation section already offers
  keep, remove and inspect, and the finding's `details` says so in text an owner
  reads: *"No content has been hidden or removed by this finding; an owner or
  moderator decides."*
- **The false-positive cost is a queue item**, not a member's post disappearing.

### F4 — Where the threshold for *filing* lives, and whose it is

The service files when the composed verdict is not clean — i.e. when
`moderationArch`'s text evaluation produces any reason code, or the platform's
stored media verdict is not `visible`/`clean`. **It does not define a threshold of
its own.** Severity is mapped from the platform's own decision state
(`removed → urgent`, `quarantined → high`, `flagged ≥ 0.6 → normal`, else `low`),
so there is one severity scale in the system rather than two.

**This is deliberately conservative and it has a cost worth naming:** a Verse
with `roraAssist` on will see findings for anything the platform floor found
mildly interesting, including things it chose not to act on. That is the right
default for a first release — an owner dismissing a finding is cheap, and a
missed violation is not — and tuning it is a product decision with data behind
it, which does not exist yet because both moderation tables were empty.

---

## G — Failure: unreviewed versus approved

### G1 — Why "unreviewed" is expressible at all

Because §A5's constraint turned out to be a gift. The media verdict is **a row,
not a call** — so its *absence* is observable.

Had Vision been callable in process, an outage would have looked like a thrown
exception, and every design for "did this call fail or did it pass" ends in a
try/catch whose fallback someone eventually makes permissive. Because the verdict
is a row in `moderation_subject_state`, three states are genuinely distinct:

| Situation | Read result | Verdict |
|---|---|---|
| The worker has classified it | a row | `clean` or `flagged` |
| The worker has not classified it yet, or is down | **no row** | **`pending`** |
| The verdict store is unreachable | an error | **`unavailable`** |

`pending` and `unavailable` are both *not completed*, and a not-completed item
does not advance the cursor.

### G2 — The one rule

**The cursor advances through the last contiguously completed item, and nothing
further.** An item is completed when it has been resolved, classified, and — if
the verdict calls for one — had its finding filed.

Every failure mode falls out of that single rule:

| Situation | Outcome | Cursor |
|---|---|---|
| Awaiting the image verdict | `pending` | **stops** |
| Verdict store unreachable | `unavailable` | **stops** |
| Content read failed | `unresolved` | **stops** |
| Finding could not be filed (incl. unconfigured actor) | `unconfigured` / `failed` | **stops** |
| Item deleted or archived before review | `removed` | **passes** |
| Clean, or finding filed | `clean` / `filed` / `duplicate` | **passes** |

**Contiguous, not "everything that succeeded".** If item 2 is pending and item 3
is clean, the cursor stops at item 1. Acknowledging past item 2 would silently
skip it; ordering is a promise of the class. Item 3 *was* reviewed — it is simply
not acknowledged yet, and it will be re-offered and re-reviewed. That is what
at-least-once costs and it is why consumers must be idempotent, which the dedupe
in §E3 provides.

### G3 — How the panel tells them apart

Not by an absence and not by a zero — by **named values of named keys**:

| Result | Vision healthy | Vision unavailable |
|---|---|---|
| `moderation.items_reviewed` | `{ ok, 2 }` | `{ ok, 0 }` |
| `moderation.items_awaiting_review` | `{ ok, 0 }` | **`{ ok, 2 }`** |
| `moderation.classifier_state` | **`{ ok, "ready" }`** | **`{ ok, "degraded" }`** or `"unavailable"` |
| `moderation.last_reviewed_at` | `{ ok, <epoch ms> }` | **`{ unavailable, "nothing_reviewed" }`** |

`last_reviewed_at` is the one that would have lied. Stamping the clock on a cycle
that reviewed nothing would read in the panel as "reviewed just now" during an
outage — precisely the plausible-value failure Phase 4 removed. It is
`unavailable` with a reason instead, **verified against the live database** in
§I3.

The tap's own posture is visible alongside it through 5a's `deriveTapHealth` —
`cursorSeq`, `cursorAgeMs`, `lastOutcome` — so a stalled cursor is legible as a
stalled cursor.

### G4 — Text-only content does not depend on the worker

A text-only item never consults `moderation_subject_state` at all, so a worker
outage **degrades** this service rather than stopping it: text keeps being
reviewed, media accumulates in `awaiting_review`, and the classifier state says
`degraded` rather than `unavailable`. Asserted in the contract suite.

**And the fail-open the worker performs is now visible.** Vision failing inside
the worker leaves no `moderation_subject_state` row, so this service reports the
item as awaiting review rather than inheriting the worker's silent skip. That is
a genuine improvement to the platform's honesty that this phase gets for free.

---

## H — Escalation: not in this phase

**The two planes were not bridged, and the honest answer is that this phase must
not be the one to do it.**

What a bridge would require, named as §6.6 asks:

1. **A subject-identity mapping.** The Verse plane keys reports by an overloaded
   `message_id` plus `target_type`; the platform plane keys by
   `(subject_type, subject_id)`. The mapping exists for `post` and
   `verse_chat_message` and **does not exist at all for `resource`** — there is no
   platform subject type for a Verse resource.
2. **An actor identity that survives the crossing.** `content_reports.reporter_user_id`
   is `bigint NOT NULL`; `privileged_accounts` are uuids with an optional
   `linked_user_id`. §J3's problem, twice.
3. **A policy decision this phase cannot make.** Escalating a Verse report to the
   platform queue means a Verse owner can put content in front of platform staff.
   Volume, abuse of the escalation path, and who may trigger it are product
   questions, not implementation details.
4. **A direction.** The reverse bridge — surfacing a platform verdict *in* a
   Verse — is arguably more valuable and is half-built by this phase already: the
   classifier reads `moderation_subject_state`, so a Verse could be shown that
   the platform quarantined one of its posts. That is a **read**, needs no new
   identity, and is a much smaller step.

**What this phase did instead**, and what it means for the inheritance: it
established that the platform verdict store is a legitimate *read* source for
Verse-side logic, and that the Verse plane's `open` report is the correct
destination for a machine finding. A future bridge should treat the platform
plane as the **floor** (authoritative, non-detachable, read across the boundary)
and the Verse plane as the **local queue** (owner-actioned, never authoritative
for the platform). A decision made the other way round — Verse reports promoting
themselves into the platform queue — would make every Verse a source of platform
work, and this phase deliberately did not create that precedent.

---

## I — Verification

### I1 — New suites

| Suite | Result |
|---|---|
| `tests/contentModerationServiceContract.mjs` | **37/37** — new |
| `tests/contentEventsPgProof.mjs` | **15/15** — new; the shipped artifact on a real PostgreSQL, applied on top of Phase 3's and 5a's |
| `npm run test:command-panel-phase5b` | PASS (both) |
| `scripts/applyCommandPanelContentEvents.mjs preflight/apply/verify` | all checks passed (§B3) |
| `scripts/smokeModerationService.mjs full` | all checks passed (§I3) |
| `node --check` over every new and modified backend module | clean |

### I2 — Prior phases, run and reported

| Phase | Suite | Result | Baseline |
|---|---|---|---|
| 0 | `commandPanelExecution.contract.mjs` | **149/149** | unchanged |
| 0a/2 | `commandPanelFreeze.contract.mjs` | **8,676/8,676** | **not regenerated** |
| 1 | `verseAuthorityParity.mjs` | **7/7, 61,440 paired assertions over 1,280 actors** | unchanged |
| 1 | `verseAuthorityContract.mjs` | **51/51** | unchanged |
| 1 | `verseAuthorityMatrix.mjs --full` | **6/6, 3,024 comparisons / 1,008 mountable cases** | unchanged |
| 2 | `commandPanelOperationsIsolation.mjs` | 9 files clean, zero recipe identifiers | unchanged |
| 2 | `commandPanelOperationsContract.mjs` | **11/11** | unchanged |
| 3 | `commandPanelOperationalTelemetry.test.mjs` | **17/17** | unchanged |
| 4 | `commandPanelPhase4.contract.mjs` | **15/15** | unchanged |
| 4 | `verseResourcesContract.mjs` | **130/130** | unchanged |
| 5a | `serviceBindingContract.mjs` | **34/34** | **two tests deliberately rewritten — see I5** |
| 5a | `serviceBindingOutletPgProof.mjs` | **16/16** | unchanged |
| — | frontend `commandRegistry.contract.mjs` | **154/154** | unchanged |
| — | `channelHubSecurityAuthorityContract.mjs` | **14/14** | unchanged |
| — | `privilegeContract.mjs` | **29/29** | unchanged |
| — | `translationCoreIsolation.mjs` | **15/15** | unchanged |
| — | `verseResourceModerationContract.mjs` | **26/26** | unchanged |

**Design Studio — not one file was edited, and every suite is at its exact
baseline:**

| Suite | Result | Baseline |
|---|---|---|
| `designStudioBindingLifecycle.mjs` | 13/13 | unchanged |
| `designStudioApplyConvergence.mjs` | 7/7 | unchanged |
| `designStudioLogicalFoundationIsolation.mjs` | 12/12 | unchanged |
| `designStudioR4HttpContract.mjs` | 5/5 | unchanged |
| `designStudioDefaultBindingPolicy.mjs` | 7/7 | unchanged |
| `designStudioProductionIsolation.mjs` | **10/12 — RED** | **exactly the documented baseline**, same two failure names |
| `designStudioR4AuthorityApply.mjs` | **11/12 — RED** | **exactly the documented baseline**, same failure name |

Known pre-existing reds, verified unchanged and **not** repaired here:
`showcaseCommandsContract` **46/49**, `designStudioProductionIsolation`
**10/12**, `designStudioR4AuthorityApply` **11/12**,
`showcaseCatalogCompilerContract` **62/63**.

Frontend: `npx vite build` succeeds, **2,420 modules transformed** — the same
count Phase 4 and 5a recorded, because no frontend file was touched.

### I3 — The live exit test

`scripts/smokeModerationService.mjs full`, against production, on **Verse 219 (a
live Reader archive)**, with every witness table measured before and after:

```
✓ the production registry is no longer empty — moderation_pipeline
✓ it is owner-attached, aligned with roraSupportCatalog's `opt_in`
✓ it requires the content class and nothing else
✓ the panel read boundary answers
✓ and it offers the service as available rather than attached
✓ the content resolver reaches a REAL post through the real client — found
✓ the classifier's verdict store is reachable

✓ the real emitter wrote a content event
✓ it landed with a database-assigned position — event_seq=5
✓ and it carries a REFERENCE, not the content
    {"has_media":false,"content_id":"2919","content_kind":"post","content_change":"updated"}
✓ a live Verse binds to the first real service — active
✓ a just-written row is held back by the safety horizon — state=empty items=0
✓ the service pulled real content events once they were safe to serve
    — state=ready served=1 reviewed=1
✓ the classifier reached a state — ready
✓ the cursor advanced only through what completed — {"seq":5,"at":"2026-08-20T05:27:45.320Z"}
✓ the panel sees the attachment
✓ with a label carried from the declaration, not from panel code — Moderation pipeline
✓ the summary landed as results — 5 results
✓ and UNREVIEWED is distinguishable from CLEAN by a named state token
✓ 'last reviewed' is honest about whether anything was reviewed

✓ a finding lands in verse_moderation_reports through the canonical writer — filed
✓ the report is OPEN — a finding, not an action
✓ it points at the durable item
✓ its reporter is the configured platform actor, not the Verse owner
✓ and the canonical writer recorded its action row
✓ THE CONTENT ITSELF IS UNTOUCHED — a finding hides nothing — visibility=public
✓ the binding detaches through the same authority
```

**The safety horizon was proven on production for the first time.** Until this
phase, `verse_operational_events` had never held a row, so the rule that a
just-written event is held back until it cannot be lost had never been exercised
against real data. The first pull returned `empty`; the pull eleven seconds later
served it.

**Restoration, asserted table by table.** Everything the smoke wrote was removed
and every witness count returned to its exact baseline:

```
verse_owner_audit_events 463→463   verse_operational_events 0→0
verse_operational_rollups 0→0      verse_service_bindings   0→0
verse_service_taps        0→0      verse_service_results    0→0
verse_moderation_reports  0→0      verse_moderation_actions 0→0
verse_audit_events       80→80     self_verse_signal_events 13→13
self_verse_target_signal_stats 2→2 self_verse_interest_profiles 1→1
```

The moderation report existed for the seconds between its assertion and its
deletion; nothing user-visible survives the run.

### I4 — The two demonstrations §10 demands

**Unreviewed is not approved.** Proven three ways — in the contract suite (with
every item awaiting a media verdict: `reviewed 0`, `awaiting 2`,
`acknowledged null`, `cursor_seq null`, `served_through_seq` moved, both items
re-served on the next pull, and `last_reviewed_at` `unavailable`); in the
contiguous-prefix test (cursor stops at the first pending item, not around it);
and live, where the panel read carried `classifier_state` as a named token rather
than a number or an absence.

**The service cannot act through the tap.** Proven four ways: the outlet's entire
surface contains no verb that could hide, remove or resolve anything; a served
item carries no function and no handle; the service directory imports none of the
seven mutation entry points by name; and the one canonical writer it does import
is `createReport`, which files an `open` report and nothing else. Live, the
reported post's `visibility` was read back unchanged after the finding landed.

### I5 — Freeze diffs and the two rewritten 5a tests

**Freeze: none. 8,676/8,676 against the existing baseline, not regenerated.**
That is evidence rather than an absence: this phase adds no command row, changes
no provider, touches no destination, and adds no capability.

Per Phase 4's caution that the freeze has three times failed to measure what it
generates, `FROZEN_COMMAND_PROPERTIES` was checked rather than trusted — it
carries no service-registry, data-class or event-family field, so this phase is
correctly invisible to it. The parity assertion count is **unchanged at 61,440**,
because no capability was added: `verse.services.view` and `.manage` were 5a's,
and this phase introduced none.

**Two 5a tests were deliberately rewritten, and both are justified:**

1. **`[registry] the PRODUCTION registry ships empty`** — replaced by
   `[registry] PHASE 5b — the production registry holds exactly the first real
   service, and nothing else`. The original assertion existed to wait for this
   registration; the replacement is *stricter*, pinning the key, the attachment
   mode, the required classes, and that `deep_analytics` is still absent.
2. **The cursor assertions in three failure-path tests** — updated from
   `{ at, id }` to `{ seq, at, id }` and from `cursor_at` to `cursor_seq`,
   because §3.2 authorized exactly that change. The properties asserted are
   identical; only the coordinate moved. The suite is 34/34.

The 5a fixture also gained a monotonic `event_seq` on every event, because a
fixture that omitted it would have proven the cursor works against a shape
production does not have — Phase 0a's approximated-fixture lesson.

### I6 — What remains unproven

Named rather than implied.

- **No authenticated browser run.** The binding-management route is 5a's and was
  not driven through Express here. The read boundary is proven at the service and
  the transport.
- **No scheduler.** The runner is a function; nothing calls it on a clock. A Verse
  bound to moderation is reviewed when something invokes `runOnce`, and wiring
  that to a cron or a traffic-driven pass is deliberate follow-up work (§J7).
- **The image path was never exercised against a real Vision verdict.** The live
  smoke's post carried no media, so `pending` and the platform-verdict read are
  proven in the contract suite and against real `moderation_subject_state` rows'
  *shape*, but no production content has gone from "worker classified it" to
  "the service filed a finding about it" end to end.
- **No production Verse is bound right now.** The smoke attached and detached; the
  three outlet tables hold zero rows.
- **The safety-horizon residual is still unclosed and unmeasured** — improved in
  order but not in visibility (§B5). No production traffic exists to measure the
  real commit-lag distribution against.
- **The dedupe read is not indexed.** `verse_moderation_reports` has no index on
  `(verse_id, target_type, message_id)`. With 0 rows it is free; at scale it is a
  sequential scan per filed finding. Named, not fixed — it would be a fifth object
  in a migration authorized for two.
- **`content_reports` and the platform queue are untouched** (§H).
- **The live smoke could not be re-run after the final hardening pass**, because
  HTTPS to the Supabase PostgREST host became unreachable from this environment
  partway through the session — raw TCP to both of its addresses connects, TLS
  does not complete, and `curl` fails the same way `node` does. The direct
  `pg` connection is unaffected, so `applyCommandPanelContentEvents.mjs verify`
  was re-run afterwards and passes in full with every table at its baseline. The
  §I3 run above is therefore the record, taken **before** two strictly-additive
  guards were added (`observeContentChange`'s own try/catch and the resource
  call site's), neither of which changes the success path and both of which are
  covered by the 37/37 contract suite. It is recorded here rather than quietly
  omitted. `verseResourcesContract.mjs` (130/130 above) reaches Supabase and
  cannot complete under the same condition either; every suite that does not
  need PostgREST was re-run afterwards and is green, including both pg proofs,
  the freeze and the parity sweep.

---

## J — Findings

### J1 — Six moderation target types are accepted by the service and rejected by the database

`ensureTargetBelongsToVerse` fully supports `prompt`, `prompt_response`,
`presence_trace`, `hearth_drop`, `cadence` and `open_hours_featured_response`,
with per-target Verse-scoping and snapshot logic. **The live
`verse_moderation_reports_target_type_check` admits none of them.** Every such
report fails at INSERT with `23514` — HTTP 500, "failed to create report".

This is the *identical* defect that `2026-06-21_moderation_report_target_type_fix.sql`
was written to cure for `post` and `resource`, and its own header explains why it
stayed invisible: *"In-memory contract tests do not enforce DB CHECKs, so this was
invisible until a real-DB E2E ran."* The six Hybrid Club target types were added
afterwards and the constraint was never widened again.

**Consequence for this phase, and why the content class covers three kinds and
not eight:** emitting content events for Hearth drops or Open Hours cadences
would produce items a consumer can evaluate and can never file a finding about —
the declared-but-unsupplied defect Phase 2 made a build failure. `CONTENT_KIND`
is therefore bounded by what a finding can point at, and the bound is documented
in the vocabulary itself.

**What it would take:** one additive CHECK migration widening `target_type` and
`target_present`, exactly like the 2026-06-21 one, plus adding the kinds to
`CONTENT_KIND` and a resolver branch each. Not authorized here.

### J2 — Vision is not where the brief says, cannot be called, and fails open

§A5 in full. Three things follow that the brief did not anticipate:

- The moderation service **cannot** perform image classification. It reads a
  verdict. §6.4's framing ("a Vision outage means it computes nothing") is right
  about the *outcome* and wrong about the *mechanism*.
- The worker's `check_image_safety` **fails open** and records nothing when it
  fails, so before this phase a Vision outage was completely silent. It is now
  observable as `awaiting_review`.
- `moderation_subject_state` holds **6,447 rows**, so the platform verdict store
  is real, populated, and a legitimate read source — which made §G's honest
  three-state design possible.

### J3 — The Verse moderation plane cannot express a non-human reporter

`verse_moderation_reports.reporter_user_id` is `bigint NOT NULL` and
`verse_moderation_actions.actor_user_id` likewise. The **platform** plane
anticipated this — `moderation_events.actor_type` and `actor_id` are nullable
text — and the Verse plane did not.

Three options were weighed and two rejected: attributing to the Verse owner (puts
a real person's id on a report they did not make, in a table that person reads),
and a negative or sentinel id (an invented value in a column that means "a user",
which the existing UI prints raw at `actionSheetBlock.jsx:2306`).

**Chosen: a configured platform actor**, `RORA_MODERATION_SERVICE_ACTOR_USER_ID`.
There is no foreign key on the column — verified against the live catalog — so it
is storable regardless, but it **should name the platform account** (`rora`, id
54, the only non-personal account in the `rora` table).

**When it is unset, nothing is lost.** The finding is refused by name
(`actor_unconfigured`), the item is not acknowledged, the cursor stalls visibly,
and the panel shows `classifier_state: degraded`. A stalled cursor is visible; a
dropped finding is not.

**The proper fix, for whoever owns the Admin alignment work:** make
`reporter_user_id` nullable and add an `origin`/`actor_type` column, mirroring
the platform plane. That is a migration on a populated-by-then table and was not
authorized here.

### J4 — There IS a resumable-consumer precedent, and 5a §I5 says there is not

5a states: *"There is no resumable-consumer precedent in this codebase at all."*
There is one, and it is a close structural match:

- **`verse_events`** — an immutable, append-only outbox with
  `id bigint GENERATED ALWAYS AS IDENTITY`, UPDATE/DELETE rejected by trigger.
- **`event_consumer_cursors`** — `(consumer_name, last_event_id bigint, updated_at)`,
  keyed by logical consumer, with **a live row**: `invalidation` at
  `last_event_id = 123`.
- **`verseEventPoller.pollBatch`** — at-least-once, ordered by event id, cursor
  advanced only *after* a handler succeeds, bounded retry, and a poison event
  that **halts** the consumer rather than being silently skipped.

All three are Variant Layer Config Core (`2026-07-12_variant_layer_config_core.sql`),
which is presumably why a search for `cursor`/`watermark`/`checkpoint` in the
Command Panel's own neighbourhood missed them.

**This matters twice.** First, `GENERATED ALWAYS AS IDENTITY` as a monotonic
consumer coordinate is the repository's *own established pattern*, which is why
this phase's `event_seq` uses exactly that form rather than inventing one.
Second, `pollBatch`'s "halt on a poison event, never skip" is the same instinct
as this phase's contiguous prefix — two independent designs reaching the same
rule is worth more than either.

### J5 — The brief overstates what a sequence buys

§3.2 says the sequence "closes" the residual §I8 bounded and "removes the
timestamp comparison entirely". The second is true; the first is not, because a
sequence is allocated at INSERT and visible at COMMIT. **Proven on a real
PostgreSQL** in `contentEventsPgProof.mjs`. The safety horizon stays, and the
honest guarantee is unchanged from 5a's. Full detail in §B5.

Had this been adopted on the brief's wording, the horizon would have been removed
as redundant and the outlet would have silently lost rows — with an *integer*
cursor making it look more rigorous than before.

### J6 — What would actually close the residual

Now nameable, because the sequence exists: **serve only up to the highest
sequence below which there are no holes.** A gap in the sequence is observable
(the whole point of §B5's item 4), so a consumer could refuse to advance past
`min(missing)` instead of trusting a wall-clock horizon. That needs a
hole-detection read per pull and a decision about how long to wait for a hole
that may never fill (an aborted transaction burns a sequence value permanently).
It is a real design with a real cost, and it belongs to whichever phase measures
the production commit-lag distribution first.

### J7 — What 5c, 5d and Phase 6 need to know

- **5c (rollups, in parallel).** This phase **altered `verse_operational_events`**
  — a widened `event_family` CHECK, a new `event_seq` identity column, and a new
  index. It did **not** touch `verse_operational_rollups`. If 5c widens
  `metric_family`, note that content events deliberately produce **no rollup**
  (`metricCoordinatesForEvent` returns null for the content family), and adding
  one is 5c's decision. Two files must be re-read if the event table changes
  again: `serviceOutletModel.listOutletEvents` and `serviceOutletProducers`.
- **5d (a `rollups` class).** Unchanged from 5a §G4, and now demonstrably a
  registration: `content` needed a descriptor, a producer mapping and one
  vocabulary entry. A `rollups` class needs the same and **no migration at all**.
- **Phase 6 (destructive controls, custom roles).** §F is the ground it builds
  on: the platform floor removes, the service files, the human decides. If Phase 6
  adds an owner-facing bulk-remove, it should act on **findings**, not on the
  service — the service holds no authority to hand it.
- **Phase 7 (health scoring).** The bound service's boundary health is 5a's
  stored/derived split, unchanged. `moderation.classifier_state` is a *service*
  result, not a health signal, and should not be smuggled into a score.
- **The Admin alignment work.** §H names the direction; §J3 names the schema
  change it needs first.
- **Small explicit task, now done.** 5a §I13 asked for `pruneServiceResults` to be
  wired into a cleanup entry point. It rides on `cleanup:operationalTelemetry`
  beside the telemetry prune, and runs regardless of that pass's outcome so two
  retention jobs sharing a script do not share a failure.

### J8 — Every migration driver in this repository still disables TLS verification

5a §I10 recorded `ssl: { rejectUnauthorized: false }` in 14 scripts under
`backend-logic/scripts/`. This phase adds two more (the migration driver and the
smoke) **following the same idiom rather than becoming the two scripts that
connect differently**, and re-records the finding rather than changing it
unilaterally: every production migration in this repository runs over a
connection that would not detect interception. It is a repository-wide operator
decision and it is worth the owner making it deliberately.

### J9 — What this brief failed to anticipate

**That the hardest question would be identity, not authority or time.**

The brief frames the phase around a separation (read versus act) and a hazard
(unreviewed versus approved). Both turned out to be tractable: §0.4's separation
is enforced by *not importing seven functions*, and §G's distinction fell out of
one rule about contiguous acknowledgement once §A5's constraint made absence
observable.

What had no answer anywhere in the repository was simpler and more basic:
**who is the platform, expressed as a row?** A machine finding needs a reporter,
a bridge to the platform queue needs a reporter, and an automatic action would
need an actor. The Verse moderation plane has no way to say "not a person", the
platform plane says it in a column type the Verse plane cannot join to, and
`privileged_accounts` speaks uuids to a schema that speaks bigints. Every one of
§H's four blockers and §J3's whole finding reduce to that.

A design review that checked the authorization model and the failure modes would
have passed both. The thing that stopped work was a `NOT NULL`.

---

## Exit test

> A Verse bound to the moderation service receives content events it did not
> previously emit, the service evaluates them without knowing what recipe
> produced them, findings land in the existing moderation tables, and a summary
> renders in the panel — with no panel or compiler code naming the service, and
> no write authority granted through the tap.

**Executed end to end against production**, on live Verse 219 (§I3). The Verse
emitted a `content.updated` event through the real emitter at the real canonical
writer's seam; the hydrant held it behind the safety horizon and then served it;
the service resolved and classified it without ever being handed a recipe
coordinate — its resolver receives exactly `{ verseId, contentKind, contentId }`;
a finding landed in `verse_moderation_reports` as `open` with its
`verse_moderation_actions` row, through `createReport`, the same writer a human
uses; five results rendered from the declaration's own labels; and the reported
post's visibility was read back **unchanged**.

**No panel or compiler code names the service** — the isolation grep now runs
against a service key that actually exists, over five panel files, both
operations-contract modules, the compiler and the transport. Zero offenders.

**No write authority through the tap** — §I4.

**Unreviewed is not approved** — §I4.

---

*One authorized migration was applied to the live database under §3 and is
recorded in full in §B with its artifact hash, its read-back and its real-client
smoke. Two tables gained columns; no column was dropped, no constraint narrowed,
no row backfilled, and every witness table holds exactly the count it held
before. Design Studio was not touched. `verseModerationService.js` was not
touched. The live smoke wrote and then removed everything it wrote, verified
count by count. No deploys, commits, pushes, or state-changing git commands. The
pre-existing dirty worktree was preserved.*
