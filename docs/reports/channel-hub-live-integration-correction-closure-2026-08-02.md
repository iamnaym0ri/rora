# Channel Hub Live Integration Correction Closure

Date: 2026-08-02  
Execution key: `channel_hub_live_integration_correction_closure`  
Repository: `/home/iamnaym0ri/projects/rora`  
Baseline: `main` at `bbdd16c707e351ce79c870db97f2100b19045759`  
Canary after deployment: Verse `151` (`chatc`)

## Executive verdict

`CODE_GREEN / LIVE_CANARY_PENDING`

The three proven integration defects from `docs/parking2.md` are corrected in source and certified locally:

1. A slug-valued route can no longer replace the canonical numeric Verse ID during the Command -> overlay -> Design Studio runtime handoff.
2. The Channel Hub profile GET now selects only repository-backed production columns and uses the canonical moderation subject state. It no longer requests `verse_sub_accounts.status`, `verse_sub_accounts.moderation_state`, or `verse_memberships.metadata`.
3. An exact eligible Channel Hub Design Studio descriptor retires the old designer at every reviewed command, desktop, mobile, routing, and stale-mount entry point. Unbound, unavailable, suspended, and unrelated recipes retain their existing fallback behavior.

No contract bytes, contract coordinates, migration, profile writer, Resource Core behavior, deployment descriptor, Railway root, or Docker configuration changed. The service-local `/backend-logic` Railpack/Node 22 layout verifies successfully. Railway does not need to be reconfigured for this correction.

This is local certification only. No production deployment, production database read/write, binding, rebinding, sealing, or unbinding occurred. Verse 151 must remain `TESTING` until the post-deploy canary in this report passes.

## Baseline and dirty-worktree ownership

The execution began on the exact expected baseline, `main` at `bbdd16c707e351ce79c870db97f2100b19045759`.

The following work was already dirty or untracked and was treated as owner/previous-agent work:

- `docs/parking2.md`
- `docs/parking3.md`
- `docs/reports/channel-hub-live-design-studio-profile-legacy-investigation-2026-08-02.md`
- `docs/reports/design-studio-file-migration-external-agent-handoff-2026-08-01.md`

Those documents were read as execution inputs and were not edited by this closure. No unrelated dirty backend function was modified.

The browser profile floor refreshed `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-profile-overlay-v1-evidence/a11y-focus-contained-1440.png` as fixture-only evidence; the binary changed by eight bytes. It is called out explicitly rather than being attributed to an application-source fix.

## Sources read and conflict resolution

The applicable `AGENTS.md` was read through EOF. The execution also read the complete correction brief, the live investigation report, the file-migration/live-error handoff, and the relevant accepted reports and executable owners for:

- DS-R3 global Studio shell and bundle boundary;
- DS-R4 authenticated Bootstrap/apply authority;
- DS-R5 frozen real Channel Hub contract and closure;
- Channel Hub profile overlay and logical/Resource closure;
- pre-DS-R5 Channel Hub integration gates;
- backend service migration and production-layout verification.

Current source agreed with the investigation's three root causes. Where older prose or fixture assumptions disagreed with executable schema truth, the conflict order in `parking2.md` was applied:

- production schema/migrations over stale fixture columns;
- exact server-issued descriptor authority over role/recipe inference;
- canonical moderation subject state over invented subaccount moderation fields;
- omission of a privileged action over guessing an absent durable mute state;
- service-local Railpack verification over the earlier, temporary root-Docker recommendation.

No stop condition was reached. The current binding coordinates matched the frozen DS-R5 contract, strict descriptor validation did not need weakening, and the profile repair did not require a new table, column, migration, writer change, or Resource bypass.

## Pre-edit recon

### Design Studio handoff

Source recon followed `design:studio` from `runtimeCommands.js` through `commandRegistry.js`, `commandPanelBlock.jsx`, `verseNav.jsx`, `Verse.jsx`, `designStudioRuntimeHost.jsx`, and `DesignStudioRuntime.jsx`.

The defect was a coordinate-precedence error: the descriptor carried numeric Verse ID `151`, while a later shell/runtime prop could carry the route slug `chatc`. The generic Studio preflight compared the two and failed closed before issuing Bootstrap. The backend binding, owner authorization, hash, and Bootstrap implementation were not causal.

### Channel Hub profile read

Every static profile read was checked against canonical schema and migration files. The production read graph incorrectly selected three absent fields:

- `verse_sub_accounts.status`;
- `verse_sub_accounts.moderation_state`;
- `verse_memberships.metadata`.

The existing writer RPC `mutate_channel_hub_profile_v1` was healthy and does not participate in GET, so changing or reinstalling it would not correct this failure. Canonical whole-profile moderation already exists in `moderation_subject_state` under `subject_type = verse_profile`; no profile-specific moderation policy needed to be invented. No canonical production member-mute field was found.

### Legacy design transition

Recon found the old authority remained reachable from Command registration, desktop Verse strip, mobile drawer, `OPEN_DESIGN_CUSTOMIZE_SHEET`, the materialized `DesignCustomizeSheet`, and the reset intent. Visibility-only suppression would have left stale inventories and already-materialized overlays able to write, so the correction required one exact predicate shared across every boundary.

## Implementation

### A. Canonical numeric Design Studio authority

`rora-frontend/src/main/utils/channelHubDesignAuthority.js` is the single production predicate and launch-coordinate owner. It accepts only:

- a positive safe-integer Verse ID (numeric strings are rejected);
- `status: available`;
- `owner: design_studio`;
- `intent.type: OPEN_DESIGN_STUDIO`;
- the exact binding object with no missing or extra keys;
- `chat_community / channel_hub / 1 / 1.3.0 / 1.1.0`;
- `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c`.

Command registration now requires owner authority, an explicit canonical Verse ID, and the exact descriptor. The registry and block carry the ID without reconstructing it from a slug. Navigation freezes `{ descriptor, canonicalVerseId }` into the launch. `Verse.jsx` resolves that ID against the current Verse generation, so changing Verses invalidates stale overlay authority. The generic Studio receives only a host-authorized boolean and valid numeric ID; Channel Hub recipe/hash knowledge remains outside the generic lazy runtime.

Browser-side Bootstrap revalidation now derives control, preview, renderer, profile-payload, and safe profile vocabulary authorities from the production registry catalog in `productionRuntimeAuthorities.mjs`. It does not import a fixture catalog or trust response-provided `viewer.availableActions` as vocabulary authority.

### B. Production-shaped profile read

`profileReadSchema.js` owns pure exact allowlists for all tables used by the GET graph:

- `verses`: `verse_id, owner_user_id, template_key, status, is_predefined, visibility`;
- `verse_sub_accounts`: `id, user_id, verse_id, versetype, profiledata`;
- `verse_memberships`: `id, verse_id, user_id, role, subaccount_id, status, joined_at`;
- `verse_chat_presence`: `subaccount_id, last_seen_at`;
- `moderation_subject_state`: `subject_type, subject_id, visibility_state, decision_state`.

The production model consumes those allowlists directly, and the disposable PostgreSQL proof imports the same values. It also includes negative controls proving that the three retired selects reproduce PostgreSQL `42703`.

The service reads target membership and canonical `verse_profile` moderation in parallel. Projection withholds display name, avatar, banner, biography, and music from ordinary viewers when the canonical subject visibility is not `visible` or decision is not `clean`. Self, Verse owner, and moderator retain the already-approved corrective/moderation visibility; reasons and internal policy state are never emitted.

The membership authority decision is deliberately fail-safe. Kick/ban remain governed by existing membership and role data. Mute/unmute is emitted only for an explicit canonical `muted` or `unmuted` state. Because production has no durable member-mute field in this read graph, the service supplies `unknown`, and neither mute action is guessed. The action dispatcher remains final authority.

Resource-backed avatar/banner resolution, bounded media resolution, the response envelope, privacy policy, canonical writer RPC, compare-and-swap revision behavior, and service signatures remain unchanged. An unavailable Resource degrades only its media field.

### C. Exact legacy retirement

The same strict descriptor predicate now controls both activation of the new Studio and retirement of legacy Channel Hub design. For an exact eligible owner, the correction closes:

- legacy `design:customize` and reset Command descriptors;
- the desktop Verse-strip Design affordance;
- the mobile shared-drawer Design affordance;
- stale `OPEN_DESIGN_CUSTOMIZE_SHEET` routing;
- direct/already-materialized legacy sheet mount;
- stale `RESET_DESIGN_TO_DEFAULT` routing.

An eligible ordinary member receives neither privileged design authority. An unbound or unavailable/suspended Channel Hub keeps the reviewed legacy fallback. Wrong hashes, malformed descriptors, numeric-string IDs, extra binding keys, and unrelated recipes do not retire anything and cannot open Studio.

## Exact files changed by this closure

### Backend source

- `backend-logic/verseArch/channelHub/profile/profileReadSchema.js` (new)
- `backend-logic/verseArch/channelHub/profile/profileModel.js`
- `backend-logic/verseArch/channelHub/profile/profileService.js`
- `backend-logic/verseArch/channelHub/profile/profileProjection.js`
- `backend-logic/verseArch/channelHub/profile/profileActions.js`

### Backend tests

- `backend-logic/tests/channelHubProfileModelReadContract.mjs` (new)
- `backend-logic/tests/channelHubProfileAdversarial.mjs`
- `backend-logic/tests/channelHubProfileContractParity.mjs`
- `backend-logic/tests/channelHubProfilePgProof.mjs`
- `backend-logic/tests/channelHubProfileProjection.mjs`
- `backend-logic/tests/channelHubProfileSave.mjs`
- `backend-logic/tests/designStudioR5Closure.mjs`

### Frontend source

- `rora-frontend/src/main/utils/channelHubDesignAuthority.js` (new)
- `rora-frontend/src/designStudio/runtime/productionRuntimeAuthorities.mjs` (new)
- `rora-frontend/src/designStudio/runtime/DesignStudioRuntime.jsx`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/providers/runtimeCommands.js`
- `rora-frontend/src/commands/providers/channelHubCommands.js`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/designStudioRuntimeHost.jsx`
- `rora-frontend/src/blocks/features/verseStripBlock.jsx`
- `rora-frontend/src/blocks/features/verseDrawerBlock.jsx`

### Frontend tests and fixture evidence

- `rora-frontend/src/designStudio/__tests__/designStudioRuntimeHandoff.contract.mjs` (new)
- `rora-frontend/src/commands/__tests__/channelHubDesignAuthorityTransition.contract.mjs` (new)
- `rora-frontend/src/commands/__tests__/designStudioCommand.contract.mjs`
- `rora-frontend/tests/visual/channel-hub-design-studio-authority.spec.ts` (new)
- `rora-frontend/tests/visual/switchboard-responsive-parity.spec.ts`
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-profile-overlay-v1-evidence/a11y-focus-contained-1440.png` (browser evidence refresh)

### Report

- `docs/reports/channel-hub-live-integration-correction-closure-2026-08-02.md` (this file)

## Migration and deployment verdict

No migration was needed or added. No live SQL was run. The installed writer migration is non-causal and remains untouched.

No `Dockerfile`, `.dockerignore`, `railway.json`, Procfile, package manifest, Vite configuration, or Railway setting changed. Both production-layout verification and the Design Studio boundary verifier pass under the repository's Node 22 contract, including exact Node `22.23.2`. The supported deployment remains:

```text
Railway root: /backend-logic
Builder:      Railpack Node auto-detection
Start:        node server.js
```

The earlier Docker recommendation belonged to the pre-migration topology and is no longer applicable.

## Frozen contract parity

The canonical coordinates and sealed digest remain unchanged:

```text
archetype:                     chat_community
recipe:                        channel_hub
recipe version:                1
contract schema:               1.3.0
presentation capability:       1.1.0
contract hash:                 sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c
```

`designStudioR5ChannelHubContract.mjs` certified 38/38: the recorded hash equals the sealed digest, prior bytes are identical, the contract is registered exactly once, and no instance binding was performed. DS-R5 closure and projection suites also remain green.

## Verification ledger

All database proofs used disposable local PostgreSQL infrastructure. No command in this ledger contacted or mutated the production database.

### Expected RED before editing

The new handoff and legacy-transition contracts failed because the canonical helper did not exist, and the new model-read contract failed because `getProfileModerationState` was absent. These failures reproduced the three missing seams before implementation.

### Focused correction proofs

| Command | Result | Claim class |
|---|---:|---|
| `node src/designStudio/__tests__/designStudioRuntimeHandoff.contract.mjs` | 5/5 | source + test |
| `node src/commands/__tests__/channelHubDesignAuthorityTransition.contract.mjs` | 6/6 | source + test |
| `node src/commands/__tests__/designStudioCommand.contract.mjs` | 5/5 | source + test |
| `node src/commands/__tests__/commandRegistry.contract.mjs` | 153/153 | regression |
| `node tests/channelHubProfileModelReadContract.mjs` | 3/3 | source + test |
| `node tests/channelHubProfileProjection.mjs` | 52/52 | source + test |
| `node tests/channelHubProfileAdversarial.mjs` | 41/41 | source + test |
| `node tests/channelHubProfileContractParity.mjs` | 20/20 | regression |
| `node tests/channelHubProfileSave.mjs` | 26/26 | writer regression |
| `node tests/channelHubProfilePgProof.mjs` | 18/18 | disposable PostgreSQL proof |

### Design Studio/backend floor

| Command/suite | Result |
|---|---:|
| `node tests/designStudioBindingLifecycle.mjs` | 13/13 |
| `node tests/designStudioBindingLifecyclePgProof.mjs` | 10/10 |
| `node tests/designStudioR5Ingestion.mjs` | 23/23 |
| `node tests/designStudioR4HttpContract.mjs` | 5/5 |
| `node tests/designStudioProductionIsolation.mjs` | 12/12 |
| `node tests/designStudioRegistryIsolation.mjs` | 12/12 |
| `node tests/designStudioR5ChannelHubContract.mjs` | 38/38 |
| `node tests/designStudioR5Closure.mjs` | 26/26 |
| `node tests/designStudioR5RuntimeProjection.mjs` | 28/28 |
| `node tests/designStudioR3ContractSnapshot.mjs` | 15/15 |
| `npm run verify:production-layout` | PASS; 434 local modules, start/health/SIGTERM and fatal paths |
| `npm run verify:design-studio-boundaries` | PASS; 22 core parity and backend/frontend isolation |
| exact Node `22.23.2` rerun of both verifiers | PASS |

### Profile, Resource, and adjacent backend floor

| Suite | Result |
|---|---:|
| profile model RPC | 1/1 |
| profile read model | 3/3 |
| profile projection | 52/52 |
| profile parity | 20/20 |
| profile adversarial matrix | 41/41 |
| profile save/writer | 26/26 |
| profile PostgreSQL proof | 18/18 |
| Verse Resources core | 127/127 |
| Verse Resources end-to-end | 1/1 |
| private storage | 27/27 |
| Resource moderation | 23/23 |
| channel resource cleanup | 12/12 |
| account manifest | 10/10 |
| account patch | 11/11 |
| account serialization | 24/24 |
| context contracts | 10/10 |
| presentation selection | 8/8 |
| Channel Hub runtime | 7/7 |
| Switchboard adapter schemas | 14/14 |

### Frontend contract floor

| Suite | Result |
|---|---:|
| Command registry | 153/153 |
| Studio Command | 5/5 |
| legacy transition | 6/6 |
| Studio runtime handoff | 5/5 |
| Studio client | 6/6 |
| Studio draft store | 35/35 |
| Studio materialization | 16/16 |
| design control registry | 12/12 |
| design preview registry | 9/9 |
| preset preview | 12/12 |
| profile envelope | 26/26 |
| profile controller | 22/22 |
| profile transport | 3/3 |
| profile request ledger | 17 bounds, 0 failures |
| profile editing | 35/35 |
| Switchboard context mount | 25/25 |
| Switchboard runtime controller | 21/21 |
| Switchboard runtime isolation | 28 runtime modules / 36 dist assets |
| Switchboard view model | 28/28 |

### Browser, build, bundle, and accessibility evidence

| Command/scope | Result | Claim class |
|---|---:|---|
| `npx playwright test tests/visual/channel-hub-design-studio-authority.spec.ts` | 4/4 | browser fixture |
| `npx playwright test tests/visual/channel-hub-profile-p1.spec.ts` (approved P1 scope) | 27/27 | browser fixture |
| `npx playwright test tests/visual/switchboard-responsive-parity.spec.ts --grep <selected four smoke cases>` | 4/4 | browser fixture |
| `npm run build -- --outDir /tmp/rora-frontend-build-final.qVOBAd` | PASS; 2,307 modules | build |
| Studio asset scan | one lazy JS and one lazy CSS asset | bundle |
| scoped ESLint | 0 errors, 4 warnings | static audit |
| backend `node --check` for changed source/new contract | PASS | syntax |
| `git diff --check` | PASS | patch hygiene |

The new live-shell browser contract proves:

- route slug `chatc` still produces exactly one `/verses/151/design-studio/bootstrap` request;
- the successful Bootstrap renders Studio navigation, preview, controls, and Apply UI rather than the authorization tombstone;
- exact eligible desktop and phone shells expose only the new authority;
- wrong-hash and stale-generation cases fail closed without Bootstrap or legacy writes;
- focus remains contained and close restores the launcher;
- there are zero serious or critical axe violations and no horizontal overflow.

The P1 profile browser floor covers self/member/owner/moderator rendering, ready and unavailable states, absent/denied media, dense/long content, phone behavior, focus containment, and axe scans. It is fixture/browser evidence, not a production profile read.

The Switchboard visual file previously hard-coded port `4191` while Playwright's configured Vite server uses `4173`. Changing its harness URL to the configured relative URL fixed the test infrastructure mismatch; the selected desktop/tablet/phone/font smokes pass.

The production build emitted the repository's existing chunk-size warning for large main/vendor chunks. Design Studio remains isolated as `DesignStudioRuntime-BkFHaTQj.js` and `DesignStudioRuntime-SOxFd_Vr.css`; no fixture marker entered the production bundle.

## Fixed, deferred, and audit-mismatch matrix

| Item | Status | Evidence / boundary |
|---|---|---|
| slug replaces numeric Studio ID | Fixed | 5/5 handoff + 4/4 browser |
| exact descriptor validation | Fixed/preserved | rejects string ID, wrong/missing/extra coordinates |
| profile GET selects absent columns | Fixed | exact allowlists + 18/18 PostgreSQL proof |
| profile moderation source | Fixed | canonical `moderation_subject_state` / `verse_profile` |
| Resource failure collapses profile | Fixed | adversarial, Resource, and P1 browser floors |
| legacy/new design coexistence while exactly eligible | Fixed | 6/6 transition + desktop/phone browser |
| stale legacy sheet/reset intent | Fixed | intent gate and materialized-mount browser case |
| runtime safe profile vocabulary drift | Fixed (sweep finding) | production catalog-derived runtime authority |
| Studio dialog lacked an accessible name | Fixed (sweep finding) | shell `aria-label`; axe browser pass |
| Switchboard visual used wrong fixed port | Fixed (sweep finding) | relative harness URL; 4/4 smoke |
| canonical member mute state | Deferred, fail-safe | no production authority exists; mute/unmute omitted rather than guessed |
| two broad `verseNav.jsx` hook dependency warnings | Audit mismatch, not crash-related | existing warning sets remain; scoped lint has zero errors |
| TypeScript Playwright ESLint coverage | Audit mismatch | repository ESLint supplies no matching TS config; specs execute in Playwright |
| main/vendor Vite chunk warning | Existing non-blocking build warning | build passes; Studio remains lazy and isolated |
| live deployed frontend/backend artifact parity | Deferred to canary | no deployment access or action authorized |

All sweep findings capable of reproducing this class of local runtime/build failure are resolved. The remaining items are explicit non-crashing audit gaps or live-certification work, not hidden source failures.

## Production statement

This execution performed no deployment, production read, production write, production SQL, binding inspection, bind, rebind, seal, suspend, or unbind. It did not change Railway or Vercel settings. Local/disposable fixtures cannot certify the deployed SHA, session cookies, live dependency health, or Verse 151 behavior.

The source is ready for the owner's normal review, commit, push, Railway deployment from `/backend-logic`, and Vercel deployment. That statement is not permission to seal Verse 151.

## Exact post-deploy live canary handoff

After the owner reviews, commits, pushes, and Vercel/Railway deploy the correction, perform this separate read-only/live sequence for Verse 151:

1. Confirm `/health` reports the reviewed backend SHA and healthy dependencies.
2. Confirm the deployed frontend SHA/artifact corresponds to the reviewed correction.
3. Inspect only the five safe `recipeState.design_studio` fields.
4. Launch Design Studio and prove exactly one `GET /verses/151/design-studio/bootstrap` returns `200`, `design_studio_bootstrap_v1`, and the exact final hash.
5. Confirm Studio navigation, previews, compatible controls, and Apply bar render.
6. Confirm no legacy Customize Design Command, desktop button, mobile drawer button, sheet, or direct stale-intent path remains reachable while eligible.
7. Open owner and permitted-member profiles and confirm viewer-safe `200` envelopes.
8. Confirm absent/unavailable media degrades locally.
9. Only in a separately authorized canary operation, certify Studio dry-run, Apply, reload, history, conflict/replay, and rollback.

Keep Verse 151 in `TESTING` until every canary check passes. Sealing is a later explicit owner operation. Do not rebind Verse 151. Do not unbind it as a workaround.

