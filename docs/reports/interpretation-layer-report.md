---
doc_key: interpretation_layer_report
title: Command Panel V2 — Phase 5d, The Interpretation Layer
date: 2026-08-20
status: complete
---

# Command Panel V2 — Phase 5d: The Interpretation Layer

Section A records what was read and measured before anything was designed.
Sections B–F record the decisions the brief named without making, with their
reasoning. Section G is the verification, including the one defect that only
the live run found. Section H is what the grounding documents got wrong and
what later phases need.

**Headline corrections to the brief, stated first:**

1. **Nothing rendered `verse_service_results`.** `rora-frontend/src/commands/serviceBindings.js`
   — 5a's transport — had zero importers. 5b's moderation summary has been
   invisible in the panel since it shipped. The brief's §4.1 assumes the panel
   renders service results; the repository says the "attachment step" 5a named
   was never done. The owner chose to close it here: a generic, service-neutral
   render now exists (§B3, §G5).
2. **The outlet is a stream, and a baseline needs a window.** A closed bucket is
   served once and the cursor advances on acknowledgement; nothing re-serves the
   trailing weeks. A comparison against the Verse's own past therefore has to
   hold that past somewhere. The brief's §4.2 treats the baseline as arithmetic
   over what the tap serves; what the tap serves is gone after one pull (§B2).
3. **Prose cannot live in a result row.** `value_state_token` is
   `^[a-z][a-z0-9_]{0,63}$` by database CHECK. The brief is right that "a
   sentence is not a number"; the answer is that the sentence is authored in the
   **declaration** and chosen by token at runtime (§B1).
4. **The one defect found in execution was a string format, not a baseline.**
   36/36 in-memory tests passed and the first live run produced
   `insufficient_history` over 35 days of history, because PostgREST returns a
   `timestamptz` as `2026-08-10T10:00:00+00:00` and the service keyed its maps
   by the `…T10:00:00.000Z` it wrote. An in-memory store that echoed the written
   string could not see it (§G4, §H4).
5. **The freeze is green for a structural reason, not because nothing changed.**
   No frozen command row targets the Insights section, so the freeze cannot see
   that Insights now reads a second route. It did not move, and would not have
   moved had the classifier been left blind (§G6, §H5).

---

## A — Recon

### A1. What a rollup row actually contains

Read by driving the real producer — `makeOperationalTelemetryService().emit()`
over 5c's in-memory model — and confirmed against the live table, where the
smoke wrote its history with the real `foldOperationalEvents`.

**Two shapes, written by two producers.**

| | Gauge row (`entity.*`, `platform.*`, `moderation.*`) | Counter row (`activity.requests`, `health.<signal>`, `command.results`) |
|---|---|---|
| Grain | `current` + `day` | `hour` |
| Written when | every analytics panel read; 5 s after a successful mutation | an event lands in the hour |
| Exists for a quiet period? | **no `day` row on a day with no read or mutation** | **no `hour` row for an hour with no event** |
| `aggregate` | `{ value }` | `{ events, unique_actors, succeeded, failed, degraded, available, unavailable, completed, partially_applied, cancelled, accepted, observed, current_unavailable, last_successful_at?, last_failure_at? }` |
| `sample_count` | 1 | events in the hour |
| `first_event_at` / `last_event_at` | the snapshot instant | first/last event in the hour |
| `value_state ≠ ok` | source read failed → `unavailable` + reason | > 50,000 events in one hour → `unavailable`, `source_truncated`, `aggregate: {}` |
| Meaning of the number | **a level, now** (all retained) | **a count, then** (post-cutover observations only) |

A `day` gauge row is the *latest* snapshot of that day (upsert in place). A
`health.<dependency>` row is `metric_kind: state` with the same fold shape.
**An absent bucket therefore has two meanings**: for a counter it is "no event"
*if the observer was running*; for a gauge it is "not sampled". From one
Verse's rows alone, "quiet" and "substrate down" are indistinguishable — the
fact §E is built around.

### A2. The metric inventory, and whether each can carry a statement

20–21 keys per recipe, from the real catalog through `operationalTelemetryVocabulary`.
Judged per metric, not per family.

| Metric (kind, grain) | What the number means | Statement subject? | Why |
|---|---|---|---|
| `activity.requests` (counter, hour) | authenticated runtime requests per UTC hour; `unique_actors` distinct people per hour | **Yes — the primary subject** | Summable across hours (events); the one series every recipe produces; drives the level, silence and profile statements. `unique_actors` is never read. |
| `health.<write-kind>` (counter, hour): `message-writes`, `publication-writes`, `prompt-writes`, `cadence-writes`, `media-writes`, `entry-writes` | successful/failed content writes per hour (creates **and** edits) | **Yes — the writes trend** | One per recipe, recognised by shape from the platform vocabulary. Labelled "successful content writes", never "publications": `publication-writes` counts feature/archive/restore too. |
| `health.<read-kind>` (counter, hour) | reads and degraded reads | No | A read failure is a health fact; Phase 7 owns health. |
| `health.<dependency>` (state, hour) | dependency availability | No | Phase 7's. |
| `command.results` (counter, hour) | typed command outcomes | No | A panel fact, not Verse traffic. |
| `entity.<k>.count` (gauge) | retained countables, now | No (v1) | Sampled only on read/mutation days — 5c measured no self-Verse active on more than three days — so a daily series is mostly holes; and a gauge is a different population from the counters (§E6). |
| `platform.members.active` (gauge) | active memberships | **No, on principle** | §0.3: deep analytics does not touch members. A count is not a person, but the line is drawn where it cannot be argued about. |
| `platform.posts.*`, `platform.rooms.active`, `platform.pins.total`, `platform.access_requests.*` (gauges) | levels, now | No (v1) | Same sampling problem as the countables. |
| `platform.activity.last_at` (timestamp gauge) | last content activity | No | The silence statement says the same thing *with a baseline*, which is the difference between a fact and a claim. |
| `moderation.reports.*` (gauges) | queue status | No | 5b's domain; a rising queue is a moderation surface. |

**Two of twenty-one keys carry a statement in v1.** That is the selection the
brief asks for, made before any threshold was.

### A3. What the `rollups` class serves

Driven through the real `createOutletProducers` and, live, over PostgREST.

- **Item**: `projectOutletRollup` — `seq` (the bucket's epoch-ms, the position),
  `id` (composite, never a uuid), `class`, `occurredAt` (= `bucketStart`),
  `scopeRef` (12 hex of `sha256(recipe_instance_id)`), `metricKey`,
  `metricFamily`, `metricKind`, `bucketKind`, `bucketStart`, `coordinateKind`,
  `coordinateKey`, `valueState`, `reason`, `aggregate` (`{}` unless `ok`),
  `sampleCount`, `firstEventAt`, `lastEventAt`, `retainUntil`. No actor, no
  recipe key, no instance id.
- **Order**: `(bucket_start, metric_key, coordinate_kind, coordinate_key)`;
  a bucket is served whole (`trimToCompleteBucket`).
- **Settling**: 24 h, now **declared** on the class descriptor as `settleMs`
  and read from there by the producer (§B2), so a consumer deriving "the last
  complete day" and the producer cannot disagree.
- **Slices arrive beside the whole.** A Channel Hub `health.message-writes`
  hour arrives as the `('verse','all')` row **plus** one row per channel with
  traffic **plus** `('channel','none')`. A consumer that summed by metric key
  would count the whole and its parts (§E5).
- **Timestamps arrive as PostgREST spells them**: `2026-08-10T10:00:00+00:00`,
  second precision, no `Z`. Not as written (§G4).
- **A Verse with no history**: the first pull of a fresh tap is `state: empty`
  with `servedThrough` set and no items — not a refusal, not a gap.

### A4. What a Verse with no history looks like

| Verse | Pull | The service says |
|---|---|---|
| Nothing recorded | `empty`, 0 items | `interpretation.status = insufficient_history`, `history_days = 0`, `history_since = unavailable (no_history)`; every statement kind `not_applicable (insufficient_history)`; **the run day is attested** (`series.coverage`) |
| Three days | 36 hourly items | `insufficient_history`, `history_days = 3` |
| Four weeks then the current week | 5 usable windows | statements are computed |
| A hole in the middle | one baseline window uncovered | `history_gap`, no statement, until the hole is attested (§E3) |
| Phase 3's panel `historyStartsAt` | | `null` until a post-cutover observation exists, then the earliest `first_event_at`; the panel renders "No history yet". The service's analogue is `interpretation.history_since`, at day grain, `unavailable: no_history` until something is observed. |

### A5. How 5b's service is structured, and where this one differs

5b: `moderationServiceDeclaration` → `moderationServiceRunner.runOnce` (pull →
per-item resolve/classify/file → publish a five-result summary → acknowledge
the contiguous completed prefix) → `moderationReviewScheduler` (emission-driven
debounce + `npm run review:moderation` sweep). Every dependency injected; never
throws; non-served pull states pass straight through.

This phase follows the shape: `interpretationServiceDeclaration` →
`interpretationServiceRunner.runOnce` (pull → fold → publish series →
acknowledge → **if caught up** read own series → interpret → publish) →
`interpretationScheduler` (daily interval + boot run + `npm run interpret:analytics`).

Where its nature genuinely differs: **no per-item work** (a rollup is a
number); **the acknowledgement is the whole batch**, because nothing can be
"pending" about a closed bucket — a failed series publish acknowledges nothing
and the batch is re-served; **statements are computed only when caught up**;
**a replay gap is acknowledged by the service itself** (§E3); and **it
publishes bucketed results as well as `current` ones** — the first use of the
hour/day result grains 5a designed.

---

## B — What a statement is

### B1. The shape, and how it crosses the `verse_service_results` boundary

**A statement kind is one declared `state` result key.** A statement that
*stands* is that row `ok` with a token from a closed vocabulary; one that does
not stand is the same row `not_applicable` with a reason token. Phase 4's
primitives omit `not_applicable`, so **silence renders as silence**, and the
`interpretation.*` rows beside it say why.

**The sentence lives in the declaration.** `normalizeServiceDeclaration` gained
an optional `statements[]`: `{ resultKey, token, category, text (≤ 240),
evidence: [resultKeys], about }`, validated at registration — the result must be
a declared `state` result (a number cannot mean a sentence), the token must
match the database's token CHECK, the category is one of
`deviation | silence | trend | profile`, every evidence key must be a declared
result, and `(resultKey, token)` is unique. `readServices` attaches
`statement: { text, category, evidence, about }` to an `ok` `state` result whose
token names a declared statement. The panel renders the text the way it renders
a label: carried as data, never composed, never looked up by service name. A
service that wants to say a new thing declares a new sentence; nothing in the
panel changes.

**Numbers never ride inside the prose.** Every figure a sentence rests on is a
sibling three-state result named in `evidence`, each with the window it covers
(`coversFrom`/`coversTo`), so a statement can never render a number the rows do
not hold — the three-state rule one layer up.

**`about` names the coordinate.** Each declared statement carries
`{ metricKey, field, coordinateKind, coordinateKey, grain }` — for the activity
statements `activity.requests · events · ('verse','all') · hour`; for the writes
trend the service's own series row, which is documented as the sum of the
declared write-kind signals. That is the data half of reconstructibility.

**Confidence** is a sibling `state` result (`high | moderate`): for a level
deviation, `high` when the distance from the median is at least twice the
baseline's range and at least twice the absolute floor; for silence, `high`
from the second silent week; for a trend, `high` at a quarter (or four times).

### B2. The persisted series — "refine persistence"

Because the tap is a stream (headline 2), the service keeps its window as
**bucketed results** in `verse_service_results`, Verse-owned, three-state,
retained by the outlet's own rules (400 days at `hour` grain):

| Key | Grain | Value | From |
|---|---|---|---|
| `series.activity.events` | hour | `activity.requests.aggregate.events` of the whole-Verse row | the fold |
| `series.writes.succeeded` | hour | `aggregate.succeeded` of every declared write-kind health signal, whole-Verse row | the fold |
| `series.coverage` | day | 1 | the run day, and every day a served bucket fell on |
| `series.generation` | day | `g_<scopeRef>` or `mixed` | the fold, merged with the stored token |

It is read back through a new hydrant method, `readOwnResults`, which refuses
by name unless the binding is `active` — a service never holds a database
handle, and a paused service cannot read its own history any more than it can
pull. `listResults` gained `resultKeys` / `bucketKinds` / `from` / `to` filters
and `.range()` pagination, and the **panel read now lists `current` rows only**
(moderation and 5a's fixture publish nothing else, so nothing they show
changes). The series is idempotent under at-least-once: a re-served bucket
writes the same row.

### B3. The render

`rora-frontend/src/commands/useVerseServices.js` (the lifecycle, shaped like
`useOperationalTelemetry`) and `rora-frontend/src/blocks/features/commandPanelServices.jsx`
(the block), mounted inside the Insights section. Per attached service: label,
summary, state and mode, last result and tap posture from the response;
statements as prose with their category and evidence rows beneath; every other
`ok`/`unavailable` result through `TelemetryValue` (a `state` token humanised);
`not_applicable` results omitted. Available services are listed **read-only**,
with copy saying attachment is through the services API — no attach, pause or
detach control (§H10). The hook is called in `CommandPanelInsightsSection`'s own
body so the freeze's destination classifier can see the route (§G6). Service
keys appear only as opaque `data-service-key` attributes; the 5a isolation grep
scans the new file and finds nothing.

---

## C — Baselines

- **Unit**: the UTC day. **Current window**: the seven most recent *complete*
  days. A day is complete when its last hour bucket is strictly below the
  settled horizon — derived from the pull's own `servedThrough` and the class's
  declared `settleMs`, never from the wall clock (`lastCompleteDay`). At 12:00
  UTC on Aug 20 the last complete day is Aug 18.
- **Baseline**: the four seven-day windows before the current one. Phase
  alignment is **by construction** — every window holds all seven weekdays, so
  "this Tuesday-to-Monday against the previous four" needs no per-weekday
  sample count.
- **A window is usable** iff every day in it is covered, no hour in it is
  `unavailable`, it carries at most one recipe generation, and that generation
  is the current window's.
- **Minimum**: four usable baseline windows plus a usable current window —
  **35 covered days**. The trend kind needs four windows (28 days); the profile
  needs no windows at all, only ≥ 200 observed events over covered days.
- **Statistic**: the median of the four (mean of the middle two), with min and
  max as the range. Published medians are rounded; comparisons use the exact
  value.
- **Insufficient history is a first-class outcome.** `insufficient_history`
  when history has not yet reached the window (uncovered days *before* the first
  covered day); `history_gap` when it had and has a hole (uncovered days *after*
  it); `source_unavailable` when an hour in the window is `unavailable`;
  `generation_changed` when two generations meet. Each produces no statement and
  a named reason on every withdrawn row.
- **Constants**, named in `interpretationBaselines.js`: `WINDOW_DAYS 7`,
  `BASELINE_WINDOWS 4`, `LOOKBACK_DAYS 91`, `MIN_BASELINE_MEDIAN 20`,
  `MIN_ABSOLUTE_DELTA 10`, ratios `0.5 / 0.25 / 2 / 4`,
  `MIN_SILENCE_BASELINE_MEDIAN 10`, `TREND_WINDOWS 4`, `TREND_MIN_LARGER_END 20`,
  `TREND_RATIO 0.5`, `PROFILE_MIN_EVENTS 200`, `PROFILE_WINDOW_HOURS 4`,
  `PROFILE_MIN_SHARE 0.5`.

---

## D — Selection

Four statement kinds, eight sentences. A normal Verse publishes **zero** of them.

| Kind | Fires when | Evidence |
|---|---|---|
| `statement.activity_level` — `quieter`, `much_quieter`, `busier`, `much_busier` | current ≤ ½ (¼) of the median **and** below every baseline week **and** at least 10 events away; or ≥ 2× (4×) **and** above every week; **and** the median is ≥ 20 — no "200 % busier" on 2 → 6 | current, median, low, high, weeks, confidence |
| `statement.activity_silence` — `went_silent` | the current window and possibly more are zero on *covered* days; the four usable windows before the silent run have a median ≥ 10; the silence began inside the 91-day lookback | since (end of the last active hour), weeks silent, baseline, confidence |
| `statement.writes_trend` — `slowing`, `accelerating` | four consecutive usable windows strictly monotone; the larger end ≥ 20; the smaller end ≤ half of it | first, last, weeks, confidence |
| `statement.activity_hours` — `concentrated` (category `profile`) | ≥ 200 events over covered days and the best contiguous four-hour UTC window holds ≥ 50 % of them | window start (a timestamp the panel renders in local time), hours, share %, events |

**Precedence**: while silence stands, the level kind is `superseded` — a silent
week is also "much quieter", and saying both says one thing twice.

**Cap**: the vocabulary *is* the cap — at most three deviation/trend statements
and one profile. The profile is a description of a stable shape, not news; it is
counted in `interpretation.statements` and marked `profile` so a reader can tell.

**Status rows** (`current`): `interpretation.status` ∈ `statements |
nothing_unusual | nothing_to_compare | insufficient_history | history_gap |
generation_changed | catching_up`, `interpretation.statements` (count),
`interpretation.history_since`, `interpretation.history_days`,
`interpretation.computed_through`, `interpretation.last_run_at`.
`nothing_to_compare` is used when a baseline exists but has too little in it to
compare against — which is the truth about a quiet Verse, and is not
`nothing_unusual`.

**What a normal Verse produces**, demonstrated end to end: nine identical weeks
→ `status nothing_unusual`, `statements 0`, every statement row
`not_applicable (nothing_unusual)`, no sentence offered in the panel read. A
busier-but-not-double week (336 against a median of 252, above every week) also
produces nothing.

---

## E — The false-statement distinctions

Each is detected, each does something specific to the output, and each has a
test that fails without its handling (`tests/interpretationLayerContract.mjs`).

**E1. Quiet-because-new versus quiet-because-dead.** A three-day-old Verse with
a little activity has no baseline → `insufficient_history`; the silence kind is
withdrawn with that reason. A Verse with four steady weeks and then two weeks of
nothing *on days the service ran* → `went_silent`, two weeks, high confidence,
since Aug 4 21:00 Z. Opposite statements from similar numbers, because one has a
past and the other does not.

**E2. Absent versus zero.** A missing hour on a **covered** day is zero. A day
with no coverage is **unknown** and makes its window unusable. The same four
steady weeks followed by two silent weeks that nothing attested is a
`history_gap`, not a silence; attest them and it becomes one. Coverage is
attested two ways: the service ran that day (the daily sweep's own row), or a
served bucket fell on it (what lets pre-attach history count). **Stated
limitation**: the attestation is day-grained — it says the process ran *on* a
day, not all day, so a partial-day outage reads as a quiet partial day. A
platform-wide heartbeat would close that and belongs to Phase 7 (§H7).

**E3. A gap in history.** (a) A hole inside the history — one baseline day with
no events and no attestation — blocks every comparison with `history_gap` and
`history_days 34`; attesting the day restores `nothing_unusual` and 35. (b) A
tap past the 400-day replay window is **acknowledged by the runner** (history
is a rolling window; the Verse keeps the receipt in `gapMissedFrom/Through`),
every statement is withdrawn with `history_gap`, the status says `history_gap`,
and the next pull serves from the window floor. (c) An `unavailable`
(`source_truncated`) hour — written by the real fold — makes its window
unusable with `source_unavailable`; it is never read as zero, in the series or
in the window.

**E4. Two recipe generations.** The fold records each day's generation token,
merged with the stored one across batches (`g_<scopeRef>`, or `mixed`). A
window with two tokens, a `mixed` day, or a token different from the current
window's is unusable with `generation_changed`. Four baseline weeks under one
instance and a quarter-as-busy current week under another is
`generation_changed`, not `much_quieter`. Events from two generations in one
hour *add* (they are different events); the day is marked `mixed`.

**E5. Slices that do not sum.** The fold keeps `coordinateKind === 'verse'`
only. With message writes sliced by channel the real fold writes the whole plus
three slices (`35`, `70`, `none`); the series row is 4, not 4 + 2 + 1 + 1. This
phase makes **no** statement about any slice.

**E6. Non-summable values, and gauge versus counter.** `unique_actors` is never
read — asserted against the source of every service module, with actor-identity
fields. No result key names actors or people. Every statement's `about` has
`grain: hour` and a metric key that is not a gauge; the fold never turns a
gauge row into a series. The two populations are never reconciled.

---

## F — The service

### F1. Declaration

```
serviceKey           analytics_insights      (roraSupportCatalog.RORA_SERVICE_KINDS.ANALYTICS_INSIGHTS)
version              1.0.0
label                "Analytics insights"
attachmentMode       owner
requiredClasses      [rollups]      optionalClasses []
outletSchemaVersion  1
results              32   (6 interpretation.* · 22 statement.* incl. evidence · 4 series.*)
statements           8    (4 level · 1 silence · 2 trend · 1 profile)
```

### F2. Attachment mode, against `roraSupportCatalog`

The catalog's `analytics_insights` entry is `mode: opt_in` ("owner toggles
directly via a control"), `roraAuthority: platform_managed`,
`implementationStatus: future`, `ownerInteraction: locked`. `opt_in` is the
owner/platform distinction 5a took from this catalog and 5b applied to
moderation; **`opt_in ⇒ owner`**, pinned by a test exactly as 5b pinned
moderation's. The catalog's `future`/`locked` is a display projection for the
Support surface, which program Decision 2 keeps out of V2; it becomes a lie the
moment this ships and is **recorded, not edited** (§H8). The platform floor is
unaffected by any of this: nothing in the interpretation layer is non-optional.

### F3. Required classes

`rollups` only. Not `activity` — it carries actor identity and §0.3 forbids
touching members; a pull for it is refused by name (`class_not_granted`), as are
`operations` and `content`. The class carries no actor; the service reads not
even the count.

### F4. How it runs

**Not event-driven, and deliberately.** The class serves closed buckets that
settle for a day; at most one new complete day arrives per day; the unit of
every statement is a complete day inside a complete week. Running more often
buys throttles; running less often loses the daily coverage attestation that
tells a quiet day from an unobserved one. So: a **daily in-process sweep**
(`setInterval` 24 h, `unref`, idempotent `start/stop`), **one sweep two minutes
after boot** so a restart does not skip a day, and **`npm run interpret:analytics`**
as the durable explicit entry point, all wired in `server.js` beside the
moderation scheduler and wrapped so a failure can never affect request serving.
Per Verse a sweep drains the tap — looping `runOnce`, sleeping for the hydrant's
`retryAfterMs` rather than fighting it, bounded at 200 pulls — and interprets
only once caught up. A Verse that is not bound costs one refused pull. A failed
binding list is `binding_list_failed`, never "nothing to do" — which is exactly
what the sweep reports under this environment's DNS condition (§G2).

### F5. Results

All through `publishResults`, all declared, all three-state. Series rows at
`hour`/`day` grain (retained 400/1,095 days by the outlet); status and statement
rows `current`. A statement that does not stand is published `not_applicable`
with its reason — never absent, never a token that reads as a claim. A failed
series publish acknowledges nothing; a failed interpretation publish returns
`failed` at a named step. The live database accepted every one of the 28
`current` rows and 364 `hour` rows — no CHECK refused a key, a token or a grain.

---

## G — Verification

### G1. This phase's suites

| Suite | Result |
|---|---|
| `tests/interpretationLayerContract.mjs` (`npm run test:command-panel-phase5d`) | **36/36** — new |
| `scripts/smokeInterpretationService.mjs read` | all checks passed |
| `scripts/smokeInterpretationService.mjs full` | **all checks passed**, every witness table restored (§G3) |
| browser evidence (`src/commands/__harness__/servicesEvidence.mjs`) | **12/12**, three screenshots in `docs/reports/command-panel-phase-5d-evidence/` |
| `node --check` over every new and modified backend module | clean |
| targeted ESLint (`commandPanelServices.jsx`, `useVerseServices.js`, `commandPanelInsightsSection.jsx`, the harness, the evidence script) | 0 errors, 0 warnings |
| `npx vite build` | **2,423 modules** — 2,420 + the hook, the block, and `serviceBindings.js` bundled for the first time |

**The exit test, clause by clause, against the real producer:**

- *Enough history → a small number of statements, each traceable.* Four steady
  weeks and a quiet week → exactly one statement, `much_quieter`; the suite
  recomputes every evidence number from the hourly rollup rows the real fold
  wrote (28 against 252, 252, 252, 252; four weeks; `high`) and checks the
  statement row's window and the baseline rows' window. The persisted series is
  the fold's output row for row (364). The panel read carries the declared
  prose.
- *Insufficient history → none, and says why.* Three days → `insufficient_history`,
  `history_days 3`, every statement and evidence row withdrawn with that reason.
- *Normal → none at all.* Nine identical weeks → `nothing_unusual`, `statements 0`,
  every statement row `not_applicable (nothing_unusual)`, no sentence in the
  panel read. Demonstrated again in the browser (§G5).

Every §4.4 distinction has its own test (§E), plus: the failed publish that
acknowledges nothing; catching up that defers computation until caught up; the
acknowledged replay gap; the cursor positioned on the last bucket's epoch-ms;
the daily attestation on an empty pull; `readOwnResults` refused when paused or
detached; the activity/operations/content taps refused by name; the scheduler's
idempotent arming, throttle-honouring drain and honest `binding_list_failed`;
the isolation of the service directory from recipe, dimension, member and
channel names; and that this phase ships no SQL.

### G2. Prior phases, run and reported

| Phase | Suite | Result | Baseline |
|---|---|---|---|
| 0 | `commandPanelExecution.contract.mjs` | **149/149** | unchanged |
| 0a/2 | `commandPanelFreeze.contract.mjs` | **8,676/8,676** | **not regenerated; frozen files byte-identical** (§G6) |
| 1 | `verseAuthorityParity.mjs` | **7/7, 61,440 paired assertions over 1,280 actors** | unchanged |
| 1 | `verseAuthorityContract.mjs` | **51/51** | unchanged |
| 1 | `verseAuthorityMatrix.mjs --full` | **6/6, 3,024 / 1,008** | unchanged |
| 2 | `commandPanelOperationsIsolation.mjs` | **10 files clean** | was 9 — the new `commandPanelServices.jsx` joined the scan and passed |
| 2 | `commandPanelOperationsContract.mjs` | **11/11** | unchanged |
| 3 | `commandPanelOperationalTelemetry.test.mjs` | **17/17** | unchanged |
| 4 | `commandPanelPhase4.contract.mjs` | **15/15** | unchanged |
| 4 | `verseResourcesContract.mjs` | **130/130** | passed, then the process hung on a lingering Supabase client and was killed by the harness timeout after the summary |
| 5a | `serviceBindingContract.mjs` | **34/34** | **one deliberate diff — see below** |
| 5a | `serviceBindingOutletPgProof.mjs` | **16/16** | unchanged |
| 5b | `contentModerationServiceContract.mjs` | **37/37** | unchanged |
| 5b | `contentEventsPgProof.mjs` | **15/15** | unchanged |
| 5b.1 | `moderationPlaneHardeningContract.mjs` | **24/24** | unchanged |
| 5b.1 | `moderationPlaneHardeningPgProof.mjs` | **15/15** | unchanged |
| 5c | `analyticsCoordinatesContract.mjs` | **43/43** | unchanged |
| 5c | `analyticsCoordinatesPgProof.mjs` | **21/21** | unchanged |
| — | `readerCommandsContract.mjs` | **86/86** | unchanged |
| — | frontend `commandRegistry.contract.mjs` | **154/154** | unchanged |
| — | `channelHubSecurityAuthorityContract.mjs` | **14/14** | unchanged |
| — | `privilegeContract.mjs` | **29/29** | unchanged |
| — | `translationCoreIsolation.mjs` | **15/15** | unchanged |

**Design Studio** — no Studio file edited; every suite at its exact baseline:
`designStudioBindingLifecycle` 13/13, `designStudioApplyConvergence` 7/7,
`designStudioLogicalFoundationIsolation` 12/12, `designStudioR4HttpContract`
5/5, `designStudioDefaultBindingPolicy` 7/7, `designStudioProductionIsolation`
**10/12** and `designStudioR4AuthorityApply` **11/12** — the documented reds,
same counts, same failure names. `designStudioProductionIsolation` scans
`src/commands`, where the new hook and harness files live; they name nothing it
forbids.

**Known pre-existing reds, verified unchanged and not repaired here:**
`showcaseCommandsContract` **46/49**, `showcaseCatalogCompilerContract`
**62/63**, `designStudioProductionIsolation` 10/12, `designStudioR4AuthorityApply`
11/12.

**The one deliberate test diff.** 5a's `[registry] PHASE 5b — the production
registry holds exactly the first real service` is replaced by `[registry] PHASE
5d — … exactly the two real services, and nothing else`. Stricter, as 5b's
replacement was: it pins both keys, both modes, both class grants, and that
`deep_analytics` — the placeholder token the isolation grep has guarded since
5a — is still not a service.

**`npm run interpret:analytics`** was run from `backend-logic` under this
environment's DNS condition: the default client's connect times out (undici,
10 s) and the sweep reports `binding_list_failed` with exit code 1. That is the
honest failure mode, observed rather than described.

### G3. The live exit test

`scripts/smokeInterpretationService.mjs full`, against production, on **Verse
151 (Channel Hub)** — the lowest-numbered live self-Verse with an active recipe
instance and no binding — with every witness table measured before and after.
The service ran over the real outlet model and the real producer read through
PostgREST, on an IPv4-pinned socket (5c's workaround, for 5c's measured reason);
`pg` measured and restored.

```
baseline: audit 463 · events 0 · rollups 0 · bindings 0 · taps 0 · results 0 · …

✓ the real model wrote the history through PostgREST — 364 hourly rows
  (28 steady days at 252 requests a week, then a quiet week of 28, built by the
  real foldOperationalEvents, complete through 2026-08-18)
✓ a live Verse binds to the interpretation layer
✓ the runner drained the tap and interpreted — interpreted
✓ the last complete day was derived from the pull's horizon — 2026-08-18
✓ thirty-five observed days — 35
✓ ONE statement stands, and it is the quiet week — statement.activity_level: much_quieter
✓ the status says so — statements
✓ the persisted series is the history, row for row — 364 hour rows
✓ the statement row carries the token
✓ …its evidence: this week's requests — 28
✓ …its evidence: the median of the four weeks before — 252
✓ …its evidence: four weeks in the baseline
✓ …its evidence: confidence is a token — high
✓ the other kinds are withdrawn with a reason, never absent — nothing_unusual, nothing_to_compare
✓ the database accepted every row the service publishes — 28 current rows
✓ the panel sees the attachment · label from the declaration · current rows only
✓ and the statement's PROSE travels from the declaration
✓ a withdrawn kind carries no prose
✓ an empty pull still interprets — interpreted, served 0 · same conclusion
✓ the binding detaches through the same authority
✓ every witness table restored — 463→463, 0→0 ×7, 80→80, 13→13, 2→2, 1→1
```

### G4. The defect only the live run found

The **first** full run produced `history_days 0`, `insufficient_history`, no
statement — after 364 series rows had been persisted and the panel read was
fine. PostgREST returns a `timestamptz` as `2026-08-10T10:00:00+00:00`; the
runner keyed its hourly and coverage maps by the `…T10:00:00.000Z` it had
written; nothing matched; every day read as unobserved. The in-memory outlet
store had echoed the written string back, so **35 of 35 tests passed against a
shape production does not have** — Phase 0a's approximated-fixture lesson, in a
new costume, and exactly the class of defect the brief's caution 1 describes.

Fixed in two places: `resultView` (the hydrant's projection) canonicalises
every timestamp it hands out, and the runner re-canonicalises every key on the
way in. And the fixture stopped approximating: the in-memory store now serves
PostgREST's spelling (`+00:00`, second precision) and keys rows by the
*instant*, and a test pins both that the store serves it and that the hydrant
canonicalises it. The suite is 36/36 **and fails without the fix**. The second
live run is the one recorded in §G3.

### G5. Browser evidence

The Phase 4 harness gained three FIXTURE_ONLY modes and
`servicesEvidence.mjs` drives them with the repo's own Playwright/Chromium
(12/12):

- **`attached-services-statement.png`** — a standing statement renders its
  declared prose with its category and three evidence cards; a withdrawn
  statement produces **no element at all**; an `unavailable` value renders
  "Unavailable" with its reason, never a number; no service key is printed; the
  tap posture and last result come from the response; an available service is
  listed read-only.
- **`attached-services-silent.png`** — a normal Verse: **no sentence**, and the
  status rows say `nothing unusual` with an exact `0` standing statements.
- **`attached-services-unavailable.png`** — an unreadable outlet store is
  "Unavailable — This source is not installed in this environment", never an
  empty list.

### G6. Freeze audit

**8,676/8,676, not regenerated; the four frozen files are byte-identical to a
snapshot taken before any change.** That is *not* the evidence it appears to be,
and the comparison list was checked rather than trusted, per Phase 4's caution:
the 15 frozen commands that carry `GET /verses/:x/operational-telemetry` all
target Verse Home (7), Verse Stats (5) or Recipe Diagnostics (3). **No frozen
command row targets the Insights section** — `EMBEDDED_BY_SECTION.insights`
exists in `inventory.mjs` and nothing selects it, because Insights is reached
from the rail, not from a command. So the freeze could not see that Insights now
reads a second route, and would have stayed green had
`destinations.mjs` been left blind to `useVerseServices`. The classifier *was*
extended (it follows the hook to `readVerseServices` exactly as it follows
`useOperationalTelemetry`), and the property is pinned in the 5d suite against
the live classifier: `embedded.insights.http.direct` carries both GETs and no
write. The parity count is unchanged at 61,440: no capability was added.

### G7. What remains unproven

- **No authenticated browser run of the real panel.** The block is proven in
  the harness with a fixture transport and at the source level; no HTTP request
  was driven through Express to the mounted Insights section.
- **No production Verse is bound.** The smoke attached and detached Verse 151;
  the outlet tables hold zero rows. The whole Command Panel V2 backend is still
  untracked and undeployed, so the first real statement will be made weeks
  after deployment, about history that starts then.
- **The coverage attestation's day-grain limit (§E2) is stated, not
  measured.** No production outage has been observed against it.
- **The scheduler's daily cadence has never elapsed in a running process**; its
  arming, drain and sweep are proven with injected timers and, for the sweep,
  against production's refusal.
- **Statement texts have not been read by an owner.** They are a first
  authoring; the declaration is where they change.

---

## H — Findings

### H1. The results surface had no renderer, and 5b's summary was invisible

`readVerseServices` had zero importers. 5a §H5 said so ("rendering is Phase 5's
attachment step") and 5b §E4 called the transport "the service-results surface
5a already built". A transport is not a surface. Moderation's five results have
never been visible to an owner. Closed here by the owner's decision; the generic
block renders any service's declaration without knowing one.

### H2. The tap is a stream; a baseline needs a window

The brief's §4.2 is arithmetic over served rows, and served rows are gone after
one acknowledged pull. The only honest place for the window is the Verse-owned
result store at the grains 5a designed and nobody had used. This is the owner's
"refine persistence" made literal, and it needed one additive hydrant method
(`readOwnResults`) so a service still never holds a database handle.

### H3. Prose lives in the declaration

A result row holds a number or a token. The sentence is declared beside the
result keys and chosen by token; the panel renders it like a label. Every future
service that wants to *say* something uses the same mechanism, and the panel
never changes.

### H4. The live run found a string format; the suite had blessed it

§G4. `+00:00` versus `.000Z`. The fixture now serves what PostgREST serves.
**Any future in-memory store of a timestamptz column should serve PostgREST's
spelling, not the written one** — the written one is the approximation.

### H5. The freeze cannot see the Insights section

§G6. A section reached only from the rail has no command row, so the freeze's
per-command destination derivation never visits it. A change to Insights will
never move the freeze. Phase 8 (in-panel result rendering) and anyone adding
routes to an embedded section should know that the classifier's
`buildDestinationBehaviour().embedded.insights` is the only place it is measured.

### H6. `listResults` had a silent cap

One `.limit(2000)` with no pagination — and PostgREST's `max-rows` can cap a page
below the limit with no error, the reason Phase 3 paginates. Harmless while every
service published five `current` rows; not harmless for bucketed series. Now
paginated with `.range()` and filterable; the panel read asks for `current` rows
only.

### H7. The coverage attestation is day-grained

A day is attested when the service ran on it or a bucket fell on it. A process
down for part of a day reads as a quiet part of a day. The honest closure is a
platform-wide heartbeat row that the observer's own process writes on a clock,
readable across Verses — which is a Phase 7 health substrate, not an
interpretation-layer feature. Until then the limitation is stated in the code,
in the report, and in the rule that makes a whole uncovered day a gap.

### H8. The catalog still calls this service `future`

`roraSupportCatalog.analytics_insights` is `implementationStatus: future`,
`ownerInteraction: locked`, `isActive: () => false`. The service is real now.
Editing the catalog is a Support-surface change (Decision 2 excludes Support
from V2) and 5a §D7 deliberately left the module alone, so this phase did too —
but the control room and the create-time preview now describe a built service
as a future one. An owner decision, and a one-line one.

### H9. The three-state vocabulary has no "computed, empty" state for a claim

For a number, "computed and found nothing" is `ok: 0`. For a claim there is no
such member: `ok` would need a token that reads as a claim ("usual"),
`unavailable` means "could not be computed". This phase uses `not_applicable`
with a reason (`nothing_unusual`, `nothing_to_compare`, …), which renders
correctly through Phase 4's primitives and is a stretch of "does not exist for
this Verse". If a later phase adds a fourth member for claims, every withdrawn
statement row is where it goes.

### H10. There is no attach control

Attaching, pausing and detaching are `POST`s behind `verse.services.manage`;
the Insights section makes no write (asserted by the Phase 4 contract and the
5d suite), and an owner write needs Phase 0's confirmation and typed-result
discipline. So the block lists available services and says attachment is
through the services API. **Phase 6 (controls) should decide whether
attach/detach become commands** — until it does, an owner cannot attach either
real service from the panel.

### H11. Statements have no history

A statement is a `current` row; yesterday's is overwritten. "Why did it say
that last week" is answerable from the series rows and the rollup rows, not from
a log of what was said. A day-bucketed statement log is one declared key per
kind and is Phase 7/8's to want.

### H12. Every smoke in this program disables TLS verification

`ssl: { rejectUnauthorized: false }` — 5a §I10, 5b §J8, 5b.1 §I7, and now this
phase's smoke, which follows the repository idiom rather than becoming the one
script that connects differently. Recorded again, not changed: it is a
repository-wide operator decision.

### H13. Two kinds have different minimums, and a fixture showed it

Four weeks of writes is enough for a trend (four windows) and honestly not
enough for a level deviation (five). The test that expected
`nothing_to_compare` got `insufficient_history`, and the service was right.

### H14. What 5e / Phase 6 / Phase 7 / Phase 8 need

- **Deployment.** Nothing in Phases 0–5d reaches a user. `operationalTelemetry/`,
  `serviceOutlet/`, `moderationService/` and `interpretationService/` are
  untracked; `origin/main` is still `5b4b3a97`. The first statement about a real
  Verse is ≥ 35 covered days after deployment.
- **Phase 6.** Attach/pause/detach as confirmed commands (H10); the block is
  ready to show the result.
- **Phase 7.** A heartbeat (H7); the read/dependency health signals this phase
  declined to interpret; the catalog entry (H8).
- **Phase 8.** The freeze blind spot (H5) matters for in-panel result rendering.
- **Anyone adding a statement.** Declare the sentence, its token, its evidence
  keys and its `about`; the validator refuses a sentence on a gauge, an
  undeclared evidence key, a duplicate pair, and prose in a token.

### H15. What this brief failed to anticipate

**That the hard problems would be a stream and a string.** The brief is
organised around judgement — baselines, thresholds, the six distinctions — and
that half was tractable: the distinctions fall out of one rule about what a
usable window is, and the thresholds are named constants a reader can argue
with. What had no answer in the brief was structural: the tap serves history
once, so a service that compares windows must keep its own (H2); and the
database spells a timestamp differently from the service, which no in-memory
test could see (H4). Neither is about analytics. Both cost more than the
baselines did. And the thing the brief assumed existed — a panel that renders a
service's results — did not (H1).

---

## Exit test

> A Verse with enough history produces a small number of statements, each
> traceable to the rows that produced it; a Verse with insufficient history
> produces none and says why; and a Verse behaving normally produces none at all.

**Enough history** — one statement from five weeks, its every number recomputed
from the hourly rollup rows the real fold wrote, in the suite and on Verse 151.
**Insufficient history** — three days: none, `insufficient_history`, every row
withdrawn with the reason. **Normal** — nine identical weeks: none,
`nothing_unusual`, no sentence in the panel read, and the same in a browser. A
service that always had something to say would have said something about the
nine identical weeks. This one did not.

---

*No deploys, commits, pushes, or state-changing git commands. No migration. The
live smoke bound one Verse, wrote 364 rollup rows and 392 result rows through
the real model, and removed every one of them; every witness table holds
exactly the count it held before. Design Studio was not touched. The freeze was
not regenerated. The pre-existing dirty worktree was preserved.*
