Channel Hub Profile — Logical, Persistence, and Resource Closure

Codex 5.6 Sol · Parallel Pre-DS-R5 Integrity Work

Execution key: channel_hub_profile_logical_persistence_resource_closureExecutor: Codex 5.6 SolExecution form: one continuous execution with two internal checkpointsInput report: final Channel Hub Profile Overlay V1 implementation reportPurpose: close the substantive YELLOW boundaries left behind the profile implementationResponsive Switchboard presentation: owned concurrently by Opus 5; read-only hereDS-R5 registration/freeze: not authorizedCommit, push, deployment, live migration: not authorized

0. Mission

Audit and close the remaining logical and persistence risks before the real Channel Hub Shape Contract can be constructed and frozen:

prove whether the old and new Channel Hub profile endpoints create two independent writers to verse_sub_accounts.profiledata;

establish one canonical revision-aware mutation boundary for every reachable Channel Hub profile-content write;

prove JSONB revision, CAS, concurrency, replay, and idempotency semantics against a real disposable PostgreSQL/Supabase-compatible boundary—not only mocks;

replace new profile-media persistence with Resource Core-owned stable descriptors and sanctioned rendition resolution;

preserve safe compatibility for historical profile-media strings without freezing legacy public-URL storage into the new contract;

determine the exact migration/no-migration posture with source, SQL, query, and rollback evidence;

leave an exact pre-DS-R5 logical handoff.

This execution does not redesign the profile, Switchboard, Command Panel, or Design Studio.

1. Why this closure exists

The profile report is strong but its final GREEN overstates two boundaries:

1.1 Potential dual-writer defect

The report says:

legacy PATCH /verses/:verseId/accounts/me remains active and its writer is untouched;

new PATCH /verses/:verseId/channel-hub/profile/me writes the same JSONB document with chProfile.revision and chProfile.lastWriteKey;

nevertheless, there is “one canonical writer.”

Unless both routes converge beneath the report’s surface, the legacy writer can mutate the same document without advancing the new revision coordinate. That can invalidate CAS truth and permit stale overwrites.

Do not accept or reject this inference from prose. Prove the complete writer graph from source and executable tests.

1.2 Resource Core boundary incomplete

The report’s D-P1 confirms:

profile media remains stored as a public-bucket URL string;

projection descriptors contain src;

no Resource Core per-read access, moderation/rendition authority, or expiry exists;

the blueprint’s Resource lifecycle is only partially satisfied.

The adapter boundary is useful, but public URL storage must not become the canonical DS-R5 profile-media contract.

2. Parallel execution contract

Opus 5 is concurrently aligning tablet/phone Switchboard presentation to the canonical desktop UI.

2.1 Codex-owned paths

You may inspect the whole repository and edit only verified logical owners, including bounded changes to:

backend-logic/verseArch/channelHub/profile/**;

existing Channel Hub account/profile serializer, patch, service, model, handler, and route files where required to remove a writer bypass;

backend-logic/verseArch/resources/** through existing extension points;

profile-media upload/intake ownership;

central profile-media descriptor/resolution adapters;

rora-frontend/src/blocks/features/channel-hub/profile/** only for semantic descriptor/transport compatibility, never visual redesign;

backend/profile/Resource tests;

disposable PostgreSQL proof harnesses and migration files only when justified;

this execution report and logical evidence.

Prefer backend compatibility that preserves existing frontend src consumption as a short-lived rendition output while removing URL persistence. This minimizes cross-agent overlap.

2.2 Opus-owned paths — read-only for Codex

Do not edit:

rora-frontend/src/blocks/features/channel-hub/switchboard/**;

Switchboard tokens, namespaced CSS, responsive presentation adapters, fixtures, harnesses, or visual tests;

responsive hunks in verse-channel-hub.css;

Opus evidence or report.

Do not make visual changes to the profile overlay. If a descriptor adjustment requires a profile component change, keep it semantic and class/markup stable.

2.3 Other forbidden paths without hard-stop approval

Design Studio registries/runtime;

Shape Contract or profileSurfaceSchema viewer-scope widening;

Config Core;

Creator;

Command Panel V2;

real Channel Hub contract registration;

recipe-instance binding;

deployment or shared-database mutation.

2.4 Shared-worktree rules

Capture all dirty paths and preserve owner/parallel work.

Never reset, clean, stash, checkout, rebase, amend, or broadly stage.

Re-read files immediately before patching.

Do not run destructive cleanup over shared test/evidence output.

Use unique test outputs and disposable database names.

Run the combined build/regression gate only after both scoped reports are stable.

3. Mandatory sources

Read completely:

AGENTS.md;

Variant Layer context, blueprint, and decisions;

DS-R0 through DS-R4 and DS-RP reports relevant to profile/Resource/contract boundaries;

the approved profile blueprint and three-pass implementation brief;

the complete final profile implementation report;

every new profile backend/frontend module and test;

legacy Channel Hub account serializer, schema, patch, service, model, routes, tests, and consumers;

every writer of verse_sub_accounts.profiledata;

SQL schema/migrations/RLS/grants for subaccounts and Resource Core;

Resource Core schema, service, model, access, moderation, private storage, upload, cleanup, and tests;

current profile-media intake and all avatar/banner consumers;

current safe URL policy;

current transactional/idempotency/CAS patterns elsewhere in the repository;

disposable PostgreSQL test conventions;

the parallel Opus brief for path ownership only.

4. Baseline recon

Before editing, produce exact graphs.

4.1 Complete profiledata writer inventory

Find every code path capable of changing verse_sub_accounts.profiledata, including:

profile/account PATCH endpoints;

self-heal;

media upload callbacks;

moderation repair;

admin/internal helpers;

tests/scripts/jobs;

direct model calls;

database functions/RPCs/triggers.

For each writer record:

caller;

actor/Verse/subaccount authority;

accepted fields;

read-modify-write semantics;

revision behavior;

idempotency behavior;

transaction boundary;

downstream invalidation/audit;

whether it can race with the new profile save.

4.2 Real storage semantics

Verify:

exact JSONB shape before and after new profile saves;

behavior when chProfile.revision is absent;

PostgREST/Supabase JSON-path predicate syntax;

null versus absent versus empty-string behavior;

deep-merge preservation;

row-level authority predicates;

service-role/RLS posture;

current index/query plan;

update return cardinality;

actual atomicity under concurrency.

4.3 Complete media flow

Trace:

avatar/banner upload;

stored value;

serializer/projection;

member rail;

message author chips;

People pane;

profile overlay;

moderation;

replacement/removal;

cleanup;

every public URL/string compatibility reader.

Checkpoint A

Stop before edits and state:

whether dual writers exist;

exact canonical-writer design;

actual DB proof topology;

Resource Core adoption topology;

migration verdict status;

exact files owned;

confirmation that no Opus path is needed.

Continue automatically if the fix stays within this brief. Hard-stop under §12 if a broad data migration or ownership redesign is required.

5. Canonical writer closure

The final system must have one mutation authority for Channel Hub profile content.

Acceptable outcomes, chosen from repository truth:

legacy and new HTTP contracts both translate into the same revision-aware canonical service;

the legacy write contract is safely retired for Channel Hub and returns an explicit compatibility response while non-Channel-Hub consumers remain unaffected;

all lower-level writers use a single revision-aware model/RPC boundary that advances the same coordinate and cannot bypass audit/invalidation.

Unacceptable:

two independent read-modify-write implementations;

a legacy writer that changes profile content without advancing revision;

a route that bypasses editability/resource/paint validation;

fake CAS proven only in an in-memory model;

silently breaking an active consumer;

adding a third writer.

5.1 CAS requirements

Prove:

first canonical save when revision is absent;

deterministic initial revision;

expected revision match;

stale revision rejection;

two concurrent writes produce one winner;

legacy/new entrypoints cannot both win;

all content/media changes advance revision;

rejection performs zero write;

transaction failure leaves no partial profile/audit/invalidation state;

current projection returns the authoritative revision.

5.2 Idempotency requirements

Prove:

same actor + Verse + key + payload replays the original result;

same key with different payload rejects;

retry after lost response writes once;

replay does not emit duplicate audit/invalidation;

a later successful write does not let an older retry overwrite state;

bounded retention semantics are explicit;

the key is not client authority.

If one lastWriteKey cannot satisfy these guarantees under realistic retry order, replace it with the narrowest existing repository-owned idempotency mechanism. Do not invent unbounded history inside JSONB.

6. Disposable real-database proof

Use the repository’s accepted disposable PostgreSQL/Supabase harness.

The proof must execute actual schema/query behavior for:

existing row with no chProfile metadata;

first save;

second save;

stale CAS;

parallel CAS;

idempotent replay;

key/payload mismatch;

legacy/new write interaction;

media descriptor write/removal;

JSON unknown-key preservation;

Verse/user/subaccount scoping;

rollback/transaction failure;

audit/invalidation cardinality if they share the transaction.

Capture EXPLAIN (FORMAT JSON) or repository-equivalent query-plan evidence for the update predicate. If JSON-path CAS cannot use a safe bounded query pattern, choose a reviewed narrow alternative.

Do not apply anything to a shared or production database.

7. Resource Core profile-media closure

7.1 Canonical future storage

New avatar/banner writes must persist a bounded stable descriptor owned by Resource Core, equivalent to:

resourceId
renditionKey or sanctioned rendition class
focalPoint?

Do not persist:

bucket;

object path/key;

public URL;

signed URL;

expiring rendition URL;

raw upload transport body.

Bind exact names to the existing Resource Core schema.

7.2 Authoritative read

At projection time:

authenticate actor;

verify Verse relationship;

resolve stable Resource ownership/scope;

enforce visibility/access;

enforce moderation state;

resolve only a sanctioned rendition;

return an ephemeral display reference through the existing safe Resource access pattern;

expose no storage internals;

degrade denied/moderated/missing media to unavailable or absent without leaking reason.

The frontend may receive an ephemeral src for rendering if that is the existing Resource access contract. The prohibition is on durable profile storage and uncontrolled/direct public URL authority—not on the browser ultimately receiving an authorized image response.

7.3 Upload, replace, remove, cleanup

Reuse Resource Core for:

intake;

stable identity;

moderation;

visibility;

replacement;

removal;

abandoned upload cleanup;

rendition resolution.

Prove:

staged replacement does not remove accepted media before save;

failed save preserves old media;

accepted replacement cleans old ownership according to existing policy;

removal clears descriptor and invokes correct lifecycle;

retry does not duplicate Resources;

cross-Verse Resource is denied;

moderated Resource is unavailable;

foreign/private Resource is denied;

duplicate avatar/banner reference is handled safely.

7.4 Historical public URL compatibility

Do not destructively rewrite historical data without owner approval.

Implement a bounded compatibility lane:

identify sanctioned legacy string shapes;

never treat an arbitrary URL as authority;

never re-export a rejected raw string;

use existing safe policy for old display where unavoidable;

new writes always use Resource descriptors;

replacement of a legacy value transitions that field to Resource Core;

absent/unmappable legacy values remain absent;

legacy compatibility is not encoded as the DS-R5 canonical descriptor;

document whether an optional later backfill is possible and how rollback behaves.

If full adoption requires downloading/re-uploading user data, a broad backfill, or changing other recipes, stop and present the bounded options rather than performing it.

7.5 Query bounds

Do not create per-row/per-image N+1 behavior.

Prove bounded Resource resolution for:

one profile open;

member rail batch;

People pane page;

message author batch if affected;

profile save;

roster refresh.

Use existing batch APIs or add a narrow batch authority inside Resource Core.

8. Migration and rollback verdict

Start as RECON_REQUIRED.

Possible final outcomes:

NO_DDL_REQUIRED: stable Resource descriptor fits current JSONB and existing Resource Core rows/tables;

NARROW_MIGRATION_REQUIRED: one reviewed schema/index/RPC change is needed for real CAS/idempotency/resource binding;

OWNER_DECISION_REQUIRED: safe completion requires broad backfill or ownership change.

If a narrow migration is required:

author it under repository conventions;

do not apply it;

include grants/RLS/index/rollback proof;

prove old rows remain readable;

prove downgrade behavior;

run it only in a disposable database.

Do not claim NO_MIGRATION_REQUIRED merely because JSONB accepts unknown keys. CAS, idempotency, access, query plans, and Resource ownership are part of the verdict.

Rollback is source/version rollback plus compatible data reading. Do not add a runtime or per-instance feature flag.

9. Required tests

9.1 Writer and database

complete writer inventory contract;

legacy/new convergence;

first absent-revision save;

stale conflict;

one concurrent winner;

replay;

mismatch;

old retry after later write;

zero partial write;

audit/invalidation cardinality;

real PostgreSQL proof;

query-plan proof.

9.2 Resource/security

stable descriptor schema;

no durable URL/path/key;

same-Verse authority;

foreign/cross-Verse denial;

moderation denial;

rendition allowlist;

legacy URL rejection/compatibility;

upload/replace/remove/cleanup;

retry-safe intake;

batch query bounds;

safe public errors.

9.3 Regression

all profile projection/save/adversarial/controller/editing suites;

legacy account serializer/patch/routes;

Resource Core privacy/moderation/core/cleanup;

Channel Hub context/wall/dock/member data consumers;

profile browser floor when semantic payload changes;

Switchboard contract floor without changing Opus-owned tests;

production build and bundle isolation during combined integration;

syntax/lint/diff checks.

Do not weaken existing tests. Update only when an authorized canonical-writer or descriptor transition changes source truth, and strengthen the original protection.

Checkpoint B

Scoped GREEN requires:

one real canonical writer;

actual database CAS/idempotency proof;

no bypass through the legacy route;

new profile media owned by Resource Core;

historical strings isolated to compatibility;

no durable public/signed URL in new profile storage;

migration verdict proven;

no Opus-owned file touched;

scoped tests green.

10. DS-R5 boundary

Do not:

widen PROFILE_VIEWER_SCOPES;

register channel_hub.profile.preview;

register channel_hub.profile.overlay.v1;

register payload authority;

freeze/hash the real contract;

stamp recipe instances;

activate Design Studio.

Update the logical handoff only with post-closure truth:

canonical writer;

revision/idempotency coordinate;

media descriptor;

Resource resolution contract;

compatibility posture;

migration/rollback result;

exact DS-R5 fields and exclusions.

Viewer-scope mapping and registry work remain DS-R5 concerns.

11. Parallel integration gate

Write the scoped report to:

docs/reports/self-verse-variant-layer/channel-hub/channel-hub-profile-logical-resource-closure-report.md

Final scoped status:

SCOPED_GREEN / PARALLEL_INTEGRATION_PENDING if the Opus report is not yet GREEN;

GREEN / PARALLEL_INTEGRATION_GREEN if the Opus report is already GREEN and you run the combined gate.

Counterpart report:

docs/reports/self-verse-variant-layer/channel-hub/channel-hub-responsive-parity-closure-report.md

If the counterpart report is already SCOPED_GREEN, you are the second finisher. Run:

profile backend projection/save/adversarial/database proofs;

Resource Core profile-media proofs;

all Channel Hub frontend contracts;

profile controller/editing contracts;

Switchboard responsive browser floor;

profile browser floor;

production frontend build;

bundle isolation;

scoped backend/frontend syntax/lint;

cross-scope diff ownership check.

Write:

docs/reports/self-verse-variant-layer/channel-hub/channel-hub-pre-dsr5-parallel-integration-gate.md

Do not busy-wait. If the counterpart is unfinished, return scoped GREEN and let the second finisher run integration.

12. Hard stops

Stop and ask the owner if:

canonical writer closure requires breaking an active non-Channel-Hub consumer with no compatibility route;

Resource Core adoption requires a broad destructive backfill or cross-recipe migration;

a new table/service/permission system is required;

safe CAS cannot be implemented through an existing reviewed persistence owner;

profile media cannot be authorized without exposing persistent public storage;

a migration exceeds the narrow boundary above;

completion requires editing an Opus-owned responsive presentation file;

overlapping parallel edits make safe work impossible;

live/shared database access would be required.

Do not stop because repository truth differs from the old report. Correct the implementation and document it.

13. Final report

Return:

verdict;

baseline and dirty-worktree classification;

mandatory sources read;

complete profiledata writer graph;

dual-writer finding and resolution;

canonical mutation topology;

real PostgreSQL/CAS/idempotency evidence;

Resource Core media topology;

historical compatibility behavior;

migration/no-migration verdict;

query and performance bounds;

files changed;

security/adversarial matrix;

tests and regressions;

Opus ownership proof;

integration status;

updated DS-R5 logical handoff;

residual risks;

no-commit/no-push/no-deploy/no-live-migration statement.

No responsive Switchboard redesign, DS-R5 activation, contract freeze, commit, push, or deployment is authorized.

Begin with the writer graph, real storage semantics, and complete media flow.

