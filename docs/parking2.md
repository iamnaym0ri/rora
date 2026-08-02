=Channel Hub — Live Integration Correction Closure

Execution key: channel_hub_live_integration_correction_closureExecutor: Codex 5.6 SolExecution class: one bounded implementation execution with three internal checkpointsRepository: /home/iamnaym0ri/projects/roraExpected baseline: main at bbdd16c707e351ce79c870db97f2100b19045759 or a reviewed descendantProduction canary: Verse 151 (chatc)Predecessor: Channel Hub Live Design Studio, Profile, and Legacy Designer InvestigationTarget verdict: CODE_GREEN / LIVE_CANARY_PENDINGPurpose: fix three proven integration defects without reopening DS-R5 architecture, changing the frozen contract, rebinding the Verse, or adding a migration

1. Outcome

Implement and certify the narrow corrections for three independently proven defects:

New Design Studio launch: preserve the canonical numeric Verse ID across the Command → overlay → runtime boundary so the strict descriptor preflight passes and Bootstrap is called.

Channel Hub profile read: align the recipe-owned profile read model with the actual canonical schema and existing moderation/membership authorities so the new profile overlay loads safely.

Legacy designer transition: when the server issues an exact eligible Design Studio descriptor for Channel Hub, make the new Studio the sole design authority by suppressing all legacy entries and rejecting stale legacy intents.

This is one closure execution, not a new Variant Layer phase. Perform source recon, implementation, and local certification continuously. Pause only at the explicit stop conditions in §15.

The final execution must leave the code ready for the owner's normal commit/push and Vercel/Railway deployment workflow. It must not deploy or mutate production itself.

2. Proven starting truth

Treat the findings below as the investigation baseline, then verify them against current source before editing.

2.1 Design Studio

Verse 151 is correctly bound and runtime-eligible.

Lifecycle is TESTING, not sealed or suspended.

Production registry recognizes the exact real Channel Hub contract.

Backend Bootstrap succeeds for the real owner.

The deployed frontend reaches DesignStudioRuntime with:

descriptor Verse ID: numeric 151;

runtime verseId prop: string slug "chatc".

Strict preflight evaluates the mismatch and returns before any Bootstrap request.

The binding, backend authorization, contract hash, Railway topology, and Config Core compatibility are not the cause.

2.2 Legacy designer

The old Channel Hub designer remains intentionally production-reachable through:

design:customize Command registration;

desktop Verse-strip Design affordance;

mobile drawer Design affordance;

OPEN_DESIGN_CUSTOMIZE_SHEET routing;

DesignCustomizeSheet mount;

legacy reset and Config Core/admin-config mutation paths.

No exact Design Studio eligibility predicate currently suppresses those paths.

2.3 Profile

The new profile overlay and transport mount correctly. The first backend read fails because static selects request nonexistent columns:

verse_sub_accounts.status
verse_sub_accounts.moderation_state
verse_memberships.metadata

The production error begins with PostgreSQL 42703 for verse_sub_accounts.status.

The installed mutate_channel_hub_profile_v1 profile writer migration is healthy and non-causal. The profile GET path does not use the writer RPC. Reapplying it will not fix this read.

2.4 Exact immutable contract coordinates

These must remain unchanged:

Coordinate

Value

archetype

chat_community

recipe

channel_hub

recipe version

1 storage / "1" contract-facing

Shape Contract schema

1.3.0

presentation capability

1.1.0

contract hash

sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c

The execution must prove the contract's canonical bytes and hash did not change.

3. Current deployment architecture — do not reopen

The intended architecture is service-local:

Railway root:   /backend-logic
Builder:        Railpack Node auto-detection
Node:           22.x
Start:          node server.js
Backend core:   backend-logic/verseArch/designStudio/core/**
Frontend core:  rora-frontend/src/designStudio/core/**

Do not create, restore, or recommend:

a root Dockerfile;

.dockerignore;

backend-logic/railway.json;

a Procfile;

root shared/designStudio/** runtime source;

a Railway root change from /backend-logic to /.

This correction concerns runtime seams, not packaging.

4. Mandatory sources and conflict order

Read before editing:

AGENTS.md through EOF.

Current git status, branch, HEAD, and relevant diffs. Preserve all owner/other-agent work.

The full Channel Hub Live Design Studio, Profile, and Legacy Designer Investigation report.

The complete Design Studio File Migration and Live-Error Handoff packet.

The final DS-R3, DS-R4, DS-R5, Channel Hub profile, logical/Resource closure, and pre-DS-R5 integration reports only where relevant to these three seams.

Current source for every owner named in §§7–9.

Current focused tests covering Design Studio commands/runtime/Bootstrap, Channel Hub commands/affordances, profile projection/model/controller/transport, Resource degradation, bundle isolation, and contract hashing.

Conflict order:

this brief and current owner direction;

current executable source and canonical database-schema files;

the live investigation's proven facts;

locked decisions and accepted blueprints;

predecessor reports;

stale comments or older prose.

If current source materially contradicts the investigation, stop before editing and report the exact conflict.

5. Authorization and safety boundary

Authorized

bounded source changes necessary for the three fixes;

new and updated unit/contract/browser tests;

local lint, syntax, Vite build, bundle scan, and disposable-database proofs;

a bounded implementation report;

fixture-only browser evidence when it is genuinely useful.

Not authorized

production reads or writes, including production SQL;

migration creation or application;

binding lifecycle operations of any kind;

Design Studio dry-run or Apply against production;

profile save/upload/discard against production;

Config Core, Resource Core, recipe-instance, or profile production mutation;

contract edits, re-freeze, re-hash, or registry-coordinate changes;

commit, push, PR, deployment, rollback, Railway/Vercel configuration changes, or branch operations;

broad route-payload normalization;

global deletion of the shared action-sheet primitive;

redesigning Design Studio, the profile overlay, Command, Switchboard, or responsive layouts;

changing the profile writer RPC or its installed migration unless a directly relevant regression proves it is necessary—if that occurs, stop rather than expanding scope.

Do not repeat the investigation's read-only production SQL deviation. All database verification in this execution must use repository-owned disposable/local proof infrastructure.

6. Required execution structure

Checkpoint A — recon and failing seam proofs

Before editing:

Reconstruct each current path from source.

Add or first establish a focused failing regression for each defect.

Decide the canonical moderation/membership source for profile projection from existing architecture.

Record the exact owned files expected to change.

Confirm no migration, contract change, shared deployment change, or binding mutation is required.

Do not continue if the profile moderation semantics cannot be resolved safely from existing authorities.

Checkpoint B — bounded implementation

Implement §§7–9. Keep the changes independently reviewable even though they occur in one execution. Do not perform opportunistic cleanup outside directly touched seams.

Checkpoint C — closure certification

Run §11 completely, inspect the final diff, confirm no forbidden surface changed, and write the report required by §14.

Target local verdict:

CODE_GREEN / LIVE_CANARY_PENDING

The executor must not claim production GREEN before the later deployed canary in §13.

7. Correction A — canonical Verse ID handoff

7.1 Required behavior

For an exact server-issued descriptor:

resolved numeric Verse ID 151
  -> OPEN_DESIGN_STUDIO intent validation
  -> designStudioRuntime overlay state
  -> DesignStudioRuntime verseId prop
  -> exactDescriptor strict match
  -> GET /verses/151/design-studio/bootstrap exactly once

The route payload may continue to contain id: "chatc". That slug must not become the Design Studio authority coordinate.

7.2 Implementation rules

Carry the already-resolved canonical numeric Verse ID across the Studio overlay boundary.

Derive the runtime Verse ID from the same resolved coordinate used by the accepted intent and HTTP path.

Keep the server-issued descriptor unchanged.

Keep exactDescriptor strict and fail-closed.

Do not accept arbitrary slugs, weaken the Verse match, or silently coerce an invalid route slug into authority.

Do not globally rewrite compiled route payload IDs; unrelated block contracts may depend on their current shape.

Do not change Bootstrap authority, binding lifecycle, contract registry, contract hash, or Config Core logic.

If overlay state owns the canonical ID, it must be cleared/replaced with the overlay generation and never leak between Verses.

Current likely owners—verify before editing:

rora-frontend/src/verseNav.jsx;

rora-frontend/src/Verse.jsx;

rora-frontend/src/designStudio/runtime/DesignStudioRuntime.jsx;

focused runtime command/client/overlay contract tests.

7.3 Required regression

Add a real seam test using:

resolvedVerseId: 151
route payload id: "chatc"
descriptor.intent.verseId: 151
exact final contract hash

Prove:

the command is accepted;

runtime receives numeric 151;

one Bootstrap call targets /verses/151/design-studio/bootstrap;

the descriptor_required notice is absent;

a wrong descriptor Verse ID still produces zero Bootstrap calls;

a missing/wrong binding hash still fails closed;

switching Verse/overlay generation cannot reuse the previous canonical ID.

Test the complete Command → intent → overlay → runtime path, not isolated halves only.

8. Correction B — production-shaped profile read model

8.1 Goal

Make the recipe-owned Channel Hub profile GET operate against the actual canonical schema while preserving privacy, moderation, membership, Resource, and writer guarantees.

The correction must make the profile load; it must not merely catch the database error and display an emptier tombstone.

8.2 Schema reconciliation

Audit every .select(...), model projection, and assumed field in the profile read graph against repository-owned canonical schema/migration truth.

At minimum reconcile:

verse_sub_accounts.status
verse_sub_accounts.moderation_state
verse_memberships.metadata

Rules:

Remove nonexistent selected fields that are genuinely unused.

Do not add speculative columns to make fixtures pass.

Do not invent default moderation or membership truth.

Identify and reuse the existing canonical authority for any semantic information currently expected from moderation_state or membership metadata.

Prefer existing bounded service/model adapters over duplicated SQL or a second moderation policy.

If an optional semantic field is absent, define an explicit fail-safe projection rule.

Missing moderation evidence must never silently broaden visibility, editability, or member actions.

A denied/unavailable avatar or banner must degrade that media field only; it must not collapse an otherwise authorized profile.

Preserve one bounded Resource resolution for up to avatar and banner descriptors; introduce no per-field or per-member N+1.

Preserve request-generation/target-race protections and the viewer-safe frontend adapter.

8.3 Immutable profile authorities

Do not change:

actor → Verse → self-subaccount binding for edits;

viewer relationship derivation;

self-only content editing;

server-issued member action descriptors;

canonical CAS/idempotency/audit writer;

mutate_channel_hub_profile_v1 signature or grants;

Resource Core-owned {resourceId, renditionKey, focalPoint?} durability;

historical string-media read compatibility;

safe response allowlisting and unknown-key dropping;

profile revision behavior;

draft preservation behavior;

Config Core isolation from member profile content.

Current likely owners—verify before editing:

backend-logic/verseArch/channelHub/profile/profileModel.js;

profile service/projection/policy modules;

existing membership/moderation authorities;

Resource profile adapter;

profile model/projection/adversarial tests;

frontend profile controller/transport contracts only if response semantics actually require a bounded change.

8.4 Required schema/read proofs

Add a production-shaped read-model contract that fails if any selected column is absent from the canonical schema inventory.

Prove with disposable/local infrastructure:

owner opens self profile;

owner opens an authorized member profile;

ordinary member receives the correct viewer-safe projection;

removed/restricted/withheld targets fail or degrade according to existing policy;

missing avatar/banner returns absent or unavailable without failing the profile;

foreign/moderated Resource remains hidden;

no private identifier, storage path, signed URL, moderation reason, or authority internal leaks;

no new query scales per profile field;

the GET path never calls the mutation RPC;

profile writer tests remain byte/behavior compatible;

the actual profile overlay reaches its ready state from the accepted envelope;

real server errors still render the existing safe unavailable/stale state.

Mocks must not invent columns unavailable to the disposable canonical schema.

8.5 Migration verdict

Expected result: NO_NEW_MIGRATION.

If recon concludes durable schema is genuinely required for correct moderation semantics, stop at Checkpoint A and present the authority conflict. Do not author a migration opportunistically.

9. Correction C — binding-aware legacy designer retirement

9.1 Binding transition policy

For Channel Hub:

State

Required design authority

exact eligible server-issued Design Studio descriptor available

new Design Studio only

unbound/ineligible descriptor

retain current legacy fallback temporarily

non-owner

no privileged design authority

suspended/malformed/stale descriptor

fail closed for new Studio; preserve the reviewed unbound/ineligible fallback policy without treating client role as eligibility

unrelated recipe

unchanged

This is a rollout transition, not deletion of stored legacy values. Global removal of the legacy component after every intended Verse is migrated is a later cleanup decision.

9.2 One canonical eligibility predicate

Derive transition state only from the exact server-issued Design Studio descriptor already carried by recipe state.

At minimum require the existing exact semantics:

status === "available"
owner === "design_studio"
intent.type === "OPEN_DESIGN_STUDIO"
intent.verseId matches the canonical resolved Verse ID
binding.contractHash is present and exact

Reuse an existing exact descriptor parser/helper if one owns this shape. Do not create multiple slightly different frontend predicates. Do not infer eligibility from:

client role alone;

recipe name alone;

a local feature flag;

a manifest guess;

presence of a button;

locally reconstructed binding coordinates.

9.3 Close every legacy entry

When exact eligible Channel Hub Studio state is available:

omit design:customize from Command inventory;

omit legacy design:reset if it belongs to the retired path;

hide the desktop Verse-strip legacy Design affordance;

hide the mobile drawer legacy Design affordance;

reject/ignore OPEN_DESIGN_CUSTOMIZE_SHEET arriving from stale UI;

reject/ignore the legacy reset intent arriving from stale UI;

never mount DesignCustomizeSheet through an alternate Channel Hub path;

preserve the new design:studio command as the sole owner entry.

Hiding is not the only gate. Direct stale intent dispatch must not reach the old sheet or writer.

9.4 Preserve unrelated ownership

Do not delete the shared action-sheet primitive.

Do not break unrelated recipes that still use a shared design sheet.

Do not delete or rewrite stored legacy design values.

Do not change Config Core history or canonical resolution merely to retire the UI.

Do not place Design Studio controls inside Command; Command launches the global overlay.

Do not add a second server command authority.

Current likely owners—verify before editing:

Channel Hub command provider;

runtime/universal command provider;

verseStripBlock.jsx;

verseDrawerBlock.jsx;

verseNav.jsx intent routing;

actionSheetBlock.jsx registration;

Command registry and browser contracts.

9.5 Required transition matrix

Prove:

Actor/state

New Studio

Legacy command

Strip/drawer legacy affordance

Direct legacy intent

bound eligible owner

one

absent

absent

rejected/inert

bound eligible member

absent

absent

absent

rejected

unbound Channel Hub owner

absent

current fallback retained

current fallback retained

current authorized behavior

ineligible/suspended owner

fail-closed new Studio; reviewed fallback only

per policy

per policy

never bypasses owner authority

unrelated recipe

unchanged

unchanged

unchanged

unchanged

The bound-owner browser proof must cover both desktop and mobile/drawer entry surfaces.

10. Cross-cutting implementation rules

Keep all three corrections narrowly scoped and independently reviewable.

Do not update comments without confirming their new statement is executable truth.

Correct stale comments identified by the investigation only when the owning code is already touched:

the legacy sheet is not read-only if it still has mutation paths;

route payload.id is not guaranteed numeric;

the production registry is no longer deliberately empty.

Do not alter accepted UI layout, styling, responsive behavior, focus design, or copy except where removing a legacy affordance changes visibility.

Preserve exact focus return for the new Studio and profile overlay.

Preserve lazy Design Studio loading and production bundle isolation.

Preserve Channel Hub profile request bounds.

Do not suppress errors to turn tests green. The correct successful paths must actually execute.

Do not weaken a test whose old expectation is still valid. When changing the explicit legacy-command expectation, replace it with the complete transition matrix rather than deleting coverage.

11. Verification floor

Use repository commands and conventions discovered during recon. The report must list exact commands and counts.

11.1 Focused new tests

Required logical coverage:

Design Studio Command → overlay → runtime ID seam with slug-valued route payload.

Profile model selects versus canonical disposable schema.

Profile full read success across viewer/moderation/Resource states.

Channel Hub design-authority transition matrix.

Stale direct legacy intents cannot mount or mutate when the exact Studio descriptor is available.

Names may follow repository conventions; do not duplicate an existing owning suite merely to use a suggested filename.

11.2 Existing Design Studio floor

At minimum re-run:

binding lifecycle;

R5 real-contract ingestion;

R4 HTTP authority;

production registry/isolation;

backend production layout;

backend/frontend service-boundary parity;

frontend Studio command/client/runtime contracts;

Shape Contract canonicalization/hash proof;

Design Studio production build and synthetic-marker scan.

11.3 Existing Channel Hub/profile floor

At minimum re-run:

Channel Hub Command registry/provider;

all profile projection/model/parity/adversarial/save contracts;

frontend profile contract/controller/transport/request-ledger/editing contracts;

Resource Core profile-media/private-storage/moderation/cleanup contracts;

Channel Hub account/context/presentation contracts touched by the read graph;

Switchboard and profile browser smoke floors relevant to entry points;

scoped backend syntax and frontend lint.

11.4 Browser certification

Using fixture/local authorities only, prove:

bound owner sees exactly one design authority;

desktop and mobile/drawer both launch new Studio;

route slug does not block Bootstrap;

wrong descriptor still fails closed;

old sheet never mounts from stale intent while eligible;

profile reaches ready state for self and allowed member;

missing/denied media does not collapse profile;

genuine failure still produces safe unavailable copy;

focus containment and exact trigger restoration remain correct;

no serious/critical accessibility regression;

no horizontal overflow introduced at supported breakpoints.

11.5 Build and isolation

Prove:

Vite production build succeeds;

backend Node 22 layout/import proof succeeds;

no root-shared/Docker dependency returns;

lazy Studio chunk remains isolated;

no fixture, probe, synthetic identity, or harness marker enters production output;

the frozen Channel Hub contract bytes/hash remain exact;

no migration file is added or modified;

scoped git diff --check is clean.

12. Dirty-worktree and file ownership

Before editing:

Capture git status --short.

Classify each dirty path as owner, predecessor, unrelated, or this execution's scope.

Do not reset, clean, stash, checkout, rebase, amend, broadly stage, or normalize owner files.

Work around unrelated changes. If an owned file already contains overlapping uncommitted work that cannot be safely reconciled, stop and report.

The final report must list every changed file and why it was necessary.

13. Post-deploy live canary handoff — do not execute now

After the owner reviews, commits, pushes, and Vercel/Railway deploy the correction, the following separate read-only/live sequence is required for Verse 151:

Confirm /health reports the reviewed backend SHA and healthy dependencies.

Confirm the deployed frontend SHA/artifact corresponds to the reviewed correction.

Inspect only the five safe recipeState.design_studio fields.

Launch Design Studio and prove exactly one:

GET /verses/151/design-studio/bootstrap

returns 200, design_studio_bootstrap_v1, and the exact final hash.

Confirm Studio navigation, previews, compatible controls, and Apply bar render.

Confirm no legacy Customize Design Command, desktop button, mobile drawer button, sheet, or direct stale-intent path remains reachable while eligible.

Open owner and permitted-member profiles and confirm viewer-safe 200 envelopes.

Confirm absent/unavailable media degrades locally.

Only in a separately authorized canary operation, certify Studio dry-run, Apply, reload, history, conflict/replay, and rollback.

Keep Verse 151 in TESTING until all canary checks pass. Sealing is a later explicit owner operation.

Do not rebind Verse 151. Do not unbind it as a workaround.

14. Required implementation report

Return one Markdown report containing:

Executive verdict: CODE_GREEN / LIVE_CANARY_PENDING, YELLOW, or BLOCKED.

Baseline/dirty-worktree ownership.

Sources read and conflicts resolved.

Pre-edit recon for each seam.

Exact files changed.

Design Studio canonical-ID implementation and strictness proof.

Profile schema reconciliation and exact moderation/membership authority decision.

Legacy transition predicate and every closed entry point.

Migration verdict.

Frozen contract hash parity.

Focused and regression test ledger with commands/counts.

Browser/build/bundle/accessibility evidence.

Fixed, deferred, and residual-risk table.

Explicit production statement: no deploy, no production read/write, no binding operation.

Exact post-deploy canary handoff from §13.

The report must distinguish source-, test-, build-, and browser-verified claims. Do not claim live production certification from local fixtures.

15. Stop conditions

Stop before expanding scope if:

current binding or contract coordinates differ from §2.4;

the Design Studio ID fix appears to require weakening descriptor validation;

profile correctness appears to require a new table/column/migration;

canonical moderation authority cannot be identified without inventing policy;

the profile fix would bypass Resource Core or the canonical writer;

legacy retirement requires removing a primitive used by unrelated recipes;

current source materially differs from the investigation and invalidates a root cause;

overlapping dirty work makes a safe bounded edit impossible;

any test requires shared/production database access rather than disposable local infrastructure.

Report the blocker with evidence and the smallest owner decision needed. Do not improvise around an authority boundary.

16. Final acceptance conditions

The implementation is locally complete only when all are true:

a slug-valued route payload cannot corrupt the Design Studio numeric authority coordinate;

exact descriptor validation remains strict;

bound eligible Channel Hub owners have exactly one design authority;

all legacy entry and stale-intent paths are closed for that state;

unbound/ineligible policy is explicit and tested;

profile reads use only canonical schema fields/authorities;

the profile reaches ready state without weakening privacy or moderation;

Resource failure degrades locally;

the canonical profile writer remains unchanged and green;

no migration is added;

the frozen Channel Hub contract hash is unchanged;

focused, adjacent, browser, build, bundle, lint, and syntax gates pass;

no production mutation, deployment, binding transition, commit, or push occurred;

the report honestly ends LIVE_CANARY_PENDING.

Implement the three proven seam corrections in one bounded closure, preserve the valid DS-R5 architecture and binding, and hand back code that is ready for the owner's normal deployment and Verse 151 canary.