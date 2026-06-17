# Command Panel Provider Architecture Report

Phase: control-plane/command-provider-architecture (Phase 1)
Generated: 2026-06-17
Mode: surgical architecture + command inventory foundation
Scope: Command Panel logic only — no styling overhaul, no launcher rebuild, no Verse Creator work

---

## 1. Verdict

**GREEN.**

The recipe layer no longer special-cases `channel_hub`. A provider registry dispatches recipe
commands by key, Hearth and Open Hours have first-class provider files, owners receive meaningful
recipe-specific inventories, members never receive an *enabled* owner control, capability/role
gating is honest, scheduler/reminder truth is preserved, the inventory is covered by an executable
contract, the build passes, and four existing certifications plus three browser proofs stay green.

Some deeper recipe actions intentionally route to the live inline control (via a new
`FOCUS_RUNTIME_REGION` intent) rather than a bespoke action sheet, because the Hearth/Open Hours
primitives are rendered inline in the lounge, not as sheets. This is the honest "focus runtime
region" path the brief sanctions (§5.3/§8/§9), not a placeholder — so the result clears GREEN
rather than YELLOW. Remaining gaps are P2/P3 (live recipe-state not in command context; deep
bespoke sheets deferred).

---

## 2. Executive Summary

Before this phase the command provider chain was extensible in *shape* but not in *behavior*: the
recipe layer hard-imported `channelHubCommands` and ran it only when `ctx.recipeKey === "channel_hub"`.
The compiler, meanwhile, marks every single-room Hybrid Club recipe as command-panel-capable
(moderation/support/stats/design/setup/diagnostics all `true`). The net effect was the audit
mismatch the context report named: Hearth/Open Hours manifests advertised an owner control surface,
but owners got global + runtime-setup commands only.

This phase wires the "command brain":

- `recipeProviderRegistry.js` maps `channel_hub → hearth → open_hours` (and future recipes) to
  providers. `commandRegistry.js` dispatches through it. Adding a recipe is now one registry line.
- `hearthCommands.js` and `openHoursCommands.js` produce role-aware inventories that reuse the
  already-wired generic owner sheets (invite, design, setup, support, diagnostics, analytics,
  audit, members, report) and route recipe primitives to their real inline controls.
- A new `FOCUS_RUNTIME_REGION` intent scrolls/focuses the matching `.v-hc-lounge [data-role="…"]`
  region, so "Change room mood" / "Edit the ritual schedule" genuinely take the owner to the live
  control instead of firing an unhandled intent.
- The command context now also exposes `recipeLabel`, `archetypeKey`, `navigationSkin`,
  `isSelfVerse`.
- A `recipe` command group ("Recipe controls") clusters soft-presence primitives between
  Communication and the generic Owner controls.

The Channel Hub provider is unchanged and still imported — only through the registry now.

---

## 3. Scope

- Logical architecture only. No Command Panel restyle, no new launcher, no Verse Creator changes,
  no member-directory build-out, no analytics/support dashboard build-out, no Verse Resources.
- The Command Panel keeps its current `rora_admin` control-room look (`commandPanelBlock.jsx`
  untouched).
- No backend changes. No DB writes, no migrations, no live production probes.

---

## 4. Context Read

- `docs/reports/platform-context/command-panel-verse-creator-current-state-report.md`
- `docs/reports/self-verse-recipe-construction/phase-06-final-ui-blueprint-realignment-report.md`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-hybrid-club-certification-report.md`
- `docs/blueprint.md`, `docs/designSpecs.html`
- (`docs/blueprint.html` is deleted in the working tree; `docs/blueprint.md` is the live source.)

Then verified repo truth directly rather than trusting the report — confirmed the registry's
`channel_hub`-only gate, the manifest's `recipe.key` / `commandPanel.capabilities` emission, the
recipe keys (`hearth`, `open_hours`, `channel_hub`), and that no soft-presence intent
(`OPEN_SET_MOOD_SHEET`, `OPEN_WRITE_PROMPT_SHEET`, cadence intents…) is handled in `verseNav.jsx`.

---

## 5. Files Inspected

Frontend: `commandRegistry.js`, `commandGroups.js`, `commandNormalize.js`, `commandTypes.js`,
`providers/{global,archetype,channelHub,manifest,runtime}Commands.js`, `commandPanelBlock.jsx`,
`selfVerseCommandLauncher.jsx`, `Verse.jsx` (hotkey), `verseNav.jsx` (intent reducer + wired
sheets), `hybridClubLoungeBlock.jsx`, `usePromptEngine.js` / `useHearthCore.js` /
`useOpenHoursCadence.js` (region structure).

Backend: `templateCompiler/compiler.cjs` (manifest `recipe` + `runtime.commandPanel`),
`templateCompiler/diversityCatalog.cjs` (Hearth/Open Hours recipe definitions, primitives, setup
checklists).

---

## 6. Files Changed

| File | Change |
| --- | --- |
| `rora-frontend/src/commands/providers/recipeProviderRegistry.js` | **New.** `RECIPE_COMMAND_PROVIDERS` map, `getRecipeCommandProvider`, `RECIPE_LABELS`, `recipeUserFacingLabel`. |
| `rora-frontend/src/commands/providers/hearthCommands.js` | **New.** Hearth recipe provider. |
| `rora-frontend/src/commands/providers/openHoursCommands.js` | **New.** Open Hours recipe provider. |
| `rora-frontend/src/commands/commandRegistry.js` | Dispatch recipe layer through the registry (drop the `channel_hub` gate + direct import); enrich context (`recipeLabel`, `archetypeKey`, `navigationSkin`, `isSelfVerse`). |
| `rora-frontend/src/commands/commandGroups.js` | Add `recipe` group key + `Recipe controls` default group (priority 25). |
| `rora-frontend/src/verseNav.jsx` | Add `FOCUS_RUNTIME_REGION` intent (scroll + focus a `.v-hc-lounge [data-role]` region from an allowlist). |
| `rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs` | **New.** 91-assertion inventory contract. |

No styling/launcher/creator/backend files were modified.

---

## 7. Architecture Before

```
getVerseCommands(input)
  buildPanelContext()                              // recipeKey, archetype, capabilities, role…
  runProviders():
    global                    enabled: true
    archetype                 enabled: !!ctx.archetype
    recipe = channelHubCommands  enabled: ctx.recipeKey === "channel_hub"   ← hard gate
    manifest                  enabled: true
    runtime                   enabled: true
  normalize → filterVisible → filterByRole → filterByCapabilities → dedupe → sort
```

Hearth/Open Hours: `global` + `runtime` only. The `recipe` slot was dead for them.

---

## 8. Architecture After

```
getVerseCommands(input)
  buildPanelContext()        // + recipeLabel, archetypeKey, navigationSkin, isSelfVerse
  runProviders():
    recipeProvider = getRecipeCommandProvider(ctx.recipeKey)   // registry dispatch
    global                    enabled: true
    archetype                 enabled: !!ctx.archetype
    recipe   = recipeProvider enabled: !!recipeProvider         // channel_hub | hearth | open_hours | future
    manifest                  enabled: true
    runtime                   enabled: true
  normalize → filterVisible → filterByRole → filterByCapabilities → dedupe → sort
```

The provider *chain* concept is preserved exactly; only recipe-layer *selection* changed from a
hard-coded equality check to a registry lookup.

---

## 9. Provider Registry Proof

`recipeProviderRegistry.js`:

```js
export const RECIPE_COMMAND_PROVIDERS = Object.freeze({
  channel_hub: channelHubCommands,
  hearth:      hearthCommands,
  open_hours:  openHoursCommands,
});
export function getRecipeCommandProvider(recipeKey) { … }   // → fn | null
```

Contract assertions (all pass):

- `getRecipeCommandProvider("channel_hub" | "hearth" | "open_hours")` → function
- `getRecipeCommandProvider("totally_made_up" | "" | null)` → `null` (skips recipe layer cleanly)
- `recipeUserFacingLabel` → `Hearth` / `Open Hours` / `Channel Hub`

A new recipe requires: a provider file + one line in `RECIPE_COMMAND_PROVIDERS`. No `commandRegistry.js` edit.

---

## 10. Command Context Proof

`buildPanelContext` exposes, from the live manifest/payload (no fabrication):

| Field | Source | Status |
| --- | --- | --- |
| `recipeKey` | `manifest.recipe.key` → `commandPanel.recipeKey` → payload | Present |
| `archetype` / `archetypeKey` | `manifest.runtime.archetype` → `commandPanel.archetype` → payload | Present |
| `recipeLabel` | `recipeUserFacingLabel(recipeKey)` | Present |
| `capabilities` | `manifest.runtime.commandPanel.capabilities` | Present |
| `navigationSkin` | `commandPanel.navigationSkin` → `runtime.navigationModel` → `recipe.navigationModel` → payload | Present (best-effort) |
| `isSelfVerse` | `manifest.isSelfVerse` → `runtime.blockMode === "self_verse"` → payload | Present (best-effort) |
| `role` | caller (`currentUserRole`) | Present |
| `routeState` / `verseRooms` / `activeRoom` / `activeChannel` | caller + route | Present |

**Missing from context (documented, not fabricated):** live recipe state for soft-presence
primitives — whether a cadence exists, a drop is pinnable, a response is featured, the current
Open Hours `mode` (club/broadcast). The `/verses/:id/recipeState` endpoint is channel-hub-shaped
(`reads`, `latest_message_at`, `access_requests`, `setup_tasks`, `pins`, `moderation_summary`),
so Hearth/Open Hours providers cannot state-gate ("disabled if no cadence") at build time. They
role-gate instead and route to the inline region, which is itself honest about empty/create state.
Wiring recipe-aware live state into the command context is a P2 follow-up.

---

## 11. Hearth Provider Proof

Owner inventory (role `owner`): **19 commands, all enabled.** Member (`member`): 19 present, **8 enabled**.

| Command | Group | Roles | Action | Status |
| --- | --- | --- | --- | --- |
| Go to the live prompt | recipe | all | `FOCUS_RUNTIME_REGION` → `prompt` | live |
| Change the room mood | recipe | owner/mod | `FOCUS_RUNTIME_REGION` → `ambient-band` | live |
| Open Around Now (presence & traces) | recipe | all | `FOCUS_RUNTIME_REGION` → `presence` | live |
| Drop a note or link | recipe | all | `FOCUS_RUNTIME_REGION` → `soft-composer` | live |
| Manage recent drops | recipe | owner/mod | `FOCUS_RUNTIME_REGION` → `drop-list` | live |
| Manage the pinned focus | recipe | owner/mod | `FOCUS_RUNTIME_REGION` → `pinned-drop` | live |
| Open Host Steward | recipe | owner/mod | `FOCUS_RUNTIME_REGION` → `host-steward` | live |
| Invite people | communication | owner | `OPEN_INVITE_SHEET` | live |
| View members | communication | all | `OPEN_MEMBER_LIST` | live |
| Open Hearth analytics | stats | owner/mod | `OPEN_VERSE_STATS_SHEET` | live |
| Open support status | support | all | `OPEN_SUPPORT_STATUS_SHEET` | live |
| Report this room | moderation | all | `OPEN_REPORT_TARGET_SHEET` (verse) | live |
| Customize design | design | owner | `OPEN_DESIGN_CUSTOMIZE_SHEET` | live |
| Reset design to variant default | design | owner | `RESET_DESIGN_TO_DEFAULT` | live |
| Open setup checklist | setup | owner | `OPEN_OWNER_SETUP` | live |
| Open recipe diagnostics | diagnostics | owner | `OPEN_RECIPE_DIAGNOSTICS_SHEET` | live |
| Open audit history | diagnostics | owner | `OPEN_AUDIT_HISTORY_SHEET` | live |
| (+ global) View Verse info, Open command help | verse | all | global provider | live |

Covers the §8 minimum: prompt, mood, traces, drops/pins, host steward, analytics, support,
setup, diagnostics, design, invite — plus member participation (prompt/trace/drop, members,
report). Every `FOCUS_RUNTIME_REGION` target was confirmed present in `hybridClubLoungeBlock.jsx`
and rendered live by the Hearth GA browser proof.

---

## 12. Open Hours Provider Proof

Owner inventory: **22 commands, all enabled.** Member: 22 present, **11 enabled**.

| Command | Group | Roles | Action | Status |
| --- | --- | --- | --- | --- |
| Go to today's ritual | recipe | all | `FOCUS_RUNTIME_REGION` → `ritual` | live |
| Edit the ritual schedule | recipe | owner | `FOCUS_RUNTIME_REGION` → `cadence-controls` | live |
| Start a ritual now | recipe | owner | `FOCUS_RUNTIME_REGION` → `cadence-controls` | live |
| Pause, resume, or skip the cadence | recipe | owner | `FOCUS_RUNTIME_REGION` → `cadence-controls` | live |
| Feature a ritual response | recipe | owner/mod | `FOCUS_RUNTIME_REGION` → `ritual` | live |
| View This Week | recipe | all | `FOCUS_RUNTIME_REGION` → `this-week` | live |
| View the archive | recipe | all | `FOCUS_RUNTIME_REGION` → `archive` | live |
| View streak / rhythm | recipe | all | `FOCUS_RUNTIME_REGION` → `streak-state` | live |
| View featured response | recipe | all | `FOCUS_RUNTIME_REGION` → `featured-response` | live |
| View broadcast sampling | recipe | all | `FOCUS_RUNTIME_REGION` → `broadcast-sampling` | live (broadcast mode) |
| Invite people | communication | owner | `OPEN_INVITE_SHEET` | live |
| View members | communication | all | `OPEN_MEMBER_LIST` | live |
| Open Open Hours analytics | stats | owner/mod | `OPEN_VERSE_STATS_SHEET` | live |
| Open support status | support | all | `OPEN_SUPPORT_STATUS_SHEET` | live |
| Report this room | moderation | all | `OPEN_REPORT_TARGET_SHEET` (verse) | live |
| Customize design / Reset design | design | owner | design intents | live |
| Open setup checklist | setup | owner | `OPEN_OWNER_SETUP` | live |
| Open recipe diagnostics / audit history | diagnostics | owner | diagnostics/audit intents | live |
| (+ global) View Verse info, Open command help | verse | all | global provider | live |

Covers the §9 minimum: live ritual, cadence lifecycle (edit/start/pause/resume/skip), This Week,
archive, streak, featured response, analytics, support, setup, diagnostics, design, invite — plus
member participation.

**Honesty on cadence/scheduler/reminders (§9 / §11):**
- Pause/Resume/Skip/Start route to the live `cadence-controls` region where the real mutation
  buttons live — the panel never fires an unconfirmed cadence mutation directly.
- No command claims the scheduler is *deployed* or reminders are *delivered*. The contract scans
  every Open Hours command's text for `\b(deployed|delivered)\b` and asserts zero matches. The
  support-status sheet reflects whatever the live `supportState` reports (scheduler / reminders /
  cadence / archive / streaks / featured / broadcast).

---

## 13. Channel Hub Regression Proof

Unchanged. `channelHubCommands.js` is byte-identical; it is now reached via the registry instead
of the inline import. Owner: 20 commands present (16 enabled — create-channel/edit-room/edit-channel
stay context-gated on an active room, exactly as before). Member: 5 enabled. The archetype layer
(`chat_community`) still contributes `comms:invite` / `comms:view-members` / `comms:focus-composer`
/ `nav:open-rules`. No duplicate ids. The launcher browser proof opens the panel for a Channel-Hub-
shaped owner and hides it for a member. `channelHubReferenceCertification.mjs`: 53/53.

---

## 14. Role / Capability Gating Proof

- **Role:** owner-only commands carry `requiredRole: "owner"`; owner+mod commands carry
  `requiredRole: "mod"`. `commandNormalize.filterByRole` (owner > mod > member) renders
  insufficient-role commands **disabled with a reason** — and `commandPanelBlock.runCommand`
  refuses to run a disabled command — so a member can *see* an owner control exists but can never
  execute it. Contract asserts: for Hearth and Open Hours members, **no owner/mod command id is in
  the enabled set**.
- **Capability:** `filterByCapabilities` removes commands whose `group` capability is `false`.
  Contract asserts `stats:false` removes Hearth analytics and `design:false` removes Open Hours
  design commands. Unknown capabilities (incl. the new `recipe` group, which the compiler does not
  emit a capability for) default to on.
- **Disabled reason:** contract asserts the member's `hearth:mood` command is `enabled === false`
  with a non-empty `disabledReason`.

Examples matching brief §11: Open Hours "Pause/resume/skip" → owner only; Hearth "Manage pinned
focus" → owner/mod; "Customize design" → owner only.

---

## 15. Manifest / Capability Mapping Notes

- The compiler emits `manifest.runtime.commandPanel.capabilities` with all six owner families
  `true` for single-room (Hybrid Club) recipes. The providers read these per-group, so an owner
  capability flip in the compiler immediately prunes the matching commands — no provider edit
  needed.
- The manifest command DSL (`manifestCommands.js` consuming `runtime.commandPanel.commands[]`) was
  **left future-facing**, per §10. The compiler still emits no live command payloads; overbuilding
  a DSL was explicitly de-prioritized. The recipe providers fully cover the Hybrid Club need
  without manifest command objects. If a recipe later wants declarative commands, the path already
  validates/sanitizes them (it runs in the chain today and returns `[]` when none are declared).
- Recipe providers consume manifest *capabilities* even though no manifest *command objects* exist
  — satisfying §10's "ensure recipe providers can use manifest capabilities even without manifest
  command objects."

---

## 16. Hotkey / Input Safety Result

`Verse.jsx` binds `Cmd/Ctrl+K` → `OPEN_COMMAND_PANEL` globally, including from inputs. This is a
**modifier combo**, not a bare `k`: it cannot be produced while typing normal text, so it does not
interrupt text entry (the existing comment documents the deliberate Discord/Slack/VS Code
convention). There is no bare-key binding to leak. Per §12 ("if changing this is risky, document it
as P2 and do not force a broad event rewrite"), the handler was **left as-is and documented**
rather than rewritten. Classification: **P2, intentional, no change.**

---

## 17. Commands Added — by provider / group / role / status / action

See the full tables in §11 (Hearth, 17 recipe-provider commands + 2 global) and §12 (Open Hours,
20 recipe-provider commands + 2 global). Summary:

| Provider | Owner enabled | Member enabled | New groups used |
| --- | --- | --- | --- |
| hearth | 19 | 8 | recipe, communication, stats, support, moderation, design, setup, diagnostics |
| open_hours | 22 | 11 | recipe, communication, stats, support, moderation, design, setup, diagnostics |
| channel_hub | 16 | 5 | (unchanged) navigation, communication, owner, … |

---

## 18. Disabled / Placeholder Commands

There are **no hard-disabled placeholder commands** in the Hearth/Open Hours providers — every
command is `enabled: true` and performs a real action (a wired sheet or a live region focus).
Commands appear disabled **only** to insufficient-role viewers (gating, with reason), which is the
intended UX.

| Item | Reason | Next owner |
| --- | --- | --- |
| `FOCUS_RUNTIME_REGION` recipe primitives | The Hearth/Open Hours primitive controls render inline in the lounge, not as action sheets; focusing the live control is the honest action this phase ships. Bespoke sheets (if ever wanted) are deferred. | Future phase (deep recipe action sheets) — P2 |
| State-conditional disabling ("disabled if no cadence / no pinned drop / no featured response") | Live recipe state is not in the command context (`recipeState` is channel-hub-shaped). Commands role-gate instead; the focused region shows the honest empty/create state. | Recipe-aware command context — P2 |
| `View broadcast sampling` | Region only mounts in broadcast mode; in club mode the focus is a no-op. Mode isn't reliably in context to hide it. | Recipe-aware command context — P3 |

---

## 19. Tests Added

`rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs` — pure Node ESM contract
(no DOM/React in the import chain), **91 assertions, 0 failures**. Covers brief §13.1–§13.7:
registry dispatch, Channel Hub regression + member gating + no-dup-ids, Hearth owner inventory,
Hearth member non-leakage, Open Hours owner inventory, Open Hours member non-leakage, capability
gating + disabled reasons + scheduler/reminder truth, and user-facing identity (no `aesthetic_club`;
friendly recipe names). The repo has no JS unit harness (only Playwright + Node `.mjs` audits), so
this follows the established `.mjs` contract convention.

---

## 20. Commands Run

| Command | Result |
| --- | --- |
| `node rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs` | **91 passed, 0 failed** |
| `npm --prefix rora-frontend run build` | **built in ~15s, exit 0** |
| `npx eslint src/commands …selfVerseCommandLauncher.jsx …commandPanelBlock.jsx` | **exit 0, clean** |
| `npx eslint src/verseNav.jsx` | exit 0 (2 pre-existing `exhaustive-deps` warnings, not introduced by the new case) |
| `node scripts/audits/hybridClubFamilyCertificationContract.mjs` | **56 passed, 0 failed** |
| `node scripts/audits/hybridClubOpenHoursGAContract.mjs` | **87 passed, 0 failed** |
| `node scripts/audits/hybridClubHearthGAContract.mjs` | **126 passed, 0 failed** |
| `node scripts/audits/channelHubReferenceCertification.mjs` | **53 passed, 0 failed (PASS)** |
| `npx playwright test tests/visual/self-verse-command-launcher.spec.ts` | **2 passed** (owner opens panel; member hidden) |
| `npx playwright test tests/visual/hearth-ga.spec.ts` | **1 passed** (regions render) |
| `npx playwright test tests/visual/open-hours-ga.spec.ts` | **1 passed** (regions render) |

No live production write probes were run.

---

## 21. Remaining Issues

**P0:** none.

**P1:** none. (Hearth and Open Hours providers exist with full owner inventories; capability
mapping is wired; inventory tests exist; scheduler/reminder state is not misrepresented.)

**P2:**
- Recipe-aware command context: live cadence/prompt/drop/featured existence + Open Hours mode are
  not in context, so state-conditional disabling is deferred (commands focus the honest region
  instead).
- Recipe-aware stats/support sheets: generic `OPEN_VERSE_STATS_SHEET` / `OPEN_SUPPORT_STATUS_SHEET`
  still read generic/manifest data, not the soft-presence analytics/support endpoints.
- Deep bespoke action sheets for recipe primitives (vs. focus-region) — optional future polish.
- `Cmd/Ctrl+K` from inputs — intentional modifier-combo convention; documented, unchanged.
- Member search / directory command surface — not in scope this phase.

**P3:**
- `View broadcast sampling` is a no-op focus in club mode.
- Manifest command DSL remains future-facing (compiler emits no command payloads).
- Durable command-execution analytics (only the client `CustomEvent` exists).
- Left-side section navigation layout — group metadata (`recipe` group, priorities) is prepared,
  but the final left-nav layout is a later UI phase.

---

## 22. Recommendation For Next Phase

1. Add a **recipe-aware command context**: extend `/verses/:id/recipeState` (or a sibling) to carry
   minimal soft-presence flags — `cadence: { exists, status }`, `prompt: { live }`,
   `pinnedDrop: { exists }`, `featuredResponse: { exists }`, `mode` — so providers can state-gate
   honestly (enable "Pause cadence" only when a cadence exists, hide "broadcast sampling" outside
   broadcast mode).
2. Point the generic stats/support sheets at the soft-presence analytics/support endpoints for
   Hearth/Open Hours.
3. Decide per-action whether a deep bespoke sheet beats the focus-region path (most primitives are
   fine as focus; cadence editing may warrant a sheet).
4. Begin the left-side section navigation using the prepared group taxonomy (`recipe` group is in
   place). This is the first product-surface step — deliberately **not** started here.

Phase 1 stops at the report, per the brief.
