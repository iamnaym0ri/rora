---
doc_key: command_panel_phase_8_report
title: Command Panel V2 — Phase 8 Terminal Interaction and Program Closeout
date: 2026-08-21
status: complete
---

# Command Panel V2 — Phase 8 report: terminal interaction

## Disposition

Phase 8 is implemented. The existing eleven-section Command Panel shell is
unchanged; its search field now resolves commands, `@members`, and `#channels`,
and its body now carries a persistent typed receipt. The parser can return only
an existing row and the exact handler object registered for that row's existing
intent. It never derives or constructs an intent string.

| Item | Status | Result |
|---|---|---|
| Registered command parsing | **FIXED / COMPLETE** | `/` and ordinary text resolve only through the final actor-specific row array and `handlerFor(row.intent)` |
| Ambiguity and refusals | **FIXED / COMPLETE** | Unknown command, missing argument, unresolved argument, ambiguity, unsupported argument, and capability denial are distinct typed results with prose |
| Inline results | **FIXED / COMPLETE** | Results persist above the existing body until the next execution or explicit Clear |
| Destructive execution | **FIXED / COMPLETE** | Phase 0's raise-only confirmation boundary remains authoritative; accept and decline both report without closing the panel |
| Handoffs | **FIXED / COMPLETE** | Successful sheet, runtime, route, focus, and client-state handoffs retain their existing behavior and now produce a global result notice |
| Suggestion/row authority parity | **FIXED / COMPLETE** | Commands are the same row objects emitted by `getVerseCommands`; disabled rows retain the row's own denial; 392 role/recipe/design cases certify identity parity |
| Direct syntax for component-local HTTP operations | **PARTIALLY REACHABLE, DEFERRED BY ARCHITECTURE** | The terminal opens their existing owning sections. Roles, services, member actions, resources, audit, and health did not gain invented intents or a second command vocabulary |
| Production deployment/authenticated E2E | **DEFERRED** | No deploy was authorized. Browser evidence uses the fixture-only real-module harness, not a production account |
| Database work | **NOT NEEDED** | No DDL, migration, database write, or live production change was made |
| Grounding-document mismatches | **AUDIT MISMATCH, REPORTED** | The current 194-row destination distribution differs from §2.3; registry comments also carried stale counts and were corrected |

The Phase 8 exit test passes: a typed command reaches only a registered panel
handler; every terminal settlement has readable prose; destructive commands
confirm and report in place; and command suggestions inherit exactly the rows
available to the current actor.

---

## A — Recon

### A1 — The search bar before Phase 8

The existing behavior was preserved as the base layer:

- An empty query renders only the active section. Members, Resources, Insights,
  Verse Home, Recipe Controls, and Setup own the body when active.
- A non-empty query ignores the selected section and searches the complete
  command-row array.
- Arrow Down and Arrow Up move the active row, Enter executes it, and Escape
  closes the panel.
- Enter with an empty query deliberately does nothing while an embedded data
  section owns the body. It cannot run a command row hidden behind that section.

Phase 8 changes the non-empty-query Enter path from "run the highlighted first
match" into a parser call. Merely having a first suggestion is no longer enough:
an ambiguous input remains ambiguous until the operator presses an arrow key or
clicks a specific suggestion.

### A2 — The closed set of 32 panel handlers

The following is read from `PANEL_HANDLERS` and the current frozen inventory.
"Rows" is the number of frozen rows with that exact intent. A zero means the
handler remains registered but no current frozen row emits it. Every outcome
listed is a Phase 0 typed `CommandResult`.

| # | Intent | Destination | Rows | Confirmation | Typed outcomes from the arm |
|---:|---|---|---:|---|---|
| 1 | `ENTER_CHAT_ROOM` | navigate | 1 | none | `failed`, `completed` |
| 2 | `OPEN_VERSE_INFO` | navigate | 7 | none | `unavailable`, `completed` |
| 3 | `SELECT_CHANNEL` | client-state | 1 | none | `completed` |
| 4 | `OPEN_DESIGN_STUDIO` | client-state | 3 | none | `unavailable`, `accepted` |
| 5 | `OPEN_OWNER_SETUP` | client-state registry entry; current arms classify focus/runtime | 10 | none | `unavailable`, `completed` |
| 6 | `OPEN_DESIGN_CUSTOMIZE_SHEET` | sheet | 4 | none | `unavailable`, `failed`, `accepted` |
| 7 | `OPEN_CHANNEL_MENU` | sheet | 1 | none | `failed`, `accepted` |
| 8 | `OPEN_INVITE_SHEET` | sheet | 3 | none | `accepted` |
| 9 | `OPEN_CHATROOM_CREATE_SHEET` | sheet | 1 | none | `failed`, `accepted` |
| 10 | `OPEN_ROOM_CREATE_SHEET` | sheet | 0 | none | `failed`, `accepted` (shared arm with #9) |
| 11 | `OPEN_ROOM_EDIT_SHEET` | sheet | 1 | none | `failed`, `accepted` |
| 12 | `OPEN_CHANNEL_CREATE_SHEET` | sheet | 1 | none | `failed`, `accepted` |
| 13 | `REQUEST_CHANNEL_ACCESS` | sheet | 1 | none | `accepted` |
| 14 | `OPEN_ACCESS_REQUESTS_SHEET` | sheet | 1 | none | `accepted` |
| 15 | `OPEN_PINNED_PANEL` | sheet | 1 | none | `accepted` |
| 16 | `OPEN_MEMBER_LIST` | sheet | 3 | none | `accepted` |
| 17 | `OPEN_SUPPORT_STATUS_SHEET` | sheet | 0 | none | `accepted` |
| 18 | `OPEN_RECIPE_DIAGNOSTICS_SHEET` | sheet | 3 | none | `accepted` |
| 19 | `OPEN_VERSE_STATS_SHEET` | sheet | 5 | none | `accepted` |
| 20 | `OPEN_MODERATION_QUEUE_SHEET` | sheet | 1 | none | `accepted` |
| 21 | `OPEN_RESTRICTED_CHANNELS_SHEET` | sheet | 1 | none | `accepted` |
| 22 | `OPEN_REPORT_TARGET_SHEET` | sheet | 5 | none | `accepted` |
| 23 | `OPEN_AUDIT_HISTORY_SHEET` | sheet | 3 | none | `accepted` |
| 24 | `OPEN_COMMAND_PANEL` | embedded | 75 | none | `unavailable`, `accepted` |
| 25 | `OPEN_COMMAND_HELP` | embedded | 7 | none | `unavailable`, `accepted` |
| 26 | `FOCUS_COMPOSER` | focus-inline | 1 | none | `unavailable`, `completed` |
| 27 | `FOCUS_RUNTIME_REGION` | focus-inline | 17 | none | `failed`, `unavailable`, `completed` |
| 28 | `READER_RUNTIME_ACTION` | runtime-dispatch | 8 | none | `failed`, `unavailable`, `accepted` |
| 29 | `SHOWCASE_RUNTIME_ACTION` | runtime-dispatch | 7 | none | `failed`, `unavailable`, `accepted` |
| 30 | `COLLECTION_ATLAS_RUNTIME_ACTION` | runtime-dispatch | 8 | none | `failed`, `unavailable`, `accepted` |
| 31 | `DISCOVERY_LOOP_RUNTIME_ACTION` | runtime-dispatch | 11 | none | `failed`, `unavailable`, `accepted` |
| 32 | `RESET_DESIGN_TO_DEFAULT` | direct-api | 3 | **required: `design.reset`** | `unavailable`, `failed`, `completed` |

There are 146 switch case labels grouped into 135 handler arms. The registry
contains 32 panel intents and 114 registered non-panel intents. Those numbers
are different by design: fall-through labels can share one arm.

### A3 — The 194 rows by destination shape

The current regenerated freeze reports:

| Frozen destination shape | Rows |
|---|---:|
| embedded | 82 |
| sheet | 35 |
| runtime-dispatch | 34 |
| focus-inline | 18 |
| focus-inline + runtime-dispatch | 10 |
| navigate | 8 |
| client-state | 4 |
| direct-api | 3 |
| **Total rows** | **194** |

This is an audit mismatch with the brief's `82 / 38 / 34 / 18 / 14 / 8 / 3`
distribution, which totals 197 despite the same section saying the inventory
contains 194 rows. Repository truth wins. Phase 8 did not add, delete, re-gate,
or change the destination shape of a row.

The ten `OPEN_OWNER_SETUP` rows explain part of the apparent disagreement: the
current classifier records both focus-inline and runtime-dispatch for those
arms instead of forcing them into a single client-state bucket.

### A4 — What is not a panel intent

The brief named the roles route and service lifecycle transport. Recon found the
same architectural position in every component-owned data workflow:

| Operation family | Current transport/owner | Registered terminal intent? |
|---|---|---|
| Role list and role upsert/delete | Members section, `GET/PUT /verses/:id/roles` plus member-action POSTs | no |
| Service read and attach/pause/resume/detach | Insights service controls, `GET/POST /verses/:id/services…` | no |
| Resource list/create/update/delete | Resources section through `verseResourcesClient` | no direct operation intent |
| Roster, member notes, history, and moderation controls | Members section and its destination sheets | no direct operation intent |
| Audit and operational/health reads | Insights/Overview components through their read clients | no direct read intent |

The rows that lead to these workflows use `OPEN_COMMAND_PANEL` and existing
payloads to open the owning section. Phase 8 intentionally did not make route
names into commands, did not synthesize intents, and did not add a parallel
HTTP-command vocabulary.

### A5 — Sigil resolver sources and authority

| Namespace | Resolution source | Authority answer | Cost and cardinality behavior |
|---|---|---|---|
| command text / `/` | The final `allCommands` returned by `getVerseCommands` | Authority, standing, role, custom-role, lifecycle, design-state, and tier decisions have already produced the rows | No read. Filters the existing array; ambiguous text reports the match count and never chooses |
| `@member` | Canonical Verse roster | The existing `members:open-directory` row is the namespace gate. Absent means unsupported; disabled returns that row's denial; enabled permits one lazy roster GET | One lazy `GET /verses/:id/members` per mounted panel/Verse. All readable matches remain suggestions; Enter on multiple matches reports ambiguity |
| `#channel` | Existing hydrated dynamic `nav:channel:*` rows | The same provider/row authority that emitted each channel command | No new read. Exact or partial aliases resolve only to those rows; multiple matches report ambiguity |

The member gate matters because `verse.members.view` is granted by standing,
not simply by grade. No resolver re-implements that distinction.

### A6 — The embedded-surface tension

The coexistence decision is **layering by push**. A compact receipt is inserted
above the existing content column. It does not replace or unmount Members,
Resources, Insights, Verse Home, Recipe Controls, or Setup. An embedded command
uses the existing `OPEN_COMMAND_PANEL` registered handler, which calls back into
the already mounted panel to select the section in place. The query clears so
the section can render, while the receipt remains.

This is consistent across all embedded sections and preserves local section
state. The next command removes the old receipt before executing; Clear removes
only the receipt and returns focus to the input.

---

## B — The parser

### B1 — Text becomes a handler reference

`commandTerminal.js` is a pure resolver:

1. Parse only the namespace and text.
2. Match against a row already supplied by the panel.
3. Read `handlerFor(command.intent)`.
4. Return `{ command, handler }`, where `handler` is the exact registry object,
   or return a typed refusal.

The module contains no literal handler-intent value and no `intent:` property
construction. A source assertion enforces both. A forged manifest row naming an
unknown intent and a row naming a registered non-panel intent both fail with
`not_panel_executable`; neither can produce a handler reference.

The production executor repeats the allowlist check with
`isPanelExecutable(cmd.intent)` before confirmation and dispatch. Parser safety
therefore does not replace the Phase 0 boundary; it precedes it.

### B2 — Grammar and arguments

- `resources:add`, `Add resource`, and `/resources:add` address command rows.
- `@mora` resolves a member and augments the existing directory row's payload
  with `initialMemberId` and `initialMemberQuery`.
- `members:open-directory @mora` uses the same resolver. A trailing member
  argument is accepted only by an existing `members:*` row.
- `#general` resolves the existing dynamic channel row and preserves its
  hydrated payload.
- A trailing channel argument on another command is refused with guidance to
  use the `#channel` namespace.
- All other payload fields remain the exact provider-authored payload already
  on the row. There is no generic text-to-payload compiler.

### B3 — Ambiguity is an outcome

Exact id or label match wins only when unique. Otherwise all substring matches
are counted. Enter without an explicit keyboard/mouse selection returns
`failed / ambiguous_command` or `failed / argument_ambiguous`. Arrow navigation
or clicking a suggestion is the explicit disambiguation act.

This property is tested in source, contract execution, and a real browser. The
browser case types `res`, sees three suggestions, presses Enter, receives
`ambiguous_command`, and observes that no row ran.

### B4 — Refusal vocabulary

| Refusal | Result | Reason |
|---|---|---|
| Unknown command | `failed` | `unknown_command` |
| Required argument missing | `failed` | `argument_required` |
| Argument does not resolve | `unavailable` | `argument_not_found` |
| Command/member/channel match is ambiguous | `failed` | `ambiguous_command` or `argument_ambiguous` |
| Command does not accept that argument namespace | `failed` | `argument_not_supported` |
| Emitted row is disabled for this actor | `failed` | `permission_denied`, preserving the row's own reason |
| Namespace has no emitted base row | `unavailable` | `argument_not_supported` |
| Roster dependency is loading or failed | `unavailable` | `dependency_down` |
| Row points outside the panel allowlist | `failed` | `not_panel_executable` |

No seventh result state was introduced. These use Phase 0's six-state contract.

---

## C — Execution and rendering

### C1 — Settlement classes

| Class | Shapes/outcomes | Panel behavior | Reporting surface |
|---|---|---|---|
| In-panel work | embedded; direct-api; every failure, unavailable, partial, or cancellation | stays open | persistent inline receipt |
| Successful handoff | sheet, runtime-dispatch, navigate, focus-inline, and client-state | existing destination takes over; panel leaves after the typed result is known | global reporter/toast announces the complete handoff message |
| Destructive operation | registry or raise-only row confirmation, currently direct `design.reset` | confirmation and result both occur while panel stays open | inline `cancelled`, `failed`, `unavailable`, or `completed` receipt |

`ownsOverlay` remains load-bearing. If a handler replaced the overlay itself,
the panel does not issue a competing close. `surfaced` also remains
load-bearing: a shared handler that already presented the same outcome emits a
result signal but does not duplicate the notice.

### C2 — Every execution has complete prose

`completeTerminalResult` preserves a handler's message and supplies a
state-specific fallback for every Phase 0 state: `completed`, `accepted`,
`cancelled`, `failed`, `unavailable`, and `partially_applied`. The terminal
receipt renders state, reason, original input, message, and partial applied/not
applied lists. Attention states use `role="alert"`; other states use a polite
status live region.

The global reporter now has explicit accepted/cancelled defaults and an
`announceHandoff` mode. Its visible body carries command id, intent, state,
reason, and correlation id. The same normalized result also drives the existing
result signal and best-effort Phase 3 telemetry.

### C3 — Focus and close ordering

Execution captures the exact trigger synchronously, awaits the handler, settles
the typed result, then decides whether the panel remains. Restore is deferred
one animation frame so a closing React overlay cannot briefly accept focus and
then unmount it. The fallback order is exact trigger, mounted terminal input,
then the named Command launcher.

### C4 — Embedded navigation

`OPEN_COMMAND_PANEL` and `OPEN_COMMAND_HELP` remain registered handlers. For a
call from the mounted panel they invoke the supplied in-place navigation
callback and return `accepted` with `ownsOverlay: true`; calls from anywhere
else retain the historical overlay-opening behavior. This avoids a second
execution vocabulary and avoids remounting away the receipt.

---

## D — Suggestions

### D1 — One source of truth

The terminal receives the same final `allCommands` array the GUI rows receive.
For command suggestions, returned elements are the exact same object references,
not clones or a separately gated reconstruction. Search may filter that array;
it never adds, drops by authority, re-enables, or invents a row.

### D2 — Three role states and tiering

- `emitted-enabled`: appears and executes.
- `emitted-disabled`: appears with the row's own disabled reason; Enter returns
  `permission_denied` without dispatch.
- `not-emitted`: cannot become a suggestion and cannot be resolved.

The existing `data-tier=operator|member|visitor` remains derived by
`resolvePanelTier(actor)`. The parser does not compute a tier. Identity-sensitive
parity runs seven recipe fixtures × fourteen role inputs × four design-authority
states = **392 cases**, including custom roles and outsiders.

### D3 — `@` and `#`

Member entity suggestions are display projections that retain a reference to
the exact directory command they execute. A disabled directory row yields one
disabled `@members` suggestion with its own reason and exposes no roster names.
An enabled row permits the lazy canonical read. Twelve matches remain twelve
choices; Enter is an ambiguity result, never a first-match shortcut.

Channel suggestions are the dynamic command rows themselves. No channel data is
reconstructed and no recipe identifier appears in terminal or compiler code.

---

## E — What is unreachable

No component-local operation gained a new registered intent in Phase 8, and no
operation gained a second vocabulary.

| Operation | Terminal reach after Phase 8 | Decision |
|---|---|---|
| Roles `GET/PUT /verses/:id/roles` and role deletion | opens Members; direct role mutation syntax remains unreachable | **Remains unreachable directly** |
| Service attach/pause/resume/detach | opens Insights/owning controls; direct lifecycle syntax remains unreachable | **Remains unreachable directly** |
| Resource CRUD | opens Resources with existing action payloads; final create/edit/delete remains owned by the section | **Surface reachable; operation unreachable directly** |
| Member notes, history, role/status actions | opens/selects Members; operation remains in its existing controls/sheets | **Surface reachable; operation unreachable directly** |
| Audit, operational metrics, health v3, service results | opens the existing embedded projection; terminal does not fetch or transform the object | **Projection reachable; direct read command absent** |

This preserves the health projection boundary automatically. Terminal code does
not render or reshape health data, so it cannot invent a score, default a
missing signal to zero, paraphrase claim text, or combine percentiles. The
existing embedded surface remains the only renderer of `health.version = 3`.

If direct operation syntax is desired later, the safe path is a deliberately
registered handler with a typed result and existing authority—not parsing a URL
or constructing an intent from text.

---

## F — Verification

### F1 — Phase 8 exit gates

| Verification | Result | What it proves |
|---|---:|---|
| `test:command-panel-phase8` | **407 / 407** | source prohibition, exact handler identity, manifest/non-panel refusal, distinct errors, sigils, disabled roster privacy, 392 suggestion-parity cases, messages, settlement, confirmation order, rendering, recipe/service isolation |
| Phase 0 + Phase 8 Playwright | **20 / 20** | real DOM ambiguity, explicit selection, embedded push/clear, unknown input, `@`, `#`, disabled denial, destructive accept/decline, close policy, focus, runtime acknowledgement, forged intent |
| Handoff reporter browser assertion | **passed** | after `#general` closes the panel, the real global reporter visibly carries `completed`, command id, and "Channel selected" |
| Frontend command registry | **154 / 154** | provider/row architecture remains valid |
| Command-panel smoke | **all assertions passed** | owner, member-disabled, future manifest, sanitizer, disabled panel, and capability filtering |
| Targeted ESLint | **0 errors** | all Phase 8 JS/JSX; two unchanged `verseNav` hook warnings, test specs ignored by config |
| Full ESLint inventory | **23 errors / 85 warnings / 45 files** | exactly the documented 7.1 baseline; Phase 8 did not expand it |
| Production Vite build | **passed, 2,426 modules** | app bundles; only the existing chunk-size advisory remains |

The browser harness is fixture-only but mounts the real parser, registry, result
contract, terminal renderer, reporter, trigger registry, confirmation policy,
and runtime acknowledgement bridge. It is not a Vite production entry.

### F2 — Freeze

The first freeze run produced **103 differences, all fingerprints**:

- `handlerBodyHash` on rows that reach the eight intentionally adapted arms;
- `bodyHash` for those same arms in the intent surface.

No row count, id, role state, access state, payload shape, destination shape, or
confirmation policy changed. The eight changed arms are embedded panel/help,
Design Studio/customize, the shared room-create arm, room edit, channel create,
and design reset. The baseline was deliberately regenerated after inspection.

Final result: **8,676 / 8,676**.

### F3 — Prior-phase suites

| Phase/suite | Result |
|---|---:|
| Phase 0 execution | **149 / 149** |
| Phase 0a freeze | **8,676 / 8,676** |
| Phase 1 authority matrix | **6 / 6**, 216 panel/server comparisons over 72 mountable cases |
| Phase 2 isolation + operations | **11 files clean; 11 / 11; freeze green** |
| Phase 3 telemetry | **17 / 17** |
| Phase 4 panel + resources | **15 / 15; 130 / 130** |
| Phase 5a service binding + PostgreSQL | **34 / 34; 16 / 16** |
| Phase 5b moderation service + PostgreSQL | **37 / 37; 15 / 15** |
| Phase 5b.1 hardening + PostgreSQL | **24 / 24; 15 / 15** |
| Phase 5c analytics coordinates + PostgreSQL | **43 / 43; 21 / 21** |
| Phase 5d interpretation | **36 / 36** |
| Phase 6 controls + parity + authority | **37 / 37; 61,440 paired assertions; 51 / 51** |
| Phase 7 health | **8 / 8** |
| Phase 7.1 health extension | **39 / 39** |
| Phase 7.2 probes/latency | **43 / 43** |

The following expected red suites were run and reproduce the brief exactly;
none touches Phase 8's terminal path:

| Known pre-existing red | Result | Existing mismatch |
|---|---:|---|
| `showcaseCommandsContract.mjs` | **46 / 49** | expects listener/resource wiring in the old block rather than current host |
| `designStudioProductionIsolation.mjs` | **10 / 12** | stale sanctioned-host/import inventory |
| `designStudioR4AuthorityApply.mjs` | **11 / 12** | stale registration/no-command expectation for Showcase |
| `showcaseCatalogCompilerContract.mjs` | **62 / 63** | stale `ShowcaseWallBlock` identity assertion |

### F4 — What remains unproven

- No authenticated production Verse was used to exercise the mounted panel.
- The lazy `@` roster request is contract-tested and the entity flow is
  browser-tested with fixtures; it was not browser-driven against a live auth
  session.
- L14 remains open: there is still no browser spec for health v3's coverage,
  claims, probes, and latency renderer.
- Nothing was deployed, production has no Phase 3/7 telemetry evidence, and no
  real thresholds have been calibrated.
- The freeze still cannot observe the Insights section because no command row
  targets the section's internal render tree.

---

## G — Findings

### G1 — The brief's destination arithmetic is stale

§2.3 gives seven buckets totaling 197 while naming a 194-row inventory. The
current freeze has eight shape combinations totaling 194. Adapting code to the
brief would have changed repository behavior to satisfy stale prose.

### G2 — Registry comments had drifted from their own exports

The registry still said 133 arms, 113 non-panel labels, and 31 row-reached panel
intents. The freeze says 135 arms; the registry exports 114 non-panel labels;
the frozen rows reach 30 exact panel intents, with two registered zero-row
aliases. The comments were corrected; runtime exports were not changed.

### G3 — More than roles and services live outside the intent surface

Resources, member notes/history/actions, audit, operational health, and service
reads are also component-local transports. A terminal that promised arbitrary
verbs would either need a substantial new registered command surface or would
silently create the second vocabulary §3.1 forbids.

### G4 — "The panel never closes" has one repository-defined exception

The owner's principle is correct for information, errors, cancellation, partial
work, and destructive direct work. It conflicts with the existing semantics of
sheet/runtime/navigation/focus handoffs, where the requested surface cannot be
seen while the panel remains over it. Phase 0's `accepted` and `ownsOverlay`
contract resolves the conflict. Successful handoffs still hand off, now with a
visible message.

### G5 — Sigils have materially different costs

`#` is free because dynamic channel commands already exist. `@` costs a roster
read and therefore cannot be enabled merely because a user has some ordinary
member grade. Using the existing directory row as the gate avoids losing the
standing-based `verse.members.view` rule.

### G6 — A result receipt cannot substitute for an owning data surface

Most information values are not handler results; they are three-state component
reads. The honest terminal behavior is to open the owning section and report
that it is ready, not copy its HTTP transport into the parser or flatten its
projection into a message.

### G7 — Hardening scope remained untouched

No exposed-table grants, policy-gated tables, `unlisted` behavior, health
threshold, or database object changed. Those remain explicit ledger items.

---

## H — The closing ledger

Everything still open across the Command Panel V2 program after its final
phase. Closed items from 7.2 remain present so their disposition is not lost.

| # | Finding | Status after Phase 8 | Recommendation |
|---|---|---|---|
| **L1** | 35 public tables browser-writable | **OPEN — highest security priority** | Dedicated grant-hardening pass with consumer recon and outside-in proof; run `auditPublicSchemaExposure.mjs --fail-on-exposed` |
| **L2** | 68 `POLICY_GATED` tables never audited | **OPEN, never examined** | Separate policy-body audit; do not cite the exposed-table survey as clearance |
| **L3** | `unlisted` is half-implemented | **OPEN — owner's decision** | Implement listing semantics or deliberately remove the option; Phase 8 did not choose |
| **L4** | `runtime.commandPanel.enabled` had a reader and no writer | **CLOSED in 7.2** | Recipe-level writer and structural guard remain certified |
| **L5** | `upsertMembership` could lift a ban | **CLOSED in 7.2** | Deleted and absence certified |
| **L6** | Config Core `requiresStaged` is computed and unenforced | **OPEN** | Give it a consumer or remove the published condition after Config Core recon |
| **L7** | Channel policy accepted unrecognized values | **CLOSED in 7.2** | Typed allowlist refusal remains certified |
| **L8** | Composer could not name its restriction | **CLOSED in 7.2** | Additive reason projection remains certified |
| **L9** | Nothing is deployed | **OPEN; gates all operational evidence** | Deploy through the normal release process, then smoke heartbeat, probes, events, rollups, and terminal UI |
| **L10** | 4xx is invisible to health | **OPEN** | Decide whether client-contract failures warrant their own signal/rule |
| **L11** | `metadata.status` is discarded by the fold | **OPEN** | Preserve status if distinguishing 500 from 503 is operationally useful; no migration expected |
| **L12** | `correlation_id` is discarded by the fold | **OPEN** | Preserve enough identity to distinguish retry storms from independent failures |
| **L13** | Thresholds/freshness windows are proposals | **OPEN** | Calibrate from the first 35+ days after deployment |
| **L14** | No browser evidence for health v3 | **OPEN since 7.1** | Add Playwright coverage for coverage, claims, probe freshness, and latency without recomputation |
| **L15** | Direct terminal syntax cannot reach component-local role/service/resource/member/audit/health transports | **DEFERRED BY ARCHITECTURE** | Keep surface-opening behavior unless product scope explicitly funds new registered handlers; never add a parser-side HTTP vocabulary |
| **L16** | No authenticated staging/production terminal E2E | **OPEN** | Before release, exercise owner, custom-role member, ordinary member, and outsider against real roster/channel data |
| **L17** | Four known legacy contracts remain red | **OPEN AUDIT MISMATCH** | Update those tests in their owning Showcase/Design Studio pass only after verifying behavior; current counts are in §F3 |
| **L18** | Frontend lint baseline is 23 errors / 85 warnings across 45 files | **OPEN, unchanged** | Pay down by owning feature; Phase 8 changed files add no errors |
| **L19** | Freeze is structurally blind to the Insights render tree | **OPEN TEST BLIND SPOT** | Add a component contract or browser test; do not pretend row freeze proves the section's health/service projection |

---

## Implementation files

### Production behavior

- `rora-frontend/src/commands/commandTerminal.js`
- `rora-frontend/src/commands/commandTerminalResult.jsx`
- `rora-frontend/src/commands/commandResult.js`
- `rora-frontend/src/commands/commandResultReporter.jsx`
- `rora-frontend/src/commands/commandHandlerRegistry.js` (count comments only)
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/commandPanelMembersSection.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/verse-channel-hub.css`

### Certification and fixture-only browser evidence

- `backend-logic/tests/commandPanelPhase8.contract.mjs`
- `backend-logic/tests/commandPanelFreeze/frozen/*.json`
- `backend-logic/package.json`
- `rora-frontend/src/commands/__harness__/CommandExecutionHarness.jsx`
- `rora-frontend/src/commands/__harness__/harnessEntry.jsx`
- `rora-frontend/command-execution-harness.html`
- `rora-frontend/tests/visual/command-execution-phase0.spec.ts`
- `rora-frontend/tests/visual/command-panel-phase8-terminal.spec.ts`

No migration file was added and no database operation was performed.
