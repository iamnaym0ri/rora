# Command Panel Live Context + Sections Report

Generated: 2026-06-17  
Phase: 2 — Command Panel live context + recipe-aware product sections  
Scope: Command Panel only; no Verse Creator, no Verse Resources, no Command Panel visual overhaul

## Verdict

**GREEN.**

Phase 1 provider dispatch remains intact. Phase 2 adds a read-only recipe live-context path for Hearth/Open Hours, uses that context for meaningful command enable/disable/hide behavior, makes stats/support sheets recipe-aware, adds functional left-side section navigation to the overlay, preserves role/capability safety, and keeps Channel Hub green.

## Executive Summary

The Command Panel now has a live recipe context for soft-presence recipes without adding a backend route or production write path. The frontend reads the same existing lounge endpoints used by the runtime:

- `/verses/:id/prompts/lounge`
- `/verses/:id/hearth/lounge`
- `/verses/:id/open-hours/today`

`recipeLiveContext.js` reduces those payloads into explicit command facts: prompt existence/counts, mood, traces, drops/pins, host steward, cadence, live ritual, archive, streak, featured response, broadcast sampling, scheduler/reminder truth, support state, analytics availability, setup progress, recipe instance id, and role.

Hearth/Open Hours providers now use that context when available. Missing prompt, missing pin candidates, missing cadence, empty archive/streak/featured state, and non-broadcast mode all produce disabled or hidden command states instead of blindly enabled controls. Unknown state remains unknown rather than fabricated.

The overlay keeps the existing black Rora admin/control-room style, but now has a left section rail:

Overview, Recipe Controls, Analytics, Support, Members, Moderation, Design, Setup, Diagnostics.

Search remains global, keyboard execution remains intact, and disabled commands remain non-executable.

## Scope

- Command Panel only.
- No Verse Creator work.
- No Verse Resources work.
- No style overhaul; only structural panel organization.
- No backend route changes.
- No database changes or production write probes.

## Context Read

- `docs/parkingLot.md`
- `docs/reports/platform-reconstruction/command-panel-provider-architecture-report.md`
- `docs/reports/platform-context/command-panel-verse-creator-current-state-report.md`
- `docs/reports/self-verse-recipe-construction/phase-06-final-ui-blueprint-realignment-report.md`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-hybrid-club-certification-report.md`
- `docs/blueprint.md`
- `docs/designSpecs.html`

## Files Inspected

- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`
- `rora-frontend/src/commands/providers/hearthCommands.js`
- `rora-frontend/src/commands/providers/openHoursCommands.js`
- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/commandGroups.js`
- `rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx`
- `rora-frontend/src/selfVerseCommandLauncher.css`
- `rora-frontend/src/blocks/features/usePromptEngine.js`
- `rora-frontend/src/blocks/features/useHearthCore.js`
- `rora-frontend/src/blocks/features/useOpenHoursCadence.js`
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx`
- `rora-frontend/src/verseNav.jsx`
- `backend-logic/verseArch/promptEngine/promptEngineRoutes.js`
- `backend-logic/verseArch/hearthCore/hearthCoreRoutes.js`
- `backend-logic/verseArch/openHoursCadence/cadenceRoutes.js`
- `backend-logic/verseArch/openHoursGA/openHoursGARoutes.js`
- `backend-logic/verseArch/services/verseAnalyticsService.js`
- `backend-logic/verseArch/controlPlane/controlOverviewService.js`
- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js`
- `backend-logic/verseArch/controlPlane/controlTaxonomy.js`
- `backend-logic/verseArch/moderationRoutes.js`

## Files Changed

- `rora-frontend/src/commands/recipeLiveContext.js` — new read-only live-context fetch/summarize utility plus recipe stats/support row builders.
- `rora-frontend/src/commands/commandRegistry.js` — passes `liveRecipeState`, `recipeInstanceId`, `supportState`, `analyticsAvailability`, and `setupProgress` through command context.
- `rora-frontend/src/commands/providers/hearthCommands.js` — live-state gating for prompt, mood availability, drops, pinned focus, Host Steward.
- `rora-frontend/src/commands/providers/openHoursCommands.js` — live-state gating for ritual, cadence lifecycle, archive, streak, featured response, broadcast sampling.
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx` — fetches recipe live context and renders section navigation/content.
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx` — recipe-aware stats/support sheets for Hearth/Open Hours.
- `rora-frontend/src/verse-channel-hub.css` — shared Command Panel section rail/content styling, mobile stacked mode.
- `rora-frontend/src/verseNav.jsx` — widens only the command-panel/help overlay for the left rail.
- `rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs` — live-context gating, stats/support truth assertions.
- `rora-frontend/tests/visual/self-verse-command-launcher.spec.ts` — section nav/search/stats/mobile proof.

## Phase 1 Baseline Preserved

- `recipeProviderRegistry` remains the provider dispatch point.
- Channel Hub provider behavior was not rewritten.
- Hearth/Open Hours providers still route primitive actions to `FOCUS_RUNTIME_REGION` or existing sheets; they do not perform direct risky mutations.
- `FOCUS_RUNTIME_REGION` remains the inline-control path.
- Owner/member role gating remains in `commandNormalize` and disabled commands remain non-executable in `CommandPanelBlock`.
- `aesthetic_club` is not introduced into command labels.

## Recipe-Aware Context Proof

Implemented in `recipeLiveContext.js`.

Context fields now include:

- `recipeInstanceId`
- `role`
- `prompt.exists`, `prompt.live`, `prompt.responseCount`, `prompt.responderCount`, `prompt.recentCount`
- `mood.exists`, `mood.label`, `mood.state`
- `traces.count`, `traces.recentCount`
- `drops.count`, `drops.hasRecent`, `drops.hasPinnedDrop`
- `hostSteward.available`
- `cadence.exists`, `cadence.status`, `cadence.nextRunAt`
- `liveRitual.exists`, `liveRitual.promptId`, `liveRitual.closesAt`
- `thisWeek.available`
- `archive.count`, `archive.hasItems`
- `streak.exists`, `streak.state`
- `featuredResponse.exists`
- `broadcast.mode`, `broadcast.sampled`
- `scheduler.status`, `scheduler.callable`, `scheduler.active`
- `reminders.status`
- `supportState`
- `analyticsAvailability`
- `setupProgress`

No backend writes, migrations, or new route contracts were introduced.

## Hearth Command State-Gating Proof

Covered by `commandRegistry.contract.mjs`:

- Missing live prompt disables `hearth:prompt` with an explanation.
- No eligible drop/answer/trace disables `hearth:pinned-drop`.
- Mood command remains enabled when the mood system is available and relabels to first-set copy when no mood exists.
- Drop and Host Steward commands disable only when the live context says their systems are unavailable.

## Open Hours Command State-Gating Proof

Covered by `commandRegistry.contract.mjs`:

- No cadence relabels `openhours:edit-cadence` to `Create ritual schedule`.
- No cadence disables `openhours:start-now` and cadence lifecycle.
- Empty archive disables archive with an explanation.
- Missing streak/featured state disables those commands.
- Club mode hides `openhours:broadcast`.
- Scheduler/reminder command/support text does not claim deployed scheduler or delivered reminders.

## Recipe-Aware Stats Proof

`VerseStatsSheet` branches before generic analytics rows for Hearth/Open Hours.

Hearth rows include prompt, responders, traces, drops, pinned drop, mood, support health, and recent activity.

Open Hours rows include cadence, live ritual, ritual response/responder counts, closed rituals, archive, streak, featured response, broadcast sampling, scheduler, and reminders.

The pure contract asserts Hearth/Open Hours stats do not expose chat `messages`/`channels` rows as primary recipe stats. Channel Hub/generic stats continue to use the existing analytics endpoint.

## Recipe-Aware Support Proof

`SupportStatusSheet` branches for Hearth/Open Hours and uses `buildRecipeSupportRows`.

Default support systems are listed, plus recipe systems:

- Hearth: Prompt Engine, Ambient Room State, Presence Trace, Drops/Pins, Host Steward.
- Open Hours: Prompt Engine, Cadence, Scheduler, This Week, Archive, Streaks, Featured Responses, Broadcast Sampling, Reminders.

Statuses are normalized to: `active`, `callable`, `deferred`, `unknown`, `degraded`, `unavailable`.

Scheduler remains `callable`/`unknown`; reminders remain `deferred` unless live data proves otherwise.

## Section Layout Proof

`CommandPanelBlock` now renders:

- `data-role="command-panel-section-nav"`
- 9 section buttons
- `data-role="command-panel-section-content"`

Clicking a section changes the content section. Search remains global across all commands. The mobile proof verifies the section nav remains visible after viewport reload.

## Member Directory / Search Status

**Partially fixed / P2 remaining.**

The Members section exists and preserves the existing `View members` command, which opens the existing `MemberListSheet`. Basic roster display and invite shortcut remain available. Full member/subaccount search was not rebuilt in this phase because that would expand beyond the scoped Command Panel section architecture.

Exact gap for Phase 3: promote existing user/member search and Channel Hub account/member moderation surfaces into a first-class member directory/search section.

## Design Section Status

Design section exists in the left nav. Existing `Customize design` and `Reset design to variant default` commands remain owner-only and reachable. The sheet still reads allowed controls from the existing runtime context; no palette claims or editor redesign were introduced.

## Moderation Section Status

Moderation section exists in the left nav. Existing report room/content, moderation queue, member moderation/account paths, restricted channels, and audit history commands remain wired through existing sheets/routes. No new moderation system was created.

## Role/Capability Gating Proof

- Contract confirms members do not receive enabled owner/mod commands.
- Disabled commands carry reasons and cannot execute.
- Capability gating still removes disabled groups.
- Browser proof opens owner panel and confirms ordinary member launcher hidden.

## Channel Hub Regression Proof

Channel Hub provider was not rewritten. The generic stats/support path remains for Channel Hub. `channelHubReferenceCertification.mjs` passed: 53 passed, 0 failed.

## Screenshots Generated

Updated/overwritten by Playwright:

- `docs/reports/self-verse-recipe-construction/phase-06-command-launcher.png`
- `docs/reports/self-verse-recipe-construction/phase-06-command-panel-open.png`
- `docs/reports/self-verse-recipe-construction/phase-04-hearth-ga-desktop.png`
- `docs/reports/self-verse-recipe-construction/phase-04-hearth-ga-tablet.png`
- `docs/reports/self-verse-recipe-construction/phase-04-hearth-ga-mobile.png`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-desktop.png`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-tablet.png`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-mobile.png`

## Tests Added/Updated

- `rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs`
- `rora-frontend/tests/visual/self-verse-command-launcher.spec.ts`

## Commands Run

- `node rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs` — 102 passed, 0 failed.
- `npx eslint src/commands src/blocks/features/commandPanelBlock.jsx src/blocks/features/actionSheetBlock.jsx src/blocks/features/selfVerseCommandLauncher.jsx` — exit 0; one existing `react-refresh/only-export-components` warning in `actionSheetBlock.jsx`.
- `npm --prefix rora-frontend run build` — passed; existing Vite large-chunk warning.
- `npx playwright test tests/visual/self-verse-command-launcher.spec.ts` — 2 passed.
- `npx playwright test tests/visual/hearth-ga.spec.ts tests/visual/open-hours-ga.spec.ts` — 2 passed.
- `node scripts/audits/hybridClubFamilyCertificationContract.mjs` — 56 passed, 0 failed.
- `node scripts/audits/hybridClubOpenHoursGAContract.mjs` — 87 passed, 0 failed.
- `node scripts/audits/hybridClubHearthGAContract.mjs` — 126 passed, 0 failed.
- `node scripts/audits/channelHubReferenceCertification.mjs` — 53 passed, 0 failed.

No live production write probes were run.

## Remaining Issues

### P0

None.

### P1

None.

### P2

- Member directory/search remains a preserved existing roster sheet, not a full searchable directory.
- Deep bespoke recipe action sheets remain deferred; current recipe primitive commands focus the live inline controls.
- Some support systems remain `unknown` because the available client payload does not deeply expose control-plane catalog status for every system.
- Stats use live recipe read models, not a durable command analytics product.

### P3

- Future durable command execution analytics.
- Future Verse Resources sections.
- Future advanced design editor.
- Future full member-management rebuild.

## Recommendation For Next Phase

Phase 3 should deepen member/subaccount search and decide which recipe primitives deserve bespoke action sheets versus the current focus-region path. It should also consider a backend `command-context` read if more recipes need a single consolidated server-side command context, but Phase 2 did not require that new route because existing live endpoints already expose enough safe state.
