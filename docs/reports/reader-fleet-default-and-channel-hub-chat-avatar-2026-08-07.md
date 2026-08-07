# Reader fleet/default activation and Channel Hub chat-avatar report

Date: 2026-08-07  
Repository: `/home/iamnaym0ri/projects/rora`  
Starting/deployed revision verified through production `/health`: `5a315e5e5e0916123e8321ed00debea12b592673`  
Reader identity: `editorial_journal.reader` version `1`  
Certified Reader contract: `sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25`

## Executive verdict

**YELLOW / READER_FLEET_COMPLETE / FUTURE_DEFAULT_DEPLOY_PENDING**

The existing eligible production Reader fleet is complete. All three active supported Reader
instances are SEALED on the exact certified successor hash, resolve through the production
registry, expose owner Design Studio authority, deny non-owner authority, and retain their original
Config Core revisions and presentation documents. Verses 189 and 190 were bound and sealed through
the canonical lifecycle operator. Verse 183 remained the certified canary and required no binding
mutation.

The future-instance rule is complete and green in repository source and disposable PostgreSQL.
The existing server-owned default-binding policy now maps exact
`editorial_journal/reader/1` identity to the exact certified successor. Normal atomic creation,
sequential fallback, and canonical recipe migration already consume that policy. A disposable
creation proves a new eligible Reader is born with the exact binding in TESTING, while wrong
recipe/version, predefined, synthetic, inactive, and legacy callers remain unbound. The creation
RPC signature and response contract are unchanged.

The overall verdict remains YELLOW because `docs/parking3.md` expressly forbids commit, push, and
deployment. Production `/health` still identifies the pre-edit revision above, so future Reader
creation will not receive the new JavaScript policy until the normal backend release occurs. No
source-only proof is represented as a live production default.

The Channel Hub open-channel chat avatar defect was a **simple frontend handoff bug**, not an API or
database contract gap. Production data and the existing chat response already contained the sender
PFP. `ChatBlock` carried it into the internal runtime message, but `stageAdapter.js` discarded it
and `SwitchboardMessageList.jsx` invoked `AvatarTile` without an avatar. The safe avatar is now
admitted by the existing runtime adapter and handed to the existing tile. A browser test proves an
actual PNG decodes and replaces the initials fallback. No backend route, response envelope,
database schema, profile writer, or Resource Core contract changed.

## Governing recon

Read and reconciled before mutation:

- `AGENTS.md` and `docs/parking3.md`;
- `docs/variant-layer/DECISIONS.md` through current Reader decisions D-039 and D-040;
- the Reader Design Studio reconciliation/integration certification report;
- the binding-operator implementation and its packaging/lifecycle report;
- the completed Channel Hub fleet/default-binding report and durable creation RPC;
- the production Shape Contract registry, binding lifecycle/service/model/CLI, Config Core
  compatibility boundary, default-binding policy, recipe-instance creation and canonical migration
  call sites;
- the Channel Hub profile/Resource reports and current profile, context, chat, stage, wall, avatar,
  and Switchboard code paths.

The certified Reader digest was independently re-derived through the production registry before
any write. The registry returned one exact frozen, canonical-eligible, new-instance-eligible
successor on the required hash, alongside the independently resolvable historical predecessor.

## Production Reader inventory — before

This inventory came from current production tables and canonical operator inspection, not a
historical Verse list.

| Verse | Slug | Recipe instance | Verse/instance state | Config authority/revision | Presentation | Binding before | Classification/action |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 183 | `myarchive` | `e5389907-2cc7-48a7-ac4a-666379db06e1` | active / active | canonical / 8 | compatible, present | SEALED, exact certified hash | already sealed canary; no-op |
| 189 | `ggg` | `5f70a280-7899-417e-8914-9a87c287b32e` | active / active | canonical / 2 | absent | UNBOUND | eligible unbound; bind then seal |
| 190 | `arch` | `4b48afb7-3614-45de-81db-642db913d2fd` | active / active | canonical / 2 | absent | UNBOUND | eligible unbound; bind then seal |
| 208 | `gatepcert33020743` | `571907c4-de7e-42ea-bc73-3ce16e579459` | archived / archived | legacy / 9 | absent | UNBOUND | excluded: inactive archived proof Verse on foreign current config identity |

Before classification totals:

| Classification | Count |
| --- | ---: |
| Active supported Reader v1 | 3 |
| Already SEALED on exact hash | 1 |
| Bound/TESTING on exact hash | 0 |
| Eligible unbound | 2 |
| Conflicting/wrong binding | 0 |
| Compatible dormant overrides requiring acknowledgement | 0 |
| Suspended | 0 |
| Archived/inactive exclusion | 1 |
| Predefined/pinned-legacy active candidate | 0 |

## Canonical production actions

Every target was inspected and passed a canonical exact-hash dry-run before write. Writes were
sequential and each target was re-inspected immediately before mutation.

| Time (UTC) | Verse | Operator action | Result |
| --- | ---: | --- | --- |
| 2026-08-07 21:36:00 | 189 | bind exact certified hash | accepted once; UNBOUND → TESTING |
| 2026-08-07 21:36:06 | 190 | bind exact certified hash | accepted once; UNBOUND → TESTING |
| 2026-08-07 21:36:33 | 189 | seal exact binding | accepted once; TESTING → SEALED |
| 2026-08-07 21:36:42 | 190 | seal exact binding | accepted once; TESTING → SEALED |

The operator identity was `codex-reader-fleet-2026-08-07`. Fleet seals reference the owner-approved
canary statement in `docs/parking3.md` as
`docs/parking3.md:reader-canary-verse-183-live-certification-2026-08-07` and the independently
verified deployed release as `git:5a315e5e5e0916123e8321ed00debea12b592673`.

No direct JSONB or table update was used. The lifecycle authority updated only the active recipe
instance's owned `designStudio` descriptor and atomically inserted its owner audit row. It reported
`presentationOverridesPreserved: true` and `profileDataPreserved: true` for every transition.

## Production Reader inventory — after

| Verse | Lifecycle | Exact hash | Registry | Owner Command | Non-owner Command | Config revision | Presentation result |
| ---: | --- | --- | --- | --- | --- | ---: | --- |
| 183 | SEALED | certified successor | recognized | present | absent | 8 | existing compatible overrides preserved |
| 189 | SEALED | certified successor | recognized | present | absent | 2 | absent/unchanged |
| 190 | SEALED | certified successor | recognized | present | absent | 2 | absent/unchanged |
| 208 | archived/unbound | none | excluded | not evaluated | not evaluated | 9 | unchanged legacy proof row |

Final active-fleet totals:

| Invariant | Result |
| --- | ---: |
| Active supported Reader v1 | 3 |
| Exact SEALED certified binding | 3 |
| Eligible active unbound | 0 |
| Conflicting binding | 0 |
| Suspended or invalid binding | 0 |
| Config Core revision changes | 0 |
| Presentation override changes | 0 |

No active Reader currently has an ordinary non-owner member, so the live negative gate used a
foreign actor for all three Verses. It returned no Command. The focused Reader certification suite
separately proves the ordinary-member case against the same service boundary.

## Verse 183 audit mismatch

Verse 183 was already SEALED before this execution, healthy on the exact certified hash, registry
recognized, owner-eligible, and carrying compatible applied presentation state. Its stored seal
metadata is nevertheless the literal placeholder pair:

- certification: `<reader-canary-certification-reference>`;
- release: `<deployed-commit-or-release>`.

The audit ledger shows those values were written by the earlier
`naymori-prod-release` seal at `2026-08-07T21:24:49Z`. This execution did not create or reuse those
placeholders.

This is an **audit mismatch**, not a runtime binding failure. The supported lifecycle has no
unseal or SEALED-metadata-edit transition, and sealed unbind is explicitly forbidden. Direct JSONB
repair would violate the canonical authority and `docs/parking3.md`, so Verse 183 was left intact.
Correcting historical seal metadata would require a separately reviewed lifecycle annotation or
repair authority; it must not be improvised as a table edit.

## Future Reader default

### Source implementation

`backend-logic/verseArch/designStudio/designStudioDefaultBindingPolicy.js` now contains two exact,
independent defaults:

- unchanged Channel Hub `chat_community/channel_hub/1` mapping;
- new Reader `editorial_journal/reader/1` mapping to the exact certified successor.

At module construction the Reader entry must be:

- one exact production registry match;
- frozen and non-test;
- canonical-eligible and new-instance-eligible;
- exact identity/version/hash;
- convertible into the strict persisted binding and lifecycle descriptor.

Failure of any condition fails startup. There is no database scan, nearest-contract selection,
browser decision, recipe-only fallback, or alternate hash.

### Creation semantics

Existing server paths already consume this one policy:

- normal atomic Verse/recipe-instance creation;
- sequential fallback creation;
- canonical recipe migration/activation.

The existing production RPC already persists server-derived `runtime_flags` atomically without a
signature or response change, so no SQL edit or migration was needed. The disposable PostgreSQL
proof creates one Channel Hub and one Reader in the same generic path, proves exact bindings,
rejects malformed flags with zero partial residue, leaves an unrelated recipe unbound, and proves
replayed slug creation cannot duplicate an instance or binding.

New eligible Readers are created in **TESTING**, not SEALED. This preserves the established
lifecycle distinction: birth/default binding grants exact registry resolution and owner Studio
eligibility; SEALED remains a per-instance certification transition. Predefined, synthetic,
inactive, wrong-version, and unrelated recipe instances receive `{}`.

### Deployment status

The source is not deployed. No commit, push, or deploy was authorized. Until a normal backend
release carries this edit, future production Reader creation remains at risk of being born unbound.
After release, production `/health` must report the reviewed new SHA and a disposable/approved
creation acceptance should confirm the policy on the deployed path without inventing a fake
production Verse.

## Channel Hub open-chat avatar investigation

### Live evidence

A read-only production audit found six active Channel Hub Verses. Across the nine available recent
message rows in those Verses:

- 9/9 sender subaccounts had a PFP;
- 9/9 were historical HTTPS profile URLs;
- 0 were missing;
- 0 were unsafe/unknown shapes;
- all six current Channel Hub subaccount pictures are HTTPS, have no query/fragment/credentials,
  and use the configured Supabase project host.

The data therefore was not missing at persistence or query time.

### Exact failing chain

```text
verse_sub_accounts.profiledata.pfp
  → getChatMessages / sender.profiledata
  → ChatBlock normalizeMessages / message.pfp
  → runtimeObserver / internal message runtime
  → stageAdapter.js DROPPED pfp
  → SwitchboardMessageList called AvatarTile without avatar
  → initials fallback
```

The earliest incorrect branch was `mapChatRuntimeToStage`: it mapped sender ID/name but omitted the
already-present PFP. The presentation component then had no data to render by construction.

### Fix

`stageAdapter.js` now emits only a bounded `author.avatar` descriptor:

- historical media: strict HTTPS or safe same-origin path, no credentials/query/fragment, one-way
  16-hex identity, fixed `avatar.sq` rendition;
- managed media: validated UUID + exact `avatar.sq`, converted to the existing authenticated
  same-origin rendition gate, with only a valid 0..1 focal point retained;
- malformed, insecure, capability-shaped, or unknown media: omitted, preserving initials;
- raw storage paths and unrelated object fields: never forwarded.

`SwitchboardMessageList.jsx` now passes that descriptor to the existing `AvatarTile`. Its existing
load-failure behavior still collapses to initials without revealing whether the cause was absence,
moderation, authorization, or decode failure.

### Contract verdict

**Simple logic fix / no request-response contract change.** The existing chat endpoint already
returned the profile data and the existing browser runtime already extracted `pfp`. The change is
inside the frontend's private runtime-to-presentation handoff. No backend Zod schema, API response,
service signature, Resource Core contract, or profile storage changed.

The Floor's inline channel-card activity is separate: its locked wall-summary contract currently
omits author avatars, so those tiny preview rows still use initials. Adding pictures there would be
a deliberate wall response-contract change and was not smuggled into this open-chat fix.

## Files changed

Reader future default:

- `backend-logic/verseArch/designStudio/designStudioDefaultBindingPolicy.js`;
- `backend-logic/tests/designStudioDefaultBindingPolicy.mjs`;
- `backend-logic/tests/designStudioDefaultBindingCreationPgProof.mjs`.

Channel Hub open-chat avatar:

- `rora-frontend/src/blocks/features/channel-hub/runtime/stageAdapter.js`;
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardMessageList.jsx`;
- `rora-frontend/src/blocks/features/channel-hub/runtime/__tests__/stageAdapterAttachment.contract.mjs`;
- `rora-frontend/src/blocks/features/channel-hub/runtime/__tests__/switchboardRuntimeController.contract.mjs`;
- `rora-frontend/tests/visual/channel-hub-profile-avatar-sidecar.spec.ts`.

Documentation:

- this report.

The pre-existing owner modification to `docs/parking3.md` was preserved. The Reader browser suite
regenerated one tracked evidence image during verification; that test-only binary change was
removed, leaving the existing evidence file unchanged.

## Verification ledger

All final checks passed.

| Area | Result |
| --- | --- |
| Reader backend runtime/catalog/metadata/participation/v1-v2 Shape Contract/work/Studio | 270/270 |
| Binding lifecycle semantic suite | 13/13 |
| Binding lifecycle disposable PostgreSQL | 10/10 |
| Future default policy | 6/6 |
| Future default disposable PostgreSQL creation | 7/7 |
| Design Studio R5 ingestion | 23/23 |
| Config Core model/offline/recipe migration | 126/126 |
| Design Studio mirrored authority boundary | pass; 31 backend modules match frontend counterparts |
| Backend syntax floor | pass |
| Frontend Design Studio/Channel Hub Command contracts | 11/11 |
| Channel Hub stage-avatar/attachment adapter | 6/6 |
| Switchboard runtime controller | 21/21 |
| Context presentation adapter | 21/21 |
| Open-chat avatar browser proof | 1/1; decoded PNG, no initials fallback |
| Reader Design Studio browser certification | 34/34 |
| Scoped frontend ESLint | zero errors; Playwright TypeScript remains ignored by the repository ESLint config |
| Frontend production build | pass; 2,336 modules; existing large-chunk advisory only |
| Scoped and repository diff checks | pass apart from the pre-existing owner `docs/parking3.md` diff |

## Production mutations performed

Performed:

- Verse 189: canonical bind and canonical seal;
- Verse 190: canonical bind and canonical seal;
- four matching owner audit events, one per transition.

Not performed:

- no direct SQL or JSONB write;
- no migration or function replacement;
- no Config Core Apply/revision/history mutation;
- no presentation override, profile, Resource, membership, moderation, recipe identity, status,
  owner, slug, or content mutation;
- no mutation to Verse 183 or archived Verse 208;
- no Channel Hub production mutation;
- no commit, push, deployment, release, or production test Verse creation.

## Fixed, partially fixed, deferred, and audit mismatch

### Fixed

- Existing eligible production Reader fleet: zero active eligible unbound/conflicting instances.
- Verses 189 and 190: exact certified binding, registry recognition, owner Studio authority, and
  SEALED lifecycle through the canonical operator.
- Future Reader default: exact server-owned policy and atomic disposable creation proof in source.
- Channel Hub open-channel chat: existing safe PFP now reaches and renders in `AvatarTile`.

### Partially fixed

- Future Reader production default: implementation complete, but not live until deployment.

### Deferred by authorization/contract boundary

- Commit, push, deploy, and post-deploy future-instance acceptance.
- Any wall-summary contract evolution needed to show avatars in Floor inline activity previews.

### Audit mismatch

- Verse 183's earlier SEALED record contains placeholder certification/release metadata. Runtime
  health is green; supported lifecycle repair is unavailable and direct mutation was correctly not
  used.

## Handoff

1. Review these source changes and this report.
2. Release through the normal commit/push/backend deployment workflow; do not relax the creation
   RPC's service-role-only security.
3. Require production `/health` to identify the reviewed new SHA.
4. Run the approved deployed creation acceptance using a disposable/fixture path, not a fake
   production Reader.
5. If correcting Verse 183's historical seal metadata is required, design a narrow auditable
   lifecycle annotation/repair transition first; do not edit the descriptor directly.

Reader can be declared fully GREEN / `READER_FLEET_COMPLETE` only after step 2–4 make the future
default live. No further Reader Shape Contract, preset, UI-polish, or product-logic phase is needed.
