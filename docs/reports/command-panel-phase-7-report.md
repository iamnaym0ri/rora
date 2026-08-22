---
doc_key: command_panel_phase_7_report
title: Command Panel V2 — Phase 7 Health and Diagnostics
date: 2026-08-20
status: partially_complete_gate_closed
---

# Command Panel V2 — Phase 7 Health and Diagnostics

## Disposition

Phase 7's honest reporting surface is implemented. The Diagnostics sheet now
shows four fact-only health measurements and per-signal UTC-hour history from
canonical whole-Verse rollups. Every displayed measurement carries its metric
key, aggregate field, coordinate, grain, and exact time bounds. A retained zero,
no retained observation, a malformed row, and a failed source read remain
different states all the way through the panel.

The phase is **partially complete, with the scoring/anomaly gate closed**:

| Item | Status | Result |
|---|---|---|
| Honest current reporting (§3.1) | **Fixed** | Four three-state facts, named rollup provenance, no score or anomaly claim |
| Health history (§3.2) | **Fixed** | Per declared signal from whole-Verse hourly rows; unavailable buckets poison, rather than shrink, a series |
| Diagnostics rebuild (§3.3) | **Fixed** | Canonical health projection replaces the generic health-row dump and runtime-identity readout; typed command outcomes remain |
| Platform heartbeat (§4) | **Deferred — authorization boundary** | No existing table is both semantically correct and trustworthy. The brief requires work to stop rather than design/apply DDL, so no heartbeat store or writer was created |
| Score and anomaly rules (§5–6) | **Deferred by the hard gate** | Proposals are reported in §F; no rule, score, or hidden state was built |
| Phase 4 aggregate suite | **Audit mismatch, not a Phase 7 defect** | Its frozen confirmation list omits Phase 6's `ROLE_DELETE`; underlying Verse Resources assertions still report 130/130 |
| Full frontend lint | **Pre-existing/current-worktree red** | 23 errors and 85 warnings across unrelated files; Phase 7's targeted lint has 0 errors |

No migration, live database write, deployment, score, anomaly record, or
background worker was produced by this phase.

## A — Recon

### A1. What a health row actually contains

The production fold is deliberately generic. Write, read, and dependency events
all fold through `foldOperationalEvents` into the same JSON aggregate:

```text
events, unique_actors,
succeeded, failed, degraded, available, unavailable,
completed, partially_applied, cancelled, accepted, observed,
current_unavailable,
last_successful_at?, last_failure_at?
```

The command-only fields are zero on health rows because the fold initializes the
closed count-field vocabulary. The meaningful fields by declared kind are:

| Declared kind | Stored `metric_kind` | Meaningful aggregate fields | Timestamp behavior |
|---|---|---|---|
| `write` | `counter` | `events`, `succeeded`, `failed` | `last_successful_at` appears after a success-class event; `last_failure_at` after a failure-class event |
| `read` | `counter` | `events`, `succeeded`, `degraded` | successful reads move `last_successful_at`; degraded reads move `last_failure_at` |
| `dependency` | `state` | `events`, `available`, `unavailable`, `current_unavailable` | `available` moves `last_successful_at`; `unavailable` moves `last_failure_at` |

`state` does not use a different fold or a state-token column. Its distinction is
the declared `metric_kind`; its latest state is encoded by
`current_unavailable`. That field is `1` only when the **latest event in that
UTC-hour bucket** has outcome `unavailable`, otherwise `0`. Phase 7 reconstructs
the retained last-observed dependency state by taking the latest whole-Verse
hour row for each declared dependency signal. It is not a probe and it is not an
SLA-grade assertion that the dependency is available now.

`last_successful_at` and `last_failure_at` are omitted, not zero-filled, until a
qualifying event exists. If an event bucket is truncated, its rollup is
`value_state=unavailable`, carries a reason such as `source_truncated`, and has
no aggregate. Phase 7 propagates that unavailability rather than summing around
it.

### A2. What the observer actually observes

`operationalTelemetryObserver` runs after `finish` on the Verse router. It first
requires an authenticated user and a resolvable active recipe instance. It
excludes the operational-telemetry route itself. For a recipe runtime path it
always emits `activity.request`; health emission is narrower and registry-owned.

| Recipe | Write paths | Read paths | Dependency paths |
|---|---|---|---|
| Channel Hub | `/channel-hub/messages/send`, `/chat/send` | `/channel-hub/*`, `/rooms`, `/channels`, `/chat` | `/channel-hub/*`, `/chat`, `/channels` |
| Reader | Reader works and feature/archive/restore paths; aesthetic create/update | Reader runtime and works | resources, or Reader media/image/reference paths |
| Showcase | Showcase works/feature and media; aesthetic create/update | Showcase runtime and works | resources, or Showcase media/image paths |
| Hearth | prompt create/accept/close/archive paths | Hearth lounge and traces | Hearth paths |
| Open Hours | cadence paths | today, this-week, live, archive, responses | all Open Hours paths |
| Discovery Loop | aesthetic create/update | feed | resources and feed |
| Collection Atlas | aesthetic create/update | feed and resources | resources |

The method/status mapping is exact:

- a relevant `GET`/`HEAD` 2xx–3xx is a successful read;
- a relevant `GET`/`HEAD` 5xx is a degraded read;
- a relevant non-read 2xx–3xx is a successful write;
- a relevant non-read 5xx is a failed write;
- 4xx responses produce neutral activity but **no** health observation;
- 502/503/504 on a dependency path emits `unavailable`, and a later relevant
  2xx–3xx emits `available`;
- one 502/503/504 can therefore contribute both a degraded/failed operation and
  a dependency transition when both registries match.

Coverage is partial by construction. Broader runtime markers such as Channel Hub
wall/dock/member/profile paths can produce activity without any health row.
Admin/config paths outside the runtime registry produce none. Anonymous public
Showcase reads produce none because there is no authenticated Verse scope.
Failure to resolve the active recipe produces none. A background job, queue
consumer, storage failure, or dependency call that performs no observed HTTP
request produces none. The observer does not measure latency distributions,
capacity, invariant failures, or job liveness.

Channel Hub stamps the **resolved** channel coordinate on message writes. The
route registry and active recipe declaration gate that stamp; the observer does
not infer it from the request. Phase 7 uses only `('verse','all')` rows for the
four Verse facts, so a real channel slice can never satisfy or inflate them.

### A3. Diagnostics before this phase

The brief's snapshot is stale. Phase 4 had already removed hydrated room/pin/
access/member counts, setup totals, manifest group counts, legacy
`/analytics/summary`, and recipe `fetchRecipeLiveContext` composites from Recipe
Diagnostics. At Phase 7 start, the sheet already used the shared
`scope=diagnostics` read and rendered raw declared `health.<signal>` and
`command.results` UTC-hour rows through the three-state primitives. It also
showed runtime Verse/recipe identifiers as configuration, not telemetry.

Phase 7 therefore did not have a hidden hydrated count to delete. It removed the
remaining runtime-identity/configuration readout from this sheet and replaced
the generic health-field loop with a server-authored health projection. Typed
command outcome rows remain in a separately labeled section.

The owner/control audit read lives in Insights and Members, explicitly labeled
as a bounded audit stream. It was not a health value in current Diagnostics and
was not moved into one.

### A4. The coverage-attestation problem

A missing Verse health row has at least three possible causes: no relevant
traffic, observer/storage failure, or the backend process being down. The Verse
rows alone cannot distinguish them. One row somewhere in a day proves only that
the process observed that row, not that every hour in the day was covered.

The live production read on 2026-08-20 found:

```text
verse_operational_events                 0 rows
verse_operational_rollups                0 rows
whole-Verse hourly health rollups        0 rows
```

That is consistent with a not-yet-exercised deployment, but it is not evidence
of health or of continuous coverage.

### A5. What already knows something is wrong

Several systems have useful, narrower vocabularies. None is interchangeable
with generic Verse health:

- the service outlet exposes each binding's `boundaryHealth` and per-class tap
  posture. It answers whether that declared service boundary last produced a
  result or is caught up, throttled, lagging, or unavailable;
- moderation service results expose the declaration's queue/classifier/result
  facts. They describe moderation work, not every Verse dependency;
- Config Core's `/health`, worker observability, durable consumer cursor, drift
  scan, and logs describe its own workers. Some worker state is process-local
  and resets, so it cannot attest historical platform continuity by itself;
- Design Studio binding/eligibility states answer whether an exact contract is
  eligible, bound, or incompatible. They do not probe the rendered runtime;
- audit streams record actor/control changes and moderation actions. Absence of
  an audit action is not health;
- the platform `/health` route probes global backend dependencies at request
  time, but it is not retained per Verse and cannot close a historical gap in
  the telemetry observer.

Phase 7 keeps those vocabularies in their owning surfaces instead of producing a
second, lossy label for them.

### A6. What “anomaly” can mean with current data

The rows can reconstruct an observed failure/degradation count, a denominator
of relevant observed events, the last dependency transition, and deviations
against a Verse's own retained history. They cannot currently establish that a
last-observed dependency state is still current, that an otherwise quiet signal
“stopped,” or that an uninstrumented worker/storage/config invariant failed.
Those distinctions govern the gate in §F.

## B — Honest reporting

`buildOperationalHealthDiagnostics` is an additive server projection on the
existing diagnostics response. The Phase 3 `rows` array and endpoint signature
are unchanged. The projection consumes raw retained rows before the selected
window is applied, filters to declared health metrics and the whole-Verse
coordinate, and returns no recipe or service branch.

### B1. The four measurements

| Measurement | Rollup reconstruction | Window shown | Missing/failed behavior |
|---|---|---|---|
| Last successful write | maximum retained `last_successful_at` across declared write signal rows | `retained_history`, with actual earliest retained row and read time | `never_reported`, `no_successful_write`, source reason, or `read_failed`; never epoch zero |
| Failed writes observed | sum of `failed` on selected-window declared write rows | requested `24h`, `7d`, `30d`, or `all`, with exact bounds | no retained row in window is `never_reported_in_window`; malformed aggregate is `not_computed`; any unavailable row poisons the total |
| Degraded reads observed | sum of `degraded` on selected-window declared read rows | same selected window | same strict handling as failed writes |
| Dependencies last observed unavailable | sum of the latest retained `current_unavailable` value for each declared dependency signal | retained history, with each selected row's observation time | a dependency with no retained observation is `never_reported`; malformed state is `not_computed`; no value field is present |

The word **observed** matters. Until the heartbeat exists, zero means the stored
rows contain zero matching outcomes. It does not assert complete monitoring of
every minute in the selected window. The panel displays the unavailable
coverage banner above these facts.

### B2. Traceability and three-state discipline

Every current measure carries and visibly renders:

```text
metricKeys[]
aggregate field
bucketKind = hour
coordinate = verse/all
window key, from, and to
rowCount or latest dependency observation timestamps where applicable
```

Each history point carries the same provenance plus its exact one-UTC-hour
bounds. `ok` alone carries `value`. `unavailable` carries only a reason. No
health measurement uses `not_applicable`, because all seven catalog recipes
declare one write, one read, and one dependency signal.

“Never reported” is expressed as `unavailable/never_reported`, visibly distinct
from `ok/0`. The copy deliberately says **no retained observation is
available**, not “never in all time”: hourly retention means the database cannot
prove what happened before 400 days ago.

## C — History

Health observations have two relevant retention layers:

| Store/grain | Retention | Phase 7 use |
|---|---:|---|
| Raw operational events | 90 days | Evidence substrate and open-hour refold; not read directly by the panel |
| Hourly operational rollups | 400 days | Current fact reconstruction and per-signal history |
| Daily operational rollups | 1,095 days | Not applicable to health: Phase 3 only emits health at hour grain |

The panel displays the most recent 12 stored UTC-hour rows per signal inside the
selected window, rather than attempting to draw hundreds of days at once. A
stored zero is a real observed bucket. A stored unavailable bucket remains an
unavailable point and invalidates a selected-window aggregate. No row in the
window is an unavailable `never_reported_in_window`, not a quiet zero.

A gap still has no attested meaning. Without the platform heartbeat it may be
quiet traffic or missing telemetry. The 400-day value is a retention ceiling,
not a coverage claim.

The brief says the 400-day slice rule may not apply because health has no slice.
Repository truth differs: Channel Hub declares the `channel` dimension for
`health.message-writes`. Those channel-sliced hourly rows retain 400 days (the
same as unsliced hourly rows). Phase 7 intentionally excludes every slice from
Verse-wide arithmetic.

## D — The Diagnostics rebuild

### D1. What changed

The server diagnostics envelope gained an additive `health` member. It is
authored in `operationalHealthDiagnostics.js`, not derived in React. Both a
successful read and the forced-read-failure path construct the same versioned
shape, so failure cannot bypass the three-state contract.

The Recipe Diagnostics sheet now contains, in order:

1. a platform coverage state;
2. the four fact-only current measurements;
3. declared per-signal failure/degradation/unavailability history;
4. recent typed `command.results` rows.

The old generic health-row field dump and the runtime Verse/recipe identity
readout were removed from this sheet. The window selector, shared read hook,
authorization, retry path, typed command outcomes, and request/response contract
remain.

There is intentionally no “health score,” colored grade, “uptime,” active
anomaly card, or claim sentence. The UI states “Facts only · no score or anomaly
claim.”

### D2. Tier decision

No `data-tier` branch was added. Diagnostics already requires
`verse.diagnostics.view`, granted to owners, built-in moderators, and any
authorized custom role; plain members and visitors do not receive it. The
backend route enforces the same shared capability. Exposing a weakened member
version would be a new transparency/authority decision, not a rendering detail,
so the existing operator surface is retained.

## E — The heartbeat

### E1. Existing-store decision

No existing table passes all three requirements: platform scope, durable tick
history, and trustworthy write/read authority.

- `verse_operational_events` and `verse_operational_rollups` require a real
  Verse and recipe generation. A synthetic Verse would corrupt the ownership
  model this program has preserved.
- `system_settings` is superficially platform-scoped, but the live security
  check found RLS disabled and `anon` granted SELECT, INSERT, UPDATE, and DELETE.
  A client-spoofable heartbeat is worse than none and cannot support a health
  claim.
- `platform_emergency_state` is a singleton with emergency-control semantics;
  repurposing it would conflate monitoring evidence with an operator switch.
- `event_consumer_cursors` is forced-RLS durable state with consumer-position
  semantics, not tick history. Reusing it would make “consumer progress” and
  “platform process coverage” one overloaded record.
- `agent_docs` is semantically unrelated and is not a monitoring evidence
  boundary.
- Config Core's worker registry is process-local and resets on restart.

The live proof for the tempting `system_settings` option was:

```text
relrowsecurity = false
relforcerowsecurity = false
anon SELECT/INSERT/UPDATE/DELETE = true/true/true/true
```

This was a read-only inspection. No grants or rows were changed.

### E2. Required semantics, without an unauthorized schema design

A trustworthy heartbeat would record immutable platform tick times on a fixed
clock, independent of Verse traffic, with enough deployment/process identity to
make multi-instance behavior explicit. A five-minute cadence is a reasonable
starting proposal: 288 ticks/day per writer, approximately 115,200 ticks over
400 days. This is platform-wide cost, not multiplied by the number of Verses.

The writer must be a scheduler armed after backend startup, not the request
observer. An in-process interval does continue through quiet traffic and leaves
a gap when the process is down; an external scheduler/monitor is stronger
because it can detect and report the outage while the application is
unreachable. Multi-instance semantics must be chosen explicitly before either
is built: “at least one application instance alive” and “every expected instance
alive” are different claims.

Diagnostics would read heartbeat coverage for its requested interval. A reader
with complete expected ticks could distinguish a quiet observed interval from a
telemetry-substrate gap. 5d's day-attestation rule should consume that evidence
only in a later authorized change, because changing its coverage rule changes
when its claim service speaks.

If the heartbeat is missing or its own read fails, coverage is
`unavailable` and every future rule requiring coverage must be withdrawn. It
must never become a healthy zero. This phase makes the current absence visible
in Diagnostics as:

```text
unavailable / platform_heartbeat_not_installed
```

### E3. Why implementation stopped

Persisting the above honestly requires a new secured platform-scoped store (or a
security/semantic redesign of an existing store), which is DDL and a critical
cross-program boundary. The Phase 7 brief says that if DDL is necessary, stop
and report why rather than designing or applying a migration. That instruction
was followed: there is no table artifact, timer, reader that invents coverage,
or live database mutation. Explicit schema authorization and a decision on
single- versus multi-instance meaning are required to continue §4.

## F — The gate

This section is the authorization gate. **No item below is implemented.**

### F1. What is detectable

| Candidate | Detectable now? | Supporting data and limit |
|---|---|---|
| Last dependency transition | **Yes, as a retained fact** | Latest whole-Verse dependency hour plus `current_unavailable`; it is “last observed,” not proven current |
| Failed-write/degraded-read counts | **Yes** | Exact `failed`/`degraded` sums over named stored rows; coverage remains unknown |
| Failure/degradation rate | **Arithmetically yes** | Numerator plus `events` denominator exist; 4xx is deliberately absent, and no rule is authorized |
| Deviation from the Verse's own history | **Possible after history exists** | 400-day hourly rows support a non-model baseline; production currently has zero rows |
| A signal stopped reporting | **No, as an active anomaly** | Quiet traffic and observer failure are identical; even a platform heartbeat proves the substrate ran, not that a traffic-driven signal was expected |
| Background-job, storage-capacity, config-invariant failure | **No** | No corresponding health emitter or canonical row exists |
| Latency breakdown | **No from rollups** | Request duration exists on raw events but is not folded into the health aggregate and raw retention is only 90 days |

### F2. Proposed score, if any

**Recommendation: do not build a scalar score.** A percentage would conflate
traffic volume, severity, stale dependency state, and coverage. With no
heartbeat and no scheduled probes, a “healthy” reading could assert only that
the retained rows contain few observed failures—not that the Verse or its
dependencies were healthy for that portion of time.

If a later phase needs a summary, retain a status vector made from the four
facts plus coverage instead of collapsing it into one number. Any summary that
depends on history must return `unavailable/insufficient_history` until its
minimum covered history exists. Given zero production rows today, that is every
Verse initially. There should be no default 100, neutral 50, or optimistic
green.

### F3. Proposed anomaly rules

These are candidates for review, not authorization:

| Proposed token | Threshold | Minimum history/coverage | Likely false positive |
|---|---|---|---|
| `dependency_last_observed_unavailable` | Latest dependency transition is unavailable | One trustworthy observation; no baseline. Do **not** call it active until a freshness/probe contract exists | A stale outage remains last observed because no relevant request later succeeds |
| `write_failure_rate_elevated` | In 24h: at least 5 failed of at least 20 observed writes, rate ≥20%, and ≥ max(2× baseline median, baseline + 10 percentage points) | 35 heartbeat-covered baseline days, excluding the current day | Low-volume burst, deployment/retry storm, or a deliberate maintenance window |
| `read_degradation_rate_elevated` | In 1h: at least 5 degraded of at least 20 observed reads and rate ≥20%; compare with the same own-history floor before speaking | 35 covered baseline days; complete current-hour coverage | One shared dependency outage can duplicate evidence across retries and routes |
| `expected_signal_absent` | No row for 3 consecutive covered days only when that signal reported on at least 28 of the preceding 35 covered days | Heartbeat installed; 35 covered days; explicit “expected traffic” qualification | Seasonal/intentional Verse quiet, archived content, or a route/recipe-generation change |

The last rule is the weakest and should probably be dropped. A platform heartbeat
can attest that the observer process ran; it cannot manufacture expected Verse
traffic. A scheduled signal-specific probe would be a different product and
should be designed as such.

### F4. What should not be built

- “uptime” for a Verse, because no availability interval or SLA exists;
- a scalar health score or grade from event counts;
- cross-Verse rankings or trained/hidden weights;
- a generic active-dependency alarm from an arbitrarily old last observation;
- a generic “signal stopped” alarm for a traffic-driven signal;
- per-channel service health. Channel-sliced message writes are useful
  attribution, but a degraded read/dependency outage should not be blamed on
  whichever channel happened to be open;
- background-worker, capacity, storage, or invariant claims without dedicated
  emitters;
- any score that says healthy, zero, or 100 when coverage/history is
  unavailable.

The gate remains closed pending owner authorization after the heartbeat storage
boundary is resolved.

## G — Verification

### G1. Phase 7 exit gates

| Verification | Result |
|---|---|
| `npm run test:command-panel-phase7` | **8/8 pass** — four reconstruction facts, latest dependency transition, never-reported state, no-observation-in-window, unavailable-bucket poison, malformed-field poison, real endpoint/PostgREST timestamp spelling, forced read failure |
| Phase 7 Playwright spec | **3/3 pass** — visible provenance/no claim, healthy observed zero versus never-reported unavailable, forced read failure unavailable/no zero |
| Targeted frontend ESLint | **0 errors, 4 warnings** — one existing Fast Refresh warning in `actionSheetBlock.jsx`, three in the shared telemetry primitive |
| Backend syntax checks | **Pass** for the new projection and modified service |
| Production build | **Pass**, 2,424 modules transformed; existing large-chunk warnings only |

The browser asserts the exact middle-clause failure mode: a dependency with a
last-observed available row renders `ok/0`; removing its retained rows renders
`unavailable/never_reported`, no value, and explanatory copy. The forced-read
backend test requires all four projected envelopes to be `unavailable/read_failed`
with no `value` property. The sheet's top-level forced-read path shows the same
reason and no numeric health element.

Heartbeat absence is visible as
`unavailable/platform_heartbeat_not_installed`. What remains unproven is actual
heartbeat coverage, because no trustworthy store exists and no writer was
authorized.

### G2. Prior-phase regression set

| Phase/suite | Result |
|---|---|
| Phase 0 execution contract | **149/149 pass** |
| Phase 0 + Phase 4 browser selection | **15/15 pass** |
| Phase 2 operations/isolation/freeze | **11/11 contract pass; freeze 8,676/8,676** |
| Phase 3 operational telemetry | **17/17 pass** |
| Phase 4 aggregate command | **Red after 6 initial passes — audit mismatch:** expected confirmation actions omit Phase 6 `ROLE_DELETE` |
| Verse Resources, run separately | **130/130 assertions reported**; the known lingering Supabase client kept the process open, so it was interrupted after the passing summary |
| Phase 5a | **34/34 contract; 16/16 PostgreSQL proof** |
| Phase 5b | **37/37 contract; 15/15 PostgreSQL proof** |
| Phase 5b.1 | **24/24 contract; 15/15 PostgreSQL proof**; transient Supabase DNS/connect warnings occurred in exercised failure paths |
| Phase 5c | **43/43 contract; 21/21 PostgreSQL proof** |
| Phase 5d | **36/36 pass** |
| Phase 6 | **37/37 contract; 7/7 parity with 61,440 paired assertions; 51/51 authority contract** |
| Full authority matrix | **6/6, 3,024 panel/server comparisons over 1,008 mountable cases** |

The Phase 4 mismatch is a stale test expectation, not a behavior regression:
Phase 6 deliberately added `ROLE_DELETE` to the same confirmation boundary. It
was not edited inside Phase 7 because that would be an unrelated backend-test
change and the report must distinguish an audit mismatch from a product defect.

### G3. Known reds and current-worktree facts

Full frontend lint currently reports **23 errors and 85 warnings**, not the
brief's stated eight-error baseline. The errors are in unrelated Collection
Atlas, aesthetic profile, owner setup, feed, Verse context, visuals, and Vite
configuration files. Phase 7's new Diagnostics component is clean under the
targeted invocation; the only warning in a touched integration file is the
existing Fast Refresh export warning in `actionSheetBlock.jsx`. With the shared
dirty worktree, this report does not claim the broad lint count is unchanged—
only that the scoped Phase 7 files add no lint error.

The brief's separately documented Showcase/Design Studio known reds were not
repaired or re-baselined. They are outside this phase.

### G4. Live and unproven

The live database inspection was read-only. It established zero telemetry rows
and the insecure `system_settings` grant shape; it did not manufacture a health
event. Browser evidence uses the real hook and rendering code with fixture-only
transport. The server contract uses the real service projection and production
PostgREST timestamp spelling (`+00:00`).

Still unproven or deliberately absent:

- a real authenticated request-to-live-rollup-to-panel round trip for Phase 7;
- real history, because production has no operational rows;
- platform heartbeat storage, writer, multi-instance semantics, and missing-beat
  evaluation;
- any score or anomaly behavior;
- the member/visitor panel, because Diagnostics remains operator-authorized.

## H — Findings

1. **The brief's “Diagnostics today” snapshot predates Phase 4.** Hydrated counts
   and recipe helper composites were already gone. Phase 7's actual rebuild was
   from canonical raw health rows to a canonical server projection.
2. **Health is not universally unsliced.** Channel Hub explicitly slices
   `health.message-writes` by resolved channel. Verse health facts must filter to
   `verse/all`, which the implementation and tests enforce.
3. **The 1,095-day daily retention headline does not apply to health.** Health
   folds only to hourly rows and therefore has at most 400 retained days.
4. **`current_unavailable` is not current availability.** It is the last event's
   state inside one stored hour; across history Phase 7 can honestly say only
   “last observed unavailable.”
5. **“Never reported” is bounded by retention.** After 400 days, the store cannot
   prove all-time absence. The UI and report use “no retained observation.”
6. **The most tempting existing heartbeat store is not trustworthy.** Live
   `system_settings` has RLS disabled and anonymous DML grants. Using it would
   let a client forge or erase the evidence behind a health claim.
7. **The brief's “no migration expected” premise is wrong for the heartbeat.**
   Existing Verse-scoped rows can build honest reporting, but the first
   platform-scoped durable evidence needs a secured boundary that does not exist.
8. **A platform heartbeat does not by itself prove a traffic-driven signal was
   expected.** It distinguishes platform coverage from platform outage; it does
   not turn a quiet Verse into a stopped reporter. Signal-specific liveness
   would require a declared expected cadence or scheduled probe.
9. **Production currently supplies no behavioral sample.** Zero events and
   rollups mean thresholds cannot be tuned from real Verse behavior and every
   historical claim would begin in insufficient-history state.
10. **The Phase 4 aggregate suite has drifted behind Phase 6.** Its confirmation
    snapshot needs a separately authorized audit repair for `ROLE_DELETE`; the
    product boundary and Phase 6 suites are green.
11. **Phase 8 must preserve the projection boundary.** A terminal may render the
    same versioned `health` object, but it must not recompute aggregates, infer a
    missing signal as zero, or invent a score while this gate is closed.

## Files

### Added

- `backend-logic/verseArch/operationalTelemetry/operationalHealthDiagnostics.js`
- `backend-logic/tests/commandPanelPhase7.contract.mjs`
- `rora-frontend/src/blocks/features/commandPanelDiagnostics.jsx`
- `rora-frontend/tests/visual/command-panel-phase7-health.spec.ts`

### Modified for Phase 7

- `backend-logic/verseArch/operationalTelemetry/operationalTelemetryService.js`
- `backend-logic/package.json`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `rora-frontend/src/blocks/features/commandPanelTelemetry.jsx`
- `rora-frontend/src/commands/__harness__/OperationalTelemetryHarness.jsx`
- `rora-frontend/src/verse-channel-hub.css`

The repository was already heavily dirty with Phases 0–6 and unrelated product
work. Those changes were preserved; no unrelated file was reverted or cleaned.
