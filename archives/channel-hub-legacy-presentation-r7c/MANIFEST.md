# Retired Channel Hub Presentation Archive

Status: unsupported historical source artifact; non-runtime

Retirement date: 2026-07-24

Former runtime identity: `channel_hub_legacy`

Replacement: `channel_hub_switchboard_v2`

## Purpose and provenance

This archive preserves the last deployed source composition that could render
the retired Channel Hub interface before Phase 4A-R7C made Switchboard the
repository-canonical presentation.

- Last active repository commit: `e250d109c4f1936e8a79e7427d9c6b25186c24e7`
- Commit date: `2026-07-24T01:22:36-07:00`
- Commit subject: `channel-hub reconstruction complete`
- Source worktree: `/home/iamnaym0ri/projects/rora`
- Worktree state when captured: commit above plus a user-owned modification to
  `docs/parking3.md`; that documentation file is not part of the artifact.
- Artifact:
  `channel-hub-legacy-presentation-e250d109.tar.gz`
- Artifact SHA-256:
  `108e78d1b5210935cb908707a89f83d03593d601b0f57da016a1026f4353c8aa`
- Inventory count: 35 files

The package was created from explicit repository-relative paths before the
R7C runtime edits. It contains source and synthetic test definitions only.

## Archive location and runtime exclusion

The repository already had an external archive convention at
`/home/iamnaym0ri/projects/rora-archives`, but that directory is not a Git
worktree and repository documentation does not establish an independent
backup or retention guarantee. It was therefore not safe as the sole copy.

This top-level repository archive was selected because it becomes durable with
the reviewed R7C commit while remaining outside:

- `rora-frontend/`, including Vite source, public inputs, tests, and package
  discovery;
- `backend-logic/`, including the Node service, tests, SQL, and package
  discovery;
- every package root and deployment input currently used by the repository.

The artifact has no `package.json`, module entrypoint, executable restoration
script, or production import edge. Application source must never import from
this directory.

## Ownership census

The archived paths have these R7C classifications:

- `RETIRED_CHANNEL_HUB_PRESENTATION`
  - `rora-frontend/src/layout.jsx` (`ChatHubLayout` snapshot)
  - `rora-frontend/src/verse-channel-hub.css`
  - legacy Channel Hub composition blocks: `chatroomRailBlock.jsx`,
    `channelListBlock.jsx`, `verseStripBlock.jsx`, `memberListBlock.jsx`,
    `suggestedChannelsBlock.jsx`, `channelTopTabsBlock.jsx`,
    `channelPillsBlock.jsx`, `bottomTabsBlock.jsx`, and
    `verseDrawerBlock.jsx`
- `ROLLOUT_ONLY_AUTHORITY`
  - backend and frontend `presentationSelection.js` snapshots
  - the presentation writer/CAS portion of `recipeInstanceService.js`
  - the retired health exposure in `server.js`
- `HISTORICAL_TEST_ONLY`
  - the archived presentation selector/CAS/backend-fixture tests
  - archived presentation/runtime frontend contracts and representative
    R3B–R6A visual tests
- `PINNED_LEGACY_REQUIRED`
  - the live compatibility reachability represented by `Verse.jsx`,
    `layout.jsx`, `blockPayload.js`, and the old composition blocks must remain
    available only to explicitly non-eligible protected lanes while pinned
    legacy Verses exist
- `SHARED_RUNTIME_PRIMITIVE`
  - `channelStageBlock.jsx`, `ownerSetupBlock.jsx`,
    `restrictedComposerBlock.jsx`, and `channelEmptyStateBlock.jsx` have shared
    or canonical consumers and were captured only to document the historical
    composition; they are not retired authorities
- `PREDEFINED_REQUIRED`
  - shared `Verse.jsx`, `layout.jsx`, and `blockPayload.js` behavior for
    predefined Verses remains live and unchanged

No `UNKNOWN` ownership item remained at archive time.

## Architectural dependencies

The retired composition depended on the shared Verse provider and navigation
owners, compiler-emitted `chat_hub` regions, the central block registry,
`ChatBlock`, Resource/pin surfaces, Command/overlay owners, and the same
backend room/channel/message services used elsewhere. Those shared systems are
not copied wholesale into this artifact.

The live source retains the smallest compatibility surface needed for pinned
legacy and predefined behavior. Active recipe-backed Channel Hubs are barred
from that surface by the R7C presentation branch.

## Known limitations and retirement reason

The retired interface was built before the Switchboard reconstruction and did
not embody the final R0–R7 presentation, lifecycle, responsive, accessibility,
privacy, reliable-send, private-attachment, Context, or dock contracts as one
coherent runtime. Its staged selector also allowed an environment value and
per-instance runtime metadata to choose between the old interface and
Switchboard.

It was retired because Switchboard is now the sole canonical Channel Hub
presentation. Historical replacement is not a Variant layout choice and must
not remain controllable by configuration, database metadata, Creator input,
Command action, browser state, URL state, or operator flags.

## Prohibited use

This artifact is unsupported and non-runtime. It must not be:

- imported by application or test runtime code;
- mounted, bundled, served, deployed, or installed;
- offered as a product option or fallback;
- used to restore an environment switch or database presentation selector;
- treated as a supported security or authority implementation.

## Manual restoration requirements

There is intentionally no automated restoration script. Any future restoration
requires all of the following:

1. an explicit owner decision authorizing source-level restoration;
2. verification of the artifact checksum against `SHA256SUMS`;
3. manual extraction into an isolated review worktree;
4. manual reintegration and adaptation to current contracts;
5. current authority, privacy, moderation, auth, and security review;
6. complete regression, accessibility, responsive, browser, database, build,
   dependency, and bundle certification;
7. normal code review and deployment approval.

Normal emergency rollback of R7C is a reviewed Git/deployment rollback to the
preceding application SHA. It is not long-term product restoration.

## Content safety statement

The artifact includes no secret, credential, `.env` file, database content,
private fixture, authenticated session, cookie, token, signed URL,
`node_modules`, build output, cache, storage object, or production user data.
Archived test inputs are deterministic synthetic source definitions.

## Exact original path inventory

1. `rora-frontend/src/Verse.jsx`
2. `rora-frontend/src/layout.jsx`
3. `rora-frontend/src/verse-channel-hub.css`
4. `rora-frontend/src/blocks/blockPayload.js`
5. `rora-frontend/src/blocks/features/chatroomRailBlock.jsx`
6. `rora-frontend/src/blocks/features/channelListBlock.jsx`
7. `rora-frontend/src/blocks/features/channelStageBlock.jsx`
8. `rora-frontend/src/blocks/features/verseStripBlock.jsx`
9. `rora-frontend/src/blocks/features/memberListBlock.jsx`
10. `rora-frontend/src/blocks/features/suggestedChannelsBlock.jsx`
11. `rora-frontend/src/blocks/features/channelTopTabsBlock.jsx`
12. `rora-frontend/src/blocks/features/channelPillsBlock.jsx`
13. `rora-frontend/src/blocks/features/bottomTabsBlock.jsx`
14. `rora-frontend/src/blocks/features/verseDrawerBlock.jsx`
15. `rora-frontend/src/blocks/features/restrictedComposerBlock.jsx`
16. `rora-frontend/src/blocks/features/channelEmptyStateBlock.jsx`
17. `rora-frontend/src/blocks/features/ownerSetupBlock.jsx`
18. `backend-logic/verseArch/templateCompiler/compiler.cjs`
19. `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
20. `backend-logic/verseArch/channelHub/presentationSelection.js`
21. `backend-logic/verseArch/services/recipeInstanceService.js`
22. `backend-logic/server.js`
23. `backend-logic/tests/channelHubPresentationSelectionContract.mjs`
24. `backend-logic/tests/channelHubPresentationCasPgProof.mjs`
25. `backend-logic/tests/channelHubR1bFixtureBackendSchemaProof.mjs`
26. `rora-frontend/src/blocks/features/channel-hub/runtime/presentationSelection.js`
27. `rora-frontend/src/blocks/features/channel-hub/runtime/__tests__/switchboardRuntimeIsolation.contract.mjs`
28. `rora-frontend/src/blocks/features/channel-hub/runtime/__tests__/switchboardRuntimeController.contract.mjs`
29. `rora-frontend/src/blocks/features/channel-hub/contracts/fixtures/switchboardScenes.js`
30. `rora-frontend/src/blocks/features/channel-hub/contracts/__tests__/switchboardFixtureCoverage.contract.mjs`
31. `rora-frontend/src/blocks/features/channel-hub/contracts/__tests__/switchboardFixtureContractValidity.contract.mjs`
32. `rora-frontend/tests/visual/switchboard-r3b.spec.ts`
33. `rora-frontend/tests/visual/switchboard-r4b.spec.ts`
34. `rora-frontend/tests/visual/switchboard-r5b.spec.ts`
35. `rora-frontend/tests/visual/switchboard-r6a.spec.ts`
