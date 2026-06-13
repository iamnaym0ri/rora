# Phase 1 — Canonical Instance Reference Report

## Verdict

GREEN

## Executive Summary

Phase 1 built the shared canonical instance reference layer that later phases
will consume to stop Self-Verses from collapsing into their base template key
`aesthetic_club`. Two new pure utilities were added — a backend module
(`backend-logic/verseArch/shared/verseInstanceRef.js`) and a frontend normalizer
(`rora-frontend/src/main/utils/verseInstanceRef.js`) — that produce one explicit
reference object distinguishing **template** (`aesthetic_club`), **archetype**,
**recipe** (`channel_hub` today), and **instance** (`verseId` + `slug` +
owner/member/subaccount/membership context). `templateKey` and `legacyVerseKey`
are kept as distinct fields; self-verse references require `verseId` (error on
absence) and prefer `slug` for routing; the route builders never emit
`/verse/aesthetic_club` for a self-verse; recipe identity prefers the durable
recipe instance over the manifest over builder config and records conflicts; and
membership/subaccount mismatches are detected as `error`-severity warnings (and
thrown in strict mode), never silently accepted. An executable contract
(`scripts/audits/selfVerseInstanceRefContract.mjs`, 69 assertions) covering all
10 required cases passes, all three files pass `node --check`, and the read-only
identity invariant probe still returns `ok=true` with mismatch count `0`. No
production consumer was refactored and no live data was mutated.

## Scope

Build only the canonical instance reference contract: backend builders, a
frontend normalizer, route-safety helpers, recipe/template/surface normalizers,
membership/subaccount mismatch detection, an executable contract, and
documentation. Phase 1 did **not** migrate Main, settings, events, Look Into,
analytics, share/saved/inbox consumers, Channel Hub runtime, or recipes; did not
touch the compiler, schema, or live data; and did not start Phase 2.

## Executor

Claude Code / Claude Opus 4.8. No escalation condition (live DB mutation,
identity-creation semantics change, membership/subaccount persistence change,
schema contradiction, or unavoidable consumer changes) was encountered, so no
escalation to Fable was required.

## Context Ingested

Required reports/scripts read in full:

- `docs/reports/self-verse-mvp-repair/README.md`
- `docs/reports/self-verse-mvp-repair/phase-00-baseline-hygiene-identity-report.md`
- `docs/reports/self-verse-mvp-repair/phase-00-data-repair-plan.md`
- `docs/reports/self-verse-mvp-repair/phase-00b-identity-data-repair-report.md`
- `scripts/audits/selfVerseIdentityInvariantProbe.mjs`
- `docs/reports/self-verse-recipe-mvp-current-state-2026-06-11.md`
- `docs/reports/self-verse-platform-integration-map-2026-06-11.md`

Code inspected to align the contract with real shapes:

- `backend-logic/verseArch/selfVerse/selfVerseIdentity.js`
- `backend-logic/verseArch/shared/verseRuntimeContext.js`
- `backend-logic/shareArch/shareModel.js` (`getCreatorForSubaccount` → `verseRouting`)
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` (archetype keys)
- `rora-frontend/src/main/utils/verseEntryPath.js` (default-surface + KNOWN_SURFACES)
- `rora-frontend/src/main/MainShell.jsx` (`openVerseFromMain` route/state shape)
- `rora-frontend/src/main/verseSettings/hooks/useJoinedVerseList.js` (joined/hub row shapes)
- `backend-logic/tests/recipeInstanceHelpers.mjs` (contract-test style)

Missing files: none. Every expected context file in section 3 of the brief was
present and read.

## Embedded Context Confirmed

- `aesthetic_club` is the single base self-verse template key, not a recipe —
  confirmed in `diversityCatalog.cjs` archetype set and the live probe
  (`activeSelfVerseByTemplateKey = {"aesthetic_club":14}`). Not renamed, not
  reclassified.
- `channel_hub` is the only structured recipe; 5 active `channel_hub` recipe
  instances — confirmed by the probe.
- Recipe identity lives in `verse_recipe_instances` / `compiled_payload.manifest.
  recipe.key` / `builder_config.recipe` — encoded as the precedence order.
- The six archetypes (`chat_community`, `hybrid_club`, `media_social`,
  `boards_collections`, `editorial_journal`, `gallery_showcase`) — confirmed in
  the catalog and exported as `ARCHETYPES`.
- Phase 0B membership/subaccount invariant is clean — re-confirmed live this
  phase (`ok=true`, mismatch count `0`).

One nuance confirmed and handled: the live `verses` rows store `archetype` under
`compiled_payload.manifest.runtime.archetype`, while `builder_config.archetype`
is frequently null for older base-template self-verses (the identity probe's
fixture flags reflect this). The normalizer reads both
(`builder_config.archetype` → `manifest.runtime.archetype`) so archetype resolves
regardless of which field carries it.

## Phase 0B Acceptance Summary

Phase 0B (GREEN) repaired the 3 active membership/subaccount mismatches by
re-pointing memberships `303`/`318`/`320` (user 28, verses 138/139/140) at new
same-verse subaccounts `227`/`228`/`229`; subaccount `192` (verse 137) was left
untouched. Post-repair probe: `identityInvariant.ok = true`, mismatch count `0`,
no duplicates, no warnings. Phase 1 relied on this clean invariant and re-verified
it live (see Identity Invariant Recheck) — still clean.

## Files Inspected

See **Context Ingested**. No inspected production file was modified.

## Files Changed

New files only (no production consumer edited):

- `backend-logic/verseArch/shared/verseInstanceRef.js` (added)
- `rora-frontend/src/main/utils/verseInstanceRef.js` (added)
- `scripts/audits/selfVerseInstanceRefContract.mjs` (added)
- `docs/reports/self-verse-mvp-repair/phase-01-canonical-instance-reference-report.md` (added — this report)
- `docs/reports/self-verse-mvp-repair/phase-01-instance-reference-contract.md` (added)
- `docs/reports/self-verse-mvp-repair/README.md` (updated — Phase 1 index row)

No live database rows were mutated.

## New Backend Utilities

`backend-logic/verseArch/shared/verseInstanceRef.js` (pure, no DB reads):

- `buildVerseInstanceRefFromVerseRow(row, options)`
- `buildVerseInstanceRefFromMembership({ membership, subaccount, verse, recipeInstance }, options)`
- `buildVerseInstanceRefFromSubaccount({ subaccount, verse, membership, recipeInstance }, options)`
- `buildVerseRouteTarget(ref, options)`
- `isSelfVerseRef(ref)` / `isPredefinedVerseRef(ref)`
- `assertSelfVerseHasInstanceIdentity(ref, options)`
- `normalizeRecipeIdentity({ verse, recipeInstance })`
- `normalizeDefaultSurface({ verse, manifest, recipeKey, archetype })`
- `normalizeTemplateIdentity(verse)`
- Constants: `SELF_VERSE_TEMPLATE_KEY`, `ARCHETYPES`, `KNOWN_SURFACES`, `REF_SOURCES`

## New Frontend Utilities

`rora-frontend/src/main/utils/verseInstanceRef.js` (pure, dependency-free):

- `normalizeVerseInstanceRef(input, options)` — accepts joined-list, hub, share,
  saved nav-target, inbox/action, activity, recommendation, Look Into, and
  owner-control payload shapes
- `buildVerseInstanceRoute(ref, options)`
- `isSelfVerseRef(ref)` / `isPredefinedVerseRef(ref)`
- `hasSafeSelfVerseRoute(ref)`
- `assertSafeSelfVerseRoute(ref, options)`
- Constants: `SELF_VERSE_TEMPLATE_KEY`, `KNOWN_SURFACES`, `REF_SOURCES`

## Canonical Instance Reference Shape

Backend:

```js
{
  verseId, slug, templateKey, legacyVerseKey, archetype, recipeKey,
  recipeInstanceId, defaultSurface, isPredefined, ownerUserId,
  viewer: { userId, subaccountId, membershipId, role, membershipStatus } | null,
  source, warnings
}
```

Frontend: identical, plus a built `route` field
(`{ pathname, state, surface, safe, isPredefined, warnings }`).

## Backend Contract Details

- Builders are pure functions over plain row objects; `safeObject` tolerates JSON
  strings for `builder_config` / `compiled_payload` (matching the probe).
- `normalizeRecipeIdentity` precedence: `recipeInstance.recipe_key` → `manifest.
  recipe.key` → `builder_config.recipe` → `null`; `source` ∈ {`recipe_instance`,
  `manifest`, `builder_config`, `none`}; conflicts emit `RECIPE_SOURCE_CONFLICT`.
- `normalizeDefaultSurface` reads `manifest.runtime.defaultSurface` then a
  server-rolled `default_surface`; returns `null` + `UNKNOWN_DEFAULT_SURFACE`
  rather than inventing a surface; flags unknown declared surfaces.
- `normalizeTemplateIdentity` returns distinct `templateKey` and `legacyVerseKey`.
- `strict` option throws on missing self-verse identity / membership mismatch;
  default mode returns structured warnings.

## Frontend Contract Details

- `normalizeVerseInstanceRef` reads a wide alias set (`verseId`/`verse_id`/
  nav-target params; `slug`/`verseSlug`; `verseKey`/`verseType`/`versetype` as
  `legacyVerseKey`; `templateKey`/`template_key`; `isPredefined`/`verseKind`;
  `defaultSurface`/`default_surface`; recipe and viewer aliases) and infers a
  `source` when not supplied.
- It builds `route` via `buildVerseInstanceRoute` and merges route warnings
  (deduped by code) into the reference warnings.
- The module imports nothing (no React/axios), so it runs under plain node and is
  importable by the contract script.

## Route Safety Rules

- Self-verse: `/verse/:slug` (+ `defaultSurface` segment when present), with
  `state.verseId` preserved. Never the template key as a path segment.
- A self-verse with no slug, or a slug equal to the template key/`aesthetic_club`,
  yields `safe:false`, `pathname:null`, and `UNSAFE_SELF_VERSE_ROUTE`.
- Predefined: legacy `/verse/:key` (`safe:true`).
- `hasSafeSelfVerseRoute` returns false when a self-verse has no slug and no
  verseId, when routing would collapse to the template key, or when there is no
  usable slug; `assertSafeSelfVerseRoute` throws/ warns on unsafe.

## Predefined Verse Compatibility

Predefined refs keep `templateKey === legacyVerseKey` (e.g. `aesthetics`) as a
valid route coordinate; `buildVerseRouteTarget` / `buildVerseInstanceRoute` emit
`/verse/aesthetics` with `safe:true`; no self-verse identity assertion applies.
Contract cases 1 and 10 verify this on both sides.

## Self-Verse Safety Rules

- `verseId` required → `MISSING_VERSE_ID` (error) when absent;
  `assertSelfVerseHasInstanceIdentity` fails/throws.
- `slug` preferred → `MISSING_SLUG` (warn) when absent; required for a safe route
  unless the caller explicitly allows a slug-less fallback in the assertion.
- `SELF_VERSE_TEMPLATE_KEY_NOT_IDENTITY` (info) attached whenever `templateKey ===
  aesthetic_club`, as a standing reminder.

## Recipe Identity Precedence

`recipeInstance` > `manifest.recipe.key` > `builder_config.recipe` > `null`.
Contract case 9 proves that when `builder_config.recipe` (`discovery_loop`)
disagrees with `recipeInstance.recipe_key` (`channel_hub`), the instance wins
(`recipeKey = channel_hub`, `source = recipe_instance`) and a
`RECIPE_SOURCE_CONFLICT` warning is recorded.

## Membership/Subaccount Safety

`detectMembershipSubaccountMismatch` flags verse, user, and subaccount-id
mismatches as `error` severity. Contract case 4 (matching rows) yields
`viewer.subaccountId` with no mismatch warning; case 5 (the Phase 0 bug shape:
membership verse 138 vs subaccount verse 137) yields
`MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH` and, in strict mode, throws
`MEMBERSHIP_SUBACCOUNT_MISMATCH`. Nothing is silently accepted.

## Integration Performed

Narrow, allowed integration only:

- Added an executable contract script that imports both modules.
- Added doc comments / JSDoc in both modules.
- Added the Phase 1 report, the contract note, and the README index row.

No production runtime consumer imports these modules yet (by design — that is
Phase 3).

## Integration Explicitly Deferred

- DB-backed resolvers (`resolveVerseInstanceById`, `resolveVerseInstanceBySlug`,
  `resolveVerseInstanceForMembership`) — deferred to keep the module pure and the
  contract DB-free; Phase 3 should add a thin, separately-tested resolver layer
  that hands fetched rows to these builders.
- All production consumer migrations (Main feed/`contentDeliveryService`,
  settings/`useJoinedVerseList`, `verseHubService`/recommendations,
  events/`verseEventService`, Look Into, analytics/support, share/saved/inbox
  routing, MainShell) — Phases 3–6.
- Stale `aesthetic_club`-as-recipe wording in non-repair docs and the stale
  `rora_posts.verse_id` comment in `shareModel.js` — documentation hazards noted
  in Phase 0 / the integration map; not touched here.

## Commands Run

```txt
node --check backend-logic/verseArch/shared/verseInstanceRef.js
node --check rora-frontend/src/main/utils/verseInstanceRef.js
node --check scripts/audits/selfVerseInstanceRefContract.mjs
node scripts/audits/selfVerseInstanceRefContract.mjs
npm --prefix backend-logic run audit:selfverse:identity
```

## Tests / Contracts Run

- `node --check` on all three new files: passed.
- `node scripts/audits/selfVerseInstanceRefContract.mjs`: **69 passed, 0 failed,
  `CONTRACT_RESULT=PASS`**. Covers all 10 required cases (predefined row, base
  self-verse, Channel Hub self-verse, membership match, membership mismatch,
  route safety, missing slug, frontend nav target, recipe precedence, predefined
  compatibility) plus extra subaccount-path, normalizer, and frontend
  joined-list/share coverage.

## Identity Invariant Recheck

`npm --prefix backend-logic run audit:selfverse:identity` at
`2026-06-12T05:27:47.227Z`, environment `production`:

```txt
Identity invariant:
  ok=true
  checkedActiveMemberships=40
  mismatchCount=0
  mismatchCounts={}

Self-verse subaccount versetype:
  activeRows=12
  versetypeCounts={"aesthetic_club":12}
```

Clean and unchanged by Phase 1 (Phase 1 wrote no data). `ok=true`, mismatch count
`0`. The 7 fixture candidates remain as Phase 0/0B flagged them — out of scope.

## Risks Remaining

- Production consumers still identify self-verses by `versetype` in many places
  (Main feed, events, recommendations, Look Into, analytics). Phase 1 provides the
  tool; the collapse is not removed from those consumers until Phases 3–6 adopt
  it.
- The frontend module cannot be exercised by the app's own test runner in this
  phase (the repo has no JS unit-test harness wired for `rora-frontend/src`); it
  is instead exercised by the node contract script. This is a coverage path, not
  a correctness gap.
- Fixture candidates (`11`–`14`, `137`, `138`, `140`) remain unresolved owner
  decisions; identity is clean for them regardless.

## Blocked Items

None. No escalation condition was hit; nothing required live mutation or
out-of-scope changes.

## Phase 2 Readiness

GREEN. The canonical instance reference contract exists on both backend and
frontend, is executable, and passes; the identity invariant remains clean. Phase 2
(Channel Hub end-to-end proving loop) can use `buildVerseInstanceRefFromMembership`
and `buildVerseRouteTarget` to assert single-instance identity across create →
invite → join → subaccount → re-entry without inventing its own shape.

## Recommended Next Action

Begin Phase 2 (Channel Hub end-to-end proving loop), consuming
`buildVerseInstanceRefFromMembership` to verify the create → invite → join →
subaccount → channel-send → re-entry chain preserves one instance identity, and
`buildVerseRouteTarget` for re-entry routing — without refactoring Main (that is
Phase 3).

## Appendix A — Contract Test Output

```txt
Self-Verse Instance Reference Contract
  passed: 69
  failed: 0

CONTRACT_RESULT=PASS
```

All three `node --check` invocations reported success
(`OK backend` / `OK frontend` / `OK contract`).

## Appendix B — Identity Probe Output

```txt
Self-Verse Identity Invariant Probe
Checked at: 2026-06-12T05:27:47.227Z
Environment: production

Verse counts:
  total=18
  active=18
  predefined=4
  selfVerse=14
  activeSelfVerse=14
  activeSelfVerseByTemplateKey={"aesthetic_club":14}
  activeSelfVerseByBuilderRecipe={"(none)":9,"channel_hub":5}
  activeSelfVerseByManifestRecipe={"(none)":9,"channel_hub":5}

Recipe instances:
  total=5
  active=5
  byStatusAndRecipe={"active:channel_hub":5}

Identity invariant:
  ok=true
  checkedActiveMemberships=40
  mismatchCount=0
  mismatchCounts={}

Self-verse subaccount versetype:
  activeRows=12
  versetypeCounts={"aesthetic_club":12}

Fixture candidates:
  count=7
```

`identityInvariant` JSON block:

```json
{
  "ok": true,
  "checkedActiveMemberships": 40,
  "mismatches": [],
  "mismatchCounts": {}
}
```
