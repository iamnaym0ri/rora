# Variant Layer Phase 4A-R1A — Channel Hub Contracts, Semantic State, and Rollout Seam Report

Date: 2026-07-21

Lane: R1A Codex contracts/semantic-state/rollout only

Implementation commit: `2fb4214056fa6d1cd14feb3f4463a7b075f96318`

Production mutation/deployment: none

## 1. Executive verdict — GREEN

R1A is GREEN. The Channel Hub now has a versioned, pure semantic-state contract; a fail-closed operational presentation resolver; an internal compare-and-swap recipe-instance writer; a sanitized public `presentationKey`; deterministic fixture vocabulary; bounded frontend and backend adapter contracts; and an honest client/server send-idempotency reservation. The implementation is dormant: it does not render Switchboard, add the R2 wall endpoint, modify router behavior, create a migration, set an environment flag, touch production data, or expose an owner layout control. [`TEST_VERIFIED`, `DB_PROOF_VERIFIED`, `CONTRACT_LOCKED`]

No unresolved authority question blocks the R1B deterministic-fixture lane. R1B and R2 remain director-authorized future lanes; this report does not self-authorize either.

## 2. Baseline branch/SHA and dirty-worktree classification

- Branch at start: `main`. [`SOURCE_VERIFIED`]
- Starting SHA: `eff5ff2699d8b3672152c5fb12f1a90d2d8da305`, exactly the R0-audited SHA. [`SOURCE_VERIFIED`]
- Security/R0 lineage: `git merge-base --is-ancestor` returned success for `30e6433c`, `d3991ec3`, and `eff5ff2699d8b3672152c5fb12f1a90d2d8da305` against the implementation commit. [`SOURCE_VERIFIED`]
- Implementation SHA: `2fb4214056fa6d1cd14feb3f4463a7b075f96318`. [`SOURCE_VERIFIED`]

Pre-existing, user-owned modified files, preserved and not staged:

- `docs/instructions.md`
- `docs/parking2.md`
- `docs/parking3.md`
- `docs/parkingLot.md`

Pre-existing, user-owned untracked evidence, preserved and not staged:

- `docs/reports/self-verse-variant-layer/phase-03-final-post-deployment-confirmation.md`
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-production-security-closure-live-certification.md`
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r0-architecture-security-gate-report.md`
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-recon-evidence/`
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-security-authority-preproduction-report.md`
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-total-recon-packet.md`

R1A-owned product, contract, and test paths were staged explicitly. No broad `git add .`/`git add -A`, cleanup, formatting, or rewrite touched user-owned work. [`SOURCE_VERIFIED`]

## 3. Master packet and prior reports read

The following sources were read completely before implementation:

- `AGENTS.md`
- `docs/parking3.md` — R1A execution brief
- `docs/instructions.md` — master packet with `doc_key: variant_layer_phase_04a_channel_hub_switchboard_redesign_master_packet`
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r0-architecture-security-gate-report.md`
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-total-recon-packet.md`
- `docs/blueprint.md`
- `docs/variant-layer-docs/variantContext.md`
- `docs/variant-layer/DECISIONS.md`
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-security-authority-preproduction-report.md`
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-production-security-closure-live-certification.md`

The R0 authority map, rollout recommendation, control-truth ledger, semantic-state recommendation, wall contract, file ownership, findings, and deferrals were treated as binding. [`SOURCE_VERIFIED`]

## 4. Authorized scope and non-actions

Implemented in R1A:

- Channel-Hub-only semantic-state schema, codec, resolver, history intent, resume adapter, and memory-draft adapter.
- Per-instance Channel Hub presentation resolver and independent global kill-switch reader.
- Internal operational writer at the recipe-instance single-writer boundary.
- Sanitized public recipe-state projection.
- R1B fixture vocabulary and presentation-facing adapter validators.
- R2 Zod adapter schemas, including the wall-summary target shape.
- Client and server send retry/idempotency reservation for R4.
- Focused contracts, disposable PostgreSQL CAS proof, relevant regressions, syntax, lint, and build verification.

Explicit non-actions:

- No Switchboard UI, living-node wall, alternate layout, stage, panes, dock behavior, or Command shell.
- No wall-summary route/controller/service/query, browser polling, batching implementation, index, or R2 performance claim.
- No edit to `verseNav.jsx`, shared router integration, browser history interception, or production Channel Hub CSS.
- No chat send route/model/idempotency implementation and no retry control enabled.
- No Config Core/layout-profile mutation, owner-facing selector, second configuration authority, new role, grant, inbox, reaction, mute, or slow-mode behavior.
- No SQL migration, production SQL, production database read/write, deployment, push, or environment-value change.

[`SOURCE_VERIFIED`, `CONTRACT_LOCKED`]

## 5. Pre-edit source inventory and answers to §5 questions

### Implementation inventory

| Concern | Existing source truth | R1A disposition |
|---|---|---|
| Recipe-instance schema | `backend-logic/scripts/sql/2026-07-15_variant_layer_phase3_gate_h_prereq_verse_recipe_instances_schema_source.sql`; `runtime_flags jsonb NOT NULL DEFAULT '{}'::jsonb`; one-active-instance partial unique index | Reused; no schema change |
| Recipe-instance writer | `backend-logic/verseArch/services/recipeInstanceService.js` declares and implements the single writer | Extended in place with an internal operational writer |
| Active instance read | `getActiveRecipeInstanceForVerse`, selecting `runtime_flags` | Reused and dependency-injected in tests |
| Public recipe state | `getVerseRecipeStateHandler` in `backend-logic/verseArch/verseService.js` | Added one backend-resolved top-level `presentationKey` |
| Old public serializer | Local `summarizeRecipeInstance` exposed raw `runtime_flags` | Replaced by `summarizeRecipeInstanceForPublic` |
| Rollout conventions | `backend-logic/verseArch/configCore/rolloutFlags.js`; explicit `1`, `true`, `on`; boolean-only health projection | Mirrored in a separate Channel Hub reader; did not overload Config Core flags |
| Current Channel Hub selection | Local room/channel state and `/messages`; no stable room/channel URL | Defined isolated `?room=<id>&channel=<id>` contract only |
| Current back behavior | `verseNav.jsx` intercepts `popstate` and can trap Back | New history contract explicitly returns `trapBack:false`; legacy file untouched |
| Presence | Authorized `/chat/active` plus heartbeat/service resolver | Backend adapters identify `source:"chat_active"`; no new presence authority |
| Send path | Current send has no stable action key or authoritative duplicate suppression | Reservation only; no R4 implementation claim |
| Validation | Backend uses Zod; frontend has pure executable `.contract.mjs` conventions and no Zod dependency | Backend Zod schemas plus dependency-free frontend validators |

### Mandatory questions answered

1. **Can `runtime_flags` hold the bounded object without schema change?** Yes. It is non-null JSONB with `{}` default and already belongs to the recipe instance. The exact persisted value is `runtime_flags.presentation.channel_hub = "switchboard_v2"`. [`SOURCE_VERIFIED`]
2. **Can unrelated JSON fields be preserved atomically/idempotently?** Yes. The new model issues an exact JSONB compare-and-swap guarded by instance ID, Verse ID, `recipe_key`, `status`, and the previously read JSONB value. A loser re-reads and re-merges rather than overwriting a concurrent winner. Unit/source proof and a real disposable PostgreSQL proof passed. [`TEST_VERIFIED`, `DB_PROOF_VERIFIED`]
3. **Which layer is the single writer?** `backend-logic/verseArch/services/recipeInstanceService.js`. The mutation was added there; no second table writer or HTTP route was added. [`SOURCE_VERIFIED`]
4. **Was raw `runtime_flags` public, and did a legitimate client consume it?** It was serialized by the recipe-instance summary used in create, migration, and recipe-state responses. Repository-wide consumer inventory found no frontend/test consumer of `recipe_instance.runtime_flags`; existing clients consume supported recipe/setup/read/pin/access fields. Raw flags were therefore removed from the public summary as required. [`SOURCE_VERIFIED`]
5. **Where can `presentationKey` be added safely?** At the top level of `getVerseRecipeStateHandler`, after the backend reads the active instance and resolves the kill switch. The client receives no persisted/internal flags. [`SOURCE_VERIFIED`, `TEST_VERIFIED`]
6. **Which flag pattern owns the emergency kill switch?** A new independent `CHANNEL_HUB_SWITCHBOARD_ENABLED` reader mirrors current explicit truth conventions and boolean-only health exposure. It does not join Phase 3 Config Core safety flags. [`SOURCE_VERIFIED`, `CONTRACT_LOCKED`]
7. **Can semantic state remain isolated?** Yes. All semantic modules/tests are under `rora-frontend/src/blocks/features/channel-hub/contracts/`; `verseNav.jsx` and shared routing remain untouched. [`SOURCE_VERIFIED`, `TEST_VERIFIED`]

## 6. Semantic-state contract and decisions

Implemented path: `rora-frontend/src/blocks/features/channel-hub/contracts/semanticState.js`.

Implemented symbols include `HUB_SEMANTIC_STATE_VERSION`, `createHubFloorState`, `parseHubUrlCandidate`, `serializeHubUrlTarget`, `resolveHubSemanticState`, `transitionHubTarget`, `validateHubSemanticState`, `decideHubHistoryTransition`, `createHubResumeStorageAdapter`, and `createHubDraftMemoryAdapter`. [`CONTRACT_LOCKED`]

The version-1 state retains the R1A logical shape: `verseId`, `view`, `primary`, `entry`, `resume`, and the inactive `dock`. Validation rejects stale versions, unknown top-level/state fields, invalid modes/reasons/IDs, mismatched channel/resume targets, malformed message anchors, content-bearing additions, and any non-inactive dock. [`TEST_VERIFIED`]

Authority is explicitly split:

- URL/cache/fixture values are untrusted candidates.
- `authorizeTarget` is injected and must call the existing server-authority resolver at integration time.
- A result is accepted only when `authorized === true` and returned Verse/room/channel IDs exactly match the candidate.
- Server errors, unknown denial reasons, mismatches, and malformed candidates fail to bounded content-free reasons.

Resolution precedence is deterministic: exact authorized deep link, then separately authorized resume pointer, then first-entry floor. Missing, archived, cross-Verse, private-denied, malformed, and unavailable targets cannot contribute names, content, policy details, or arbitrary error strings to state. [`TEST_VERIFIED`]

## 7. URL/history/resume/draft/reply/scroll/dock contract

- Canonical route remains `/messages`; R1A reserves only `?room=<positive-id>&channel=<positive-id>`.
- Names, slugs, message text, drafts, profiles, policy details, and private labels are never serialized into the URL.
- User channel navigation maps to `push`; invalid-target canonicalization/hydration maps to `replace`; history traversal and global exit map to no write.
- Every history decision declares `trapBack:false` and `allowGlobalExit:true`.
- Resume storage key is `rora:channel-hub:v1:resume:u<userId>:v<verseId>` and stores only version/room/channel IDs.
- Resume IDs must pass server reauthorization before becoming resolved state.
- Drafts are memory-only in R1A and scoped to exact user/Verse/channel; the persistence adapter cannot receive draft content.
- Reply target, scroll anchor, and pending jump survive only when their stored room/channel exactly matches the authorized target; denial or target change clears all three.
- Dock remains exactly `{status:"inactive", target:null}`.
- The legacy `verseNav.jsx` presentation and its current behavior were not edited or wired to these contracts.

[`CONTRACT_LOCKED`, `TEST_VERIFIED`]

## 8. Presentation selection resolver and kill-switch contract

Implemented path: `backend-logic/verseArch/channelHub/presentationSelection.js`.

Canonical values:

- Resolved legacy: `channel_hub_legacy`
- Resolved candidate: `channel_hub_switchboard_v2`
- Persisted allowlisted value: `switchboard_v2`
- Environment key: `CHANNEL_HUB_SWITCHBOARD_ENABLED`

`resolveChannelHubPresentation` returns `null` for missing, inactive, predefined, or non-Channel-Hub lanes so existing non-Switchboard behavior remains unchanged. For an exact active Channel Hub instance, global off always returns legacy; global on plus the exact persisted key returns Switchboard; missing/null/malformed/unknown values return legacy. Two active fixtures resolve independently. [`TEST_VERIFIED`]

`channelHubSwitchboardEnabled` accepts only the repository-conventional explicit values `1`, `true`, and `on` after case/whitespace normalization. Missing, empty, `0`, `false`, `yes`, `enabled`, or arbitrary values remain off. No deployed value was set. [`TEST_VERIFIED`]

`channelHubPresentationFlagsSnapshot` exposes only `{switchboardEnabled, safeDefault}` through `/health`; it never exposes the raw environment value. [`TEST_VERIFIED`]

## 9. Operational writer and concurrency/idempotency proof

Implemented boundary: `backend-logic/verseArch/services/recipeInstanceService.js`.

Implemented symbols:

- `makeRecipeInstancePresentationModel`
- `makeRecipeInstancePresentationWriter`
- `RecipeInstancePresentationError`
- `setChannelHubPresentationForVerse`
- `clearChannelHubPresentationForVerse`

The writer is deliberately not routed. It requires the exact internal operator contract, `confirm:true`, a positive Verse ID, an active `recipe_key=channel_hub` instance, and either exact `switchboard_v2` or explicit clear. It changes only `runtime_flags`, emits bounded logger/audit fields, and never logs or audits the raw flag object. [`SOURCE_VERIFIED`, `TEST_VERIFIED`]

Concurrency algorithm:

1. Read the exact active instance.
2. Purely merge or clear only `presentation.channel_hub`.
3. Return unchanged for an identical result.
4. Update where `id`, `verse_id`, `recipe_key`, `status`, and the complete expected JSONB value still match.
5. If no row returns, re-read and retry from fresh state, up to four attempts.
6. Return a typed concurrent-update error rather than perform stale overwrite.

`backend-logic/tests/channelHubPresentationCasPgProof.mjs` booted PostgreSQL 18.4 in a disposable `/tmp` cluster and proved that a stale writer loses, a fresh retry preserves a concurrent sibling key, clear preserves unrelated/sibling metadata, cross-instance/wrong-recipe predicates prevent writes, and canonical builder config/revision remain unchanged: 5/5 passed. [`DB_PROOF_VERIFIED`]

No room, channel, message, resource, membership, recipe identity, builder config, or Config Core revision write exists in this seam. [`SOURCE_VERIFIED`, `TEST_VERIFIED`, `DB_PROOF_VERIFIED`]

## 10. Public projection and compatibility inventory

`summarizeRecipeInstanceForPublic` replaces the previous local serializer at all three public call sites: Verse creation response, recipe-migration response, and recipe-state response. It preserves supported instance identity/version/status/design/drift/seed-count fields and omits `runtime_flags` plus the already-omitted large source snapshots. [`SOURCE_VERIFIED`]

`getVerseRecipeStateHandler` now initializes `presentationKey:null` and derives the resolved value through `projectRecipeStatePresentation(instance)`. Arbitrary root/nested flags and sentinel values are absent from serialized contract tests. [`TEST_VERIFIED`]

Repository inventory found no legitimate client consumer of raw `recipe_instance.runtime_flags`. Removing that internal field is the brief-required sanitation, while adding a nullable top-level field is backward-compatible for current object consumers. No client can write or choose the resolved key. [`SOURCE_VERIFIED`, `INFERRED`]

## 11. R1B fixture vocabulary and exact import paths

R1B should import only from the following frontend contract barrel or its direct modules; no live service internal is required:

- Barrel: `rora-frontend/src/blocks/features/channel-hub/contracts/index.js`
- Fixture vocabulary: `rora-frontend/src/blocks/features/channel-hub/contracts/fixtureVocabulary.js`
  - `HUB_FIXTURE_VOCABULARY`
  - `HUB_DENSE_FIXTURE_MINIMUMS`
  - `validateHubFixtureDescriptor`
  - `HUB_MINIMAL_FIXTURE_EXAMPLES`
- Presentation adapter validation: `rora-frontend/src/blocks/features/channel-hub/contracts/adapterContracts.js`
  - `HUB_ADAPTER_KIND`
  - `HUB_ACTION_INTENT`
  - `HUB_CONTROL_TRUTH`
  - `validateHubAdapterEnvelope`
  - `validateHubActionIntent`
  - `validateHubControlDescriptor`
  - `HUB_ADAPTER_EXAMPLES`
- Semantic fixtures/navigation expectations: `rora-frontend/src/blocks/features/channel-hub/contracts/semanticState.js`
- Retry/failure fixture expectations: `rora-frontend/src/blocks/features/channel-hub/contracts/sendRetryContract.js`

Every required load, content, actor, channel, network/state, navigation, control-truth, responsive, and presentation axis is representable. Dense minimums are 30 channels, 500 messages, and 200 members. Responsive/presentation labels are explicitly fixture metadata and are rejected if inserted into runtime adapter payloads. Fixtures must retain `fixtureOnly:true`. [`CONTRACT_LOCKED`, `TEST_VERIFIED`]

## 12. R2 adapter schema handoff

R2 backend imports:

- Barrel: `backend-logic/verseArch/channelHub/contracts/index.js`
- Main schema: `backend-logic/verseArch/channelHub/contracts/switchboardAdapterSchemas.js`
- Primary exports:
  - `switchboardWallSummarySchema`
  - `switchboardReadableChannelSummarySchema`
  - `switchboardLockedChannelSummarySchema`
  - `switchboardStageAdapterSchema`
  - `switchboardPeopleAdapterSchema`
  - `switchboardPresenceAdapterSchema`
  - `switchboardMaterialAdapterSchema`
  - `switchboardReferencesAdapterSchema`
  - `switchboardCommandAdapterSchema`
  - `switchboardActionIntentSchema`
  - `switchboardControlSchema`
  - `switchboardAdapterSchema`
  - `parseSwitchboardAdapter`

The wall schema locks Verse/room/channel identity, bounded latest-message projection, unread count, authorized presence count/member minis, safe HTTP(S) preview metadata, policy/posting state, activity time, generated time, and bounded cursor freshness. Private-denied channels can be omitted. The optional locked placeholder accepts only `access`, channel ID, and room ID; strict validation rejects name, slug, topic, latest message, author, presence, unread, media, resource, reference, raw URL, or authority fields. [`CONTRACT_LOCKED`, `TEST_VERIFIED`]

PEOPLE distinguishes membership from `activePresence`; presence identifies the existing `chat_active` source; MATERIAL/REFER carry bounded projections and typed targets; Command accepts only `provider:"universal_command"` and typed deep-link intents. No adapter field grants authority. No endpoint, query, batching, polling, or R2 performance implementation exists yet. [`CONTRACT_LOCKED`]

## 13. Send retry/idempotency contract disposition

Client reservation: `rora-frontend/src/blocks/features/channel-hub/contracts/sendRetryContract.js`.

Server reservation: `backend-logic/verseArch/channelHub/contracts/sendIdempotencySchemas.js`.

Both lock version 1, a UUID `actionKey`, exact positive Verse/room/channel target, bounded body, exact-channel UUID reply target, and at most one client-identified attachment. Retry is permitted only from failed local state and returns the same action key, target, reply, and attachment identities. Discard returns explicit local `discarded` state and never pretends success. [`CONTRACT_LOCKED`, `TEST_VERIFIED`]

The server receipt distinguishes `created`, `duplicate`, and `failed`. Created/duplicate receipts require a message ID and cannot be retryable; failed receipts cannot claim a message ID. This is an interface only. The current chat route/model still lacks an authoritative unique action-key store and duplicate suppression. R4 must implement that at the write boundary before exposing retry as real. [`SOURCE_VERIFIED`, `CONTRACT_LOCKED`, `UNVERIFIED` for future R4 behavior]

## 14. Test ledger with exact commands/results

All passing commands ran from `/home/iamnaym0ri/projects/rora` unless a working directory is stated.

### Focused R1A contracts

| Command | Result | Evidence |
|---|---|---|
| `node backend-logic/tests/channelHubPresentationSelectionContract.mjs` | PASS — 17/17 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubSwitchboardAdapterSchemasContract.mjs` | PASS — 14/14 | `TEST_VERIFIED` |
| `node rora-frontend/src/blocks/features/channel-hub/contracts/__tests__/semanticState.contract.mjs` | PASS — 15/15 | `TEST_VERIFIED` |
| `node rora-frontend/src/blocks/features/channel-hub/contracts/__tests__/adapterFixtureSend.contract.mjs` | PASS — 12/12 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubPresentationCasPgProof.mjs` | PASS — 5/5 in disposable PostgreSQL 18.4 | `DB_PROOF_VERIFIED` |

### Recipe-instance, Channel Hub, security, identity, and Resource regressions

| Command | Result | Evidence |
|---|---|---|
| `node --env-file=backend-logic/.env backend-logic/tests/recipeInstanceHelpers.mjs` | PASS — 35/35; pure helpers, no database request | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubRuntimeContract.mjs` | PASS — 7/7 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubPhase2Contracts.mjs` | PASS — 16/16 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubPhase3Contracts.mjs` | PASS — 51/51 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubSecurityAuthorityContract.mjs` | PASS — 14/14 | `TEST_VERIFIED` |
| `./backend-logic/node_modules/.bin/vitest run backend-logic/tests/channelHubAccountRoutes.test.mjs backend-logic/tests/channelHubAuthorityHandlers.test.mjs backend-logic/tests/channelHubMemberModeration.test.mjs` | PASS — 3 files, 75/75 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubAccountSerialization.mjs` | PASS — 24/24 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubModerationServiceContracts.mjs` | PASS — 8 cases | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubSecurityAuthorityPgProof.mjs` | PASS — 5/5, 47 direct role-operation denials, disposable PostgreSQL | `DB_PROOF_VERIFIED` |
| `node backend-logic/tests/verseResourcesContract.mjs` | PASS — 125/125 | `TEST_VERIFIED` |
| `node backend-logic/tests/verseResourcesEndToEndContract.mjs` | PASS — 1/1 | `TEST_VERIFIED` |
| `node backend-logic/tests/verseResourceModerationContract.mjs` | PASS — 23/23 | `TEST_VERIFIED` |
| `node backend-logic/tests/verseResourcePrivateStorageContract.mjs` | PASS — 27/27 | `TEST_VERIFIED` |

### Command and Variant Layer regressions

| Command | Result | Evidence |
|---|---|---|
| `node rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs` | PASS — 153/153 | `TEST_VERIFIED` |
| `node rora-frontend/src/commands/__tests__/channelResources.contract.mjs` | PASS — 15/15 | `TEST_VERIFIED` |
| `node rora-frontend/src/commands/__tests__/verseResources.contract.mjs` | PASS — 34/34 | `TEST_VERIFIED` |
| `node backend-logic/tests/variantLayerMutationCommandRegistryContract.mjs` | PASS — 17/17 | `TEST_VERIFIED` |
| `node backend-logic/tests/variantLayerConfigCoreOfflineContract.mjs` | PASS — 104/104 | `TEST_VERIFIED` |
| `node --env-file=backend-logic/.env backend-logic/tests/variantLayerClientInvalidationContract.mjs` | PASS — 19/19; fixture/local assertions, no database request | `TEST_VERIFIED` |
| `./backend-logic/node_modules/.bin/vitest run backend-logic/tests/runtimeControlsRealtime.test.mjs` | PASS — 4/4 | `TEST_VERIFIED` |
| `node --env-file=backend-logic/.env backend-logic/tests/variantLayerOperationalHardeningContract.mjs` | PASS — 5/5 | `TEST_VERIFIED` |
| `node --env-file=backend-logic/.env backend-logic/tests/variantLayerGateHRecipeMigrationContract.mjs` | PASS — 16/16 | `TEST_VERIFIED` |
| `node backend-logic/tests/variantLayerRuntimeProjectionContract.mjs` | PASS — 12/12 | `TEST_VERIFIED` |
| `node backend-logic/tests/variantLayerWriterCutoverContract.mjs` | PASS — 14/14 | `TEST_VERIFIED` |
| `node --env-file=backend-logic/.env backend-logic/tests/variantLayerProjectionRepairContract.mjs` | PASS — 4/4 | `TEST_VERIFIED` |

### Static/build gates

| Command / working directory | Result | Evidence |
|---|---|---|
| `npm run check:syntax` / `backend-logic` | PASS | `TEST_VERIFIED` |
| `./node_modules/.bin/eslint src/blocks/features/channel-hub/contracts/*.js src/blocks/features/channel-hub/contracts/__tests__/*.mjs` / `rora-frontend` | PASS, no output | `TEST_VERIFIED` |
| `npm run build` / `rora-frontend` | PASS — 2,105 modules | `TEST_VERIFIED` |
| `git diff --cached --check` before implementation commit | PASS, clean | `SOURCE_VERIFIED` |

The frontend build retained two pre-existing CSS comment parse warnings and existing large-chunk warnings; no R1A CSS or build configuration changed. Negative security/resource fixtures emitted their expected logger warnings/errors while their assertions passed.

Invocation corrections:

- Initial invocations of four environment-sensitive offline tests without `--env-file` stopped at module initialization on missing `SUPABASE_URL` and ran zero assertions. Each was rerun with the established `--env-file=backend-logic/.env` harness and passed; imports initialized a client but the tests issued no production database request. [`UNVERIFIED` initial invocation; `TEST_VERIFIED` corrected invocation]
- The first CAS proof attempt could not bind a localhost socket inside the restricted sandbox and ran zero assertions. The approved rerun used only a disposable local PostgreSQL cluster and passed 5/5; the orphaned temporary directory from the blocked attempt was removed. [`UNVERIFIED` initial invocation; `DB_PROOF_VERIFIED` corrected invocation]

## 15. Files changed and ownership classification

R1A implementation commit contains only these owned paths:

- Existing bounded integrations:
  - `backend-logic/server.js`
  - `backend-logic/verseArch/services/recipeInstanceService.js`
  - `backend-logic/verseArch/verseService.js`
- New backend contracts:
  - `backend-logic/verseArch/channelHub/presentationSelection.js`
  - `backend-logic/verseArch/channelHub/contracts/index.js`
  - `backend-logic/verseArch/channelHub/contracts/sendIdempotencySchemas.js`
  - `backend-logic/verseArch/channelHub/contracts/switchboardAdapterSchemas.js`
- New backend tests/proofs:
  - `backend-logic/tests/channelHubPresentationSelectionContract.mjs`
  - `backend-logic/tests/channelHubPresentationCasPgProof.mjs`
  - `backend-logic/tests/channelHubSwitchboardAdapterSchemasContract.mjs`
- New frontend contracts/tests:
  - `rora-frontend/src/blocks/features/channel-hub/contracts/index.js`
  - `rora-frontend/src/blocks/features/channel-hub/contracts/semanticState.js`
  - `rora-frontend/src/blocks/features/channel-hub/contracts/fixtureVocabulary.js`
  - `rora-frontend/src/blocks/features/channel-hub/contracts/adapterContracts.js`
  - `rora-frontend/src/blocks/features/channel-hub/contracts/sendRetryContract.js`
  - `rora-frontend/src/blocks/features/channel-hub/contracts/__tests__/semanticState.contract.mjs`
  - `rora-frontend/src/blocks/features/channel-hub/contracts/__tests__/adapterFixtureSend.contract.mjs`

This report is the only R1A report path outside that implementation commit. All prior reports, evidence, parking files, and master-packet edits remain user-owned and untouched. [`SOURCE_VERIFIED`]

## 16. Local commit ledger and no-push statement

- `2fb4214056fa6d1cd14feb3f4463a7b075f96318` — `feat(channel-hub): lock R1A contracts and rollout seam` — 17 explicitly staged R1A implementation/test paths.
- This report is isolated for a report-only commit after finalization; its commit SHA is intentionally not self-referentially embedded in the report.
- No commit was amended, squashed, or rebased.
- No branch or commit was pushed.

[`SOURCE_VERIFIED`]

## 17. Deviations from R0/master packet

No authority or scope deviation occurred. Bounded implementation choices within R0's allowed refinement:

- Chose Channel-Hub-scoped `/messages?room=<id>&channel=<id>` because the current router already owns `/messages` and has no stable room/channel deep link.
- Chose memory-only draft storage, the least-persistent allowed interpretation of memory/session-only.
- Used dependency-free frontend validators because the frontend has no Zod dependency; used existing backend Zod for R2/server schemas.
- Used exact JSONB compare-and-swap through the existing Supabase/PostgREST model boundary instead of adding a migration/RPC. A local PostgreSQL proof locks JSONB equality/concurrency semantics.
- Added `presentationKey` at recipe-state top level, matching the brief example, while omitting raw flags from every public recipe-instance summary.
- Reserved both client and server idempotency schemas so R4 has a truthful cross-boundary contract without changing the current send path.

[`SOURCE_VERIFIED`, `CONTRACT_LOCKED`]

## 18. Findings by severity

### Fixed

- **P1 / `R0-ROLL-01`:** bounded per-instance presentation selection, safe global kill, and reversible writer now exist. [`TEST_VERIFIED`, `DB_PROOF_VERIFIED`]
- **P1 public-boundary exposure:** raw `runtime_flags` no longer appears in supported public recipe-instance projections; only resolved `presentationKey` is exposed in recipe state. [`TEST_VERIFIED`]
- **P2 semantic continuity contract:** URL/resume/first-entry/fallback/transient/dock/history ownership is versioned and deterministic. [`TEST_VERIFIED`]
- **P2 handoff ambiguity:** R1B fixture axes and R2 adapter shapes now have exact importable contracts. [`CONTRACT_LOCKED`]

### Partially fixed

- None inside the authorized R1A implementation boundary.

### Deferred by phase

- R2 wall endpoint, batching, query/index plan, one-refresh ownership, and live presence aggregation.
- R3 Switchboard render integration, router/history behavior, accessibility, and responsive UI.
- R4 authoritative action-key persistence/uniqueness, duplicate suppression, composer/retry/attachment behavior.
- R5+ control execution, panes, moderation/Resource adaptations, and universal Command integration.

### Audit mismatch continuity

- The prior historical moderation assertion expecting removed `verse_chat_messages.verse_id` remains an audit mismatch, not a production/schema change. Current moderation and authority contracts passed; R1A did not rewrite unrelated historical evidence.
- Existing frontend CSS comment/chunk warnings remain build debt and are unrelated to the new pure contract modules.

No new P0/P1 authority bypass, data-isolation failure, dual configuration authority, or unsafe rollback behavior was found. [`TEST_VERIFIED`]

## 19. Residual risks and deferred security ledger continuity

- Gate K's authenticated production matrix remains explicitly deferred post–Variant Layer/pre-external-user. It is not relabeled GREEN by R1A.
- The PostgREST filter shape is unit-locked and PostgreSQL JSONB compare-and-swap semantics are database-proven locally, but no live production writer invocation was attempted. Production operational use remains a separately controlled rollout action.
- No current repository client consumes raw `runtime_flags`; unknown out-of-repository consumers cannot be proven and must use the new supported `presentationKey` contract.
- R2 must still prove private-channel omission, batching, pagination, freshness, bounded presence/member minis, and production-shaped query/index performance.
- R3 must integrate the server-resolved key at one branch only and retain global Exit without the current Back trap.
- R4 must add authoritative duplicate suppression before changing Retry from honestly unavailable to real.
- Existing security-authority, Resource, moderation, membership/subaccount, and Command ownership remain the only action authorities; adapter intents cannot grant permission.

[`SOURCE_VERIFIED`, `INFERRED`, `UNVERIFIED` where future-phase behavior is named]

## 20. Rollback posture

Operational rollback does not mutate canonical or transactional data:

1. Unset, invalidate, or explicitly disable `CHANNEL_HUB_SWITCHBOARD_ENABLED`; all selected active Channel Hub instances resolve to legacy immediately.
2. Or call the internal clear operation for a cohort instance; only `runtime_flags.presentation.channel_hub` is removed, with unrelated flags preserved.
3. Code rollback can revert implementation commit `2fb4214056fa6d1cd14feb3f4463a7b075f96318`; no schema/data rollback is required because R1A created no migration and changed no production row.

Global kill and clear-to-legacy were unit-tested; clear preservation and canonical-config non-mutation were also proven in disposable PostgreSQL. [`TEST_VERIFIED`, `DB_PROOF_VERIFIED`]

## 21. Exact R1B recommendation and final gate statement

Recommend that the director may authorize the R1B Opus deterministic-fixture and visual-acceptance lane against the exact frontend imports in §11 and immutable implementation SHA `2fb4214056fa6d1cd14feb3f4463a7b075f96318`.

R1B must remain fixture/harness-only under its own brief: synthetic `FIXTURE_ONLY` data, no live service internals, no runtime authority from fixture role/control labels, and no assumption that R2/R3/R4 behavior already exists. R2 is not authorized by this recommendation.

R1A GREEN — recommend authorizing the R1B Opus deterministic-fixture and visual-acceptance lane against the locked contract imports in §11.
