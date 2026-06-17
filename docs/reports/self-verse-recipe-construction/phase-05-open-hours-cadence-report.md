# Phase 5 — Open Hours Cadence

**Phase:** 5 — Open Hours Cadence (Hybrid Club recipe construction track)
**Corresponds to:** blueprint §10 **Phase 4 — Cadence / Scheduler** (do **not** use Phase 8E naming)
**Recipe affected:** `hybrid_club.open_hours` (Hearth untouched except regression reads)
**Shared primitive introduced:** Cadence / Scheduler (built on the Phase 2 Prompt Engine spine)
**Agent:** Claude Code / Claude Opus
**Date:** 2026-06-16

---

## 1. Verdict

**GREEN.**

Open Hours now has a real heartbeat. The Cadence / Scheduler primitive exists as a live-data layer on top of the Prompt Engine: an Open Hours verse seeds a real `verse_cadences` row at creation and opens a live first ritual immediately (alive at population 1), the countdown derives from the live prompt's `closes_at`, members respond through the existing Prompt Engine, the callable scheduler spawns the next ritual and closes the prior one idempotently, the This-Week read model is accurate, owner controls (pause/resume/skip/force-open/create) are enforced server-side, and **no Hearth prompt is ever touched**. The additive migration was applied to production (operator-authorized, idempotent, reversible) and verified by introspection. The new contract is `176/176`; the controlled multi-member live proof is `31/31`; the mocked browser proof passed with desktop + mobile screenshots; every earlier Hybrid Club + self-verse contract remains green; and the identity invariant is `ok=true, mismatch=0`.

Two honest scope notes (YELLOW-adjacent, by design, not blockers): the scheduler is a **callable runner, not a deployed recurring production job**, and reminders are **event/audit payloads only, not delivered notifications**. Both are documented and surfaced honestly in `supportState`. Archive/streaks/broadcast-sampling are **deferred to Phase 6** as the brief requires.

---

## 2. Executive Summary

Implemented the **Cadence / Scheduler** primitive that turns a Prompt into a recurring Ritual — the blueprint's central truth, *"A Ritual is a Prompt with a Cadence."* The work added an additive SQL migration (`verse_cadences` + `verse_cadence_runs` run-log + the deferred `verse_prompts.cadence_id` FK), a pure policy module (recurrence + robust Intl timezone math, validation, permissions, countdown, This-Week, support/analytics, moderation target, manifest-seed extraction), a DB model (graceful missing-table; cadence-linked-prompt queries that filter `cadence_id IS NOT NULL` so Hearth is never touched), an orchestration service (the full operation surface + ritual lifecycle state machine + lazy self-heal), an HTTP controller + verse-scoped sub-router wired into `verseController`, a live-seed-at-creation hook in the verse-create path, a callable scheduler runner script, a `cadence` moderation target, the Open Hours frontend (live ritual + ticking countdown + This-Week strip + owner cadence controls, reusing the Prompt Engine for responses), the twilight/indigo Open Hours CSS, the Phase 5 contract, a controlled live-data proof, and a mocked browser smoke. Every read and write requires `verseId`; nothing is keyed by `templateKey`/`aesthetic_club`.

---

## 3. Scope

**In scope (done):** `verse_cadences` schema/migration + optional run-log; cadence policy/model/service/controller/routes; cadence seed-at-creation for Open Hours; first ritual spawn at t=0; live ritual read model + countdown; This-Week read model; owner cadence controls (create/edit/pause/resume/skip/force-open); close-due-rituals; spawn-next-on-cadence; idempotency guards (run-log unique key); timezone handling; reminder/inbox event payload (delivery deferred); cadence analytics/events; cadence support state; Open Hours Today minimal live UI; This-Week strip; Phase 5 contract; live proof; mocked browser smoke; report.

**Out of scope (deferred — Phase 6):** Open Hours Archive GA surface; Streak recipe state; response-featuring polish; broadcast-mode response sampling; full Host scheduling-surface polish; full Open Hours GA responsive/browser suite; reminder preference UI; Verse Resources; a generalized scheduler for all recipes; deployed recurring production scheduler.

---

## 4. Phase Numbering Note

This is **Phase 5 — Open Hours Cadence** in the construction track. It corresponds to **blueprint §10 Phase 4 — Cadence / Scheduler**. It is **not** "Phase 8E". The Phase 1 report keeps its old `phase-08a-…` filename (not renamed to avoid churn) and is treated as Phase 1. Source comments that still reference `8E` for cadence refer to this Phase 5.

---

## 5. Blueprint / Design-Spec Context Ingested

- `docs/blueprint.md` — **read in full** (esp. §3 Channel-Hub lesson, §5.2.4 Cadence data model + runtime, §8.3 ritual lifecycle state machine, §9 manifest/compiler contract, §10 phase map, §12 acceptance, §14 non-negotiables).
- `docs/designSpecs.html` — present (authoritative UI source); Open Hours direction (twilight/indigo, time/ritual-driven, one-room, not Hearth's warm lounge, not Channel Hub) drives the surface.
- `docs/parkingLot.md` — the Phase 5 brief, read in full.
- Phase 1–4 reports (`phase-08a-…`, `phase-02-prompt-engine`, `phase-03-hearth-core`, `phase-04-hearth-ga`) + README — read; preserved every prior fact (Prompt Engine GREEN, Hearth Core/GA GREEN, instance-native scoping, no manifest-baked render fallback).

---

## 6. Files Inspected

Backend: `promptEngine/{policy,model,service,controller,routes}`; `ambientRoomState/ambientRoomStateService.js` (seed-at-creation pattern); `hearthGA/{hearthGAService,hearthGAPolicy}.js` (support/analytics builders); `hearthCore/{controller,routes}.js`; `verseService.js` (create path + seed hooks); `verseModel.js` (`insertVerseInstance`); `verseController.js` (route mounts); `services/{verseModerationService,recipeInstanceService}.js`; `controlPlane/ownerAuditService.js`; `roraArch/services/eventInstanceContext.js`; `templateCompiler/{compiler,diversityCatalog,index}.cjs`; `shared/db.js`; `scripts/sql/2026-06-15_verse_prompt_engine.sql` + `2026-06-16_hearth_ga_pins_drops.sql`. Frontend: `blocks/features/{hybridClubLoungeBlock,usePromptEngine,useHearthCore}`, `blocks/blockPayload.js`, `verse-hybrid-club.css`. Tests: `hybridClubHearthGAContract.mjs`, `promptEngineLiveProof.mjs`, `tests/visual/hearth-ga.spec.ts`. Live DB schema introspected read-only before any write.

---

## 7. Files Changed

**Backend — new**
- `backend-logic/scripts/sql/2026-06-16_open_hours_cadence.sql` — migration (`verse_cadences` + `verse_cadence_runs` + the deferred `verse_prompts.cadence_id` FK; idempotent; rollback documented).
- `backend-logic/verseArch/openHoursCadence/cadencePolicy.js` — PURE: recurrence + Intl timezone math, validation, permissions, countdown, This-Week, moderation target, events/reminder payloads, analytics, support state, manifest-seed extractor.
- `backend-logic/verseArch/openHoursCadence/cadenceModel.js` — DB layer (graceful missing-table; cadence-linked ritual-prompt queries filter `cadence_id IS NOT NULL`).
- `backend-logic/verseArch/openHoursCadence/cadenceService.js` — orchestration (full operation surface + lifecycle state machine + lazy self-heal + seed-at-creation).
- `backend-logic/verseArch/openHoursCadence/cadenceController.js` — HTTP handlers.
- `backend-logic/verseArch/openHoursCadence/cadenceRoutes.js` — verse-scoped sub-router.
- `scripts/jobs/runCadenceScheduler.mjs` — callable scheduler runner (documents the deployment-hook gap).

**Backend — edited**
- `backend-logic/verseArch/verseController.js` — mounted `cadenceRoutes`.
- `backend-logic/verseArch/verseService.js` — import + call `seedCadencesForNewVerse` in `createVerseInstance` (after the Hearth Core seed; best-effort).
- `backend-logic/verseArch/templateCompiler/compiler.cjs` — lounge block now emits `behavior.cadence`/`phase:'5'`/`openHoursEndpoint` + `data.cadenceSeed`/`suggestedRituals`/`cadenceTemplates` (config + owner suggestions; never a live row).
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — Open Hours setup-checklist phase tags `8E`/`8B`/`8A` → `5`.
- `backend-logic/verseArch/services/verseModerationService.js` — added `cadence` moderation target (host ritual-template text; additive; existing branches untouched).

**Frontend — new/edited**
- `rora-frontend/src/blocks/features/useOpenHoursCadence.js` — **new** data hook (live `/open-hours/today` fetch + owner mutations).
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx` — Open Hours branch now renders the live `OpenHoursToday` surface (ticking `RitualCountdown`, `ThisWeekStrip`, `OwnerCadenceControls`, `CadenceCreateForm`), reusing `PromptCard` for the ritual's response composer/stream; old cadence placeholder removed.
- `rora-frontend/src/verse-hybrid-club.css` — Phase 5 twilight/indigo Open Hours styles (countdown chip, week strip, cadence controls), scoped to `[data-recipe="open_hours"]`, reduced-motion safe.

**Tests / docs**
- `scripts/audits/hybridClubOpenHoursCadenceContract.mjs` — **new** Phase 5 contract (176 assertions, Cases 1–14).
- `scripts/probes/openHoursCadenceLiveProof.mjs` — **new** controlled live-data proof (31 checks).
- `rora-frontend/tests/visual/open-hours-cadence.spec.ts` — **new** mocked browser smoke (desktop + mobile).
- `scripts/audits/hybridClub{HearthGA,HearthCore,Scaffolding}Contract.mjs` — updated the Phase-4-era assertions to the Phase-5 reality (phase `4`→`5`; Open Hours cadence now live, not a placeholder), preserving intent (no manifest-baked live row; Hearth untouched).
- This report + README row.

---

## 8. Data Safety Mode

Mixed: read-only schema introspection first, then an **operator-authorized controlled production migration** (the user explicitly chose "Apply it now in this session"), plus controlled tagged proof writes. The migration is idempotent (`CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` / guarded `DO $$` FK blocks), additive (2 brand-new tables + 1 additive FK; no existing table altered; no backfill), and reversible (drop the FK + 2 tables — see the SQL header). Applied via the `pg` client over `DATABASE_URL` inside a transaction (committed after success), followed by `NOTIFY pgrst, 'reload schema'`. No destructive cleanup; no existing data mutated; `aesthetic_club` not renamed/reclassified; **no** archive/streak/resources tables; the scheduler is callable, not a background daemon. All proof writes are operator-owned (users 28 + 50) and tagged `[phase5-open-hours-cadence]`.

---

## 9. Phase 4 Regression Addendum

The brief's preflight (§3) asked whether the Phase 4 report omitted broad regression checks. **All were run before any Phase 5 code change and passed**: `telemetrySupportTruthContract`, `channelHubInviteJoinClosureContract`, `builderCatalogContract` (516/516), `builderCatalogCompilerConsistency` (99/99), `builderCompilePreviewContract` (56/56), plus all four prior Hybrid Club contracts and the identity invariant (`ok=true, mismatch=0, 43 memberships`). Conclusion: a **report omission, not a real missed check** — the suite was green at the Phase 4 → Phase 5 boundary.

---

## 10. Schema / Migration Proof

Applied + verified live (`information_schema` / `pg_constraint` / `pg_indexes`):

- **verse_cadences** — 23 columns: `id uuid pk`, `verse_id bigint NOT NULL`, `recipe_instance_id uuid` (FK → `verse_recipe_instances` ON DELETE SET NULL), `name`, `status` (CHECK active/paused/archived), `timezone`, `recurrence_kind` (CHECK daily/weekly/custom), `recurrence_rule jsonb` (reserved), `days_of_week jsonb`, `open_time`, `duration_minutes` (CHECK >0 and ≤10080), `prompt_template_text`, `response_shape` (CHECK one_tap/word/short_text), `response_options jsonb`, `starts_at/ends_at/next_run_at/last_run_at/paused_at/skipped_until`, `created_by bigint`, `created_at/updated_at`. Indexes: `(verse_id,status)`, `(verse_id,next_run_at)`, `(recipe_instance_id,status)`, partial `(next_run_at) WHERE status='active'`.
- **verse_cadence_runs** — 9 columns; FK `cadence_id` ON DELETE CASCADE; `scheduled_for`, `prompt_id`, `status` (CHECK spawned/skipped/closed/error), `completed_at`, `error`; **`UNIQUE(cadence_id, scheduled_for)`** (the idempotency backstop); indexes `(verse_id)`, `(cadence_id, scheduled_for DESC)`.
- **verse_prompts.cadence_id FK** — the Phase 2 deferred FK was **added now**: `verse_prompts_cadence_fk → verse_cadences(id) ON DELETE SET NULL` (preserves closed ritual prompts when a cadence is deleted).

Repo had no `migrations/` folder; the established workflow (a documented SQL artifact under `backend-logic/scripts/sql/`) was followed and recorded with exact apply + rollback steps. Contract Case 1 (≈45 assertions) proves the artifact shape; the live apply proves it exists.

---

## 11. Cadence Service Proof

Contract Case 2 asserts the service exposes the full operation surface: `getCadencesForVerse`, `getActiveCadenceForVerse`, `createCadence`, `updateCadence`, `pauseCadence`, `resumeCadence`, `skipNextCadence`, `forceOpenCadence`, `runDueCadences`, `runCadenceOnce`, `closeDueRitualPrompts`, `getLiveRitualForVerse`, `getThisWeekSchedule`, `getOpenHoursTodayState`, `seedCadencesForNewVerse`, `getCadenceSupportState`, `getCadenceAnalytics`. A runtime import smoke confirmed every export resolves and the whole chain (routes→controller→service→model/policy/eventContext/recipeInstance/ownerAudit) loads.

## 12. Cadence Validation Proof

Contract Case 4 + live: daily valid; weekly valid (days normalized/sorted); `durationHours → minutes`; invalid recurrence → `INVALID_RECURRENCE`; invalid timezone → `INVALID_TIMEZONE`; invalid open_time → `INVALID_OPEN_TIME`; out-of-range duration → `INVALID_DURATION` (both too-long and too-short); weekly with no days → `INVALID_DAYS`; missing template → `MISSING_PROMPT_TEMPLATE`; unsupported shape → `UNSUPPORTED_SHAPE`; one_tap with no options → `OPTIONS_REQUIRED`; over-long prompt → `PROMPT_TOO_LONG`. Timezone math uses a robust Intl offset technique (no manual offset literals): live proof confirmed NY 18:00 after 10:00Z resolves to 22:00Z (EDT).

## 13. Cadence Seed Proof

Live (verse **162**): `seedCadencesForNewVerse` wrote exactly **one** active cadence (`0922e2c8-…`) — `daily`, keyed by `verse_id=162` + `recipe_instance_id`, `next_run_at` populated — and opened the **first ritual immediately** (a real `verse_prompts` row, `cadence_id` set, `status=live`, `opens_at/closes_at` populated). Hearth seeds **no** cadence (`resolveSeedCadences` returns `[]` for a Hearth payload — Contract Case 6 + live). The seed resolves from `manifest.recipe.primitiveBindings.cadence.seed`; it is INPUT to the live write only, never a render row.

## 14. Scheduler / Runner Proof

- **Lifecycle service implemented:** `runDueCadences`, `runCadenceOnce`, `closeDueRitualPrompts`, `seedCadencesForNewVerse`, `forceOpenCadence` — all proven live.
- **Callable runner implemented:** `scripts/jobs/runCadenceScheduler.mjs` (`--dry-run`, `--verse`). Dry-run against production returned `ok:true` and closed 2 expired rituals (close is always-on maintenance; dry-run only suppresses spawning).
- **Deployed recurring scheduler: NOT active.** This repo has no background-job harness; Phase 5 ships a callable runner + documents the deployment hook (a cron/interval invoking the runner). The Open Hours lounge read **self-heals lazily** (`closeDueRitualPrompts` + `runDueCadences` on each visit) so a room stays alive at population 1 even before the cron is wired. `supportState.scheduler.deployed = "unknown"` — never falsely reported as active.

## 15. Ritual Open Proof

Live: the seed opened ritual #1 (`status=live`, `opens_at=now`, `closes_at=now+4h`, `cadence_id` set). A `runCadenceOnce({scheduledFor})` spawned the next ritual; `runDueCadences` (with `next_run_at` advanced into the past) spawned the next due ritual; `forceOpenCadence` (owner) spawned a ritual on demand. After every open there is **exactly one** live ritual for the verse.

## 16. Ritual Close Proof

Live: setting a live ritual's `closes_at` to the past and calling `closeDueRitualPrompts` marked it `closed` (responses preserved, never deleted); `getLiveRitualPrompt` then returned `null`. A new ritual opening **closes the prior live ritual first** (one-live-ritual rule). Verified the previous ritual's status flips to `closed` after the next open.

## 17. Idempotency Proof

Live: two `runCadenceOnce` calls for the **same** `scheduledFor` produced one prompt; the second returned `duplicated:true` and spawned **no** new row. Backed by `verse_cadence_runs UNIQUE(cadence_id, scheduled_for)` (the model treats Postgres `23505` as the no-op backstop). After all spawns, `listLiveRitualPrompts` length stayed `1`.

## 18. Countdown Proof

Live + Contract Case 8: the countdown derives **only** from the live prompt's `closes_at` — open + positive for an active ritual, `open:false`/`remainingMs:0` for closed/expired, honest "no ritual open" when nothing is live. The frontend `RitualCountdown` ticks client-side from `new Date(closesAt).getTime()` (never from manifest `durationHours`). No fake countdown.

## 19. This Week Read Model Proof

Live + Contract Case 9: daily cadence → 7 scheduled entries; weekly → only configured days; statuses `live`/`upcoming`/`closed`/`skipped`/`paused`; a real spawned prompt marks its day `live` and attaches its `promptId` (and prefers the live ritual when a day has more than one); no fabricated prompt rows; timezone reflected. (A real bug was caught here and fixed: when a day had multiple rituals the strip preferred the newest-by-`opens_at`; it now prefers the **live** one.)

## 20. Owner Controls Proof

Live: owner pause → `status=paused`, `next_run_at` cleared; resume → `status=active`, `next_run_at` recomputed; skip advances `next_run_at` past the current occurrence + records `skipped_until`; force-open spawns now. Contract Case 5 + 7 prove the gates and the lifecycle. The frontend exposes `OwnerCadenceControls` (Start now / Pause-Resume / Skip next) + `CadenceCreateForm` (when no cadence exists).

## 21. Reminder / Inbox Hook Proof or Deferral

**Payload/event implemented; user-facing delivery DEFERRED.** On every ritual open the service builds the `ritual_opening` payload (verseId/slug/recipeKey=open_hours/recipeInstanceId/cadenceId/promptId/opensAt/closesAt/navTarget) and records it as a **controlled owner-audit event** (`cadence.ritual_reminder_emitted`) — no real notifications are sent, no users are spammed (controlled users only). `supportState.reminders.state = "deferred"`. Contract Case 10 proves the payload shape + the deferral labelling.

## 22. Support-State Proof

Live + Contract Case 12: `supportState.cadence` (active/degraded/unavailable), `supportState.scheduler` (`state:"callable"`, `deployed:"unknown"` — never falsely "active"), `supportState.reminders` (`"deferred"`), `supportState.schedule` (known/unknown + nextRitualAt), `supportState.prompt`. All honest.

## 23. Analytics / Event Hook Proof

Live + Contract Case 12: `getCadenceAnalytics` → `{activeCadenceCount, cadenceCount, liveRitualCount, closedRitualCount, nextRitualAt, ritualResponseCount, ritualResponderCount, dueCadenceCount}`. Events (`cadence_created/updated/paused/resumed/skipped/force_opened`, `ritual_opened/closed`, `ritual_reminder_emitted`) are recorded through the **instance-native owner-audit sink** with the canonical event instance context (verseId/slug/recipeKey/recipeInstanceId/cadenceId/promptId/actor/navTarget). No predefined-only keys; **no `aesthetic_club` identity**.

## 24. Frontend Open Hours Proof

Contract Case 11 + browser proof: `OpenHoursToday` renders the live ritual via `PromptCard` (response composer/stream = Prompt Engine), a ticking `RitualCountdown`, a `ThisWeekStrip` reading the schedule model, and owner cadence controls; `useOpenHoursCadence` fetches `/open-hours/today` by verseId (never manifest). No Channel Hub rails, no free-chat stream, no Hearth-only Pinned Drop/Soft Composer as Open Hours core. Twilight/indigo CSS scoped to `[data-recipe="open_hours"]`. Full frontend production build **PASS** (2043 modules).

## 25. Live Proof

`scripts/probes/openHoursCadenceLiveProof.mjs` — controlled, marker `[phase5-open-hours-cadence]`, owner 28 / member 50, **fresh Open Hours verse 162**. **31/31 PASS**: recipe instance → cadence seeded → first live ritual (cadence_id set, opens/closes populated) → countdown from closes_at → member responds via Prompt Engine → non-member rejected (403) → scheduler spawn → idempotent repeat → one-live-ritual → close due → re-open next → previous not live → This-Week statuses → owner pause/resume → member cannot manage (403×3) → force-open → support honest → analytics → cadence moderation target → Open Hours Today read → **Hearth verse 159 untouched** (same live prompt id, `cadence_id` still null, zero cadences) → route safe (`/verse/hcp5-…/feed`, never `/verse/aesthetic_club`).

## 26. Optional Browser Proof

`rora-frontend/tests/visual/open-hours-cadence.spec.ts` — **PASS (1/1)**, real app shell + real `hybridClubLounge` block, **mocked** `/open-hours/today` + `/prompts/lounge` reads (the live DB path is proven separately by the live proof). Asserts the Live Ritual block, the live countdown chip, the Prompt-Engine composer, the This-Week strip (with a live day), the owner cadence controls, the absence of Channel Hub rails, and a non-collapsed mobile stack. Screenshots: `phase-05-open-hours-cadence-desktop.png` + `…-mobile.png`. **Mocked reads, stated explicitly.**

## 27. Hearth Non-Regression Proof

Live: Hearth proof verse **159**'s live prompt is unchanged (same id `dbc83615-…`, `cadence_id` still null, status preserved) before/after the full cadence lifecycle; verse 159 has **zero** `verse_cadences` rows. By construction every ritual-prompt query filters `cadence_id IS NOT NULL`, so Hearth's always-on prompt is structurally out of reach. `hybridClubHearthCoreContract` (158) + `hybridClubHearthGAContract` (125) + `hybridClubPromptEngineContract` (137) all green.

## 28. Open Hours No-Archive/Streak Proof

Contract Case 13: no archive surface, no streak state, no broadcast sampling, no Verse Resources, no generalized scheduler — a source scan of policy+model+service+controller+routes finds none of `ritual_archive`/`streak`/`broadcastSampl`/`verse_resources`, and the SQL creates no archive/streak/resources tables. Cadence is Open-Hours-scoped (`isOpenHoursPayload` gate).

## 29. Route Safety Proof

Live (verse 162): canonical ref → `/verse/hcp5-mqgar162/feed`, `safe=true`, `recipeKey=open_hours`, never `/verse/aesthetic_club`.

## 30. Existing Contract Recheck

| Check | Result |
|---|---|
| `hybridClubOpenHoursCadenceContract.mjs` (new) | **176/176 PASS** |
| `hybridClubHearthGAContract.mjs` (updated for P5) | **125/125 PASS** |
| `hybridClubHearthCoreContract.mjs` (updated for P5) | **158/158 PASS** |
| `hybridClubPromptEngineContract.mjs` | **137/137 PASS** |
| `hybridClubScaffoldingContract.mjs` (updated for P5) | **121/121 PASS** |
| `selfVerseInstanceRefContract` / `mainInstanceNativeContract` / `eventInstanceNativeContract` / `lookIntoInstanceNativeContract` | PASS |
| `telemetrySupportTruthContract` / `channelHubReferenceCertification` / `channelHubInviteJoinClosureContract` | PASS |
| `builderCatalogContract` / `…CompilerConsistency` / `…CompilePreviewContract` | **516/516 · 99/99 · 56/56** |

## 31. Identity Invariant Recheck

`npm --prefix backend-logic run audit:selfverse:identity` → **`ok=true, mismatchCount=0`**, `checkedActiveMemberships=47` (43 pre + the 4 controlled proof memberships on verses 161/162, each correctly linked to a same-verse subaccount).

## 32. Commands Run

```
# read-only schema introspection (pre-write)
# migration apply + verify (pg over DATABASE_URL, transactional) → APPLIED OK
node scripts/audits/hybridClubOpenHoursCadenceContract.mjs              # 176/176
node scripts/audits/hybridClubHearthGAContract.mjs                      # 125/125
node scripts/audits/hybridClubHearthCoreContract.mjs                    # 158/158
node scripts/audits/hybridClubPromptEngineContract.mjs                  # 137/137
node scripts/audits/hybridClubScaffoldingContract.mjs                   # 121/121
node scripts/audits/{selfVerseInstanceRef,mainInstanceNative,eventInstanceNative,lookIntoInstanceNative,telemetrySupportTruth,channelHubReferenceCertification,channelHubInviteJoinClosure}Contract.mjs   # PASS
node backend-logic/tests/{builderCatalogContract,builderCatalogCompilerConsistency,builderCompilePreviewContract}.mjs   # 516 · 99 · 56
node scripts/probes/openHoursCadenceLiveProof.mjs                       # 31/31 LIVE_PROOF=PASS
node scripts/jobs/runCadenceScheduler.mjs --dry-run                     # ok:true (callable)
npx playwright test tests/visual/open-hours-cadence.spec.ts            # 1 passed (mocked reads)
npm --prefix rora-frontend run build                                   # PASS (2043 modules)
npm --prefix backend-logic run audit:selfverse:identity                # ok=true, mismatch 0, 47
```

## 33. Tests Added

- `scripts/audits/hybridClubOpenHoursCadenceContract.mjs` — 176 assertions across Cases 1–14 (schema, service surface, instance scoping, validation, permissions, seed, scheduler lifecycle, countdown, This-Week, reminder, frontend, support/analytics, no-GA guard, wiring). Pure (policy + compiled manifests + source/SQL scans; no live DB).
- `scripts/probes/openHoursCadenceLiveProof.mjs` — controlled live-data proof (31 checks).
- `rora-frontend/tests/visual/open-hours-cadence.spec.ts` — mocked browser smoke (desktop + mobile screenshots).

## 34. Created Test Rows / Cleanup Notes

Marker `[phase5-open-hours-cadence]`, operator-owned (users 28 + 50). Retained as durable proof (Phase 2/7B precedent); identity invariant stays clean. Canonical GREEN proof = **verse 162**; verse 161 is a prior run (also retained).

- `verses.verse_id = 162` (slug `hcp5-mqgar162`, owner 28, Open Hours) — recipe instance `38a9dcea-…`, subaccounts `235/236`, memberships `373/374`, cadence `0922e2c8-…`, 4 ritual prompts, 4 cadence-run rows, 1 member response.
- `verses.verse_id = 161` (slug `hcp5-mqgaprcj`) — recipe instance `d527ed32-…`, subaccounts `233/234`, memberships `371/372`, cadence `5e23f200-…`, 4 ritual prompts, 4 runs.
- plus `cadence.*` owner-audit event rows for both verses.

Cleanup (if a clean slate is wanted; cascade order, per verse):
```sql
DELETE FROM verse_prompt_response_reactions WHERE verse_id IN (161,162);
DELETE FROM verse_prompt_responses          WHERE verse_id IN (161,162);
DELETE FROM verse_cadence_runs              WHERE verse_id IN (161,162);
DELETE FROM verse_prompts                    WHERE verse_id IN (161,162);
DELETE FROM verse_cadences                   WHERE verse_id IN (161,162);
DELETE FROM verse_memberships                WHERE id IN (371,372,373,374);
DELETE FROM verse_sub_accounts               WHERE id IN (233,234,235,236);
DELETE FROM verse_recipe_instances           WHERE verse_id IN (161,162);
DELETE FROM verses                           WHERE verse_id IN (161,162);
```

## 35. Known Deferrals (confirmed NOT implemented)

Open Hours **Archive** GA surface (Phase 6); **Streak** recipe state (Phase 6); **feature-a-response** polish (Phase 6); **broadcast-mode response sampling** (Phase 6); full Open Hours **Host scheduling polish** (Phase 6); full Open Hours **GA browser gate** (Phase 6); **Verse Resources** (after both recipes); **deployed recurring production scheduler** (operational wiring); **user-facing reminder delivery** (Phase 6 — payload/event exists now).

## 36. Failures Found

- **This-Week multi-ritual-per-day bug (fixed):** when a day had more than one ritual, the strip indexed by newest-`opens_at` and could surface a stale *closed* ritual over the *live* one. Caught by the live proof (check 15); fixed in `buildThisWeekSchedule` to prefer the live prompt per day. Re-ran → green.
- **Live-proof verse-name validation (fixed):** the `[ ]` marker brackets in the verse *name* fail Open Hours compile validation (`valid:false → null payload`). Moved the marker to the slug + response text; the name stays clean.
- **Three Phase-4-era contract assertions regressed (updated, not masked):** the compiler `phase '4'→'5'` bump + the new cadence behavior tripped `hybridClubHearthGA/HearthCore/Scaffolding`. Updated those assertions to the Phase-5 reality while preserving intent (no manifest-baked live row; Hearth untouched) — exactly the "contract-green hides a behavior change" check working as intended.

## 37. Risks Remaining

- **No deployed cron yet.** Recurring automation depends on the lazy self-heal (lounge read) until an operator wires `runCadenceScheduler.mjs` to a scheduler. A room that is never visited and has no cron will not advance — documented; `supportState.scheduler.deployed = "unknown"`.
- **Browser proof uses mocked reads.** The live DB path is proven by the live proof, but a live multi-member Open Hours browser pass remains the one verification outside automated coverage (consistent with the standing verification-gap note).
- **One-live-ritual-per-verse** is enforced in the service (open = close prior), not by a DB partial-unique, to avoid insert-time surprises — documented; the run-log unique key prevents duplicate spawns per tick.

## 38. Required Next Phase

**Phase 6 — Open Hours GA + Hybrid Club Certification** (Archive surface, Streak recipe state, feature-a-response, broadcast-mode sampling, full Open Hours UI hardening + live browser gate, reminder delivery, deployed scheduler wiring, and family-level Hybrid Club certification). The Cadence substrate is ready and proven live; Phase 6 builds on it without revisiting cadence CRUD.

## 39. Final Recommendation

Accept Phase 5 as **GREEN**. Open Hours has a real heartbeat — a real cadence row, a real callable runner, a real live ritual, a real countdown, real responses through the Prompt Engine, a real close/open lifecycle, a real This-Week schedule, real owner controls, real honest support/analytics, real instance scoping — with no fake manifest rendering, no Channel Hub drift, and no Hearth regression. The scheduler is callable (not deployed) and reminders are payloads (not delivered), both stated honestly; archive/streaks remain Phase 6. Proceed to Phase 6.
