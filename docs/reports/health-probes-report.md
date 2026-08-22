---
doc_key: health_probes_report
title: Command Panel V2 — Phase 7.2 Probes, Latency and Closeout
date: 2026-08-21
status: complete
---

# Command Panel V2 — Phase 7.2 Probes, Latency and Closeout

## Disposition

Diagnostics is a monitor. A scheduled check runs on a fixed clock against the
four shared substrates every Verse health signal actually rests on; a dependency
that recovered is reported as recovered without waiting for a user to touch it; a
Verse that crawls is distinguishable from one that is fine; and nothing the probe
does can make a Verse look busier than it is, because probe observations are not
in the table any Verse rate is computed from.

| Item | Status | Result |
|---|---|---|
| Recon (§2) | **Reported** | 21 signals classified; 4 distinct probeable substrates; the fold's discards enumerated; both cost models measured |
| Probes (§3) | **Built, applied, live-smoked** | `platform_probe_observations`, append-only, 300s slots, 90-day retention, in-process runner wired in `server.js`, external entry point, retention on the existing prune |
| Write probe (§3.2) | **NOT built. Design reported, awaits authorization** | §B4. Nothing in this phase writes anything a member could see |
| Freshness (§3.4) | **Built** | Declared maximum observation age per target, `stale` named as stale, a fourth claim that may say *now*, and R1 superseded by name when a fresher check contradicts it |
| Storage (§3.5) | **Own store, and the constraint is structural** | A coordinate would have put probe rows *inside* `('verse','all')`. There is no join that could dilute a rate denominator |
| Latency (§4) | **Folded** | Exact per-hour p50/p95/max plus a summable total; the measurement is the worst hourly p95 and names its bucket; `summable: false` travels on it |
| L5 (§5.1) | **Deleted** | `upsertMembership` is gone |
| L7 (§5.2) | **Fixed — and the brief's premise was wrong** | The live CHECK already refused `"everyone"`; the real defect was a 500 for a client mistake. Allowlist added, 400 with the field named, fail-closed floor unchanged |
| L8 (§5.3) | **Built** | `postingRestriction` + expiry, additive on both wire contracts, rendered from the member's side |
| L4 (§5.4) | **Writer built — and deletion was measured to be the *more* expensive option** | §E4. `enabled` now has a recipe-level writer with a structural guard; the freeze did not move |
| `unlisted` (§6) | **Surfaced, NOT taken** | §F. Cost both ways, a recommendation, and one finding worse than the brief's: an unlisted Verse is **labelled "Public"** in Browse |

**Three defects were found by running things rather than by reading them**, and
all three were in this phase's own new code. They are §H1–H3.

---

## A — Recon

### A1. What a probe could actually reach, per signal

The seven catalog recipes declare **21 health signals** — one `write`, one
`read`, one `dependency` each. Measured from the vocabulary rather than quoted.

| Kind | Count | Probeable? | What a probe would have to touch |
|---|---:|---|---|
| `write` | 7 | **No** | A write probe has to write something, into a real Verse, that a real member could see. §3.1, and §B4 |
| `read` | 7 | **Yes** | Every declared read path is a database read. None fetches an object inline — a signed URL is minted from row metadata |
| `dependency` | 7 | **Yes** | The database, plus the object-storage buckets the `/resources` and media paths mint URLs from |

Reduced to distinct questions, the 21 signals rest on **four** substrates:

| Target | Substrate | What the probe does | Bound signals |
|---|---|---|---|
| `database.primary` | database | bounded `select … limit 1` through the same PostgREST client the runtime uses | all 7 reads, all 7 dependencies |
| `storage.media` | object storage | `list` on an unoccupied prefix of `rora-media` | reader, showcase, discovery, atlas dependencies |
| `storage.private` | object storage | same, `rora-resource-private` | the same four |
| `storage.attachments` | object storage | same, `channel-hub-attachments` | `channel_hub.realtime-dependencies` |

**A measured finding that changes one binding.** `channel_hub` declares
`realtime-dependencies`, and **nothing in this product subscribes to Supabase
realtime**: `rora-frontend` contains zero `supabase.channel(` call sites, and the
`supabase_realtime` publication's five tables (`dm_messages`, `main_messages`,
`connector_activity`, `user_verse_activity_events`, `friend_activity_events`)
include no Channel Hub table. The signal's declared health paths are the chat
HTTP paths, so what it observes is "the chat path answered". It is bound to the
database and the attachment bucket, and it is **not** given a pretend realtime
substrate to check.

Two more limits, stated where they are decided rather than in prose:

- The database probe reads **the monitoring plane's own table**. A bounded select
  that returns zero rows still proves the database and PostgREST answered, so
  there is no reason to read a member-facing table to learn it. It therefore
  proves the service-role path is up; it does **not** prove any particular
  product table's grants or policies are intact.
- The storage probes list a prefix **no upload can occupy**. A green check
  reads nothing about any member's files.

### A2. What already probes something, and what was left alone

7.1 §A5 did this for health readers and found narrower vocabularies worth leaving
in place. The same is true here, and this phase built a second answer for exactly
one of them.

| Existing surface | What it answers | Kept, because |
|---|---|---|
| Platform `GET /health` | Supabase, session store and Redis **at request time** | It is a load-balancer probe. It retains nothing, is not Verse-scoped, and cannot close a historical gap. This phase **does not** duplicate its Redis or session-store checks — neither is bound to a declared Verse health signal |
| Config Core `getPublicWorkerHealth()` | its own workers' last start/success/counts | **Process-local.** An in-memory `registry` that resets on restart, so it cannot attest continuity by itself |
| Embed worker `GET /health` | model loaded, device, db configured | A separate service with its own liveness, retained nowhere |
| Service outlet `boundaryHealth` | whether a declared service boundary is caught up, throttled, lagging | A binding's posture, not a substrate's |
| Moderation / analytics service results | queue, classifier and result facts | Describe the work, not the dependency |
| Design Studio binding states | whether a contract is eligible, bound, incompatible | Does not probe the rendered runtime |

The overlap with `/health` is deliberate and one-directional: this phase probes
the **database and object storage** because declared Verse signals rest on them,
and probes **neither Redis nor the session store**, because no declared signal
does.

### A3. What raw events carry that the fold discards

A raw event has eighteen columns. `foldOperationalEvents` kept six things:
`events`, the per-outcome counts, `unique_actors`, `last_successful_at`,
`last_failure_at`, `current_unavailable`; the rollup row adds `sample_count`,
`first_event_at`, `last_event_at`.

| Discarded | Consequence | This phase |
|---|---|---|
| `duration_ms` | Phase 7 §F1: a Verse that works but crawls read as perfectly healthy, and raw retention is only 90 days so the evidence expires | **Folded.** §D |
| `metadata.status` | 500 and 503 are indistinguishable in a rollup — a dependency outage and an application bug fold identically into `degraded` | **Not folded.** §H4 |
| `metadata.method` | Recoverable from the signal kind; nothing lost | Left |
| `event_value` | Always null on health events | Left |
| `correlation_id` | Set only when a caller supplies `x-request-id`; a retry storm is not reconstructible without it | Left; §I |
| `actor` identity beyond the count | By design — a rollup is not an audit stream | Left |
| `id` / `event_seq` | Positional, not analytical | Left |

And the gap that is not a discard: **4xx never becomes a health event at all**, so
a broken client contract producing four-hundreds all day is still silent. Phase 7
made that choice deliberately and it is unchanged here; it is in the closing
ledger.

### A4. Cost, both ways, measured

Live census on 2026-08-21: **64 Verses, 51 active recipe instances** (reader 17,
channel_hub 16, showcase_wall 11, open_hours 4, hearth 1, collection_atlas 1,
discovery_loop 1) and 1 archived.

| | Platform-wide (built) | Per-recipe-instance (rejected) |
|---|---:|---:|
| Probe runs per cycle | **4** | **127** |
| Substrate calls per day | **1,152** | **36,576** |
| Rows per day per writer | **1,152** | **36,576** |
| Rows at 90-day retention | **103,680** | **3,291,840** |
| Distinct questions answered | 4 | 4 |

The per-instance figure is the union of each recipe's bound targets across its
three signals, summed over live instances. **It is 32× the cost for the same four
answers**, which is §3.3's point stated in numbers: probing a platform-level
dependency once per Verse is 51 probes answering one question.

The read side is bounded by the declaration rather than the fleet: every
diagnostics request performs **four `limit 1` lookups**, the same four for every
Verse, however many Verses exist.

### A5. What a probe must never do, and how each is prevented

Not managed by care — prevented by what the module is allowed to contain, and
asserted by a test that reads the literal source.

| §2.5 prohibition | Prevented by |
|---|---|
| Write content a member could see | No write runner exists and `PROBE_SUBSTRATE` has no member that would need one |
| Mutate state | The runners contain no `.insert(`, `.update(`, `.upsert(`, `.delete(`, `.remove(` or `.upload(` — asserted against the file's own text |
| Consume a rate limit a real user needs | The runners speak to the substrate directly through the service-role client. No express route, no rate limiter, no session, no CSRF token |
| Trigger a notification | Nothing here touches a notification, inbox or activity table |
| Appear in an activity feed | Same |
| **Emit `activity.request`** | **The trap, and the answer is structural.** `operationalTelemetryObserver` observes *express responses*. A probe that spoke to its own backend over HTTP would be observed, would emit `activity.request`, and 5d's baselines would learn the probe. So no probe module imports anything from `operationalTelemetry/`, and none makes an HTTP request to this application — both asserted from source, and both measured live (§G) |

---

## B — Probes

### B1. The three kinds, and the asymmetry is on the surface

**Read probes are safe** and **dependency probes are safe**: they touch something
and observe whether it answered. **Write probes are not**, and there is no safe
universal answer to "can this Verse accept a post" that does not involve posting.

The design does not merely record that asymmetry — it **renders** it. Every
measurement carries its own `freshness` qualifier, and the write measurements
carry `not_probed / write_probe_not_authorized` with the sentence
*"Write health remains traffic-only: a write probe would have to write something
into a real Verse that a real member could see, so none was built and none is
implied by the checks that were."*

That is per-measurement rather than a banner because the write measurements sit
next to the read ones. A green scheduled check three centimetres from
`Failed writes observed` is exactly how an owner infers something nobody claimed.

**Two reasons, one token.** A `write` signal is unprobed *by decision*
(`write_probe_not_authorized`); a non-write signal the binding does not name is
unprobed *because of a gap* (`probe_binding_undeclared`). Collapsing them would
let a recipe added later present as "we deliberately don't check writes", which is
how a declaration silently stops covering what it declares. A contract test
asserts every one of the 21 signals is named in the binding, and that the binding
names nothing the catalog does not.

### B2. Scope and cadence

**Platform-wide, with Verse-scoped assertions.** §A4 is the justification. The
honest consequence is named once, in `PROBE_CLAIM_TEXT`, and it is the only
sentence a surface may render for it:

> *A scheduled check confirms that the shared substrate this signal depends on
> answered. It is not a claim that this Verse's own content, path or permissions
> were exercised.*

That is the analogue of 7.1's `at_least_one_instance`: a real claim, with the
stronger reading refused out loud rather than left available.

**300s cadence**, matching the heartbeat so one clock explains both. The
scheduling shape follows 7.1's precedent exactly — `setInterval`, `unref`,
idempotent start/stop, wired in `server.js` beside the other four schedulers,
wrapped so a failure cannot affect request serving — plus `npm run probe:tick`
(`scripts/runPlatformProbe.mjs`) as the durable external entry point.

`degraded` is a real outcome, not a soft `unavailable`: a substrate that answers
past its declared `slowMs` has said something an owner can act on before it stops
answering. Each target also runs under a **hard 5s deadline**, so one hung
substrate cannot hold the other three hostage and drift the whole cadence.

### B3. What was built

| | |
|---|---|
| `platform_probe_observations` | One row per (declared substrate, scheduled slot, writer). Append-only by grant — `service_role` holds SELECT/INSERT/DELETE and **no UPDATE**. RLS on, zero policies, `anon`/`authenticated` holding nothing |
| Slot identity | `tick_at` is floored to cadence and a CHECK enforces it, so a retry, a double-armed timer or a clock nudge is idempotent |
| Three-state in the schema | `(outcome = 'available') = (reason is null)`, enforced by CHECK. An observation can never be simultaneously fine and explained, or broken and unexplained |
| Retention | **90 days**, and shorter than the heartbeat's 400 deliberately — see §C3 |
| Runner | In-process, plus an external entry point. One cycle records each target **separately**, so one substrate's write failure does not discard the three that succeeded |
| Reader | Four bounded `limit 1` reads, evaluated by a pure freshness evaluator. Never throws; a failure degrades to `read_failed` per signal and withdraws the rule that depends on it |

**Migration record.** `2026-08-21_platform_probe_observations.sql`, sha256
`0a5b92cf5e8aca4f9678764b6e9767dafe5824ad98a72bea2297df7eb52a5cbf`. Applied
2026-08-21. Eight witness tables unchanged. Verified by catalog read-back **and**
by writing every row shape the design depends on inside a rolled-back
transaction, proving the seven the schema must refuse:

```text
✓ two targets and two writers coexist at ONE slot — {"rows":3,"writers":2,"targets":2,"slots":1}
✓ the SAME target at the SAME slot from the SAME writer is idempotent
✓ an UNFLOORED wall clock is refused                                  (23514)
✓ `available` WITH a reason is refused — three-state, in the schema   (23514)
✓ `unavailable` WITHOUT a reason is refused                           (23514)
✓ an outcome outside the closed vocabulary is refused                 (23514)
✓ a malformed probe key is refused by format                          (23514)
✓ a negative latency is refused                                       (23514)
✓ retain_until before the tick is refused                             (23514)
✓ service_role's grant list contains no UPDATE
✓ there is NO verse_id column — a probe cannot pretend to be Verse-scoped
✓ the smoke left nothing behind — 0 rows
```

`scripts/smokePlatformProbe.mjs full` then drove **the real runners against the
real substrates, the real row builder, the real model through real PostgREST and
the real freshness evaluator**: **26/26**, and `platform_probe_observations` back
to 0 rows. All four substrates answered in 270–500ms.

### B4. The write probe — designed, and stopped for authorization

§3.2 asks for the design and a stop. This is the design; **nothing was built.**

| Question | Answer |
|---|---|
| **What is written** | One message into one channel of one Channel Hub Verse — the only recipe whose write path has a natural low-value unit. Reader and Showcase writes are *publications*; Hearth and Open Hours writes are *prompts and cadences*. There is no low-value write in five of the seven recipes |
| **Where it is visible** | In a real channel, in a real room, in the wall summary, the dock activity stream, every member's unread count, and the last-message preview |
| **Who can see it** | Every member with read access to that channel |
| **Cleaned up?** | It would have to be deleted immediately. `verse_chat_messages` supports removal, but the message is **already in flight**: realtime is not used, yet the wall summary and dock are polled, so a member whose poll lands between write and delete sees it |
| **When cleanup fails** | A probe message survives in a real conversation with no owner and no author a moderator can act against. At 288 cycles/day one failure per thousand is a message every three days |
| **What it emits downstream** | This is the disqualifying half. A message write emits `content.created`, which the moderation scheduler consumes; it moves `entity.messages.count`; it stamps a **channel coordinate** on `health.message-writes`, so 5c's per-channel slices acquire traffic nobody sent; and it moves `activity.requests` if it is issued over HTTP. A probe that avoids the observer by writing at the model layer is then **not testing the write path** — it is testing the model, which the database probe already covers |

**Recommendation: do not authorize it in this shape.** A write probe that is safe
enough to run is not exercising the thing that would break, and one that exercises
the real path is visible to members and pollutes four downstream surfaces. If
write health must be actively checked, the honest shape is a **dedicated probe
Verse** — a real Verse with no members, owned by the platform, probed end-to-end
over HTTP — which is a product decision (it appears in listings, counts, and the
Verse census) and a separate authorization.

Until then, **write health is traffic-only and the surface says so by name.**

---

## C — Freshness

### C1. The contract

| | |
|---|---|
| Declared maximum observation age | **900s per target** — three cadences. Tolerates one missed cycle plus scheduler jitter without tolerating an hour of silence. Declared **per target**, so a genuinely slower substrate can widen its own tolerance without widening everyone's |
| Fresh | Every bound substrate answered within its own declared maximum age |
| **Stale, by name** | `probe_observation_stale`. The substrate verdict is **withheld**, because a stale set of observations still describes something and calling it the substrate's current state is the overclaim this file exists to bound |
| Never ran | `probe_never_ran` — the absence of a check, not a failed one |
| Read failed | `probe_read_failed` — the store could not be consulted |
| Not probed | `write_probe_not_authorized` (a decision) or `probe_binding_undeclared` (a gap) |

**A signal is only as fresh as its oldest bound substrate.** A dependency resting
on the database and two buckets is not current because the database answered a
minute ago; it is current only when everything it rests on did. Asserted with a
mixed fixture where two of three answered recently.

### C2. What the wording may now say, and what it still may not

Phase 7 forbade the word *active* "until a freshness or probe contract exists".
It exists — for a signal whose targets are fresh, and for no other signal — so
the wording changed **only** where the fact supports it.

- **R1 `dependency_last_observed_unavailable` is unchanged.** It rests on traffic,
  which arrives when a user happens to arrive. Its text still says *"was last
  observed unavailable"* and a test still asserts the words *active*, *is down*
  and *currently unavailable* appear nowhere in it.
- **R4 `dependency_probe_unavailable` is new, and it is the only rule allowed to
  say *now*.** Its text says *"as of the most recent scheduled check"*, it carries
  the observation's age and the declared maximum age as sibling three-state
  values, and it cannot be evaluated at all unless every bound substrate is
  fresh. The tense is earned rather than asserted.
- Its false positive travels on the claim, rendered under it: *"The check reaches
  the SHARED substrate, not this Verse's own path… It is also platform-wide, so
  every Verse resting on the same substrate will report it at once — one
  incident, not many."*

**R4 is evaluated before the no-observations short circuit**, and that ordering is
the point of the phase. §0.2's first consequence was that a quiet Verse and a
broken Verse look identical, and a Verse with zero retained health rows is the
quietest one there is. Every traffic-derived rule has nothing to be about; a
scheduled check does not need anyone to have visited.

### C3. Supersession — the real prize

7.1 §E1's caveat was that a dependency which recovered "can stay in this state
indefinitely". It no longer can.

When every substrate bound to a signal answered **after** the traffic observation
that flagged it, and did so within its declared maximum age, R1 is **withheld by
name**:

```text
dependency_last_observed_unavailable — superseded_by_fresh_probe
  a scheduled check reached every affected substrate at 2026-08-21T11:59:00.000Z
```

It is withheld, not silently dropped, because the panel renders withheld rules by
name — so an owner can tell a rule that had nothing to say from one that was
contradicted. `provenReachableSince` compares against the **earliest** bound
observation, so a signal resting on three substrates is superseded only when all
three answered since. A stale probe does not supersede; a probe older than the
traffic observation does not supersede; a probe that answered `unavailable`
corroborates rather than supersedes. All four asserted.

### C4. Retention, and why 90 rather than 400

7.1 §H6 established that coverage cannot be retained for less time than the rows
it qualifies. **That rule does not bind here**, and the difference is worth
stating rather than assuming: the heartbeat qualifies a *historical window* — was
every hour of the last 30 days observed? — while a probe attests the *freshness
of its latest observation*. Nothing reads probe history to qualify a 400-day
measurement, so retaining less of it makes nothing unknowable. 90 days matches
the raw-event retention and holds the cost at 103,680 rows per writer, the same
order as the heartbeat's 115,200.

---

## D — Latency

### D1. The statistic, and why it survives a fold honestly

The fold holds **every event in the bucket in memory**, so a percentile computed
there is exact — not sampled, not estimated, not merged from sketches.

- **A mean hides the tail**, and the tail is what a user experiences. Measured on
  a fixture hour of 180 requests at 10ms and 20 at 8s: the mean is **809ms**,
  which reads as a slightly slow hour; the p95 is **8,000ms**, which reads as the
  thing members are complaining about.
- **Nearest rank, no interpolation.** An interpolated percentile is a number no
  request ever experienced, and every value this program reports has to be
  traceable to something that happened.
- `duration_total_ms` is folded beside it **because it is the only summable
  latency quantity**. Having it means nobody has to reach for the p95 to do
  something a p95 cannot do.

**And the honest limit of a percentile is recorded where it is computed.** At
twenty samples the 95th percentile *is* the nineteenth value, so one eight-second
request in twenty does not move it at all. That is arithmetic, not a defect — it
is why `duration_max_ms` is folded beside it and why the measurement carries the
same hour's maximum. A single outlier is a maximum; a percentile is what happens
when the outliers stop being outliers. Both behaviours are asserted.

### D2. Where it is refused as non-summable

The fifth measurement is **the worst hourly p95 in the selected window**, over the
read signals.

- A **max over buckets is a selection, not an aggregation.** "The worst stored
  hour in this window had a p95 of X" names one real bucket and one real
  statistic computed from every event inside it — reconstructible from a single
  stored row, which is the property every claim in this surface has to have.
- The source carries `summable: false`, `reduction: "max_of_hourly_p95"`,
  `percentileMethod: "nearest_rank"` and `atBucket` — so *"which hour was that?"*
  is answerable from the payload rather than by re-querying.
- A contract test walks the whole payload and asserts that **every** object
  carrying a percentile either *is* one UTC hour or names the one bucket it came
  from. There is no window-wide percentile anywhere.
- The measurement is over **read signals only**. A write's duration and a read's
  duration answer different questions and one number covering both is
  attributable to neither. Writes are not invisible: every signal's per-hour p95
  rides on its own history series.

### D3. Three-state, and what an absent number means

| Situation | Answer |
|---|---|
| An hour with samples and a p95 | `ok` with the value |
| An hour with **no measured duration** | `unavailable / no_latency_observed`. Not a fault — and it is what **every rollup written before this phase** reports, because they carry no duration fields at all |
| An hour that counted samples and lost its statistic | `unavailable / not_computed`. That *is* a fault |
| An **unavailable** bucket anywhere in the window | Poisons the measurement, exactly as it poisons the counters. An unreadable hour might have been the slow one, so a max computed around it is a floor wearing a total's clothes |

`duration_samples` is a count field and reads `ok/0` honestly. The four
statistics are **not** count fields, so an absent one reads
`unavailable/not_computed` rather than `ok/0` — a p95 of zero would say every
request was instantaneous.

---

## E — Ledger items

### E1. L5 — `upsertMembership` (§5.1)

**Deleted.** Zero callers anywhere in the repository, tests included, measured
before removal. It upserted `status: "active"` on conflict, so the first caller it
gained on the join path would have silently reactivated a banned membership while
the real join path explicitly raises. A latent trap next to a correct
implementation, where the next person needing "add a member" would plausibly
reach for the shorter one. A warning comment would have been one more thing to
read and not the thing that stops it.

### E2. L7 — `patchVerseChannel` (§5.2), and the brief's premise is wrong

§5.2 says an owner PATCHing `write_policy: "everyone"` *"silently makes the
channel owner-only"*. **Measured live, that is not what happens.**
`verse_chat_channels` already carries three CHECK constraints:

```text
write_policy_chk   CHECK (write_policy IN ('members','mod','owner'))
read_policy_chk    CHECK (read_policy  IN ('members','mod','owner'))
posting_mode_chk   CHECK (posting_mode IN ('free','announcements'))
```

So `"everyone"` is refused by the database with 23514, the row never changes, and
what the owner gets is `patchVerseChannelHandler`'s catch-all: **HTTP 500,
"Failed to update channel", naming no field.**

The defect is real and it is a different defect — a client mistake presenting as a
server error — and the repair is the same allowlist, worth more rather than less.

- `VERSE_CHANNEL_POLICY_VALUES` holds the exact live CHECK vocabularies.
- `patchVerseChannel` **throws a typed error** rather than dropping the field.
  Silently ignoring it would be the brief's own complaint in a new place: a 200
  with the old policy, and an owner who believes they changed it.
- The handler maps it to **400 naming the field and the vocabulary**.
- **`channelPolicyAllows` is deliberately unchanged.** It still returns false for
  anything it does not recognise, so a value that reaches storage some other way
  still denies rather than permits. Asserted for six inputs including `null` and
  `""`. The allowlist is the gate at the door; fail-closed is the floor under it,
  and this adds the first without removing the second.

### E3. L8 — the composer names the restriction (§5.3)

7.1 costed it at four files and one enum. **Built**, at seven files and one enum —
the two wire contracts, the shared resolver, both recipe services, and the
frontend label plus its five render sites.

- `CHANNEL_POSTING_RESTRICTION` = `channel_policy | muted | role_cannot_post`.
- `resolveChannelPostingRestriction` decides; **`resolveChannelPostingState` is
  now a projection of it**, so the bare token and the reason cannot disagree
  about whether someone may post. Asserted across four cases *and* against the
  literal source of the projection.
- Both contracts widened **additively and optionally**. `postingState` is
  unchanged, so a client that ignores the new fields behaves exactly as before.
  `.optional()` is not laziness: a restriction only exists when `postingState` is
  `read_only`, and an enabled composer carrying `restriction: null` would invite
  a reader to branch on a field that is always null on the happy path. Both
  services **omit** the fields rather than nulling them.
- `postingRestrictedUntil` is present **only for a restriction that expires**. Its
  absence on a muted summary means the expiry could not be read, not that the
  mute is permanent.
- The member reads *"You're muted until Aug 21, 4:00 PM"* instead of *"Read-only"*.
  Prose lives in the frontend, chosen by token — the server sends a token, never a
  sentence. An older payload with no token **degrades to exactly what it said
  before**, not to nothing.
- The **accessible name** carries it too. A screen-reader user hearing only
  "Read-only" is precisely the member this repair is for.

One thing fixed on the way: `ChannelPolicyTags`'s compact form compared the label
against the literal string `"Read-only"`. It was already fragile and would have
silently rendered "no posting" for every restriction the moment labels gained a
reason — a chip contradicting the chip beside it. It now branches on
`postingState`.

### E4. L4 — `runtime.commandPanel.enabled` (§5.4)

**Decision: give it a writer.** The brief says to take the cheaper option and
deletion is *not* the cheaper one — measured, not estimated.

**The brief's "both readers" is an undercount. There are eight read sites across
six frontend files**, plus three things it does not mention:

| Deleting the readers would cost | |
|---|---|
| 8 read sites | `verseNav.jsx` ×4, `commandRegistry.js` ×2, `commandPanelBlock.jsx`, `selfVerseCommandLauncher.jsx`, `SwitchboardRuntime.jsx` |
| `COMMAND_REASON.PANEL_DISABLED` | Orphaned in a closed vocabulary |
| A frontend smoke assertion | `commandPanel.smoke.mjs` asserts the disabled path returns `[]` |
| **Half the certification matrix** | The freeze's `panelEnabled: [true, false]` axis is **1,512 of its 3,024 declared cases**. Those are not dead code — they are frozen evidence that the disabled branch behaves correctly, and deleting the readers would force regeneration of `matrix-summary.json`, the one baseline the freeze exists to protect |

**And an owner-facing writer is worse than either.** The compiler path that emits
this field emits **self-verse manifests exclusively** (`blockMode: 'self_verse'`
is hardcoded), and on a self-verse:

- `verseNav.jsx` seals browser Back and re-parks the guard on every popstate;
- `commandPanelBlock.jsx:327` holds the **only** `EXIT_VERSE` control in
  self-verse chrome — the other three live in the main shell drawer, the main
  navbar and the aesthetic phone topbar, none of which mounts there;
- `selfVerseCommandLauncher.jsx:165` returns `null` when the panel is disabled,
  and Cmd/Ctrl+K opens the same refused panel.

**So `enabled: false` on a self-verse means a member with no way out.** That is
not a capability an owner would want; it is a footgun with a settings row.

**What was built:** `resolveCommandPanelEnabled({ recipe, blockMode })`. A recipe
may declare `commandPanel: { enabled: false }` in the catalog — the use the
original slot comment named — and the resolver **refuses the opt-out for any
manifest whose block mode seals Back**, loudly, so a recipe author who opts a
sealed surface out sees it in the logs rather than getting a silently ignored
declaration. The guard is structural, not advisory.

Cost: ~40 lines in one file. **The freeze did not move: 8,676/8,676, no diff**,
because no recipe declares the field and every emission is still `true`.

---

## F — The `unlisted` decision — surfaced, not taken

**Re-measured live on 2026-08-21: `invite_only` 50, `unlisted` 8, `public` 6, of
64 Verses.** Unchanged from 7.1's count; the drift 7.1 recorded (six → eight)
has not continued this week.

### F1. What is true today

- **The one real access gate branches only on `invite_only`.**
  `verseService.js:7384` checks for an active membership when `visibility ===
  "invite_only"` and lets everything else through. An unlisted Verse is **as open
  at the door as a public one**.
- **It is worse than "no listing filter honours it".** `VersesSection.jsx:181`
  puts everything that is not `invite_only` into the "available now" rows, and
  the status label at line 1619 falls through to **"Public"**. An owner who chose
  *Unlisted — "Anyone with the link"* gets a Verse **listed in Browse and
  labelled Public**. That is a stronger statement than the brief's and it is the
  one that matters for the decision.
- **Two services already treat it as not-public**, branching on `=== "public"`:
  `resourcePackService.js:94` (`verseAccessAllows`) and
  `roraSupportCatalog.js:715-725` (verification attachment).
- **It is offered in five places**: `VerseCreatorFlow.jsx` and
  `VerseGenerateFlow.jsx` (*"Anyone with the link"*), `translationRoutes.js:138`,
  `controlTaxonomy.js:60`, and the compiler's `VALID_MANIFEST_PRIVACY`. The
  translation gate plans for all three recipes emit `privacy: "unlisted"`.

### F2. Cost of implementing it

| Change | Files | Note |
|---|---|---|
| Listing filter honours it | `VersesSection.jsx` (2 filters + 3 label sites), and any server-side browse query | The label must stop saying "Public" — this is the user-visible half and the smallest honest fix on its own |
| Door gate stays open by design | `verseService.js` ×2 | "Anyone with the link" means the door stays open. No change, but it must be *decided* rather than inherited |
| Share/OG surfaces | Share architecture, preview cards | An unlisted Verse should not be indexable; today nothing distinguishes it |
| Search / explore exclusion | Explore seeds, aesthetic search | Needs an audit — not surveyed here |
| Certification | A `visibility` axis in the access matrix | Currently unmodelled |

**Estimate: one focused pass**, and the listing filter plus the label is perhaps a
quarter of it and delivers most of the promise.

### F3. Cost of removing it

| Change | Note |
|---|---|
| Remove from the two creator flows, the translation route, the control taxonomy, the compiler enum and `BUILDER_PRIVACIES` | Six declaration sites, mechanical |
| **Migrate the 8 live Verses** | The real cost, and it is a product decision, not a data one. → `public` matches what Browse already shows them as and what the door already does, and is a **visible downgrade of a promise their owners were given**. → `invite_only` matches the words "anyone with the link" least of all and would **lock out** anyone currently relying on a shared link |
| Gate plans | Three recipe gate plans emit `privacy: "unlisted"` and would need a replacement value |

### F4. Recommendation

**Implement the listing half; do not remove it.** The population is 8 and growing
slowly, the promise made in the UI ("Anyone with the link") is *already* satisfied
by the door, and the only part that is actually broken is that the Verse is
**listed and labelled Public** — which is the opposite of what the owner chose and
is a privacy statement rather than a feature gap. That repair is small,
user-visible, and needs no migration.

Removing it would force a migration where **both destinations break a promise**,
which is a worse outcome than the defect.

**Not taken. This is the owner's call.** It also still blocks Phase 6's
recommendation to ship a visibility control, which is restated here so it is not
forgotten: a control that offers three values of which one does nothing is the
same shape as slow mode.

---

## G — Verification

### G1. §8's clauses

| Requirement | Result |
|---|---|
| **A probe failure is distinguishable from a probe that never ran** | **Done.** `never_ran` vs a fresh `unavailable` observation, asserted both in contract and in the live smoke. 7.1 §H1's trap closed in the new plane: `slotFor(null)`, `""` and `undefined` all answer *absent*, never a 1970 observation |
| **A probe does not inflate anything** | **Done, structurally and live.** No probe module imports `operationalTelemetry/`; none makes an HTTP request to this application; the store has no `verse_id` and the migration names no verse table in any executable statement. Measured across a full live cycle: `verse_operational_events` 0 → 0, `verse_operational_rollups` 0 → 0 |
| **A stale observation is named as stale, and the anomaly wording follows the freshness fact** | **Done.** `probe_observation_stale`, substrate verdict withheld, R1's wording unchanged, R4 the only rule allowed to say *now* and only when every bound substrate is fresh |
| **Latency reports a tail, not a mean, and is not summable in any surface** | **Done.** Worst hourly p95, naming its bucket, `summable: false`; a payload walk asserts no window-wide percentile exists |
| **The composer names the restriction, from the member's side** | **Done.** Three tokens, an expiry where one exists, rendered in the stage mast, the channel node, the ribbon, the policy chips and the accessible name |
| **A policy value the allowlist rejects is refused, and one that slips past still fails closed** | **Done.** 400 naming the field; `channelPolicyAllows` still denies six unrecognised inputs |
| **Freeze diffs, justified** | **Freeze green, 8,676/8,676, no diff.** Six test expectations changed, each with its justification recorded at the assertion (§G3) |

### G2. Suites

| Suite | Result |
|---|---|
| **Phase 7.2 probes + latency** | **43/43** |
| **Probe migration verify** (live) | **44/44**, witness tables unchanged |
| **Probe real-client smoke** (live) | **26/26**, store back to 0 rows |
| Phase 0a freeze | **8,676/8,676, no diff** |
| Phase 2 operations contract | **11/11** |
| Phase 3 operational telemetry | **17/17** |
| Phase 4 aggregate command | **15/15** |
| Verse Resources | **130/130** |
| Phase 5a | **34/34 contract, 16/16 pg proof** |
| Phase 5b | **37/37 contract, 15/15 pg proof** |
| Phase 5b.1 | **24/24 contract, 15/15 pg proof** |
| Phase 5c | **43/43 contract, 21/21 pg proof** |
| Phase 5d | **36/36** |
| Phase 6 | **37/37 contract; 7/7 parity, 61,440 paired assertions; 51/51 authority** |
| Phase 7 | **8/8** |
| Phase 7.1 | **39/39** |
| Channel Hub runtime contract | **7/7** |
| Channel Hub member moderation | **20/20** |
| Switchboard adapter schemas | **14/14** |
| Frontend command-panel smoke | **All assertions passed** (including the panel-disabled path, which L4's writer preserved) |
| Frontend production build | **Pass**, 2,424 modules |
| Backend `check:syntax` | **Pass** |
| Targeted ESLint on changed frontend files | **0 errors, 4 pre-existing warnings** |

**Pre-existing reds, re-measured and unchanged, matching §8 exactly:**
`showcaseCommandsContract` **46/49** · `designStudioProductionIsolation`
**10/12** · `designStudioR4AuthorityApply` **11/12** ·
`showcaseCatalogCompilerContract` **62/63** · full frontend lint
**23 errors / 85 warnings across 45 files** — identical before and after, so
nothing here added one.

### G3. The six justified test diffs

1. `commandPanelPhase7.contract.mjs` — `measures.size` 4 → **5**. The latency
   measurement joins the fact-only measurements. The four this suite protects are
   asserted unchanged immediately below, and the fifth is asserted to be
   `unavailable/no_latency_observed` on a pre-7.2 fixture rather than `ok/0`.
2. `commandPanelPhase7.contract.mjs` — `health.version` 2 → **3**. The envelope
   gained `probes`, a fifth measurement, a `freshness` qualifier per measurement
   and a `latency` sibling per history point.
3. `healthExtension.contract.mjs` — `health.current.length` 4 → **5**. The
   property it protects — every measurement carries its own coverage qualifier
   rather than sharing a banner — is exactly as strong with five.
4. `healthExtension.contract.mjs` — status vector 5 → **7 elements**. Neither
   addition is a score in disguise, and the refusal is re-asserted unchanged.
5. `healthExtension.contract.mjs` — declared claims 3 → **4**. The rule it
   refuses (`expected_signal_absent`) is still refused, and the source-count
   assertion that keeps it refused is untouched.
6. `healthExtension.contract.mjs` — the composer source assertion now matches
   `resolveChannelPostingRestriction(` rather than `resolveChannelPostingState`.
   The old name still appears in both files' **comments**, so the original regex
   would have kept passing — a test certifying prose. The property protected is
   unchanged.

A seventh change is not a diff in expectation: both Phase 7 diagnostics tests now
inject a probe-reader stub beside the existing coverage stub. Without it they
would make a second live network call in a suite that has none — measured at
491ms before, 22ms after.

### G4. What remains unproven

- **A real authenticated request → live rollup → panel round trip.** Production
  holds **0** operational events, **0** rollups and **0** heartbeats, so every
  health measurement is `never_reported` on every live Verse. Unchanged since
  Phase 7.
- **Real probe history in production.** `platform_probe_observations` is 0 rows
  because the backend that would write to it is not deployed (L9). Every write and
  read path was exercised against the real table through real PostgREST by the
  smoke, then removed.
- **Latency against real traffic.** The fold is exercised only by fixtures; no
  real request has ever carried a duration into a rollup.
- **Thresholds tuned against real behaviour.** Phase 7 §H9 stands. The 900s
  freshness window and the `slowMs` values are proposals, not measurements.
- **The composer repair against a real muted member** — still zero exist live.
- **Browser evidence for the new Diagnostics rendering.** The build passes and
  targeted lint is clean; no Playwright spec was added for the probe or latency
  rendering.
- **The 68 `POLICY_GATED` tables and the 35 `EXPOSED` ones** — untouched, per
  Rule 5.

---

## H — Findings

### H1. A monitor whose own network is broken records a substrate outage

`npm run probe:tick`, run from this WSL2 development environment, recorded **all
four targets `unavailable`** and managed to store one of them — a false outage,
written to production, by a monitor reporting on its own egress. Both rows were
removed and the table is back to 0.

The cause is 7.1 §H7 in a new place: Node's `fetch` cannot reach Supabase from
here at all (undici's non-configurable 10s connect timeout against ~15s DNS), and
the flakiness is partial, so some writes succeed and some do not.

**The in-process runner does not have this problem, and the reason is structural:
it shares the application's egress by construction. If it cannot reach the
substrate, neither can a request.** That is the argument for the in-process timer
being the normal path and the external entry point being the deliberate one — and
it is the same shape as 7.1 §B3's honest limit on the heartbeat, where a gap is
real evidence but cannot be *attributed*.

The caution is now recorded on the entry point itself rather than in a report
nobody reads before running it: an external scheduler must sit inside the
deployment's network, and its `writer_id` will distinguish it if it does not.

**No design review would have found this.** It required running the thing.

### H2. An unref'd deadline timer never fires, so the probe it guards hangs forever

`withDeadline` used `timer.unref()`, copied from the cadence timer where it is
correct. It is wrong for a **deadline**: an unref'd timer can be skipped when
nothing else holds the event loop, so the `Promise.race` never settles and the
caller awaits a hung substrate indefinitely — the exact failure the deadline
exists to prevent.

It surfaced as a Node "unsettled top-level await" warning in the contract suite,
not as a failure, which is why it is worth recording: **a hang does not report
itself as a hang.** `clearTimeout` in the `finally` is what keeps the ref'd timer
from holding the process open on the happy path.

### H3. A smoke that passed by luck of the clock

`smokePlatformProbe.mjs full` passed 26/26, and failed three minutes later with no
code change: the idempotency assertion runs two cycles and asserts they land on
**one** slot, which is false whenever the smoke straddles a 300s boundary. Eight
legitimately distinct rows failed an assertion that was right about the product.

The clock is now pinned for that assertion. This is §9's caution 1 in a new
place — an approximated fixture does not throw, it quietly produces a different
answer — with the aggravating detail that here it produced the *right* answer most
of the time.

### H4. `metadata.status` is discarded, so 503 and 500 fold identically

The observer stores the exact HTTP status on the raw event and the fold keeps none
of it. A dependency outage (502/503/504) and an application bug (500) both become
`degraded` on a read signal, and after 90 days the raw evidence is gone.

The dependency signal partially compensates — 502/503/504 on a declared dependency
path also emits a `health.dependency` transition — but only when both registries
match the same path. For a read path that is not also a dependency path, the
distinction is lost entirely.

Cheap to close (one more folded field, no migration, the aggregate is free-form
jsonb) and deliberately not done here: it is not in this brief's scope and it
would be a sixth measurement added on speculation. **Recommended for Phase 8**,
and it is in the closing ledger.

### H5. The brief's §5.2 premise did not survive a live check

The database already refuses `write_policy: "everyone"`. The defect was a 500
rather than a silent owner-only channel. §E2. The repair is the same and the
justification is different, which matters because the *test* that proves it is
different: nothing would have exercised the "silently owner-only" path, because it
does not exist.

### H6. The certification matrix is evidence, and half of it is about a branch the
brief called dead code

L4's disabled branch is covered by **1,512 of the freeze's 3,024 declared cases**.
"Unreachable dead code" is true about the writer and false about the readers —
they are the enforcement of an invariant, and they are frozen. This is worth
generalising: **before deleting a reader with no writer, count what certifies it.**
A branch with no producer and 1,512 frozen cases is not the same object as a
branch with no producer and none.

### H7. What this brief failed to anticipate

**That the probe's own claim would be weaker than the heartbeat's, and would need
its own sentence.** §3 discusses read, dependency and write probes as though the
question is *what is safe to touch*. The harder question is *what a green check
entitles you to say*, and the answer here is narrower than it looks: a
platform-scoped probe attests a **shared substrate**, so a green check on a Verse
whose own content is corrupt, whose bucket path is wrong, or whose grants have
drifted says nothing at all. Without `PROBE_CLAIM_TEXT` and the per-measurement
freshness token, the surface would have read as "your Verse is fine" — which is
the overclaim the whole program is built to refuse, arriving through the one
feature added to prevent it.

The brief also assumes the *only* asymmetry worth stating is read-vs-write. There
are two: read-vs-write, and **platform-vs-Verse**. The second is the one an owner
is more likely to get wrong, because a green check next to their Verse's name
looks like it is about their Verse.

---

## I — The closing ledger

Everything still open across the whole program after this phase.

| # | Finding | Status | Recommendation |
|---|---|---|---|
| **L1** | **35 public tables browser-writable** (7.1 §A4) | **OPEN** | **Highest priority, and it is a security backlog rather than a health one.** One artifact, same posture, same outside-in proof, after reading each table's consumers. `scripts/auditPublicSchemaExposure.mjs --fail-on-exposed` makes the regression catchable |
| **L2** | 68 `POLICY_GATED` tables never audited | **OPEN, never examined** | A policy-body audit is its own pass. Do not quote the §A4 survey as clearing them |
| **L3** | `unlisted` half-implemented | **OPEN — surfaced, decision is the owner's** | §F. Implement the listing half (small, user-visible, no migration); do not remove it. Still blocks Phase 6's visibility control |
| **L4** | `runtime.commandPanel.enabled` reader with no writer | **CLOSED** | §E4. Recipe-level writer with a structural self-verse guard; freeze unmoved |
| **L5** | `upsertMembership` dead code that would lift a ban | **CLOSED** | Deleted |
| **L6** | Config Core `requiresStaged` computed and enforced by nothing | **OPEN** | Only `shouldBlockPatch` has a consumer. Config Core's, not the panel's — and it is the same shape as L4, so it deserves the same two-option treatment |
| **L7** | `patchVerseChannel` validates no policy value | **CLOSED** | §E2. Allowlist, typed refusal, 400 naming the field; fail-closed floor unchanged |
| **L8** | Composer cannot name which restriction | **CLOSED** | §E3 |
| **L9** | **Nothing is deployed** | **OPEN, and it now gates more** | `origin/main` is still at the commit the program started from and every service directory is untracked. **The heartbeat, the probes, the observer and the fold all write nothing until the backend deploys**, so `platform_heartbeats`, `platform_probe_observations`, `verse_operational_events` and `verse_operational_rollups` are all 0 rows |
| **L10** | **4xx is invisible to health** (Phase 7 §A2) | **OPEN** | A broken client contract producing four-hundreds all day is silent. Deliberate in Phase 3; worth revisiting now that a rate rule exists to carry it |
| **L11** | **`metadata.status` is discarded by the fold** | **NEW, this phase (§H4)** | 503 and 500 fold identically. One more folded field, no migration |
| **L12** | **`correlation_id` is discarded by the fold** | **NEW, this phase (§A3)** | A retry storm — the named false positive of `write_failure_rate_elevated` — is not reconstructible from a rollup. Lower value than L11; recorded so the false positive is not mistaken for unfalsifiable |
| **L13** | **Thresholds and freshness windows are proposals** | **OPEN** | 900s, `slowMs`, and Phase 7's rate thresholds have never met real behaviour. The first 35 days after deploy are the sample |
| **L14** | **No browser evidence for the health surface** | **OPEN since 7.1** | Coverage, claims, probes and latency all render without a Playwright spec |

### What Phase 8 needs

- **`health.version` is now 3.** Branch on it.
- **Preserve the projection boundary**, extended by one prohibition: a terminal may
  render this object, but it must not recompute an aggregate, infer a missing
  signal as zero, invent a score, paraphrase `coverage.claimText` or
  `probes.claimText`, **or average a percentile across buckets**. Every percentile
  in the payload carries `summable: false` and names the single bucket it came
  from.
- **The rate rules stay silent for at least 35 days after the first deploy**, and
  correctly so. The **probe rules do not** — R4 can speak on day one, and it is the
  only thing in this surface that can.
- **`probes.claimText` is the sentence that keeps the probe honest.** Shortening
  "the shared substrate answered" into anything about *this Verse* is the
  overclaim §H7 describes.

---

## Files

### Added

- `backend-logic/scripts/sql/2026-08-21_platform_probe_observations.sql`
- `backend-logic/scripts/applyPlatformProbeObservations.mjs`
- `backend-logic/scripts/smokePlatformProbe.mjs`
- `backend-logic/scripts/runPlatformProbe.mjs`
- `backend-logic/verseArch/platformProbe/platformProbeContract.js`
- `backend-logic/verseArch/platformProbe/platformProbeTargets.js`
- `backend-logic/verseArch/platformProbe/platformProbeModel.js`
- `backend-logic/verseArch/platformProbe/platformProbeRunner.js`
- `backend-logic/verseArch/platformProbe/platformProbeFreshness.js`
- `backend-logic/verseArch/platformProbe/platformProbeReader.js`
- `backend-logic/tests/healthProbes.contract.mjs`

### Modified

- `backend-logic/server.js` (the probe armed beside the schedulers)
- `backend-logic/package.json` (`probe:tick`, `test:command-panel-phase72`)
- `backend-logic/scripts/pruneOperationalTelemetry.mjs` (probe retention)
- `backend-logic/verseArch/operationalTelemetry/operationalTelemetryService.js` (the latency fold, the probe read)
- `backend-logic/verseArch/operationalTelemetry/operationalHealthDiagnostics.js` (probes, freshness, the fifth measurement)
- `backend-logic/verseArch/operationalTelemetry/operationalHealthClaims.js` (R1 supersession, R4)
- `backend-logic/verseArch/verseModel.js` (L5 deleted, L7 allowlist)
- `backend-logic/verseArch/verseService.js` (L7's 400)
- `backend-logic/verseArch/services/channelHubChatAuthority.js` (L8 resolver)
- `backend-logic/verseArch/channelHub/contracts/switchboardAdapterSchemas.js` (L8)
- `backend-logic/verseArch/channelHub/dock/dockSchemas.js` (L8)
- `backend-logic/verseArch/channelHub/wall/wallSummaryService.js` (L8)
- `backend-logic/verseArch/channelHub/dock/dockService.js` (L8)
- `backend-logic/verseArch/templateCompiler/compiler.cjs` (L4 writer)
- `backend-logic/tests/commandPanelPhase7.contract.mjs` (§G3)
- `backend-logic/tests/healthExtension.contract.mjs` (§G3)
- `rora-frontend/src/blocks/features/commandPanelDiagnostics.jsx`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboardViewModel.js`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardStage.jsx`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardChannelNode.jsx`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardChannelRibbon.jsx`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/__harness__/harnessScenes.js`
- `rora-frontend/src/blocks/features/channel-hub/presentation/channelHubPresentationModel.js`
- `rora-frontend/src/blocks/features/channel-hub/presentation/layouts/channelHubLayoutParts.jsx`
- `rora-frontend/src/verse-channel-hub.css`

---

## Exit test

> *A dependency that recovered is reported as recovered without waiting for a user
> to touch it; a Verse that is slow is distinguishable from a Verse that is fine;
> a probe that never ran is distinguishable from a probe that failed; and no probe
> makes a Verse look busier than it is.*

| Clause | |
|---|---|
| **A dependency that recovered is reported as recovered** | **YES.** When every substrate bound to a signal answered after the traffic observation that flagged it, and within its declared maximum age, R1 is withheld as `superseded_by_fresh_probe` and the supersession is named in the panel. Proven in contract and against the live store |
| **A Verse that is slow is distinguishable from a Verse that is fine** | **YES**, from the moment traffic exists. The fold keeps an exact per-hour p95, the surface reports the worst hour and names it, and the mean is nowhere — measured on a fixture where the mean says 809ms and the p95 says eight seconds |
| **A probe that never ran is distinguishable from a probe that failed** | **YES.** Two tokens, two different shapes of evidence, and the `new Date(null)` coercion that would have collapsed them is guarded explicitly with a regression test |
| **No probe makes a Verse look busier than it is** | **YES, structurally.** Probe observations are in a different table with no `verse_id`, no probe module can reach the emitter, and no probe speaks to this application over HTTP. Measured across a full live cycle: `verse_operational_events` 0 → 0, `verse_operational_rollups` 0 → 0 |
