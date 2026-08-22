# Command Panel V2 — Phase 0a report: contract freeze and executable inventory

`doc_key='command_panel_phase_0a_report'`
Date: 2026-08-19
Grounding commit: `5b4b3a97`
Controlling brief: `docs/parking3.md` (Phase 0a)
Grounding: `doc_key='command_panel_v2_program_map'`, `doc_key='command_panel_deep_recon'`, `doc_key='command_panel_scoping_recon'`

**Status: PASSES ITS EXIT TEST.** The frozen inventory reproduces today's rendered command set for every recipe × role fixture, and the freeze suite fails with a named message when any captured property changes. Demonstrated in §9.

**Scope discipline:** no application code, database state, deployment state, or existing test was changed. The only additions are ten new files under `backend-logic/tests/`. The pre-existing dirty worktree — `docs/parking2.md`, `docs/parking3.md`, and the generated evidence artifacts rewritten by the deep recon's browser run — was preserved untouched.

**Nothing was fixed.** Every defect encountered is recorded with its ledger id and left in place. The baseline records what is.

---

## A — Files created

| File | Holds | How produced |
|---|---|---|
| `tests/commandPanelFreeze/contexts.mjs` | The certification-matrix fixture generator and its five axes | Axes imported from the vocabulary that owns each: the three layout catalogs, `verseLifecycleStatus`, `designStudioBindingLifecycle`, the compiler's recipe catalog, and the normalizer's `ROLE_RANK` (parsed from source) |
| `tests/commandPanelFreeze/inventory.mjs` | The command inventory | **Executes** the real providers through `getVerseCommands` against generated contexts |
| `tests/commandPanelFreeze/intentSurface.mjs` | Every `case` in `verseNav`'s switch, the sheet registry, the emitted-intent scan | Brace-walks the switch; reads `SHEET_REGISTRY`; comment-stripped scan of `rora-frontend/src` |
| `tests/commandPanelFreeze/destinations.mjs` | Per-destination HTTP calls, confirmation mechanism, outcome visibility | Brace-walks each destination component and reads its own source |
| `tests/commandPanelFreeze/annotations.mjs` | **The only non-derived layer**: backend service, enforced authority, ledger defect ids | Hand-written from the deep recon, with provenance stamped in the file |
| `tests/commandPanelFreeze/regenerate.mjs` | Writes `frozen/` | `node tests/commandPanelFreeze/regenerate.mjs` |
| `tests/commandPanelFreeze/README.md` | How to run it and which layer is derived vs testimony | — |
| `tests/commandPanelFreeze/frozen/command-inventory.json` | 197 frozen command rows (596 KB) | generated |
| `tests/commandPanelFreeze/frozen/intent-surface.json` | 133 handler arms, 21 sheets, cross-reference | generated |
| `tests/commandPanelFreeze/frozen/dynamic-templates.json` | 2 dynamic row families | generated |
| `tests/commandPanelFreeze/frozen/matrix-summary.json` | Axis definitions and case counts | generated |
| `tests/commandPanelFreeze.contract.mjs` | **The freeze suite** — 7,602 assertions | `node tests/commandPanelFreeze.contract.mjs` |
| `tests/readerCommandsContract.mjs` | Reader's missing command-inventory contract — 86 assertions | `node tests/readerCommandsContract.mjs` |

Both suites are green. `frozen/` is generated data and is never hand-edited; `regenerate.mjs` rewrites it and is meant to be run only for a deliberate change.

The split between derived and annotated is load-bearing and is stated in the README and in `annotations.mjs` itself:

> A derived field failing the freeze means the product changed.
> An annotated field failing the freeze means someone edited that file.

---

## B — Verified anchors

Four of the seven anchors hold exactly. Three are corrected.

| Anchor | Brief | Verified | Verdict |
|---|---|---|---|
| Static command rows | 112 | **112** | ✅ exact |
| Providers | 12 (5 generic + 7 recipe) | **13 (6 generic + 7 recipe)** | ❌ corrected |
| Intent cases in `verseNav.jsx` | 145 | **145 cases across 133 handler arms** | ⚠️ correct but incomplete |
| Destination shapes | 4 | 4 real, **7 needed** to classify all 133 arms | ⚠️ correct but incomplete |
| Certification matrix | 3,024 / 1,008 mountable | **3,024 / 1,008** | ✅ exact |
| Rows from creation-retired recipes | 56 of 112 | **56 of 112** (open_hours 20, hearth 17, discovery_loop 11, collection_atlas 8) | ✅ exact |
| Recipes without a command contract | Reader | **Reader** — and Showcase's is red for a path reason, not a behaviour reason | ✅ with a caveat, §G |

### B1 — Providers: 13, not 12

Thirteen modules in `commands/providers/` export `buildCommands`. The generic six are `globalCommands`, `archetypeCommands`, `memberCommands`, `resourceCommands`, `manifestCommands`, `runtimeCommands`; the recipe seven are the recipes.

The uncounted one is **`manifestCommands.js`**. It is a real provider on the real chain — `commandRegistry.runProviders` calls it unconditionally — and it emits zero *static* rows only because the compiler currently ships no `runtime.commandPanel.commands[]`. Counting by "files with command ids in them" misses it.

This matters to Phase 0 rather than being bookkeeping: `manifestCommands` is the one provider whose output is **not** authored in the repository. It is the injection seam the deep recon flagged (§A6), and it is the provider a handler allowlist most needs to constrain. A phase brief working from "12 providers" would be working from a list that omits precisely the untrusted one.

### B2 — 145 cases, 133 handler arms

145 is the correct count of `case "INTENT":` labels. Twelve of them fall through into eight shared arms, so there are **133 distinct handlers**:

```
OPEN_SERIES | OPEN_SERIES_FEED | OPEN_SERIES_CHAT
SAVE_JOINED_ROOMS | SAVE_CHATROOMS
REMOVE_CHATROOM | REMOVE_JOINED_ROOM
OPEN_CHATROOM_CREATE_SHEET | OPEN_ROOM_CREATE_SHEET
APPROVE_ACCESS_REQUEST | DENY_ACCESS_REQUEST
DISMISS_RESTRICTION | RETRY_CHAT_CONNECTION | OPEN_REACTION_PICKER | OPEN_ATTACH_PICKER | OPEN_STATUS_PAGE
OPEN_POST_FOCUS | OPEN_POST
BOARD_CREATED | BOARD_CONTENT_UPDATED
```

Phase 0 registers *handlers*, not intent strings, so 133 is the number that sizes the work — and one of these groups is worth reading twice. `APPROVE_ACCESS_REQUEST` and `DENY_ACCESS_REQUEST` share a single arm, and approval is the one the backend refuses with 409 (H09). The two outcomes that most need to be distinguishable are currently the same handler.

### B3 — Four destination shapes, seven categories

The four the recon named are real and cover the command-reachable surface well. They do not cover all 133 arms. Deriving a shape from each arm's body needed three more before anything could be classified without forcing:

| Shape | Arms | Source |
|---|---|---|
| `navigate` | 51 | recon did not name it |
| `client-state` | 28 | recon did not name it |
| `sheet` | 21 | recon shape 1 |
| `direct-api` | 18 | recon did not name it |
| `helper-call` | 9 | absorbed into "client" by the four-shape model |
| `runtime-dispatch` | 4 | recon shape 4 |
| `embedded` | 3 | recon shape 2 |
| `focus-inline` | 2 | recon shape 3 |
| `browser-api` | 1 | — |
| `unclassified` | 3 | see §F |

Arms can carry more than one shape, so these exceed 133.

The four-shape model was built from *command* destinations, and against those it is accurate: the 197 frozen rows resolve to `embedded` 82, `sheet` 38, `runtime-dispatch` 34, `focus-inline` 18, plus `client-state` 14, `navigate` 8, `direct-api` 3. The gap only appears across the whole switch, most of which no command reaches.

### B4 — Authored rows: 114, of which 112 are static

The 112 anchor is exactly right for *static* rows. The complete authored surface is **114**, because `channelHubCommands.js` authors two rows whose ids are template literals — `nav:room:${room.id}` and `nav:channel:${channel.id}`. A `grep` for `id: "` cannot see them.

So Channel Hub authors **20** rows (18 static + 2 dynamic families), not 18. The program map's per-recipe split undercounted it by exactly those two. The retired-recipe split is unaffected: all 56 retired rows are static, and 56 of 112 holds.

---

## C — The inventory

**197 frozen rows across all seven recipes** — 84 for the three active recipes, 113 for the four creation-retired ones — plus 2 dynamic row templates.

The brief did not ask for retired recipes and the matrix does not include them (they have no layout catalog, so they are not among the nine pairs). They are in the baseline anyway: their providers still run for surviving instances, and leaving half the authored surface unbaselined while it is still reachable in production would have made the freeze look more complete than it was.

| Recipe | Rows | Retired |
|---|---|---|
| channel_hub | 40 | no |
| open_hours | 35 | yes |
| hearth | 32 | yes |
| discovery_loop | 26 | yes |
| reader | 24 | no |
| showcase_wall | 20 | no |
| collection_atlas | 20 | yes |

**By provider:** resources 63 · channel_hub 20 · open_hours 20 · hearth 17 · global 14 · members 12 · discovery_loop 11 · reader 11 · runtime 10 · collection_atlas 8 · showcase_wall 7 · archetype 4 · manifest 0

**By section:** resources 61 · recipe 43 · overview 21 · members 20 · setup 14 · diagnostics 13 · design 10 · moderation 7 · analytics 5 · support 3

**By destination shape:** embedded 82 · sheet 38 · runtime-dispatch 34 · focus-inline 18 · client-state 14 · navigate 8 · direct-api 3

**By role gate:** none 93 · mod 52 · owner 50 · member 2

Three tallies are worth pulling out of the table.

**`danger` is `false` on all 197 rows. `requiresConfirmation` is `false` on all 197 rows.** The deep recon established that `requiresConfirmation` is never *read* (H02). It is also never *set* — by any first-party provider — and neither is `danger`. So there is no declared data anywhere from which a confirmation policy could be derived today. Phase 0 cannot enforce declared confirmation at the boundary until something declares it; that authoring pass is part of Phase 0's scope and is not currently named in its brief.

**`observableResultToCaller` is `"none"` for all 197 rows.** This is the uniform baseline Phase 0 exists to beat, and it is frozen explicitly so the improvement is measurable rather than asserted. Separately, **171 of 197** rows reach a destination that shows no toast and no inline error either — so for most rows the failure is invisible at both ends, not just at the caller.

**35 of the 63 resource rows are emitted *enabled* for `co-host`, `host` and `steward`** — three roles `verseResourcePermissions.RESOURCE_MANAGER_ROLES` does not contain. Five command ids across all seven recipes: `resources:add`, `resources:add-link`, `resources:add-text`, `resources:upload-public-file`, `resources:import-pack`. This is program-map finding M-06 measured rather than reasoned: the panel enables a management action for a role the backend will refuse. 51 mod-gated rows in total are enabled for those three roles; the resource 35 are the subset where the backend's accepted list is known exactly.

### C1 — The three-state role capture

Every row carries a `roleStates` map over all 14 role inputs with one of **`emitted-enabled`**, **`emitted-disabled`**, **`not-emitted`**. These are three different things and the freeze fails if any of them changes for any role.

They are genuinely different in the data. `resources:add` on Channel Hub: enabled for nine roles, **disabled** for `member`, **absent** for `guest`/`visitor`/unknown/missing — because the resource provider suppresses visitors entirely before the role filter ever runs, while `member` gets a visible-but-disabled row. A two-state model would report both as "not available" and lose the distinction Phase 0 must preserve.

### C2 — Design authority is an inventory axis

Sweeping one design-authority state would have frozen a baseline missing three commands. The legacy design rows and `design:studio` are mutually exclusive, and the baseline records which states each appears under:

| Row | testing | sealed | suspended | absent |
|---|---|---|---|---|
| `channel_hub / design:customize` | — | — | ✅ | ✅ |
| `channel_hub / design:reset` | — | — | ✅ | ✅ |
| `reader / reader:design` | — | — | ✅ | ✅ |
| `*/design:studio` | ✅ | ✅ | — | — |

Showcase has no legacy design row in any state, consistent with the recon's "Studio only" reading.

### C3 — Dynamic row families

Two, both Channel Hub, frozen as templates rather than instances:

- `nav:room:<roomId>` — one row per non-archived room in `verseRooms`; varies `roomId`, label, `payload.room`; intent `ENTER_CHAT_ROOM`
- `nav:channel:<channelId>` — one row per channel of the active room; varies `channelId`, label, `payload.channel/channelKey/channelSlug`; intent `SELECT_CHANNEL`

The generator detects a dynamic id by pattern and collapses it, so the baseline never encodes fixture room ids. A search for other families across all seven providers found none: every other authored id is a literal.

---

## D — The intent surface

**This is the handler register Phase 0 is built against**, and the brief was right that it is the more valuable of the two deliverables.

| | Count |
|---|---|
| `case` labels in `handleIntent` | 145 |
| Distinct handler arms | 133 |
| Registered action sheets | 21 |
| Distinct intents emitted anywhere in `rora-frontend/src` | 88 |
| Intents reached by a command | 27 |
| **Intents with no command** | **117** |
| **Commands whose intent has no case** | **0** |
| **Emitted intents with no case** | **1** |
| **Sheets no intent opens** | **0** |
| Unknown-intent handling | `default:` warns to console only |

### D1 — Commands whose intent has no case: none

All 27 command-reachable intents resolve to a handler arm. The panel's silent-failure surface (H24) is therefore **not** missing switch cases — it is arms that resolve, run, and do nothing observable: `OPEN_OWNER_SETUP` clears the overlay and nothing else (H05); the Showcase window event fires into no listener when the wall is unmounted; `FOCUS_COMPOSER` queries a selector that may be absent.

That is a useful narrowing for Phase 0. An allowlist of registered handlers closes the *manifest injection* seam (§A6) but closes none of the actual silent failures, because every real one is already "registered". Phase 0's typed result is what closes those, not the allowlist.

### D2 — Emitted intents with no case: exactly one

```
REFRESH_VERSE_MEMBERS  ←  rora-frontend/src/blocks/features/actionSheetBlock.jsx
```

This is H10: Member tools emits it after a successful role or status change and `verseNav` has no arm, so the in-panel roster stays stale. The scan covered every `.js/.jsx/.ts/.tsx` file under `rora-frontend/src` with comments stripped, and found no others.

The brief named `ARCHIVE_CHANNEL` alongside it, but the two are different categories: `ARCHIVE_CHANNEL` **has** a handler and an authenticated backend route, and simply has no command row pointing at it. It belongs to the 117, not to this set. The distinction matters — one is an intent that vanishes, the other is a capability with no door.

### D3 — Sheets no intent opens: none — H07 is partially refuted

The deep recon recorded `DeferredFeatureSheet` as "registered with no opener" (H07). It has one: `case "OPEN_DEFERRED_FEATURE"` at `verseNav.jsx:3503` opens it with a full modal shell.

What is true is narrower: **no command emits `OPEN_DEFERRED_FEATURE`**, so the sheet is unreachable from the panel even though the intent that opens it is wired. All 21 registered sheets have an opener intent; the reachability gap is on the command side, not the registry side.

The two other H07 claims stand unchanged and were not re-tested here: `COMMAND_SOURCE.CONTEXT` has no provider, and compiled `commandPanel.style` is ignored.

### D4 — The 117

117 of 145 intents are reachable from recipe UI, from another intent, or from nothing at all. The full list is in `frozen/intent-surface.json` under `crossReference.intentsWithNoCommand`. It includes the whole aesthetic/tablet family (a different Verse kind entirely), the chat runtime's own intents, and a small set the recon already flagged as capability-without-a-door: `ARCHIVE_CHANNEL`, `COMPLETE_SETUP_TASK`, `FOCUS_RUNTIME_REGION`, `OPEN_CHANNEL_HUB_ACCOUNT`, `OPEN_MEMBER_MODERATION_SHEET`, `OPEN_DEFERRED_FEATURE`, `COLLECTION_ATLAS_RUNTIME_ACTION`, `DISCOVERY_LOOP_RUNTIME_ACTION`.

Phase 0's allowlist has to decide, per intent, whether it is a registered handler or not. The 117 is the list that decision runs over, and it is not a list of dead code — most of these are live paths reached from somewhere other than the panel.

---

## E — Fixture generator

`generateMatrix({ full })` produces contexts, not assertions.

**The matrix reconciles exactly:**

```
9 recipe-layout pairs × 14 roles × 3 lifecycle × 4 design authority × 2 enabled
  = 3,024 declared = 3,024 generated
  = 1,008 mountable + 2,016 excluded
```

`fast` mode (the default) narrows to canonical layouts, six roles, and two authority states: **216 cases, 72 mountable**. `--full` is the 3,024. The freeze suite uses neither directly — it sweeps the inventory across roles and authority states itself; the matrix is provided for Phase 0 and later phases to write assertions against.

**All axes are derived, not typed.** The nine pairs come from the three layout catalogs (so a fourth Reader layout changes the matrix here). The 14 roles come from parsing the normalizer's own `ROLE_RANK` — 12 ranked keys — plus the two inputs it does not rank (`unknown_string`, `missing`). Lifecycle comes from `VERSE_STATUS`, design authority from `DESIGN_STUDIO_BINDING_STATES` plus `absent`.

**Exclusions are encoded, not skipped.** All 2,016 non-active-lifecycle cases are generated with `expectation: "not-mountable"` and the stated reason *"lifecycle does not mount a Verse runtime; expected result is route exclusion, not command parity."* They are cases with a different expected outcome, not gaps.

**Boundary lanes are separate fixtures**, not lifecycle states, and were executed:

| Lane | Commands | Reading |
|---|---|---|
| `predefined/no-recipe` | 2 | `verse:info` + `command:help` only — member and resource providers correctly skipped |
| `predefined/panel-disabled` | 0 | the manifest gate holds |
| `pinned-legacy/builder-config-fallback` | 18 | archetype, member and resource providers all resolve through the `builder_config` fallback |

The last one converts the recon's "compatibility by fallback, not certified" (§C) into a measurement: a pinned-legacy Verse with no manifest recipe still renders 18 commands.

**Cost:** all 1,008 mountable contexts generate *and* execute through `getVerseCommands` in **128 ms**; fast mode in 8 ms. Zero errors across 1,008. Exactly 504 return an empty list — the `panelEnabled: false` half, uniformly. Offline throughout: no database, no network, no model calls.

---

## F — The freeze test, and what it cannot see

7,602 assertions. It fails on every property §6 named: a command added, removed or renamed; any captured property changing; a change in the emitted/disabled/absent state for any role fixture; an intent case added or removed; a command whose intent no longer resolves; a dynamic template changing shape.

Failure messages name the command and the property. List-valued properties print the **delta**, not both lists — the cross-reference sets run to 117 entries, and dumping two of them to say one item moved would be the "inventory mismatch" failure this suite exists to avoid, with more characters.

Every handler arm additionally carries a **content hash** of its comment-stripped body. The destination classifier is a heuristic with blind spots; the hash is not. A shape the classifier cannot name is still frozen by its content, and any edit to any of the 133 handlers fails the suite.

### F1 — Gaps: what Phase 0 can change without this suite noticing

**Be specific here** was the instruction, so:

1. **The backend hop is testimony, not observation.** `terminalAuthority.service` and `.enforces` come from the deep recon's traces. A backend refactor — a route moving, an authority list changing, `RESOURCE_MANAGER_ROLES` gaining `host` — invalidates them without failing this suite. This is the largest gap. Everything else here is derived from source that the suite re-reads.

2. **Confirmation is attributed at destination granularity, not per action.** 28 rows freeze as `window.confirm` because their destination component *contains* a confirm somewhere. The Resources section has three (archive, delete, detach), so all 24 resource rows inherit "has a confirm" even though `resources:add` confirms nothing. Panel-wide there are exactly four distinct prompts. **Do not read `confirmationToday: window.confirm` as "this command is confirmed."**

3. **A runtime dispatch is seen; a live listener is not.** The suite proves `SHOWCASE_RUNTIME_ACTION` dispatches a window event and that `ShowcaseHost` contains a listener. It cannot prove the host is mounted when the event fires — which is the actual defect. 34 rows have this shape.

4. **Layout is not an inventory axis.** No provider reads a layout id today, so sweeping layouts would only duplicate rows. If Phase 0 or later introduces a layout-conditional command, this freeze will not detect it. The matrix carries the axis; the inventory does not.

5. **Fixture data, not production data.** Providers are executed against generated contexts. A provider branching on a real data shape not modelled here — an unusual `recipeState`, a room with no channels, a `supportState` in a degraded value — is not exercised. The Channel Hub fixture carries one active room with two channels and one archived room; that is the entire data surface tested.

6. **Dynamic families freeze shape, not generation.** The template records that one row appears per non-archived room. It does not verify the loop that produces them beyond the shape of what came out.

7. **A body hash says *something* changed, not *what*.** Useful as a tripwire, useless as a diagnosis.

8. **No browser at any point.** Focus behaviour, DOM selectors, `document.querySelector` targets, CSS-dependent focus destinations, and the actual close-then-navigate ordering are entirely uncovered. H19 and the focus half of Phase 0 have no coverage here whatsoever.

9. **Three handler arms are `unclassified`** — `SHARE_TRACKER`, `REMOVE_CHATROOM|REMOVE_JOINED_ROOM`, and the five-intent `DISMISS_RESTRICTION` group. Their bodies are hashed and frozen; their destination shape is not named. Seven intents in total.

Gaps 1, 3 and 8 are the ones Phase 0's brief needs to plan around: they are exactly the properties Phase 0 changes, and they are the properties this baseline is weakest on.

---

## G — Reader's command contract

`tests/readerCommandsContract.mjs`, 86 assertions, green. Built in the peers' shape and idiom, covering registration, the eleven-row inventory, the runtime bridge, role gating, capability gating, the legacy-design withdrawal, source-level runtime and nav wiring, and a peer-unchanged tail-check.

It proves the eight `READER_RUNTIME_ACTION` commands map exactly onto the eight actions `useReaderRuntime` registers — no command names an action the runtime does not handle, and no registered action lacks a command. That bidirectional check is the one thing worth having for a runtime-dispatch recipe, and it is the check Showcase's currently cannot make.

### G1 — Is the pattern sound? Partly.

The three peer contracts are strong on the pure side — they drive real providers, they respect `filterByRole`'s mutation by rebuilding fresh copies each call, and they assert role and capability behaviour against real code.

They are weak on the wiring side, and **Showcase's red is proof of the weakness rather than proof of a regression.** Its three failing assertions substring-match `showcaseWallBlock.jsx` for the event listener and the seven action cases. The listener now lives in `blocks/features/showcase/ShowcaseHost.jsx:369`, hoisted above the three layouts during the alt-layouts work. The behaviour is intact; the assertion reads the wrong file. A relocation with no behavioural change reads as a broken runtime.

That is a bad failure mode for a regression suite: it cries wolf on refactors and it would stay silent if the listener were deleted from `ShowcaseHost` while a stale string survived in `showcaseWallBlock`.

The Reader contract keeps the idiom but adds one guard: it asserts the anchor files **resolve** before asserting their contents, so a move fails as *"anchor file exists at …"* rather than as *"the runtime is broken."* That is a small improvement, not a fix — it is still substring matching against a hardcoded path.

Showcase's three failures were not repaired. They are H25 and not this phase's to touch.

---

## H — Findings

Recorded, not fixed.

**F-1 — Reader and Showcase emit zero member commands.** Both declare `communication: false` in `commandPanelCapabilities`, and all three `members:*` rows are in the `communication` group, so `filterByCapabilities` drops them entirely. Collection Atlas is the same. The deep recon's §D3 records Members as *"shared / shared / shared"* across the three active recipes — true of the **section**, false of the **commands**. On Reader and Showcase the Members section is reachable only from the section rail, never from a command. This also changes the reach of H03 (cross-recipe View account 409): the broken destination is reachable by rail, not by command.

**F-2 — `danger` and `requiresConfirmation` are never set, on any of 197 rows.** Sharper than H02, which established only that `requiresConfirmation` is never read. Phase 0 cannot enforce declared confirmation until something declares it; the authoring pass is unscoped work its brief should name.

**F-3 — H07 partially refuted.** `DeferredFeatureSheet` has an opener intent (`OPEN_DEFERRED_FEATURE`, `verseNav.jsx:3503`). No sheet in the registry is unopenable. The real gap is that no *command* emits that intent.

**F-4 — 145 cases, 133 handlers.** Phase 0's registration work is sized by 133. `APPROVE_ACCESS_REQUEST` and `DENY_ACCESS_REQUEST` share one arm, and approval is the one that always 409s.

**F-5 — 13 providers, and the uncounted one is `manifestCommands`** — the only provider whose rows are not authored in the repository, and the one an allowlist most needs to bound.

**F-6 — Channel Hub authors 20 rows, not 18.** Two template-literal ids are invisible to a quoted-string grep. The program map's per-recipe split is corrected by two; the retired split is unaffected.

**F-7 — Design authority changes the inventory, not just the matrix.** Legacy design rows and `design:studio` are mutually exclusive across the four states. An earlier draft of the generator swept only `sealed` and produced a baseline silently missing `design:customize`, `design:reset` and `reader:design`.

**F-8 — A hand-approximated fixture silently omitted three commands, and the suite is what caught it.** `isExactDesignStudioDescriptor` requires `status`/`owner`/`intent`/`binding` to match a registered binding exactly, with a per-recipe contract hash. The first descriptor fixture here was a plausible-looking object that failed the check silently, so `design:studio` never entered the baseline at all. It was fixed by building the descriptor from the frontend's own binding registry. Worth recording as a caution for Phase 0: in this codebase an approximated fixture does not throw — it quietly produces a smaller, wrong answer.

**F-9 — 171 of 197 rows reach a destination with no toast and no inline error.** The caller learns nothing (that is uniform and expected); for most rows nobody at the destination learns anything either.

**F-10 — The over-grant is 35 resource rows across all seven recipes.** `resources:add`, `add-link`, `add-text`, `upload-public-file`, `import-pack` are emitted **enabled** for `co-host`, `host` and `steward` — three roles `RESOURCE_MANAGER_ROLES` does not contain. Program-map M-06, now measured.

**F-11 — A pinned-legacy Verse renders 18 commands** through the `builder_config` archetype fallback, with no manifest recipe. The recon marked this lane `INFERRED`; it is now executed.

### H1 — Where the surface could not be captured as data

- The backend service and enforced authority per intent (§F1.1) — the hop leaves the repository's frontend and the recon's traces were used instead, marked as testimony in `annotations.mjs`.
- Three handler arms could not be assigned a destination shape (§F1.9). Their bodies are hashed, so a change is still caught; the shape is simply unnamed.
- Whether a runtime listener is mounted at dispatch time (§F1.3) — this needs a browser, and this phase has none.

---

## Verification

| Suite | Result |
|---|---|
| `tests/commandPanelFreeze.contract.mjs` | **7,602 / 7,602** — green |
| `tests/readerCommandsContract.mjs` | **86 / 86** — green |
| `rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs` | 153 / 153 — green, unchanged |
| `tests/collectionAtlasCommandsContract.mjs` | 57 / 57 — green, unchanged |
| `tests/discoveryLoopCommandsContract.mjs` | 88 / 88 — green, unchanged |
| `tests/showcaseCommandsContract.mjs` | 45 / 48 — **red, pre-existing (H25)**, unchanged; cause diagnosed in §G1 |
| `node --check` on all 8 new `.mjs` files | clean |
| `git diff` on `rora-frontend/` and `backend-logic/` | **empty** — no tracked file modified |

---

## 9 — Exit test

> *The frozen inventory reproduces today's rendered command set for every recipe × role fixture, and the freeze suite fails when any captured property changes.*

**First half:** 7,602 assertions pass against the live providers, covering 197 rows across 7 recipes × 14 role inputs × 4 design-authority states, plus 133 handler arms, 21 sheets, 2 dynamic templates, and the matrix definition.

**Second half, demonstrated.** One command was modified in a working copy — `reader:stats`, `requiredRole` `mod` → `owner` and a `scratch: true` key added to its payload — the suite was run, and the change was reverted. Verbatim output:

```
✗ [inventory] reader / reader:stats — `requiredRole` changed from mod to owner
✗ [inventory] reader / reader:stats — `requiredRoleRank` changed from 2 to 3
✗ [inventory] reader / reader:stats — `payloadShape` changed from {"feature":"string","recipe":"string"} to {"feature":"string","recipe":"string","scratch":"boolean"}
✗ [inventory] reader / reader:stats — `roleStates` changed from {"owner":"emitted-enabled","admin":"emitted-enabled","cohost":"emitted-enabled","co_host":"emitted-enabled","co-host":"emitted-enabled","host":"emitted-enabled","steward":"emitted-enabled","mod":"emitted-enabled","moderator":"emitted-enabled","member":"emitted-disabled","guest":"emitted-disabled","visitor":"emitted-disabled","unknown_string":"emitted-disabled","missing":"emitted-disabled"} to {"owner":"emitted-enabled","admin":"emitted-enabled","cohost":"emitted-disabled","co_host":"emitted-disabled","co-host":"emitted-disabled","host":"emitted-disabled","steward":"emitted-disabled","mod":"emitted-disabled","moderator":"emitted-disabled","member":"emitted-disabled","guest":"emitted-disabled","visitor":"emitted-disabled","unknown_string":"emitted-disabled","missing":"emitted-disabled"}

The frozen baseline and the live panel disagree. If this change was
intended, say so in the phase report and regenerate deliberately:
  node tests/commandPanelFreeze/regenerate.mjs
Command Panel freeze (Phase 0a) — 7598/7602 passed
```

Exit code 1. One edited property produced four named failures — the declared role, its resolved rank, the payload shape, and the seven role fixtures whose access changed. After reverting, `git diff` on the file is empty and the suite is 7,602 / 7,602.

**The freeze is honest about what it does not cover.** §F1 names nine gaps, three of which — the backend authority hop, live-listener presence, and anything requiring a browser — sit directly under properties Phase 0 will change. Phase 0 should not treat a green freeze as evidence on those three.

---

## Handoff to Phase 0

The baseline exists and is enforced. Four things this phase found that Phase 0's brief should absorb before it is written:

1. **Register 133 handlers, not 145 intents** (§B2), and split the shared `APPROVE_ACCESS_REQUEST | DENY_ACCESS_REQUEST` arm — the outcome that always fails and the one that works are currently the same handler.
2. **Nothing declares `danger` or `requiresConfirmation`** (§F-2). "Enforce declared confirmation at the boundary" has nothing to enforce until an authoring pass declares it. That pass is unscoped.
3. **An allowlist closes the injection seam but not one real silent failure** (§D1). Every command-reachable intent already resolves. The typed result is what closes them.
4. **The three properties Phase 0 most changes are the three this freeze is weakest on** (§F1.1, .3, .8): the backend authority hop, live listener presence, and anything needing a browser.

*Read-only with respect to application code. Ten new files under `backend-logic/tests/`. No migrations, deploys, commits, pushes, or state-changing git commands. The pre-existing dirty worktree was preserved.*
