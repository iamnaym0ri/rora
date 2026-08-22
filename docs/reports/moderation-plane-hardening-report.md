---
doc_key: moderation_plane_hardening_report
title: Command Panel V2 — Phase 5b.1, Moderation Plane Hardening
date: 2026-08-20
status: complete
---

# Command Panel V2 — Phase 5b.1: Moderation Plane Hardening

A patch phase. It closes three defects 5b found and could not fix under its own
authorization, plus one wiring gap, and it widens the content class now that the
reason for its bound is gone.

**The headline, first: the user-facing bug was worse than the brief describes,
and it was three gates deep, not two.**

§1.2 says a report about a Hearth drop "fails at INSERT with `23514` — a 500 to
the user". The database CHECK is real and was the third gate. But the request
schema `verseModerationReportCreateSchema` carried the **same six-value enum**,
so an HTTP report never reached the service at all — it was refused **422** at
the route by `validate(...)`. The service in the middle was the only layer that
knew all twelve types. **All three now agree**, and the `23514` is proven both
before and after against a real PostgreSQL.

---

## A — Migration

### A1 — Design, written before application

**Artifact:** `backend-logic/scripts/sql/2026-08-20_moderation_plane_hardening.sql`
**SHA-256:** `9dd18b5c05703dfb26ad7b8a528b202ed2200f3a96b4f4ee60fde965c971901a`

One transaction, three changes, on two tables measured at zero rows.

**1. A report can name a non-human reporter.**

| Change | Table |
|---|---|
| `reporter_user_id` → **nullable** | `verse_moderation_reports` |
| `+ reporter_type text NOT NULL DEFAULT 'user'` | `verse_moderation_reports` |
| `+ reporter_ref text` | `verse_moderation_reports` |
| `actor_user_id` → **nullable** | `verse_moderation_actions` |
| `+ actor_type text NOT NULL DEFAULT 'user'` | `verse_moderation_actions` |
| `+ actor_ref text` | `verse_moderation_actions` |
| `+ *_type_check` (`user \| service \| operator`) | both |
| `+ *_shape_check` (coherence) | both |

**The shape mirrors the platform plane; the vocabulary deliberately does not.**
5b §J3 pointed at `moderation_events.(actor_type, actor_id)` and that is the
shape taken — a *type* plus a *ref*. But that column's live values are `root`
and `system`: **privilege tiers**, because that table records what platform
staff did. This table records who raised a Verse-local report, so its vocabulary
is actor *kinds*. Copying `root`/`system` across would have imported a privilege
model this plane does not have.

**Three columns rather than two**, because `reporter_user_id bigint` is read by
live code and cannot be dropped (and dropping is not authorized). The typed
column keeps the user case; `reporter_type` says which case; `reporter_ref`
names the actor in every case that is not a user. The coherence CHECK makes
exactly one populated — Phase 3's `value_state` rule applied to identity: a field
is legal only in the state that admits it.

**A closed CHECK rather than free text**, following Phase 3's own division: a
small stable closed set is a database CHECK, an extensible token vocabulary is
application-validated. `operator` is admitted although nothing writes it yet,
because the Admin alignment work will and a fourth migration to add one value
would be absurd.

**`DEFAULT 'user'`**, so every existing writer — the HTTP route, the E2E
scripts, the contract suites — is unchanged.

**2. The six target types.** `target_type` widened to twelve; **`target_present`
widened in step**, because all six carry their object id in `message_id` and
missing the second constraint would have moved a `23514` from one CHECK to
another rather than fixing anything.

**3. The dedupe index.**
`(verse_id, target_type, message_id) WHERE status IN ('open','reviewing','escalated')`
— **partial**, because the dedupe read never looks at `resolved` or `dismissed`
and those are exactly the rows that accumulate forever. A full index would grow
without bound to serve a query that can never read most of it, and would pay
write amplification on every resolution.

### A2 — Interrogation, before applying

**Which type or constraint is expensive to change once rows exist?**

- **`DROP NOT NULL` is free; `SET NOT NULL` is not.** The rollback direction
  requires a full validation scan and is only legal if no row violates it — which
  is why the rollback note says re-narrowing is safe *only* while no service
  report exists. Loosening now and tightening later is a one-way door, taken
  deliberately.
- **Widening a CHECK is a validation scan on a populated table.** Zero rows, so
  free. Recorded because it will not be next time.
- **`reporter_type NOT NULL DEFAULT`** rather than nullable: a nullable
  discriminator would make "no type recorded" a fourth state that every reader
  would have to guess about. With a default and zero rows, there is no such row
  and never will be.
- **Partial versus full index.** A partial index is cheaper but its predicate is
  a *contract with the query*: change the dedupe's status list and the index
  silently stops being used. §D records that coupling and the suite proves the
  planner actually chooses it.
- **`reporter_ref text` rather than a typed column.** It holds a service key
  today and an operator id tomorrow; those have different types, which is exactly
  why the platform plane made its own `actor_id` text.

**Does anything reproduce a `NOT NULL` a legitimate case cannot satisfy — which
is precisely the defect being fixed?** Checked hardest. `reporter_ref` and
`actor_ref` are **nullable**. `reporter_type` is NOT NULL but has a default, so
no caller can fail to satisfy it. The coherence CHECK is the only new
requirement and it is conditional in both directions, so both legitimate cases —
a person, and not a person — are expressible. **The new constraint admits
strictly more than the old one.**

**What does a future case need that this does not admit?** A reporter that is
*both* — an operator acting on behalf of a member — would need a second
identity, which no plane models today. A report with *no* reporter at all is
deliberately not admissible: every report is raised by someone, and permitting
an anonymous one would remove the only reason to record a type.

**What happens if it runs twice?** Every statement is guarded:
`DROP CONSTRAINT IF EXISTS` before every `ADD`, `ADD COLUMN IF NOT EXISTS` for
all four columns, `DROP NOT NULL` idempotent by definition, `CREATE INDEX IF NOT
EXISTS`. Run twice against production, and twice again inside the pg proof with
an explicit assertion that the columns were neither duplicated nor lost.

### A3 — The measured zero-row preflight

Measured rather than assumed, because it is the entire reason this is cheap:

```
✓ reporter_user_id is currently NOT NULL — the defect
✓ actor_user_id is currently NOT NULL — the same defect
✓ verse_moderation_reports.reporter_type / reporter_ref absent
✓ verse_moderation_actions.actor_type / actor_ref absent
✓ 'prompt' / 'prompt_response' / 'presence_trace' / 'hearth_drop' /
  'cadence' / 'open_hours_featured_response' are NOT yet admitted
✓ the dedupe index is absent

verse_moderation_reports 0    verse_moderation_actions 0
verse_audit_events      80    verse_owner_audit_events 463
verse_operational_events 0    verse_service_* 0/0/0
verse_prompts 24  verse_prompt_responses 13  verse_presence_traces 6
verse_hearth_drops 3  verse_cadences 4  verse_open_hours_featured_responses 1
```

**Every one of the eighteen witness tables is unchanged after apply**, asserted
row count by row count. **It will not be true next time**: a populated
`verse_moderation_reports` turns both the `DROP NOT NULL` and the two CHECK
widenings into validation scans, and turns the `reporter_type` default into a
question about what existing rows mean.

### A4 — Read-back, and the real-client difference

Full catalog read-back passed: nullability on both columns, all four new columns
with their types and defaults, all four new constraints, twelve target types,
six `target_present` branches, the partial index with its exact predicate, and
**all seven pre-existing indexes intact**.

Then the rolled-back live proof, which is the check that matters:

```
✓ a 'prompt' … 'open_hours_featured_response' report now INSERTS instead of raising 23514  (×6)
✓   …and defaults reporter_type to 'user'                                                   (×6)
✓ a machine-filed report stores with NO person named
✓ and so does its action row
✓ a 'service' report carrying a person's id is refused
✓ a 'user' report with no user id is refused
✓ a 'service' report with no ref is refused
✓ an undeclared reporter_type is refused
✓ an undeclared target_type is still refused — the CHECK was widened, not removed
✓ a new target type with no object id is refused by target_present
✓ the live proof left nothing behind — 0/0
```

**Design versus landed: identical.** No difference to record. The artifact
carries `notify pgrst, 'reload schema'` from the first draft — 5b's lesson, that
a migration landing is not the same fact as the runtime client being able to use
it — and the four new columns were read back through the runtime path in §H3
where the transport allowed.

---

## B — Non-human reporters

### B1 — The shape

```
reporter_type   user | service | operator     NOT NULL DEFAULT 'user'
reporter_user_id  bigint, NULL unless type = 'user'
reporter_ref      text,   NULL when   type = 'user'
```

A machine finding is `('service', NULL, 'moderation_pipeline')`. A human report
is `('user', 7, NULL)`. Neither is expressible as the other, at the database.

`verse_moderation_actions` gets the identical treatment. 5b found both columns
had the problem, and a finding filed by a machine writes an action row — leaving
that one NOT NULL would have moved the defect one table along.

`verse_audit_events.actor_user_id` was **already nullable**, so a machine's audit
row records the act without naming a person; the actor's identity travels in
`metadata.actor_type` / `metadata.actor_ref`, the same way the Design Studio
binding audit carries an operator id beside a NULL actor.

### B2 — Every read path, checked

The census, taken over the whole repository:

| Path | Verdict |
|---|---|
| `verseModerationService.createReport` | **writer** — now takes `reporterType` / `reporterRef`, defaults to `user` |
| `verseModerationService.insertModerationAction` | **writer** — new `withActorIdentity` normalizes and clears a user id on a non-user action |
| `verseModerationService.recordModerationAudit` | **writer** — nullable actor, kind in metadata, and its `summary` string no longer says "by user null" |
| `verseModerationService.listReports` | `select("*")` — the new columns flow through unchanged |
| `verseModerationService.patchReport` | a human always patches; unchanged, and Phase 0's H13 `partially_applied` repair is untouched |
| `moderationFindingWriter.hasOpenFinding` | selects `id, status` only |
| `moderationRoutes` | passes the authenticated actor in; a human path |
| **`actionSheetBlock.jsx:2306`** | **THE ONE RENDERER — fixed, see below** |
| `rora-admin-portal` Bug/Feedback screens | different tables (`bug_reports`, `feedback_submissions`); not this plane |
| `channelHubSecurityAuthorityPgProof.mjs` | builds its own fixture table with `reporter_user_id NOT NULL`; see §I4 |

**The renderer was exactly the hazard §4 names.** It read:

```jsx
{r.reporter_user_id ? ` · by: ${r.reporter_user_id}` : ""}
```

A machine-filed report has no user id, so this rendered **nothing** — a blank
where an attribution belongs, which the brief rightly calls worse than the
workaround this phase removes. It now renders through
`moderationReporterLabel(r)`, which returns `user 7`, `service
moderation_pipeline`, or `unknown`, and **every report says who filed it**.
`reporter_ref` is printed, never branched on, exactly as the service-binding
surface treats a service key.

The same line also generalized the object-id display: it hard-coded `post` and
`resource`, so a Hearth drop report would have shown no object at all.

**A guard against regression:** the contract suite greps every other
`commandPanel*.jsx` and feature block for `reporter_user_id` and asserts zero
offenders, so a second renderer cannot appear without failing.

---

## C — Target types

Widened at all three gates, in the same phase, because any one alone leaves the
bug:

1. **`verseModerationReportCreateSchema.target_type`** — 6 → 12, exported as
   `VERSE_MODERATION_TARGET_TYPES`. **This is the gate users hit** (422).
2. **`verseModerationService.createReport`** — already resolved all twelve;
   its *writer* special-cased `post` for the object-id column, so a caller
   supplying `post_id` for a Hybrid Club target left `message_id` null and hit
   `target_present`. It now uses the shared
   `VERSE_MODERATION_OBJECT_ID_TARGETS` list and accepts either field.
3. **The database** — `target_type` and `target_present`, together.

### C1 — The real-database proof

Per §1.2's own lesson — *"In-memory contract tests do not enforce DB CHECKs, so
this was invisible until a real-DB E2E ran"* — `moderationPlaneHardeningPgProof.mjs`
builds the tables from their **live shape** (both original CHECKs, both NOT
NULLs), reproduces the defect, applies the shipped artifact, and re-tests:

```
✓ BEFORE: a hearth_drop report is refused by the live CHECK — the bug users hit   (23514)
✓ BEFORE: a report cannot be filed without naming a person                        (23502)
✓ the artifact applies to the live table shape
✓ it is idempotent — a second run changes nothing and raises nothing
✓ AFTER: all six Hybrid Club target types now insert
✓ AFTER: the original six still insert — the CHECK was widened, not replaced
✓ AFTER: an invented target type is still refused
✓ AFTER: target_present widened in step — a new kind with no object id is refused
✓ a machine files a report with NO person named anywhere on it
✓ the coherence rule holds in BOTH directions, on both tables
✓ the reporter vocabulary is closed
✓ every pre-existing index survived
✓ the artifact touches nothing it was not authorized to touch
```

**15/15.** The "BEFORE" pair is the part worth keeping: it demonstrates the bug
rather than describing it, so a future re-narrowing fails loudly.

---

## D — The index

```sql
create index if not exists verse_moderation_reports_dedupe_idx
  on public.verse_moderation_reports (verse_id, target_type, message_id)
  where status in ('open', 'reviewing', 'escalated');
```

**Partial, and the predicate is the dedupe read's own `IN` list**, which is what
lets the planner match it. That coupling is real and worth stating: change the
finding writer's status list without changing this predicate and the index
silently stops being used, with no error anywhere.

So the suite does not assert that the index exists — it asserts **the planner
chooses it**, by running the exact predicate the finding writer issues and
reading the plan:

```
✓ THE PLANNER ACTUALLY USES IT for the exact query the finding writer issues
✓ the dedupe index is partial on the unresolved statuses
    …and 'resolved' / 'dismissed' are explicitly absent from the predicate
```

A partial index the planner cannot match is decoration.

---

## E — The workaround, retired

`RORA_MODERATION_SERVICE_ACTOR_USER_ID` is **gone entirely** — not kept as an
optional override. It existed for one reason: the column was NOT NULL and the
service had to borrow an account. With the constraint removed there is nothing
for it to configure, and an override would be a way to make a machine's finding
look like a person's, which is the behaviour this phase deleted.

What went with it:

- `resolveServiceActorUserId` and `MODERATION_ACTOR_ENV` — removed.
- `FILING_STATE.UNCONFIGURED` — removed from the vocabulary.
- **The stall path in the runner** — removed. §4 is explicit that the stall "was
  the correct behaviour under the old constraint and is now a bug": under the old
  schema an unconfigured actor meant a finding genuinely could not land, so
  holding the cursor was right; under the new one it would be a cursor frozen for
  a condition that cannot occur.
- The finding writer no longer takes an `env` at all. Its factory takes a
  `serviceKey` instead, defaulting to the declaration's own.

`FILING_STATE.FAILED` remains and still stalls the cursor, because a refused
write or an unanswerable dedupe read *are* reasons a finding did not land.

Proven three ways: the source contains neither the env var nor `process.env`;
`unconfigured` appears in no branch of the writer or the runner; and with the
variable deleted from the environment a finding still files.

---

## F — Scheduling

### F1 — Not traffic-driven, and the reasoning

Phase 3's precedent is traffic-driven, and it is right for **retention**: a
prune deletes old rows, a quiet Verse has little to delete, being late costs
nothing.

**It is wrong for moderation, and the failure is specific.** Content is created
by an *action*, and the review must follow the action. An owner who publishes
something and closes the tab generates exactly the request that creates the
content and then no more — a traffic-driven reviewer would review the *previous*
item and never reach the last one. And the quietest Verses are precisely where a
single bad post sits longest with nobody looking at it. Traffic-driven review is
least effective exactly where review matters most.

### F2 — The trigger is the content event itself

The emitter fires at the canonical writer, so *"this Verse just produced
something"* is known at the moment it becomes true — a far better signal than
*"someone made a request"*. A Verse is scheduled when it emits; a Verse that
emits nothing needs no review, which is a correct answer rather than a missed
one.

**The debounce is derived, not chosen.** Two floors govern it and both are read
from the outlet contract:

```js
REVIEW_DEBOUNCE_MS = max(DEFAULT_SAFETY_LAG_MS,           // 5,000 — a pull inside it serves nothing
                         content.defaultMinPullIntervalMs) // 10,000 — a pull inside it is throttled
                     + 5,000
```

5b's live smoke demonstrated the first floor in production: a pull immediately
after a write returned `empty`, and the pull eleven seconds later served the row.
A hard-coded delay would drift silently out of agreement with either; this fails
a test instead.

**A burst collapses.** The timer is keyed per Verse and re-arming inside the
window is a no-op — five writes produce one pass, asserted.

**An unbound Verse costs one refused pull, not a binding read.** Nothing checks
the binding before scheduling, deliberately: that would be a database read on
every content write. The pull's own `not_attached` refusal is the filter, at one
read per debounce window per Verse.

**A truncated batch re-arms**, so a Verse that produced more than `maxBatch`
items is finished rather than left mid-stream until it next writes.

### F3 — And a sweep, because an in-process timer is not durable

A restart between an emission and its timer loses that pass. Nothing is lost from
the stream — the events are rows and the cursor did not move — but nothing would
come back for them until the Verse produced something else.

`npm run review:moderation` → `sweepBoundVerses()` walks every **active**
moderation binding and reviews each, sequentially (each pull is rate limited
anyway; a parallel sweep would collect throttles). It uses the
`(service_key, state)` index 5a built for exactly this walk. A failed binding
list is reported as `binding_list_failed`, never as "nothing to do".

### F4 — Wiring, and the cycle it avoids

`startModerationReviewScheduler()` is called in `server.js` beside
`startVariantLayerWorkers()`, wrapped so a scheduler failure can never affect
request serving.

**The naive wiring is a genuine module cycle:** emitter → scheduler → runner →
findingWriter → verseModerationService → verseResourceService → emitter. ESM
tolerates cycles and then bites during initialization order. So the emitter holds
a **listener registry** and knows nothing about who listens; the scheduler
registers itself on `start()`. The emitter imports nothing from the moderation
service, asserted. Starting twice attaches one listener, not two — a doubled
listener would double every review pass.

A listener can never break an emission: each is called inside its own try/catch,
after the event is already durable.

---

## G — The new kinds

**The owner's rule — *if there is data to emit, emit it* — applied per kind.**
The judgement is whether the row carries user-authored content a classifier could
evaluate, or is structural.

| Kind | What it carries | Verdict | Emitter site | Resolver |
|---|---|---|---|---|
| `prompt` | `text` — host-authored prompt | **EMIT** on created/live/archived | `promptEngineService.emitPromptEvent` | `verse_prompts` |
| `prompt_response` | `value jsonb` — the member's answer | **EMIT** on created/edited | same seam | `verse_prompt_responses` |
| `presence_trace` | `note` — member-authored, **nullable** | **EMIT conditionally** | `presenceTraceService.emitTraceEvent` | `verse_presence_traces` |
| `hearth_drop` | `body` + `url` — member-authored | **EMIT** on created/hidden | `hearthGAService.emitHearthEvent` | `verse_hearth_drops` |
| `cadence` | `name` + `prompt_template_text` | **EMIT** on created/updated | `cadenceService.emitCadenceEvent` | `verse_cadences` |
| `open_hours_featured_response` | a pointer + a curator `note` | **SKIP** | — | — |

**Two of these are corrections to the brief.**

**A cadence is not "a schedule".** §5 offers it as the example of a structural
kind. The row carries `prompt_template_text` — host-authored text that every
ritual it opens republishes — and `verseModerationService` has had a `cadence`
moderation target since Hybrid Club Phase 5 for exactly that reason. Pause,
resume, skip and force-open change *when* it runs, not *what* it says, and are
not observed; only the two events that can change the text are.

**A presence trace is emitted, conditionally.** §5 suggests it "may be a marker
with nothing to classify", and half of it is: `kind` is a marker and `note` is
nullable — measured, **3 of 6 live traces have a note**. So a creation with no
note is not emitted at all, and a removal always is (a pending finding on a trace
that just disappeared must be told). The flag travels as `extra.hasNote` from the
write site; the note itself never rides in an event.

**`open_hours_featured_response` is skipped and stays reportable.** It is a
*pointer* at a `prompt_response` that the content class already covers;
independently reviewing it would double-review the wrapped answer, which is the
same "cost with no possible finding" §5 warns about in the other direction. A
human can still report the spotlight itself — the widened CHECK admits it — it
simply is not independently observed.

Four of the five belong to creation-retired recipes whose instances still run,
and the owner has ruled that retired recipes are first-class for operational
purposes, so retirement was not a reason to skip any of them.

### G1 — How they were wired

**Each of the four modules already had exactly ONE audit-emission seam** —
`emitPromptEvent`, `emitTraceEvent`, `emitHearthEvent`, `emitCadenceEvent` —
with the same signature shape, so the content emitter attaches there rather than
at each write site. That is four call sites for five kinds, matching the
`emitResourceEvent` pattern 5b used.

Emission discipline is unchanged and non-negotiable: best-effort, at the
canonical writer, catching everything, never failing the operation it observes.
Each seam is `await`ed by its callers, so each emission is **wrapped at the call
site** as well as inside the emitter, and each happens **before** the audit write
so an audit failure cannot suppress the content event. All four asserted.

**The prompt seam disambiguates**: a response event names both a `responseId` and
a `promptId`, and the response is the authored item, so it wins. Emitting the
prompt as well would re-review host text nobody changed.

### G2 — The resolver

One shared reader plus five descriptors, because all five have the same shape: a
uuid key, a `verse_id bigint` that scopes them directly, and a status column
whose "gone" values differ per table. **Every read is `.eq("verse_id", …)`** — a
row from another Verse resolves `gone` rather than leaking that it exists,
proven against live data.

`prompt_response.value` is jsonb, so only its **string leaves** are read, depth-
bounded — a shape, never a blob dump. An **expired** presence trace resolves
`gone`. A failed read resolves `unresolved`, never `gone`, because an outage must
never be read as "the content is not there".

**None of the five declares a platform subject type**, because
`moderationArch`'s `SUBJECT_TYPES` covers no Hybrid Club table. Claiming one
would make the classifier wait forever for a verdict nothing produces; declaring
`null` means these kinds are evaluated on their text alone. Asserted.

### G3 — The batch size holds, measured

5b set `content.defaultMaxBatch` to 100 because a consumer does per-item work.
More kinds means more items per unit of Verse activity — so it was measured
rather than reasoned about:

| Kind | Rows, all time | Rows, last 30 days |
|---|---:|---:|
| message | 42 | 13 |
| post (self-Verse) | 33 | 25 |
| prompt | 24 | 1 |
| prompt_response | 13 | 0 |
| resource | 11 | 1 |
| presence_trace | 6 | 0 |
| cadence | 4 | 0 |
| hearth_drop | 3 | 0 |

The five new kinds total **50 rows ever and 1 in the last 30 days**, against 38
for post + message in the same window — roughly **2.6%** more observable volume.
**100 stands, unchanged**, on measurement rather than speculation. If Hybrid Club
adoption changes this is the number to revisit, and the descriptor is one line.

---

## H — Verification

### H1 — New suites

| Suite | Result |
|---|---|
| `tests/moderationPlaneHardeningContract.mjs` | **24/24** — new |
| `tests/moderationPlaneHardeningPgProof.mjs` | **15/15** — new; the artifact on a real PostgreSQL, before and after |
| `npm run test:command-panel-phase5b1` | PASS (both) |
| `scripts/applyModerationPlaneHardening.mjs preflight/apply/verify` | all checks passed (§A) |
| `scripts/smokeModerationPlaneHardening.mjs full` | all executed checks passed; 3 skipped (§H3) |
| `node --check` over every new and modified module | clean |

### H2 — Prior phases, run and reported

| Phase | Suite | Result |
|---|---|---|
| 0 | `commandPanelExecution.contract.mjs` | **149/149** |
| 0a/2 | `commandPanelFreeze.contract.mjs` | **8,676/8,676** — not regenerated |
| 1 | `verseAuthorityParity.mjs` | **7/7, 61,440 paired assertions over 1,280 actors** |
| 1 | `verseAuthorityContract.mjs` | **51/51** |
| 1 | `verseAuthorityMatrix.mjs --full` | **6/6, 3,024 comparisons / 1,008 mountable cases** |
| 2 | `commandPanelOperationsIsolation.mjs` | 9 files clean, zero recipe identifiers |
| 2 | `commandPanelOperationsContract.mjs` | **11/11** |
| 3 | `commandPanelOperationalTelemetry.test.mjs` | **17/17** |
| 4 | `commandPanelPhase4.contract.mjs` | **15/15** |
| 5a | `serviceBindingContract.mjs` | **34/34** — five failure paths intact |
| 5a | `serviceBindingOutletPgProof.mjs` | **16/16** |
| 5b | `contentModerationServiceContract.mjs` | **37/37** |
| 5b | `contentEventsPgProof.mjs` | **15/15** |
| — | `verseResourceModerationContract.mjs` | **26/26** |
| — | `channelHubModerationServiceContracts.mjs` | pass |
| — | `channelHubSecurityAuthorityContract.mjs` | **14/14** |
| — | `channelHubSecurityAuthorityPgProof.mjs` | **5/5** |
| — | `privilegeContract.mjs` | **29/29** |
| — | `translationCoreIsolation.mjs` | **15/15** |

**Design Studio at its exact baseline**, including both documented reds:
`designStudioProductionIsolation` **10/12**, `designStudioR4AuthorityApply`
**11/12** — same counts, same failure names.

Known pre-existing reds, unchanged and **not** repaired here:
`showcaseCommandsContract` 46/49, `designStudioProductionIsolation` 10/12,
`designStudioR4AuthorityApply` 11/12, `showcaseCatalogCompilerContract` 62/63.

Frontend: `npx vite build` — **2,420 modules transformed**, the same count Phase
4, 5a and 5b recorded, despite `actionSheetBlock.jsx` changing (a helper, not an
import).

**Freeze diffs: none.** 8,676/8,676 against the existing baseline, not
regenerated. Checked rather than trusted, per Phase 4's caution:
`FROZEN_COMMAND_PROPERTIES` carries no moderation-target, reporter-kind or
content-kind field, so this phase is correctly invisible to it. No command row,
provider, destination or capability changed, so the parity count is unchanged at
61,440.

### H3 — The live exit test, and what it could not reach

`scripts/smokeModerationPlaneHardening.mjs full`, against production, on live
Verse 159:

```
✓ a real Hearth drop exists to report — drop 2cfa245d… in Verse 159
✓ the resolver reads a REAL hearth drop — found
✓ and exposes its authored text for a classifier to read
✓ the resolver reaches a REAL prompt — found
✓ the resolver reaches a REAL cadence — found
✓ the resolver reaches a REAL presence_trace — gone (expired)
✓ the resolver reaches a REAL prompt_response — found
✓ a drop from another Verse resolves GONE rather than leaking that it exists
✓ the database accepts a hearth_drop content event — the row shape the emitter produces
✓ A CONTENT EMISSION RAN A REVIEW PASS WITH NOTHING INVOKING IT BY HAND — [159]
✓ and the durable sweep reads the binding table — bound=0
… every witness table restored to its exact baseline
```

**Three checks were SKIPPED, and the reason is a finding rather than an
excuse.** The Supabase PostgREST host has been unreachable from this environment
since partway through the 5b session — raw TCP connects to both of its
addresses, TLS does not complete, and `curl` fails the same way `node` does. The
direct `pg` connection is unaffected, which is why everything above ran.

That would normally be worked around by injecting the `pg` connection into the
service, and for most of the code it was. **It cannot be for these three**,
because of §I3: `getPromptById`, `getDropById`, `getTraceById` and
`getCadenceById` take **no `db` parameter at all** and close over the
module-level client. So:

| Skipped | Why | Proven where instead |
|---|---|---|
| a human `hearth_drop` report succeeds end to end | `getDropById` has no injectable db | the database half in the pg proof (23514 before, insert after); the schema half in the contract suite (422 before) |
| a machine finding files with no configured actor | `getPromptById` has no injectable db | the writer half in the contract suite; the row shape in the pg proof |
| the real emitter writes a content event | `operationalTelemetryModel` holds a module-level client | the accepted row shape, asserted directly against production |

The script **probes the transport and reports a skip explicitly** rather than
printing a ✗ for an environment outage — a ✗ that means "the network is down"
trains the reader to ignore ✗. Re-run it when PostgREST is reachable; the
skipped set is named in its own output.

### H4 — What remains unproven

- **The three skipped clauses above**, over the PostgREST transport.
- **No production Verse is bound**, so the scheduler has never driven a real
  review to completion — its trigger, debounce, collapse, re-arm and sweep are
  proven, and the pass it triggers returned `not_attached` because nothing is
  attached.
- **`operator` is admitted and unwritten.** No code path produces an
  operator-filed report yet; the value exists so the Admin work needs no
  migration.
- **The five new kinds have never been evaluated by the classifier on live
  data** — resolved, yes, against real rows; classified, no, because that needs
  the same transport.
- **No frontend run.** `actionSheetBlock.jsx` builds; the label was not rendered
  in a browser.

---

## I — Findings

### I1 — The defect was three gates deep, and the brief names one

`verseModerationReportCreateSchema.target_type` carried the identical six-value
enum, so an HTTP report about a Hearth drop was refused **422 at the route** and
never reached the service. The brief's `23514`/500 is the *third* gate and is
only reachable by a caller that bypasses request validation. A fix that widened
only the CHECK would have changed nothing a user could observe.

### I2 — `createReport` wrote the object id for `post` only

Independent of the CHECK: `message_id: targetType === "post" ? postId : messageId`
meant a caller supplying `post_id` for a Hybrid Club target left `message_id`
null — so even with both CHECKs widened, half the callers would still have hit
`target_present`. `ensureTargetBelongsToVerse` has always accepted either field
for those kinds (`const id = messageId || postId`); the writer never did.

### I3 — Four Hybrid Club model reads take no injectable client

`getPromptById`, `getDropById`, `getTraceById` and `getCadenceById` close over
the module-level `supabase` client and accept no `db` parameter, unlike
`getResourceById(…, db)` next door. Consequences:

- Those six target-type branches of `ensureTargetBelongsToVerse` **cannot be
  driven over any other transport**, which is why §H3's three checks skip.
- They cannot be exercised by a contract test without a live network.
- This phase's own resolver deliberately does **not** use them — it reads the
  tables directly through its injected `db` — which is why every new kind is
  resolvable on either transport and is proven against live data above.

Adding a `db` parameter to four models is a one-line change each and is **not
made here**: it touches recipe code this phase has no authorization for. Named
for whoever owns that code.

### I4 — A fixture now diverges from production

`channelHubSecurityAuthorityPgProof.mjs` builds its own
`verse_moderation_reports` with `reporter_user_id bigint NOT NULL` and no
reporter columns. It still passes 5/5 because its conclusions are about **grants
and RLS**, not column shape, and its inserts supply an id — so the approximation
does not affect what it proves. Recorded rather than changed, because editing a
passing security proof to track an unrelated schema change is how a security
proof stops meaning anything. If it ever starts asserting report *shape*, it must
be regenerated from the live catalog.

### I5 — The brief is wrong that a cadence is a schedule

§5 offers `cadence` as the likely structural kind. It carries
`prompt_template_text`, which every ritual it opens republishes, and
`verseModerationService` has moderated it as host-authored text since Hybrid Club
Phase 5. It qualifies for emission. Full reasoning in §G.

### I6 — The partial index is a contract with the query

The predicate `status in ('open','reviewing','escalated')` must match the dedupe
read's `IN` list or the planner silently stops using the index — no error, just a
sequential scan per filed finding. The suite therefore asserts the **plan**, not
the index's existence. Anyone changing either side must change both.

### I7 — TLS verification in migration drivers — RE-RECORDED, NOT CHANGED

`ssl: { rejectUnauthorized: false }` appears in the migration drivers under
`backend-logic/scripts/`, and this phase adds two more (the driver and the smoke)
**following the same idiom rather than becoming the two scripts that connect
differently**. 5a §I10 and 5b §J8 both recorded it; §2 of this brief explicitly
instructs that it is reported again and not changed, because it is a
repository-wide operator decision touching every migration driver and bundling it
into a moderation patch would bury it.

**It means every production migration in this repository runs over a connection
that would not detect interception.** It is worth the owner deciding
deliberately, as its own change, with its own review.

### I8 — What 5c, 5d, Phase 6 and the Admin work need

- **The Admin alignment work** — one of 5b §H's four blockers is now gone: the
  Verse plane can express a non-human actor, and `operator` is already an
  admitted value. Three remain: `content_reports.reporter_user_id` is still
  `bigint NOT NULL`; there is still no platform subject type for a Verse
  resource or any Hybrid Club kind; and the direction question (which plane is
  authoritative) is still open. 5b §H's recommendation stands — the platform
  plane is the **floor**, read across the boundary; the Verse plane is the
  **local queue**, never authoritative for the platform.
- **5c** — this phase touched neither `verse_operational_events` nor
  `verse_operational_rollups`. It did widen `CONTENT_KIND`, so a rollup over
  content families sees five more `target_key` values than 5b's report lists.
- **5d** — unchanged: a `rollups` class is a registration plus a producer.
- **Phase 6** — the moderation queue can now receive machine findings against
  twelve target types. A destructive control built there acts on **findings**,
  and the service still holds no authority to hand it.
- **Anyone adding a content kind** — the contract suite asserts every
  `CONTENT_KIND` has a `REPORT_TARGET_FOR_KIND` entry **and** that the target is
  admitted by the request schema. Forgetting either fails a test rather than
  shipping a consumer that can evaluate an item nobody can act on.

### I9 — What this brief failed to anticipate

**That the module boundary would be the hard part, twice.**

The three defects were all schema, and schema is the easy half: two CHECKs, two
NOT NULLs and an index, applied in one transaction against empty tables. What
took the care was the code around them — the naive scheduler wiring is a real
import cycle through six modules, and the transport injection that makes
everything else testable stops dead at four model functions that were written
without a `db` parameter.

Neither is a moderation problem. Both are the shape of a codebase where some
modules take their client and some close over it, and both cost more than the
migration did.

---

## Exit test

> A moderation finding filed by a machine lands in `verse_moderation_reports`
> with no person named as its reporter, a human report against a Hearth drop
> succeeds instead of returning 500, a newly-covered content kind emits and is
> evaluated end to end, and the moderation service reviews a bound Verse without
> anything invoking it by hand.

**A machine's finding names no person** — proven at the database (a `service`
report with a user id is refused `23514`; one without stores and reads back), at
the writer (`reporterUserId: null`, `reporterType: 'service'`,
`reporterRef: 'moderation_pipeline'`), at the action row, at the audit row, and
in the renderer, which now says `service moderation_pipeline` where it used to
say nothing.

**A human report against a Hearth drop succeeds** — the request schema accepts
it (was 422), the writer puts its id in `message_id` from either field, and the
database inserts it (was 23514, proven before and after on a real server). *The
end-to-end service path is the one clause the current transport outage prevented
re-running; §H3 records exactly which half is unproven and where the other half
is proven.*

**A newly-covered kind emits and is evaluated** — five kinds emit at four
canonical-writer seams, the resolver reads all five against **live production
rows**, and the database accepts the exact event row the emitter produces.

**The service reviews without anything invoking it by hand** — a content
emission ran a review pass for Verse 159 with nothing calling `runOnce`, and the
durable sweep reads the binding table. The trigger is the content event, not
traffic, because a quiet Verse would otherwise never review its own content.

---

*One authorized migration was applied to the live database under §3 and is
recorded in full in §A with its artifact hash, its measured zero-row preflight,
its read-back and its rolled-back live proof. Two columns were made nullable,
four added, two CHECKs widened, two added, one index created; nothing was
dropped, no constraint narrowed, no row backfilled, and all eighteen witness
tables hold exactly the counts they held before. Design Studio was not touched.
The live smoke wrote and then removed everything it wrote, verified count by
count. No deploys, commits, pushes, or state-changing git commands. The
pre-existing dirty worktree was preserved.*
