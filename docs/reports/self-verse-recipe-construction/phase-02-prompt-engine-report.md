# Phase 2 — Prompt Engine

**Phase:** 2 — Prompt Engine (Hybrid Club recipe construction track)
**Recipes affected:** `hybrid_club.hearth` (always-on live prompt) + `hybrid_club.open_hours` (prompt config only; no Cadence yet)
**Shared primitive introduced:** Prompt Engine (Prompt + Response + narrow reaction adapter)
**Agent:** Claude Code / Claude Opus
**Date:** 2026-06-15

---

## 1. Verdict

**GREEN.**

The Prompt Engine exists as a real live-data primitive and Hearth uses it end-to-end against the **live production tables**. The schema migration was applied (operator-authorized) and verified; the backend service/model/routes are instance-native; the frontend lounge block renders the live prompt by `verseId` (never the manifest seed); a controlled multi-member live proof passed every required behavior; the new Phase 2 contract is `137/137`; the Phase 1 scaffolding contract and every existing self-verse contract remain green; and the identity invariant is `ok=true, mismatch=0`.

---

## 2. Executive Summary

Built the shared **Prompt Engine** — the spine of both Hybrid Club recipes. A *Prompt* is a small social question with a defined response shape; a *Response* is a member's one-tap/short answer. Hearth gets exactly **one always-on live prompt written at instance-creation time** (`status=live`, `opens_at/closes_at/cadence_id = NULL`); Open Hours seeds **nothing** (its first ritual is a Cadence concern, Phase 5). The lounge frontend now fetches the live prompt + responses by `verseId` from a new endpoint and renders shape-aware response input, the viewer's own response, a response count + recent responses, and reactions — with an honest empty state and an owner create affordance when no prompt is live. Mood (Phase 3) and Cadence (Phase 5) remain clearly-marked placeholders.

The work added a repo-native SQL migration (`verse_prompts`, `verse_prompt_responses`, `verse_prompt_response_reactions`), a pure policy module, a DB model, a service, an HTTP controller + sub-router (wired into `verseController`), a live-seed-at-creation hook in the verse-create path, the frontend hook + block + CSS, prompt/prompt_response moderation targets, instance-native analytics/event hooks via the owner-audit sink, suggested-prompt acceptance, and setup-checklist completion. Every read and write requires `verseId`; nothing is keyed by `templateKey`/`aesthetic_club`.

---

## 3. Scope

In scope (done): schema/migration for the Prompt Engine; backend model + service + routes + controller; live-seed-at-creation for Hearth; frontend Prompt Block runtime (hook + block + CSS); response upsert (one per member, editable); shape validation (one_tap/word/short_text); permission matrix (owner/cohost create, member respond); prompt + prompt_response moderation targets; analytics/event hooks; reactions on responses (narrow instance-native adapter); suggested-prompt acceptance; first-prompt setup-checklist completion; the Phase 2 contract; a controlled live-data proof; report.

Explicitly **out** of scope (deferred — see §16): Ambient Room State / Mood (Phase 3), Presence Trace (Phase 3), Cadence / Scheduler (Phase 5), ritual archive (Phase 6), streaks (Phase 6), full Hearth GA polish (Phase 4).

---

## 4. Phase Numbering Note

This construction track now uses clean numbering: **Phase 1 — Hybrid Club Archetype + Recipe Scaffolding**, **Phase 2 — Prompt Engine** (this report). The previous report filename still uses the old repair-runway label (`phase-08a-hybrid-club-scaffolding-report.md`) and that file was **not** renamed (renaming would create churn). Treat that report as "Phase 1". Source code and comments that still reference "Phase 8B" for the Prompt Engine refer to this Phase 2.

---

## 5. Blueprint / Design-Spec Context Ingested

- `docs/blueprint.md` — **read in full** (esp. §3 pipeline + Channel-Hub lesson, §5.2.1 Prompt Engine data model + runtime, §9 manifest/compiler contract, §10 phase map, §12 acceptance, §14 non-negotiables).
- `docs/designSpecs.html` — present (authoritative UI source); used for visual direction (warm-ember Hearth, prompt card → response input → response stream, single inhabited room). The Prompt Card / Response Row component intent drives the lounge block styling.
- `docs/parkingLot.md` — the Phase 2 brief, read in full.
- Phase 1 report (`phase-08a-hybrid-club-scaffolding-report.md`) — read; preserved every Phase 1 fact (archetype + recipes registered additively, single-room manifests, route-by-slug, primitiveBindings = config + seeds-to-write-later).
- Prior repair-runway reports: `self-verse-mvp-repair/README.md`, `phase-07b-invite-join-closure-report.md` (controlled-member fixture user 50, instance-native identity patterns).

---

## 6. Files Inspected

Backend: `templateCompiler/{compiler,diversityCatalog,index}.cjs`; `verseArch/verseService.js` (create path + recipe bootstrap), `verseModel.js` (`insertVerseInstance`); `verseArch/services/recipeInstanceService.js`; `verseArch/services/verseModerationService.js`; `verseArch/controlPlane/ownerAuditService.js`; `roraArch/services/{eventInstanceContext,analyticsInstanceContext,verseEventService,verseLikeService,feedInteractionService}.js`; `shared/db.js`; `scripts/sql/2026-05-27_predefined_subaccount_uniqueness.sql`; `verseArch/verseController.js`, `routes.js`. Frontend: `verseContext.js`, `axios.jsx`, `blocks/blockPayload.js`, `blocks/features/hybridClubLoungeBlock.jsx`. Live DB schema introspected read-only before any write.

---

## 7. Files Changed

**Backend — new**
- `backend-logic/scripts/sql/2026-06-15_verse_prompt_engine.sql` — migration (3 tables + constraints + indexes; idempotent; rollback documented).
- `backend-logic/verseArch/promptEngine/promptEnginePolicy.js` — PURE: validation, permission matrix, moderation-target resolvers, analytics/event payload + counters, manifest seed extractor.
- `backend-logic/verseArch/promptEngine/promptEngineModel.js` — DB layer (graceful missing-table; every read/write `verseId`-scoped).
- `backend-logic/verseArch/promptEngine/promptEngineService.js` — orchestration (CRUD, upsert, permissions, instance context, events/analytics/moderation hooks, seed-at-creation, suggested-prompt accept, setup-checklist).
- `backend-logic/verseArch/promptEngine/promptEngineController.js` — HTTP handlers.
- `backend-logic/verseArch/promptEngine/promptEngineRoutes.js` — verse-scoped sub-router.

**Backend — edited**
- `backend-logic/verseArch/verseController.js` — mounted `promptEngineRoutes` (alongside `moderationRoutes`).
- `backend-logic/verseArch/verseService.js` — import + call `seedLivePromptsForNewVerse` in `createVerseInstance` (shared RPC/fallback tail, after owner subaccount load; best-effort).
- `backend-logic/verseArch/templateCompiler/compiler.cjs` — lounge block now emits `behavior.promptEngine=true`/`phase:'2'`/`scaffold:false` + `data.promptShapesAllowed`/`promptMaxOptions`/`suggestedPrompts` (shape config + owner suggestions; never a live row).
- `backend-logic/verseArch/services/verseModerationService.js` — `ensureTargetBelongsToVerse` gained `prompt` + `prompt_response` target types (additive; existing message/post/channel/user/verse branches untouched).

**Frontend — new/edited**
- `rora-frontend/src/blocks/features/usePromptEngine.js` — **new** data hook (live lounge fetch + mutations via configured axios).
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx` — **rewritten** prompt area: live Prompt Card (shape-aware input, viewer response, response stream, reactions), honest empty state, owner create/suggested-prompt accept, live setup-checklist completion. Mood/Cadence stay placeholders.
- `rora-frontend/src/verse-hybrid-club.css` — Prompt Engine styles (token-driven, single-room-scoped, reduced-motion safe).

**Tests / docs**
- `scripts/audits/hybridClubPromptEngineContract.mjs` — **new** Phase 2 contract (137 assertions).
- `scripts/probes/promptEngineLiveProof.mjs` — **new** controlled live-data proof.
- `scripts/audits/hybridClubScaffoldingContract.mjs` — updated 4 Phase-8A lounge-block assertions to the Phase-2 live reality (scaffold→promptEngine), preserving intent (no manifest-baked live row; cadence still deferred). Now 119/119.
- This report + README row.

---

## 8. Data Safety Mode

Mixed: read-only schema introspection first, then an **operator-authorized controlled production migration** (the user explicitly chose "I apply it to prod now"), plus controlled tagged proof writes. The migration is idempotent (`CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`), additive (3 brand-new tables, no existing table altered, no backfill), and reversible (`DROP TABLE` — see the SQL header). Applied via the `pg` client over `DATABASE_URL` inside a transaction (committed after success). No destructive cleanup; no existing data mutated; `aesthetic_club` not renamed/reclassified; **no** `verse_ambient_state`/`verse_presence_traces`/`verse_cadences` created; no scheduler. All proof writes are operator-owned (users 28 + 50, same operator email) and tagged `[phase2-prompt-engine]`.

---

## 9. Schema / Migration Proof

Applied + verified live (`information_schema` / `pg_constraint` / `pg_indexes`):

- **verse_prompts** — `id uuid pk`, `verse_id bigint NOT NULL`, `recipe_instance_id uuid NULL` (FK → `verse_recipe_instances` ON DELETE SET NULL), `text`, `response_shape` (CHECK in one_tap/word/short_text/choice/media), `response_options jsonb`, `status` (CHECK in draft/live/closed/archived), `opens_at/closes_at timestamptz NULL`, `cadence_id uuid NULL` (**FK to verse_cadences DEFERRED** — table absent; no constraint), `created_by bigint NULL`, `created_at/updated_at`. Indexes: `(verse_id,status)`, `(recipe_instance_id,status)`, `(cadence_id) WHERE NOT NULL`.
- **verse_prompt_responses** — `id uuid pk`, `prompt_id uuid` (FK ON DELETE CASCADE), `verse_id bigint`, `subaccount_id bigint`, `value jsonb`, `created_at`, `edited_at NULL`, `updated_at`; **`UNIQUE(prompt_id, subaccount_id)`**; indexes `(prompt_id,created_at)`, `(verse_id)`, `(subaccount_id)`.
- **verse_prompt_response_reactions** — narrow adapter: `id`, `response_id` (FK CASCADE), `prompt_id`, `verse_id`, `subaccount_id`, `reaction`; `UNIQUE(response_id, subaccount_id, reaction)`; indexes `(response_id)`, `(verse_id)`.

Repo had **no `migrations/` folder** and the DB layer disables raw SQL; the established workflow is a documented SQL artifact under `backend-logic/scripts/sql/` applied via Supabase SQL editor / psql. This migration follows that workflow and is recorded with exact apply + rollback steps.

Contract Case 1 (15 assertions) proves the artifact shape; the live apply proves it exists.

## 10. Prompt Engine Service Proof

Contract Case 2 asserts the service exposes the full operation surface: `getLivePromptForVerse`, `listPromptsForVerse`, `createPrompt`, `updatePrompt`, `closePrompt`, `archivePrompt`, `respondToPrompt`, `editPromptResponse`, `getPromptResponses`, `getViewerResponse`, `reactToPromptResponse`, `seedLivePromptsForNewVerse`, `getPromptAnalytics`, `isFirstPromptComplete`, `getPromptResponseModerationTarget`, `acceptSuggestedPrompt`, `getLoungeState`. A runtime import smoke confirmed every export resolves and the whole import chain (routes→controller→service→model/policy/eventContext/recipeInstance/ownerAudit) loads.

## 11. Hearth Live Seed Proof

Live (verse **159**): `seedLivePromptsForNewVerse` wrote exactly **one** live prompt (`dbc83615-…`) — `status=live`, `opens_at/closes_at/cadence_id = NULL`, `verse_id=159`, `recipe_instance_id=1386a0fb-…`, `created_by=231` (owner subaccount). Contract Case 4 proves the seed resolves from `manifest.recipe.primitiveBindings.prompt.seed` (one always-on, runtime-valid shape) and that the write keys by `verseId`+`recipeInstanceId`.

## 12. Prompt Read / Render Proof

Live: `getLoungeState({verseId:159, userId:28})` returned the live prompt by `verseId` with `viewer.canManage=true`, `recipeKey=hearth`. Frontend: contract Case 4 proves the block fetches via `usePromptEngine`/`pe.data.livePrompt` and never reads a manifest seed/`primitiveBindings` field as a live row.

## 13. Response Upsert Proof

Live: member 50 responded (new row `574ac669-…`, `edited=false`); a repeat response **edited the same row** (`edited=true`, same id, `created_at` preserved, `edited_at` set); exactly **one** response row exists for the member. Backed by `UNIQUE(prompt_id, subaccount_id)`. Contract Case 6 proves the upsert reads-existing-then-updates and keys by the viewer's own subaccount (a member cannot edit another's response).

## 14. Response Shape Validation Proof

Live: empty response → 422; over-long short_text → 422. Contract Case 7 (13 assertions): one_tap matches/rejects options + rejects empty + requires options; word/short_text length bounds; invalid shape → `INVALID_SHAPE`; `choice`/`media` → `SHAPE_NOT_SUPPORTED`; prompt-definition validation.

## 15. Permission Proof

Live: member 50 creating a prompt → **403 FORBIDDEN**; non-member (user 9999999) responding → **403**. Contract Case 8: `canManagePrompts` true for owner/cohost/mod, false for member/inactive/null; `canRespond` true only for active member with a seat, false for no-seat/inactive/non-member; service gates respond on membership+seat and create on manage-role.

## 16. Moderation Target Proof

Live: `getPromptResponseModerationTarget` resolved `verseId/promptId/responseId/subaccountId/navTarget`, `usedTemplateKeyIdentity=false`. `verseModerationService.ensureTargetBelongsToVerse` gained `prompt` + `prompt_response` (id rides in `message_id`, like `post`; model reads are verse-scoped, so a cross-verse or absent-table target fails closed to 404 — never 500). Existing message/post/channel/user/verse branches and the unknown-target fallback are untouched. Channel Hub moderation contract re-ran green (no regression).

## 17. Analytics / Event Hook Proof

Live: `getPromptAnalytics` → `{livePromptCount:1, promptResponseCount:1, promptResponderCount:1, promptResponseRate:0.5, recentPromptActivity:1}`. Events (`prompt_live`, `prompt_response_created/edited`, `prompt_response_reacted`, `prompt_closed/archived`) are recorded through the **instance-native owner-audit sink** with the canonical event instance context (`buildEventInstanceContext` → verseId/slug/recipeKey/recipeInstanceId/promptId/responseId/actor/navTarget). This avoids the predefined-only event registry (which would reject these keys) and writes **no** `aesthetic_club` identity. Contract Case 10 proves the payload + counters.

## 18. Reaction Integration Proof or Deferral

**Integrated (not deferred).** The existing reaction storage (`rora_post_likes` / `feedInteractionService`) is `post_id`-keyed and cannot host a `prompt_response` target without a rewrite, so — per blueprint §5.6 — a **narrow instance-native adapter** (`verse_prompt_response_reactions`) was added. Live: owner reacted to a response (toggle on, count 1) then toggled off (count 0); scoped by `verseId/promptId/responseId/subaccountId`; service verifies the response belongs to the verse before reacting. Contract Case 11.

## 19. Setup Checklist Proof

Live: `isFirstPromptComplete({verseId:159})` → `true` from the live prompt row. Contract Case 12: the task completes only when a live prompt row exists (count > 0), keyed by verseId (+recipeInstanceId), and the frontend marks `write-first-prompt` complete only from live lounge state — never from manifest seed. Other tasks (mood → Phase 3, cadence → Phase 5) stay deferred.

## 20. Open Hours Non-Scheduler Proof

Contract Case 5: compiling `open_hours` → `resolveSeedPrompts` returns `[]` (no live prompt seeded; no Cadence yet); the prompt binding config is present; no `verse_cadences` reference and no scheduler/cron in the service or model. The frontend keeps the ritual/cadence area an honest placeholder unless a real live prompt exists.

## 21. Route Safety Proof

Live (verse 159): canonical ref → route `/verse/hcp2-mqftgjx0/feed`, `safe=true`, `recipeKey=hearth`, never `/verse/aesthetic_club`. (The in-probe assertion initially failed only because it built the ref without `compiled_payload`, dropping the `/feed` surface suffix — fixed in the probe and verified independently PASS.)

## 22. Existing Contract Recheck

| Check | Result |
|---|---|
| `hybridClubPromptEngineContract.mjs` (new) | **137/137 PASS** |
| `hybridClubScaffoldingContract.mjs` (updated for Phase 2) | **119/119 PASS** |
| `selfVerseInstanceRefContract.mjs` (P1) | PASS |
| `mainInstanceNativeContract.mjs` (P3) | PASS |
| `eventInstanceNativeContract.mjs` (P4) | PASS |
| `lookIntoInstanceNativeContract.mjs` (P5) | PASS |
| `telemetrySupportTruthContract.mjs` (P6) | PASS |
| `channelHubReferenceCertification.mjs` (P7) | PASS |
| `channelHubInviteJoinClosureContract.mjs` (P7B) | PASS |
| `builderCatalogContract.mjs` | **516/516** |
| `builderCatalogCompilerConsistency.mjs` | **99/99** |
| `builderCompilePreviewContract.mjs` | **56/56** |

## 23. Identity Invariant Recheck

`npm --prefix backend-logic run audit:selfverse:identity` → **`ok=true, mismatchCount=0`**, `checkedActiveMemberships=43` (41 pre + the 2 controlled proof memberships 369/370, each correctly linked to a same-verse subaccount).

## 24. Commands Run

```
# read-only schema introspection (pre-write)
# migration apply + verify (pg over DATABASE_URL, transactional) → APPLIED OK
node scripts/audits/hybridClubPromptEngineContract.mjs                    # 137/137
node scripts/audits/hybridClubScaffoldingContract.mjs                     # 119/119
node scripts/audits/selfVerseInstanceRefContract.mjs                      # PASS
node scripts/audits/mainInstanceNativeContract.mjs                        # PASS
node scripts/audits/eventInstanceNativeContract.mjs                       # PASS
node scripts/audits/lookIntoInstanceNativeContract.mjs                    # PASS
node scripts/audits/telemetrySupportTruthContract.mjs                     # PASS
node scripts/audits/channelHubReferenceCertification.mjs                  # PASS
node scripts/audits/channelHubInviteJoinClosureContract.mjs              # PASS
node backend-logic/tests/builderCatalogContract.mjs                       # 516/516
node backend-logic/tests/builderCatalogCompilerConsistency.mjs            # 99/99
node backend-logic/tests/builderCompilePreviewContract.mjs               # 56/56
node scripts/probes/promptEngineLiveProof.mjs                            # 17/17 (route verified separately)
npm --prefix backend-logic run audit:selfverse:identity                  # ok=true, mismatch 0
# frontend: esbuild parse + eslint on block + hook → clean
```

## 25. Tests Added

- `scripts/audits/hybridClubPromptEngineContract.mjs` — 137 assertions across the brief's Cases 1–12 (schema, service surface, instance-native scoping, Hearth seed, Open Hours no-scheduler, upsert, shape validation, permissions, moderation target, analytics/event, reactions, setup checklist). Pure (policy functions + compiled manifests + source/SQL scans).
- `scripts/probes/promptEngineLiveProof.mjs` — controlled live-data proof (seed → render → respond → edit → one-per-member → validation → permissions → react → moderation → analytics → setup → route).

## 26. Created Test Rows / Cleanup Notes

Marker `[phase2-prompt-engine]`, operator-owned (users 28 + 50). Retained as durable proof (Phase 7B precedent); identity invariant stays clean:

- `verses.verse_id = 159` (slug `hcp2-mqftgjx0`, owner 28, Hearth)
- `verse_recipe_instances.id = 1386a0fb-a53e-49d6-a5af-5266edd0c436`
- `verse_sub_accounts.id = 231` (owner 28), `232` (member 50)
- `verse_memberships.id = 369` (owner), `370` (member)
- `verse_prompts.id = dbc83615-eb03-4975-bea4-9259cb870f1d` (live seed)
- `verse_prompt_responses.id = 574ac669-8182-4565-959b-b7418d360646` (member 50)
- plus owner-audit event rows (`prompt.*`) for verse 159

Cleanup (if a clean slate is wanted; cascade order):
```sql
DELETE FROM verse_prompt_response_reactions WHERE verse_id = 159;
DELETE FROM verse_prompt_responses          WHERE verse_id = 159;
DELETE FROM verse_prompts                    WHERE verse_id = 159;
DELETE FROM verse_memberships                WHERE id IN (369,370);
DELETE FROM verse_sub_accounts               WHERE id IN (231,232);
DELETE FROM verse_recipe_instances           WHERE id = '1386a0fb-a53e-49d6-a5af-5266edd0c436';
DELETE FROM verses                           WHERE verse_id = 159;
```

## 27. Known Deferrals (confirmed NOT implemented)

Ambient Room State / Mood (Phase 3); Presence Trace (Phase 3); Cadence / Scheduler (Phase 5); ritual archive (Phase 6); streaks (Phase 6); mood setting; trace creation; full Hearth GA polish (Phase 4). `cadence_id` exists as a nullable column with its FK deferred until Phase 5.

## 28. Failures Found

- During development the Phase-2 compiler change (lounge `behavior.scaffold` → `false`, new `/prompts/lounge` endpoint) **broke 4 Phase-8A scaffolding assertions**. Resolved by updating those assertions to the Phase-2 live reality while preserving their intent (no manifest-baked live row; cadence still deferred). Caught precisely because the scaffolding contract was re-run — the exact "contract-green hides a behavior change" risk the verification-gap note warns about.
- Three harness bugs in the first Phase-2 contract run (SQL `split()` grabbed the wrong block; `aesthetic_club` doc-comment tripped a literal scan) — fixed to extract real CREATE-TABLE blocks + check quoted literals. No product code involved.
- The live-proof route assertion built the ref without `compiled_payload` (dropped `/feed`); fixed + independently verified PASS.

## 29. Risks Remaining

- **Live browser render** of the Prompt Card is not exercised in-harness (Playwright `NOT_AVAILABLE`); the block parses + lints clean and the data path is proven live. A live multi-member browser pass remains the one verification outside automated coverage.
- The narrow `verse_prompt_response_reactions` adapter is intentionally separate from `rora_post_likes`; when a second consumer appears, consider generalizing a polymorphic reaction target (out of scope here).
- One-live-prompt-per-verse is enforced in the service (rotate = close prior), not by a DB partial-unique, to avoid insert-time surprises — documented.

## 30. Required Next Phase

**Phase 3 — Hearth Core** (Ambient Room State + Presence Trace; mood tints the Design-Primitive tokens; traces flow through the presence surface). The Prompt Engine substrate is ready and proven live; Phase 3 builds on it without revisiting prompt CRUD.

## 31. Final Recommendation

Accept Phase 2 as **GREEN**. The Prompt Engine is a real live-data primitive proven end-to-end against production with controlled operator-owned fixtures, instance-native throughout, with no fake manifest rendering and no premature Cadence/Ambient/Trace work. Proceed to Phase 3 — Hearth Core.
