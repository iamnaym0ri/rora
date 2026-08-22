---
doc_key: command_panel_phase_3_report
title: Command Panel V2 — Phase 3 Telemetry and Rollup
date: 2026-08-19
status: complete
---

# Command Panel V2 — Phase 3 Telemetry and Rollup

Section A was completed before schema design. Sections B–G preserve the initial
design and interrogation written **before** any database write, then record the
one runtime-access correction found by the post-apply smoke read and the exact
final result. The implementation was exercised against an in-memory store
before the authorized DDL was applied. No history was backfilled.

## Status ledger

| Item | Status | Evidence / disposition |
|---|---|---|
| Phase 3 grounding and live recon | Fixed | Section A; six required reports, current source, live read-only schema and size probes |
| Two-table design and interrogation | Fixed | Sections B–C and `backend-logic/scripts/sql/2026-08-19_command_panel_operational_telemetry.sql` |
| In-memory emission/rollup/read implementation | Fixed | 17/17 Phase 3 contract tests; forced writer/read failures included |
| Production DDL application/read-back | Fixed | Final artifact applied live at recorded SHA-256; exact catalog/privilege match; zero backfill rows |
| Runtime service-role table access | Fixed after smoke-read finding | Initial structural DDL omitted direct-pg API grants; final artifact adds least-privilege grants only on the two new tables and the real runtime client now reads them |
| Phase 4 rendering | Deferred by brief | This phase exposes data; it does not draw gauges or rebuild Insights |
| Existing signal-table retention | Audit mismatch / deferred | Separate owner; measured and recorded in G |

## A — Recon (completed before schema design)

### A1. What the panel displays today

All current numbers are live reads or client-memory counts. None is a durable
historical Command Panel series.

| Surface / value | Current source and definition | Window/cache | Lifecycle and failure behavior |
|---|---|---|---|
| Insights — Members | `controlOverviewService.buildMetrics` → `verseModel.countActiveMembers` → `verse_memberships` where `status='active'` | Read time; no cache | Removed/inactive membership disappears. `safeCount` currently turns any read failure into available zero (incorrect). Archive preserves rows. |
| Insights — Posts | `countVersePosts` first finds **active members'** subaccount ids, then counts `rora_posts.verse_subaccount_id` | Read time; all time | Removing a member makes their retained posts disappear from this number. Read failure becomes available zero. This is not a sound Verse-content definition. |
| Insights — Active rooms | `countActiveRooms` / active room rows | Read time; current | Archived room disappears; archived Verse retains rooms. Read failure becomes available zero. |
| Insights — Post likes | Sum `rora_posts.like_count` for posts authored by currently active members | Read time; all time | Member removal also removes retained posts' likes from the displayed total. Read failure becomes available zero. |
| Insights — Messages | `getVerseAnalyticsSummary(window='all')`; messages join `verse_chat_rooms.verse_id` to `verse_chat_messages.room_id` | Read time; all time | Messages survive room archive and Verse archive. The Phase 0 wrapper is honest on read failure. |
| Insights — Open reports | `getModerationSummary`; strict `status='open'` field, with reviewing/escalated returned separately | Read time; current | Non-missing-table errors and thrown reads still return `available:true` plus zeros. This is a repository-truth defect not stated accurately by the brief. |
| Insights — Last activity | Maximum latest chat message (active rooms) and latest post (current/non-null membership subaccounts) | Read time; all time | Member removal and room archive can move the value backwards. No activity is represented as unavailable with prose. Other read failures are swallowed by `safeValue`. |
| Insights — Recent activity list | `verse_owner_audit_events`, owner-control projection | Stored event rows; most recent bounded list | Separate from `verse_audit_events`; archive retains it. It is owner/config history, not member activity. |
| Analytics — Messages | Room-scoped message count | Selected `24h/7d/30d/all` by message `created_at` | Honest three-state envelope after Phase 0. |
| Analytics — Active senders | Distinct `sender_subaccount_id` from all fetched message rows in scoped rooms | Selected window | JS distinct over an unpaginated Supabase result can undercount above the API row cap. |
| Analytics — Recipe messages | `verse_chat_messages.recipe_instance_id` | Selected window | Live legacy rows are not consistently instance-stamped; a real room-scoped message can therefore be absent. |
| Analytics — Channels | Current `verse_chat_channels` row-array length | **All time/current despite selected window** | A 7-day sheet mixes this gauge with windowed events. Read failure is unavailable. |
| Analytics — Pins | `verse_channel_pins` count | **All time despite selected window** | Mixed-window defect. |
| Analytics — Open/resolved reports | `verse_moderation_reports` by strict status and `created_at` | Selected window | “Resolved in window” actually means *created* in the window, not resolved then. |
| Analytics — Access requests | `verse_channel_access_requests` count | **All time despite selected window** | Mixed-window defect. |
| Channel analytics | Message/sender rows by `channel_id`; pins by Verse+channel | Selected window for messages/senders; all time pins | Same mixed-window and distinct-row-cap concerns. |
| Stats sheet — rooms/channels/members/pins/access/setup | Mixture of hydrated `verseRooms`, local channel arrays, hydrated members, local pins/access requests, and completed setup tasks | Client memory at overlay time | Array length reflects what was hydrated, not necessarily a complete database count. A resource/member deletion changes the next hydration. |
| Stats sheet — server analytics | Same analytics endpoint values above | User-selected window plus hidden all-time gauges | Same mixed-window problem. |
| Hearth/Open Hours stats | Recipe live-context analytics computed by their recipe services | Read time; recipe-specific | Separate definitions and wrappers; not the generic analytics service. |
| Diagnostics sheet counts | Hydrated rooms, setup tasks, access requests, pins, manifest command rows, and command groups | Client memory / manifest | These are snapshot/debug facts, not durable operational history. |
| Moderation command badge | `recipeState.moderation_summary.open_reports`; adds `!` if escalated exists | Read time; current | A moderation DB outage can currently render `0` because `getModerationSummary` lies on non-missing-table errors. |

Archive is a soft status change and preserves all source rows. Resource deletion
soft-deletes/archives Resource Core rows; it does not delete posts that once
referenced them. Member removal changes active-membership and any metric scoped
through active subaccounts even though the member's content stays stored. That
last coupling is why the Phase 3 canonical post/like definition does not inherit
the current Insights query.

### A2. Duplicate or conflicting definitions

1. **Members.** Insights counts active membership rows; the stats sheet uses a
   hydrated members-array length; Verse payloads expose active memberships. The
   canonical definition is one active `verse_memberships` row. A partial client
   array is never a count authority.
2. **Posts and likes.** Insights scopes content through *currently active
   authors*. Feed/recipe surfaces scope self-Verse posts with the durable
   `rora_posts.verse_id`. The latter wins: removing a member must not silently
   rewrite the Verse's retained content history.
3. **Open reports.** Analytics counts strict `open` created within the selected
   window; the moderation summary exposes strict current `open`, `reviewing`,
   and `escalated`; Hearth calls the actionable queue the sum of all three; the
   badge displays strict open and separately decorates escalation. Phase 3 keeps
   named rows for each status plus `moderation.reports.actionable`; it never
   overloads “open.”
4. **Messages.** Room-scoped messages and recipe-instance-stamped messages are
   different populations on live data. Room scope wins for the current entity
   gauge because `verse_chat_messages` has no `verse_id` and legacy live rows
   are not guaranteed to carry `recipe_instance_id`.
5. **Rooms/channels/pins/access requests.** Client array lengths compete with
   exact server reads, while the analytics selector visually applies a window
   to values that are actually current/all-time. Phase 3 makes current gauges
   explicit and keeps event-window counters separate.
6. **Last activity.** Existing logic looks only at active rooms and current
   membership subaccounts. Phase 3 activity history is emitted from observed
   Verse requests after the cutover. The current legacy timestamp may be shown
   separately, but it is not backfilled into history.
7. **Audit history.** `verse_audit_events` records moderation/trust actions;
   `verse_owner_audit_events` records owner/control-plane actions. They are two
   intentionally disjoint stored streams, not a complete member-activity log
   and not a safe source for success/failure health.
8. **Reader/Showcase/Discovery/Atlas structural counts.** Recipe UI arrays
   derive works/topics/series/prompts/tags/sections from post metadata, while
   generic Insights calls everything a post. Phase 3 counts the declared entity
   from its canonical metadata field, not from a generic post total.

### A3. Phase 2 declared vocabulary and canonical sources

| Recipe | Countable entities → source | Health signals |
|---|---|---|
| `channel_hub` | rooms → active `verse_chat_rooms`; channels → active `verse_chat_channels`; messages → all `verse_chat_messages` joined through Verse rooms | `message-writes` (write), `channel-reads` (read), `realtime-dependencies` (dependency) |
| `reader` | works → unarchived `rora_posts.metadata.reader.kind='work'`; topics → distinct non-empty `topicKey` among those works | `publication-writes`, `archive-reads`, `reference-dependencies` |
| `showcase_wall` | works → `metadata.showcase.kind='work'`; series → distinct non-empty normalized series labels | `publication-writes`, `gallery-reads`, `media-dependencies` |
| `hearth` | prompts → current-instance `verse_prompts`; traces → visible, unexpired `verse_presence_traces`; drops → visible `verse_hearth_drops` | `prompt-writes`, `presence-reads`, `room-dependencies` |
| `open_hours` | cadences → active current-instance `verse_cadences`; responses → visible responses joined through current-instance prompts; rituals → runs joined through current-instance cadences | `cadence-writes`, `response-reads`, `schedule-dependencies` |
| `discovery_loop` | media-posts → `metadata.discoveryLoop.kind='media_post'`; prompts → distinct prompt/drop keys; tags → distinct tags across interest/general/mood arrays | `media-writes`, `feed-reads`, `media-dependencies` |
| `collection_atlas` | entries → `metadata.collectionAtlas.kind='entry'`; sections → distinct section keys; sources → active Verse-scoped `verse_resources` (the exact Resource Core array the Source Cabinet displays) | `entry-writes`, `source-reads`, `source-dependencies` |

A final read-only live probe of one active instance per recipe returned: Channel
Hub rooms/channels/messages **3/7/6**; Reader works/topics **3/2**; Showcase
works/series **1/0**; Hearth prompts/traces/drops **1/0/2**; Open Hours
cadences/responses/rituals **1/1/7**; Discovery media-posts/prompts/tags
**1/0/0**; and Collection entries/sections/sources **1/1/4**. Every envelope
was `ok`, including the legitimate zeros.

Plausibility gaps found: Phase 2 declared names, not source/lifecycle semantics.
“Sources” could have meant provenance fields, attached ids, or Resource Core;
the shipped Source Cabinet proves Resource Core is the UI authority. “Prompts”
in Discovery Loop includes both prompt and drop labels, so the canonical count
is distinct prompt/drop keys, not rows in `verse_prompts`. The obvious generic
metrics members, moderation queue, posts, likes, pins, access requests, and
member activity are platform metrics and were not recipe declarations; they
therefore receive explicit platform/moderation/activity metric families rather
than being smuggled into a recipe countable.

### A4. Existing emitters

- `verse_audit_events`: best-effort moderation/trust audit records. It can have
  a nullable actor, but its event vocabulary says what an operator changed, not
  whether a recipe read degraded or a dependency became unavailable.
- `verse_owner_audit_events`: best-effort owner/control-plane audit records.
  Likewise durable and useful as an audit list, but deliberately sparse and not
  a member-presence or service-health stream.
- `self_verse_signal_events`: real high-volume emission, but owned by Discovery
  Loop engagement/ranking and legally requires viewer ids plus engagement-only
  target/event CHECKs. It is unusable for operational telemetry.
- Phase 0 command results: a useful client-observed operational source at the
  single execution seam. They are emitted as `command.result` with their typed
  state, but they do **not** prove that every underlying backend write happened;
  an `accepted` result specifically means a visible destination took over.

### A5. Existing signal retention and live growth (read-only, 2026-08-19)

| Table | Rows | Allocated size | Observed time span / recent rows | Retention |
|---|---:|---:|---|---|
| `self_verse_signal_events` | 13 | 98,304 B | 2026-07-09 → 2026-08-07; 5 in last 30d (~0.17/day over that window) | None |
| `self_verse_interest_profiles` | 1 | 49,152 B | One durable profile | None |
| `self_verse_target_signal_stats` | 2 | 49,152 B | Created 2026-07-09; no new row in last 30d | None |
| `verse_audit_events` | 80 | 122,880 B | 18 in 7d; 33 in 30d | No phase-owned purge found |
| `verse_owner_audit_events` | 463 | 737,280 B | 58 in 7d; 222 in 30d | No phase-owned purge found |

The existing signal fold is write-driven (event insert followed by profile and
target-stat read/upsert), not a scheduler despite `recomputed_at`. Neither
signal SQL nor current code contains prune/purge retention. Current volume is
small, so no extrapolation beyond the measured ~0.17 raw signal events/day is
defensible; the structural risk is unbounded growth if adoption changes.

## B — Schema (pre-application design and interrogation)

### B1. Full DDL artifact and purpose

The exact final DDL artifact is
`backend-logic/scripts/sql/2026-08-19_command_panel_operational_telemetry.sql`.
It preserves the pre-application table design and adds the explicit runtime
grants documented in B7. It creates exactly:

1. `verse_operational_events`: a 90-day raw event log scoped by Verse and the
   exact recipe instance. Stable closed families/classifications surround
   extensible bounded `event_name` and `outcome` tokens. Actor coordinates are
   nullable, making a viewerless system event legal. `event_value` carries an
   integer entity snapshot when needed; metadata is a bounded application-owned
   object and never stores command messages or user content.
2. `verse_operational_rollups`: one deterministic current/hour/day row per
   Verse, recipe instance, and metric key. Internal JSON aggregates mirror the
   existing signal-stat pattern. `value_state`/`reason` prevent a failed read
   from becoming an aggregate with a plausible value. Current rows use the UTC
   epoch sentinel; history uses real UTC hour/day starts.

No foreign key is intentional. Archive/discard must not cascade-delete the
history, actor deletion must not break a system write, and the existing signal
pattern has the same loose durable scoping. RLS is enabled with no browser
policy. The final artifact explicitly grants only the model's required table
operations to `service_role`; `anon` and `authenticated` receive neither a
table grant nor an RLS policy.

### B2. Index cost justification

- Event `(verse_id, recipe_instance_id, created_at desc)` is the scope/history
  read and “history starts at” index.
- Event `(verse_id, recipe_instance_id, event_family, target_type, target_key,
  created_at desc)` earns its write cost by serving the one-bucket fold after
  emission without scanning unrelated events.
- Event `created_at` is the global 90-day hard-delete walk.
- Partial unique event correlation index makes client retries idempotent while
  imposing no entry for system events without correlation ids.
- Rollup primary key is also the exact PostgREST upsert conflict key.
- Rollup scope/history index serves one authorized Phase 4 read across all
  declared metrics.
- Partial `retain_until` index is the bounded historical-rollup deletion walk;
  current rows do not bloat it.

### B3. Retention in the design

Raw events hard-delete at 90 days. Hourly rows retain 400 days (enough for a
year-over-year hourly view with margin). Daily entity/gauge rows retain 1,095
days. Current rows are a bounded one-per-metric coordinate and stay while the
soft Verse record stays. Closed rollups remain valid after raw events age out;
their `sample_count`, event bounds, and `recomputed_at` state exactly what was
folded, and the service does not pretend they can still be recomputed.

### B4. Rollback and recovery

Before any consumer relies on the substrate, rollback is `DROP TABLE
verse_operational_rollups; DROP TABLE verse_operational_events;` in that order.
That is destructive and is **not** authorized or executed by this phase. Code
rollback is independent because all emission is best-effort. Once raw history
has been deleted, it is not reconstructable; rollups can be exported before a
regretted drop. No pre-Phase-3 history exists and no backfill is planned.

### B5. No-DDL alternative

The only no-DDL option is computing every number from operational source rows
on each read and discarding it—today's system—or writing operational meanings
into audit/engagement tables that do not own them. The first cannot answer
growth/activity/failure history. The second violates live CHECKs, viewer
requirements, retention ownership, and domain isolation. There is no honest
no-DDL implementation of this phase.

### B6. Required design interrogation

**Types/CHECKs that are expensive to get wrong:**

- `verse_id bigint` matches membership/resource/audit domains and safely widens
  today's integer Verse key.
- `recipe_instance_id uuid` matches the live table. It is `NOT NULL` because an
  operational metric without a declared recipe instance has no trustworthy
  countable/health vocabulary. This does **not** reproduce the viewer problem:
  both actor columns are nullable and system events are tested with both null.
- Exact event names are deliberately *not* a CHECK enum. Free-form unbounded
  names would be dangerous, so the database enforces a dotted format while the
  application registry enforces which names are accepted.
- `event_value bigint` is intentionally boring: all Phase 3 samples are counts
  or epoch milliseconds. Scores/floats are out of scope.
- `aggregate jsonb` is the compatibility seam that is hardest to convert later;
  it follows the existing stats pattern but is never an untyped public API. The
  service validates/folds a bounded key set and wraps every returned numeric.
- The rollup primary key includes the recipe instance so a later migration does
  not merge histories. `bucket_start` is non-null; the epoch sentinel avoids
  nullable-unique behavior and makes upsert portable.
- `value_state` is the inherited three-state vocabulary. Non-ok rows are
  database-constrained to `{}` plus a reason, preventing stored fake zeros.

**Phase 7 extension:** it can add named health observations and new outcome
tokens in the application registry without DDL. The stable database families
(`health`) and target (`health_signal`) already fit probes, recoveries, and
dependency transitions. A genuinely new top-level family/target would require
a reviewed CHECK migration, which is intentional rather than accepting arbitrary
domain reuse.

**Viewerless events:** legal. `actor_user_id` and `actor_subaccount_id` are both
nullable; no CHECK couples them. The service test fixture emits with neither.

**Run twice:** table and index creation are idempotent; RLS, comments, and GRANT
statements are repeatable. `IF NOT EXISTS` cannot repair drift, so the required
catalog read-back compares every column, constraint, index, RLS flag, policy,
and final API privilege after apply.

### B7. What was applied and read back

The artifacts were applied directly to the live production database using the
backend `.env` connection, as required by the repository rules.

- Pre-apply `to_regclass` read: both target tables were absent.
- Initial artifact SHA-256:
  `692b24dc150dd4619c4a5daf0d7ec2a7954a7d6ca701b8339adab507c5fb7333`.
  It created only `verse_operational_events` and
  `verse_operational_rollups`.
- Initial structural read-back: 17/17 event columns, 18/18 rollup columns,
  12/11 constraints, 5/3 indexes, defaults, comments, RLS, and zero policies all
  matched the written design. Both tables had zero rows and the exact artifact
  ran twice successfully.
- The required real-client smoke read then returned HTTP 403. Direct-pg table
  creation had not inherited a dashboard/API default privilege, so the design's
  statement “the backend service role can operate” was false even though RLS
  and the schema were correct. This was caught before handoff or consumer work.
- The design was corrected by adding only these repeatable grants on the two new
  tables: `service_role` gets SELECT/INSERT/DELETE on events and
  SELECT/INSERT/UPDATE/DELETE on rollups. `anon` and `authenticated` get no
  grant. No column, CHECK, index, retention coordinate, existing table, or data
  row changed.
- Final artifact SHA-256:
  `26361147f7b6b0d40f13fe4bf2abbb547435f49f676f677387b44f3c0cd30be8`.
  It was applied and then run a second time successfully.
- Final security read-back: RLS enabled on both tables, zero policies, and
  exactly the seven service-role privileges above. The actual Supabase
  `service_role` runtime client now reads both tables with HTTP 200.
- Transactional runtime-role proof (rolled back): after `SET LOCAL ROLE
  service_role`, event insert/select/delete and rollup insert-on-conflict-update/
  delete all succeeded. The earlier viewerless/state-shape transaction also
  proved that an `unavailable` rollup carrying `{"value":0}` is rejected with
  CHECK violation `23514`.
- Final data read-back: zero operational event rows and zero rollup rows. No
  history was backfilled or synthesized. `self_verse_signal_events` remained at
  13 rows and `self_verse_target_signal_stats` at 2.

**Designed versus landed:** the initial structure landed exactly, but its access
assumption was incomplete. The final recorded design and live database now
match, including explicit least-privilege API access. The difference and both
artifact hashes are retained here rather than silently rewriting the history.

## C — Vocabulary (pre-application)

Closed families: `activity | entity | health | command`. Closed target types:
`verse | countable_entity | health_signal | command | platform_metric`. Closed
outcome classes: `success | failure | degraded | unavailable | neutral`.

Initial named events are `activity.request`, `entity.snapshot`, `health.write`,
`health.read`, `health.dependency`, and `command.result`. Outcomes include the
Phase 0 typed command states plus `succeeded`, `failed`, `degraded`,
`available`, `unavailable`, and `observed`. Names/tokens are added to a reviewed
application registry, not a database migration. Health target keys must be in
the active recipe's Phase 2 declaration; countable target keys receive the same
validation.

## D — Emission design and landed implementation

Emission lives at two implemented choke points:

1. `operationalTelemetryObserver.js` is mounted before the recipe subrouters.
   It observes an authenticated Verse request only after the response emits
   `finish`, resolves the active recipe instance on the server, and excludes the
   telemetry endpoints themselves. Every matched runtime request can emit
   `activity.request`. A data registry then limits health observations to paths
   that have the declared meaning: a room edit cannot become a successful
   message write, a Reader profile edit cannot become a publication write, and
   an Open Hours response feature cannot become a cadence write. There is no
   `if (recipeKey === ...)` or recipe switch in the observer.
2. Phase 0's `settle` seam calls the fire-and-forget
   `emitCommandResultTelemetry` helper with the exact typed result and duration.
   The backend intake is authenticated, rate-limited, Zod-validated, restricted
   to an owner or active member, and resolves recipe identity server-side. Once
   authorized and valid it always returns `202`; a telemetry persistence failure
   cannot become a second user-visible command failure.

For server observations, rejected 4xx requests are neutral activity rather than
service failures. A 5xx read is `degraded`, a 5xx write is `failed`, and
502/503/504 marks the matching dependency `unavailable`; a later relevant 2xx
marks it `available`. Successful mutations schedule one debounced canonical
snapshot for the Verse/instance.

The Phase 2 catalog is the only recipe vocabulary source: runtime code derives
all 19 countables and all 21 health declarations directly from
`diversityCatalog.cjs`. Unknown recipes, undeclared entities, undeclared health
signals, event/family mismatches, and invalid typed outcomes fail closed before
storage.

The shared authority is intentionally not an emitter: permission says whether
work may proceed, not whether it succeeded. Editing every canonical writer
would have coupled this phase to seven service implementations. The response
observer supplies additive HTTP coverage, while the command seam supplies the
client-observed result that the server cannot otherwise know. All emitter paths
catch and log storage failures with the existing logger. The operation has
already completed or is run before a detached emission, so telemetry cannot
replace its response or thrown error.

One boundary remains unavoidable: a browser network failure before the command
result reaches the backend is invisible to the backend logger. The helper still
fails safely for the user, but command results are therefore supporting
client-observed evidence, never the authority for backend write health.

## E — Rollup design and landed implementation

- Entity, platform, and moderation gauges are captured as a `current` row plus
  a UTC `day` snapshot. Daily is adequate for “are we growing”; the latest
  successful observation owns that day's point. Snapshots happen on an
  authorized analytics read and, with a five-second debounce, after a successful
  recipe mutation. No pre-cutover timestamp is synthesized.
- Activity, health, and commands use UTC `hour` buckets. This is fine enough for
  “when are people here” and operational failures without minute-level storage
  noise.
- Event-backed metrics use a write/read hybrid: insert the raw event, read only
  the affected hour from the raw log, fold counts/unique actors/last success/last
  failure/current dependency state, and upsert the deterministic row. Reads
  recompute the still-open requested hour so a concurrent last-writer race is
  repaired. Closed rows remain valid after their raw source ages out.
- Gauge snapshots batch-insert the evidence rows, then batch-upsert current and
  daily rows. A failed source produces an `unavailable` rollup with `{}` rather
  than preserving a plausible old current value.
- Source-row and event folds are explicitly paginated and capped; exceeding the
  cap is `unavailable`, never a partial count. Rollup reads paginate with a
  stable primary-key-compatible order and filter at the database by the
  authorized metric families. This avoids Supabase's default row limit silently
  dropping history.

Every row records `sample_count`, first/last event timestamps, and
`recomputed_at`. The API also returns `historyStartsAt`, which remains null until
an actual post-cutover observation exists.

## F — Reads, authority, and metric exit trace

### F1. Route and authority

`GET /verses/:id/operational-telemetry?scope=analytics|diagnostics&window=...`
accepts `24h`, `7d`, `30d`, or `all`. Analytics requires
`verse.analytics.view` and returns entity/platform/moderation/activity families.
Diagnostics requires `verse.diagnostics.view` and returns health/command
families. The route resolves an owner/active-member actor through the Phase 1
authority and then calls `can(actor, capability)`. The active recipe instance is
resolved server-side; a client cannot select a recipe key or instance id.

The database JSON aggregate is never returned raw. Every numeric member,
including `sampleCount`, is serialized with `okValue`, `unavailableValue`, or
`notApplicableValue`. A declared metric whose read fails is `unavailable`; a
countable the recipe does not declare is `not_applicable`; only a successful
exact empty read can be `ok: 0`. If the rollup query throws, fails, or exceeds
its safety cap, every requested value is returned unavailable with no `value`
field. If a fresh snapshot cannot be persisted, an older current row is removed
from that response instead of masquerading as current truth.

### F2. Canonical-definition winners

- Membership means active `verse_memberships`, not a hydrated client array.
- Posts and likes use durable `rora_posts.verse_id`; removing an author from the
  Verse does not rewrite the retained-content count.
- Active rooms and channels are current status gauges. Message totals traverse
  every Verse room so room archive does not erase retained messages. Likewise,
  last content activity considers messages in archived rooms while the separate
  active-room gauge continues to filter them.
- Moderation rows preserve strict `open`, `reviewing`, `escalated`, and
  `resolved`, plus an explicitly named `actionable` sum. “Open” never silently
  means all three actionable states.
- Client array lengths and all-time values no longer inherit a selected event
  window. They are current rows; historical daily snapshots have their own
  timestamp.
- Owner and moderation audit streams remain separate audit lists. Neither is
  relabeled as complete member activity or health.

### F3. Exit gate: every prospective Phase 4 metric

Retention shorthand below is: current = one bounded row per metric coordinate;
day = 1,095 days; hour = 400 days. Supporting raw events retain 90 days.

| Current/potential panel value | Phase 3 disposition | Named rollup row, window, retention |
|---|---|---|
| Insights members | Ships | `platform.members.active`; current + day; current bounded / day 1,095d |
| Insights posts / post likes | Ships | `platform.posts.total`, `platform.posts.likes`; current + day; current bounded / day 1,095d |
| Insights active rooms | Ships | `platform.rooms.active`; current + day; current bounded / day 1,095d |
| Insights messages | Ships only where declared | Channel Hub `entity.messages.count`; current + day. Other recipes return `not_applicable`; the legacy generic recipe-message card does not ship. |
| Insights open-report number and moderation badge | Ships | `moderation.reports.open` plus `moderation.reports.escalated`; current + day; current bounded / day 1,095d |
| Insights last activity | Ships | `platform.activity.last_at` as epoch milliseconds; current + day; current bounded / day 1,095d. An exact empty source is `ok:0`, which Phase 4 must label “no activity yet.” |
| “When are people here” | Ships | `activity.requests.events` and `.unique_actors`; UTC hour; 400d |
| Recent activity list | Not a numeric rollup | It remains the bounded `verse_owner_audit_events` list and must be labeled owner/control activity, not member activity. |
| Rooms/channels/messages countables | Ships where declared | `entity.rooms.count`, `entity.channels.count`, `entity.messages.count`; current + day; current bounded / day 1,095d |
| Reader works/topics | Ships | `entity.works.count`, `entity.topics.count`; current + day; current bounded / day 1,095d |
| Showcase works/series | Ships | `entity.works.count`, `entity.series.count`; current + day; current bounded / day 1,095d |
| Hearth prompts/traces/drops | Ships | `entity.prompts.count`, `entity.traces.count`, `entity.drops.count`; current + day; current bounded / day 1,095d |
| Open Hours cadences/responses/rituals | Ships | `entity.cadences.count`, `entity.responses.count`, `entity.rituals.count`; current + day; current bounded / day 1,095d |
| Discovery media posts/prompts/tags | Ships | `entity.media-posts.count`, `entity.prompts.count`, `entity.tags.count`; current + day; current bounded / day 1,095d |
| Collection entries/sections/sources | Ships | `entity.entries.count`, `entity.sections.count`, `entity.sources.count`; current + day; current bounded / day 1,095d |
| Pins | Ships as an honest current gauge | `platform.pins.total`; current + day. It does not pretend to be “pins in selected window.” |
| Access requests | Ships as honest current gauges | `platform.access_requests.total` and `.pending`; current + day |
| Open/reviewing/escalated/resolved/actionable reports | Ships as current status gauges | `moderation.reports.<status>` / `.actionable`; current + day |
| Reports created/resolved in selected window | Does not ship | No transition emitter exists; daily status snapshots cannot answer that event question, and legacy “resolved” windows on `created_at`. |
| Messages sent in a selected window | Ships after cutover for Channel Hub | Sum hourly `health.message-writes.succeeded`; 400d. It is deliberately separate from the all-retained-message gauge. |
| Active senders in a selected window | Does not ship as one window-total | `health.message-writes.unique_actors` is exact per hour, but summing hours would double-count an actor. Phase 4 may graph the hourly value, not relabel it as a window-wide distinct count. |
| Recipe-stamped messages | Does not ship | Live legacy rows are not reliably instance-stamped; the metric is redundant with the canonical Channel Hub total/write rows. |
| Channel-specific messages/senders/pins | Does not ship | Phase 3 rows are Verse/recipe-instance scoped, not channel scoped. Keeping these requires a separately designed channel coordinate. |
| Hearth live prompt/responder/recent/pinned-drop/mood composite rows | Does not ship unless exactly represented above | These ad hoc live-read fields were not declared countables or named metrics. Phase 4 must drop them or first add a canonical definition/source. |
| Open Hours cadence status/live ritual/responders/closed/archive/streak/featured/broadcast/scheduler/reminder rows | Does not ship unless exactly represented above | A countable count is not a state or distinct-responder total. No approximate substitution is allowed. |
| Diagnostics rooms/pins/access counts | Ships from server rows | `platform.rooms.active`, `platform.pins.total`, `platform.access_requests.total|pending`; current + day, never hydrated-array lengths |
| Setup-completed, setup-task, manifest-command, and group counts | Does not ship as telemetry | These are structural/configuration diagnostics with no named canonical rollup. Phase 4 may keep nonnumeric config facts, but must drop these numbers or declare them. |
| Declared recipe write/read/dependency health | Ships | Every Phase 2 signal resolves to `health.<declared-key>`; UTC hour; 400d, including last success/failure and current dependency unavailability |
| Typed command outcomes | Ships | `command.results` with the six Phase 0 states; UTC hour; 400d |

Phase 3 deliberately does not render these rows. The current Phase 2 UI remains
unchanged until Phase 4; the “does not ship” decisions above are constraints on
that rebuild, not a claim that this phase removed the legacy sheets.

## G — Retention and lifecycle

- `verse_operational_events`: hard-delete at 90 days by `created_at`. Optional
  actor ids disappear with the raw event; member removal does not rewrite or
  immediately erase immutable operational evidence.
- `verse_operational_rollups`: historical rows carry `retain_until`; hour rows
  hard-delete after 400 days and day rows after 1,095 days. Current rows have no
  expiry but are bounded to one row per Verse/instance/metric coordinate and
  contain no member identifiers.
- Enforcement is implemented in `pruneOperationalRetention`. A successful emit
  or gauge refresh starts at most one detached pass per process-day, and
  `npm run cleanup:operationalTelemetry` is the explicit operator/scheduler
  entry point. With no traffic there is no new growth; expired rows wait for the
  next traffic-driven or explicit pass.
- Raw-event deletion does not delete closed aggregates. Retained rollups report
  sample count and recomputation bounds and are never rebuilt from an incomplete
  raw window.
- Archive stops normal serving/emission but preserves the instance history. A
  restore continues the same history without fabricated points. Room archive
  does not remove retained messages from the canonical message total or last
  content-activity source.
- Verse discard is a soft terminal lifecycle state. It does not trigger a new
  destructive telemetry cascade; bounded current rows remain and historical
  retention continues normally. A recipe migration remains isolated because
  the rollup key includes `recipe_instance_id`.
- Resource archive/removal can reduce current resource-backed counts while old
  daily points remain. Member removal changes the current active-member gauge
  but does not change Verse-scoped post/like totals or prior actor evidence.
- Existing Discovery Loop signal tables remain untouched and unbounded. The
  separate A5 finding includes all three live tables, including the interest
  profile table omitted by the brief's “two tables” shorthand.

## H — Verification

### H1. Phase 3 proofs

| Proof | Result |
|---|---|
| `npm run test:command-panel-phase3` | **17/17 pass**: catalog-derived vocabulary, narrow health ownership, boring fold, viewerless event, fail-closed undeclared target, emission failure isolation/operator log, honest zero/current+day/history start, forced read failure, paginated family-scoped rollup read, archive-stable last activity, retention targets, N/A semantics, typed command outcomes, client best-effort behavior, DDL isolation, shared read authority, and registry-driven count sources |
| Syntax checks | All new backend modules, cleanup script, schema, and modified `verseController.js` parse successfully |
| Canonical source probe | Read-only live probe succeeded for one active instance of all seven recipes; all 19 declared countables had an implemented source. Sample values are recorded in A3's source mapping/recon notes. |
| Live service read | The real service-role model read returned a complete Channel Hub diagnostics response with `historyStartsAt: null` and four honest `not_computed`/unavailable rows; both production tables remained empty |
| Forced event-store throw | Observed operation returned its original `{ sent: true }`; the detached failure was captured by the logger |
| Forced rollup-read failure | Overall read and every expected numeric/sample envelope were `unavailable/read_failed`; no envelope contained `value: 0` |
| Retention model | Test proved only `verse_operational_events.created_at < now-90d` and non-current rollups with `retain_until < now` are hard-deleted |
| Diff hygiene | Targeted `git diff --check` is clean; existing unrelated dirty-worktree changes were preserved |

### H2. Production DDL proof

The production evidence is detailed in B7: absent-before check; initial and
final SHA-256-bound applications; exact 17/18-column, 12/11-constraint,
5/3-index, RLS, policy, and service-role privilege read-back; final-artifact
second-run idempotency; real runtime-client HTTP 200; rolled-back
viewerless/state-shape and runtime-role CRUD proofs; zero backfill rows; and
unchanged Discovery Loop signal row counts. The final read-only row check still
found both operational tables empty, as intended—no fake production event was
inserted merely to populate a chart.

### H3. Prior-phase and surrounding regressions

- Phase 0 execution contract: **149/149**.
- Phase 1 authority parity: **7/7 suites**, **56,320 paired assertions** across
  1,280 actors; matrix: **6/6 suites**, 3,024 comparisons / 1,008 cases;
  server authority contract: **51/51**.
- Phase 2 identifier isolation: **7 clean scans**; operations contract:
  **11/11**; freeze: **7,706/7,706**. No freeze was regenerated.
- Frontend command registry: **154/154**; Channel Hub security:
  **14/14**; targeted authority/member-moderation Vitest: **39/39**.
- Phase 0 Playwright harness: **12/12**.
- Frontend production build: **2,417 modules**, successful; only the known chunk
  size warning. Targeted ESLint for the modified panel/helper is clean.
- Expected pre-existing reds remained at their documented baselines and were
  not changed: `showcaseCommandsContract` **46/49**,
  `designStudioProductionIsolation` **10/12**,
  `designStudioR4AuthorityApply` **11/12**, and
  `showcaseCatalogCompilerContract` **62/63**. Full frontend lint remains the
  known **23 errors, 0 warnings** in unrelated dirty files.

### H4. What remains unproven by design

No synthetic production observation was written, so a real deployed browser →
HTTP route → production event/rollup round trip was not manufactured in this
phase. The equivalent contracts are proven in memory and the exact database
constraints were proven inside a rolled-back transaction. Phase 4 rendering is
also intentionally untested because it does not exist yet. Response observation
does not cover a background job that performs no HTTP request, and the server
cannot log a command-result request that never leaves an offline browser.

## I — Findings and dispositions

### Fixed in Phase 3

1. A separate Verse/recipe-instance operational event and rollup substrate now
   exists; no engagement table was reused or modified.
2. All Phase 2 countables have canonical readers. Health and command outcomes
   emit through bounded, validated vocabularies and roll up hourly.
3. Reads use shared authority and preserve the three states through every
   numeric field. Pagination caps fail unavailable instead of returning a
   smaller plausible answer.
4. Post/like totals survive member removal, retained messages survive room
   archive, and last activity no longer moves backward solely because a room was
   archived.
5. New-table retention is both encoded in every historical row and executable
   through traffic-driven and explicit cleanup paths.

### Partially fixed / bounded limitations

1. HTTP response observation gives broad additive coverage, but non-HTTP
   background work needs its own Phase 7 emitter if it is to affect health.
2. Client command telemetry is safely best-effort. An offline request is not
   operator-visible server-side and therefore cannot be a backend-health source.
3. Hourly unique actors are exact within each bucket, not across an arbitrary
   multi-hour window. Phase 4 must not sum them into “distinct senders.”
4. Cleanup is executable and traffic-driven, but no external scheduler
   registration was added; operational scheduling is an environment concern
   outside this repository change.

### Deferred to the named owner phase

1. Phase 4 must consume these rows, show `historyStartsAt`, retain three-state
   rendering, label gauge windows honestly, and enforce every “does not ship”
   decision in F3.
2. Phase 7 may add new application-registry event names/outcomes without DDL,
   wire background/deeper canonical health emitters, and build health scoring.
3. Channel-scoped analytics and report transition counts need explicit
   coordinates/events before they can return; neither is approximated here.
4. Existing Discovery Loop signal retention is a separate system's change and
   was not authorized here.

### Audit mismatches / repository truth

1. `getModerationSummary` still returns available zeros for non-missing-table
   errors and thrown reads. Phase 4 must use the new canonical rows, not that
   wrapper.
2. The old Insights post/like definition is membership-coupled even though the
   retained posts are Verse-scoped.
3. Old analytics distinct senders is unpaginated and can silently undercount at
   Supabase's response cap.
4. Old “resolved reports in a window” filters `created_at`, not a resolution
   transition timestamp.
5. The brief refers to two existing signal tables, but the live signal subsystem
   also has `self_verse_interest_profiles`; none of the three has retention.
6. Retired recipes still have active production instances. Their count and
   health source coverage remains mandatory even though new creation is off.
