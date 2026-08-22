---
doc_key: analytics_coordinates_report
title: Command Panel V2 — Phase 5c, Analytics Coordinates
date: 2026-08-20
status: complete
---

# Command Panel V2 — Phase 5c: Analytics Coordinates

Section A records measurements taken before anything was designed. Section B is
§4 of the brief in full — it was written and reported **at the gate, before any
code existed**, and is preserved unedited. Sections C–F record what was
authorized and what actually landed.

**The gate was answered on 2026-08-20 with all four recommendations accepted:**
proceed in full including the migration; `channel` only; the Channel Stats
render in scope; slices retained 400 days.

**Headline corrections to the brief, stated first because the first one changes
what §3 and §5 are about:**

1. **This is NOT the first migration on a non-empty table.** `verse_operational_events`
   holds **0 rows** and `verse_operational_rollups` holds **0 rows**, measured live
   on 2026-08-20. The whole Command Panel V2 backend is untracked and undeployed,
   so no production traffic has ever reached Phase 3's observer. §3's premise, and
   §5's "one thing every prior migration got for free that you will not", are both
   false — this migration is as free as the previous three, and it is the **last
   moment at which that is true** (§A1, §H1).
2. **A sliced counter does not multiply — it partitions.** A sliced *gauge* does
   multiply. That asymmetry, measured rather than reasoned, is the whole
   cardinality answer, and the brief's §3 ("every coordinate added to the rollup
   key multiplies its rows") is true of one of the two shapes only (§A3, §B1).
3. **60% of live chat messages have no channel.** 25 of 42 carry `room_id` with
   `channel_id IS NULL`. A channel slice that does not name that population makes
   the slices fail to sum to the Verse total (§A3, §B4).
4. **A `current` row for a coordinate has no retention mechanism.** Phase 3's
   prune deletes by `retain_until`, and `current` rows are CHECK-constrained to
   `retain_until IS NULL`. Phase 3 could rely on that because its current rows are
   bounded by a *declared vocabulary*; a coordinate's values are *live data*, and
   an archived channel would leave a stale current row forever (§B1, §F).

---

## A — Recon

### A1. The rollup table as it actually is

Read from the live catalog, not from the design.

**Primary key** — `(verse_id, recipe_instance_id, metric_key, bucket_kind, bucket_start)`.
Note what is *not* in it: `recipe_key`, `metric_family` and `metric_kind` are
columns but not key members, so they are functionally dependent on `metric_key`
and are not a coordinate of any kind.

**18 columns.** `verse_id bigint`, `recipe_key text`, `recipe_instance_id uuid`,
`metric_family text`, `metric_key text`, `metric_kind text`, `bucket_kind text`,
`bucket_start timestamptz`, `value_state text default 'ok'`, `reason text`,
`aggregate jsonb default '{}'`, `sample_count bigint default 0`,
`first_event_at`, `last_event_at`, `recomputed_at default now()`,
`retain_until`, `created_at`, `updated_at`.

**Ten CHECK constraints**, of which four bound this phase:

| Constraint | Definition |
|---|---|
| `metric_family` | `in ('entity','platform','moderation','activity','health','command')` |
| `metric_key_format` | `~ '^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)+$'` |
| `bucket_kind` | `in ('current','hour','day')` |
| `retention_shape` | `(bucket_kind='current' AND retain_until IS NULL) OR (bucket_kind<>'current' AND retain_until IS NOT NULL)` |

**Three indexes.** The PK; `scope_history_idx (verse_id, recipe_instance_id, bucket_kind, bucket_start desc)`;
and a partial `retention_idx (retain_until) where retain_until is not null`.

**Row count: 0. Allocated size: 65,536 B.** `verse_operational_events` is
likewise **0 rows / 122,880 B**. Growth rate is therefore **zero, and has been
since the tables were created on 2026-08-19.**

**Why it is zero, and why that is structural rather than incidental.**
`git status` reports `backend-logic/verseArch/operationalTelemetry/`,
`serviceOutlet/` and `moderationService/` as **untracked directories**, and
`origin/main` is at `5b4b3a97`, the same commit as local `HEAD`. The Phase 3
observer is not mounted in any deployed process. The only rows these tables have
ever held were written and deleted by 5b's live smoke, which restored every
witness count exactly (5b §I3). **They will stay at zero until the Command Panel
V2 work is committed and deployed.**

**How `pruneOperationalRetention` enforces retention today.** One function in
`operationalTelemetryModel.js`, two statements issued in parallel:

```js
db.from(OPERATIONAL_EVENTS_TABLE).delete().lt("created_at", now - 90d)
db.from(OPERATIONAL_ROLLUPS_TABLE).delete().not("retain_until","is",null).lt("retain_until", now)
```

It is called from `operationalTelemetryService.pruneNow()`, which is invoked
(a) by `maybePrune()` — at most one detached pass per process-day, triggered by a
successful emit or gauge refresh — and (b) by
`npm run cleanup:operationalTelemetry` → `scripts/pruneOperationalTelemetry.mjs`,
which also runs `pruneServiceResults` unconditionally afterwards (5b's wiring of
5a §I13). **There is no scheduler.** With no traffic there is no pass, and with
no pass there is no deletion — which is correct, because with no traffic there is
also nothing to delete.

**The consequence that matters for this phase: `retain_until IS NULL` on every
`current` row means the prune can never delete one.** Phase 3 could rely on that
because its current rows are bounded by a *declared* vocabulary — 15 or 16 metric
keys per Verse, fixed at catalog-compile time. A coordinate's value space is not
declared; it is whatever channels exist right now. See §B1 and §F.

### A2. What produces a rollup row, and when

Verified against `operationalTelemetryService.js`, not against the Phase 3 report.
There are exactly **two** producers and they behave differently, and the
difference is the phase's central design fact.

**Producer 1 — the event fold (`recomputeEventBucket`), for hourly counters.**
Confirmed write/read hybrid, exactly as Phase 3 described:

1. `emit()` validates and inserts the raw event.
2. `metricCoordinatesForEvent(event)` maps it to a metric — `activity.request` →
   `activity.requests`, `command.result` → `command.results`, any `health.*`
   family event → `health.<target_key>`. **It returns `null` for the `entity`
   and `content` families, so neither folds** (5b §J7 is correct).
3. `listOperationalEvents` reads **only the affected hour**, filtered by
   `(verse_id, recipe_instance_id, event_name[, target_type, target_key])`.
4. `foldOperationalEvents` counts outcomes, computes `unique_actors` from a `Set`
   of actor keys, and records last-success/last-failure and a
   `current_unavailable` flag from the latest row.
5. `upsertOperationalRollup` writes one deterministic `hour` row.

**A row exists only if the hour contains at least one matching event** — the fold
returns `{ ok: true, skipped: true }` on an empty read. Hourly rows are therefore
**activity-driven**, not clock-driven.

**Producer 2 — the gauge snapshot (`refreshCurrentMetrics`), for entity/platform/moderation gauges.**
`readCanonicalMetricSnapshots` reads the canonical source rows directly, then the
service batch-inserts one `entity.snapshot` **evidence event per metric** and
batch-upserts **two rollup rows per metric — one `current`, one `day`.**
A gauge row is written whether or not anything changed.

Its triggers, both confirmed in code:

- **On every authorized analytics read.** `read()` calls `refreshCurrentMetrics`
  unconditionally when `scope === "analytics"` (line 639).
- **After a successful mutation, with a five-second debounce.**
  `operationalTelemetryObserver.scheduleSnapshot` keys a `setTimeout(…, 5000)` by
  `${verseId}:${recipeInstanceId}` and ignores a second request while one is
  pending. The timer is `unref()`ed. The brief's description is accurate.

`recomputeOpenBuckets` additionally re-folds the *currently open* hour on every
read, seeding one synthetic event shape per declared health signal plus
`command.results` (diagnostics) or `activity.requests` (analytics) — but it
inherits the fold's empty-read skip, so it creates no row for a quiet hour.

**One further verified fact, load-bearing for §B5: no caller ever supplies a past
`created_at`.** `validateEvent` accepts `input.createdAt`, but the observer does
not pass one, `operationalCommandResultSchema` has no such field, and
`refreshCurrentMetrics` passes `created_at: at` (now). Every event therefore lands
in the current hour, so **a closed hour bucket cannot be rewritten by a late
event.** That is what makes a closed bucket immutable, which is what makes a
`rollups` class's cursor honest.

### A3. Cardinality, measured on live data (2026-08-20, read-only)

#### A3.1 The estate

| | Count |
|---|---|
| Verses | 64 |
| Recipe instances | 52 across 51 Verses (51 active, 1 archived) |
| Verses with more than one instance | **1** — Verse 208, `reader:archived` → `showcase_wall:active` |
| `rora_posts` | 2,923 |
| `verse_chat_rooms` | 94 across 59 Verses |
| `verse_chat_channels` | 125 across 16 Verses |
| `verse_chat_messages` | **42, all time** (13 in 30d, 7 in 7d; span 2026-01-16 → 2026-08-17) |
| `verse_channel_pins` | **0** |
| `verse_channel_access_requests` | **0** |

Instances by recipe: `reader` 18 (17 active + 1 archived), `channel_hub` 16,
`showcase_wall` 11, `open_hours` 4, `collection_atlas` 1, `discovery_loop` 1,
`hearth` 1.

#### A3.2 Channels per Verse — the distribution, not the average

All 125 channels are `status='active'`; there are no archived channels live.

| Statistic | Channels per Channel Hub Verse |
|---|---|
| Verses with channels | 16 |
| Min | **5** |
| Median (p50) | **7** |
| p90 | **10.5** |
| Max | **11** |
| Mean | 7.81 |
| Total | 125 |

Full distribution: 11, 11, 10, 9, 9, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 5.
**The distribution is tight — there is no long tail, and no Verse with tens or
hundreds of channels.** The worst case and the median differ by 1.6×, not by an
order of magnitude, which is the single most reassuring number in this recon.

#### A3.3 Rooms per Verse

| Statistic | Rooms per Verse |
|---|---|
| Verses with rooms | 59 |
| Min / median / p90 / max | 1 / **1** / 3 / **4** |
| Total | 94 |

**46 of 94 rooms have no channel at all.** Rooms exist for 59 Verses while
channels exist for 16, so `room` is a broader coordinate than `channel` and a much
cheaper one.

#### A3.4 The other recipes' candidate coordinates

| Recipe | Candidate | Measured |
|---|---|---|
| Reader | `topic` | 8 Verses have works; **max 4 works, max 4 distinct topics** per Verse |
| Showcase | `series` | 2 Verses have works; 1 work each; **0 distinct series** — no live Verse uses the field |
| Collection Atlas | `section` | 1 Verse, 1 entry, **1 section** |
| Discovery Loop | `tag` / `prompt` | 1 Verse, 1 media post; tags are member-authored and **unbounded** |
| Hearth | `prompt` | max **7** prompts (Verse 161) |
| Open Hours | `cadence` | max **1** cadence per Verse (4 Verses) |

#### A3.5 Metric keys today, per recipe

Derived from `diversityCatalog.cjs` through `operationalTelemetryVocabulary.js`
and `PLATFORM_METRIC_DEFINITIONS` — the real registries, not a fixture.

| Recipe | Countables | Health signals | Gauge keys (G) | Hourly keys (H) | Total metric keys |
|---|---:|---:|---:|---:|---:|
| `channel_hub` | 3 | 3 | 16 | 5 | 21 |
| `hearth` | 3 | 3 | 16 | 5 | 21 |
| `open_hours` | 3 | 3 | 16 | 5 | 21 |
| `discovery_loop` | 3 | 3 | 16 | 5 | 21 |
| `collection_atlas` | 3 | 3 | 16 | 5 | 21 |
| `reader` | 2 | 3 | 15 | 5 | 20 |
| `showcase_wall` | 2 | 3 | 15 | 5 | 20 |

G = countables + 13 platform/moderation definitions (all `current` + `day`).
H = 3 health signals + `command.results` + `activity.requests` (all `hour`).

#### A3.6 The multiplication, stated explicitly

**Today, per Verse, at full retention** — a ceiling, since every term is
activity-gated:

```
current   G                        = 16
day       G × 1,095                = 17,520
hour      H × 24 × 400 = 5 × 9,600 = 48,000
                                     ───────
                            TOTAL    65,536 rows per Channel Hub Verse
```

**A gauge sliced by N channels multiplies. A counter sliced by N channels does not.**

- A **gauge** is snapshotted for every coordinate value on every snapshot, whether
  or not anything happened in it. Its row count is `(1 + N) × days`, independent
  of activity.
- A **counter** row exists only for a bucket that contains an event. Slicing
  *partitions* the events that already produced rows: the sliced row count for an
  hour equals the number of *distinct coordinates with traffic in that hour*.

Measured, on all live chat traffic:

| | Rows |
|---|---:|
| `(verse, hour)` pairs with chat traffic — what the **unsliced** counter costs | **15** |
| `(verse, channel, hour)` pairs with chat traffic — what the **channel-sliced** counter costs | **14** |
| Channels with traffic in one hour: worst / mean | **3 / 1.40** |
| Channels that have never carried a message | **115 of 125 (92%)** |

The sliced counter costs *fewer* rows than the unsliced one, because one message
in the whole history has neither a room nor a channel and one is room-only.
Even at the worst observed fanout the multiplier is **3**, and at the mean it is
**1.4**. The general bound is exact and worth writing down:

> **A sliced counter's total row count is bounded by the number of events, and
> can never exceed `min(N × buckets, event count)`. A sliced gauge's is bounded
> by `N × days` and is completely independent of the event count.**

For the channel coordinate specifically, with 92% of channels permanently silent,
the gauge slice writes a row per snapshot for 115 channels that will never
contribute a number other than zero.

#### A3.7 Day-row growth, measured

`day` rows are written on any day with a panel read or a successful mutation. As
a proxy for "days on which a Verse did something", across posts and chat:

| | Value |
|---|---|
| Distinct `(verse, day)` pairs with write activity, all time | **197** across 22 Verses |
| Busiest Verse | `aesthetics` (a predefined Verse, not a self-Verse) — 144 active days |
| Busiest self-Verse | 151 — **3 active days**; next 209 — 2; the rest 1 |
| Span | 2025-12-07 → 2026-08-20 |

**No self-Verse in production has been active on more than three days.** The
`G × 1,095` ceiling is an upper bound roughly three orders of magnitude above
observed behaviour, and it is the term a coordinate multiplies.

### A4. What Phase 4 removed, and what a coordinate restores

From Phase 3 §F3 and Phase 4 §H, item by item.

| Removed value | Would a coordinate bring it back? | Which | Worth it? |
|---|---|---|---|
| **Channel-specific messages** | **Yes** | `channel` on `entity.messages.count` (gauge, `current`) | **Yes.** It is the phase's motivating case and the surface already exists — `actionSheetBlock.jsx:2028`, `data-role="channel-stats-not-shipped"`. |
| **Channel-specific senders** | **Yes, per hour only** | `channel` on `health.message-writes` → `unique_actors` | **Yes, with the same caveat that already applies.** Hourly unique actors are exact per hour and must not be summed. Slicing does not change that; it makes the existing per-hour value finer. |
| **Channel-specific pins** | **Yes** | `channel` on `platform.pins.total` (gauge, `current`) | **Marginal.** `verse_channel_pins` holds **0 rows** live. Cheap to add (it is one more declared dimension on one more metric) and it completes the Channel Stats sheet, so it ships with the others rather than leaving one of three panels empty. |
| **Reports created / resolved in a window** | **No** | — | A coordinate is the wrong instrument. This needs a *transition emitter*, which is Phase 7's or a moderation-plane task. Unchanged. |
| **Active senders as one window total** | **No** | — | Summing hourly distinct actors double-counts regardless of coordinate. A coordinate makes the per-hour value finer, never summable. |
| **Recipe-stamped message total** | **No** | — | Still redundant with the canonical Channel Hub coordinate, and legacy rows are still not reliably instance-stamped. |
| **Hearth / Open Hours live composites** | **No** | — | These are states and distinct-responder totals, not counts at a finer grain. A coordinate cannot manufacture a definition that does not exist. |
| **Setup / manifest / group counts** | **No** | — | Structural configuration facts with no rollup coordinate of any grain. |
| Hydrated-array counts, `/analytics/summary`, uptime | **No** | — | Unchanged. |

**Score: three of the twelve removals are restorable, all three by one coordinate,
and all three on the same surface.**

### A5. Whether every metric wants every coordinate

Determined per metric, against its canonical source.

| Metric | Channel coordinate? | Why |
|---|---|---|
| `entity.messages.count` | **Yes** | `verse_chat_messages.channel_id` exists; the count partitions exactly. |
| `platform.pins.total` | **Yes** | `verse_channel_pins.channel_id` exists (verified in the catalog). |
| `platform.access_requests.total` / `.pending` | **Yes** | `verse_channel_access_requests.channel_id` exists. |
| `health.message-writes` | **Yes** | A message write lands in exactly one channel. |
| `entity.channels.count` | **No** | Per channel it is the constant 1. |
| `entity.rooms.count` | **No** | A room is a channel's parent, not its property. |
| `health.channel-reads` | **No** | A degraded read is a property of the service, not of the channel that was being read. A `channel-reads` failure per channel would attribute one outage to whichever channel the user happened to open. |
| `health.realtime-dependencies` | **No** | A dependency is Verse-wide by construction. |
| `activity.requests` | **No** | It counts requests and unique actors per hour. Slicing it by channel is the closest this design ever gets to slicing by person, and §0.3 forbids that direction. |
| `command.results` | **No** | A command result is a panel fact, not a channel fact. |
| `platform.members.active`, `platform.posts.*`, `platform.rooms.active`, `platform.activity.last_at`, all `moderation.reports.*` | **No** | Verse-scoped by definition. A per-channel `platform.members.active` is not a smaller truth — it is the same number written N times. |

**Five of twenty-one metric keys have a natural channel coordinate.** The
brief's guess in §2.5 is confirmed exactly: a `health.read` degradation by channel
is not a channel property.

### A6. What already carries a channel

**Nothing does, and nothing can derive one.**

- `verse_operational_events.target_type` is a closed CHECK —
  `verse | countable_entity | health_signal | command | platform_metric`. There
  is no channel-shaped member and adding one is a reviewed migration.
- `target_key` is already load-bearing and validated: for `health_signal` it must
  satisfy `isDeclaredHealthSignal(recipeKey, targetKey, kind)`; for
  `countable_entity` it must satisfy `isDeclaredCountableEntity`. Encoding a
  channel into it would either break those invariants or silently disable them —
  the exact reason 5b refused `countable_entity` for content (5b §C1).
- The `metadata` allowlist is `reason, method, status, metric_key, metric_family,
  metric_kind, label, state` plus 5b's five content keys. **No channel, no room,
  no target id.**
- Live evidence: `select event_family, target_type, target_key … group by` returns
  **zero rows**, because the table is empty. The vocabulary is what the code
  would write, and the code writes no channel.

**Can the observer derive one?** `operationalTelemetryObserver` sees `req` and
`res.statusCode`. Its `common` metadata is `{ method, status }` only. The Channel
Hub send route is `POST …/channel-hub/messages/send`; the channel is **in the
request body as `channelKey` and is resolved server-side** to `resolvedChannelId`,
and the handler returns a `routing` object with `requestedChannelKey`,
`resolvedChannelKey`, `source` and `reason` — **the requested channel and the
landed channel can differ.**

> **Reading the channel from the request in the observer would attribute a message
> to the channel the client asked for rather than the channel it landed in.**
> This is the same defect 5b found one layer up ("a response observer never sees
> the row that was written"), and it means **emitters must change** — the recon's
> §2.6 question is answered *no*.

The good news is that the canonical writer already holds the answer:
`verseService.js:9866` calls `observeContentChange` with `resolvedChannelId` in
scope. The fix is a coordinate the *route* stamps after resolution, not a
coordinate the observer guesses (§D).

---

## B — The gate

### B1. Candidate coordinates, each with measured cardinality

Projections below use a median Channel Hub Verse (**7 channels**) and, where it
differs, the worst live Verse (**11 channels**). "Ceiling" means full retention
with activity in every bucket; "shaped" applies the measured fanout of 1.40.

#### Candidate 1 — `channel` — **ACCEPT**

| | |
|---|---|
| **What it slices** | Which channel of a Channel Hub Verse an item belongs to |
| **Metrics** | `entity.messages.count`, `platform.pins.total`, `platform.access_requests.total`, `platform.access_requests.pending` (gauges); `health.message-writes` (hourly counter) |
| **Measured cardinality** | 5 / 7 / 10.5 / 11 (min/median/p90/max); tight, no tail; 92% of values permanently silent |
| **Gauge multiplication** | 4 gauge keys × 7 values = **+28 `current` rows**, +28 per observed `day` |
| **Counter multiplication** | measured **14 rows where the unsliced counter costs 15**; worst observed fanout ×3, mean ×1.40; hard-bounded by the event count |
| **Retention consequence** | `day` slices at 1,095 days would be the largest term in the design (§B1.6). Recommended: **slices retain 400 days at `day` grain.** And a `current` slice has **no** retention path at all today — see below. |
| **Verdict** | **Accept.** It restores three of Phase 4's twelve removals, on one existing surface, and its distribution is the best case a coordinate can have. |

**The `current`-row retention problem, which is new and is not in the brief.**
`verse_operational_rollups_retention_shape` forces `retain_until IS NULL` on every
`current` row, and `pruneOperationalRetention` deletes only where `retain_until <
now`. Phase 3 was safe because its `current` rows are bounded by a declared
vocabulary of 15–16 keys. A coordinate's values are live data: **archive a
channel and its `current` row survives forever, reading as a live channel with a
stale count.** The fix is not a retention pass — it is that the gauge snapshot
must write a *set*, deleting coordinate rows for values that no longer exist in
the same pass (§F). This is cheap now and impossible to retrofit quietly later.

#### Candidate 2 — `room` — **REJECT, with numbers**

| | |
|---|---|
| **What it slices** | Which room an item belongs to |
| **Measured cardinality** | 1 / 1 / 3 / 4 across **59 Verses** — cheaper than `channel` and broader |
| **Multiplication** | 4 gauge keys × 1 (median) = +4 `current` rows. Trivial. |
| **Verdict** | **Reject for this phase.** Not on cost — it is the cheapest candidate measured. Reject because **nothing asks for it**: Phase 4 removed *channel* stats, the Switchboard UI is channel-first, and no panel surface, command row or 5d question names a room. Shipping a coordinate no surface renders is the declared-but-unsupplied defect Phase 2 made a build failure. It becomes a one-line catalog addition the day a surface wants it. |

**But it exposes a real hole in Candidate 1**, and it is §H3: **25 of 42 live
messages (60%) have `room_id` and `channel_id IS NULL`**, and 46 of 94 rooms have
no channel. A channel slice therefore partitions a *minority* of live messages.
See §B4 for how the design names that population instead of hiding it.

#### Candidate 3 — `topic` (Reader) — **DEFER**

Max 4 works and 4 topics per Verse; 8 Verses. Would slice `entity.works.count`
(gauge) and `health.publication-writes` (counter). Cost: +4 `current` rows.
**Defer**: the mechanism this phase ships is data-declared, so adding it later is
one catalog entry and one source-reader branch, with no migration. Declaring it
now would widen the phase's blast radius across a second recipe's metric sources
for a Verse with four works.

#### Candidate 4 — `series` (Showcase) — **REJECT**

**Zero live Verses use the field.** Two Showcase Verses have one work each and
neither sets `series`. A coordinate whose value space is empty on every live Verse
would ship as a column of sentinels. Reject on measurement.

#### Candidate 5 — `section` (Collection Atlas) — **DEFER**

One Verse, one entry, one section. Same disposition as `topic`, same one-line
cost later.

#### Candidate 6 — `tag` (Discovery Loop) — **REJECT**

Tags are **member-authored and unbounded** — `interestTags`, `moodTags` and
`tags` arrays, with no CHECK, no vocabulary and no cap. It is the only candidate
whose value space an adversary controls, and a gauge sliced by it multiplies by
*whatever a member typed*. This is the one candidate where the brief's §3 fear is
fully justified. Reject, and note that any future unbounded dimension needs a
declared cap before it can be admitted (§H6).

#### Candidate 7 — `prompt` (Hearth) / `cadence` (Open Hours) — **REJECT**

Max 7 prompts, max 1 cadence. A prompt is already a *countable* — Hearth declares
`entity.prompts.count` — so slicing by prompt would count the same rows the
countable counts, at a grain where each slice is 1. Reject on redundancy.

#### B1.6 The projected totals, side by side

Per median Channel Hub Verse (7 channels), rows at full retention:

| | Today | **Per-metric `channel`** (recommended) | Uniform `channel` (§B2) |
|---|---:|---:|---:|
| `current` | 16 | **44** | 128 |
| `day` (ceiling) | 17,520 | **28,720** | 62,320 |
| `hour` (ceiling) | 48,000 | **115,200** | 384,000 |
| `hour` (shaped, ×1.40) | 48,000 | **61,440** | 105,600 |
| **Total (ceiling)** | **65,536** | **143,964** | **446,448** |
| **Total (shaped)** | **65,536** | **90,204** | **168,048** |
| Multiplier vs today | — | **×2.2 ceiling, ×1.4 shaped** | **×6.8 ceiling, ×2.6 shaped** |

`day` for the recommendation = `16 × 1,095` unsliced + `28 × 400` sliced.
`hour` ceiling for the recommendation = `5 × 9,600` unsliced + `7 × 9,600` for the
one sliced counter; the **shaped** figure applies the measured 1.40 fanout, and
the hard bound is the event count itself.

Across the estate, at the ceiling, with every one of the 16 Channel Hub Verses at
the *worst* observed 11 channels: **2.6M rows over three years.** Shaped by the
measured activity of self-Verses — none of which has been active on more than
three days — the realistic figure is four orders of magnitude smaller. Both
numbers belong on the page; the design is sized for the first and will experience
the second.

### B2. Uniform or per-metric

**Per-metric. Each metric declares its own dimension, or declares none.**

The argument is not primarily cost, though the cost is 3.1× (§B1.6). It is that
**uniform coordinates make most rows false in a specific way**: a per-channel
`platform.members.active` is not a coarser or finer measurement — it is a copy of
the Verse-wide number, stored N times, with a key that claims it varies by channel.
An owner who saw seven identical member counts, one per channel, would be right to
conclude the panel was broken. A `moderation.reports.open` per channel is worse:
the number is *not* stored per channel anywhere, so the row would have to be
either a copy or a zero, and a zero there is exactly the absence-rendered-as-a-
number defect Phase 0 repaired at the analytics service and Phase 4 spent a phase
enforcing.

Uniform has one genuine advantage and it should be stated: **a uniform schema
needs no declaration**, so a metric can never be *forgotten*. Per-metric can be
got wrong by omission — a new metric that should slice and does not. That is
mitigated the way Phase 2 and Phase 3 mitigate it already: the dimension is
declared in `diversityCatalog.cjs` beside `countableEntities` and `healthSignals`,
and a declared dimension with no source is `unavailable`, never silently omitted
— `readCanonicalMetricSnapshots` already contains that guard for countables
(lines 409–417) and it extends unchanged.

**And per-metric is what keeps this from becoming a Channel Hub branch (§6).**
The mechanism knows `dimensionKey`, `coordinateKind` and `coordinateKey`; only the
catalog knows the word "channel". The panel, the compiler and the telemetry
service never name it, and the isolation grep that already guards recipe keys and
service keys guards it for free.

### B3. How a coordinate is expressed

**Two columns on `verse_operational_rollups`, both in the primary key:**

```
coordinate_kind text not null default 'verse'
coordinate_key  text not null default 'all'

primary key (verse_id, recipe_instance_id, metric_key,
             bucket_kind, bucket_start, coordinate_kind, coordinate_key)
```

with `CHECK (coordinate_kind ~ '^[a-z][a-z0-9_]{0,31}$')`,
`CHECK (length(coordinate_key) between 1 and 80)`,
`CHECK (coordinate_key ~ '^[a-z0-9][a-z0-9_.:-]{0,79}$')`, and a coherence CHECK
`(coordinate_kind = 'verse') = (coordinate_key = 'all')` so the unsliced sentinel
cannot be half-written.

**And, for the event half, no DDL at all: two allowlisted `metadata` keys.**
`coordinate_kind` and `coordinate_key` join the eight Phase 3 keys and 5b's five
in `safeMetadata`'s allowlist. The fold reads the hour it already reads and groups
in JS, so the coordinate never needs to be a filter, an index or a column.

**This is the single most consequential simplification in the design: the
migration touches ONE table.** `verse_operational_events` is not altered, so
5a §I13's standing warning — "if 5c changes that table's shape,
`serviceOutletModel.listOutletEvents` and `serviceOutletProducers` are the two
files that must be re-read" — is discharged trivially rather than carefully.

**What was considered and rejected:**

| Option | Rejected because |
|---|---|
| **One packed column** `coordinate text default 'verse:all'` | A reader would have to split on `:` to render a label. Phase 4's rule is that the renderer never derives the value it renders; a decoder in the read path is that rule broken with an extra step. |
| **`jsonb coordinate`** | Phase 3's own report names `aggregate jsonb` "the compatibility seam that is hardest to convert later". This would be a *second* one on the same table, and a jsonb member of a primary key needs an expression index and makes the PostgREST `onConflict` inference target fragile — the exact mechanism the upsert depends on. |
| **Fold the coordinate into `metric_key`** (`entity.messages.count.channel-35`) | It passes the existing format CHECK, and that is the trap. It **destroys the enumeration that the three-state rule depends on**: `expectedMetrics()` enumerates what *should* exist so a missing row can be `unavailable`/`not_computed` rather than absent, and `resolveEntityValue` matches `entity.<key>.count` exactly. With the coordinate in the key, a Verse with 11 channels has 11 keys where the vocabulary declares one, and the service can no longer tell "this metric was not computed" from "this coordinate does not exist". It also unbounds a column whose format CHECK exists to keep it bounded. |
| **Columns on `verse_operational_events` too** | Correct but unnecessary: the only consumer is the fold, which already reads the whole hour and can group in memory. Two columns plus an index on a table the outlet reads, to serve a grouping that costs nothing in JS, is a migration bought for no benefit. Named here so the choice is visible rather than defaulted. |

### B4. What backfill means

**There is nothing to back-fill: the table holds zero rows, measured immediately
before this design was written.** The question the brief asks — "what do existing
rows mean under the new scheme" — has **no instances**. What remains is the
*default*, which is the same decision one step earlier, and it is free exactly
once.

**Decided: a sentinel pair, `('verse', 'all')`, never a null.**

1. **A null is not available.** The pair is in the primary key, and a nullable
   member of a unique key does not behave under upsert — the reason Phase 3 chose
   the UTC-epoch sentinel for `bucket_start` on `current` rows rather than a
   nullable column. Same problem, same answer, and the precedent is in this
   table already.
2. **"No coordinate" and "all channels" are the same row, and must be.** The
   Verse-wide total *is* the aggregate over the dimension. Storing a separate
   `('channel','all')` row would be a second copy of the same number that can
   disagree with it, and reconciling two totals is a support ticket nobody can
   answer.
3. **`DEFAULT 'verse'/'all'` makes the migration a no-op for every existing
   writer.** Both upsert call sites in `operationalTelemetryModel` write rows with
   no coordinate and continue to mean exactly what they meant.

**And one reserved value that the brief did not anticipate, because §A3.3 found
the population it names: `('channel', 'none')`.**

60% of live chat messages carry no channel. If the sliced rows only cover
channel-assigned messages, then Σ(slices) ≠ the Verse total and the panel shows an
arithmetic hole. `('channel','none')` names that population explicitly — "in this
Verse, not in any channel" — so the slices sum. It is distinct from
`('verse','all')`, which is the whole Verse including it.

`none` is reserved: a dimension's source reader must never emit it as a natural
value, asserted in the contract suite. Channel ids are numeric, so there is no
collision today, and the assertion is what makes that still true for the next
dimension.

**This is the decision that is free now and irreversible once 5d computes over
it**, and it is irreversible in a specific way worth naming: once a 5d baseline
has been computed over rows in which "no channel" is invisible, restoring the
missing population later moves every historical baseline it produced.

### B5. Whether the `rollups` class needs a coordinate

**Ship the class. It needs no coordinate *decision* — it serves whatever the row
carries — but it has a harder problem of its own that the brief does not mention,
and the problem has a clean answer.**

**The problem: `verse_operational_rollups` is upsert-in-place with no monotonic
key.** The outlet's producer contract is `listOutletEvents`, which reads
`event_seq > cursorSeq` over an append-only log. A rollup row has no `id`, no
`event_seq`, and a `recomputed_at` that changes every time its bucket is re-folded.
This is exactly the hazard 5a §G3 raised for `rora_posts` — "there is no monotonic
key that orders *changed* the way `created_at` orders *appeared*" — and it is this
class's first design decision, not an implementation detail.

**The answer: serve only closed buckets.**

- A `current` row is never final, so it is **never served**.
- An `hour` row is final once its hour has passed, and a `day` row once its day
  has passed — because **no code path supplies a past `created_at`** (§A2), so a
  late event cannot reopen a closed bucket. This was verified, not assumed.
- The ordering key is `(bucket_start, metric_key, coordinate_kind, coordinate_key)`,
  a **total order over immutable rows**, existing in the table today with no
  migration.
- The horizon is `bucket_start + bucket_width + safetyLag`, which is the same
  discipline as the event classes' safety horizon, expressed in the unit this
  producer actually has.

The class in full:

| Property | Value | Why |
|---|---|---|
| Key | `rollups` | 5a §G4's name |
| Producer | `verse_operational_rollups`, closed `hour` and `day` buckets | no DDL |
| `replayWindowMs` | **400 days** | A class may never promise more than its producer retains, and it serves both grains; 400 (hour) is the shorter. Day rows live 1,095 days and are still served — the class simply does not promise to replay a cursor older than 400. |
| `carriesActorIdentity` | **false** | A rollup is an aggregate. `unique_actors` is a *count*, never an identity. This is closer to `operations` than to `activity`, exactly as the brief says. |
| `defaultMaxBatch` | 500 | Per-item work is negligible — a consumer reads a number. Matches `operations`/`activity`, not `content`'s 100. |
| `defaultMinPullIntervalMs` | 10,000 | Unchanged from every shipped class. |
| Registration cost | **a descriptor, a producer mapping, one vocabulary entry** | 5a's claim that a class is a registration, tested a second time. |

**Two honest disclosures this class forces, both new:**

1. **It leaks more recipe shape than the event classes do.** 5a §G2 asserts "no
   served item, in any class, carries recipe identity — the producer does not even
   SELECT `recipe_key`". A rollup's `metric_key` is `entity.cadences.count`, and a
   consumer that sees that key can *infer* it is drawing from an Open Hours Verse.
   The producer will still not SELECT `recipe_key` or `recipe_instance_id` as data,
   and no panel or compiler code will branch — but "structural rather than
   cooperative" weakens to "not handed the identity, can infer the family". It is
   named here rather than discovered by whoever reads the assertion next.
2. **Two recipe generations can collide in one bucket.** Verse 208 has two
   instances (`reader:archived` → `showcase_wall:active`). A `day` bucket spanning
   a migration holds two rows with the same `metric_key` and `bucket_start` from
   different instances — and `platform.members.active` exists in both. A consumer
   summing them double-counts a gauge. The served item therefore carries
   **`scopeRef`**, the first 12 hex of `sha256(recipe_instance_id)`: stable,
   opaque, non-reversible, distinguishing, and carrying no recipe identity. It
   requires the producer to SELECT `recipe_instance_id` and immediately discard
   it, which is a deliberate, stated deviation from 5a's phrasing with a reason.

**What the class does *not* do:** it does not change `projectOutletEvent`, and the
`operations` / `activity` / `content` classes' served shape is untouched. The
event-side coordinate lives in metadata for the fold's benefit only, and is not
surfaced through the event classes. Blast radius on 5a and 5b: **none**.

---

## C — Migration

**Artifact:** `backend-logic/scripts/sql/2026-08-20_command_panel_analytics_coordinates.sql`
**SHA-256:** `f23b1c39154eaa1153063b6e1f7f2c855d3b37251f0c6309c61bb175c99c5fec`
**Driver:** `scripts/applyAnalyticsCoordinates.mjs preflight | apply | verify`
**Tables touched: one.** `verse_operational_rollups`. `verse_operational_events`
is not altered.

### C1. Design, written before application

One transaction, on a table measured at zero rows immediately beforehand:

1. `coordinate_kind text NOT NULL DEFAULT 'verse'`
2. `coordinate_key text NOT NULL DEFAULT 'all'`
3. Three CHECK constraints — a format check on each, and a coherence check
   `(coordinate_kind = 'verse') = (coordinate_key = 'all')`.
4. The primary key extended to
   `(verse_id, recipe_instance_id, metric_key, bucket_kind, bucket_start, coordinate_kind, coordinate_key)`,
   guarded by a `DO` block that recreates it only when the current definition
   lacks the coordinate columns.
5. One partial index, `verse_operational_rollups_class_cursor_idx
   (verse_id, bucket_start, metric_key) WHERE bucket_kind <> 'current'`.
6. `notify pgrst, 'reload schema'`.

### C2. Interrogation, before applying

- **Expensive to change once rows exist:** the primary key. Step 4 drops and
  recreates it; on a populated table that rewrites the index and revalidates. On
  zero rows it is a metadata operation, and this was the last moment that is true.
- **`text` with a format CHECK rather than an enum**, for the reason 5a chose it
  for `service_key`: an enum would make declaring the second dimension a
  migration, which is the defect this design exists to avoid.
- **NOT NULL a legitimate case cannot satisfy?** Checked deliberately, because
  that is what made the Discovery Loop tables unusable for operational events.
  Both columns are NOT NULL **with defaults**, so no caller can fail them, and
  the one case that could have needed a null — "this item has no value in this
  dimension" — is `('channel','none')`, an explicit value.
- **The reserved token is enforced in BOTH directions.** The coherence CHECK
  refuses `('channel','all')` as well as `('verse','35')`, which is what makes
  `all` un-claimable by a dimension rather than merely un-emitted by convention.
- **The index has a named consumer.** The `rollups` class producer reads closed
  buckets for a Verse **without a recipe instance** — a service cannot supply one
  — and Phase 3's `scope_history_idx` puts two columns the producer cannot
  constrain between `verse_id` and the column it seeks on. No coordinate index
  was added: the panel read already fetches every row for a (verse, instance) and
  filters in JS, so nothing would use one.

### C3. Applied and read back

**Preflight, before anything ran:**

```
✓ verse_operational_rollups.coordinate_kind absent
✓ verse_operational_rollups.coordinate_key absent
primary key now: PRIMARY KEY (verse_id, recipe_instance_id, metric_key, bucket_kind, bucket_start)
✓ the primary key does NOT yet carry a coordinate
✓ verse_operational_events is NOT being altered by this artifact
✓ verse_operational_rollups is empty, so the PK change is a metadata operation — 0 rows
✓ verse_operational_events is empty — 0 rows
```

**Applied, then applied a second time.** Both runs succeeded, and **all thirteen
witness tables are unchanged**: `verse_operational_events` 0→0,
`verse_operational_rollups` 0→0, `verse_service_bindings|taps|results` 0→0,
`verse_moderation_reports|actions` 0→0, `verse_audit_events` 80→80,
`self_verse_signal_events` 13→13, `self_verse_target_signal_stats` 2→2,
`self_verse_interest_profiles` 1→1, `verse_recipe_instances` 52→52,
`verse_owner_audit_events` 463→463.

**Catalog read-back, from the database rather than from the design** — 43 checks,
all passing. Highlights:

| Check | Result |
|---|---|
| Both columns `text`, NOT NULL, defaulting to `'verse'` / `'all'` | ✓ |
| Primary key carries both coordinate columns **and** Phase 3's original five | ✓ |
| Coherence CHECK present in both directions | ✓ |
| Phase 3's ten CHECK constraints intact | ✓ (all ten) |
| Phase 3's two rollup indexes intact | ✓ |
| The class-cursor index exists and is partial | ✓ |
| `verse_operational_events` gained no coordinate column | ✓ |
| `verse_operational_events` primary key and all five indexes unchanged | ✓ |
| RLS enabled, **zero** policies, exactly SELECT/INSERT/UPDATE/DELETE for `service_role` | ✓ |
| `anon` / `authenticated` hold nothing | ✓ |

**The live shape smoke, inside a rolled-back transaction:**

```
✓ a row written with NO coordinate lands as the unsliced sentinel — {"verse","all"}
✓ an unsliced row and its slices COEXIST at the same metric and bucket — 3 rows
✓ …including the reserved 'none' population, so slices can sum to the whole
✓ a dimension cannot claim the reserved 'all' token          — 23514
✓ the unsliced sentinel cannot be half-written               — 23514
✓ a malformed dimension name is refused by format            — 23514
✓ a malformed coordinate value is refused by format          — 23514
✓ an upsert on the OLD conflict target no longer identifies a row uniquely
✓ the smoke left nothing behind — 0 rows
```

### C4. Design versus landed

**Identical for the artifact. One defect was found in the DRIVER, and it is worth
recording because it is a trap that reports the wrong thing.**

The first `verify` run reported two ✗ against the refusal probes. The schema was
correct; the driver was not. A CHECK violation aborts the enclosing transaction,
so after the first genuine refusal every later probe returned `25P02`
(*in_failed_sql_transaction*) rather than `23514` — **a test that says the
database is broken when what is broken is the test.** Each probe now runs inside
its own savepoint, and the same fix was applied preventively to the pg proof,
where it would have produced the identical false failure.

That is the shape of defect this program keeps finding at the boundary rather
than in the design, and it is why "run the verify, read every line" is not
ceremony.

### C5. Backfill, and the non-empty-table costs

**No backfill, and none was possible to get wrong: zero rows before, zero rows
after**, measured in preflight, in apply and again in verify.

§5 asks what the non-empty-table costs were and what would have been different
had this been done earlier. **The honest answer inverts the question** (§H1): the
table is empty because the substrate is undeployed, so there were no costs, and
the phase is not late but early. What would be different *later* is concrete —
after deployment, step 4 rewrites a table whose ceiling is 65,536 rows per Verse,
and §B4's `('channel','none')` decision would move every baseline 5d had already
computed.

---

## D — Producers

### D1. The declaration

`metricDimensions` sits in `commandPanelCapabilities` in `diversityCatalog.cjs`,
beside `countableEntities` and `healthSignals`:

```js
metricDimensions: [
  { key: 'channel', label: 'Channel', appliesTo: [
      'entity.messages.count', 'health.message-writes',
      'platform.access_requests.pending', 'platform.access_requests.total',
      'platform.pins.total' ] },
]
```

Six recipes declare none. `isDeclaredDimension`, `dimensionForMetric`,
`dimensionForHealthSignal` and `isDeclaredCoordinate` join
`isDeclaredCountableEntity` and `isDeclaredHealthSignal` in
`operationalTelemetryVocabulary.js`, and the vocabulary builder **throws at
import** on a malformed key, the reserved kind `verse`, a duplicate, an empty
`appliesTo`, or a metric claiming two dimensions.

**Registering it was refused first, and that was the guard working.**
`commandPanelContract.cjs::buildCommandPanelCapabilities` rejects any structured
key it does not know — *"must be a boolean or a supported structured field"* —
which is Phase 2's declared-but-unsupplied build failure. `metricDimensions` is
now a registered structured field with its own normalizer, which re-validates
independently in the compiler's own vocabulary: reserved key refused, duplicates
refused, and **one metric may declare at most one dimension** (two would make a
row's identity ambiguous, and the primary key holds one pair, not a set).

### D2. The gauge producer

`readCanonicalMetricSnapshots` computes `slicedMetricKeys` from the recipe's
declaration and passes it down; **a recipe that declares nothing performs no
extra read at all.** For a declared metric the source partitions the same
canonical rows its Verse-wide total counts, so the two can never disagree.

- **Messages by channel: one exact count per channel, not one read of every
  message row.** The measured worst case is 11 channels, so this is at most 11
  bounded HEAD requests; reading every message row to group in JS would grow with
  the Verse's whole history and hit `MAX_SOURCE_ROWS` on a busy Verse, turning a
  gauge that works into an `unavailable`. `none` is **derived exactly** as the
  total minus the sum of the parts.
- **Pins and access requests** are grouped from rows already read.
- **A channel that exists but is empty reports `ok: 0`**, seeded from the channel
  list, because the absence of a row means something else.
- **Slices attach only to a metric whose own value is `ok`.** A breakdown of a
  number that could not be read is not a smaller truth.
- **A failed slice read leaves the Verse-wide value exactly as it was.** Losing
  the grain is the right failure direction; downgrading a total that *was* read
  successfully would be a lie in the other direction.

**Sliced gauges carry no per-slice evidence event, and the reason is a number.**
A snapshot fires on every analytics read and five seconds after every successful
mutation. Four sliced metrics across seven channels would be 28 extra events per
snapshot — ~280/day/Verse at ten panel reads, 25,200 over the 90-day event
retention — which would make evidence for rows that are *never folded* the
dominant term in the event table. The unsliced `entity.snapshot` event remains
the evidence that the metric was read.

**The source and the declaration must agree.** A source reports the dimension it
grouped by (`sliceDimension`); a disagreement with the catalog is logged and the
slices are **not written**, because storing real numbers under a coordinate they
are not a breakdown of is worse than storing none.

### D3. The counter producer

`recomputeEventBucket` reads the affected hour **exactly as before** — same
filter, same index, one query — and groups it in memory, writing the unsliced row
plus one row per observed coordinate in a single batch. **No new query, no new
index.** Every event is placed: one carrying no coordinate, or one from another
dimension, lands in `none`, which is what makes the slices sum.

### D4. The emitter, and the trap it exists to avoid

§A6 established that the observer **cannot** derive the channel honestly, because
the Channel Hub handler returns `requestedChannelKey` and `resolvedChannelKey` as
separate fields precisely because they can differ. So the coordinate is stamped
by the route after resolution:

```js
stampOperationalCoordinate(req, { coordinateKind: "channel", coordinateKey: String(resolvedChannelId) })
```

The observer reads `req.operationalCoordinate`, validates it against the **active
recipe's declared dimensions**, and drops it silently if undeclared. The observer
stays the single choke point and stays recipe-neutral; only the Channel Hub send
route knows the word "channel", and it may, because a recipe's own route is
allowed to name its own recipe. A contract assertion pins that the stamp names
`resolvedChannelId` and never the requested key, and that the observer contains
no `req.body…channel` read at all.

### D5. Discipline

Unchanged from Phase 3: emission is best-effort, the stamp is a plain property
assignment inside a `try` that cannot throw, and an unstamped request emits
exactly what it emitted before this phase.

**One rule is new, and it is deliberately the opposite of Phase 3's other gates.**
Every other undeclared thing fails the whole event closed. An undeclared
*coordinate* **degrades to the whole-Verse row** instead: it is a finer grain of
an observation that is already correct, and rejecting the event would lose the
Verse-wide truth — which is what the panel renders today — over a slicing detail.
**A wrong slice is worse than a missing one**, so this fails toward the whole.

### D6. The render

Phase 4 left a promissory note at `actionSheetBlock.jsx`:
*"Channel-specific messages, senders, and pins are not available in the canonical
telemetry coordinate. No Verse-wide value is substituted."* This phase pays it.

Channel Stats now reads the same shared `useOperationalTelemetry` hook every
other Phase 4 surface uses and renders sliced rows through the existing
three-state primitives. **A recipe that declares no dimension gets an explicit
`data-role="channel-stats-not-applicable"` treatment — an absence, not a zero.**
The slice label travels in the response (`dimensions[].values`), so the panel
never looks a channel up; the sheet states that slices include an explicit
"Not in a channel" share and that per-channel history is retained 400 days.

Verse Stats filters slices **out**, so a breakdown never appears mixed into the
Verse's own totals with nothing saying how they relate.

---

## E — The `rollups` class

| Property | Value |
|---|---|
| Key | `rollups` |
| Producer | `verse_operational_rollups`, **closed** `hour` and `day` buckets |
| Migration required | **none** |
| `replayWindowMs` | **400 days** — the shorter of its producer's two retentions |
| `carriesActorIdentity` | **false** — a rollup is an aggregate; `unique_actors` is a count, never an identity |
| `defaultMaxBatch` | 500 |
| `defaultMinPullIntervalMs` | 10,000 |
| `positionKind` | `bucket` |

**Its hard problem, and the answer.** `verse_operational_rollups` is
upsert-in-place with no monotonic key — the hazard 5a §G3 raised for
`rora_posts`. The answer is that **only closed buckets are served**: verified,
not assumed, that no code path supplies a past `created_at` (the observer does
not, `operationalCommandResultSchema` has no such field, `refreshCurrentMetrics`
stamps now), so a bucket whose window has passed can never be rewritten.
`current` rows are never final and are never served at all.

**A day of settling.** An `hour` bucket closes an hour after it starts and a
`day` bucket twenty-four hours after it starts, so one cursor over both grains
must wait for the widest — otherwise a service could acknowledge past this
afternoon's hour bucket and silently skip this morning's still-open day bucket.
This class is *history*; the panel route is the live surface, and a day of
settling is the stated price of one cursor over two grains.

**The position is one number, and it rides the existing cursor unchanged.** A
bucket is served **whole**, so the position is its epoch milliseconds — a
monotonic non-negative integer that uses `cursor_seq` with **no change to
`planAcknowledgement`**. A position pointing *into* a bucket would need a
composite cursor with nowhere to live: the tap has a timestamptz, a uuid and a
bigint, and none holds a tuple. `cursor_id` / `served_through_id` are skipped for
a bucket-positioned class, read from the descriptor rather than sniffed from a
value, because a composite item id cannot go in a uuid column.

**`scopeRef`.** Verse 208 is live proof it is needed: two instances
(`reader:archived` → `showcase_wall:active`), and a day bucket spanning a
migration holds two rows with the same `metric_key` — including
`platform.members.active`, which exists in both. The served item carries the
first 12 hex of `sha256(recipe_instance_id)`: stable, opaque, non-reversible,
distinguishing, and carrying no recipe identity. It is a **deliberate, stated
deviation** from 5a's "does not even SELECT `recipe_instance_id`", with the
double-count hazard as its reason.

**No service consumes it.** `PRODUCTION_SERVICE_REGISTRY` gains no entry:
declaring a service with no consumer is the defect, not the caution. The class is
serveable and unattached, which is the honest state until 5d registers one.

**Blast radius on 5a and 5b: none.** `projectOutletEvent` is unchanged, and the
`operations` / `activity` / `content` classes' served shape is untouched.

---

## F — Retention

**F1. Per coordinate.** A slice is retained for **the shorter of its grain's
retention and 400 days** — 400 at `day` grain against 1,095 for the Verse-wide
row, and 400 at `hour` grain, where the rule changes nothing because 400 is
already the hourly number. It removes 63% of the largest term in §B1.6 while
keeping thirteen months of daily growth series and the full year-over-year hourly
view.

**F2. It extends the existing prune rather than duplicating it.** Only the value
written to `retain_until` changes. The same `retain_until < now` walk, the same
partial index, the same entry point — `npm run cleanup:operationalTelemetry`
gained no second pass, because a second schedule is one more thing to forget.

**F3. And it closes the hole `retain_until` cannot express.** A `current` slice
is CHECK-bound to `retain_until IS NULL`, so **no prune could ever remove one** —
and a prune has no way to know which coordinate values still exist. Only the
snapshot that just read the canonical source knows, so **the snapshot writes a
set**: it upserts the values that exist and deletes the current slice rows for
that `(verse, instance, metric_key, coordinate_kind)` whose key is not among
them. Archive a channel and its row disappears in the pass that noticed. The
cleanup is best-effort and logged: a failure leaves a stale slice, never a
missing live one.

**And the hole one level in from that, found by reviewing this phase's own
change.** The first implementation ran the replace-set only when the source
produced slices — so a Verse that archived its **last** channel produced an
*empty* slice set, the cleanup was skipped as "nothing to do", and the departed
channel's `current` row survived forever. That is the same defect the mechanism
exists to prevent, reached by a different path. **An empty slice set now means
"this dimension has no values" and deletes accordingly.**

The one case that is still skipped is deliberate: a metric whose **own** value
could not be read keeps its slices. Deleting the breakdown of a number nobody
could read is a guess in the destructive direction; the slices go stale visibly,
beside a total that says `unavailable`. Both paths are pinned by tests.

## G — Verification

### G1. New suites

| Suite | Result |
|---|---|
| `tests/analyticsCoordinatesContract.mjs` | **43/43** — new |
| `tests/analyticsCoordinatesPgProof.mjs` | **21/21** — new; the shipped artifact on a real PostgreSQL, applied on top of Phase 3's, 5a's and 5b's |
| `npm run test:command-panel-phase5c` | PASS (both) |
| `scripts/applyAnalyticsCoordinates.mjs preflight/apply/verify` | all checks passed (§C3) |
| `scripts/smokeAnalyticsCoordinates.mjs` | all checks passed (§G3) |
| `node --check` over every new and modified backend module | clean |

### G2. Prior phases, run and reported

| Phase | Suite | Result | Baseline |
|---|---|---|---|
| 0 | `commandPanelExecution.contract.mjs` | **149/149** | unchanged |
| 0a/2 | `commandPanelFreeze.contract.mjs` | **8,676/8,676** | **not regenerated** |
| 1 | `verseAuthorityParity.mjs` | **7/7, 61,440 paired assertions over 1,280 actors** | unchanged |
| 1 | `verseAuthorityContract.mjs` | **51/51** | unchanged |
| 1 | `verseAuthorityMatrix.mjs --full` | **6/6, 3,024 comparisons / 1,008 mountable cases** | unchanged |
| 2 | `commandPanelOperationsIsolation.mjs` | 9 files clean, zero recipe identifiers | unchanged |
| 2 | `commandPanelOperationsContract.mjs` | **11/11** | unchanged |
| 3 | `commandPanelOperationalTelemetry.test.mjs` | **17/17** | **two deliberate diffs — see G4** |
| 4 | `commandPanelPhase4.contract.mjs` | **15/15** | **one deliberate diff — see G4** |
| 4 | `verseResourcesContract.mjs` | **130/130** | unchanged |
| 5a | `serviceBindingContract.mjs` | **34/34** | unchanged |
| 5a | `serviceBindingOutletPgProof.mjs` | **16/16** | unchanged |
| 5b | `contentModerationServiceContract.mjs` | **37/37** | **one deliberate diff — see G4** |
| 5b | `contentEventsPgProof.mjs` | **15/15** | unchanged |
| 5b.1 | `moderationPlaneHardeningContract.mjs` | **24/24** | unchanged |
| 5b.1 | `moderationPlaneHardeningPgProof.mjs` | **15/15** | unchanged |
| — | frontend `commandRegistry.contract.mjs` | **154/154** | unchanged |
| — | `channelHubSecurityAuthorityContract.mjs` | **14/14** | unchanged |
| — | `privilegeContract.mjs` | **29/29** | unchanged |
| — | `translationCoreIsolation.mjs` | **15/15** | unchanged |

**Design Studio — not one file was edited, and every suite is at its exact
baseline:** `designStudioBindingLifecycle` 13/13, `designStudioApplyConvergence`
7/7, `designStudioLogicalFoundationIsolation` 12/12, `designStudioR4HttpContract`
5/5, `designStudioDefaultBindingPolicy` 7/7.

**Known pre-existing reds, verified unchanged and not repaired here:**
`showcaseCommandsContract` **46/49**, `designStudioProductionIsolation`
**10/12**, `designStudioR4AuthorityApply` **11/12**,
`showcaseCatalogCompilerContract` **62/63**.

**Frontend:** targeted ESLint over `actionSheetBlock.jsx` — **0 errors, 1
warning** (the pre-existing `react-refresh/only-export-components` advisory Phase
4 recorded). `npx vite build` succeeds.

### G3. The real-client smoke, against production

The check that actually matters, for the reason Phase 3 and 5b both record: a
catalog read proves the schema and not the runtime. **This phase has a sharper
version of that hazard** — every rollup write names the two new columns in an
`onConflict` inference target, which PostgREST resolves against its *cached*
schema, so a stale cache is `42P10` on the first write and would surface as a
broken panel rather than a broken migration.

```
baseline verse_operational_rollups rows: 0

✓ the real model writes a Verse-wide row and its slices through PostgREST — 3 rows
✓ a slice and its Verse-wide row COEXIST at the same metric and bucket — 3 rows
✓ the unsliced row is ('verse','all')
✓ the slices round-trip their coordinate as two fields
✓ the reserved 'none' population is storable and readable
✓ …and the slices SUM to the whole
✓ re-writing one slice updates it in place and does not fan out — 3 rows
✓ a coordinate that disappeared is removed, and the kept one and the whole survive
    — deleted 1; left [35,all]
✓ the `rollups` class producer read is reachable over PostgREST — 2 items
✓ it serves CLOSED buckets and never a `current` row — day,day
✓ a served rollup carries its coordinate and NO recipe identity
✓ …and an opaque generation token instead — cb81208a48f8
✓ the sliced daily row names a SHORTER retention than the Verse-wide one
✓ the smoke left nothing behind — 0 → 0
```

**The `notify pgrst, 'reload schema'` worked**: the first write through the real
client resolved the new conflict target rather than failing 42P10. The
replace-set delete was also exercised over PostgREST specifically because its
`not.in.(…)` filter is *rendered SQL*, not a local predicate.

**One environment condition, recorded rather than hidden.** DNS for the Supabase
host takes **15.01s** from this WSL2 environment while TCP and TLS take 0.02s and
0.07s after it — an AAAA lookup timing out against the WSL-generated resolver,
where an IPv4-only lookup for the same host returns in 16ms. undici's default
connect timeout is 10s, so the runtime client times out on a host `curl` reaches.
`dns.setDefaultResultOrder("ipv4first")` does **not** fix it (it orders results,
it does not stop the AAAA query), so the smoke builds its own client over
supabase-js's supported `global.fetch` option on a `node:https` agent pinned to
`family: 4`. **It is deliberately not in `shared/db.js`:** this is a property of
one machine's resolver, not of the product, and the model under test is still the
real one — only the socket differs.

That workaround itself surfaced a defect worth recording: supabase-js passes
`init.headers` as a **`Headers` instance**, and reading it as a plain object
silently yields `{}` — dropping the apikey and turning every request into a 401
with an empty body, which the client reports as `{message: ""}`. **That failure
is indistinguishable from an unreachable host**, and it was diagnosed only by
printing the status code.

### G4. Deliberate test diffs, each justified

Four, and every one is *stricter* or *more honest* than what it replaced.

1. **Phase 3 — the retention envelope.** `retention` gained `slicedDays: 400`.
   Additive; Phase 3's own three values are unchanged. A surface rendering
   "retained 1,095 days" beside a per-channel row would state a retention that
   row does not have.
2. **Phase 3 — the in-memory fixture key.** The fixture keyed rollups **without
   the coordinate columns**, so a slice and its Verse-wide row would collapse
   onto one fixture entry and every slicing assertion would pass against a store
   production does not have. That is Phase 0a's approximated-fixture lesson
   exactly, and it costs a wrong answer rather than an error. Corrected to the
   real primary key.
3. **5b — the class key set.** `DATA_CLASS_KEYS` moved from
   `["activity","content","operations"]` to `[…,"rollups"]`, **and gained an
   assertion** that `rollups` is *not* in `CLASS_EVENT_FAMILIES` — its producer
   is a different table, which is what makes it the first real test of 5a's
   claim that a class is a registration.
4. **Phase 4 — the Channel Stats refusal.** Phase 4 asserted the copy *"No
   Verse-wide value is substituted"*, which is how the sheet refused to
   approximate a channel number while no coordinate existed. **The property it
   protected is now asserted directly and more strongly**: the channel list is
   built only from rows the server marked `sliced` (so a Verse-wide row can never
   enter it), and a recipe with no dimension renders an explicit
   `channel-stats-not-applicable` treatment rather than a zero.

### G5. Freeze audit

**8,676/8,676, not regenerated.** That is evidence rather than an absence: this
phase adds no command row, changes no provider, touches no destination and adds
no capability.

Per Phase 4's caution that the freeze has three times failed to measure what it
generates, the comparison list was **checked rather than trusted**.
`FROZEN_COMMAND_PROPERTIES` carries 41 per-command fields and **no
capability-inventory field**, and the four frozen artifacts contain **zero**
occurrences of `metricDimensions`. So the new declaration is correctly invisible
to it, and nothing was silently unmeasured. The parity count is **unchanged at
61,440**, because no capability was added.

### G6. The exit test, clause by clause

> An owner can see a metric sliced by a coordinate that did not exist before,
> every such row traces to a defined window and retention, a recipe that has no
> such coordinate renders `not_applicable` rather than zero, and a service can
> pull rollup history reaching further back than ninety days.

**An owner can see a metric sliced by a coordinate that did not exist before** —
Channel Stats renders `entity.messages.count`, `platform.pins.total` and both
access-request gauges per channel, plus the explicit "Not in a channel" share
(§D6). The coordinate is proven to round-trip through the real client (§G3).

**Every such row traces to a defined window and retention** — every serialized
row carries `coordinate.kind`, `coordinate.key`, `sliced`, `bucket.kind` and
`retainUntil`; the response carries `retention.slicedDays`; asserted in the
contract suite over every row of a real read.

**A recipe that has no such coordinate renders `not_applicable` rather than
zero** — the clause the brief calls most likely to be got wrong quietly, so it is
asserted from four directions: the six non-declaring recipes have no dimension
for any of their countables or health signals; a Reader's read returns
`dimensions: []` **and no sliced row of any kind**; the sheet renders an explicit
not-applicable element; and the Phase 4 assertion (§G4.4) now pins that element
by name.

**A service can pull rollup history reaching further back than ninety days** —
the `rollups` class declares a **400-day** replay window against the event
classes' 90, proven both in the contract suite and over PostgREST against the
live table (§G3).

### G7. What remains unproven

Named rather than implied.

- **No authenticated browser run.** The Channel Stats render is proven at the
  source level and through the shared hook's contract; no HTTP request was driven
  through Express, and no screenshot was taken.
- **No production Verse has ever recorded a real slice.** The substrate is
  undeployed (§H1), so every number in the panel today would still be
  `not_computed`. The smoke wrote and removed its own rows; production holds
  zero.
- **The measured cardinality is verified for the SHAPE, not for behaviour over
  time.** §7 asks for cardinality verified after the change; what was verified is
  that a slice and its whole coexist, that a counter partitions rather than
  multiplies, and that the replace-set removes a departed coordinate. The
  *growth* projections in §B1 cannot be checked against production until
  production produces rows.
- **The `rollups` class has no consumer.** Every path is proven in memory and
  against the live table through the real producer; no service is registered
  against it, by design, until 5d.
- **A bucket larger than one batch has never occurred.** `trimToCompleteBucket`
  is unit-proven including the overshoot path, but no real bucket has approached
  the batch limit.
## H — Findings

### H1. The tables are empty, and the brief's §3 is built on their not being

`verse_operational_events` **0 rows**, `verse_operational_rollups` **0 rows**,
allocated 122,880 B and 65,536 B. The Command Panel V2 backend
(`operationalTelemetry/`, `serviceOutlet/`, `moderationService/`) is **untracked**,
and `origin/main` equals local `HEAD` at `5b4b3a97`. No deployed process mounts
the observer.

Three consequences, and the third is the one to act on:

1. §3's framing ("the first migration on a table that will not be empty") and §5's
   "one thing every prior migration got for free that you will not" are both
   false. The PK change is free, the CHECK additions are free, and the index is
   free.
2. §2.1's "growth rate" is **zero**, and every projection in §B1 is a model over
   *structural* cardinality — channels, rooms, metric keys — plus the measured
   activity of the content tables. It is not an extrapolation of rollup growth,
   because there is none to extrapolate.
3. **The whole Command Panel V2 program is unshipped.** Phases 0–5b.1 are green,
   live-migrated, and reaching no user. Deployment is not this phase's to perform,
   but every phase after 5c inherits the same condition, and 5d will design
   baselines against a substrate that has never recorded a real observation.

### H2. A sliced counter partitions; a sliced gauge multiplies

The brief's §3 says "every coordinate added to the rollup key multiplies its rows",
and treats that as the governing constraint. It is true of gauges and false of
counters, and the two shapes are roughly half the affected metrics each.

Measured: the channel-sliced `health.message-writes` counter costs **14** rows
where the unsliced counter costs **15**. The worst observed channel fanout in a
single hour is **3**; the mean is **1.40**. A sliced counter's row count is
hard-bounded by the event count.

Meanwhile **115 of 125 channels (92%) have never carried a message**, so a sliced
gauge writes a row per snapshot for channels that will never report anything but
zero. **The expensive half of a coordinate is the half that does not depend on
activity**, which is the opposite of the intuition the brief encodes.

### H3. 60% of live chat messages have no channel

25 of 42 carry `room_id` with `channel_id IS NULL`; 1 has neither; 16 have a
channel. And 46 of 94 rooms have no channel at all.

A channel coordinate therefore partitions a **minority** of the live message
population, and a design that slices only channel-assigned messages produces
slices that do not sum to the Verse total. §B4 answers it with an explicit
`('channel','none')` value. **Nothing in the brief anticipated that the coordinate
would fail to cover most of the data it slices**, and the alternative — leaving it
implicit — is an arithmetic hole an owner would find before we did.

### H4. The observer cannot derive a channel, and the reason is 5b's finding one layer up

The Channel Hub send handler returns `routing.requestedChannelKey` and
`routing.resolvedChannelKey` as separate fields **because they can differ**.
Reading the channel from the request in `operationalTelemetryObserver` would
attribute a message to the channel the client asked for. §2.6's question — can a
channel coordinate be derived from what is already emitted — is answered **no, and
emitters must change**, which the brief lists as the alternative rather than the
expected answer.

### H5. A `current` row for a coordinate has no retention path

`verse_operational_rollups_retention_shape` forces `retain_until IS NULL` on every
`current` row and `pruneOperationalRetention` deletes only by `retain_until`.
Phase 3 was safe because its current-row space is a *declared vocabulary* of 15–16
fixed keys. A coordinate's value space is *live data*. Archive a channel and its
`current` row survives forever, indistinguishable from a live one.

This is not a retention bug to be fixed in the prune — a prune cannot know which
coordinate values still exist. It is a producer obligation: **the gauge snapshot
must write a set, not an upsert** (§F3). It is cheap now and it is the kind of
thing that is discovered years later as "why does the panel list a channel that
was deleted".

### H6. Only one candidate coordinate has an unbounded value space

Discovery Loop's `tag` is member-authored across three uncapped arrays with no
vocabulary and no CHECK. Every other candidate is bounded by a structure an owner
creates: channels 5–11, rooms 1–4, topics ≤4, sections 1, cadences 1, prompts ≤7.

The brief's §3 fear — "cheap to write and expensive to discover" — applies fully
to exactly one candidate, and it is rejected. **Any future dimension over
member-authored values needs a declared cap before it can be admitted**, and the
declaration validator is where that belongs.

### H7. What 5d needs to know

- **The coordinate is two fields, not a parsed string.** `coordinateKind` and
  `coordinateKey`, with `('verse','all')` meaning the whole Verse and
  `('<dimension>','none')` meaning the part of the Verse with no value in that
  dimension. **Slices sum to the Verse-wide row only if `none` is included.**
- **Do not sum hourly `unique_actors` across buckets, sliced or not.** Slicing
  makes the per-hour value finer; it does not make it summable. This is Phase 3's
  constraint, unchanged, and it is the easiest thing to get wrong with a finer
  grain in hand.
- **A gauge slice and a counter slice answer different questions.**
  `entity.messages.count` sliced by channel is "how many are there now";
  `health.message-writes` sliced by channel is "how many were written then". They
  are deliberately different populations — the first counts all retained messages
  including pre-cutover ones, the second counts only post-cutover observed writes.
  Phase 3 and Phase 4 already keep them separate and 5d must not reconcile them.
- **A slice retains 400 days at `day` grain, not 1,095.** A baseline that reaches
  further back exists for the Verse-wide row and does not exist for the slice.
- **The `rollups` class serves closed buckets only.** No `current` row ever
  arrives. If 5d needs "right now", it reads the panel route, not the class.
- **`scopeRef` distinguishes recipe generations** and one live Verse (208) has
  two. Two rows with the same `metric_key` and `bucket_start` and different
  `scopeRef` are two generations, not two measurements.
- **A metric key names a recipe's declared countable**, so a `rollups` consumer
  can infer the recipe family even though it is never handed recipe identity
  (§B5).
- **The `rollups` class serves a bucket WHOLE, and its position is the bucket's
  epoch milliseconds.** Acknowledge through a bucket, never into one. It rides
  `cursor_seq` with no change to `planAcknowledgement`, and `cursor_id` is always
  null for this class because a composite item id cannot go in a uuid column.
- **Closed buckets settle for 24 hours**, because one cursor over `hour` and
  `day` grains must wait for the widest. This class is history; if 5d needs
  "right now", it reads the panel route.
- **`unique_actors` on a slice is per hour AND per slice, and still not
  summable** — 1 + 2 ≠ 2 when one person wrote in two channels. Proven in the
  contract suite precisely because a finer grain makes the temptation stronger.
- **A slice whose source could not be read simply has no row.** The Verse-wide
  value stays `ok`. Absence of a slice is not a zero and is not a failure of the
  metric it belongs to.
- **`PRODUCTION_SERVICE_REGISTRY` has no analytics entry.** Registering the first
  consumer of `rollups` is 5d's, and the class was deliberately shipped
  serveable-and-unattached rather than with a placeholder.

### H8. What this brief failed to anticipate

**That the phase's real question is not which coordinates earn their
multiplication, but which of two row shapes a coordinate is being applied to.**

The brief frames §3 and §4 as a cost-benefit exercise over candidate coordinates,
and asks for measured cardinality so the choice comes from numbers rather than
taste. The numbers arrived and answered a different question: the candidates are
all bounded and tight (5–11, 1–4, ≤4, 1), so almost none of them is expensive
*as a coordinate*. What is expensive is applying one to a metric that is written
on a schedule rather than on an event — and that distinction is invisible in the
brief, which treats "metric" as one thing throughout.

A design review that asked only "how many channels are there" would have got a
reassuring answer and still built the expensive half.

### H8a. Two defects found in EXECUTION that no design review would have caught

Both are in test/driver code, and both report the wrong thing rather than
failing loudly — which is the class this program keeps finding at the boundary.

1. **A CHECK violation aborts the transaction, so refusal probes must be
   isolated.** The migration driver's first `verify` run reported two ✗. The
   schema was correct; after the first genuine `23514` every later probe returned
   `25P02` (*in_failed_sql_transaction*). **A test that says the database is
   broken when what is broken is the test** teaches the reader to distrust ✗,
   which is the same harm 5b.1's brief warns about for network failures. Each
   probe now runs in its own savepoint, and the pg proof was fixed preventively
   where it would have produced the identical false failure.
2. **A dropped `Headers` object is indistinguishable from an unreachable host.**
   supabase-js passes `init.headers` as a `Headers` instance; reading it as a
   plain object yields `{}`, dropping the apikey, producing a 401 with an empty
   body, which the client surfaces as `{message: ""}`. It looked exactly like the
   network condition it was written to work around, and was separated from it
   only by printing the status code.

### H8c. The mechanism that closes a hole had a hole of the same shape

§F3's replace-set exists because a `current` row can never be pruned. The first
implementation ran it only when the source produced slices — which is correct for
every case except the one that matters most: a Verse archiving its **last**
channel produces an empty slice set, and "no slices" was read as "nothing to
clean up".

It was found by reviewing this phase's own change rather than by a test, and it
is worth recording because of what it says about the shape: **a cleanup that is
driven by the presence of new data cannot remove the last of the old data.** Any
replace-set written from now on should be checked against its own empty case
first. Both the empty case and the deliberately-skipped failed-read case are now
pinned.

### H8b. The DNS condition is worth an operator decision

Measured: DNS for the Supabase host takes **15.01s** from this environment
(AAAA timing out against the WSL-generated resolver at `172.25.112.1`); IPv4-only
resolution of the same host takes **16ms**; TCP and TLS take 0.02s and 0.07s.
undici's connect timeout is 10s, so **every Supabase call from the backend in
this environment fails on DNS before it reaches the network.**

This is a developer-environment fact, not a production one, and it is not this
phase's to change unilaterally — the same posture 5a §I10 and 5b §J8 took toward
`ssl: { rejectUnauthorized: false }`, which this phase's driver and smoke also
follow rather than becoming the two scripts that connect differently. But it
makes any Supabase-touching suite unrunnable here, and it is worth the owner
deciding deliberately rather than each phase rediscovering it.

### H9. §5 omits a step that §7 and §9 both require: rendering

§5 lists the work after the gate as **migration, producers, the `rollups` class,
retention**. It does not mention the panel. But §7 requires that "a recipe with no
channels renders `not_applicable`, not zero", and §9's exit test opens with "an
owner **can see** a metric sliced by a coordinate that did not exist before".
Neither is satisfiable by a substrate nobody reads.

The gap is small and the destination already exists. Phase 4 built the surface and
left it saying so, at `rora-frontend/src/blocks/features/actionSheetBlock.jsx:2028`:

```jsx
<div className="v-sheet-row v-sheet-hint" data-role="channel-stats-not-shipped">
  Channel-specific messages, senders, and pins are not available in the
  canonical telemetry coordinate. No Verse-wide value is substituted.
</div>
```

That copy is a promissory note this phase pays. The minimal honest render is: the
Channel Stats sheet stops refusing, reads the same shared
`useOperationalTelemetry` hook every other Phase 4 surface uses, and renders the
sliced rows through the existing `commandPanelTelemetry.jsx` three-state
primitives — a Verse whose recipe declares no dimension keeps the sheet's
`not_applicable` treatment rather than showing zeros. No new transport, no new
vocabulary, no new component: the rows arrive in the response the panel already
reads, carrying `coordinateKind` and `coordinateKey` beside the label the panel
already renders.

It is recorded as a finding rather than folded into §5 silently, because it
widens the phase into the frontend and that is the owner's call, not this
report's.

---

## Exit test

> An owner can see a metric sliced by a coordinate that did not exist before,
> every such row traces to a defined window and retention, a recipe that has no
> such coordinate renders `not_applicable` rather than zero, and a service can
> pull rollup history reaching further back than ninety days.

Traced clause by clause in **§G6**. The third clause — the one the brief names as
most likely to be got wrong quietly — is asserted from four directions, because
a channel-coordinate rollup rendering `0` for a Reader is the exact defect Phase
0 repaired at the analytics service and Phase 4 spent a phase enforcing.

---

*One authorized migration was applied to the live database under §5 and is
recorded in full in §C with its artifact hash, its read-back and its real-client
smoke. **One table gained two columns and an extended primary key**; no column
was dropped, no constraint narrowed, no row backfilled, and all thirteen witness
tables hold exactly the count they held before. `verse_operational_events` was
not altered. Design Studio was not touched. The live smoke wrote and then removed
everything it wrote, verified count by count. No deploys, commits, pushes, or
state-changing git commands. The pre-existing dirty worktree was preserved.*
