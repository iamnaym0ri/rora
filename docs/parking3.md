Channel Hub — Design Studio Fleet Binding and Future-Instance Enablement

Execution key: channel_hub_design_studio_fleet_binding_and_default_enablementExecutor: Codex 5.6 SolExecution style: one continuous execution with three internal checkpointsReference Verse: production Verse 151 (chatC)Status at handoff: implementation and bounded production binding authorized; no contract redesign authorized

1. Outcome

Complete one bounded operational closure for Channel Hub:

Discover every existing Channel Hub Self-Verse and classify its actual recipe-instance and Design Studio binding state.

Treat Verse 151 as the live reference for the exact currently approved Channel Hub Shape Contract binding.

Bind every other eligible existing Channel Hub Verse to that same exact contract identity through the canonical binding authority.

Make future eligible Channel Hub recipe instances receive the current approved production binding automatically during canonical creation/activation.

Prove that bound owners receive the server-issued Design Studio command and can bootstrap, preview, dry-run, and close the Studio safely.

Preserve all exclusions, lifecycle protections, Config Core state, and production isolation.

This is not another Channel Hub polish phase. Do not redesign Channel Hub, the profile, the Design Studio, the Command Panel, presets, controls, or the Shape Contract.

2. Why this execution exists

Channel Hub is the completed reference recipe for the Design Studio. Verse 151 is already bound and has successfully launched the production Studio. Other existing Channel Hub Verses may still be unbound, suspended, drifted, legacy, or otherwise ineligible. New Channel Hub instances may also be created without an exact binding unless the creation path deliberately stamps one.

The desired product truth is:

eligible active Channel Hub recipe instance
  -> exact approved production Shape Contract binding
  -> server recognizes the binding
  -> owner receives the Design Studio command
  -> Studio bootstrap re-verifies the same exact identity

Eligibility must remain server-owned and fail closed. “Every Channel Hub Verse uses Design Studio” does not authorize browser inference from recipeKey, blanket SQL updates, legacy conversion, or bypassing contract lifecycle checks.

3. Fresh-context orientation

Before changing code or production state, read completely:

repository AGENTS.md;

the authoritative Variant Layer blueprint and context documents;

docs/variant-layer/DECISIONS.md;

the latest Channel Hub Shape Contract / DS-R5 reports and closure report;

the latest Design Studio production, binding-operator, deployment, live-investigation, realignment, and creative-freedom reports;

the Channel Hub contract module(s), production contract registry, recipe-instance model/service, Verse creation path, Design Studio eligibility/bootstrap service, Command descriptor provider, Config Core presentation owner, and binding lifecycle authority;

backend-logic/scripts/ops/designStudioBinding.mjs and all tests for inspect/bind/unbind/seal/suspend/resume/rotate;

the SQL/schema that durably stores the recipe-instance binding;

every code path that creates, activates, clones, restores, imports, or backfills a Channel Hub recipe instance.

Search the repository rather than trusting proposed filenames. Use repository truth for exact paths and field names.

3.1 Known reference facts

Verse 151 is a real active Channel Hub Self-Verse and its Design Studio currently works.

Its earlier inspection had:

{
  "verseId": 151,
  "archetypeKey": "chat_community",
  "recipeKey": "channel_hub",
  "recipeVersion": 1,
  "instanceStatus": "active"
}

The original frozen Channel Hub production contract hash was:

sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c

A later creative-freedom successor was reported as:

sha256:a6862aa5cf1f0f684f1bd6b70e288190a4421bbe9c487b2e4445d44e44a56ac1

Do not choose between these hashes from this brief. Inspect Verse 151 and the deployed production registry at execution time. Its currently recognized, working binding is the authority for this fleet closure. If Verse 151 is unrecognized, suspended, mismatched, or no longer command-eligible, stop before binding anything and report the discrepancy.

4. Non-negotiable architecture

Use one canonical backend binding authority. The CLI remains a thin operator interface.

Never directly mutate recipe-instance JSONB from the CLI, a one-off script, SQL console, or frontend.

Never expose binding mutation through a public or authenticated-user HTTP route.

Binding identity remains exact and versioned. No nearest-version, recipe-key-only, first-entry, or hash fallback.

The production registry must recognize the exact binding before the command becomes eligible.

Config Core remains the sole owner of presentation overrides, revisions, history, events, rollback, and runtime projection.

Existing presentation state must never be silently reinterpreted under another contract identity.

Pinned legacy and predefined Verses remain isolated.

Inactive, archived, corrupt, mismatched, test-only, synthetic, or noncanonical instances are not force-bound.

Binding a Verse grants no new membership, moderation, role, Resource, or recipe authority.

Do not auto-seal bindings unless repository policy already explicitly requires it. Binding and sealing are separate lifecycle actions.

Do not copy Verse 151’s per-Verse audit fields, timestamps, seal metadata, certification reference, release reference, presentation overrides, or revision number.

“Match Verse 151” means match its exact approved contract coordinates, not clone its row.

5. Authority coordinates to reconcile

Resolve and report the exact binding tuple used by Verse 151. At minimum, reconcile:

archetype key;

recipe key;

recipe version;

Shape Contract schema version;

presentation capability version;

exact contract hash;

production registry recognition;

binding lifecycle state;

recipe-instance status;

Config Core/presentation compatibility;

owner Command eligibility.

If the repository stores additional normative coordinates, include them. Do not weaken an exact stored shape to fit this list.

6. Eligibility classification

Every discovered Channel Hub candidate must end in exactly one classification:

Classification

Meaning

Action

REFERENCE_BOUND

Verse 151; working exact reference

Read only

ALREADY_MATCHING

Exact same recognized binding and healthy eligibility

No mutation; verify

ELIGIBLE_UNBOUND

Modern active Channel Hub instance; no conflicting binding/state

Bind

ELIGIBLE_DIFFERENT_BINDING

Modern active instance bound to another recognized contract

Do not rotate automatically; report

DORMANT_OVERRIDES_COMPATIBLE

Unbound but durable presentation state is explicitly compatible

Bind only through the authority’s supported compatibility path

DORMANT_OVERRIDES_INCOMPATIBLE

State belongs to a different contract or cannot be proven compatible

Do not bind; report remediation

SUSPENDED

Binding intentionally suspended

Preserve; do not resume automatically

INACTIVE_OR_ARCHIVED

Recipe instance not active

Do not activate merely to bind

PINNED_LEGACY

Legacy runtime lane / missing deterministic modern identity

Exclude

PREDEFINED

Predefined Verse

Exclude

DRIFTED_OR_CORRUPT

Identity/hash/version/state inconsistency

Exclude and report

NON_CHANNEL_HUB

False-positive discovery candidate

Exclude

Unknown state fails closed. Never classify an unknown row as eligible by convenience.

7. Checkpoint A — read-only fleet recon

7.1 Discover all candidates

Use canonical models/services or a bounded read-only operational query to identify all recipe instances whose actual identity is:

archetypeKey = chat_community
recipeKey    = channel_hub

Do not infer solely from Verse label, slug, frontend route, builder metadata, or historical UI state.

Include active, inactive, archived, suspended, and malformed candidates in the inventory so omissions are visible. Separately identify pinned legacy and predefined rows without modifying them.

7.2 Inspect Verse 151 first

Run the canonical inspection command against the production environment:

node backend-logic/scripts/ops/designStudioBinding.mjs inspect --verse-id 151

Record its exact binding tuple and verify:

bound: true;

recognized by the deployed production registry;

active lifecycle state;

ownerCommandEligible: true;

compatible presentation state;

exact recipe identity.

If any of these are false, stop before fleet mutation.

7.3 Inspect every candidate

Inspect each discovered Verse through the same canonical authority. Produce a deterministic fleet plan containing:

Verse ID and safe operator label;

recipe-instance ID;

status and classification;

current binding identity, if any;

registry recognition;

command eligibility;

presentation-override presence and compatibility;

proposed action;

reason for exclusion or manual review.

Do not print private profile data, tokens, credentials, raw contract bodies, storage paths, SQL, or signed URLs.

7.4 Checkpoint A exit

Continue only when:

Verse 151 is a healthy reference;

all Channel Hub candidates are accounted for;

every proposed bind is exact and unambiguous;

no proposed mutation requires contract rotation;

no proposed mutation would reinterpret incompatible durable overrides;

the deployed registry recognizes the reference contract.

Pause and report instead of proceeding if the classification reveals multiple active contract generations requiring an owner choice.

8. Checkpoint B — canonical fleet binding

8.1 Prefer a reusable fleet planner

If the repository lacks a safe way to plan multiple Verses, add a thin operator mode around the canonical authority, for example:

designStudioBinding plan-fleet --recipe-key channel_hub
designStudioBinding bind-fleet --recipe-key channel_hub \
  --reference-verse-id 151 \
  --confirm

Exact command names may follow repository conventions. The fleet command must:

perform read-only planning by default;

require explicit confirmation for writes;

use the canonical binding service once per Verse;

re-inspect immediately before each write;

bind only ELIGIBLE_UNBOUND or explicitly compatible candidates;

be idempotent for already-matching bindings;

stop or isolate a failed Verse without corrupting successful unrelated rows;

produce a bounded per-Verse result;

never contain its own JSONB writer.

Do not add a fleet command if safely orchestrating the existing single-Verse command is simpler. Reuse is the objective, not CLI expansion for its own sake.

8.2 Write behavior

For every eligible Verse:

Re-read current recipe-instance and binding state.

Confirm exact identity still matches the fleet plan.

Confirm the reference contract remains production-recognized.

Confirm presentation state is absent or explicitly compatible.

Invoke the canonical bind authority with the reference hash and required coordinates.

Record the existing audit/event mechanism.

Re-inspect and require:

bound: true;

exact reference contract identity;

registryRecognized: true;

ownerCommandEligible: true for an eligible owner;

presentationStateCompatible: true.

No design values are applied. No presentation revision should be created merely by binding unless the existing lifecycle contract explicitly owns such a record.

8.3 Failure posture

One Verse failing validation must not cause a blind retry against changed state.

Do not unbind, rotate, resume, activate, or repair excluded rows automatically.

Do not make an incompatible Verse “clean” by deleting presentation overrides.

Do not change lifecycle status merely to satisfy the target count.

Report exact typed failures and leave those rows unchanged.

8.4 Production authorization

The owner has explicitly authorized binding the remaining eligible existing Channel Hub Verses. This does not authorize:

binding non-Channel-Hub recipes;

modifying pinned legacy or predefined Verses;

rotating a differently bound Verse;

deleting overrides;

sealing every Verse;

applying a design;

deploying unrelated changes.

9. Checkpoint C — future Channel Hub default binding

9.1 Required behavior

Every newly created or canonically activated modern Channel Hub recipe instance must receive the current approved production binding automatically through backend authority.

This must occur at the earliest safe server-owned point where all exact recipe-instance coordinates exist. Prefer the same atomic creation/activation boundary rather than a later best-effort client call.

The flow should be:

canonical Channel Hub instance creation/activation
  -> resolve one reviewed current production contract for that exact recipe version
  -> validate frozen/canonical/production eligibility
  -> stamp exact binding through canonical authority
  -> return the instance only when creation truth and binding truth are consistent

9.2 One source of default truth

Introduce or reuse one server-owned mapping for the approved default binding per exact recipe version. It must reference a contract already present in the production registry. Do not duplicate the hash in the frontend, Creator, route handler, CLI, tests, and creation service.

If a canonical registry API can answer “the approved default contract for this exact recipe identity,” use it. If a small explicit policy registry is necessary, validate it at startup against the production contract registry.

9.3 Lifecycle behavior

New eligible active Channel Hub instances become bound.

They are not silently sealed unless an existing reviewed policy explicitly makes default binding immutable.

Suspended or archived instances do not become active as a side effect.

Clone/import/restore paths must be assessed explicitly: preserve a compatible exact binding or resolve the current default according to repository policy; never copy an unrecognized hash.

Retried creation must not create duplicate recipe instances, binding audits, or partial state.

If binding is mandatory for modern Channel Hub creation and cannot be produced, creation must fail clearly or remain atomically incomplete according to existing transaction boundaries—never succeed silently as an unbound modern instance.

9.4 Existing creation paths to inspect

Inspect and disposition all of these, whether they are currently active or not:

Creator/Verse creation;

recipe-instance activation;

clone/duplicate;

import/restore;

setup completion;

admin/operator repair;

test fixtures and synthetic builders;

legacy backfill.

Only production modern Channel Hub creation receives the production default. Synthetic/test fixtures remain synthetic and must not enter production bundles or registries.

9.5 Tests

Add contract tests proving:

a new eligible Channel Hub instance receives the exact approved default;

the binding is recognized and command-eligible;

retry is idempotent;

another recipe receives no Channel Hub binding;

pinned legacy and predefined Verses remain excluded;

inactive/archived paths do not activate accidentally;

missing/unrecognized/default-contract drift fails closed;

no frontend role or recipe-key spoof can create eligibility;

contract rotation does not silently rewrite existing instances;

no duplicate audit/event is produced on replay;

existing Channel Hub instances are not mutated merely by loading the policy module.

10. Live certification

After binding, certify production behavior without applying a design.

10.1 Per-Verse server proof

For every newly bound Verse, prove:

inspection is healthy;

authenticated owner Recipe State includes the Design Studio descriptor;

non-owner/member state does not receive owner configuration authority;

bootstrap returns the exact live binding;

target/surface metadata loads without private leakage;

dry-run with an empty/no-op draft performs zero mutation;

Config Core revision and presentation state remain unchanged by open/close/no-op preview.

10.2 Browser canaries

Use at least:

Verse 151 as the known reference;

one newly bound existing Channel Hub Verse;

one additional newly bound Verse if the fleet contains materially different existing state.

For each canary:

sign in as the actual owner through the established safe test session;

enter the Verse;

open Command;

verify the new Design Studio entry is available;

launch Studio;

verify contract-driven surfaces, previews and controls load;

switch preview surface/state/frame locally;

close without applying;

confirm exact focus restoration and no Verse mutation.

Do not capture or report private member content unnecessarily. Do not apply a preset or custom value during this closure.

10.3 Regression floor

Run the relevant current suites for:

binding lifecycle/operator;

production contract registry;

Design Studio eligibility/bootstrap/dry-run;

Config Core mutation/history/rollback/invalidation;

recipe-instance creation and identity;

Channel Hub runtime/projection/presentation selection;

universal Command provider;

predefined and pinned-legacy isolation;

production build and synthetic marker isolation.

If a real database proof harness exists, use its disposable/local environment. Do not connect a destructive test suite to production.

11. Security and adversarial matrix

Prove at minimum:

Scenario

Expected result

unauthenticated actor

no command/bootstrap

ordinary member

no owner Design Studio authority

client role spoof

ignored

foreign Verse ID

denied

non-Channel-Hub recipe

no Channel Hub binding

pinned legacy Verse

excluded

predefined Verse

excluded

inactive/archived instance

not activated or bound as active

draft/deprecated/test-only contract

rejected

wrong hash/version

rejected

unrecognized production registry entry

rejected

suspended binding

remains unavailable

incompatible dormant overrides

zero mutation

already matching binding

idempotent no-op

concurrent fleet executions

one durable result per Verse

partial per-Verse failure

other rows remain internally consistent

frontend recipe-key spoof

cannot mint descriptor

no-op preview/dry-run

zero revision/write/event

12. Performance and operational bounds

Fleet discovery should use bounded set-based reads rather than one unbounded scan per field.

Per-Verse binding writes may be sequential for auditability; do not create uncontrolled parallel production mutations.

Registry/default-policy resolution must be in-memory/code-first after startup validation, not a database query on every render.

Recipe State should retain the existing empty-registry/ineligible fast paths.

Do not add polling for binding eligibility.

Log only safe identifiers, typed outcomes and aggregate counts—never contract bodies, config bodies, tokens or private content.

Report:

total Channel Hub candidates;

count per classification;

attempted bindings;

accepted bindings;

already-matching no-ops;

exclusions/manual-review rows;

failures;

browser canaries certified.

13. Explicitly out of scope

Reader integration;

another recipe contract;

Channel Hub UI/UX or profile changes;

Design Studio redesign or creative-freedom changes;

changing the Channel Hub mutable-property ledger;

creating or editing presets;

selecting a new contract successor;

silently rotating Verse 151 or any other Verse;

applying presentation values;

bulk sealing;

Command Panel v2;

Creator v2 redesign beyond the narrow backend default-binding hook;

layout-profile construction;

relationship/participation-policy changes;

broad legacy migration;

deployment, commit or push unless separately authorized.

Record adjacent findings. Do not absorb them.

14. Rollback and recovery

14.1 Existing fleet

Before binding, preserve the pre-state inspection result for every candidate. If a newly bound Verse fails live certification because of a verified binding defect:

suspend first if immediate owner safety requires disabling Studio while preserving evidence;

otherwise use canonical unbind only with the exact expected hash and an explicit reason;

never delete Config Core history or presentation state;

never restore a legacy writer;

re-inspect after recovery.

Do not automatically unbind healthy Verses because another Verse failed.

14.2 Future default source change

Reverting the automatic default policy stops future stamping but does not silently unbind instances already created. Existing binding lifecycle remains explicit and auditable.

14.3 Contract evolution

A future approved contract successor uses the canonical rotate lifecycle with exact old/new hashes and architecture-change confirmation. Changing the default affects future instances only unless a separately approved fleet-rotation execution migrates existing ones.

15. Report requirements

Produce:

docs/reports/self-verse-variant-layer/channel-hub/channel-hub-design-studio-fleet-binding-report.md

Required sections:

Executive verdict.

Repository/deployed baseline and dirty-worktree ownership.

Sources read.

Verse 151 reference binding truth.

Complete fleet inventory and classification counts.

Per-Verse action ledger.

Existing fleet binding results.

Future-instance default-binding implementation.

Authority/security proof.

Live server and browser certification.

Regression/build/bundle results.

Files changed.

Production writes performed, with Verse IDs and safe outcomes.

Failures/exclusions requiring owner action.

Rollback posture.

Exact Reader handoff.

Final verdict.

Use one of:

GREEN — all eligible existing Channel Hub Verses bound and future eligible instances default-bind safely;

SCOPED_GREEN_WITH_EXCLUSIONS — all unambiguous eligible rows bound; named rows correctly excluded for manual resolution;

YELLOW — source implementation works, but live fleet binding or certification remains incomplete;

RED — authority, compatibility, registry, or mutation safety failed.

Do not call the result GREEN merely because code tests pass if eligible production Verses remain unintentionally unbound.

16. Checkpoint protocol

Checkpoint A — recon

Report the reference tuple, fleet classification and proposed writes. Continue automatically only if the reference and every proposed bind are exact and unambiguous.

Checkpoint B — implementation and scoped proof

Implement the future-instance default and any thin fleet orchestration required. Run local/disposable tests. Continue automatically if no contract, migration, public-route, or lifecycle ambiguity emerged.

Checkpoint C — production binding and live certification

Bind the authorized eligible fleet, inspect results, run canaries, and issue the final report. Stop before any excluded row requiring rotation, deletion, repair, resume, activation, or contract choice.

The executor may complete all three checkpoints in one continuous chat. Pauses are for real authority or architecture decisions, not routine progress narration.

17. Success statement

The execution is complete only when the following statement is true:

Every existing modern, active, compatible Channel Hub Verse is either already bound or newly bound to the same exact production-recognized Shape Contract identity as Verse 151; excluded rows are explicitly classified and unchanged; eligible owners receive the server-issued Design Studio command; no design was applied merely by enabling Studio; and every future canonical Channel Hub recipe instance receives the approved exact binding through the server-owned creation/activation authority by default.

18. Final stop statement

Do not begin Reader work in this execution. The final report should hand Reader a clean starting fact: Channel Hub fleet enablement is closed, its default-binding policy is deterministic, and Channel Hub no longer needs per-Verse manual Design Studio activation during ordinary modern creation.

