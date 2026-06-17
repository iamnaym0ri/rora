# Phase 3 — Hearth Core

**Phase:** 3 — Hearth Core (Hybrid Club recipe construction track)
**Recipes affected:** `hybrid_club.hearth` (live mood + presence traces) — `hybrid_club.open_hours` gets structural ambient/theme support only (no Theme UI, no Cadence)
**Shared primitives introduced:** Ambient Room State (Mood) + Presence Trace
**Agent:** Claude Code / Claude Opus
**Date:** 2026-06-15

---

## 1. Verdict

**GREEN.**

Hearth Core is live. The migration (`verse_ambient_state` + `verse_presence_traces`) was applied to production (operator-authorized, transactional, idempotent, reversible) and verified by introspection. Ambient Room State and Presence Trace exist as real instance-native primitives: a Hearth verse has a live mood row that tints the room through a **bounded, contrast-guarded token resolver** (never raw CSS literals), the Mood Band + Trace Stream render live rows by `verseId`, a member can leave check-in/wave/note traces that fade by recency, traces are prunable + moderable, and the setup checklist `set-room-mood` task completes from the live ambient row. The new Phase 3 contract is **158/158**; the Phase 2 Prompt Engine contract remains **137/137** and the Phase 1 scaffolding contract was reconciled to **119/119**; every existing self-verse contract is green; the identity invariant is **`ok=true, mismatch=0`**; and a controlled multi-member live proof on verse 159 passed **19/19** with the Phase 2 prompt rows preserved.

---

## 2. Executive Summary

Built the two remaining Hearth primitives on top of the Phase 2 Prompt Engine spine, turning Hearth from "a single room with a live prompt" into "a living room that feels inhabited."

- **Ambient Room State (Mood).** A latest-wins `verse_ambient_state` row (`PRIMARY KEY (verse_id, kind)`). Hearth seeds `kind=mood` (label from the variant starter mood, "slow & golden") at instance creation. The host sets the mood; warmth (0..100) shifts the accent/surface temperature and a soft glow within a safe range through a **pure `resolveAmbientTokenOverrides`** resolver that emits only `--hc-ambient-*` CSS variables, clamps the accent mix, applies a WCAG-luminance **contrast guard**, and can never touch `navigationSkin` or recipe structure. Blocks consume the tokens via CSS variables — a mood change re-tints the whole room with no per-block code.
- **Presence Trace.** A `verse_presence_traces` table of lightweight, recency-faded marks (check_in / wave / note / reaction) scoped by `verseId` + `subaccountId`. Members leave traces; the read path enforces visibility + expiry (`status='visible' AND expires_at > now`); a callable non-destructive prune flips expired rows to `status='expired'`; the host can feature/hide; and each trace's note text is a moderation target. Presence is a polling/refetch read model (`supportState.presence = "polling"`), never faked realtime.

Both seed live rows at instance creation (mood + an owner "first-present" check-in so a fresh Hearth is never dead), both fire instance-native analytics/events through the owner-audit sink, and the lounge frontend fetches everything live from `/verses/:id/hearth/lounge` — **no manifest seed is ever rendered as a live row.** Cadence/Scheduler (Phase 5), archive/streaks (Phase 6), Pinned Drop / Soft Composer / full Host Steward (Phase 4) are explicitly not built.

---

## 3. Scope

In scope (done): schema/migration for `verse_ambient_state` + `verse_presence_traces`; ambient policy (validation + bounded token resolver + moderation target + analytics) / model / service; presence-trace policy (validation + recency + read-model shaping + moderation target + analytics) / model / service; a shared `hearthCore` HTTP boundary (controller + routes) with a combined lounge read; live-seed-at-creation (mood row + owner check-in); the `presence_trace` moderation target; instance-native analytics/event hooks; setup-checklist `set-room-mood` completion from the live row; the Mood Band + Presence/Trace frontend (live, token-driven) + the `useHearthCore` hook + CSS; the Phase 3 contract; a controlled live-data proof; this report.

Out of scope (deferred — see §16): Cadence / Scheduler (Phase 5); Open Hours Theme UI; ritual archive + streaks (Phase 6); Pinned Drop, Soft Composer, full Host Steward surface, Hearth GA polish (Phase 4); a generalized polymorphic pin/reaction target; a live-browser GA gate (Playwright `NOT_AVAILABLE`).

---

## 4. Phase Numbering Note

This is **Phase 3 — Hearth Core** in the construction track. It corresponds to **blueprint §10 Phase 2 — Ambient Room State + Presence Trace**. (Construction Phase 1 = blueprint Phase 0 scaffolding, whose report file keeps the old `phase-08a` name; construction Phase 2 = blueprint Phase 1 Prompt Engine.) This is **not** "Phase 8C". Older code/comments that still say `8C` for ambient or `8E` for cadence refer to this construction Phase 3 (ambient/trace) and Phase 5 (cadence) respectively; user-facing copy and the compiler placeholder tags were updated to `Phase 5` for cadence.

---

## 5. Blueprint / Design-Spec Context Ingested

- `docs/blueprint.md` — **read in full** (esp. §3 pipeline + Channel-Hub lesson, §5.2.2 Ambient Room State, §5.2.3 Presence Trace, §6.2 ambient→Design-Primitive token binding, §7 Hearth recipe, §10 phase map, §12 acceptance, §14 non-negotiables).
- `docs/designSpecs.html` — present (authoritative UI source); used for the warm-ember Mood Band direction (felt on entry, prominent-not-huge) and the soft, recency-faded, emotionally-quiet trace stream.
- `docs/parkingLot.md` — the Phase 3 brief, read in full.
- Phase 1 report (`phase-08a-hybrid-club-scaffolding-report.md`) and Phase 2 report (`phase-02-prompt-engine-report.md`) — read; every Phase 1 + Phase 2 fact preserved (archetype/recipes registered; single-room manifests; route-by-slug; `primitiveBindings.ambient`/`.trace` were config + seeds-to-write-later; Prompt Engine GREEN and untouched).
- Prior repair-runway reports (`self-verse-mvp-repair/README.md`, `phase-07b-invite-join-closure-report.md`) — controlled-member fixture (owner 28 / member 50), instance-native identity patterns.

---

## 6. Files Inspected

Backend: `promptEngine/{policy,model,service,controller,routes}.js` (the Phase 2 patterns mirrored); `verseService.js` (create path + the Phase 2 seed hook); `verseController.js` (route mount); `services/recipeInstanceService.js`; `services/verseModerationService.js`; `controlPlane/ownerAuditService.js`; `roraArch/services/eventInstanceContext.js`; `templateCompiler/compiler.cjs` (lounge feature emission) + `diversityCatalog.cjs` (hearth/open_hours `primitiveBindings.ambient/.trace`, `suggestedObjects.starterMoods/.traceIdeas`, `allowedDesignControls`); `shared/db.js`. Frontend: `blocks/blockPayload.js`, `blocks/features/{usePromptEngine.js,hybridClubLoungeBlock.jsx}`, `verse-hybrid-club.css`. Live DB schema introspected read-only before the write (tables confirmed absent → greenfield).

---

## 7. Files Changed

**Backend — new**
- `backend-logic/scripts/sql/2026-06-15_verse_ambient_trace.sql` — migration (2 tables + PK/checks/FK/indexes; idempotent; rollback documented).
- `backend-logic/verseArch/ambientRoomState/ambientRoomStatePolicy.js` — PURE: mood validation, the bounded contrast-guarded `resolveAmbientTokenOverrides` / `resolveAmbientTokens`, seed extractor, moderation target, analytics/event keys.
- `backend-logic/verseArch/ambientRoomState/ambientRoomStateModel.js` — DB layer (latest-wins upsert on `(verse_id, kind)`; graceful missing-table; every read/write `verseId`-scoped).
- `backend-logic/verseArch/ambientRoomState/ambientRoomStateService.js` — orchestration (set mood, resolve tokens, seed-at-creation, `isMoodSetComplete`, analytics, moderation target, events).
- `backend-logic/verseArch/presenceTrace/presenceTracePolicy.js` — PURE: trace validation, expiry math, recency filter, latest-per-member + summary shaping, moderation target, analytics/event keys.
- `backend-logic/verseArch/presenceTrace/presenceTraceModel.js` — DB layer (visible+unexpired reads, non-destructive prune; graceful missing-table; `verseId`-scoped).
- `backend-logic/verseArch/presenceTrace/presenceTraceService.js` — orchestration (leave/list/latest/summary/feature/hide/prune/moderation/analytics, owner first-present seed).
- `backend-logic/verseArch/hearthCore/hearthCoreController.js` — HTTP handlers + the combined `/hearth/lounge` read.
- `backend-logic/verseArch/hearthCore/hearthCoreRoutes.js` — verse-scoped sub-router.

**Backend — edited**
- `backend-logic/verseArch/verseController.js` — mounted `hearthCoreRoutes` (alongside `promptEngineRoutes`).
- `backend-logic/verseArch/verseService.js` — import + call `seedAmbientForNewVerse` + `seedOwnerTraceForNewVerse` in `createVerseInstance` (best-effort, after the Phase 2 prompt seed).
- `backend-logic/verseArch/templateCompiler/compiler.cjs` — lounge block now emits `behavior.hearthCore=true`/`phase:'3'`/`hearthEndpoint:'/hearth/lounge'` + `data.suggestedMoods`/`traceIdeas`/`traceWindowHours` (config + owner suggestions; never a live mood/trace row).
- `backend-logic/verseArch/services/verseModerationService.js` — `ensureTargetBelongsToVerse` gained a `presence_trace` target type (additive; existing message/post/channel/user/verse/prompt/prompt_response branches untouched).

**Frontend — new/edited**
- `rora-frontend/src/blocks/features/useHearthCore.js` — **new** data hook (live ambient + traces fetch via `/hearth/lounge` + mood/trace mutations).
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx` — **extended**: live Mood Band (tints the room via `--hc-ambient-*` CSS variables, owner set-mood form + suggested moods), live Presence/Trace stream + Leave-Trace control, set-room-mood checklist completion from live state. Phase 2 prompt machinery preserved verbatim. Open Hours keeps honest placeholders.
- `rora-frontend/src/verse-hybrid-club.css` — Mood Band consumes the bounded ambient tokens (with base-token fallbacks); trace stream + mood-form styles (token-driven, single-room-scoped, reduced-motion safe).

**Tests / docs**
- `scripts/audits/hybridClubHearthCoreContract.mjs` — **new** Phase 3 contract (158 assertions, Cases 1–15).
- `scripts/probes/hearthCoreLiveProof.mjs` — **new** controlled live-data proof.
- `scripts/audits/hybridClubScaffoldingContract.mjs` — updated 2 lounge-block assertions from the Phase-2 `phase:"2"` reality to the Phase-3 `phase:"3"` + `hearthCore:true` reality (intent preserved: no manifest-baked live row; cadence still deferred). Now 119/119.
- This report + README row.

---

## 8. Data Safety Mode

Mixed: read-only schema introspection first (tables confirmed **absent** → greenfield), then an **operator-authorized controlled production migration** (the user explicitly chose "Apply to prod + run live proof"), plus controlled tagged proof writes. The migration is idempotent (`CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` / guarded `DO $$` FK blocks), additive (2 brand-new tables, no existing table altered, no backfill), and reversible (`DROP TABLE` — see the SQL header). Applied via the `pg` client over `DATABASE_URL` inside a transaction (committed after success); PostgREST schema cache reloaded via `NOTIFY pgrst, 'reload schema'`. No destructive cleanup; no existing data mutated; the Phase 2 Prompt-Engine tables/rows untouched; `aesthetic_club` not renamed/reclassified; **no** `verse_cadences` / archive / streak table created; no scheduler/cron. All proof writes are operator-owned (users 28 + 50) and tagged `[phase3-hearth-core]`.

---

## 9. Schema / Migration Proof

Applied + verified live (`information_schema.columns` / `pg_constraint` / `pg_indexes`):

- **verse_ambient_state** — `verse_id bigint`, `kind text` (CHECK in mood/theme), `label text NOT NULL`, `warmth smallint` (CHECK 0..100), `accent text`, `recipe_instance_id uuid` (FK → `verse_recipe_instances` ON DELETE SET NULL), `set_by bigint`, `set_at/created_at/updated_at timestamptz`; **`PRIMARY KEY (verse_id, kind)`** (`verse_ambient_state_pkey`); index `(verse_id, set_at)`.
- **verse_presence_traces** — `id uuid pk`, `verse_id bigint`, `subaccount_id bigint`, `recipe_instance_id uuid` (FK ON DELETE SET NULL), `kind text` (CHECK in check_in/wave/note/reaction), `note text`, `surface_ref jsonb`, `status text` (CHECK in visible/hidden/expired) default `visible`, `featured_at/featured_by`, `created_at`, `expires_at timestamptz NOT NULL`; indexes `(verse_id, created_at DESC)`, `(verse_id, expires_at)`, `(verse_id, subaccount_id, created_at DESC)`, `(verse_id, status)`.

Contract Case 1 (32 assertions) proves the artifact shape; the live apply + introspection proves it exists. Repo had no `migrations/` folder and the DB layer disables raw SQL, so this follows the Phase 2 documented-SQL-artifact workflow with exact apply + rollback steps recorded.

---

## 10. Ambient Room State Service Proof

Contract Case 2 asserts the service exposes `getAmbientState`, `getAmbientForVerse`, `setAmbientState`, `seedAmbientForNewVerse`, `resolveAmbientTokens`, `isMoodSetComplete`. Live (verse 159): `setAmbientState({userId:28,…})` wrote `kind=mood`, `warmth=78`, `set_by=231` (owner subaccount); a member (user 50) setting the mood was rejected **403 FORBIDDEN**. The import chain (routes→controller→ambient+trace services→models/policies/eventContext/recipeInstance/ownerAudit) loads clean.

## 11. Ambient Seed Proof

Contract Case 6: compiling `hearth` → `resolveSeedAmbient` returns `{ kind:"mood", label:"slow & golden", warmth:70 }` from `manifest.recipe.primitiveBindings.ambient.seed` (the variant starter mood, runtime-valid). The seed service keys the write by `verseId` + `recipeInstanceId` and **defers** any non-mood (theme) seed (Open Hours Theme UI is out of scope). The frontend renders the live ambient row, never the manifest `ambientSeedLabel`.

## 12. Ambient Token Binding Proof

The blueprint §6.2 merge is implemented as the pure `resolveAmbientTokenOverrides(ambientState, allowedDesignControls, baseTokens)` → `resolveAmbientTokens({…})`. Contract Case 5: missing ambient → empty overrides (fall back to variant); `warmth=50` is neutral (accent ≈ base `#e8a24a`); `warmth=0` produces a bounded **cool** override; `warmth=100` a bounded **warm** override (warm accent redder, cooler accent bluer); an invalid row accent is ignored (no raw literal leaks); a too-dark base trips the **contrast guard** (`contrastGuarded=true`); a tighter `ambientBinding.maxTokenDelta` shifts the accent less; output keys are **all** `--hc-ambient-*` (never `navigationSkin`/structure). Live: `setAmbientState` returned `{"--hc-ambient-accent":"#eba44c","--hc-ambient-surface":"rgba(255,176,92,0.078)","--hc-ambient-glow":"rgba(235,164,76,0.3)"}`. Blocks consume these via CSS variables applied as `style={ambientTokens}` on the lounge container.

## 13. Mood Band Render Proof

Contract Case 13: the `MoodBand` reads `hc.data.ambient.state` (live), applies `hc.data.ambient.tokens` as CSS custom properties, and shows an honest empty state + owner "Set the mood" affordance when no row exists. The block parses (esbuild) + lints (eslint) clean. Live browser render is the one item outside automated coverage (Playwright `NOT_AVAILABLE`) — Phase 4 GA carries the live-browser gate.

## 14. Presence Trace Service Proof

Contract Case 7 asserts the service exposes `leaveTrace`, `listRecentTraces`, `getLatestTraceByMember`, `getPresenceTraceSummary`, `pruneExpiredTraces`, `getTraceModerationTarget`, plus `featureTrace` + `hideTrace`. Live (verse 159, member 50): check-in, wave, and note traces all wrote; an empty note → **422**; a non-member (user 9999999) → **403**.

## 15. Trace Stream Proof

Live: `listRecentTraces` returned the 3 member traces newest-first (the note on top); `getLatestTraceByMember` resolved the member's newest trace (the note). Contract Case 9: model reads scope by `verse_id` (+ `subaccount_id` for latest-per-member) and enforce `status='visible' AND expires_at > now`; the pure `filterLiveTraces` drops hidden + expired even if a stale row slips through; no templateKey/`aesthetic_club` identity.

## 16. Leave Trace Proof

Live: member leaves keyed by the member's **own** subaccount (`subaccount_id: Number(instance.membership.subaccount_id)`), gated on `canLeaveTrace` (active member + seat). Contract Case 8: `check_in`/`wave` need no note; `note` requires text + is length-bounded; `reaction` needs a `surface_ref`; invalid kind rejected; `computeExpiresAt` yields a future ISO; non-member/no-seat fail closed.

## 17. Trace Recency / Prune Proof

Live: an injected already-expired trace (`expires_at` in the past, `status=visible`) was **excluded** from the recent stream by the read-time filter; the owner `pruneExpiredTraces` flipped it to `status='expired'` (non-destructive, `pruned=1`). Default recency window 48h (recipe-configurable via `primitiveBindings.trace.windowHours`); window clamps to a 168h ceiling. No scheduler/cron added — a callable prune + read-time expiry filter satisfies GREEN (brief §6.2).

## 18. Trace Moderation Target Proof

Live: `getTraceModerationTarget` resolved `verseId/traceId/subaccountId/kind/navTarget`, `usedTemplateKeyIdentity=false`. `verseModerationService.ensureTargetBelongsToVerse` gained a `presence_trace` branch (the trace id rides in `message_id`, like `prompt`/`post`; the model read is verse-scoped, so a cross-verse or absent-table target fails closed to 404 — never 500). Existing message/post/channel/user/verse/prompt/prompt_response branches + the unknown-target fallback are untouched; the Channel Hub + Prompt Engine moderation contracts re-ran green (no regression).

## 19. Analytics / Event Hook Proof

Live: trace analytics → `{traceCount:3, checkInCount:1, traceMemberCount:1, recentTraceCount:3}`; ambient analytics → `{hasMood:true, moodChangeCount:1, latestMoodAgeMs:3050}`. Events (`ambient_mood_set/updated`, `presence_trace_created/featured/hidden/pruned`) are recorded through the **instance-native owner-audit sink** with the canonical event instance context (verseId/slug/recipeKey/recipeInstanceId/actor/navTarget) — avoiding the predefined-only event registry and writing **no** `aesthetic_club` identity (Phase 2 pattern). Contract Case 11 proves the payloads + counters (incl. `moodChangeCount`).

## 20. Setup Checklist Proof

Live: `isMoodSetComplete({verseId:159})` → `true` from the live ambient row. Contract Case 12: the `set-room-mood` task completes only when a real labelled `verse_ambient_state` row exists, keyed by verseId; the frontend marks it complete only from `hc.data.setup.moodSetComplete` (never the manifest seed / a variant default with no row / CSS-token existence). The `write-first-prompt` task still completes from the Phase 2 live prompt; cadence tasks stay deferred.

**Completion-source note.** The seeded starter mood is a real DB row (set_by = owner subaccount, set_at = now) written at creation, so it legitimately completes the task — exactly as the Phase 2 seeded prompt completes `write-first-prompt`. The "must not complete from variant default only" rule (brief §13) is about *not* marking the task done from the catalog's declared starter mood **without writing a row**; since a live row is written and read back by `verseId`, completion is from live DB state, not the manifest.

## 21. Prompt Engine Regression Proof

Live: the Phase 2 prompt row on verse 159 is still present (`prompts=1`) and undisturbed by the Hearth-Core migration/writes. The Prompt Engine contract is **137/137**; the block still fetches the live prompt via `usePromptEngine` + renders `PromptCard`. Contract Case 15: the Hearth-Core migration does not `ALTER`/`DROP verse_prompts` and creates exactly the 2 new tables.

## 22. Open Hours Non-Cadence Proof

Contract Case 14: no `verse_cadences`/archive/streak table is created; no `setInterval`/`setTimeout`/`cron`/`next_run_at` primitive exists in the ambient/trace code; Open Hours' ambient seed resolves as `kind=theme` (structural) but the seed service **defers** it (`non_mood_seed_deferred`); the block keeps an honest ritual placeholder with a clearly-deferred `Cadence · Phase 5` tag and fakes no countdown.

## 23. Route Safety Proof

Live (verse 159): canonical ref → route `/verse/hcp2-mqftgjx0/feed`, `safe=true`, never `/verse/aesthetic_club`.

## 24. Existing Contract Recheck

| Check | Result |
|---|---|
| `hybridClubHearthCoreContract.mjs` (new) | **158/158 PASS** |
| `hybridClubPromptEngineContract.mjs` (P2) | **137/137 PASS** |
| `hybridClubScaffoldingContract.mjs` (reconciled for P3) | **119/119 PASS** |
| `selfVerseInstanceRefContract.mjs` (P1) | **69/69 PASS** |
| `mainInstanceNativeContract.mjs` (P3-repair) | **41/41 PASS** |
| `eventInstanceNativeContract.mjs` (P4-repair) | **59/59 PASS** |
| `lookIntoInstanceNativeContract.mjs` (P5-repair) | **55/55 PASS** |
| `telemetrySupportTruthContract.mjs` (P6-repair) | **83/83 PASS** |
| `channelHubReferenceCertification.mjs` (P7-repair) | **53/53 PASS** |
| `channelHubInviteJoinClosureContract.mjs` (P7B-repair) | **60/60 PASS** |
| `builderCatalogContract.mjs` | **516/516** |
| `builderCatalogCompilerConsistency.mjs` | **99/99** |
| `builderCompilePreviewContract.mjs` | **56/56** |

## 25. Identity Invariant Recheck

`npm --prefix backend-logic run audit:selfverse:identity` → **`ok=true, mismatchCount=0`**, `checkedActiveMemberships=43` (unchanged — the live mood/trace writes added no memberships/subaccounts).

## 26. Commands Run

```
# read-only schema introspection (pre-write) — tables ABSENT (greenfield)
# migration apply + verify (pg over DATABASE_URL, transactional) → APPLIED OK
#   + NOTIFY pgrst 'reload schema'
node scripts/audits/hybridClubHearthCoreContract.mjs                      # 158/158
node scripts/audits/hybridClubPromptEngineContract.mjs                    # 137/137
node scripts/audits/hybridClubScaffoldingContract.mjs                     # 119/119
node scripts/audits/selfVerseInstanceRefContract.mjs                      # 69/69
node scripts/audits/mainInstanceNativeContract.mjs                        # 41/41
node scripts/audits/eventInstanceNativeContract.mjs                       # 59/59
node scripts/audits/lookIntoInstanceNativeContract.mjs                    # 55/55
node scripts/audits/telemetrySupportTruthContract.mjs                     # 83/83
node scripts/audits/channelHubReferenceCertification.mjs                  # 53/53
node scripts/audits/channelHubInviteJoinClosureContract.mjs              # 60/60
node backend-logic/tests/builderCatalogContract.mjs                       # 516/516
node backend-logic/tests/builderCatalogCompilerConsistency.mjs            # 99/99
node backend-logic/tests/builderCompilePreviewContract.mjs               # 56/56
node scripts/probes/hearthCoreLiveProof.mjs                              # 19/19 LIVE_PROOF=PASS
npm --prefix backend-logic run audit:selfverse:identity                  # ok=true, mismatch 0
# frontend: esbuild parse + eslint on block + hook → clean
```

## 27. Tests Added

- `scripts/audits/hybridClubHearthCoreContract.mjs` — 158 assertions across the brief's Cases 1–15 (schema, ambient service surface, ambient instance scoping, ambient validation + permission, the bounded contrast-guarded token resolver, Hearth seed, trace service surface, trace validation, trace stream scoping, trace moderation target, analytics/events, setup checklist, frontend integration, Open Hours non-Cadence guard, Phase 2 non-regression). Pure (policy functions + compiled manifests + source/SQL scans).
- `scripts/probes/hearthCoreLiveProof.mjs` — controlled live-data proof (set mood → bounded tokens → permission → live read → setup → leave check-in/wave/note → validation → recent stream → latest-per-member → recency exclusion → prune → moderation target → analytics → route safety), reusing verse 159 and preserving the Phase 2 prompt rows.

## 28. Created Test Rows / Cleanup Notes

Marker `[phase3-hearth-core]`, operator-owned (users 28 + 50), on the reused Phase 2 Hearth verse **159**. Retained as durable proof; identity invariant stays clean. Phase 2 rows preserved.

- `verse_ambient_state (verse_id=159, kind='mood')` — label `slow & golden [phase3-hearth-core]`, warmth 78, set_by 231 (owner subaccount)
- `verse_presence_traces` (member 50 / subaccount 232): `dd93ee7f-…` (check_in), `e682d323-…` (wave), `2b56b427-…` (note)
- `verse_presence_traces` `13f1dbcc-…` (injected expired check_in, now `status='expired'` after prune)
- plus owner-audit event rows (`ambient.*` / `trace.*`) for verse 159

Cleanup (if a clean slate is wanted; non-cascading, leaves Phase 2 rows intact):
```sql
DELETE FROM verse_presence_traces WHERE verse_id = 159;            -- [phase3] traces
DELETE FROM verse_ambient_state   WHERE verse_id = 159 AND kind = 'mood';
-- owner-audit ambient.*/trace.* rows may be left as proof, or:
DELETE FROM verse_owner_audit_events WHERE verse_id = 159 AND action_type LIKE 'ambient.%';
DELETE FROM verse_owner_audit_events WHERE verse_id = 159 AND action_type LIKE 'trace.%';
```
Full rollback of the schema (if the whole phase is reverted):
```sql
DROP TABLE IF EXISTS verse_presence_traces;
DROP TABLE IF EXISTS verse_ambient_state;
```

## 29. Known Deferrals (confirmed NOT implemented)

Cadence / Scheduler (Phase 5); Open Hours Theme UI (structural support only); ritual archive + streaks (Phase 6); Pinned Drop, Soft Composer, full Host Steward surface, Hearth GA visual polish + support-state wiring + the full Hearth QA gate (Phase 4); generalized polymorphic pin/reaction target; trace reactions UI (the `reaction` kind validates server-side but no broad reaction surface is built — deferred); live-browser GA gate (Playwright `NOT_AVAILABLE`).

## 30. Failures Found

- During development, the compiler `behavior.phase` bump (`2`→`3`, + `hearthCore:true`) **broke 2 Phase-1 scaffolding assertions** (Case 8 asserted `phase==="2"`). Resolved by updating those 2 assertions to the Phase-3 reality while preserving intent (no manifest-baked live row; cadence deferred) — caught precisely because the scaffolding contract was re-run, the exact "contract-green hides a behavior change" risk from the verification-gap note.
- The first Phase-3 contract run had 4 self-inflicted scan failures: an `upsertAmbientState` `verse_id` window too tight, and three regexes (`verse_cadences`, `scheduler|cron`, `countdown`) that tripped on the modules' own honest *comments/copy* ("no scheduler", "a countdown arrives later"). Fixed by widening the window and adding a comment-stripper so the "no scheduler" scan checks real code, not prose. No product code involved.
- The first live-proof attempt would have hit PostgREST `PGRST205` (schema cache) immediately after the DDL; pre-empted with `NOTIFY pgrst, 'reload schema'` + a short settle before the proof ran (which then passed 19/19).

## 31. Risks Remaining

- **Live browser render** of the Mood Band + Trace Stream is not exercised in-harness (Playwright `NOT_AVAILABLE`); the block parses + lints clean and the data path is proven live. A live multi-member browser pass remains the one verification outside automated coverage — Phase 4 GA must carry it (per the verification-gap note: contract-green is not render-green).
- `moodChangeCount` is derived from the owner-audit event count (the latest-wins table keeps no history); if the audit sink is unavailable it degrades to 0. An optional `*_history` table (blueprint §5.2.2) was intentionally not built (GREEN does not need it).
- Presence is a polling/refetch read model (`supportState.presence="polling"`), not realtime fan-out — honest and documented; a `verse:{id}:traces` realtime topic is a Phase 4 enhancement, not a GREEN requirement.
- The owner first-present check-in is seeded at creation; it fades after the recency window (48h), after which a quiet room shows the honest empty trace state by design.

## 32. Required Next Phase

**Phase 4 — Hearth GA** (Pinned Drop via the Pins primitive retarget, Soft Composer on the feed instance plan, the full Host Steward surface, empty-state polish, support-state wiring, and the full Hearth QA gate incl. the live-browser gate). The Ambient + Trace substrate is ready and proven live; Phase 4 hardens and ships the Hearth recipe. Cadence/Scheduler (Phase 5) can proceed in parallel on the Prompt Engine spine.

## 33. Final Recommendation

Accept Phase 3 as **GREEN**. Ambient Room State and Presence Trace are real live-data primitives proven end-to-end against production with controlled operator-owned fixtures, instance-native throughout, with a bounded contrast-guarded token binding, no fake manifest rendering, and no premature Cadence/archive/streak work. The Prompt Engine remains green and untouched. Proceed to Phase 4 — Hearth GA.
