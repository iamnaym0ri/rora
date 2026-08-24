# Command Panel targeting and internal navigation fix — 2026-08-23

## Outcome

The Channel Hub runtime bug is fixed. Room and channel controls no longer depend
on a previously active route target: each form has an explicit selector backed
by the Verse's live rooms, and the channel selector flattens live channels from
all rooms with a parent label such as `Community / questions`.

Selecting a target re-seeds the form from that exact room or channel, clears
values touched for the previous target, and binds PATCH/archive URLs to the
selected subject id. The existing backend request/response contracts and
Supabase service signatures were preserved.

Channel Hub invite and setup destinations now stay inside the mounted Command
Panel. The legacy invite sheet is not invoked by Setup's `Copy invite`, the
Members invite buttons, or terminal execution of the declared invite control.
Declared controls invoked from terminal search also route to their in-panel
section, preventing old edit/report/access sheet intents from escaping the
panel. Design Studio remains an intentional external handoff because it has no
declared embedded control surface.

The surface-level mutation tour also exposed and fixed two deeper async-runtime
defects. React Strict Mode could leave every declarative form permanently marked
as unmounted after its development setup/cleanup probe, causing successful
writes to remain stuck on `Saving…` or `Creating…`. In addition, success values
such as an invite URL were passed through the sanitized command-result type,
which correctly removed arbitrary response data before the form tried to render
it. The mounted guard is now setup/cleanup symmetric, and declared response
values remain only in the component-local receipt while the sanitized result is
reported upward.

The terminal `#` namespace now indexes every active channel in every active
room. A selected channel command carries both channel and parent-room identity,
so choosing a channel in another room updates route state coherently.

## Fixed

### Room and channel editor targeting

- Extended the generic command-panel declaration contract with selectable
  subjects.
- Extended option sources with explicit nested collection paths and optional
  parent labels; no Channel Hub concepts were hard-coded into the renderer.
- Added a selectable Room target to Edit room and Create channel.
- Added a Verse-wide selectable Channel target to Edit channel.
- Changed edit-field seeds from stale command payloads to the selected subject.
- Bound channel PATCH and archive endpoints to `{subjectId}`.
- Kept edit commands available when rooms/channels exist even if the current
  route has no active target.
- Added a fail-closed missing-command state so an orphan declaration can never
  render an actionable empty form.

### Internal invite and setup navigation

- Channel Hub's stable `comms:invite` command now targets Members in the
  Command Panel and focuses its declared invite form.
- Channel Hub's setup command now targets the Setup section instead of the old
  owner-setup surface outside the panel.
- Stored first-run tasks that still say `OPEN_INVITE_SHEET` resolve through the
  stable `comms:invite` id, so existing Verse manifests gain the new behavior
  without a stored-data rewrite.
- Members invite buttons use the panel navigation callback; their fallback
  focuses the inline form and contains no legacy invite-sheet emission.
- Any command with a declared control surface is intercepted at the panel
  execution boundary and navigated to that embedded surface.

### Verse-wide channel lookup

- Channel Hub emits one navigation command for every live channel across all
  live rooms, not only the active room.
- Each `SELECT_CHANNEL` payload includes `roomId`, `roomKey`, `roomLabel`, and
  the room object in addition to the existing channel identity.
- The `SELECT_CHANNEL` handler now persists those fields into router state and
  deep-links panel launches to Messages; the backend contract did not change.

### Async completion and response receipts

- Made the declarative form's mounted guard safe under React Strict Mode's
  setup/cleanup/setup development cycle.
- Successful room, channel, and invite requests now leave their busy states and
  render completed receipts.
- Kept response-only values such as invite links local to the form receipt;
  shared command-result reporting and telemetry continue to receive only the
  sanitized typed result.
- Restored declared `onSuccess.show` values, including the copyable invite link.

## Contract and safety audit

- Room writes remain `PATCH /verses/{verseId}/rooms/{roomId}` with `name` and
  `topic` only.
- Channel writes remain `PATCH /verses/{verseId}/channels/{channelId}` with
  `name`, `topic`, `write_policy`, `read_policy`, and `posting_mode`.
- Both backend handlers still require the canonical Verse owner, load the
  target row, and reject a target whose `verse_id` does not match the route.
- Channel policy vocabularies remain backend-validated.
- No backend function, database schema, migration, authorization rule, or
  Supabase service signature changed in this repair.

## Verification

### Focused browser proof

`npx playwright test tests/visual/self-verse-command-launcher.spec.ts -g "channel hub targets edits" --reporter=line`

- 1/1 passed.
- Recognized `#questions` from a non-active room.
- Selected `#questions` from Feed, navigated to the Messages route, closed the
  panel, and preserved channel `2012` after the overlay unmounted.
- Reopened Edit channel and required its target dropdown to already select
  `Community / questions`, proving selection survived route handoff.
- Opened Edit room from terminal search inside Recipe Controls without mounting
  the old edit-room sheet.
- Selected room `1001`, seeded `Community`, and observed a PATCH to
  `/verses/9011/rooms/1001` with the selected room's name and edited topic.
- Selected channel `2012`, displayed `Community / questions`, seeded its live
  mutable values, and observed a PATCH to `/verses/9011/channels/2012` with all
  five expected mutable fields.
- Opened Setup's `Copy invite` into Members, found the inline invite form,
  confirmed one Command Panel overlay remained, and confirmed no invite action
  sheet mounted.
- Submitted the inline invite form, observed `POST /verses/9011/invites` with
  `{ expires_in_days: 7 }`, required the button to settle out of `Creating…`,
  and verified the returned share link rendered in the local receipt.
- Required both room and channel writes to settle back to `Save` and render a
  completed receipt, covering the Strict Mode mounted-guard regression.

### Contracts and build

- `npm run test:command-panel-phase2`: operations isolation passed, operations
  contract 18/18 passed, frozen command contract 9,267/9,267 passed.
- `npm run test:command-panel-phase8`: 407/407 passed.
- `node tests/channelHubRuntimeContract.mjs`: 7/7 passed.
- `npm run test:command-panel-phase4`: 17/17 command-panel checks and 130/130
  resource checks passed.
- `npm run test:command-panel-phase7`: 8/8 passed.
- Focused ESLint on the changed frontend modules: passed with no errors.
- `npm run build`: passed; Vite transformed 2,432 modules.
- `git diff --check`: passed.

The frozen command inventory was regenerated deliberately after reviewing the
expected Channel Hub deltas: invite and setup changed from external to embedded
destinations, channel navigation gained parent-room fields, and the editor row
labels no longer imply a preselected current target. The later channel handoff
repair intentionally reclassified `SELECT_CHANNEL` from client-only state to a
navigation destination and refreshed its handler hash.

## Partially fixed

None in the requested Channel Hub targeting, invite, setup, or `#` lookup scope.

## Deferred

- No live production mutation was issued. The browser proof uses intercepted
  requests and asserts the exact selected ids and bodies; backend ownership and
  cross-Verse rejection remain covered by the existing contract suites.

## Audit mismatches outside this repair

- The full `self-verse-command-launcher.spec.ts` run was 2/4. The new Channel
  Hub targeting test and the ordinary-member test passed. Two older assertions
  fail before or outside the repaired flows: the browser-back guard currently
  lands on `/main/feed`, and the launcher is at y=74 while the test still
  requires y=104..132. Re-running only the two Channel Hub cases produced the
  same pre-existing launcher-anchor failure and a pass for the new targeting
  flow.
- `commandRegistry.contract.mjs` was 151 passed / 3 failed because it still
  requires `support:status` for Channel Hub, Hearth, and Open Hours. Current
  provider source at HEAD explicitly removed that row when the service surface
  became not-applicable, and the generated/frozen inventory agrees. This is a
  stale test expectation, not a regression introduced by this repair.
- Resource-contract tests log deliberately swallowed audit/content-event
  failures against their `example.invalid` test dependency. The suite itself
  passed 130/130; those logs exercise non-fatal dependency behavior.
