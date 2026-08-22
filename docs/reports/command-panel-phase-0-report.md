# Command Panel V2 — Phase 0 report: execution contract and defect repair

`doc_key='command_panel_phase_0_report'`
Date: 2026-08-19
Grounding commit: `5b4b3a97`
Controlling brief: `docs/parking3.md` (Phase 0)
Grounding: `doc_key='command_panel_phase_0a_report'`, `doc_key='command_panel_v2_program_map'`, `doc_key='command_panel_deep_recon'`, `doc_key='command_panel_scoping_recon'`

**Status: PASSES ITS EXIT TEST.** All three clauses are demonstrated in §10, including the one the brief names as the strongest — a runtime command dispatched with its runtime unmounted, where the user now learns it did not run.

**The measured result.** `observableResultToCaller` was `"none"` for all 197 frozen rows. It is now `"typed-result"` for all 197. That field was a hardcoded literal in the Phase 0a freeze; it is now derived, so the improvement is a diff rather than a claim (§I).

**Authorization taken:** H11 **enforce**, H12 **remove serialization** — both as recommended in the §F recon and confirmed by the owner before either was implemented. Nothing else in this phase required a decision.

**Scope discipline:** no migrations, no deploys, no commits, no pushes, no state-changing git commands. The pre-existing dirty worktree — `docs/parking2.md`, `docs/parking3.md`, and the generated evidence artifacts — is untouched.

---

## A — The result contract

`rora-frontend/src/commands/commandResult.js`. Designed first; everything else depends on its shape.

### A1 — States

Six, exactly as the brief names them. A result is a plain serializable object with no React and no DOM: `verseNav` builds it, the panel consumes it, a contract test reads it.

| State | When |
|---|---|
| `completed` | The intended effect happened. |
| `partially_applied` | Some happened, some did not. Carries `applied[]` and `notApplied[]`. |
| `failed` | Nothing happened; there is a reason. |
| `unavailable` | The handler could not run. Distinct from `failed`: nothing was attempted, so nothing can be half-done. |
| `cancelled` | The user declined. |
| `accepted` | A surface the user can SEE now owns completion. |

**The `accepted` boundary is enforced, not merely documented.** It means a visible surface is responsible — never "dispatched and hoped for". The four runtime-dispatch arms are the test of that: before Phase 0 they dispatched a window event with no listener count and returned. They now report `accepted` only when a mounted runtime acknowledged, and `unavailable` otherwise. A dispatch into nothing cannot reach `accepted`.

### A2 — What a result carries

`state`, `commandId`, `intent`, `correlationId`, plus `reason` (machine-readable) and `message` (user-facing) for the three attention states. `partially_applied` additionally carries `applied[]` / `notApplied[]`.

Two fields beyond the brief's minimum, both load-bearing:

- **`ownsOverlay`** — the handler replaced the overlay itself, so the panel must not close over it. This is what made the ordering change safe (§A4).
- **`surfaced`** — the handler ALREADY told the user. Several arms are reached from recipe UI as well as from the panel, and that UI has no result contract: it depends on the arm's own `toast`. Stripping those toasts to give the panel sole ownership of the notice would have made every non-panel caller silent. The arm keeps its toast and says so, and the reporter renders nothing rather than a duplicate.

**Resolution: awaited synchronously.** `handleIntent` was already `async`; what changed is that the panel reads what it returns. A long-running destination returns `accepted` immediately and owns its own reporting — that is the honest boundary, and it is why `accepted` exists.

**The central invariant.** `normalizeCommandResult(undefined)` does NOT become `completed`. It becomes `failed / handler_threw` with a message naming the problem. Promoting a silent return to success would rebuild the exact lie this contract removes, one layer in. An unconverted arm is loud, not invisible.

### A3 — Per-destination-shape guarantees

Declared in `commandHandlerRegistry.js::SHAPE_GUARANTEE` and asserted by the contract suite (every shape must have one).

| Shape | Rows | Minimum guarantee | Closes? |
|---|---|---|---|
| `embedded` | 82 | The panel is showing the named section. `accepted`. | **No** — `ownsOverlay` |
| `sheet` | 38 | The overlay holds the named sheet. `accepted`. | **No** — `ownsOverlay` |
| `runtime-dispatch` | 44 | A mounted runtime ACKNOWLEDGED. Unmounted is `unavailable`. | Yes |
| `focus-inline` | 28 | The region was found in the document and focused. Absent is `unavailable`. | Yes |
| `navigate` | 8 | The route exists and navigation was issued. Missing route is `unavailable`. | Yes |
| `client-state` | 4 | The state change was applied. `completed`. | Yes |
| `direct-api` | 3 | The request was AWAITED. `completed` or `failed` with the backend's reason. | Yes |

Row counts are from the regenerated freeze and exceed 197 because an arm can carry more than one shape.

### A4 — The ordering decision

**The panel no longer closes before it knows.** `runCommand` runs the handler, reads the typed result, and only then decides whether closing is correct.

The old code closed first for a stated reason: *"so intents that set a new overlay don't get instantly displaced by the panel's own CLOSE_OVERLAY."* That reason was real. `ownsOverlay` answers it precisely — a destination that took the overlay says so, and the panel does not close over it — which is strictly better than closing blindly, because the same flag also keeps an embedded section from being closed-then-reopened.

Full sequence:

1. Capture the trigger element, synchronously inside the click.
2. **Registry check.** Not panel-executable → `failed / not_panel_executable`; not registered at all → `failed / unknown_intent`.
3. **Confirmation** at the boundary. Declining → `cancelled`, and **the panel stays open**: the operator was mid-task and did not ask to leave.
4. `await emitIntent(...)`.
5. Normalize. A throw becomes `failed / handler_threw`.
6. Close **unless** `ownsOverlay`.
7. Report.
8. Focus (§D).

**No path can close and report nothing.** Every exit runs through one `settle()` closure; there is no second way out of `runCommand`.

### A5 — The three `unclassified` arms, classified

The brief asked for these. Classification is by what the arm does, not by which command reaches it — none of the three is panel-executable, so all three are registered as non-panel:

| Arm | Shape | Note |
|---|---|---|
| `SHARE_TRACKER` | `helper-call` → `browser-api` | Builds a share target and opens the shared sheet. Reached from the tracker card, never from a command. |
| `REMOVE_CHATROOM \| REMOVE_JOINED_ROOM` | `client-state` | Mutates the joined-room list in route state. Reached from the rooms drawer. |
| `DISMISS_RESTRICTION \| RETRY_CHAT_CONNECTION \| OPEN_REACTION_PICKER \| OPEN_ATTACH_PICKER \| OPEN_STATUS_PAGE` | `client-state` | Five intents, one arm, all route-state toggles inside the chat runtime. |

---

## B — Handler registry

`rora-frontend/src/commands/commandHandlerRegistry.js`.

### B1 — The decision on the 113 non-command intents, and why

**The registry covers all 135 arms; only 32 are panel-executable.**

The brief left this open. Registering every arm as executable would widen the manifest-injection seam to the whole switch. Registering only the 32 would leave the registry an incomplete description of the surface, which Phase 8's parser needs. Splitting gives both:

- `PANEL_HANDLERS` — 32 intents a command row may run, each with its destination shape and confirmation policy. Of these, 31 are reached by a command today; the 32nd is `OPEN_ROOM_CREATE_SHEET`, an alias sharing an arm — and therefore an authority — with `OPEN_CHATROOM_CREATE_SHEET`. **Registration is at ARM granularity**: an alias reaching identical code is not a widening.
- `NON_PANEL_INTENTS` — 113 registered, not panel-executable.

**The gate is at the PANEL boundary, not inside `handleIntent`.** That is what let 113 live paths — a chat composer, a board editor, the aesthetic tablet — keep working with no rewrite, while the injection seam closed today. Routing them through the result contract means rewriting their callers, which is Phase 8.

Completeness is asserted **both ways** by `commandPanelExecution.contract.mjs`: an arm with no registry entry fails, and a registry entry with no arm fails. Drift cannot be silent in either direction.

### B2 — The split arm (H09)

`APPROVE_ACCESS_REQUEST` and `DENY_ACCESS_REQUEST` are now separate arms. Approval returns `unavailable / not_supported_for_recipe` locally instead of sending a request the client knows will 409. Denial keeps the backend round-trip and returns `completed`. The freeze proves they no longer share an arm.

### B3 — `REFRESH_VERSE_MEMBERS` (H10)

Added. It was the single emitted intent in the entire frontend with no case. The freeze's `emittedIntentsWithoutCase` is now empty.

### B4 — Unknown intents

Three layers, and the outermost is the one users hit:

1. **Panel:** `isPanelExecutable` refuses before dispatch → `failed` with a named reason and a message.
2. **Switch `default:`** now returns `failed / unknown_intent` instead of warning to a console. Frozen: `defaultHandling` went `warn-only` → `typed-failure`.
3. **`normalizeCommandResult`** turns any non-result into `failed`.

---

## C — Confirmation

### C1 — The authoring pass

**Authored per intent in the registry, not per row in a provider.** Both were possible; the registry is the one that holds. A provider-authored flag can be forgotten by the next provider and cannot bind `manifestCommands`, whose rows are not written in this repository. The registry is read at the boundary before every run, so **a manifest row may RAISE confirmation and can never lower it** — asserted directly by the contract suite.

**The pass, over all 96 distinct command ids** (197 rows), applying the brief's rule — *"a row that opens a composer is not dangerous; a row that removes, restricts, resets, or archives is"* — to `resolvedDestination` and `terminalAuthority`:

**Marked (1 id, 3 rows):**

| Row | Recipes | Why |
|---|---|---|
| `design:reset` → `RESET_DESIGN_TO_DEFAULT` | channel_hub, hearth, open_hours | The only first-party command row that itself performs destructive state replacement. It replaces the entire design profile with the variant default, `direct-api`, no undo in the panel. The deep recon reached the same conclusion independently (§A3: *"the only first-party command row that directly performs destructive state replacement, and it does not set `requiresConfirmation`"*). |

**Not marked, and the arguable ones named explicitly** — this is a judgement pass and the owner should be able to argue with it:

| Row family | Why not |
|---|---|
| `members:moderate`, `moderation:queue`, `owner:edit-room` | They OPEN a surface where destruction happens. Marking the row would confirm *reviewing the queue*. The destructive act inside is confirmed at the same boundary (§C2) — which is the better place, because that is where the operator knows the target. |
| `design:customize`, `reader:design` | Open a design sheet whose Save is its own confirmation step. |
| `*:share-*` (4 recipes) | Outward-facing, and therefore arguable. They open a share sheet where the user acts deliberately; the row itself publishes nothing. `accepted` — the sheet owns it. **Flagged for the owner: if sharing should confirm at the row, this is the one to change.** |
| `openhours:cadence-lifecycle` | The word "lifecycle" is misleading — it is `focus-inline` to a control region. The destructive act is inside. |
| `resources:*`, `*:new-*`, `*:open-*`, `verse:info`, `command:help`, all nav/focus rows (88 further ids) | Open, navigate, focus or read. Additive or inert. |

**1 of 96 is a defensible outcome, not a thin one.** The panel's rows are overwhelmingly doors, not actions — which is exactly why §C2 is the larger half of this work.

### C2 — Enforcement, and the nested controls

`rora-frontend/src/commands/commandConfirmation.js` — one catalogue, one function, one place to change the widget. Fifteen named destructive actions, each with copy that states the consequence.

Before this phase there were **four** `window.confirm` calls in the panel surface. Kick, ban, unban, mute, set-role, moderation resolve, moderation dismiss, remove target and restore target had **none**. All now route through `confirmDestructive`:

| Action | Before | Now |
|---|---|---|
| member kick / ban / unban / mute / set-role | none | `MEMBER_*`, subject named in the prompt |
| moderation resolve / dismiss / remove-target / restore-target | none | `MODERATION_*` |
| room archive | `window.confirm` | `ROOM_ARCHIVE`, copy corrected |
| channel archive | `window.confirm` (**see §K-1**) | `CHANNEL_ARCHIVE` |
| resource archive / delete / detach | `window.confirm` ×3 | `RESOURCE_*` |
| `design:reset` | none | registry policy, at the panel boundary |

**On `window.confirm` as the widget.** The panel is already `role="dialog" aria-modal="true"`, and a nested modal dialog is a recorded trap in this codebase. `window.confirm` is synchronous, focus-safe, screen-reader-native and already the repository's idiom. **What Phase 0 fixes is the boundary, not the widget** — a later phase can replace it behind `confirmDestructive` without touching a single call site. That substitutability is the point of centralising it.

**An unknown action is refused, not waved through.** A destructive path that forgets to register copy must not silently become an unconfirmed path. Asserted.

### C3 — The `confirmationToday` trap, resolved

Phase 0a warned: *"Do not read `confirmationToday: window.confirm` as 'this command is confirmed'"* — it was attributed at destination granularity. Moving to the boundary would have made that field read `mechanism: "none"` for components whose confirmation had just become BROADER: a scanner reporting a regression where a repair happened. The scanner now records the destructive-action KEYS rather than prompt strings, so copy is free to be reworded while a control LOSING its confirmation fails the freeze. Coverage went 28 rows → 64.

---

## D — Focus

### D1 — The contract

Every command ends with focus at one of two declared destinations, carried on the result:

- `COMMAND_FOCUS.DESTINATION` — the destination took focus and owns it (a sheet, an overlay, a composer, a route).
- `COMMAND_FOCUS.RESTORE` — focus returns to the **exact element** that ran the command.

`commandTriggerRegistry.js` captures the trigger synchronously inside the click. If the trigger cannot take focus, the named fallback is the Verse command launcher — the control that reopens the panel — never `document.body`.

### D2 — How it was verified, and what the browser found

The freeze has no browser. `rora-frontend/tests/visual/command-execution-phase0.spec.ts` drives `command-execution-harness.html`, a FIXTURE_ONLY page that mounts the REAL modules (result contract, registry, trigger registry, event bridge) in a real DOM and replays the executor's exact sequence. **12 tests, all passing.**

The harness rather than the app deliberately: a full app run needs auth, a Creator entry and a mounted Channel Hub runtime, and a substantial number of existing specs are red for exactly those fixture reasons. A failure there would prove nothing about this phase. The harness has no such dependency, so red here means Phase 0's contract is broken and nothing else. It is not a `vite build` input — verified: `npx vite build` produces `dist/index.html` only, with no harness reference.

**The browser caught a real defect in the first implementation, and this is the strongest argument for having built it.** The focus restore ran synchronously after `close()`. `close()` is a React state update, so the panel was still on screen — the restore SUCCEEDED, onto a row React unmounted a moment later, dropping focus on `document.body`. The exact failure the restore exists to prevent, arriving through a restore that reported success. Two of twelve tests failed. Two fixes:

1. `readCommandTrigger` now also requires `getClientRects().length > 0`. `isConnected` alone is not enough: a closing panel's rows stay in the document while ceasing to be rendered, and `.focus()` on such a node is a silent no-op.
2. The restore is deferred one frame, so the close has rendered before the trigger's focusability is judged and the launcher fallback actually gets its turn.

Neither would have been found by any offline suite.

### D3 — Accessibility floors

- `role="status" aria-live="polite"` for `completed`; `role="alert" aria-live="assertive"` for the three attention states.
- Attention states never auto-dismiss (`duration: Infinity`) — a partial write is the one outcome where the system's state and the operator's belief have diverged, and a four-second toast is not a receipt.
- Keyboard access unchanged; Enter/Escape/arrow behaviour untouched.
- Confirmation uses the browser's own dialog, which is focus-trapped and announced natively.
- No new animation.

---

## E — Defect repairs

All ten verified against source before repair. **None had stopped reproducing.**

| ID | Verified | Repaired | Test |
|---|---|---|---|
| H01 | `attach("channel")` with no scope id; `String(null)` → `"null"` → 404 | Passes `currentChannelId`, the value the button already gated on; a missing scope id for any non-verse scope is refused before the request | `[defects]` ×3 |
| H03 | Members emitted `OPEN_CHANNEL_HUB_ACCOUNT` for every recipe | Recipe-gated + a distinct permanent failure state (below) | `[defects]` ×5 |
| H05 | `OPEN_OWNER_SETUP` cleared the overlay and stopped | Reveals, scrolls, focuses, **and verifies** | `[defects]` ×4 |
| H09 | Backend 409s `approved` by design | Affordance removed; intent refuses locally | `[registry]`, `[defects]` ×3 |
| H10 | `REFRESH_VERSE_MEMBERS` emitted, no arm | Arm added, calls `refreshVerseMembers` | `[registry]` ×3, `[defects]` ×2 |
| H13 | Service knew, route dropped, UI reloaded "resolved" | Service reports which action and which target; route forwards; UI renders a partial application | `[defects]` ×5 + **3 executed** tests |
| H15 | `available: true, value: 0, error: "read_failed"` at ~10 sites | Three-state rule (§H) | `[defects]` ×5, `[value-state]` ×13 |
| H22 | Room insert before owner-membership insert, no rollback | Compensation + reported partial (§G) | `[defects]` ×4 |
| H11 | `muted_until` written, read nowhere | **Enforced** at the one write authority | `[defects]` ×2, `[mute]` ×9 **executed** |
| H12 | `slow_mode_seconds` serialized, read nowhere | **Serialization removed** | `[defects]` ×1, runtime contract corrected |

### E1 — Repairs worth reading twice

**H03 — the minimum honest repair, and why that one.** The brief allowed either a working generic view or an explicit unavailable state. A recipe-neutral account destination is named Phase 2 work in the program map, so building one here would be scope creep into a phase that has to reconcile the contract anyway. The chosen repair: the control stays **visible and disabled with the real reason** — the panel's own established idiom, so a member can see what would be possible — and the intent is not emitted where it would 409.

A second finding fell out of verifying it: **H03 was not fully silent.** The overlay did show something — `"STALE / Profile service is unavailable right now."` — because `failureForStatus` mapped every 409 to the transient `UNAVAILABLE`. Transient-sounding words for a permanent condition are their own defect: they tell the operator to retry something that will never work. A distinct `RECIPE_UNSUPPORTED` failure now maps `CHANNEL_HUB_RECIPE_REQUIRED` to *"This kind of Verse doesn't have member account cards."* This corrects the recon's framing of H03 and is recorded in §K.

**H05 — the repair the freeze reclassified.** `OwnerSetupBlock` unmounts itself once dismissed, so clearing the overlay could never bring it back — the most common real case. The arm now dispatches `rora:owner-setup:reveal` (which the block acknowledges by un-dismissing), then **reads the DOM to check the checklist is actually there**, and reports `unavailable / surface_absent` when it is not. The freeze recorded the consequence honestly: 10 rows moved from `client-state` to `focus-inline + runtime-dispatch`, which is an accurate reclassification of what the arm now does.

**H13 — three repairs, and any one reverted turns a test red.** Service returns `{ ok, requested, resourceId }`; route forwards `resourceModeration`; sheet reads it and renders a persistent partial notice kept separate from `error` so a later successful reload cannot clear it. A route that answers **without** saying what happened to the target is treated as unknown, not as success — because treating silence as success is the defect itself. Three executed tests cover failure, throw, and missing-resource-id.

---

## F — H11 and H12

Recon completed and reported **before** implementing either, per §6.2. Both recommendations were confirmed by the owner.

### F1 — H11, mute: **ENFORCE**

**Where enforcement had to live.** `resolveChannelHubChatAuthority({ action: "write" })` in `channelHubChatAuthority.js`. It already loads the membership row carrying `metadata.muted_until`.

**How many write paths it touches: ONE.** `action: "write"` appears at exactly one call site in the entire backend — `verseService.js::sendChatMessage` — and the legacy branch beside it refuses Channel Hub outright with `CHANNEL_TARGET_REQUIRED`. That is the complete write surface for the restriction, not one of several. The brief's own test (*"if it sprawls into every send path across three recipes, removal is defensible"*) resolved decisively toward enforcement.

**Expiry and clock semantics.** `muted_until` is an absolute ISO instant. Expiry is **lazy**: an elapsed mute stops matching. No sweeper to schedule, no clock to synchronise, and an unreachable cleanup job cannot resurrect a mute. Unparseable metadata fails **open** — the alternative would let one malformed write silence a member permanently with no control able to lift it.

**Cost of removal, for the record:** the mute/unmute arms in `moderateChannelHubMember`, the Mute/Unmute options and duration field in `MemberModerationSheet`, the `member.mute` / `member.unmute` descriptors in `profileActions.js` and `profileContract.js`, and 3 test assertions — 5 files, and it removes a moderation capability owners can reach today.

**A finding that strengthened the case.** `profileService.js` already passes `targetMuteState: "unknown"` with the comment *"Production has no canonical durable member-mute state. Unknown is deliberately fail-safe: the projection omits mute/unmute descriptors."* The canonical profile overlay had **already** been made honest by hiding its built mute affordance. Enforcement makes that state real; removal would have deleted a control the newer surface was waiting for.

**Scope.** Writes only. Reads, presence and read-markers are untouched — a muted member is silenced, not ejected. The owner is exempt because `moderateChannelHubMember` refuses to moderate the canonical owner at all: a muted-owner row can only be drift, and honouring it would let bad data lock an owner out of their own Verse.

**Nine executed assertions**, including the one whose absence let H11 ship: a muted member cannot write; a muted member can still read; an expired mute permits writing again.

### F2 — H12, slow mode: **REMOVE SERIALIZATION**

**The recon changed the premise, and this is the most important correction in this section.** The deep recon (§H) records H12 as *"a configured-looking anti-spam control does nothing."* **There is no control.** `slow_mode_seconds` has:

- no field in the channel create handler,
- no entry in `patchVerseChannelHandler`'s patch map,
- no mention in any schema,
- no reader anywhere in `rora-frontend/src`.

It could only ever hold the column default. Nothing reports success, because nothing can be configured. What existed was a **published contract field** advertising a restriction the system does not have — and the Channel Hub acceptance matrix already classifies slow mode as `HONESTLY_UNAVAILABLE`, *"no end-to-end enforcement"*, fixture omitted. The serializer contradicted the product's own declaration.

**Cost of enforcing instead:** build the control first — schema field, PATCH wiring, owner UI in the channel edit sheet — then a per-(channel, sender) last-message read. That is a new Phase 6 control built inside Phase 0, and the acceptance matrix would need amending to say slow mode ships.

**Done:** dropped from `_serializeChannel`. The column stays; Phase 6 may build the control and the enforcement together. What must not ship in between is a contract advertising a restriction no write path reads.

### F3 — The two tests that certified storage, corrected

Both, as the brief requires.

- `channelHubRuntimeContract.mjs` — the two `slow_mode_seconds` assertions are **inverted**: the runtime must NOT publish it. The row fixture deliberately still carries a value, so the assertion is about serialization rather than about the column.
- `channelHubMemberModeration.test.mjs` — the mute test no longer ends at "stored". It asserts the stored shape is exactly what `resolveMuteState` consumes (parseable, absolute, future) by importing the authority's own reader, plus a round-trip test. **A mute stored in any other shape is silently unenforceable — the defect in a new costume.** The enforcement itself is executed in `commandPanelExecution.contract.mjs` §7.

---

## G — Transaction policy (H22)

H22 is the cheapest concrete instance, and the policy it establishes is stated generally for later phases. Written into `createVerseRoomHandler` where it can be read next to the code that obeys it.

1. **Name the PRIMARY write.** Here, the room: it is what the user asked for and what everything else hangs off.
2. **A dependent write that fails must COMPENSATE the primary, not be swallowed** — when the primary is not useful without it. A private room without its owner is not a usable room: `resolveChannelHubChatAuthority` requires room membership for a private room and reports a non-member coordinate as *unavailable*, so the old failure left an owner with a room they could neither enter nor see well enough to delete.
3. **Compensation is best-effort and its own outcome is REPORTED, never assumed.** If compensation also fails, the caller is told the Verse is in a partial state and what to do — the one thing the old code could not say. `500 ROOM_CREATE_ROLLED_BACK` when withdrawn; `207 ROOM_CREATE_PARTIAL` with `applied` / `notApplied` when not.
4. **The audit records the state that actually holds** — `room.creation_rolled_back` or `room.creation_partial`, never the success event for a state that did not happen.
5. **Where compensation is impossible or wrong, the outcome is `partially_applied` and reported instead.** H13 is that case: the report transition is durable and correct on its own, so undoing it to punish a failed resource removal would destroy good work. **Fail-soft is allowed; fail-silent is not.**

Rule 5 is what Phase 4 inherits for **H14** (resource create succeeds, placement attach fails), which this phase did not repair and which is the next instance in line.

---

## H — Three-state values

`backend-logic/roraArch/contracts/valueState.js`. Authored here, where H15 is repaired.

```
{ state: "ok",             value: <number> }
{ state: "unavailable",    reason: "read_failed" | "dependency_down" | ... }
{ state: "not_applicable", reason: "recipe_declares_no_such_entity" }
```

**A value field is legal only in `ok`, enforced as a shape rather than a convention.** `readValue()` returns `null` — never `0` — for the other two, so a renderer must decide what to draw for "we don't know" where `0` silently decided for it.

`toLegacyEnvelope()` keeps the `{ available, value }` shape existing readers consume while making `available` finally tell the truth, and carries `state` + `reason` alongside. That is what let the Insights section, the stats sheet and `controlOverviewService`'s telemetry block become honest without being rewritten. All three now render three states distinctly.

### H1 — The `verseCapabilityGate` reconciliation finding

The program map (M-07, M-08) asked whether this could reuse the existing dotted three-state vocabulary rather than invent a fourth. **It cannot, and the reason belongs in the record so a later phase does not re-derive it.**

- `verseCapabilityGate.js` answers *"is this data path WIRED for this verse type?"* — a static declaration, keyed by capability, hand-written, the same answer on every request.
- This rule answers *"did this PARTICULAR read succeed just now?"* — a runtime outcome, keyed by metric, computed per request, able to differ between two calls a second apart.

`partial` has no meaning for one scalar; `not_applicable` has no meaning for a static wiring declaration. **They are two axes, not two spellings of one axis** — a capability declared `full` still produces `unavailable` on a request where the database is down, which is exactly the case the panel must render honestly.

What IS shared is the token `unavailable`, spelled and meant identically in both. **Reconciliation beyond that belongs in Phase 1**, where the role and capability vocabularies are being unified anyway. Doing it here would mean inventing the unified model inside a defect-repair phase and forcing Phase 1 to live with it. Asserted by the contract suite so a later phase cannot quietly assume the merge already happened.

---

## I — Freeze diffs

Regenerated **once**, deliberately, after the work was complete. Baseline captured beforehand and diffed.

**Rows added: 0. Rows removed: 0.** No command was silently dropped or gained — the equivalence proof the freeze exists for.

| Property | Rows | Justification |
|---|---|---|
| `observableResultToCaller` | 197 | `none` → `typed-result`. **The phase's measured outcome.** |
| `panelExecutable`, `panelDanger`, `panelRequiresConfirmation`, `panelConfirmAction` | 197 | New fields. The confirmation authoring pass, frozen as a reviewable list rather than a claim; a row silently losing confirmation now fails the freeze. |
| `handlerBodyHash`, `verseNavLine` | 197 | Every panel arm rewritten to return a typed result. |
| `knownDefects` | 69 | Ids cleared where the defect no longer reproduces (§I2). |
| `confirmationToday` | 64 | Migration to the shared boundary; the scanner now records action keys (§C3). |
| `destinationShapes` | 10 | The 10 `OPEN_OWNER_SETUP` rows: `client-state` → `focus-inline + runtime-dispatch`. An accurate reclassification of H05's repair. |

Intent surface: **145 → 146 cases, 133 → 135 arms** (the APPROVE/DENY split plus `REFRESH_VERSE_MEMBERS`); **only `REFRESH_VERSE_MEMBERS` added, nothing removed**; sheets unchanged at 21; `defaultHandling` `warn-only` → `typed-failure`; `emittedIntentsWithoutCase` now empty.

### I1 — Harness changes, and why each was necessary rather than convenient

Four changes to the freeze harness itself. Each is a case where **leaving the harness alone would have frozen a WRONG answer, not a missing one.**

1. **`observableResultToCaller` made derived.** It was the literal string `"none"`, so the improvement this phase exists to make could not have appeared as a diff no matter what the phase did. It is now derived from two facts — the registry says the row is executable, and the arm returns a typed result — and a row can claim `typed-result` only when both hold. The panel's registry is **imported**, not restated.
2. **Destination classifier taught `dispatchRuntimeWindowAction`.** Without it the three window-event recipes regressed to `unclassified` — a heuristic that has not been told about a new helper reports a wrong shape.
3. **`confirmationIn` taught the boundary.** Without it, components whose confirmation had just become broader froze as `mechanism: "none"` (§C3).
4. **`__harness__` added to the emitted-intent scan skip list.** The FIXTURE_ONLY harness names a deliberately-forged intent; the scanner would have frozen it as part of the product's emitted surface. `__tests__` was already skipped for the same reason.

A fifth field was **added rather than redefined**: `returnsTypedResult`. `surfacesOutcome` genuinely means "the arm itself shows something", and Phase 0 deliberately moved most reporting out of the arms into one reporter — so several arms go `true → false` there while the user is told *more*, not less. Redefining `surfacesOutcome` would have hidden that; adding a field alongside it keeps both facts legible.

### I2 — `annotations.mjs` (testimony) edited deliberately

Its contract is *"an annotated field failing the freeze means someone edited this file."* It was edited.

- `GLOBAL_EXECUTION_DEFECTS` is now empty. All four (H02, H08, H19, H24) were properties of the execution seam this phase rebuilt. The pre-Phase-0 text and what closed each is retained in a new `GLOBAL_EXECUTION_DEFECTS_REPAIRED_IN_PHASE_0` export — a future phase reading only an empty list would have no way to know these were repaired rather than never recorded.
- Per-command and per-intent defect ids cleared for H01, H02, H03, H05, H09, H10, H11, H22, H24, with the cleared list and the **deliberately retained** list written into the file as a comment.
- Six intent annotations had their authority prose updated where Phase 0 changed the authority (e.g. `getVerseAnalyticsSummary` no longer *"returns available:true value:0"*).

**Rows still carrying a defect id: 78 of 197. Remaining ids: H04, H07, H14, H18, H27, H28** — exactly the six deferred, each named with its owning phase in the file.

---

## J — Verification

### J1 — Suites

| Suite | Result | Note |
|---|---|---|
| `commandPanelFreeze.contract.mjs` | **7,614 / 7,614** | green after deliberate regeneration |
| `commandPanelExecution.contract.mjs` | **149 / 149** | **new** — the Phase 0 contract |
| `command-execution-phase0.spec.ts` | **12 / 12** | **new** — browser evidence |
| `readerCommandsContract.mjs` | 86 / 86 | 1 assertion corrected |
| `collectionAtlasCommandsContract.mjs` | 58 / 58 | +1 assertion, 2 corrected |
| `discoveryLoopCommandsContract.mjs` | 89 / 89 | +1 assertion, 2 corrected |
| `channelHubRuntimeContract.mjs` | 7 / 7 | 2 assertions inverted (H12) |
| `channelHubMemberModeration.test.mjs` | 20 / 20 | +1 test, 2 corrected (H11) |
| `verseResourceModerationContract.mjs` | 26 / 26 | +3 executed H13 tests |
| `commandRegistry.contract.mjs` (frontend) | 153 / 153 | unchanged |
| `channelHubSecurityAuthorityContract.mjs` | 14 / 14 | unchanged — the mute did not disturb the authority's other guarantees |
| `channelHubAuthorityHandlers.test.mjs` | 19 / 19 | unchanged |
| `channelHubModerationServiceContracts.mjs` | pass | unchanged |
| `verseResources*` (4 suites), `resourcePacksContract`, `hybridClubResourceAdaptersContract`, `discoveryLoopModerationCleanupContract`, `verseChannelResourceCleanup` | pass | unchanged |
| **`showcaseCommandsContract.mjs`** | **46 / 49 — RED** | **pre-existing (H25)**, not fixed |
| `tests/confidence.mjs` | 7 / 9 | **pre-existing**, unrelated (missing `migrations/`) |

**Showcase's 3 failures are the same 3 Phase 0a diagnosed and are not this phase's to touch:** they substring-match `showcaseWallBlock.jsx` for a listener that now lives in `ShowcaseHost.jsx`. The behaviour is intact — Phase 0 verified it directly by adding acknowledgement there, and its `[nav]` assertion (which my change did break) was corrected and passes.

**Assertions corrected because Phase 0 changed the behaviour they certified** — named so none of it is silent: the four `[nav]` bridge assertions matched `new CustomEvent(...)` construction rather than the contract, so a strict improvement read as a broken runtime — the exact failure mode Phase 0a diagnosed for Showcase (§G1). Each now asserts the event name AND that an unmounted runtime is reported. Reader's *"tells the user when the Reader runtime is not mounted"* now matches the typed result instead of the removed toast. Discovery Loop's default-case assertion now additionally requires the default arm **not** to claim — a stronger property than before.

### J2 — Lint and build

`npx eslint` over all 11 changed frontend files: **3 errors, 3 warnings — all pre-existing.** Verified by stashing each file and re-running: identical errors at the same logical lines. My dep-array corrections actually *reduced* `verseNav`'s exhaustive-deps warning from 19 missing to 12. **Zero new lint problems.** The baseline stays red (H30), not fixed.

`npx vite build` succeeds; `dist/` contains `index.html` only and no harness reference. `dist` is gitignored.

### J3 — What is proven, and what remains unproven

The three gaps Phase 0a named as the ones Phase 0 most changes:

| Gap | Status |
|---|---|
| **Live listener presence** (§F1.3) | **CLOSED.** Not by assertion but by mechanism: `dispatchEvent` is synchronous, so an acknowledgement slot on the event detail is read the instant dispatch returns — no timer, no race. Executed offline against a simulated dispatcher and **in a real browser** against a real listener that is toggled on and off. Also covers the second silent case: mounted-but-does-not-implement, which must not read as success. |
| **Focus / DOM / ordering** (§F1.8) | **CLOSED for the panel's own contract**, in a real browser. It is what found the frame-timing defect in §D2. |
| **The backend authority hop** (§F1.1) | **STILL TESTIMONY, and now partly stale by intent.** Six annotations were rewritten because Phase 0 changed the authority. The two changes with real backend consequence — mute enforcement and the H13 outcome — are covered by executed tests against the real service and the real authority resolver rather than by annotation. The rest of the hop is unchanged and unproven, exactly as before. |

**Also unproven, and named rather than implied:**

- **No live database.** Mute enforcement is executed against the real `createChannelHubChatAuthority` with an in-memory model. The membership row shape it consumes is asserted from the real moderation handler's response, which is the seam that mattered — but no `verse_memberships` row was read from Postgres in this phase.
- **H22's compensation path is asserted from source, not executed.** Driving it needs a failing `addRoomMember` against a real handler. The reported-partial branch (`207 ROOM_CREATE_PARTIAL`) has never run.
- **The reporter's rendering is asserted structurally**, not visually. No screenshot was taken of a toast.
- **The 113 non-panel intents were not re-verified as working.** They are untouched and their callers ignore the return value, but "untouched" is an argument, not a test.
- **`dist` was built but not deployed or smoke-tested.**

---

## K — Findings

Things the grounding documents got wrong, and things later phases need.

**K-1 — Channel archive DOES confirm; the recon says it does not.** The deep recon (§A4) and program map (M-10) both record channel archive among the destructive actions with no confirmation, and state that the panel surface holds *"exactly four `window.confirm` calls"*. `verseNav.jsx`'s `ARCHIVE_CHANNEL` arm has had one at the grounding commit. The count of four was over the panel's own components and did not include the intent switch. **The corrected count is five.** Routed through the boundary anyway.

**K-2 — H03 was not fully silent, and its visible form was worse than silence.** The overlay reported *"STALE / Profile service is unavailable right now"* because `failureForStatus` folded every 409 into the transient `UNAVAILABLE`. A permanent condition described in transient words tells an operator to retry something that will never work. Repaired; recorded because "silent failure" was the wrong diagnosis and a later phase reading only the ledger would look for the wrong thing.

**K-3 — H12's premise was wrong in a way that changed the decision.** The recon calls slow mode *"a configured-looking anti-spam control"*. There is no control — no write path, no schema field, no UI, no reader. The defect was a published contract field, not a lying button, and the Channel Hub acceptance matrix already declared slow mode `HONESTLY_UNAVAILABLE`. Had the recon's framing been taken at face value, "enforce" would have looked like the honest answer and would have meant building a Phase 6 control inside Phase 0.

**K-4 — the Phase 0a report's §D counts disagree with its own frozen artifact.** The report states *"Intents reached by a command: 27"* and *"Intents with no command: 117"*. The frozen `intent-surface.json` at the same commit gives **31** and **114** (145 − 31). The artifact is authoritative and was used. The prose figures appear nowhere in the suite, so nothing depended on them.

**K-5 — `observableResultToCaller` was frozen as a literal, not derived.** Phase 0a froze it *"explicitly so the improvement is measurable rather than asserted"*, but it was the hardcoded string `"none"` — it would have stayed `"none"` no matter what this phase did. Now derived (§I1). **General lesson for later phases: a baseline field that cannot change is not a measurement.** Worth auditing the other frozen constants against this.

**K-6 — the freeze's own heuristics can report a repair as a regression.** Three of the four harness changes in §I1 are this pattern: a scanner that has not been told about a new helper reports a *wrong* shape, not a *missing* one, and the wrong shape then gets frozen as the new truth. This is more dangerous than the "cries wolf on refactors" failure Phase 0a diagnosed, because it fails quietly in the regeneration rather than loudly in the run. **Any phase that regenerates the freeze should diff the harness's own classification logic against its changes, not just the output.**

**K-7 — `mute` means two different things in this product.** The Channel Hub acceptance matrix defers "mute" to Phase 9 with the basis *"no preference/notification authority"* — that is a **member-facing notification mute**. H11's mute is an **owner/mod moderation action**. They share a word and nothing else. Phase 6 and Phase 9 will both find "mute" in their scope; they are not the same feature.

**K-8 — three destructive controls outside the panel still use bare `window.confirm`.** `channelResourceShelf.jsx` and `RecipeResourceMaterials.jsx` (×2) confirm resource detach with local prompts. They are recipe runtime surfaces, not panel destinations, so they were out of scope. Moving them onto `confirmDestructive` is a small Phase 4 task and the catalogue already has `RESOURCE_DETACH`.

**K-9 — what this brief did not anticipate: the `surfaced` problem.** The brief assumes the panel owns reporting. Several arms are shared with recipe UI that has no result contract and depends on the arm's own toast. There is no way to give the panel sole ownership without making every non-panel caller silent. The `surfaced` flag resolves it, but the general shape — *a handler with two callers, only one of which has a result contract* — will recur in Phase 8, when the terminal becomes a third caller. It should be designed for rather than discovered again.

**K-10 — 82 of 197 rows are `OPEN_COMMAND_PANEL`.** The largest destination shape by far is "reopen the panel on a different section", and each one currently remounts the panel. `ownsOverlay` stopped the close-then-reopen flicker, but the remount remains because the arm replaces `overlayOverride` with a fresh object. Making section changes in-place is a small, high-value Phase 4 change and it is invisible from the freeze, which records the shape but not the remount.

**K-11 — `dispatchRuntimeWindowAction` is a general answer to an unsolved problem.** Any future fire-and-forget window event in this codebase has the same defect. The bridge is recipe-agnostic and 40 lines; adopting it is cheaper than re-diagnosing the same silence.

---

## 10 — Exit test

> **No command can close the panel without producing a typed result; no destructive path executes without enforced confirmation; no stored restriction exists that no write path reads.**

### Clause 1 — no command closes without a typed result

`observableResultToCaller` is `"typed-result"` for **197 / 197** frozen rows, derived from the registry and the arm rather than asserted. Structurally: every exit from `runCommand` runs through one `settle()` closure — there is no second way out — and `normalizeCommandResult` refuses to promote a silent return to success.

**The strongest demonstration, which the brief names as the difference between the old panel and the new one — a runtime command dispatched with its runtime unmounted:**

```
✓ EXIT TEST — a runtime command with the runtime unmounted reports unavailable
    data-state  = "unavailable"
    data-reason = "runtime_not_mounted"
    panel       = closed
    message     = "The wall isn't open, so that couldn't run. Open the Showcase and try again."

✓ the same command with the runtime MOUNTED reports accepted
    data-state  = "accepted"

✓ a MOUNTED runtime that does not implement the action still reports unavailable
    data-state  = "unavailable"
```

Real browser, real listener toggled on and off, the real modules. **Before this phase all three of those produced the identical user-visible event: the overlay disappeared.**

### Clause 2 — no destructive path executes without enforced confirmation

Fifteen destructive actions route through one function. `design:reset` — the one command row that is itself destructive — is refused at the panel boundary without confirmation, and a manifest row cannot lower that (asserted). Kick, ban, unban, mute, set-role, moderation resolve, dismiss, remove-target, restore-target, room archive, channel archive and the three resource operations all confirm at the same boundary; nine of those had no confirmation at all before this phase. An unregistered action is refused rather than waved through.

Browser-demonstrated:

```
✓ a destructive command that is declined leaves the panel open and reports cancelled
✓ a destructive command that is accepted runs and completes
✓ a destructive command cannot run without the prompt appearing at all
```

### Clause 3 — no stored restriction exists that no write path reads

Two existed. Both are closed, by the two routes the rule allows:

- **`muted_until` — now READ**, at `resolveChannelHubChatAuthority`'s write branch, the single write path for Channel Hub chat. Executed: a muted member cannot write; can still read; can write again once the mute expires.
- **`slow_mode_seconds` — no longer PUBLISHED.** It had no write path to read it from; the runtime contract now asserts its absence.

A repository search for a stored restriction with no reader returns nothing further in the Command Panel's surface.

---

*No migrations, deploys, commits, pushes, or state-changing git commands. `dist/` is gitignored and was rebuilt only to verify the FIXTURE_ONLY harness stays out of it. The pre-existing dirty worktree was preserved.*
