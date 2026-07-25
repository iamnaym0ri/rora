# Phase 4A-R7C — Channel Hub Canonicalization and Legacy Archival Closure Report

Date: 2026-07-24  
Repository: `/home/iamnaym0ri/projects/rora`  
Executor posture: local source implementation and proof only  
Verdict: **GREEN — canonicalization, archival, dependency remediation, and the complete closure floor pass**

## 1. Executive verdict

The requested replacement semantics are implemented:

- every verified active `channel_hub` recipe instance resolves from repository
  identity to `channel_hub_switchboard_v2`;
- `CHANNEL_HUB_SWITCHBOARD_ENABLED` is no longer runtime or health authority;
- `runtime_flags.presentation.channel_hub` is ignored as historical metadata;
- the rollout-only runtime-flag CAS writer and its PostgreSQL proof were retired;
- Creator continues to create recipe identity only and does not stamp a
  presentation selector;
- eligible frontend loading, missing, malformed, and failed authority states
  render typed loading/unavailable truth, never `ChatHubLayout`;
- recipe-state responses are Verse-scoped so an old Verse response cannot
  authorize a new Verse's first frame;
- pinned-legacy, predefined, inactive, missing, foreign-recipe, and other-recipe
  lanes remain outside the canonical rule;
- the pre-edit implementation is preserved as a checksummed, 35-file,
  non-runtime source artifact outside both package roots.

The bounded `P2-AUDIT-01` remediation is also complete. The frontend moved
from the vulnerable React Router 7 DOM package to the consolidated
`react-router@8.3.0` package and its required React 19.2.7 peer floor. ESLint
and its compatible plugins moved to their supported ESLint 10 line. The
backend moved only nodemon, which now resolves the patched minimatch and
brace-expansion chain. No override, resolution, suppression, forced audit
repair, or unrelated dependency refresh was used.

Both package-root audits now report **0 vulnerabilities**. Dry-run clean
installs, production build, targeted lint, backend syntax, all contract and
security floors, all seven disposable PostgreSQL proofs, archive and SQL
checksums, bundle isolation, and the complete **191/191** browser floor pass.
The final R7C gate is therefore **GREEN**.

## 2. Baseline, lineage, and dirty-worktree classification

| Item | Observed value |
| --- | --- |
| Branch | `main` |
| HEAD | `e250d109c4f1936e8a79e7427d9c6b25186c24e7` |
| HEAD subject | `channel-hub reconstruction complete` |
| `origin/main` | exact same SHA as HEAD |
| Initial dirty worktree | `M docs/parking3.md` only |
| Initial dirty-path owner | user-owned R7C brief; preserved and not edited |
| Pushed/deployed source vs local product source at intake | product source matched `origin/main`; only the user-owned brief differed |

No broad reset, clean, stash, `git add .`, commit, push, deploy, database
mutation, or environment mutation occurred.

The browser evidence specs rewrote several tracked PNGs by a few bytes during
verification. Because those files were clean at intake and the changes were
test-rendering noise, only those exact generated changes were restored. The new
R7C unavailable-state evidence image was retained.

## 3. Sources read and conflict order

The governing order used was:

1. `docs/parking3.md` and its binding owner decision;
2. `AGENTS.md`;
3. `docs/blueprint.md`, `docs/variant-layer-docs/variantContext.md`, and
   `docs/variant-layer/DECISIONS.md`;
4. verified current source, package, build, and schema truth;
5. accepted R0–R7 and security reports;
6. historical rollout prose.

The following governing/context sources were read:

- `AGENTS.md`;
- `docs/parking3.md`;
- `docs/blueprint.md`;
- `docs/variant-layer-docs/variantContext.md`;
- `docs/variant-layer/DECISIONS.md`;
- `docs/instructions.md`;
- `docs/designSpecs.html`;
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r0-architecture-security-gate-report.md`;
- `.../phase-04a-channel-hub-r1a-codex-contracts-semantic-state-rollout-report.md`;
- `.../phase-04a-channel-hub-r1b-opus-deterministic-fixtures-visual-acceptance-report.md`;
- `.../phase-04a-channel-hub-r2-switchboard-aggregate-read-model-report.md`;
- `.../phase-04a-channel-hub-r3a-switchboard-presentation-report.md`;
- `.../phase-04a-channel-hub-r3b-switchboard-live-integration-report.md`;
- `.../phase-04a-channel-hub-r4a-reliable-send-authority-report.md`;
- `.../phase-04a-channel-hub-r4a2-private-attachment-lifecycle-report.md`;
- `.../phase-04a-channel-hub-r4b-switchboard-composer-interaction-report.md`;
- `.../phase-04a-channel-hub-r5a-codex-context-systems-authority-report.md`;
- `.../phase-04a-channel-hub-r5b-switchboard-context-presentation-report.md`;
- `.../phase-04a-channel-hub-r6a-switchboard-integrated-experience-report.md`;
- `.../phase-04a-channel-hub-r6b-final-technical-certification-report.md`;
- `.../phase-04a-channel-hub-r6b-d-dependency-closure-addendum.md`;
- `.../phase-04a-channel-hub-r7-secondary-live-channel-dock-final-reconstruction-report.md`;
- `.../phase-04a-channel-hub-security-authority-preproduction-report.md`;
- `.../phase-04a-channel-hub-production-security-closure-live-certification.md`.

Current implementation intake followed Creator/recipe-instance creation,
recipe-state projection, Config Provider, backend and frontend presentation
selectors, `Verse.jsx`, `verseNav.jsx`, `ChatHubLayout`, block registry,
legacy blocks/CSS, Switchboard runtime and harnesses, pinned/predefined
classification, package manifests, Vite config, and all retained Channel Hub
tests.

Earlier reports that described Switchboard as a rollout candidate were treated
as accurate historical evidence and superseded product authority.

## 4. Production observation and old topology

The triggering production observation is owner-reported and inherited, not
re-certified in this local run: after R0–R7 was deployed, the owner created a
new recipe-backed Channel Hub and saw the old `ChatHubLayout`.

Source review proved that this was the expected result of the former two-gate
rollout:

```text
active channel_hub recipe identity
  -> environment CHANNEL_HUB_SWITCHBOARD_ENABLED must be true
  -> runtime_flags.presentation.channel_hub must equal "switchboard_v2"
  -> backend emits presentationKey "channel_hub_switchboard_v2"
  -> frontend mounts Switchboard

any gate missing/false/malformed
  -> backend emits legacy identity
  -> frontend falls through to ChatHubLayout
```

Creator did not write the second gate, so a newly created canonical Channel Hub
could legitimately render the retired interface under that superseded
topology.

## 5. Final canonical topology

The replacement topology is:

```text
active verse_recipe_instances row
  + status === "active"
  + recipe_key === "channel_hub"
  -> repository constant CHANNEL_HUB_CANONICAL_PRESENTATION
  -> public recipeState.presentationKey === "channel_hub_switchboard_v2"
  -> frontend exact-key selector
  -> one SwitchboardRuntime mount
```

No environment, runtime flag, role, owner preference, operator input, Creator
field, URL, query, history, cookie, or browser storage participates.

For noneligible lanes, the backend resolver returns `null` and the frontend
returns `EXISTING`, preserving the existing owner. For an eligible frontend
lane whose public authority is loading, missing, malformed, or unavailable,
the selector returns `UNAVAILABLE`; it cannot reach the generic layout branch.

## 6. Creator, runtime, and public-state flow

### New instance

1. Creator creates the Self-Verse and canonical recipe identity.
2. `createRecipeInstanceForNewVerse` writes the active recipe instance with
   generic inert `runtime_flags` (normally `{}`), not presentation metadata.
3. recipe-state reads the active instance.
4. `projectRecipeStatePresentation` derives the canonical public key from
   exact active `channel_hub` identity.
5. `verseNav.jsx` scopes that response to the resolved Verse ID and marks it
   `ready`.
6. `Verse.jsx` selects `SWITCHBOARD` and mounts `SwitchboardRuntime` once.

### Existing instance

The same path applies without a database update. `{}` runtime flags,
`switchboard_v2`, `channel_hub_legacy`, malformed objects, unknown values, and
other obsolete metadata are ignored. Exact active recipe identity is
sufficient.

### Provider/fetch failure

`verseNav.jsx` exposes `loading`, `refreshing`, `ready`, or `unavailable`.
Request generations and `recipeStateVerseId` discard stale completions. An
eligible lane without the exact canonical public key renders:

- `Preparing Switchboard` while resolving; or
- `Switchboard is temporarily unavailable` with a retry after failure.

The state explicitly says that no historical interface was loaded. No
Switchboard data is fabricated and no old renderer, Context, composer, sender,
or dock is mounted.

## 7. Removed rollout authority

Removed from live authority:

- `CHANNEL_HUB_SWITCHBOARD_ENABLED`;
- the environment parser/reader;
- `channelHubSwitchboardEnabled`;
- `channelHubPresentationFlagsSnapshot`;
- the `/health` presentation-switch field;
- `readPersistedChannelHubPresentation`;
- `CHANNEL_HUB_PERSISTED_PRESENTATION`;
- `CHANNEL_HUB_PRESENTATION_OPERATOR`;
- `nextChannelHubPresentationRuntimeFlags`;
- `makeRecipeInstancePresentationModel`;
- `makeRecipeInstancePresentationWriter`;
- `setChannelHubPresentationForVerse`;
- `clearChannelHubPresentationForVerse`;
- the rollout-only presentation audit action;
- the obsolete frontend legacy-selected/fallback diagnostic;
- the rollout CAS PostgreSQL proof.

Generic recipe-instance runtime flags, recipe-instance service signatures,
Supabase architecture, Config Core, reliable send, attachments, and all other
runtime-flag consumers were preserved.

Historical test inputs still contain the obsolete environment/key strings to
prove they cannot recover the retired renderer. Historical reports and the
archive retain them as provenance only.

## 8. Archive discovery and candidate comparison

Read-only discovery covered:

- `/home/iamnaym0ri/projects/rora`;
- `/home/iamnaym0ri/projects`;
- repository archive/history documentation.

The established external candidate was
`/home/iamnaym0ri/projects/rora-archives`, documented by
`docs/reports/docs-reports-archive-cleanup-2026-06-24.md`.

| Candidate | Durable/versioned | Package/build exposure | Decision |
| --- | --- | --- | --- |
| `/home/iamnaym0ri/projects/rora-archives` | writable but not a Git worktree; no independently proven backup/retention | outside runtime packages | rejected as the sole copy |
| `/home/iamnaym0ri/projects/rora/archives/channel-hub-legacy-presentation-r7c` | becomes version-controlled with the reviewed owner commit | top-level, outside frontend/backend package roots and all Vite/Node entries | selected |

The selected directory has no `package.json`, module entrypoint, executable
restore script, or application import. Package installs and audits run from the
two nested package roots and do not discover it.

## 9. Archive artifact, provenance, and durability proof

Archive files:

- `archives/channel-hub-legacy-presentation-r7c/MANIFEST.md`;
- `archives/channel-hub-legacy-presentation-r7c/SHA256SUMS`;
- `archives/channel-hub-legacy-presentation-r7c/channel-hub-legacy-presentation-e250d109.tar.gz`.

Artifact facts:

| Field | Value |
| --- | --- |
| Former identity | `channel_hub_legacy` |
| Replacement | `channel_hub_switchboard_v2` |
| Source SHA | `e250d109c4f1936e8a79e7427d9c6b25186c24e7` |
| Source capture timing | before R7C runtime edits |
| Files | 35 explicit repository-relative paths |
| Bytes | 145,039 |
| SHA-256 | `108e78d1b5210935cb908707a89f83d03593d601b0f57da016a1026f4353c8aa` |

`sha256sum -c SHA256SUMS` passed. `tar -tzf` returned the exact 35-file
inventory recorded in the manifest. Path scanning found no `.env`,
`node_modules`, `.git`, `dist`, build, coverage, Playwright result, or cache
path. Content scanning found no private-key marker or assignment for service
role, database, JWT, or Redis secrets.

The manifest records purpose, retirement date, source/worktree provenance,
ownership census, architectural dependencies, known limitations, reason for
retirement, prohibited use, and manual restoration requirements. Restoration
requires owner authorization, checksum verification, isolated extraction,
manual adaptation, current security review, full certification, and normal
deployment review.

The artifact is present in the R7C worktree but is necessarily untracked until
the owner performs the authorized review commit. Therefore durable retention is
**prepared, not yet committed**; the owner must include all three archive files
in the reviewed R7C commit.

## 10. Legacy ownership census and retained dependencies

| Classification | Live disposition |
| --- | --- |
| `ROLLOUT_ONLY_AUTHORITY` | removed from backend selector, health output, service writer, frontend selector, and tests |
| `RETIRED_CHANNEL_HUB_PRESENTATION` | exact pre-edit composition archived; active recipe-backed reachability removed |
| `PINNED_LEGACY_REQUIRED` | generic `ChatHubLayout` compatibility branch and required blocks retained |
| `PREDEFINED_REQUIRED` | shared Verse/layout/block-registry behavior retained unchanged |
| `SHARED_RUNTIME_PRIMITIVE` | Stage, Command, owner setup, restricted composer, empty state, Resource/pin, and navigation owners retained |
| `HISTORICAL_TEST_ONLY` | archived snapshot plus current adversarial tests |
| `UNKNOWN` | none |

`ChatHubLayout`, legacy CSS, and several legacy-named blocks could not be
deleted wholesale: they share the generic render path used by explicitly
protected noneligible lanes, and `ChannelStageBlock` plus Command/navigation
owners have canonical/shared consumers. The safe bounded change was to archive
the exact old composition, remove active eligible reachability before
`renderLayout`, and retain only the protected compatibility surface.

Current isolation proofs require the eligible `UNAVAILABLE` branch to occur
before `renderLayout`, while still requiring a live `ChatHubLayout` marker for
the protected lane. This is deliberate, not a hidden fallback.

## 11. Files changed and ownership classification

### R7C production authority/runtime

- `backend-logic/verseArch/channelHub/presentationSelection.js`;
- `backend-logic/verseArch/services/recipeInstanceService.js`;
- `backend-logic/server.js`;
- `rora-frontend/src/Verse.jsx`;
- `rora-frontend/src/verseNav.jsx`;
- `rora-frontend/src/blocks/features/channel-hub/runtime/presentationSelection.js`;
- new `runtime/ChannelHubPresentationUnavailable.jsx`;
- new `runtime/channelHubPresentationUnavailable.css`.

### R7C contract, fixture, harness, and visual proof

- backend presentation-selection and R1B schema proofs;
- deleted rollout-only `channelHubPresentationCasPgProof.mjs`;
- Channel Hub fixture vocabulary, acceptance matrix, adapter/composer/
  presentation scenes, and their six related contract suites;
- integration harness presentation status support;
- runtime controller and bundle-isolation contracts;
- R3B, R4B, R4B evidence, R5B, and R6A Playwright specs;
- new
  `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r4b-evidence/1440-presentation-unavailable.png`.

### Bounded audit correction

`adapterFixtures.js` added `dock_channel` to its mirrored backend target enum.
The focused R1B proof exposed that accepted R7 backend vocabulary was absent
from the frontend mirror. This was an audit mismatch inside the retained
Switchboard contract boundary, not a production behavior expansion.

### Bounded dependency remediation

- `rora-frontend/package.json` and `package-lock.json`;
- `rora-frontend/eslint.config.js`;
- 35 production modules changed only their package import source from
  `react-router-dom` to `react-router`;
- `backend-logic/package.json` and `package-lock.json`.

The router source adaptation does not change route declarations, paths,
navigation state, loader/action use, or request/response contracts. The ESLint
configuration retains the pre-upgrade `rules-of-hooks` and
`exhaustive-deps` contract instead of silently adopting the Hooks 7 React
Compiler rules, and keeps ESLint 10's new `no-useless-assignment` rule outside
this bounded dependency closure.

### Archive/report

- new `archives/channel-hub-legacy-presentation-r7c/**`;
- this report.

### Preserved user work

- `docs/parking3.md` remains user-owned and untouched.

## 12. Isolation and adversarial matrix

| Case | Proven result |
| --- | --- |
| Active `channel_hub`, no metadata | canonical Switchboard |
| Active `channel_hub`, old `switchboard_v2` metadata | canonical Switchboard |
| Active `channel_hub`, legacy/malformed/unknown metadata | canonical Switchboard |
| Environment absent/false/garbage | cannot alter canonical result |
| New Creator-created identity | canonical without presentation write |
| Existing active identity | canonical without row mutation |
| Missing/malformed public response | typed unavailable; zero old/new renderer |
| Delayed recipe state | loading truth, zero historical flash, then exactly one Switchboard |
| In-flight authority invalidation | Switchboard request isolated; unavailable replaces it |
| Actor/Verse change | old request aborted/dropped; scoped state cannot cross Verse |
| Pinned/predefined/non-Channel-Hub | existing renderer/owner retained |
| URL/history/storage/query | no presentation authority |
| Context/composer/dock during authority failure | no hidden owner remains mounted |
| Command/Exit/Back/Forward | retained owners pass |
| Archive import/package/bundle | absent |

## 13. Browser, visual, accessibility, and lifecycle proof

The complete retained floor plus R7C additions ran as one Playwright command:

```bash
npx playwright test \
  tests/visual/switchboard-r3a.spec.ts \
  tests/visual/switchboard-r3b.spec.ts \
  tests/visual/switchboard-r4b.spec.ts \
  tests/visual/switchboard-r4b-evidence.spec.ts \
  tests/visual/switchboard-r5b.spec.ts \
  tests/visual/switchboard-r6a.spec.ts \
  tests/visual/switchboard-r6b.spec.ts \
  tests/visual/switchboard-r7.spec.ts
```

Post-remediation result: **191/191 passed in 9.3 minutes**, two workers.

This includes desktop/tablet/phone, 200% effective zoom, constrained height,
long content, Creator-equivalent no-metadata first render, direct navigation,
refresh, Back/Forward, Exit, loading with no old flash, provider failure,
Context focus failure recovery, reliable text/attachment interactions, dock
suspension, and lifecycle stress.

The axe cases reported zero serious/critical findings across Floor, Stage,
People, Material, Reference, phone modal, denied/setup states, and dock.

## 14. Full verification ledger

### Frontend

| Exact command | Result |
| --- | --- |
| dependency/R7C targeted ESLint over `eslint.config.js`, 33 router-import consumers without inherited error baselines, and the R7C selector/unavailable modules | pass: 0 errors, four inherited hook/refresh warnings |
| `npm run lint` audit | 25 errors and 48 warnings in the inherited repository-wide baseline; no ESLint 10/React Compiler rule was added to that baseline |
| `npm run build` | pass; 2,220 modules; accepted two existing CSS-minifier warnings and the existing large-chunk warning |
| sequential `node` run over every frontend `*.mjs` contract/smoke file | 41/41 files pass, including all 30 Channel Hub files |
| seven Command/Resource owner contracts within the 41-file sweep | 309/309 assertions pass |
| post-build runtime/context/composer/attachment/send/dock isolation within the 30-file sweep | pass; production dist exists and archive/harness/fixture markers are absent |
| complete eight-spec Playwright command in section 13 | 191/191 |
| `npm ci --dry-run --ignore-scripts` | pass |
| `npm audit --json` | **pass: 0 total vulnerabilities** |

Build output contains the canonical key and typed unavailable copy. It contains
none of the retired public key, obsolete environment key, archive path/marker,
or fixture/harness markers. No production source imports `archives/`.

### Backend/security

| Exact command | Result |
| --- | --- |
| sequential non-PG `channelHub*.mjs` sweep excluding Vitest files | 18/18 files pass |
| eight adjacent Resource/Variant contracts | all pass; key counts include Resource 125/1/27/23/12 and Variant 29/12/17 |
| `npx vitest run tests/channelHubAuthorityHandlers.test.mjs tests/channelHubAccountRoutes.test.mjs tests/channelHubMemberModeration.test.mjs tests/privilegeRouteContracts.test.mjs tests/privilegePortalRouteAllowlist.test.mjs tests/systemSettingsRealtime.test.mjs tests/runtimeControlsRealtime.test.mjs tests/privilegeStress.test.mjs` | 8 files, 180/180 |
| `npm run test:privilege` | 29/29 |
| `npm run check:syntax` plus direct changed-module `node --check` | pass |
| `npm ci --dry-run --ignore-scripts` | pass |
| `npm audit --json` | **pass: 0 total vulnerabilities** |

### Disposable PostgreSQL 18.4

The following unchanged live database-authority proofs ran sequentially:

| Proof | Result |
| --- | --- |
| `channelHubSecurityAuthorityPgProof.mjs` | 5/5 groups, 47 direct role-operation denials |
| `channelHubWallSummaryPgProof.mjs` | 22 assertions, zero row mutation, no migration |
| `channelHubContextPgProof.mjs` | 24 assertions, zero row mutation, no migration |
| `channelHubReliableSendPgProof.mjs` | 40/40 |
| `channelHubPrivateAttachmentPgProof.mjs` | 32/32 |
| `channelHubDockPgProof.mjs` | 27 assertions, zero row mutation, no migration |
| `variantLayerConfigCorePgProof.mjs` | 134/134 |

The old presentation CAS proof is not part of the live floor because both the
rollout writer and CAS model it proved were intentionally removed. Its exact
pre-edit source is in the archive.

### Checksums, archive, and scoped integrity

| Check | Result |
| --- | --- |
| reliable-send SQL SHA-256 | `aff50426418e75736e80f1e5170c0960056b098a081f44f3225ce32fad0f4e76` exact |
| attachment SQL SHA-256 | `58088531936f13807e47cddde2c5e435858b05585c2ce23123d213cb9c34ed9c` exact |
| security SQL SHA-256 | `e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271` exact |
| archive `sha256sum -c` | pass |
| archive inventory/path/secret-pattern scan | pass |
| production source legacy-authority scan | pass |
| production bundle legacy/archive scan | pass |
| no archive import edge/package entry | pass |
| `git diff --check` | pass |

## 15. P2-AUDIT-01 dependency closure

### Original advisories and exact paths

The original lockfiles were reconstructed read-only from HEAD in an isolated
temporary directory and re-audited against the same npm registry authority.
The two underlying advisories were:

- [`GHSA-qwww-vcr4-c8h2`](https://github.com/advisories/GHSA-qwww-vcr4-c8h2),
  React Router RSC-mode CSRF bypass, affected
  `react-router >=7.12.0 <8.3.0`;
- [`GHSA-mh99-v99m-4gvg`](https://github.com/advisories/GHSA-mh99-v99m-4gvg),
  brace-expansion unbounded-expansion denial of service, affected
  `brace-expansion <=5.0.7`.

The seven frontend audit entries and three backend entries were propagation
through these exact installed paths:

```text
frontend production
rora-frontend
  -> react-router-dom@7.18.0
  -> react-router@7.18.0
  -> GHSA-qwww-vcr4-c8h2

frontend development
rora-frontend
  -> eslint@9.27.0
  -> minimatch@3.1.5
  -> brace-expansion@1.1.16
  -> GHSA-mh99-v99m-4gvg

rora-frontend
  -> eslint@9.27.0
  -> @eslint/config-array@0.20.0
  -> minimatch@3.1.5
  -> brace-expansion@1.1.16

rora-frontend
  -> eslint@9.27.0
  -> @eslint/eslintrc@3.3.1
  -> minimatch@3.1.5
  -> brace-expansion@1.1.16

backend development
backend-logic
  -> nodemon@3.1.11
  -> minimatch@3.1.5
  -> brace-expansion@1.1.16
  -> GHSA-mh99-v99m-4gvg
```

The original npm totals were exactly frontend **7 high / 7 total** and backend
**3 high / 3 total**, with no critical finding in either root. React Router
was the only affected production chain; ESLint and nodemon were development
chains.

### Direct dependency changes

| Root | Direct package | Old resolved | New resolved | Reason |
| --- | --- | ---: | ---: | --- |
| frontend | `react-router-dom` | 7.18.0 | removed | v8 consolidates stable DOM exports in `react-router` |
| frontend | `react-router` | transitive 7.18.0 | direct 8.3.0 | first fixed advisory band |
| frontend | `react` | 19.1.0 | 19.2.7 | exact Router 8.3 peer floor |
| frontend | `react-dom` | 19.1.0 | 19.2.7 | exact Router 8.3 peer floor |
| frontend | `@types/react` | 19.1.4 | 19.2.17 | matches React 19.2 line |
| frontend | `@types/react-dom` | 19.1.5 | 19.2.3 | matches React DOM 19.2 line |
| frontend | `eslint` | 9.27.0 | 10.8.0 | npm's compatible fixed major |
| frontend | `@eslint/js` | 9.27.0 | 10.0.1 | ESLint 10 peer-compatible config |
| frontend | `eslint-plugin-react-hooks` | 5.2.0 | 7.1.1 | ESLint 10 peer-compatible plugin |
| frontend | `eslint-plugin-react-refresh` | 0.4.20 | 0.5.3 | ESLint 10 peer-compatible plugin |
| backend | `nodemon` | 3.1.11 | 3.1.14 | bounded patch; resolves minimatch 10 |

No other direct production dependency changed.

### Transitive changes and compatibility

The relevant frontend development chain changed from
`minimatch@3.1.5 -> brace-expansion@1.1.16` to
`minimatch@10.2.5 -> brace-expansion@5.0.8`.
`@eslint/config-array` changed from 0.20.0 to 0.23.5 and the old
`@eslint/eslintrc` chain left the installed graph. The backend chain changed
from `nodemon@3.1.11 -> minimatch@3.1.5 -> brace-expansion@1.1.16` to
`nodemon@3.1.14 -> minimatch@10.2.5 -> brace-expansion@5.0.8`.

React Router 8.3.0 requires Node `>=22.22.0`, React `>=19.2.7`, and optional
React DOM `>=19.2.7`; the proof runtime was Node 24.14.1 and the peers are
pinned at the exact minimum. ESLint 10.8.0 supports Node 24, and the selected
ESLint config/plugins explicitly advertise ESLint 10 peers. All 35 application
imports use the stable root exports from `react-router`; route definitions and
navigation calls were not rewritten. The official
[`react-router@8.3.0` release](https://github.com/remix-run/react-router/releases/tag/react-router%408.3.0),
the production build, and the complete browser floor confirm this supported
package topology.

Hooks 7 expands its recommended preset with React Compiler rules, while
ESLint 10 adds `no-useless-assignment` to its recommended set. Adopting those
new codebase-wide rules would be unrelated product cleanup. The flat config
therefore names the two pre-existing Hooks rules explicitly and leaves
`no-useless-assignment` off, preserving the prior lint contract without
suppressing either security advisory.

### Manifest, lockfile, and install scope

- frontend manifest: 10 dependency/dev-dependency lines changed;
- frontend lockfile: 217 inserted and 407 removed lines;
- backend manifest: one dev-dependency line changed;
- backend lockfile: 28 inserted and 27 removed lines;
- current audit graph: frontend 252 total packages, backend 330;
- no `overrides`, `resolutions`, lifecycle script execution, forced audit fix,
  package removal used to hide a finding, or advisory suppression.

Both lockfiles were regenerated through normal npm resolution from
`registry.npmjs.org`. `npm ci --dry-run --ignore-scripts` passes in both roots.
Post-remediation `npm audit --json` reports exactly **0 info, 0 low,
0 moderate, 0 high, 0 critical, 0 total** in both roots.

## 16. Migration and production posture

Decision: **no migration**.

Reason: presentation is derived from existing canonical recipe identity.
Historical runtime-flag values are inert and do not need cleanup. No schema,
index, RLS, grant, function, trigger, table, backfill, or production DML is
needed.

No Supabase SQL was applied. No production rows, including the owner-created
Verse that exposed the issue, were read or mutated. No private bucket,
Railway/Vercel variable, authenticated production session, push, deployment,
commit, or release was performed.

`SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET` and the accepted R4/security migrations
remain unchanged.

## 17. Findings by severity and disposition

### P0/P1

None found.

### P2

- `P2-AUDIT-01`: **fixed**. Both package roots audit at zero after the bounded
  compatible dependency updates in section 15.

### P3 / residual risk

- The protected pinned/predefined compatibility lane still needs shared old
  layout source. A future edit could accidentally reconnect it. Static source,
  selector, bundle, and browser guards now defend the boundary.
- The archive is durable only after the owner commits all three archive files.
- The new unavailable surface is locally/browser certified but has not been
  observed in a real production failure because production access was
  intentionally forbidden.
- The repository-wide lint command still has an inherited baseline of 25
  errors and 48 warnings outside this bounded closure. Dependency-targeted
  lint has zero errors, and the ESLint 10 upgrade did not silently add React
  Compiler or `no-useless-assignment` debt to that baseline.

### Fixed

- repository-canonical Switchboard authority;
- new/existing instance no-metadata behavior;
- environment and runtime-flag selector removal;
- rollout CAS writer/health removal;
- typed failure/no-fallback behavior;
- cross-Verse stale recipe-state isolation;
- adversarial fixture/test semantics;
- archived legacy provenance/checksum/inventory;
- accepted R7 `dock_channel` fixture-mirror mismatch;
- frontend React Router and ESLint advisory paths;
- backend nodemon/minimatch/brace-expansion advisory path.

### Partially fixed

- archive durability is prepared in the worktree and verified, but awaits the
  owner-authorized commit.

### Deferred

- repository-wide legacy lint cleanup, which is not caused by or required for
  the dependency advisory closure;
- owner review, commit, push, deployment, and production smoke certification.

### Audit mismatch

- The package audits were green in the accepted R7 report but became nonzero
  when the npm advisory database changed without an R7C manifest/lockfile
  edit. That mismatch is now resolved and independently re-proved against the
  original HEAD lockfiles.

## 18. Rollback and restoration posture

Normal emergency rollback after a future R7C deployment is a Git/deployment
rollback to the immediately preceding reviewed application SHA. There is no
environment, database, Creator, Command, API, URL, or browser switch that
restores the retired presentation.

Long-term restoration requires owner authorization, archive retrieval,
checksum verification, manual isolated extraction, adaptation to current
contracts, current security/authority review, complete regression
certification, code review, and a new deployment. No automated restore script
exists.

## 19. Exact owner handoff

The reviewed worktree is ready for owner commit and deployment; neither action
was performed here.

1. Review the R7C source diff, dependency manifest/lockfile diff, this report,
   the new unavailable evidence, and the archive manifest/artifact/checksum.
2. Commit intended R7C and dependency-remediation paths explicitly. Include all
   three archive files. Do not accidentally include or discard the user-owned
   `docs/parking3.md`.
3. Push the reviewed commit to production `main`.
4. Verify Railway and Vercel deploy the exact reviewed SHA.
5. Verify `/health` no longer exposes a Channel Hub presentation rollout
   switch; no `CHANNEL_HUB_SWITCHBOARD_ENABLED` value is required.
6. Verify the pre-R7C existing Channel Hub renders Switchboard without row
    mutation.
7. Create a new Channel Hub and verify its first render is Switchboard without
    presentation metadata.
8. Confirm one explicitly pinned legacy Verse, one predefined Verse, and one
    non-Channel-Hub recipe remain unchanged.
9. Smoke-test wall, Stage, reliable text send, attachment upload/open,
    People/Material/Reference, Command, Exit, responsive behavior, and dock.
10. Only after those checks begin hands-on Channel Hub visual/UX polish.
11. Once the deployment is confirmed to ignore it, the owner may separately
    remove an obsolete Railway/Vercel `CHANNEL_HUB_SWITCHBOARD_ENABLED` value.

## 20. Final R7C gate recommendation

**R7C GREEN — Switchboard is repository-canonical, the retired Channel Hub is preserved only as a non-runtime artifact, both package roots audit at zero vulnerabilities, the complete regression floor passes, and the reviewed closure is ready for owner commit and deployment.**
