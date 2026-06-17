# Phase 6 — Open Hours GA + Hybrid Club Certification Report

Verdict: **GREEN**

Agent: Codex / GPT-5  
Completed: 2026-06-17T00:02:19Z  
Branch / commit at report time: `main` / `dc97fa94fa2c2e70ba2721f9cbdf1fc39b33d7f5`  

## Executive Summary

Open Hours is now GA on the existing Cadence + Prompt Engine spine. The implementation adds a narrow Open Hours GA layer for archive reads, streak/rhythm state, featured responses, broadcast-mode response sampling, honest support state, moderation target coverage, owner-audit events, setup checklist completion, and responsive browser proof. The Hybrid Club family is certified with two sibling recipes: `hearth` remains GA and cadence-free, and `open_hours` is now cadence/GA-enabled without Channel Hub rails, fake manifest live rows, or `/verse/aesthetic_club` route emission.

This is Phase 6 in the construction track. It corresponds to blueprint §10 Phase 5 — Open Hours ships / Open Hours GA. This is not Phase 8F.

## Scope

Implemented:

- Open Hours Archive read model from real closed/archived cadence-linked `verse_prompts`.
- Open Hours streak/rhythm computation and narrow persistence.
- Host-featured ritual response table, API, moderation target, archive integration, and UI.
- Broadcast-mode bounded sampling with response counts.
- Open Hours Today payload extensions for archive, streak, featured response, sampling, GA availability, setup, and support state.
- Owner scheduling polish, cadence template selection, and setup checklist completion from real state.
- Reminder/scheduler product decision surfaced honestly: reminders deferred, scheduler callable/lazy fallback accepted for MVP, recurring deployment unknown.
- Phase 6 browser proof with desktop/tablet/mobile screenshots.
- Phase 6 live proof against production Supabase.
- Family-level certification contract for Hearth + Open Hours.

Explicitly not implemented:

- Verse Resources.
- General archive/resource registry.
- General polymorphic pins/reactions/resources.
- Broad Prompt Engine, Cadence, Hearth, identity, notification, or scheduler rewrites.
- Channel Hub rails, channel lists, chat-first layouts, or `/verse/aesthetic_club` runtime routing.

## Context Ingested

Read before implementation:

- `docs/blueprint.md`
- `docs/designSpecs.html`
- `docs/reports/self-verse-recipe-construction/README.md`
- `docs/reports/self-verse-recipe-construction/phase-08a-hybrid-club-scaffolding-report.md`
- `docs/reports/self-verse-recipe-construction/phase-02-prompt-engine-report.md`
- `docs/reports/self-verse-recipe-construction/phase-03-hearth-core-report.md`
- `docs/reports/self-verse-recipe-construction/phase-04-hearth-ga-report.md`
- `docs/reports/self-verse-recipe-construction/phase-05-open-hours-cadence-report.md`
- `docs/reports/self-verse-mvp-repair/README.md`
- `docs/reports/self-verse-mvp-repair/phase-07b-invite-join-closure-report.md`
- `docs/reports/self-verse-mvp-repair/phase-07-channel-hub-reference-certification-report.md`

## Files Changed

Primary Phase 6 files:

- `backend-logic/verseArch/openHoursGA/openHoursGAPolicy.js`
- `backend-logic/verseArch/openHoursGA/openHoursGAModel.js`
- `backend-logic/verseArch/openHoursGA/openHoursGAService.js`
- `backend-logic/verseArch/openHoursGA/openHoursGAController.js`
- `backend-logic/verseArch/openHoursGA/openHoursGARoutes.js`
- `backend-logic/verseArch/openHoursCadence/cadenceService.js`
- `backend-logic/verseArch/openHoursCadence/cadenceModel.js`
- `backend-logic/verseArch/promptEngine/promptEngineModel.js`
- `backend-logic/scripts/sql/2026-06-15_verse_prompt_engine.sql`
- `backend-logic/verseArch/services/verseModerationService.js`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `rora-frontend/src/blocks/features/useOpenHoursCadence.js`
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx`
- `rora-frontend/src/verse-hybrid-club.css`
- `scripts/audits/hybridClubOpenHoursGAContract.mjs`
- `scripts/audits/hybridClubFamilyCertificationContract.mjs`
- `scripts/audits/hybridClubOpenHoursCadenceContract.mjs`
- `scripts/audits/hybridClubHearthGAContract.mjs`
- `scripts/audits/hybridClubScaffoldingContract.mjs`
- `scripts/audits/hybridClubPromptEngineContract.mjs`
- `scripts/audits/selfVerseIdentityInvariantProbe.mjs`
- `scripts/probes/openHoursGALiveProof.mjs`
- `rora-frontend/tests/visual/open-hours-ga.spec.ts`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-desktop.png`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-tablet.png`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-mobile.png`
- `docs/reports/self-verse-recipe-construction/README.md`

Worktree note: the repository already contained many untracked Phase 2-5 Hybrid Club files before this report. This report lists the Phase 6-relevant surface and does not claim unrelated dirty files as new Phase 6 work.

## Data Safety Mode

Schema changes were additive and applied directly to production using backend `.env` credentials, matching the repo rule for small/medium Supabase migrations. No destructive cleanup was performed.

Production DDL applied:

- `verse_open_hours_featured_responses`
- `verse_open_hours_streaks`
- `verse_prompt_responses.status text NOT NULL DEFAULT 'visible'`
- `verse_prompt_responses_status_chk`
- `verse_prompt_responses_verse_status_idx`

Apply proof:

- `/tmp/rora_apply_open_hours_ga_sql.mjs` returned `ok=true` with tables `verse_open_hours_featured_responses`, `verse_open_hours_streaks`.
- `/tmp/rora_apply_prompt_response_status_sql.mjs` returned `ok=true` and confirmed `verse_prompt_responses.status` with default `'visible'::text`.
- `NOTIFY pgrst, 'reload schema'` was included in both applies.

No new repo migration file was created. The existing Prompt Engine SQL artifact was updated to reflect the live additive `status` column for future schema parity.

## Open Hours Archive Proof

Archive reads are built from real `verse_prompts` rows where `cadence_id IS NOT NULL` and `status IN ('closed','archived')`. Live rituals, Hearth prompts, and non-cadence prompts are excluded. Response counts and samples use visible prompt responses only.

Live proof verse `164` produced an archive item from closed prompt `bb7bef7c-b081-4314-9c40-2642efd461ef`, with hidden response `374946aa-a2a0-46ad-bb64-ed38f869747c` excluded from the count.

## Streak State Proof

Streaks compute from real visible prompt responses grouped by cadence period in the cadence timezone. The state is intentionally non-punitive (`punitive: false`) and uses labels such as active/resting/quiet rather than loss/shame copy.

Live proof:

- member response id: `c1a60e1e-6b9a-4048-a7c6-b246103def0a`
- persisted streak row summary: `currentStreak=1`, `state=active`

The pure streak helper was corrected in this phase so current streak length counts consecutive newest periods correctly.

## Featured Response Proof

Hosts can feature a visible response from a cadence-linked prompt. Members cannot. The response must belong to the same verse and hidden responses cannot be featured.

Live proof:

- featured response id: `da32384e-b52f-44ef-bdfa-05fee8f7a801`
- featured wrapped response id: `c1a60e1e-6b9a-4048-a7c6-b246103def0a`
- member feature attempt returned 403
- hidden response feature attempt returned `RESPONSE_HIDDEN`

## Broadcast Mode Proof

Broadcast mode uses bounded sampling through `sampleResponsesForMode`, with visible `totalCount`, `displayedCount`, and at most five displayed response rows by default. Club mode remains a compact full stream.

Live proof verse `164` was created with `mode=broadcast`; response sampling returned `mode=broadcast`, `sampled=true`, `displayedCount=5`, `totalCount=7`.

## Host Scheduling Polish Proof

Owner controls remain the Phase 5 cadence lifecycle:

- create/edit cadence
- pause
- resume
- skip next
- force open / start now
- choose prompt template, response shape, open time, timezone, and cadence template

Live proof passed pause/resume/skip/start-now for owner user `28` and rejected member user `50` with 403.

## Reminder / Scheduler Decision

Reminder status:

- delivered: no
- deferred: yes
- product decision: delivery remains deferred beyond Hybrid Club MVP; the UI/support state says reminder delivery is not active and payload/audit events are recorded.

Scheduler status:

- callable runner: yes
- deployed recurring job: unknown/no proof in repo
- lazy self-heal: yes, inherited from Phase 5 Today read path
- product decision: callable runner + lazy self-heal are accepted as the MVP fallback; support state reports `state=callable`, `deployed=unknown`.

No UI claims delivered reminders or deployed recurring scheduler automation.

## Setup Checklist Proof

Open Hours setup tasks now complete from real live state:

- `pick-ritual-cadence`: real cadence row exists.
- `confirm-first-ritual`: live or closed cadence-linked prompt exists.
- `invite-first-open-hour`: active member count is greater than one.
- `archive-first-ritual`: archive count is greater than zero.
- `start-ritual-rhythm`: real Open Hours response exists.
- `feature-first-response`: live or archived featured response exists.

## Suggested Objects Proof

Suggested rituals and cadence templates remain manifest config only. Accepting a suggested ritual/template flows through `oh.createCadence(...)`, writing real cadence/prompt template state. Suggestions are not rendered as live rituals until accepted and persisted.

## Empty / Loading / Error State Proof

Frontend states cover:

- loading skeletons
- no cadence
- no live ritual
- no archive yet
- no streak yet
- no sampled responses yet
- soft unavailable cadence/GA tables
- support-state truth for scheduler/reminders

## Moderation Proof

Existing targets preserved:

- `prompt_response`
- `presence_trace`
- `hearth_drop`
- `cadence`

Added/verified:

- `open_hours_featured_response`

The featured response moderation target resolves through the verse-scoped feature row and exposes wrapped `responseId`, `promptId`, `cadenceId`, and `recipeInstanceId`. Live proof verified both `getFeaturedResponseModerationTarget` and the shared moderation service resolver.

## Analytics / Events Proof

Open Hours GA owner-audit events are recorded with instance context:

- `open_hours.archive_viewed`
- `open_hours.streak_refreshed`
- `open_hours.response_featured`
- `open_hours.response_unfeatured` when clearing is used

Live proof found five `open_hours.%` owner-audit rows for verse `164`, including `open_hours.response_featured`.

## Browser GA Proof

Browser proof is mocked, by design, and uses the real app shell plus real `HybridClubLoungeBlock`. Live backend proof separately passed.

Command:

- `npx playwright test tests/visual/open-hours-ga.spec.ts`

Result:

- 1/1 passed

Screenshots:

- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-desktop.png`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-tablet.png`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-mobile.png`

Existing browser proofs also passed:

- `npx playwright test tests/visual/hearth-ga.spec.ts`
- `npx playwright test tests/visual/open-hours-cadence.spec.ts`

## Live Proof

Command:

- `node scripts/probes/openHoursGALiveProof.mjs`

Result:

- `PASS=26 FAIL=0`
- `LIVE_PROOF=PASS`

Durable proof rows:

- marker: `[phase6-open-hours-ga]`
- proof verse id: `164`
- slug: `hcp6-mqhaysfa`
- recipe instance id: `5e49da5d-c140-470c-aaa6-0d6e8d83120a`
- owner subaccount id: `240`
- member subaccount id: `241`
- memberships: `377`, `378`
- cadence id: `8ca64fb9-f036-4c94-8615-65993f2ba9e9`
- prompt ids: `bb7bef7c-b081-4314-9c40-2642efd461ef`, `68d5b68a-ee01-4c1d-afd5-c891e92b2bd9`
- visible response id: `c1a60e1e-6b9a-4048-a7c6-b246103def0a`
- hidden response id: `374946aa-a2a0-46ad-bb64-ed38f869747c`
- sampled response ids: `a595ebd1-1e2b-4796-a907-7014467d5af9`, `3d673ed8-5c76-42a3-9a1b-6e0300e4fdb1`, `68f2fd61-4973-4bca-88ae-dc26ea752e4d`, `4bcf3b5a-6476-458c-b0c6-5ae0212aee06`, `ad403c6e-a87a-4afe-95a8-174398e63936`, `18252fd1-3fec-495f-87c2-d954f9205c1e`
- featured response id: `da32384e-b52f-44ef-bdfa-05fee8f7a801`

Cleanup notes:

- No destructive cleanup was performed.
- A failed first live-proof attempt also created durable partial proof rows at verse `163`, slug `hcp6-mqhaxym0`, before the sampling helper was corrected for the one-subaccount-per-user-per-verse constraint. These are left in place as proof/debug rows.

## Hearth Non-Regression Proof

Hearth remains GA and cadence-free:

- `hybridClubHearthGAContract.mjs`: 126/126 passed.
- `hybridClubHearthCoreContract.mjs`: 158/158 passed.
- `hearth-ga.spec.ts`: 1/1 passed.
- live proof confirmed Hearth proof verse `159` was untouched and has zero cadence rows.

## Cross-Recipe Boundary Proof

Family certification:

- `hybridClubFamilyCertificationContract.mjs`: 56/56 passed.

Key boundaries verified:

- Hearth has no cadence seed.
- Hearth prompt cadence remains null.
- Open Hours has cadence seed/config and live cadence rows.
- Cadence queries filter `cadence_id IS NOT NULL`.
- Open Hours archive/streak/featured state does not render in Hearth.
- Hearth Pinned Drop/Soft Composer does not render as Open Hours core.
- Prompt Engine remains shared and verse/prompt scoped.
- No Channel Hub rails in Hybrid Club lounge.

## Route Safety Proof

Live proof route:

- `/verse/hcp6-mqhaysfa/feed`

Verified:

- route is slug-safe
- route never contains `aesthetic_club`
- `/verse/aesthetic_club` is not emitted

## Existing Contract Recheck

All required contracts passed:

- `node scripts/audits/hybridClubOpenHoursGAContract.mjs` — 87/87
- `node scripts/audits/hybridClubFamilyCertificationContract.mjs` — 56/56
- `node scripts/audits/hybridClubOpenHoursCadenceContract.mjs` — 177/177
- `node scripts/audits/hybridClubHearthGAContract.mjs` — 126/126
- `node scripts/audits/hybridClubHearthCoreContract.mjs` — 158/158
- `node scripts/audits/hybridClubPromptEngineContract.mjs` — 137/137
- `node scripts/audits/hybridClubScaffoldingContract.mjs` — 123/123
- `node scripts/audits/selfVerseInstanceRefContract.mjs` — 69/69
- `node scripts/audits/mainInstanceNativeContract.mjs` — 41/41
- `node scripts/audits/eventInstanceNativeContract.mjs` — 59/59
- `node scripts/audits/lookIntoInstanceNativeContract.mjs` — 55/55
- `node scripts/audits/telemetrySupportTruthContract.mjs` — 83/83
- `node scripts/audits/channelHubReferenceCertification.mjs` — 53/53
- `node scripts/audits/channelHubInviteJoinClosureContract.mjs` — 60/60
- `node backend-logic/tests/builderCatalogContract.mjs` — 516/516
- `node backend-logic/tests/builderCatalogCompilerConsistency.mjs` — 99/99
- `node backend-logic/tests/builderCompilePreviewContract.mjs` — 56/56

## Identity Invariant Recheck

Command:

- `npm --prefix backend-logic run audit:selfverse:identity`

Result:

- `ok=true`
- `checkedActiveMemberships=51`
- `mismatchCount=0`
- `warnings=[]`

Counts at run time:

- active self-verses: `19`
- active recipe instances: `10`
- recipe instance counts: `channel_hub=5`, `hearth=1`, `open_hours=4`

## Build / Browser Commands

Passed:

- `npm --prefix rora-frontend run build`
- `npx playwright test tests/visual/open-hours-ga.spec.ts`
- `npx playwright test tests/visual/hearth-ga.spec.ts`
- `npx playwright test tests/visual/open-hours-cadence.spec.ts`

Build emitted only the existing Vite large-chunk warning.

## Known Deferrals

Still deferred by explicit product decision:

- real reminder delivery
- confirmed recurring production scheduler deployment
- Verse Resources
- generalized resource/archive registry
- generalized polymorphic pins/reactions/resources
- AI summary/recommendation for broadcast mode

Accepted MVP fallback:

- scheduler lifecycle exists as callable runner + lazy self-heal
- support state honestly reports recurring deployment as unknown

## Risks Remaining

- Browser proof is mocked. This is acceptable because live backend proof passed separately, but final audit should still inspect UI screenshots.
- The live proof intentionally leaves durable proof rows, including one failed-attempt verse (`163`) and one passing proof verse (`164`).
- Reminder delivery is not implemented and must not be represented as delivered.
- Recurring scheduler deployment is not confirmed in repo/platform config and must not be represented as deployed.

## Final Claude Audit Handoff

Audit branch/commit:

- branch: `main`
- commit at handoff: `dc97fa94fa2c2e70ba2721f9cbdf1fc39b33d7f5`
- worktree: dirty; contains prior Hybrid Club phase files plus Phase 6 changes

Routes added:

- `GET /verses/:id/open-hours/archive`
- `GET /verses/:id/open-hours/streak`
- `POST /verses/:id/open-hours/responses/:responseId/feature`
- `DELETE /verses/:id/open-hours/featured/:featureId`
- `GET /verses/:id/open-hours/featured/:featureId/moderation-target`

SQL artifacts applied:

- production direct SQL for `verse_open_hours_featured_responses`
- production direct SQL for `verse_open_hours_streaks`
- production direct SQL for `verse_prompt_responses.status`

Live proof:

- script: `scripts/probes/openHoursGALiveProof.mjs`
- marker: `[phase6-open-hours-ga]`
- passing proof verse: `164`
- passing proof slug: `hcp6-mqhaysfa`

Browser screenshots:

- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-desktop.png`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-tablet.png`
- `docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-mobile.png`

Inspect backend:

- `backend-logic/verseArch/openHoursGA/`
- `backend-logic/verseArch/openHoursCadence/cadenceService.js`
- `backend-logic/verseArch/openHoursCadence/cadenceModel.js`
- `backend-logic/verseArch/promptEngine/promptEngineModel.js`
- `backend-logic/verseArch/services/verseModerationService.js`

Inspect frontend:

- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx`
- `rora-frontend/src/blocks/features/useOpenHoursCadence.js`
- `rora-frontend/src/verse-hybrid-club.css`

Inspect support state:

- `backend-logic/verseArch/openHoursGA/openHoursGAPolicy.js`
- `backend-logic/verseArch/openHoursCadence/cadenceService.js`

Inspect analytics/events:

- `backend-logic/verseArch/openHoursGA/openHoursGAService.js`
- owner-audit rows with `action_type LIKE 'open_hours.%'`

Inspect moderation:

- `backend-logic/verseArch/services/verseModerationService.js`
- `backend-logic/verseArch/openHoursGA/openHoursGAService.js`

Exact commands to rerun:

```bash
node scripts/audits/hybridClubOpenHoursGAContract.mjs
node scripts/audits/hybridClubFamilyCertificationContract.mjs
node scripts/audits/hybridClubOpenHoursCadenceContract.mjs
node scripts/audits/hybridClubHearthGAContract.mjs
node scripts/audits/hybridClubHearthCoreContract.mjs
node scripts/audits/hybridClubPromptEngineContract.mjs
node scripts/audits/hybridClubScaffoldingContract.mjs
node scripts/audits/selfVerseInstanceRefContract.mjs
node scripts/audits/mainInstanceNativeContract.mjs
node scripts/audits/eventInstanceNativeContract.mjs
node scripts/audits/lookIntoInstanceNativeContract.mjs
node scripts/audits/telemetrySupportTruthContract.mjs
node scripts/audits/channelHubReferenceCertification.mjs
node scripts/audits/channelHubInviteJoinClosureContract.mjs
node backend-logic/tests/builderCatalogContract.mjs
node backend-logic/tests/builderCatalogCompilerConsistency.mjs
node backend-logic/tests/builderCompilePreviewContract.mjs
node scripts/probes/openHoursGALiveProof.mjs
npm --prefix backend-logic run audit:selfverse:identity
npm --prefix rora-frontend run build
cd rora-frontend && npx playwright test tests/visual/open-hours-ga.spec.ts
cd rora-frontend && npx playwright test tests/visual/hearth-ga.spec.ts
cd rora-frontend && npx playwright test tests/visual/open-hours-cadence.spec.ts
```

Known deferrals for audit:

- reminder delivery deferred
- recurring scheduler deployment unknown
- Verse Resources deferred

## Required Next Major Phase

Verse Resources Strategy / Build Plan.

Do not begin Verse Resources from this Phase 6 implementation.

## Final Recommendation

Accept Phase 6 as **GREEN**. Open Hours is GA on the existing Prompt Engine + Cadence spine, Hearth remains GA, Hybrid Club has two certified sibling recipes, live/browser proofs passed, all required contracts passed, identity invariant remains clean, and support state is honest about the intentionally deferred reminder/scheduler operations.
