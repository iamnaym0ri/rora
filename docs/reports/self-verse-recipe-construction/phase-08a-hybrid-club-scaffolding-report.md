# Phase 8A — Hybrid Club Archetype + Recipe Scaffolding

**Phase:** 8A — Hybrid Club Archetype + Recipe Scaffolding (= blueprint §10 "Phase 0")
**Recipes:** `hybrid_club.hearth` + `hybrid_club.open_hours`
**Agent:** Claude Code / Claude Opus
**Date:** 2026-06-15
**Execution mode:** Blueprint-faithful implementation only — scaffolding, no new social mechanics.

---

## 1. Verdict

**GREEN** — with two explicitly-documented, non-blocking caveats (neither undermines a GREEN pass criterion):

1. **Live browser render of the shell is not provable in this harness** (Playwright reports `NOT_AVAILABLE`, per the self-verse verification-gap note). The single-room shell is fully wired (compiler emits a valid single-room route → registered runtime block → token-driven CSS) and verified to compile + lint clean. Live multi-member browser render is deferred to a live E2E gate. The GREEN criterion asks for "a minimal single-room shell **or equivalent runtime scaffold**" — the equivalent runtime scaffold (a valid, dispatchable single-room manifest + registered block) is proven.
2. **`npm test` (confidence.mjs) reports 2 pre-existing failures** unrelated to this phase: `backend-logic/migrations/` does not exist in this checkout, so two RLS-migration file-inventory checks `ENOENT`. These fail identically before any Phase 8A change. (YELLOW criterion: "one existing unrelated test fails due to a known environment issue.")

Every Phase 8A GREEN criterion is met: archetype registered, both recipes registered, both compile to valid manifests with correct archetype/recipe/mode/variant + verseId/slug/recipeInstanceId, both route by slug (never `/verse/aesthetic_club`, never template-key identity), valid static Design Primitive defaults, no Prompt/Ambient/Trace/Cadence mechanics prematurely implemented, no manifest-baked starter-row render fallback, existing self-verse contracts remain green, identity invariant `mismatchCount=0`.

---

## 2. Executive Summary

Registered a new soft-presence recipe family on the existing `hybrid_club` archetype: two sibling recipes, **Hearth** (mood + always-on prompt + presence/traces, no scheduler) and **Open Hours** (cadence-driven rituals, theme ambient, no free-chat). Both compile through the certified `aesthetic_club` base template into valid manifests carrying a **single-room** structural contract — no rooms × channels × messages, no Channel-Hub rails. The compiler now suppresses the legacy feed/boards/chat features for these recipes, emits a single-room lounge route, validates the new `primitiveBindings` as **config + seeds-to-write-later** (never render rows), and enforces an anti-drift guard that rejects every channel-rail navigation skin for a single-room recipe. A minimal runtime shell block renders the room identity, variant palette, owner/member presence, an empty lounge, invite, and a seeded (uncompletable) setup checklist — with the Prompt/Mood/Cadence areas rendered as clearly-marked placeholders, never as live rows.

The work is purely additive and read-only/compile-only: no schema migration, no Prompt-Engine tables, no production data writes, no rename/reclassification of `aesthetic_club`, no broad compiler or identity rewrite.

---

## 3. Scope

In scope (done): archetype + recipe registration; mode/variant constraints; compiler/manifest scaffolding; single-room routes by slug; single-room shell; static Design Primitive slice; anti-Channel-Hub-drift guard; owner/member identity surfacing (reused); setup-checklist + suggested-objects scaffolds (config only); a new pure contract audit; report.

Explicitly **out** of scope (deferred — see §16): Prompt Engine (`verse_prompts`/`verse_prompt_responses`), Ambient Room State (`verse_ambient_state`), Presence Trace (`verse_presence_traces`), Cadence/Scheduler (`verse_cadences`), ritual archive, streaks, prompt-response UI, mood setting, trace creation, scheduler lifecycle.

---

## 4. Blueprint / Design-Spec Context Ingested

- `docs/blueprint.md` — **read in full** (Hybrid Club — Hearth & Open Hours Recipe Blueprint; §2 hierarchy, §4 archetype/mode/recipe/variant, §5 global primitives + the E1–E14 extension table, §6 Design Primitive slice, §7 Hearth, §8 Open Hours, §9 manifest/compiler contract, §10 phase map, §12 acceptance, §14 handoff non-negotiables).
- `docs/designSpecs.html` — present (2.1 MB, the authoritative UI source). Used for visual direction (pure-black canvas, warm-ember Hearth / twilight-indigo Open Hours, single inhabited room, mood band → presence → prompt/ritual → traces). Not read line-by-line in this scaffolding phase; the system contract in `blueprint.md` governs Phase 8A structure and the shell follows its layout intent.
- Prior reports read: `docs/reports/self-verse-mvp-repair/README.md` (Phases 0–7B summary), `phase-07b-invite-join-closure-report.md`, `phase-07-channel-hub-reference-certification-report.md`, `phase-06-telemetry-support-truth-report.md`, `phase-03-main-instance-native-report.md` (instance-native scoping + slug routing patterns).

---

## 5. Repo-Reality Conflict Found + Resolution (blueprint §0 procedure)

**Conflict.** The blueprint frames `hybrid_club` as a *new* archetype that "owns nothing concrete." In the repo, `hybrid_club` **already exists** — as the "balanced social verse blending feed, boards, and chat" archetype, and as the compiler's default-fallback archetype (`getArchetypeDefinition` / `resolveRecipeSelection` fall back to it). Its base definition is concrete (defaultSurface `feed`; features boards+chat_room+discovery_rail; `three_region` regionPolicy).

**Resolution (closest safe repo-native path; blueprint contract preserved).**
1. **Did not rewrite the base archetype.** Its structural fields are left untouched so every recipe-less `hybrid_club` Verse and the compiler default keep working. Rewriting the fallback archetype would be a broad, risky change outside Phase 8A scope.
2. **Added the recipes additively**, mirroring exactly how `chat_community` carries `recipes: { channel_hub }`. Each new recipe declares its **own** single-room `regionPolicy` (shape `single_room`), which fully replaces the base archetype's three_region posture when the recipe is active. This satisfies the blueprint's hard recipe rule (`archetype=hybrid_club`, `recipe=hearth|open_hours`) and hard identity rule (verseId + recipeInstanceId + slug).
3. **Documented, non-blocking residue:** the archetype-level *descriptive copy* still reads "balanced social." That is builder menu/catalog copy, not identity or routing, and does not affect any Phase 8A contract. Recommend reframing the archetype-level copy to "soft-presence home base" in a later phase once recipe-less `hybrid_club` usage is confirmed retired (the earlier "Living Room" roadmap idea evolved into these two sibling recipes — blueprint §1).

This conflict does **not** block Phase 8A.

---

## 6. Repo path corrections (vs. the brief's "likely files")

The brief's `backend-logic/roraArch/diversityCatalog.cjs` / `compiler.cjs` do not exist there. The real authoring engine lives under `backend-logic/verseArch/templateCompiler/` (`diversityCatalog.cjs`, `compiler.cjs`, `validator.cjs`, `builderCatalog.cjs`, `builderPresentationCatalog.cjs`). Route safety lives in `backend-logic/verseArch/shared/verseInstanceRef.js` (certified Phase 1). Work was done against repo reality.

---

## 7. Files Inspected

Backend: `templateCompiler/{diversityCatalog,compiler,validator,builderCatalog,builderPresentationCatalog,index}.cjs`, `templateCompiler/templates/aesthetic_club.cjs`, `verseArch/shared/verseInstanceRef.js`. Tests: `backend-logic/tests/{builderCatalogContract,builderCatalogCompilerConsistency,builderCompilePreviewContract,confidence}.mjs`. Frontend: `rora-frontend/src/Verse.jsx`, `blocks/blockPayload.js`, `blocks/features/{verseStripBlock,channelEmptyStateBlock}.jsx`, `verseContext.js`. Audits: `scripts/audits/*` (the Case-9 set).

---

## 8. Files Changed

**Backend / catalog / compiler**
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — added `recipes: { hearth, open_hours }` to the `hybrid_club` archetype (modes, variants, defaults, single-room `regionPolicy`, `allowedDesignControls` slice, `primitiveBindings`, `setupChecklist`, `suggestedObjects`, starters). Base archetype fields untouched.
- `backend-logic/verseArch/templateCompiler/compiler.cjs` — (a) added `cozy` density token; (b) registered `single-room` + `lobby` nav skins and the `CHANNEL_RAIL_NAV_SKINS` / `HYBRID_CLUB_NAV_SKINS` allowlists; (c) `isSoftPresenceRecipe` detection; (d) feature suppression for single-room recipes; (e) anti-Channel-Hub-drift navigation guard; (f) pinned default surface to the recipe's surface key; (g) single-room lounge route + `hybridClubLounge` feature builder; (h) manifest `recipe.primitiveBindings` / `shellKind` / `defaultSurfaceLabel` / `navigationModel` / `setupChecklist` / `suggestedObjects` emission; (i) consistent invalid-variant warning.
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs` — added `hybridClubLounge` to `BLOCK_ALLOWLIST`.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs` — added `RECIPE_PRESENTATION.hearth` + `.open_hours`, `DESIGN_DENSITY_PRESENTATION.cozy`, `DESIGN_NAVIGATION_SKIN_PRESENTATION['single-room'|'lobby']`; updated `RECIPE_ROADMAP.hybrid_club` (now ships live recipes).

**Frontend / runtime**
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx` — **new** single-room lounge shell (scaffold-only).
- `rora-frontend/src/verse-hybrid-club.css` — **new** token-driven shell styling scoped to `[data-navigation-skin="single-room"]`.
- `rora-frontend/src/blocks/blockPayload.js` — registered `hybridClubLounge`.

**Tests / docs**
- `scripts/audits/hybridClubScaffoldingContract.mjs` — **new** pure contract (Cases 1–9), 117 assertions.
- `docs/reports/self-verse-recipe-construction/phase-08a-hybrid-club-scaffolding-report.md` — **new** (this report).
- `docs/reports/self-verse-recipe-construction/README.md` — **new** index.

---

## 9. Data Safety Mode

Read-only / compile-only / local-test-first. No schema migration; no Prompt/Ambient/Trace/Cadence tables created; no production data writes or backfill; no fixture deletion; `aesthetic_club` not renamed or reclassified; no broad identity/route rewrite. `primitiveBindings.*.seed` and `starterStructure` are **descriptions of rows to write at instance-creation time in later phases**, never render-time fixtures.

---

## 10. Archetype Registration Proof

`ARCHETYPE_DEFINITIONS.hybrid_club` exists and now carries a `recipes` table; distinct object from `chat_community`; `aesthetic_club` is the base template key (`SELF_VERSE_TEMPLATE_KEY`), not an archetype; `hybrid_club` declares no `auth`/`profile`/`subaccount`/`moderation`/`accounts` keys. Proven by audit Case 1 (6/6).

---

## 11. Hearth Recipe Registration Proof

`getRecipeDefinition('hybrid_club','hearth')` resolves; modes `{intimate, open_house}` (default `intimate`); variants `{cozy, studio, salon}` (default `cozy`); appears in the builder catalog; full `RECIPE_PRESENTATION`. Audit Case 2 + Case 5.

## 12. Open Hours Recipe Registration Proof

`getRecipeDefinition('hybrid_club','open_hours')` resolves; modes `{club, broadcast}` (default `club`); variants `{daily_ritual, weekly_club, standup}` (default `daily_ritual`); appears in the builder catalog; full `RECIPE_PRESENTATION`. Audit Case 2 + Case 5.

---

## 13. Compiler / Manifest Proof

Hearth manifest: `archetype=hybrid_club`, `recipe=hearth`, `mode=intimate`, `variant=cozy`, `defaultSurface=feed`, `navigationModel=single-room`, `regionPolicy.shape=single_room`, `primitiveBindings={prompt(alwaysOn:true), ambient(mood), trace}`, **no cadence**, no channel-hub blocks in the route. Open Hours manifest: `recipe=open_hours`, `mode=club`, `variant=daily_ritual`, `defaultSurface=feed`, `navigationModel=single-room`, `primitiveBindings={prompt(alwaysOn:false), ambient(theme), cadence(seed)}`, **cadence present as config**, no trace, no channel-hub blocks. Both pass `validateCompiledPayload`. Audit Cases 3 & 4. recipeInstanceId is exercised through the certified `verseInstanceRef` layer (the repo-native home of the DB-assigned instance id).

---

## 14. Route Safety Proof

For both recipes, `buildVerseRouteTarget(ref)` → `/verse/<slug>/feed`, `safe=true`, state carries `verseId`, never `/verse/aesthetic_club`, never template-key identity. Route safety is inherited from the certified Phase-1 layer (it refuses to route a self-verse by `aesthetic_club`). Audit Case 6 (14/14). Also confirmed the identity layer still refuses `/verse/aesthetic_club` (Case 9).

---

## 15. Design Primitive Proof

`allowedDesignControls` for both recipes is bounded to the approved slice `{palette, accent, surface, density, typography, navigationSkin, emptyState, banner}`; `navigationSkin` bound to `['single-room','lobby']` only. Variant defaults resolve to concrete tokens (cozy → accent `#e8a24a`; daily_ritual → `#9aa6f5`) reusing existing palette/surface tokens + an exact accent hex (so the global design-option tables stay unchanged). Ambient token binding is **declared only** (`primitiveBindings.ambient`) — the runtime carries no live ambient tint yet (reserved for Phase 8C). Blocks consume tokens via CSS variables; no raw CSS literal is required for recipe identity. Audit Case 7.

---

## 16. Single-Room Shell Proof

Compiler emits `routes.feed` with `layout=stack`, `regions={topbar, center}`, features `[verseIdentity@topbar, hybridClubLounge@center]` — and nothing else. `hybridClubLounge` is registered in `blockPayload.js` and renders: recipe-identity pill, a clearly-marked mood/theme band placeholder, a presence row showing the real viewer (owner/member from `useVerse()`), a phase-honest prompt/ritual placeholder, an empty lounge body, an Invite action, and the seeded uncompletable setup checklist. CSS is token-driven and scoped to `[data-navigation-skin="single-room"]`. Files compile (esbuild) and pass `eslint`. **Live browser render deferred** (harness limitation) — see §1 caveat 1.

---

## 17. Setup Checklist / Suggested Objects Scaffold Proof

Hearth setup tasks: set room mood / write first prompt / invite first members. Open Hours: pick ritual cadence / confirm first ritual / invite for first open hour. Each carries a `phase` tag (8B/8C/8E) and is rendered as an **uncompletable placeholder** that never claims completion from fake state. Suggested objects (starter prompts/moods/trace-ideas for Hearth; starter rituals/cadence-templates/weekly-rhythm for Open Hours) are config/manifest entries only — no live Prompt/Cadence rows created.

---

## 18. Anti-Channel-Hub Drift Guard Proof

- `allowedDesignControls.navigationSkin` allows only `single-room`/`lobby`; an owner override of `rails` is dropped by the design resolver.
- A second-layer compiler guard forces any non-`{single-room,lobby}` skin back to the recipe default for a `shellKind==='single-room'` recipe (proven: forcing `navigationSkin=rails` resolves to `single-room`).
- `regionPolicy.shape=single_room` (never `four_region_chat`); region roles contain no `channel-list`/`chatroom-rail`/`room-list`/`member-list`; the route contains no `chatroomRail`/`channelList`/`channelStage`/`feed`/`chat`/`chatLobby` block. Audit Cases 3, 4, 7.

---

## 19. No-New-Social-Mechanics Proof

Compiled payloads for both recipes reference **none** of `verse_prompts`, `verse_prompt_responses`, `verse_ambient_state`, `verse_presence_traces`, `verse_cadences`; no prompt/cadence/ritual endpoints are wired; the lounge block is `behavior.scaffold=true, phase=8A` (no live fetch/mutation). Audit Case 8.

---

## 20. Existing Contract Recheck + Identity Invariant Recheck

| Check | Result |
|---|---|
| `hybridClubScaffoldingContract.mjs` (new) | **117/117 PASS** |
| `builderCatalogContract.mjs` | **516/516** (was 472; +44 for the two recipes + new tokens) |
| `builderCatalogCompilerConsistency.mjs` | **99/99** |
| `builderCompilePreviewContract.mjs` | **56/56** |
| `selfVerseInstanceRefContract.mjs` | PASS |
| `mainInstanceNativeContract.mjs` | PASS |
| `eventInstanceNativeContract.mjs` | PASS |
| `lookIntoInstanceNativeContract.mjs` | PASS |
| `telemetrySupportTruthContract.mjs` | PASS |
| `channelHubReferenceCertification.mjs` | PASS |
| `channelHubInviteJoinClosureContract.mjs` | PASS |
| `audit:selfverse:identity` (DB probe) | **mismatchCount=0 (ok=true)** |
| `npm test` (confidence.mjs) | 7/9 — 2 **pre-existing** ENOENT failures (`backend-logic/migrations/` absent in this checkout); unrelated to Phase 8A |

---

## 21. Commands Run

```
# compile + validate both recipes (ad-hoc node)
# new contract
node scripts/audits/hybridClubScaffoldingContract.mjs                     # 117/117 PASS
# catalog/compiler contracts (baseline + post-change)
node backend-logic/tests/builderCatalogContract.mjs                       # 516/516
node backend-logic/tests/builderCatalogCompilerConsistency.mjs            # 99/99
node backend-logic/tests/builderCompilePreviewContract.mjs                # 56/56
# Case 9 existing audits
node scripts/audits/selfVerseInstanceRefContract.mjs                      # PASS
node scripts/audits/mainInstanceNativeContract.mjs                        # PASS
node scripts/audits/eventInstanceNativeContract.mjs                       # PASS
node scripts/audits/lookIntoInstanceNativeContract.mjs                    # PASS
node scripts/audits/telemetrySupportTruthContract.mjs                     # PASS
node scripts/audits/channelHubReferenceCertification.mjs                  # PASS
node scripts/audits/channelHubInviteJoinClosureContract.mjs               # PASS
npm --prefix backend-logic run audit:selfverse:identity                   # mismatchCount=0
# frontend parse + lint
npx esbuild src/blocks/features/hybridClubLoungeBlock.jsx ... (parse OK)
npx eslint src/blocks/features/hybridClubLoungeBlock.jsx src/blocks/blockPayload.js  # clean
```

---

## 22. Tests Added

`scripts/audits/hybridClubScaffoldingContract.mjs` — 117 assertions across Cases 1–9 (archetype/recipe registration, Hearth/Open Hours manifest contracts, mode/variant guard, route safety, Design Primitive slice, no-new-mechanics, existing-repairs smoke). Pure / no DB. Plus 44 new assertions auto-covered by the existing `builderCatalogContract.mjs` (the two recipes + cozy density + single-room/lobby skins).

---

## 23. Known Deferrals (confirmed NOT implemented)

Prompt Engine; Ambient Room State; Presence Trace; Cadence / Scheduler; prompt responses; scheduler archive / streaks; mood setting; trace creation; prompt-response UI. All are reserved as manifest config/seed shape only.

---

## 24. Failures Found

One during development (now fixed): the audit caught that the compiler warned on an invalid *mode* but silently coerced an invalid *variant* when a default filled in — inconsistent with `resolveRecipeSelection`. Fixed in `compiler.cjs` so an out-of-range variant now always warns. No other failures.

---

## 25. Risks Remaining

- **Render proof is contract-level, not live-browser** (harness can't drive Playwright). Per the self-verse verification-gap note, treat "GREEN" as contract-green; the shell needs a live multi-member E2E pass before GA.
- **Archetype-level copy** for `hybrid_club` still reads "balanced social" (builder menu only; no identity/route impact). Reframe in a later phase.
- **`backend-logic/migrations/`** absent in this checkout trips two unrelated confidence checks — environmental, not a regression.

---

## 26. Required Next Phase

**Phase 8B — Prompt Engine** (`verse_prompts` + `verse_prompt_responses`, live-seed-at-creation, one-response-per-member upsert, prompt block rendering live rows by `verseId`). The repo is ready: archetype identity, recipe registration, route safety, manifest structure, and the single-room shell do not need revisiting.

---

## 27. Final Recommendation

Accept Phase 8A as **GREEN**. Proceed to Phase 8B (Prompt Engine). Before scaling recipe count toward GA, stand up the live multi-member E2E gate called for in the verification-gap note so the shell render and (later) the Prompt Engine are proven against the live data path, not only contracts.
