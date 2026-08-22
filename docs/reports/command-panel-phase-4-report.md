---
doc_key: command_panel_phase_4_report
title: Command Panel V2 — Phase 4 Section Rebuilds
date: 2026-08-19
status: complete
---

# Command Panel V2 — Phase 4 Section Rebuilds

Phase 4 is complete in the local workspace. The Command Panel now uses one
Phase 3 telemetry read boundary, one three-state rendering vocabulary, and one
history-presence treatment. Overview is now the recipe-neutral Verse landing
surface; Insights renders canonical current and retained rows; Resources,
Members, Recipe Controls, and Setup were rebuilt around their actual contracts.

No migration, production database mutation, deployment, commit, push, or
state-changing Git operation was performed. The working tree already contained
the preceding Command Panel phases and unrelated user work; this phase preserved
that work and did not treat the full dirty-tree diff as its own.

## Status ledger

| Item | Status | Result |
|---|---|---|
| Shared telemetry boundary | Fixed | One client read and hook serve every Phase 4 telemetry surface; envelopes are returned unchanged |
| Three-state and no-history rendering | Fixed | `ok`, `unavailable`, and `not_applicable` are visually distinct; null `historyStartsAt` says “No history yet” |
| Overview rebuild | Fixed | Renamed to the proposed **Verse Home** and replaced the link list with current canonical state plus quick actions |
| Insights rebuild | Fixed | Canonical current gauges, retained daily/hourly observations, and explicitly labeled owner/control audit activity |
| Legacy Stats and Diagnostics values | Fixed | Canonical Phase 3 reads replace client-array and recipe-helper approximations; channel analytics are honestly unavailable |
| Resource delete semantics | Fixed | UI and response now say exactly what is removed and retained |
| H14 create-then-attach failure | Fixed | Successful creation plus failed requested placement is `partially_applied`, never silent success |
| Neutral member account | Fixed | Account, safe links, status, controls, notes, and history render inside the panel for every recipe |
| Historical member reachability | Fixed | Owner-only opt-in roster read includes active, left, and banned memberships without changing the default service contract |
| Member messaging | Deferred by brief | No Verse-scoped authority/abuse policy was invented; the panel says messaging is deferred |
| All-seven Recipe Controls | Fixed | All 23 declared control rows render through one recipe-neutral implementation |
| H32 attach-picker stability | Fixed | Parent rerenders no longer reset an in-progress Hearth or Open Hours attach picker |
| Channel archive door | Fixed | The existing authenticated route is reachable from Edit Channel with central confirmation |
| Setup rebuild | Fixed | Tasks, loaded pins, and invite control are shown as configuration/records, not analytics totals |
| Resource restore | Deferred to Phase 6/product decision | Removal is now honest; no restore mutation or UI was invented in this phase |
| Freeze comparator coverage | Audit mismatch, fixed | Generated command fields that the freeze did not compare are now included; classifier gaps were repaired before deliberate regeneration |

## A — Shared work

### A1. One telemetry read boundary

`rora-frontend/src/commands/operationalTelemetry.js` owns the only frontend
transport onto:

```text
GET /verses/:id/operational-telemetry?scope=analytics|diagnostics&window=24h|7d|30d|all
```

`readOperationalTelemetry` validates the scope/window, maps transport failures
to a typed read error, and returns the Phase 3 telemetry object without cloning,
defaulting, flattening, or replacing any value envelope. A contract assertion
proves the response object's identity is preserved.

`useOperationalTelemetry.js` owns loading, ready, unavailable/error, retry, and
disabled-read lifecycle. Verse Home, Insights, Verse Stats, and Recipe
Diagnostics all use this hook. Sections no longer implement different request
and failure rules.

### A2. Three-state primitives

`commandPanelTelemetry.jsx` supplies the shared renderer:

| Envelope | Operator treatment |
|---|---|
| `ok` | Render the exact value, including `0` |
| `unavailable` | Render “Unavailable” plus the source reason; never coerce to zero |
| `not_applicable` | Omit from ordinary metric grids; the visual proof fixture can render an explicit `n/a` card |

Timestamp zero has a separate successful-empty treatment: **No activity yet**.
It is not an error and is not formatted as the Unix epoch. Retained timestamp
observations render as dated records rather than proportional bars, avoiding a
meaningless chart based on large epoch numbers.

### A3. History presence

`HistoryPresence` treats `historyStartsAt: null` as absence of post-cutover
history and renders:

> No history yet — History begins after this Verse records its first
> post-cutover observation.

It does not draw an empty graph. The same primitive is used in Insights, Verse
Stats, Recipe Diagnostics, and the browser evidence fixture.

## B — Overview

The proposed and implemented name is **Verse Home**. “Overview” understated a
surface that is now the Command Panel's operational landing page. Stored V2
manifests that still say Overview normalize to Verse Home without a recipe
branch; newly compiled manifests declare it as an embedded section.

Verse Home renders only current Phase 3 coordinates:

| Visible value | Canonical row | Window semantics |
|---|---|---|
| Recipe countables | `entity.<declared-key>.count` | Current gauge; only keys declared by the recipe |
| Active members | `platform.members.active` | Current gauge |
| Actionable moderation reports | `moderation.reports.actionable` | Current status gauge |
| Pending access requests | `platform.access_requests.pending` | Current status gauge |
| Last Verse activity | `platform.activity.last_at` | Current timestamp; exact empty is “No activity yet” |

Quick actions are enabled command-contract records, not metrics. They are
selected across useful groups, preserve disabled/authority behavior, and execute
through the Phase 0 command boundary.

No uptime or synthetic health score was introduced. Verse Home uses the honest
current rows above; declared write/read/dependency observations remain in
Diagnostics rather than being collapsed into a made-up status.

## C — Insights

Insights reads `scope=analytics` and labels its selector **History window**.
Current values remain current gauges; the selected window bounds returned
retained observations and never changes a gauge into “in the last 7 days.”

### C1. Current and historical rows

| Family | Rows rendered | Retained shape |
|---|---|---|
| Recipe countables | Every applicable `entity.*.count` | Current plus daily snapshots |
| Platform | `platform.members.active`, posts, likes, rooms, pins, access requests, last activity, and other rows returned by Phase 3 | Current plus daily snapshots |
| Moderation | Strict open/reviewing/escalated/resolved plus actionable | Current plus daily snapshots |
| Request activity | `activity.requests.events` and `activity.requests.unique_actors` | Separate UTC-hour observations |

Hourly unique actors are graphed per hour and explicitly say they are **not a
window total**. They are never summed across buckets. Timestamp histories use
dated observations, while count/gauge histories use proportional bars.

### C2. Canonical-definition corrections

- Posts and likes come from Verse-scoped Phase 3 rows, not a join through the
  currently active member roster. Removing a member no longer rewrites the
  retained-content display.
- Moderation uses the canonical strict-status rows, not
  `getModerationSummary`'s available-zero failure wrapper.
- Current pins/access/room values come from server rollups, not hydrated client
  array lengths.
- Last activity uses the Phase 3 canonical Verse definition, including retained
  content in archived rooms as designed.

### C3. Owner/control activity

The recent list reads a bounded owner-authorized projection from
`GET /verses/:id/admin/audit`. It is headed **Owner and control activity** and
states that it is neither member activity nor a complete Verse event log. Its
timestamps and entries are durable audit records, not telemetry.

### C4. Existing Stats and Diagnostics doors

The action-sheet paths were part of the visible command surface and therefore
also had to be realigned:

- Verse Stats uses the same analytics hook and current Phase 3 envelopes. Its
  selector is labeled **History window**, and the sheet explicitly says the
  values are current gauges rather than window totals.
- Channel Stats does not substitute Verse totals. It says channel-specific
  messages, senders, and pins are not shipped because Phase 3 has no channel
  coordinate.
- Recipe Diagnostics uses `scope=diagnostics` and displays only declared
  `health.<signal>` rows and `command.results` fields. Runtime Verse/recipe ids
  are explicitly labeled configuration rather than telemetry.
- Legacy `/analytics/summary` and `fetchRecipeLiveContext` reads were removed
  from these sheets.

## D — Resources

### D1. Delete now has one definable meaning

The UI action is **Remove from library**, not an ambiguous hard-delete promise.
The service's additive `removal` result and the confirmation copy say:

| Part | Actual result |
|---|---|
| Resource row | Soft-deleted; disappears from active and archived library views |
| Stored file bytes | Retained |
| Existing placement links | Retained |
| Restore control in this panel | Not available |

The successful result remains visible after refresh. A restore path may be a
Phase 6 feature, but it needs an explicit product/lifecycle decision; Phase 4
does not pretend one exists.

### D2. H14 and inherited transaction policy

Resource creation is the primary write. A newly created library item remains
useful even if the requested placement cannot be attached, so deleting it would
be incorrect compensation. `createResource` now returns an additive outcome:

```text
state: partially_applied
applied: [resource_created]
notApplied: [requested_placement_attached]
reason/message: the actual attachment failure
```

The frontend client preserves this response unchanged and the panel keeps a
persistent warning after the create form closes. Successful create-and-attach
returns `completed` with both applied operations. This follows Phase 0's policy:
name the primary write, compensate only where the primary is otherwise useless,
and report dependent failure rather than silently claiming full success.

### D3. Scope and provenance

Attachment destinations still come from the compiled `attachmentScopes`
contract and its allowlisted adapters. No recipe-specific endpoint construction
was added. Library rows, sizes, placement records, and dates are explicitly
labeled resource records rather than telemetry totals. Starter packs remain
import-only; no export route or pack-source model was invented.

## E — Members

### E1. Recipe-neutral account view

Selecting a directory row now opens an in-panel account card for all seven
recipes. It shows normalized profile identity, avatar/banner where present,
role, membership status, joined date, bio, and only validated `http`/`https`
links. Profile and membership fields are labeled records rather than telemetry.
The old Channel Hub account-overlay dependency is no longer the directory's
account path, so Reader and Showcase do not hit the former 409 destination.

Messaging is visibly deferred. No DM endpoint, Verse-scoped DM authority, or
abuse policy was guessed.

### E2. Per-member history and notes

Repository truth removed the need for a migration: `verse_audit_events` already
stores moderation events and accepts typed metadata. Owner notes reuse that
durable stream as `member.note` events through a new authenticated,
rate-limited endpoint:

```text
POST /verses/:id/members/:subaccountId/notes
```

Notes are owner-only, validated at 1–280 characters, resolve an active or
historical membership, and fail if the audit write is not recorded. The panel
reads the existing bounded audit endpoint, filters records to the selected
member, and labels the list “moderation and owner-note audit records,” not a
complete activity log.

The original member-list service returned active rows only. To keep kicked and
banned accounts/history reachable, owners may now request
`include_historical=true`. This additive option includes active, left, and
banned rows plus status. The default model/service signature remains active-only
for every existing caller.

### E3. Inline controls and refresh

The card provides timeout, end timeout, kick, ban, unban, and role-change tools
according to the shared authority. Kick, ban, unban, timeout, and role change
all use Phase 0's central `confirmDestructive` catalogue; a manifest cannot
lower confirmation. The backend remains the final authority.

After a successful moderation action the panel:

1. emits the repaired `REFRESH_VERSE_MEMBERS` intent;
2. reloads the roster directly;
3. reloads audit history; and
4. reports visible success or failure.

Thus the rebuilt section consumes the Phase 0 refresh repair instead of leaving
a stale roster.

## F — Recipe Controls

All seven recipes render their already-declared operational controls through
`CommandPanelRecipeControlsSection`. The migration decision for every row is:
**move the launch/focus door into the panel; keep the authored control or editor
in its owning recipe surface**. Content composers and Design Studio were not
duplicated inside the panel.

| Recipe | Groups and command rows | Count | Keep-or-move outcome |
|---|---|---:|---|
| Hearth | Room state: `hearth:mood`, `hearth:host-steward`; Drop governance: `hearth:manage-drops`, `hearth:pinned-drop` | 4 | Panel doors; existing Hearth mood/steward/drop controls remain authoritative |
| Open Hours | Cadence: `openhours:edit-cadence`, `openhours:cadence-lifecycle`, `openhours:start-now`; Responses: `openhours:feature-response` | 4 | Panel doors; cadence and response controls remain in the Open Hours runtime/sheets |
| Discovery Loop | Publishing: `discovery-loop:new-media-post`, `discovery-loop:feature-media`; Starter materials: `discovery-loop:import-starter-kit` | 3 | Composer/feature/import destinations stay owned by the recipe/resource surfaces |
| Collection Atlas | Publishing: `collection-atlas:new-entry`; Organization: `collection-atlas:manage-sections` | 2 | Entry authoring and section organization stay in the Atlas surface |
| Channel Hub | Rooms: `owner:create-room`, `owner:edit-room`, `owner:create-channel`, `owner:edit-channel`; Access: `comms:invite`, `owner:access-requests` | 6 | Existing sheets stay authoritative; Edit Channel now includes the missing archive door |
| Reader | Publishing: `reader:new-work`; Identity: `reader:edit-profile`, `reader:edit-curator` | 3 | Work authoring and archive identity editors remain Reader-owned |
| Showcase Wall | Publishing: `showcase:new-work` | 1 | Work composer remains Showcase-owned |
| **Total** | 9 control groups | **23** | One generic renderer; zero retired/active branches |

The all-seven decision directly involved eight production files: the backend
and frontend contract readers, the panel and generic operational-section
renderer, the shared resource-material picker, both susceptible recipe wrappers,
and the action-sheet archive door. It did not require seven copied section
implementations.

### F1. H32

`RecipeResourceMaterials` formerly reset picker state whenever an inline
`loadFn` identity changed. Hearth and Open Hours recreated those callbacks on
parent renders, so an in-progress attach selection closed unexpectedly.

The shared picker now resets only when Verse/scope identity changes and keeps
data loading separate from UI selection state. Hearth uses a stable callback;
Open Hours uses stable callbacks and memoized inputs. The cadence
create-then-attach path also preserves and displays the resource service's
partial outcome.

### F2. Channel archive

Edit Channel now reaches the existing authenticated `DELETE
/verses/:id/channels/:channelId` route. It uses the central `CHANNEL_ARCHIVE`
confirmation, reports failure visibly, refreshes, and closes only after success.

## G — Setup

Setup is an embedded, declaration-driven section:

- first-run tasks show **Done** or **Not done** from loaded configuration/runtime
  task records, explicitly labeled configuration rather than telemetry;
- incomplete tasks can open their declared command;
- setup-group command rows remain available through the normal typed execution
  boundary;
- pins are shown as loaded placement records, explicitly not a total; and
- invites expose the declared invite command. If none exists, the section says
  so and also says active-invite listing is unavailable from the current
  contract.

No setup-completion count, setup-task count, manifest-command count, or command
group count is rendered.

## H — What was removed

The removals below enforce Phase 3 §F3. None was silently replaced with a nearby
number.

| Removed value/path | Why it is absent in Phase 4 |
|---|---|
| Reports created/resolved in a selected window | No transition emitter exists; a status snapshot cannot answer the event question, and the old resolved query incorrectly windowed `created_at` |
| One window-wide active-sender total | Hourly unique actors cannot be summed without double-counting; only separate per-hour observations remain |
| Recipe-stamped message total | Legacy rows are not reliably instance-stamped and the metric duplicates the canonical Channel Hub coordinate |
| Channel-specific messages, senders, and pins | Phase 3 has no channel coordinate; the Channel Stats sheet shows an explicit unavailable explanation and no Verse substitute |
| Hearth current prompt/responders/recent/pinned-drop/mood composites | No named countable/metric definition exists for these ad hoc readouts |
| Open Hours cadence state/live ritual/responders/closed/archive/streak/featured/broadcast/scheduler/reminder composites | Countables cannot honestly stand in for state, distinct responders, schedules, or notification behavior |
| Setup-completed/task totals | Configuration records are shown individually, not relabeled analytics |
| Manifest command/group counts | Structural compiler facts have no Phase 3 rollup coordinate |
| Hydrated-array room/pin/access/member counts | Partial client arrays are not canonical totals; shipped values use server rollups, while directory/pin rows are labeled records |
| Legacy `/analytics/summary` sheet values | Mixed current/window semantics and old definitions are replaced by the shared Phase 3 read |
| Recipe `fetchRecipeLiveContext` stats composites | Separate recipe definitions disagreed with the canonical contract and included non-shipped composites |
| Uptime | No availability measurement or Verse SLA exists; no value was invented |

Values that do ship remain distinct: all-retained Channel Hub messages are an
entity gauge; post-cutover message writes are hourly `health.message-writes`
observations in Diagnostics. One is not relabeled as the other.

## I — Verification

### I1. Exit-gate trace

| Surface | Rendered values | Provenance |
|---|---|---|
| Verse Home | Current entity countables, members, actionable reports, pending access, last activity | Named Phase 3 current rows listed in B |
| Insights | All applicable entity/platform/moderation rows; activity events and unique actors | Named Phase 3 current/day/hour rows listed in C |
| Verse Stats | Current analytics rows | Same shared Phase 3 analytics response; explicitly current gauges |
| Recipe Diagnostics | Declared health fields and typed command outcomes | `health.<declared-key>` and `command.results`, UTC hour |
| Owner/control list | Audit entries and timestamps | Explicitly labeled bounded audit records, not telemetry |
| Members | Directory count, account fields, status, joined date, history | Explicitly labeled directory/profile/membership/audit records, not telemetry |
| Resources | Library rows, file sizes, placements, dates | Explicitly labeled resource records, not telemetry |
| Recipe Controls | Groups, command labels, enabled state | Compiled operations configuration, not telemetry |
| Setup | Task state, loaded pins, invite availability | Explicitly labeled configuration/placement records, not telemetry |

No rebuilt surface renders an unlabeled numeric approximation.

### I2. Browser evidence

The Phase 4 harness mounts the real shared hook and rendering primitives. Only
the transport is deterministic so the evidence needs no auth or mutable data.

- `docs/reports/command-panel-phase-4-evidence/three-state-rendering.png` —
  successful zero, unavailable with reason, and not-applicable are visibly
  different.
- `docs/reports/command-panel-phase-4-evidence/forced-read-failure.png` — a
  forced 503 says **Unavailable** and shows the backend reason; no telemetry
  value or zero is present.
- `docs/reports/command-panel-phase-4-evidence/no-history-yet.png` — null
  `historyStartsAt` says **No history yet** and no chart is drawn.

The Phase 0 plus Phase 4 Playwright selection passed **15/15**.

### I3. Focused Phase 4 checks

| Check | Result |
|---|---:|
| Phase 4 contract | 15/15 |
| Verse Resources contract, including H14 and removal semantics | 130/130 |
| Backend syntax checks for edited modules | Passed |
| Targeted frontend ESLint | 0 errors; 4 warnings (fast-refresh/export-shape warnings only) |
| Frontend production build and Phase 2 prebuild | Passed; 2,420 modules transformed; existing chunk-size advisory only |

The Phase 4 contract covers shared-object preservation, read failures,
three-state/no-history rendering, all-seven row volume, stored-manifest
normalization, Stats/Diagnostics legacy-read removal, member history and notes,
owner historical-roster opt-in with a fake database, H14, delete semantics,
H32, and channel archive.

### I4. Prior-phase regression checks

| Phase/contract | Result |
|---|---:|
| Phase 0 execution | 149/149 |
| Phase 1 frontend/backend authority parity | 7/7 checks; 56,320 paired assertions |
| Authority contract | 51/51 |
| Authority matrix | 6/6; 3,024 comparisons / 1,008 mountable cases |
| Phase 2 recipe-identifier isolation | 9 inspected files; zero recipe identifiers |
| Phase 2 operations contract | 11/11 |
| Phase 2/0a freeze | 8,676/8,676 |
| Phase 3 telemetry contract | 17/17 |
| Frontend command registry | 154/154 |
| Member moderation Vitest | 20/20 tests |
| Channel Hub runtime contract | 7/7 |
| Channel Hub security contract | 14/14 |
| Member moderation service contract | Passed |

### I5. Freeze audit and deliberate regeneration

The freeze was run before regeneration. The initial Phase 4 implementation
produced 72 expected differences: 28 destination HTTP changes, 22 visible
outcome changes, 13 confirmation changes, seven embedded-destination changes,
one section-label change, and one emitted-intent aggregate change.

Every category has a Phase 4 cause:

- Verse Home and help destinations now reach the embedded telemetry surface and
  expose loading/error state;
- Insights/Stats/Diagnostics use the operational telemetry route instead of the
  legacy helper;
- Members exposes audit/moderation/note routes, busy/error treatment, and all
  five applicable central confirmation entries, including unban;
- Edit Channel exposes the archive DELETE and `CHANNEL_ARCHIVE` confirmation;
- Overview's label is Verse Home; and
- the emitted-intent aggregate changed from 88 to 87 because member actions are
  inline and `OPEN_MEMBER_MODERATION_SHEET` no longer has a production emitter.

No command or dynamic row family was added or removed; the frozen inventory
remains 194 command rows and two dynamic templates.

Before trusting that diff, two measurement defects were fixed:

1. the destination classifier now follows only the imported shared telemetry
   read function, recognizes its GET, and understands embedded sections and
   visible read states without accidentally classifying the write emitter; and
2. the freeze now compares generated `panelDanger`,
   `panelRequiresConfirmation`, `panelConfirmAction`, `panelExecutable`, and
   `annotated` fields, which were previously generated but ignored.

After auditing the exact differences, the four frozen artifacts
(`command-inventory.json`, `dynamic-templates.json`, `intent-surface.json`, and
`matrix-summary.json`) were deliberately regenerated. A final run passed
8,676/8,676. The last audit also caught the missing inline-unban confirmation;
after adding the existing Phase 0 catalogue entry, the 12 affected frozen member
destinations were re-audited and regenerated.

### I6. What remains unproven

- No authenticated production-browser mutation was run for member controls,
  notes, resource H14, or channel archive. Contract/service tests exercise those
  paths without changing live state.
- No live seven-recipe production-instance tour was performed. Real catalog
  declarations, the compiler, the 23-row contract, identifier isolation, and
  the production build were exercised instead.
- Full frontend lint was not used as a Phase 4 gate because the brief records 23
  unrelated baseline errors. The edited Phase 4 files were linted directly.
- No deployment or production smoke test was authorized for this rendering
  phase.

## J — Findings

### Fixed findings and audit mismatches

1. **No notes migration was necessary.** The existing audit stream could store
   typed owner-note events with target metadata. Adding a table or column would
   have been needless architecture drift.
2. **An active-only roster contradicted durable member history.** Repository
   behavior hid left/banned members, so a narrow owner-only historical option
   was necessary. Keeping the default active-only preserved existing service
   contracts.
3. **The freeze had both classifier and comparator blind spots.** A green result
   would not have measured several generated fields, and the old classifier did
   not understand the shared imported read/embedded surface. Both were repaired
   before the baseline moved.
4. **The visible stats sheets were additional Phase 4 surfaces.** Merely
   rebuilding the named Insights component would have left old mixed-window and
   recipe-helper values reachable through command rows. Those paths now share
   the canonical boundary.
5. **Inline unban exposed a boundary regression during the final audit.** The
   action existed and Phase 0 already catalogued its confirmation, but the new
   map initially omitted it. It was added before completion and the freeze now
   measures it.

### Deferred/later-phase needs

- Resource restore needs a product decision and belongs with Phase 6 destructive
  lifecycle work if approved.
- Channel analytics requires a separately designed channel coordinate; a Verse
  total must never be substituted.
- Report-created/resolved event windows require transition emission, not a new
  query over current status snapshots.
- Verse-scoped member messaging remains V2.1 work and needs authority plus abuse
  policy before a UI door.
- Verse-authored resource-pack export still lacks a route and source model.
- Audit lists are intentionally bounded operational views, not complete member
  or Verse histories.
