# Phase 4 — Hearth GA Report

Date: 2026-06-16  
Executor: Codex / GPT-5  
Verdict: **GREEN**

## Scope

Built Hearth GA only: **Pinned Drop**, **Soft Composer**, **Host Steward**, completed setup/support/analytics wiring, Hearth drop moderation targets, and desktop/mobile browser proof.

Explicitly not built: Cadence, Scheduler, Open Hours GA, archive/streaks, Verse Resources, generalized substrate/resource rails, Channel Hub rails, or cross-recipe social mechanics.

## Fixed

- Added additive live SQL artifact `backend-logic/scripts/sql/2026-06-16_hearth_ga_pins_drops.sql` and applied it to production:
  - `verse_hearth_drops`
  - `verse_hearth_pins`
  - verse-scoped indexes and check constraints
  - PostgREST schema reload notification sent
- Added narrow Hearth GA backend module:
  - `backend-logic/verseArch/hearthGA/hearthGAPolicy.js`
  - `backend-logic/verseArch/hearthGA/hearthGAModel.js`
  - `backend-logic/verseArch/hearthGA/hearthGAService.js`
- Extended `/verses/:id/hearth/*` with:
  - drops list/create/accept-suggested/hide
  - drop moderation target
  - active pin read/pin/unpin
  - Host Steward read model
- Extended `/hearth/lounge` with:
  - `drops`
  - `pinnedDrop`
  - `supportState`
  - `hostSteward`
  - GA analytics
  - real setup completion flags
- Added Hearth drop moderation target support in `verseModerationService.ensureTargetBelongsToVerse`.
- Updated the compiler/catalog so Hearth manifests now carry:
  - `behavior.phase = "4"`
  - `behavior.hearthGA = true`
  - Phase 4 setup tasks
  - suggested soft drops as config only, never live fake rows
- Updated the frontend Hearth lounge with:
  - Pinned Drop panel
  - Soft Composer note/link form
  - suggested drop accept/dismiss affordances
  - recent drop stream with owner pin/hide controls
  - prompt-response and presence-trace pin controls
  - Host Steward side panel
  - polling/support chips
  - completed setup checklist mapping
  - desktop main + side layout and mobile one-column collapse
- Added Phase 4 proof tools:
  - `scripts/audits/hybridClubHearthGAContract.mjs`
  - `scripts/probes/hearthGALiveProof.mjs`
  - `rora-frontend/tests/visual/hearth-ga.spec.ts`
- Updated `scripts/audits/selfVerseIdentityInvariantProbe.mjs` so `hearth` is an expected recipe key.

## Live Proof

Controlled Hearth verse: `159`  
Owner user: `28`  
Member user: `50`  
Marker: `[phase4-hearth-ga]`

`scripts/probes/hearthGALiveProof.mjs` passed `29/29`.

Created proof rows:

- Drops:
  - `43e0efdf-96d0-4c25-8945-c54718cedc31`
  - `2cfa245d-66ff-4d47-ab80-aecd62a42902`
  - `4cd0cd7b-cd07-47ae-a04a-5d23c4c5a32a`
- Pins:
  - `78d02f15-634f-4440-944e-2b63f06049b4`
  - `a9269e46-bf5c-4bc6-9016-285ca8fa7b2a`
  - `e8cfcd67-b1be-4a4e-9f48-f1167f7bce63`
  - `744d9ae2-6144-4e9e-a000-48255a54772d`
  - `f78c167d-76d4-4fd2-ac0b-66441309c6c0`
- Prompt response target: `574ac669-8182-4565-959b-b7418d360646`
- Presence trace target: `376aa9c9-6be9-4e24-bfbc-0d0468cf47d9`
- Invite row: `89`

Live checks covered:

- Phase 2 prompt rows preserved.
- Phase 3 ambient/trace rows preserved.
- GA tables available.
- Member note/link drops create.
- Empty drop, unsafe link, and non-member drop fail closed.
- Member cannot pin.
- Owner can pin `hearth_drop`, `prompt_response`, and `presence_trace`.
- Hidden pinned targets do not render to members.
- Owner can restore a visible pinned drop.
- `hearth_drop` moderation target resolves by verseId and rejects wrong verse.
- Host Steward owner gate works; member gate fails `403`.
- Setup checklist completes from real rows.
- Support state explicitly labels polling fallback.
- Analytics include soft-drop and pinned counters.
- Route remains slug-safe, never `/verse/aesthetic_club`.

## Browser Proof

Playwright proof passed:

```bash
npx playwright test tests/visual/hearth-ga.spec.ts
```

Result: `1 passed`.

Screenshots:

- `docs/reports/self-verse-recipe-construction/phase-04-hearth-ga-desktop.png`
- `docs/reports/self-verse-recipe-construction/phase-04-hearth-ga-mobile.png`

The browser proof renders the real app shell and real `hybridClubLounge` block with mocked API reads for prompt/Hearth state. It verifies Pinned Drop, Soft Composer, Host Steward, support state, setup checklist, desktop two-column layout, and mobile one-column collapse.

## Verification

Passed:

```bash
node --check backend-logic/verseArch/hearthGA/hearthGAPolicy.js
node --check backend-logic/verseArch/hearthGA/hearthGAModel.js
node --check backend-logic/verseArch/hearthGA/hearthGAService.js
node --check backend-logic/verseArch/hearthCore/hearthCoreController.js
node --check scripts/audits/hybridClubHearthGAContract.mjs
node --check scripts/probes/hearthGALiveProof.mjs
node scripts/audits/hybridClubScaffoldingContract.mjs
node scripts/audits/hybridClubPromptEngineContract.mjs
node scripts/audits/hybridClubHearthCoreContract.mjs
node scripts/audits/hybridClubHearthGAContract.mjs
node scripts/audits/selfVerseInstanceRefContract.mjs
node scripts/audits/eventInstanceNativeContract.mjs
node scripts/audits/mainInstanceNativeContract.mjs
node scripts/audits/lookIntoInstanceNativeContract.mjs
node scripts/audits/channelHubReferenceCertification.mjs
node --env-file=backend-logic/.env scripts/probes/hearthGALiveProof.mjs
node --env-file=backend-logic/.env scripts/audits/selfVerseIdentityInvariantProbe.mjs
npm --prefix rora-frontend run build
cd rora-frontend && npx eslint src/blocks/features/hybridClubLoungeBlock.jsx src/blocks/features/useHearthCore.js src/verse-hybrid-club.css
npx playwright test tests/visual/hearth-ga.spec.ts
```

Key results:

- Scaffolding contract: `119 passed, 0 failed`
- Prompt Engine contract: `137 passed, 0 failed`
- Hearth Core contract: `158 passed, 0 failed`
- Hearth GA contract: `124 passed, 0 failed`
- Self-Verse Instance Ref: `69 passed, 0 failed`
- Event Instance-Native: `59 passed, 0 failed`
- Main Instance-Native: `41 passed, 0 failed`
- Look Into Instance-Native: `55 passed, 0 failed`
- Channel Hub Reference Certification: `53 passed, 0 failed`
- Live proof: `PASS=29 FAIL=0`
- Identity invariant: `ok=true`, `checkedActiveMemberships=43`, `mismatchCount=0`, `warnings=[]`
- Frontend build: passed
- Targeted frontend lint: passed for touched JSX/hook files; CSS is ignored by the repo ESLint config.
- Full frontend lint: still fails on unrelated pre-existing files outside this change set.

## Deferred

- Open Hours remains deferred to Phase 6.
- Cadence/Scheduler remains deferred to Phase 5.
- Archive/streaks remain unbuilt.
- Verse Resources/generalized substrate remain unbuilt.
- Channel Hub rails and four-region chat surfaces remain untouched.

## Notes

- Presence remains polling read-model support, not realtime; support state says so explicitly.
- The Pinned Drop adapter is narrow by design. It targets real `hearth_drop`, `prompt_response`, or `presence_trace` rows and hides unresolved/hidden targets instead of rendering stale content.
- The Soft Composer persists only `note` and `link` drops.
- Suggested drops remain config-only until accepted, then create real `verse_hearth_drops` rows.
