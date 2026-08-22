---
doc_key: health_extension_report
title: Command Panel V2 — Phase 7.1 Health Extension and Loose Ends
date: 2026-08-20
status: complete
---

# Command Panel V2 — Phase 7.1 Health Extension and Loose Ends

## Disposition

Every loose end this brief named is closed. Two migrations were designed,
applied and verified against production; the security repair is proven from
outside the database with the public browser key.

| Item | Status | Result |
|---|---|---|
| `system_settings` RLS defect (§3) | **Fixed, applied, proven outside-in** | RLS on, zero policies, `anon`/`authenticated` hold nothing. An anonymous `SELECT`/`INSERT`/`UPDATE`/`DELETE` over PostgREST now returns `401 / 42501`. Before the repair all four succeeded |
| The neighbours (§3.3) | **Surveyed, reported, NOT repaired** | **35 other public tables are still browser-writable.** Full list in §A4. A re-runnable artifact, not a number in a report |
| Platform heartbeat (§4) | **Built, applied, live-smoked** | `platform_heartbeats`, append-only, 300s cadence, 400-day retention, in-process writer wired in `server.js`, external entry point, retention on the existing prune |
| The §4.2 decision | **Made explicitly** | `at_least_one_instance`. Stated in the payload as a token AND as the one sentence a surface may render |
| Coverage evaluation (§5.1) | **Built** | Four coverage answers from one read; every one of Phase 7's four measurements carries its own qualifier |
| Score (§5.2) | **NOT built, by decision** | `statusVector.score === null` with `scoreReason: "not_built_by_decision"`, asserted by contract |
| Anomaly rules (§6) | **Three built, the fourth refused** | `dependency_last_observed_unavailable`, `write_failure_rate_elevated`, `read_degradation_rate_elevated`. `expected_signal_absent` not built |
| Phase 4 suite drift (§7.1) | **Repaired** | `ROLE_DELETE` added; Phase 4 15/15; Verse Resources re-confirmed **130/130** |
| The composer (§7.2) | **Fixed, and it needed more than the brief thought** | One shared resolver; both recipe services; **plus two missing SELECT columns without which the repair would have changed nothing live** |
| Lint baseline (§7.3) | **Measured, per file** | 23 errors / 85 warnings across 45 files. Unchanged by this phase |
| The ledger (§7.4) | **Surveyed, recommended, not fixed** | Six items still open; one has drifted since Phase 6 measured it |

**Four defects were found by running things rather than by reading them**, and
three were in this phase's own new code. They are §H1–H4.

---

## A — The RLS defect

### A1. Every consumer, measured rather than assumed

`system_settings` has exactly **one** consumer path.

| Consumer | Route | Role |
|---|---|---|
| `roraArch/contracts/systemSettings.js` | `shared/db.js` Supabase client | `service_role` |
| Admin portal "System Controls" | backend `/portal` HTTP API → the above | `service_role` |
| Admin portal `ReadinessScreen` | `adminOpsService.tableExists` → the above | `service_role` |

And what does **not** touch it, each checked live rather than inferred:

- **no database function** — `0` rows in `pg_proc` whose body mentions it;
- **no view** — `0` in `information_schema.views`;
- **no trigger** — `0` non-internal triggers;
- **not in any realtime publication** — `supabase_realtime` holds five tables
  (`dm_messages`, `main_messages`, `connector_activity`,
  `user_verse_activity_events`, `friend_activity_events`) and this is not one,
  so no browser subscription drops;
- **no browser client names it** — `rora-frontend` has exactly one Supabase
  client and it never references the table; `rora-landing`, `rora-waitlist` and
  `embed-worker` have no client at all; **the admin portal has no `supabase-js`
  dependency**, it speaks to the backend over HTTP.

**What would have broken: nothing.** `service_role` is `rolbypassrls = true`, so
RLS cannot refuse the backend, and the four settings keys are read through it on
every request by design.

### A2. What was actually exposed, and why it mattered

Measured live on 2026-08-20, before anything changed:

```text
relrowsecurity      = false
relforcerowsecurity = false
relacl              = {postgres=arwdDxtm/postgres, anon=arwdDxtm/postgres,
                       authenticated=arwdDxtm/postgres, service_role=arwdDxtm/postgres}
```

Proven two ways, neither of which mutated production:

1. **From outside**, `GET /rest/v1/system_settings?select=key,updated_at` with
   only the public browser key returned **HTTP 200** and all four rows.
2. **Inside**, `SET LOCAL ROLE anon` — exactly what PostgREST does for an
   anonymous request — inside a transaction that was always rolled back:

```text
anon SELECT: ALLOWED (4 rows)   anon INSERT: ALLOWED (1)
anon UPDATE: ALLOWED (1)        anon DELETE: ALLOWED (1)
system_settings rows after probe: 4     ← nothing left behind
```

The write probes were run **only** this way before the repair, deliberately. An
outside-in `UPDATE` against an unrepaired production table is not a security
proof, it is the attack: `signup_mode` closes signups platform-wide on the next
request, and `waitlist_url` is a redirect target an anonymous client could have
pointed at a domain it controls. `getSetting` reads the database on every call
by design, so there is no cache to wait out.

### A3. The posture chosen, and the outside-in proof

RLS **enabled**, **zero policies**, narrow `service_role` grants,
`anon`/`authenticated` holding nothing — identical to every table this program
created. Zero policies is the load-bearing half: with RLS on and no policy every
non-`BYPASSRLS` role is refused every row, so the grant becomes belt without
suspenders rather than the gate itself.

`FORCE` is deliberately not set, matching the program's own tables.
`TRUNCATE`/`TRIGGER`/`REFERENCES` were revoked from `service_role` too — **RLS
does not filter TRUNCATE**.

**The proof (`applySystemSettingsRlsRepair.mjs verify`), from outside the
database, holding only the public browser key:**

```text
SELECT → 401 {"code":"42501", "message":"permission denied for table system_settings"}
INSERT → 401 {"code":"42501", …}
UPDATE → 401 {"code":"42501", …}
DELETE → 401 {"code":"42501", …}
```

And the backend path still works, exercised over the same PostgREST endpoint
with the same service-role key: read `200`, idempotent re-write `200`,
`signup_mode` byte-identical before and after (`"public"` → `"public"`).

**Migration record.** `2026-08-20_system_settings_rls_repair.sql`,
sha256 `f5dad878e977dc8653ca16af771de6d1ffa4df442d8bc04965f9eaa8e9853251`.
Applied 2026-08-20. Four settings rows survived byte-for-byte.

**The read-back caught its own bug.** The first apply granted the four
privileges without revoking first, so `service_role` kept the `arwdDxtm` it had
inherited from the same blanket default that gave `anon` everything. The catalog
said `arwdDxtm` while the migration's prose said "narrow grants". The
verification step is what noticed; the artifact now revokes before granting and
reads back `service_role = SELECT, INSERT, UPDATE, DELETE`.

### A4. The neighbours — the most valuable thing in this report

`scripts/auditPublicSchemaExposure.mjs`, re-runnable, `--json` and
`--fail-on-exposed` for CI.

This project sits at Supabase's blanket default — `GRANT ALL ON ALL TABLES IN
SCHEMA public TO anon, authenticated` — so effectively **every** table carries
`anon=arwdDxtm`. A grant is therefore not evidence of intent and its absence is
not evidence of safety. **RLS is the only real gate.**

| Class | Count | Meaning |
|---|---:|---|
| `EXPOSED` | **35** | RLS off + `anon` DML. **A browser holding only the public key can write these.** |
| `EXPOSED_READ` | 0 | |
| `CLOSED_NO_GRANT` | 0 | |
| `POLICY_GATED` | 68 | RLS on **with** policies. Reachable; correctness lives in the policy bodies — **NOT audited here** |
| `SERVICE_ONLY` | 39 | RLS on, zero policies. Refused to every non-`BYPASSRLS` role |

**The 35 still exposed**, by approximate row count:

`verse_seed_embedding_jobs` (2980) · `verse_feed_post_features` (2882) ·
`verse_global_stats_daily` (151) · `verse_embedding_jobs` (66) ·
`verse_aesthetics_seed` (62) · `verse_prompts` (24) · `verse_cadence_runs` (23) ·
`verse_aesthetic_builder_runs` (22) · `verse_pair_stats_daily` (13) ·
**`verse_prompt_responses` (13)** · `call_events` (8) · `verse_presence_traces` (6) ·
`verse_hearth_pins` (5) · `verse_open_hours_streaks` (5) · `bug_report_events` (4) ·
`bug_reports` (4) · `verse_cadences` (4) · **`verse_metadata` (4)** ·
`verse_hearth_drops` (3) · `verse_canonical_similarity_snapshots` (2) ·
`verse_resource_import_runs` (2) · `verse_ambient_state` (1) ·
`verse_classification_tripwire` (1) · `verse_open_hours_featured_responses` (1) ·
`appeal_events` · `bug_report_comments` · `call_webhook_events` ·
`feedback_responses` · **`session`** · `verse_explore_engagement_tripwire` ·
`verse_feed_impressions` · `verse_feed_score_tripwire` ·
`verse_prompt_response_reactions` · `verse_taste_update_tripwire` ·
`verse_tracker_tripwire`.

**Not repaired, and that is the brief's instruction, not a judgement that they
are safe.** §3.4 authorizes the named object only, and several of these have live
rows and consumers this phase has not read. Three deserve naming:

- **`verse_prompt_responses`** holds member-authored content. Anonymous DELETE.
- **`verse_hearth_pins` / `verse_hearth_drops` / `verse_open_hours_*`** are
  recipe runtime state an anonymous client could rewrite.
- **`session`** is empty today, but it is a session store.

**Recommendation for Phase 8 or a dedicated pass:** repair them in one artifact
with the same posture and the same outside-in proof, after reading each table's
consumers as §A1 did for this one. The survey script makes the before/after
measurable, and `--fail-on-exposed` makes the regression catchable.

**The 68 `POLICY_GATED` tables were not audited.** Counting them as safe would be
the same mistake in a different place. `verses`, `verse_memberships`,
`verse_chat_messages`, `rora_posts`, `dm_messages` and `user_profiles` are all in
that class and all carry full `anon` grants; whether their policies hold is a
separate piece of work.

---

## B — The heartbeat

### B1. What it records

`public.platform_heartbeats`, one row per **(slot, writer)**:

| Column | Why |
|---|---|
| `tick_at` | The **slot**, floored to cadence — not the wall clock. Identity, so a retry, a double-armed timer or a clock nudge is idempotent and `count(distinct tick_at)` counts COVERED SLOTS rather than writes |
| `observed_at` | When the write actually happened. `observed_at - tick_at` is scheduler lateness; keeping both is what separates **late** from **missing** |
| `writer_id` | Deployment/process identity, `text` with a format CHECK (an enum would make a new deployment topology a migration) |
| `cadence_seconds` | Bounded 30–3600; the reader divides by it |
| `release_id` | Optional, bounded, **not** part of identity. A reader may show it; nothing may branch on it |
| `retain_until` | 5c's lesson: a tick table with no retention is the defect the Discovery Loop signal tables have |

A CHECK enforces that `tick_at` **is** a slot
(`extract(epoch from tick_at)::bigint % cadence_seconds = 0`). Without it an
unfloored wall clock gives every write its own microsecond, and coverage reads as
complete no matter how many slots were missed.

**Append-only by grant**: `service_role` holds `SELECT, INSERT, DELETE` and **no
`UPDATE`**. Evidence that can be edited is not evidence. DELETE exists solely for
the retention walk.

### B2. The §4.2 decision, stated explicitly

> **This phase claims: at least one application instance was alive at that slot.**
> It is **not** a claim that every expected instance was alive.

Not a preference — the second claim is unanswerable here. **Nothing in this
repository declares how many instances are expected**: no replica count, no
instance registry, no fleet declaration for a reader to compare against.

The vocabulary is made to match, in three places, so it cannot drift into the
stronger claim:

- the token is `at_least_one_instance`;
- `HEARTBEAT_CLAIM_TEXT` is the **only** sentence a surface may render for it,
  and it says *"It is not a claim that every running instance was alive"* out
  loud. The panel renders it verbatim; a contract test asserts that refusal is
  present;
- the shape keeps the distinction visible as **data**: N live instances write N
  rows at one `tick_at`, so `count(distinct tick_at)` answers the claim made and
  `count(distinct writer_id)` sits **beside** it as `writersObserved` — observable,
  never promoted into the claim. Proven live: `{"rows":2,"writers":2,"slots":1}`.

### B3. Who writes it

An **in-process interval** — `setInterval`, `unref`, idempotent start/stop, wired
in `server.js` beside the moderation and interpretation schedulers, wrapped so a
failure cannot affect request serving — plus `npm run heartbeat:tick`
(`scripts/writePlatformHeartbeat.mjs`) as the durable explicit entry point.

**The request observer is not used**, and §4.3 is right about why: a heartbeat
that only writes when traffic exists answers the question by assuming the
conclusion.

**And §4.3 is right that an external scheduler is stronger.** The honest limit,
stated rather than hidden: an in-process timer cannot report anything while its
own process is dead. What it leaves instead is a **gap**, and a gap is real
evidence because the reader knows exactly how many slots should have been
written — which is the whole reason `tick_at` is a floored slot. But the gap
cannot be **attributed**: a backend outage, a database outage, a failed write and
a stopped timer all produce the same missing row. `writePlatformHeartbeat.mjs`
exists so an external prober can be pointed at this table with no code change.

### B4. Cost, cadence, retention

300s cadence = 288 ticks/day per writer; 400 days ≈ 115,200 rows per writer.
Platform-wide, not multiplied by Verses.

**400 days matches the hourly rollup retention**, which is the exact range the
health surface can ask about. Retaining coverage for *less* time than the rows it
qualifies would create a window where a measurement is readable and its own
coverage is not — a coverage gap manufactured by the coverage table.

Retention rides on the existing `cleanup:operationalTelemetry` entry point, and
runs **regardless** of the two passes above it: three retention passes that share
a script must not share a failure.

### B5. What its own absence means

**Never a healthy zero.** Five named reasons, each `unavailable` with no `value`
field:

| Reason | When |
|---|---|
| `platform_heartbeat_never_reported` | No tick has ever been retained. **The launch state** |
| `platform_heartbeat_read_failed` | The store or its read failed |
| `platform_heartbeat_started_after_window` | The window begins before the first tick |
| `window_shorter_than_cadence` | Less than one slot has closed |
| `coverage_window_exceeds_read_limit` | Wider than one bounded read can attest |

The third is the one that matters at launch and is the subtlest. The store is
empty today; tomorrow it holds one day. An owner selecting "30 days" would see
288 of 8,640 slots — **3%** — which reads as a catastrophic outage and is in fact
a heartbeat that is one day old. There is no honest number for the 29 days before
the heartbeat existed, so there is no number.

### B6. Migration record

`2026-08-20_platform_heartbeat.sql`, sha256
`cb2a521227791046852a8e747e9132a4765f9f37d5bb5a92602ac9aa55cc88d4`. Applied
2026-08-20. Seven witness tables unchanged. Verified by catalog read-back **and**
by writing every row shape the design depends on inside a rolled-back
transaction, proving the four the schema must refuse:

```text
✓ the SAME slot from the SAME writer is idempotent, not a second unit of evidence
✓ two live instances write two rows at ONE slot
✓ an UNFLOORED wall clock is refused                    (23514)
✓ a cadence of zero is refused                          (23514)
✓ a malformed writer identity is refused by format      (23514)
✓ retain_until before the tick is refused               (23514)
✓ service_role's grant list contains no UPDATE
✓ the smoke left nothing behind — 0 rows
```

`scripts/smokePlatformHeartbeat.mjs full` then drove the **real writer over the
real model through real PostgREST**, wrote twelve consecutive slots, punched a
two-slot hole, and cleaned up: **15/15**, `platform_heartbeats` back to 0 rows.

---

## C — Coverage

### C1. What it buys

A reader can finally distinguish **quiet** from **the substrate was down** — the
distinction Phase 7 said the Verse rows alone cannot make.

`readHealthCoverage` performs **one** read and answers four questions, because
four reads would be four chances for the answers to disagree about the same
minute:

| Answer | Window | Used by |
|---|---|---|
| `selected` | the owner's 24h/7d/30d/all | the two counters |
| `retained` | up to 400 days | the two retained measures |
| `currentHour` | the current UTC hour | §6's read-degradation rule, which requires it |
| `coveredDays` | whole UTC days with **every** slot recorded | the rate baselines |

A day counts only when every slot in it was recorded. A day with one gap is not a
slightly-worse day for a baseline; it is a day whose zero might be an absence,
and averaging it in as 0% is how a real incident later looks normal.

### C2. What changed in the four measurements

Each carries its own `coverage` qualifier — attestation, missed slots, reason —
and the panel renders it **on the measurement**, not in a banner above four of
them:

- `complete` → *"Window fully covered"*;
- `incomplete` → *"Window has N unrecorded checks — **this is a floor, not a total**"*;
- `unattested` → *"Window coverage unknown — an absence here may be unobserved rather than quiet"*.

The two retained measures and the two counters get **different** answers, because
qualifying a 24-hour count with 400 days of coverage would be a coverage claim
about the wrong interval.

**A heartbeat failure never fails the diagnostics read.** Coverage is a qualifier
on the four facts; losing it degrades the qualifier and withdraws the
coverage-dependent rules, it does not withhold the facts.

---

## D — Health reporting

### D1. The status vector

Five elements, each three-state, each traceable:

```text
last_successful_write · failed_writes · degraded_reads ·
dependencies_unavailable · coverage
```

Coverage's `ok` carries **covered slots**, with `expected`, `missed`,
`longestGapSeconds` and `writersObserved` beside it. **Not a percentage** — a
ratio is the shape a score wears, and the reader can divide the two numbers
itself and will have both when it does.

`longestGapSeconds` exists because twelve scattered misses and one hour-long hole
are different events, and a single "missed" total cannot tell an owner which they
had.

### D2. No score was built, and why

**§5.2's decision is honoured, and it is stated in the payload rather than only
in prose:**

```json
"statusVector": {
  "elements": [ … 5 … ],
  "score": null,
  "scoreReason": "not_built_by_decision",
  "scoreNote": "No scalar health score, grade, colour or composite is produced. …"
}
```

That field is not decoration. A later phase reading this object has to be able to
tell *"no score was computed"* from *"a score was computed and came out null"*,
and a renderer looking for something to fill a headline slot has to find a
**refusal** rather than a hole.

Half of Phase 7's reasoning is now answered — with a heartbeat, coverage is
knowable. The other half is not and is not answerable by anything this phase
built: severity, volume and a stale dependency state do not collapse into one
number without losing what makes each actionable.

A contract test walks the whole payload and fails on any key named
`healthScore`, `grade`, `uptime`, `percent`, `tone`, `colour`, `color`,
`severity` or `level`. It checks **keys, not substrings** — the payload
legitimately contains the *word* "grade" inside the sentence explaining that no
grade exists, and a test that failed on that would be forbidding the explanation
rather than the thing.

The panel's strapline changed from *"Facts only · no score or anomaly claim"* to
*"Facts only · no score, no grade"*. There are anomaly claims now; there is still
no score.

---

## E — Anomaly rules

Built in 5d's shape: closed-vocabulary **tokens**, prose in a **declaration**
chosen by token, every number a **sibling three-state value naming its exact
window**, and **silence when nothing is unusual** — with a status token saying
which kind of nothing it is.

### E1. The three

| Token | Threshold | Minimum history / coverage | Its own most likely false positive |
|---|---|---|---|
| `dependency_last_observed_unavailable` | The latest retained observation of any declared dependency recorded it unavailable | One trustworthy observation. **No coverage gate** | *"A dependency that recovered can stay in this state indefinitely: the last observation is only replaced when a later request actually touches that dependency. On a quiet Verse, an outage that ended weeks ago still reads as the latest observation."* |
| `write_failure_rate_elevated` | 24h: ≥5 failed of ≥20 observed writes, rate ≥20%, **and** ≥ max(2× baseline median, baseline + 10pp) | 35 heartbeat-covered days, current day excluded | *"A low-volume burst, a deployment or client retry storm, or a deliberate maintenance window all produce this shape."* |
| `read_degradation_rate_elevated` | Current UTC hour: ≥5 degraded of ≥20 observed reads, rate ≥20%, same own-history floor | 35 covered days **and complete current-hour coverage** | *"One shared dependency outage duplicates its evidence across every route and every retry that touched it, so a single underlying fault can present as broad read degradation rather than as the one thing that broke."* |

**The false positive travels on the claim itself**, rendered under it in the
panel. §6 says "where an owner can see it", and a caveat that lives only in a
report is a caveat the person acting on the claim never reads.

**The dependency rule takes no coverage gate, and that is a decision rather than
an omission.** It rests on a stored fact about the latest retained observation,
not a rate computed over an interval, so a gap in platform coverage cannot make
it wrong. It can make it **stale**, which is exactly what its false-positive text
tells the owner. Asserted by a test that stands the rule up with no coverage at
all while the two rate rules are withdrawn.

Phase 7's caution on wording is honoured and enforced: the text says *"was last
observed unavailable"*, and a test asserts the words *active*, *is down* and
*currently unavailable* appear nowhere in it.

### E2. `expected_signal_absent` was not built

Phase 7 recommended dropping it and the reasoning **survives the heartbeat rather
than being answered by it**. A heartbeat attests the observer process ran; it
cannot manufacture expected Verse traffic. A genuinely quiet Verse and a Verse
whose reporter stopped produce the same absence. Building it anyway would mean
telling owners their Verse is broken because nobody posted over a holiday.

A test asserts the token does not exist and that the string appears exactly once
in the source — in the comment explaining why it is absent.

### E3. Silence, and the demonstration that matters most

```text
PASS A VERSE BEHAVING NORMALLY PRODUCES NO CLAIM — the demonstration that matters most
```

Driven against 35 heartbeat-covered days of a steady 2% write-failure and 1%
read-degradation rate: `claims: []`, status `nothing_unusual`, and the text says
*"Every rule was evaluated and none stands."*

Four kinds of silence, and they are not interchangeable:

| Status | Means |
|---|---|
| `nothing_unusual` | Every rule was evaluated and none stands |
| `coverage_unattested` | Coverage is unknown, so coverage-dependent rules were **withdrawn** |
| `insufficient_history` | The 35 covered days do not exist yet |
| `no_observations` / `read_failed` | Nothing to be about / nothing could be read |

**The weaker statuses win.** An owner told *"nothing unusual"* when the truth is
*"we could not check"* has been misled. Proven by a test that plants a genuine
60% failure spike, removes coverage, and asserts the surface says
`coverage_unattested` rather than either speaking or shrugging.

Withheld rules are listed by name and reason in the panel
(`insufficient_history, 10/35 covered days`), so a rule that is silent because it
*cannot* speak is distinguishable from one that is silent because it *has nothing
to say*.

---

## F — Loose ends

### F1. The Phase 4 aggregate suite (§7.1)

Repaired. `ROLE_DELETE` added to the frozen confirmation snapshot, with the
reason recorded at the assertion: Phase 6 deliberately put role deletion through
the same Members confirmation boundary; the expectation did not follow. It is an
**audit mismatch, not a behaviour regression**, and the property the assertion
protects — every destructive Members action is confirmed and nothing else is — is
exactly as strong with six entries as with five.

- `commandPanelPhase4.contract.mjs` — **15/15**
- `verseResourcesContract.mjs` — **130/130**, re-confirmed

### F2. The composer (§7.2) — and it needed more than the brief thought

**Cost, measured before building** (as §7.2 asks):

| | |
|---|---|
| New shared function | `resolveChannelPostingState` in `channelHubChatAuthority.js` — pure, **no additional database reads**: every argument is already loaded by the caller's own authority evaluation |
| Call sites changed | 2 (`wallSummaryService`, `dockService`) — both already hold `membership`, `isOwner` and `verse` from `evaluateChannelHubReadCandidates` |
| Wire contract | **unchanged** — `read_only` is already in `switchboardReadableChannelSummarySchema` |
| Frontend | **unchanged** — `SwitchboardRuntime.jsx:127` already gates the composer on `postingState === "enabled"` |

So the fix is small — but building it revealed that **the brief's version of it
would have changed nothing in production.**

**Neither model selected the columns the resolver reads.**
`wallSummaryModel` and `dockModel` select
`"id, verse_id, user_id, role, subaccount_id, status"` from `verse_memberships`
and `"verse_id, owner_user_id, template_key, status, is_predefined"` from
`verses`. The mute lives in `verse_memberships.metadata.muted_until`; a custom
role's bundle lives in `verses.governance.roles`. **Neither column was in the
projection.** An absent `metadata` parses as "not muted" and an absent
`governance` resolves to no custom roles, so the repair would have passed every
in-memory contract, rendered `enabled`, and shipped a fix that fixed nothing.

Both selects now name `metadata` and `governance`, and a contract test asserts
the exact select strings — the only kind of test that can catch this, since a
fixture membership has `metadata` because the fixture author wrote it.

Proven from the member's side, six ways:

```text
PASS an unrestricted member's composer is enabled
PASS A MUTED MEMBER SEES THE RESTRICTION BEFORE THEY TYPE — the §11 exit clause
PASS an EXPIRED mute lifts itself, with no sweeper
PASS a custom role without verse.chat.write renders read_only
PASS the owner is exempt, because a muted-owner row can only be drift
PASS a channel policy denial still wins, ahead of everything else
PASS BOTH recipe services ask the authority, and NEITHER calls the policy helper any more
PASS the models SELECT the columns the resolver reads — the wrong-column trap, closed
```

**What was deliberately not done.** The resolver returns `read_only` for every
restricted case rather than naming which one.
`switchboardReadableChannelSummarySchema` is `.strict()`, so carrying a reason
would widen this repair into the wire contract, the frontend contract validator
and the wall controller. `read_only` achieves the thing that was broken — the
member sees the restriction before they type — and the refusal at the write still
names the exact cause (`CHAT_MUTED`, `CHAT_ROLE_CANNOT_POST`). **Recommended for
a later phase:** an additive `postingRestriction` token so the composer can say
*"you're muted until X"*; cost is four files and one enum.

**Zero live subjects today**: `verse_memberships` has 0 rows with
`metadata.muted_until` and 0 with `metadata.custom_role`, and `verses` has 0 rows
with `governance.roles`. The repair is correct and unexercised by real data.

### F3. The true lint baseline (§7.3)

`npx eslint .` in `rora-frontend`: **23 errors, 85 warnings, 45 files.** Phase 7's
count was exact; every brief since Phase 6 saying "8" is wrong. Measured before
and after this phase — **identical**, so nothing here added one.

**Errors, per file:**

| Errors | File | Rule |
|---:|---|---|
| 5 | `src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx` | `no-undef` |
| 5 | `vite.config.js` | `no-undef` |
| 4 | `src/main/sections/FeedSection.jsx` | `no-unused-vars` |
| 4 | `src/verseContext.js` | `react-hooks/rules-of-hooks` |
| 2 | `src/blocks/features/ownerSetupBlock.jsx` | `no-unused-vars` |
| 1 | `src/main/sections/VersesSection.jsx` | `no-unused-vars` |
| 1 | `src/blocks/features/collectionAtlasBlock.jsx` | `no-unused-vars` |
| 1 | `src/main/utils/verseVisuals.js` | `no-unused-vars` |

`src/verseContext.js` is the one worth a look on its own: four
`react-hooks/rules-of-hooks` errors are a correctness rule, not tidiness.

**Warnings** are 85 across 37 files, dominated by
`react-refresh/only-export-components` (a dev-experience rule) and
`react-hooks/exhaustive-deps`. The largest single file is
`src/blocks/features/grunge/aestheticProfileSharedView.jsx` at 18.

### F4. The ledger — everything still open across the program

Surveyed and **re-measured live**. Recommendations only; nothing here was fixed.

| # | Finding | Still open? | Recommendation |
|---|---|---|---|
| **L1** | **35 public tables browser-writable** (§A4) | **YES** | Highest priority. One artifact, same posture, same outside-in proof, after reading each table's consumers |
| **L2** | 68 `POLICY_GATED` tables never audited | **YES, never examined** | A policy-body audit is its own pass. Do not quote the §A4 survey as clearing them |
| **L3** | `unlisted` half-implemented (Phase 6 §I2) | **YES — and it has drifted: 8 live Verses now, not six** | Still accepted by two creator flows, the translation route and the control taxonomy; still honoured by no listing filter. Implement it or stop offering it — the population is growing |
| **L4** | `runtime.commandPanel.enabled` reader with no writer (§I3) | **YES** | `compiler.cjs:1432` still emits the hardcoded `enabled: true`. The panel's disabled branch remains unreachable dead code |
| **L5** | `upsertMembership` dead code that would lift a ban (§I4) | **YES — still zero callers** | Delete it. A latent trap next to a correct implementation, and deletion costs nothing |
| **L6** | Config Core `requiresStaged` computed and enforced by nothing (§I5) | **YES** | Only `shouldBlockPatch` has a consumer (`verseService.js:16743`). Config Core's, not the panel's |
| **L7** | `patchVerseChannel` validates no policy value (§I6) | **YES** | `verseModel.js:4001` still writes `String(writePolicy)` with no allowlist. `channelPolicyAllows` fails closed, so `write_policy: "everyone"` silently makes a channel owner-only |
| **L8** | Composer cannot name **which** restriction (§F2) | **NEW, opened by this phase** | Additive `postingRestriction` token; four files |
| **L9** | Nothing is deployed | **YES** | `origin/main` is still at the commit the program started from; every service directory is untracked. **The heartbeat writes nothing until the backend deploys**, so `platform_heartbeats` is 0 rows and every Verse reads `platform_heartbeat_never_reported` |

**Two corrections to the grounding documents**, both measured:

- Phase 6 §I2 says **six** live `unlisted` Verses. The live census is
  **8** (`invite_only` 50, `unlisted` 8, `public` 6).
- Phase 1's role census (`owner`/`member` only) still holds: **56 `owner`,
  41 `member`, no other value**, and **zero** memberships carry
  `metadata.custom_role`.

---

## G — Verification

### G1. This phase's gates

| §9 requirement | Result |
|---|---|
| **The RLS repair proven from the outside** | **Done.** `401 / 42501` on SELECT, INSERT, UPDATE and DELETE with the browser key. A grant read is reported too, but it is not the evidence |
| **The heartbeat's own absence detectable, rendering `unavailable` not a healthy zero** | **Done**, and this is where the phase's worst bug was found (§H1). Five named reasons, none carrying a `value` |
| **Every anomaly rule silent on a Verse behaving normally** | **Done.** 35 covered days of steady behaviour → `claims: []`, `nothing_unusual` |
| **Every claim reconstructible from stored rows** | **Done.** Every evidence value is three-state and names its exact window and metric keys; asserted per claim |
| **The composer fix proven from the member's side** | **Done**, plus the missing-column trap the brief did not anticipate |
| **Freeze diffs, justified** | **Freeze green, 8676/8676, no diff.** Three test expectations changed, each with its justification recorded at the assertion (§G3) |

### G2. Suites

| Suite | Result |
|---|---|
| **Phase 7.1 health extension** | **39/39** |
| Phase 0 execution contract | **149/149** |
| Phase 0a freeze | **8,676/8,676** |
| Phase 2 operations + isolation | **11/11** |
| Phase 3 operational telemetry | **17/17, 0 fail** |
| Phase 4 aggregate command | **15/15** (was red) |
| Verse Resources | **130/130** |
| Phase 5a | **34/34 contract, 16/16 pg proof** |
| Phase 5b | **37/37 contract, 15/15 pg proof** |
| Phase 5b.1 | **24/24 contract, 15/15 pg proof** |
| Phase 5c | **43/43 contract, 21/21 pg proof** |
| Phase 5d | **36/36** |
| Phase 6 | **37/37 contract; 7/7 parity, 61,440 paired assertions; 51/51 authority** |
| Phase 7 | **8/8** |
| Channel Hub runtime contract | **7/7** |
| Channel Hub member moderation | **20/20** |
| Frontend production build | **Pass**, 2,424 modules |
| Targeted ESLint on changed frontend files | **0 errors, 0 new warnings** |

**Pre-existing reds, unchanged and matching §9 exactly:**
`showcaseCommandsContract` **46/49** · `designStudioProductionIsolation`
**10/12** · `designStudioR4AuthorityApply` **11/12** ·
`showcaseCatalogCompilerContract` **62/63** · full lint **23 errors / 85
warnings**.

### G3. The three justified test diffs

1. `commandPanelPhase7.contract.mjs` — `health.version` 1 → **2**. The envelope
   gained `coverage` with real content, `claims` and `statusVector`.
2. `commandPanelPhase7.contract.mjs` — coverage reason
   `platform_heartbeat_not_installed` → `platform_heartbeat_never_reported`. The
   heartbeat **is** installed; what a reader sees now is that no tick has been
   retained. Both are `unavailable`, both carry no `value`, and the rule the test
   protects is re-asserted immediately below the change.
3. `commandPanelPhase4.contract.mjs` — `ROLE_DELETE` added (§F1).

A fourth change is not a diff in expectation: both Phase 7 diagnostics tests now
inject a coverage-reader stub. Without it they would make the one live network
call in a suite that has none, and pay a connect timeout to arrive at the answer
they were going to assert anyway.

### G4. What remains unproven

- **A real authenticated request → live rollup → panel round trip.** Production
  has **0** operational events and **0** rollups, so every health measurement is
  `never_reported` on every live Verse. Unchanged from Phase 7.
- **Real heartbeat coverage in production.** `platform_heartbeats` is 0 rows
  because the backend that would write to it is not deployed (L9). Every write
  path was exercised against the real table through real PostgREST by the smoke,
  then removed.
- **Thresholds tuned against real behaviour.** Phase 7's §H9 stands: with no
  behavioural sample the numbers are Phase 7's proposals, not measurements.
- **The 68 `POLICY_GATED` tables** (L2).
- **The composer repair against a real muted member** — zero exist live.
- **Browser evidence for the new Diagnostics rendering.** The build passes and
  lint is clean; no Playwright spec was added for coverage/claims rendering.

---

## H — Findings

### H1. `new Date(null)` is the epoch, and it produced the exact defect §4.5 forbids

The live smoke's first run reported:

```text
✗ an empty store is unavailable/never_reported — NOT a covered zero — {"state":"ok","value":0}
```

`asMs(null)` did `new Date(value).getTime()`. **`new Date(null)` is not `Invalid
Date` — it is `0`, a perfectly finite number.** So an absent `earliestRetainedAt`
sailed through the "has the heartbeat ever reported?" guard, the evaluator went on
to compute coverage against a window it could not attest, and **an empty store
rendered a healthy zero — in the one file whose entire job is to refuse one.**

The same coercion was hiding in `slotFor`, where `slotFor(null)` answered
`1970-01-01T00:00:00Z` — a valid-*looking* slot fifty-six years in the past.

Both now guard `value == null || value === ""` explicitly, with the reasoning at
the guard, and a contract test named as a regression guard.

**No design review would have found this.** It is a one-character type coercion
that produces a plausible number. Phase 7's §6 caution — *"the hardest defects in
this program were never what the brief worried about; none was found by reading a
design"* — held again.

### H2. A survey that reported the opposite of the truth

The first run of `auditPublicSchemaExposure.mjs` printed **`EXPOSED: 0`** against
a database with 35 browser-writable tables, and would have been quoted as an
all-clear.

`information_schema.role_table_grants.privilege_type` is the **domain type**
`character_data`, and `pg` has no parser for an array of an unknown domain — so
`array_agg(privilege_type)` arrives as the raw **string** `"{DELETE,INSERT,…}"`.
`new Set(thatString)` is a set of **characters**, `has("INSERT")` is false, and
every writable table classified as read-only.

Fixed with `::text` on both the aggregate and its empty default, and
`classifyExposure` now **throws** on a non-array rather than guessing. §9's
caution 5 — *"a test that reports the wrong thing is worse than one that fails"* —
made literal: the classifier fails loudly instead of quietly.

### H3. Writers multiply rows, and a row cap would have disabled the feature by growing

The coverage read was first capped at 20,000 rows with truncation treated as a
failed read (Phase 3's rule for rollups).

**A slot written by three live instances is three rows.** 36 days of baseline at
a 300s cadence is 10,368 slots — but **31,104 rows** at three instances. A
perfectly healthy three-instance deployment would have exceeded the cap on every
diagnostics read and rendered coverage permanently `unattested`: the monitoring
disabling itself by the platform succeeding.

This is 5c's law in a new place — *a sliced counter partitions, but writers
multiply* — and it is the same shape as the counter/gauge trap 5c found.

Replaced with a **read horizon**: the read is ordered newest-first, and a capped
read reports `readCoversFrom`. A window starting before it is refused by name
(`coverage_window_exceeds_read_limit`) while the current hour and the selected
window — the parts a reader is actually looking at — stay attested, and no
partially-read day enters a rate baseline. The cap is now 50,000 narrow rows, in
line with the 100,000-row rollup read the same request already performs.

### H4. `expectedSlots` counted a slot that mostly preceded its window

Flooring the window's start meant a window of `[11:59, 12:00]` expected the 11:55
slot — four of whose five minutes happened before the window began — and then
reported it missed. `from` is now rounded **up** and `to` **down**, so a slot
counts only when it lies entirely inside the window, and the observed-slot scan
uses the same bound (`firstSlotInWindow`) so the two sets cannot drift one slot
apart.

### H5. The most tempting heartbeat store was world-writable, and repairing it does not make it the right home

Phase 7's §E1 semantic objection stands on its own and is worth restating so it
is not re-litigated: `system_settings` is a settings table, not a tick log. It is
now secured; it is still the wrong home.

### H6. Coverage cannot be retained for less time than the rows it qualifies

Not obvious until the retention number had to be chosen. A 90-day tick table
against 400-day hourly rollups would create a window where a measurement is
readable and its own coverage is not — a coverage gap manufactured by the
coverage table itself. Aligning the two retentions is the rule; the cost (115,200
rows per writer) is negligible.

### H7. The environment cannot run `fetch` against Supabase at all

Node's `fetch` (undici) applies a **non-configurable 10s connect timeout**, and
DNS to the Supabase host takes ~15s from this WSL2 environment. Measured: every
`fetch` attempt fails at ~10.5s with `Connect Timeout Error`, **warmed DNS or
not**, while `node:https` reaches the same host in 15,187ms.

This is broader than the brief's caution 7 (*"DNS may take 15 seconds; report a
skip"*) — it is not slowness, it is **total failure**, and it means
`supabase-js` cannot be exercised from this machine at all without a custom
fetch. The RLS driver uses `node:https` directly; the smoke reuses 5c/5d's
`family: 4` agent. Reported rather than dressed up: the backend-path proof in §A3
goes over the same PostgREST endpoint with the same key and the same grants, and
only Node's HTTP client differs.

### H8. What Phase 8 needs

- **Preserve the projection boundary.** Phase 7's §H11, extended: a terminal may
  render the versioned `health` object, but it must not recompute an aggregate,
  infer a missing signal as zero, **invent a score** (`statusVector.score` is
  `null` by decision and the payload says so), or paraphrase
  `coverage.claimText` — shortening *"at least one instance"* into something that
  sounds like *"all of them"* is the overclaim the heartbeat exists to prevent.
- **`health.version` is now 2.** Branch on it.
- **The rate rules will be silent for at least 35 days after the first deploy**,
  and correctly so. A terminal must render `insufficient_history` as a real
  outcome rather than as an empty state.
- **L1 is a security backlog, not a health one**, and it is the largest single
  finding in this report.

### H9. What this brief failed to anticipate

**That the composer repair had a database-projection half.** §7.2 describes the
fix precisely — *"`buildPostingState` asks the authority rather than the policy
helper"* — and that description, implemented exactly, would have shipped a repair
that changed nothing. The restriction data was not in the SELECT.

This is the [[self-verse-verification-gap]] shape again, and it generalises: **a
repair that moves a decision to a better-informed function is only complete if
that function's inputs are actually loaded.** Contract tests cannot catch it,
because a fixture contains whatever the fixture author wrote. The guard that
works is a test asserting the literal select string — ugly, and the only thing
between a green suite and a live no-op.

---

## Files

### Added

- `backend-logic/scripts/sql/2026-08-20_system_settings_rls_repair.sql`
- `backend-logic/scripts/sql/2026-08-20_platform_heartbeat.sql`
- `backend-logic/scripts/applySystemSettingsRlsRepair.mjs`
- `backend-logic/scripts/applyPlatformHeartbeat.mjs`
- `backend-logic/scripts/auditPublicSchemaExposure.mjs`
- `backend-logic/scripts/smokePlatformHeartbeat.mjs`
- `backend-logic/scripts/writePlatformHeartbeat.mjs`
- `backend-logic/verseArch/platformHeartbeat/platformHeartbeatContract.js`
- `backend-logic/verseArch/platformHeartbeat/platformHeartbeatCoverage.js`
- `backend-logic/verseArch/platformHeartbeat/platformHeartbeatModel.js`
- `backend-logic/verseArch/platformHeartbeat/platformHeartbeatReader.js`
- `backend-logic/verseArch/platformHeartbeat/platformHeartbeatWriter.js`
- `backend-logic/verseArch/operationalTelemetry/operationalHealthClaims.js`
- `backend-logic/tests/healthExtension.contract.mjs`

### Modified

- `backend-logic/server.js` (heartbeat armed beside the schedulers)
- `backend-logic/scripts/pruneOperationalTelemetry.mjs` (heartbeat retention)
- `backend-logic/package.json` (`heartbeat:tick`, `test:command-panel-phase71`)
- `backend-logic/verseArch/operationalTelemetry/operationalHealthDiagnostics.js`
- `backend-logic/verseArch/operationalTelemetry/operationalTelemetryService.js`
- `backend-logic/verseArch/services/channelHubChatAuthority.js`
- `backend-logic/verseArch/channelHub/wall/wallSummaryService.js`
- `backend-logic/verseArch/channelHub/wall/wallSummaryModel.js`
- `backend-logic/verseArch/channelHub/dock/dockService.js`
- `backend-logic/verseArch/channelHub/dock/dockModel.js`
- `backend-logic/tests/commandPanelPhase7.contract.mjs` (§G3)
- `backend-logic/tests/commandPanelPhase4.contract.mjs` (§F1)
- `rora-frontend/src/blocks/features/commandPanelDiagnostics.jsx`
- `rora-frontend/src/verse-channel-hub.css`

---

## Exit test

> *An anonymous client cannot write to any table it should not; the heartbeat
> distinguishes a quiet Verse from a substrate outage; a Verse behaving normally
> produces no anomaly; and a restricted member sees the restriction before they
> hit it.*

| Clause | |
|---|---|
| **An anonymous client cannot write to any table it should not** | **PARTIAL, and honestly so.** `system_settings` is closed and proven closed from outside. **35 tables remain open** — surveyed, listed, and left to a pass with the authorization to repair them. The clause the brief called *"the one that mattered before this phase existed"* is answered for the table it named and measured for the rest |
| **The heartbeat distinguishes a quiet Verse from a substrate outage** | **YES** — for the intervals one bounded read can attest, under the explicitly-stated `at_least_one_instance` claim, and reporting `unattested` by name everywhere else |
| **A Verse behaving normally produces no anomaly** | **YES**, demonstrated against 35 covered days of steady behaviour |
| **A restricted member sees the restriction before they hit it** | **YES**, and it needed two SELECT columns the brief did not know were missing |
