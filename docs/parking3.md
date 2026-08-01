Rora — Backend Deployment Packaging Repair and Design Studio Binding Operator

Execution key: rora_backend_packaging_repair_design_studio_binding_operatorRecommended executor: Codex 5.6 SolExecution class: backend/deployment-boundary repair plus operator-only lifecycle authorityRepository: /home/iamnaym0ri/projects/roraBranch: mainContext posture: standalone; suitable for a fresh chatMaximum implementation passes: two internal passes plus final certification

1. Mission

Complete two tightly bounded pieces of work in one continuous execution:

Repair the production backend packaging failure caused by repository-levelshared/designStudio/** modules being absent from the deployed backend container.

Implement one safe, reversible, operator-only authority for inspecting, binding,unbinding, sealing, suspending, resuming, and architecturally rotating a Verse'sDesign Studio Shape Contract binding.

This is deployment-readiness tooling. Do not deploy, apply migrations, or bind areal Verse during this execution.

The implementation is complete when:

the backend starts successfully in a production-equivalent packaged filesystem;

the repository-level shared Design Studio authority remains singular;

deployment can no longer omit a required shared module silently;

an operator can safely manage a canary binding without editing JSONB manually;

a testing binding can be removed safely;

a sealed binding cannot be removed through the ordinary unbind path;

emergency suspension preserves the binding and its history;

architecture changes use an explicit, audited rotation path;

unrelated recipe-instance runtime flags are preserved;

no public/client authority or production activation is introduced.

2. Current operational truth

Treat the following as binding context, then verify it against repository truth beforeediting:

DS-R5 is GREEN and its closure amendment is complete.

The real Channel Hub Shape Contract is frozen and source-registered.

The final approved contract binding is:

Coordinate

Exact value

archetype

chat_community

recipe

channel_hub

recipe version

1

Shape Contract schema

1.3.0

presentation capability

1.1.0

contract hash

sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c

The earlier provisional sha256:1c9854ec...dd623 digest is superseded. It mustnever be bound, accepted through fallback, or silently upgraded.

Every real Channel Hub instance is currently unbound.

Source registration alone activates nothing.

An unbound instance must continue to receive no Design Studio command or runtimepresentation.

The existing profile mutation migrationbackend-logic/scripts/sql/2026-07-31_channel_hub_profile_mutation_authority.sqlis authored and disposable-PostgreSQL-proven but remains unapplied in the releaseenvironment.

No Design Studio binding migration has been approved or applied.

The attempted backend deployment failed before reaching the database.

2.1 Observed production crash

The production container repeatedly exited under Node.js 22 with:

Error [ERR_MODULE_NOT_FOUND]: Cannot find module
'/shared/designStudio/logic/presentationOverridesSchema.mjs'
imported from
'/app/verseArch/designStudio/designStudioService.js'

The log showed the same import failure across repeated container restarts. There wasno PostgreSQL error and no evidence that startup reached a database query.

The likely topology is that backend-logic/ was deployed as /app, while therepository-level shared/ directory was outside the service build context. Verify theactual build configuration instead of assuming this diagnosis is the complete cause.

3. Conflict and authority order

When sources disagree, use this order:

This owner-authorized brief.

AGENTS.md and locked repository architecture.

Executable repository truth and current deployment descriptors.

docs/variant-layer/DECISIONS.md.

DS-R5 closure truth, then DS-R4 and earlier reports.

Older prose or illustrative paths.

Do not weaken a current fail-closed rule merely because an older report describes anearlier dormant state.

4. Mandatory orientation before editing

Read every selected source completely through EOF before making a change.

4.1 Governing material

AGENTS.md;

docs/variant-layer-docs/variantContext.md;

docs/blueprint.md;

docs/variant-layer/DECISIONS.md;

the DS-R4 authority/persistence/Apply report;

the DS-R5 real Channel Hub Shape Contract freeze report, including its closureamendment;

the Channel Hub pre-DS-R5 preflight/integration-gate report;

the Channel Hub profile logical/Resource closure report;

the responsive parity closure report where relevant to production deployment only.

Find the actual current report paths rather than inventing replacements when names havechanged.

4.2 Deployment and package truth

Read every current deployment descriptor and ignore file, including where present:

Dockerfile(s);

railway.json / Railway service configuration;

nixpacks.toml;

root and backend package.json/lockfiles;

workspace configuration;

.dockerignore, .gitignore, .railwayignore, or equivalent;

build, start, release, health-check, and migration commands;

production environment/version configuration that is safe to inspect.

Do not print credentials or secret values.

4.3 Design Studio and recipe-instance authority

Read the complete relevant implementations under:

shared/designStudio/**;

backend-logic/verseArch/designStudio/**;

backend-logic/verseArch/shapeContracts/**;

backend-logic/verseArch/services/** for recipe-instance identity/writes;

recipe-instance schema/model/service/migrations;

public recipe-state projection and Command descriptor generation;

Config Core presentation region/runtime projection boundaries;

the current Design Studio tests and production-isolation suites.

Inventory every code path capable of writing verse_recipe_instances.runtime_flags.Do not create a second authority without first proving one is necessary.

5. Dirty-worktree and operational safety

Before editing:

record branch and exact HEAD;

inspect the complete worktree status;

classify all pre-existing modified/untracked files by owner/scope;

preserve all unrelated user and prior-agent changes;

identify whether the failed deployment commit contains every referencedshared/designStudio/** file;

identify whether the deployment excluded those files despite their presence in Git.

Forbidden throughout:

git reset --hard;

git clean;

broad checkout/revert;

stash, rebase, amend, or history rewriting;

broad staging;

shared or production database access;

migration application;

real Verse binding;

deployment, release, commit, push, or tag unless separately authorized after thisexecution.

6. Checkpoint A — mandatory pre-edit recon

Before editing, produce a concise internal checkpoint recording:

the exact module import chain that caused the crash;

whether the required shared file exists in the pushed revision;

the actual production build context, working directory, install command, startcommand, and resulting filesystem topology;

whether Docker, Nixpacks, Railway Root Directory, or another mechanism owns theservice image;

the smallest correct packaging repair;

the current canonical recipe-instance runtime-flag writer and its concurrencysemantics;

all other reachable runtime_flags writers;

the exact current parser/reader contract forruntime_flags.designStudio.shapeContractBinding;

whether sibling lifecycle metadata can be introduced additively without changingthe exact six-coordinate binding object;

the existing audit owner suitable for binding lifecycle events;

whether seal enforcement can reuse the existing writer/CAS authority;

whether any narrow migration is genuinely required;

every file intended for modification.

Continue automatically if the work remains within this brief. Stop and report beforeediting if the only safe design requires a new table, broad grant change, public API,production mutation, or material architecture outside recipe-instance binding.

7. Pass 1 — repair the production packaging boundary

7.1 Required result

The deployed backend must contain and resolve both the backend application and itsrepository-level shared authority. The expected logical topology is:

/app/
  backend-logic/
    verseArch/
    package.json
    ...
  shared/
    designStudio/
      logic/
      recipes/
      ...

The backend process should execute with /app/backend-logic as its application workingdirectory, or an equivalent topology that preserves repository-relative imports.

This topology is an acceptance model, not permission to overwrite correct existingplatform conventions. Adapt the implementation to the repository's actual deploymentowner after recon.

7.2 Packaging requirements

Build with the repository root available as the deployment context.

Include both backend-logic/** and shared/** in the runtime image/artifact.

Ensure ignore files do not discard shared/**.

Install backend dependencies once through the repository's supported package manager.

Start the backend through its existing supported start script.

Preserve Node ESM behavior and the one shared module authority.

Ensure health checks target the real backend listener and cannot pass before modulelinking/startup completes.

Keep development/test-only Studio fixtures and browser harnesses out of the backendruntime artifact.

7.3 Prohibited shortcuts

Do not:

duplicate shared/designStudio/** under backend-logic;

hand-maintain a backend copy of shared schemas;

convert imports to container-specific absolute paths such as /shared/...;

use a host-only symlink that will disappear from the image;

weaken imports with catch-and-ignore fallback;

make Design Studio optional merely to let startup succeed;

move browser/React code into the backend artifact;

patch only the current missing file while leaving other shared imports excluded.

7.4 Production-layout smoke proof

Add a deterministic test or script that assembles or inspects aproduction-equivalent filesystem/artifact and proves:

backend-logic/ exists at the expected runtime location;

every production-reachable shared/designStudio/** import exists;

importing designStudioService.js succeeds;

importing the production Shape Contract registry succeeds;

importing the backend entrypoint or an approved startup probe succeeds;

no synthetic fixture, frontend harness, or React module is required;

missing shared/** causes the proof to fail before deployment.

Do not make the proof depend on the developer's absolute checkout path.

7.5 Startup proof

Run the backend through the closest safe production-equivalent start command and provethat it remains alive through module linking and initialization. Do not connect to ashared or production database. Use established offline/dummy environment conventionswhere the repository supports them.

8. Pass 2 — canonical Design Studio binding authority

8.1 Naming boundary

This work seals a Design Studio instance binding, not the entire Verse and not theShape Contract itself.

The Shape Contract is already frozen.

A binding attaches one active recipe instance to that exact frozen contract.

Sealing records that the instance binding passed live certification and preventsordinary removal.

It must remain possible to suspend a sealed binding during an incident and rotate itduring an explicit architecture/contract update.

8.2 One canonical authority

Implement or extend one backend service/model authority for all binding lifecyclemutations. The operator CLI must call this authority rather than implementing JSONBmutation itself.

Requirements:

server/operator-only;

no public HTTP route;

no authenticated-user route;

no browser access;

no client role or payload grants authority;

no raw runtime_flags in public projections;

reuse the existing recipe-instance writer/CAS/locking owner where possible;

preserve unrelated runtime flags exactly;

validate through PRODUCTION_SHAPE_CONTRACT_REGISTRY;

operate on the exact active recipe instance for the requested Verse;

fail closed on pinned legacy, predefined, inactive, foreign-recipe, missing, orambiguous instances.

8.3 Operator CLI

Create one repository-conventional operator entry point, expected near:

backend-logic/scripts/ops/designStudioBinding.mjs

The actual filename may follow an existing operator-script convention discovered duringrecon. Document the final command exactly.

Required commands:

node backend-logic/scripts/ops/designStudioBinding.mjs inspect \
  --verse-id <id>

node backend-logic/scripts/ops/designStudioBinding.mjs bind \
  --verse-id <id> \
  --expected-contract-hash <hash> \
  --confirm

node backend-logic/scripts/ops/designStudioBinding.mjs unbind \
  --verse-id <id> \
  --expected-contract-hash <hash> \
  --reason "<reason>" \
  --confirm

node backend-logic/scripts/ops/designStudioBinding.mjs seal \
  --verse-id <id> \
  --expected-contract-hash <hash> \
  --certification-ref "<bounded reference>" \
  --release-ref "<commit or release reference>" \
  --confirm

node backend-logic/scripts/ops/designStudioBinding.mjs suspend \
  --verse-id <id> \
  --reason "<emergency reason>" \
  --confirm

node backend-logic/scripts/ops/designStudioBinding.mjs resume \
  --verse-id <id> \
  --confirm

node backend-logic/scripts/ops/designStudioBinding.mjs rotate \
  --verse-id <id> \
  --expected-contract-hash <old-hash> \
  --next-contract-hash <new-hash> \
  --reason "<architecture change>" \
  --confirm-architecture-change

Provide --help and public-safe typed errors. A machine-readable inspect --json modeis permitted if it emits only the safe fields defined below.

Every mutation command must support --dry-run. Dry-run must be the default when therequired confirmation argument is absent; it must perform zero writes.

Credentials must come from established server/operator environment configuration, neverfrom command-line secret arguments. Do not print them.

8.4 Lifecycle state machine

Implement the following semantic lifecycle:

UNBOUND
  -> bind
TESTING
  -> unbind
  -> seal
SEALED
  -> suspend
  -> rotate
SUSPENDED
  -> resume
  -> rotate

Rules:

bind creates an exact binding in TESTING state.

TESTING is live only for the intentionally selected canary instance; the normalowner authority and exact registry binding still gate all access.

unbind is allowed only from TESTING.

seal changes lifecycle metadata only; it must not alter the six contractcoordinates or presentation values.

SEALED -> UNBOUND is forbidden.

SUSPENDED -> UNBOUND is forbidden.

suspend disables Studio command/runtime eligibility without deleting the sealedbinding, Config Core history, profile data, or audit lineage.

resume restores the identical sealed binding and refuses if its contract is nolonger registered and compatible.

rotate is the only normal path from a sealed/suspended binding to a new contract.

rotate requires explicit architecture-change confirmation, the exact expected oldhash, and a different registered frozen compatible next contract.

rotation returns lifecycle state to TESTING; the successor must pass certificationand be sealed separately.

there is no ordinary unseal command.

arbitrary root/service-role SQL remains outside the supported operator contract andmust not be presented as a normal workflow.

8.5 Persisted shape

Preserve the existing exact binding location:

runtime_flags.designStudio.shapeContractBinding

The binding object remains the exact six-coordinate object expected by DS-R4/DS-R5:

{
  "archetypeKey": "chat_community",
  "recipeKey": "channel_hub",
  "recipeVersion": 1,
  "contractSchemaVersion": "1.3.0",
  "presentationCapabilityVersion": "1.1.0",
  "contractHash": "sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c"
}

Do not add lifecycle fields inside that exact object.

Add a versioned sibling lifecycle descriptor only if current exact schema ownership cansupport it safely. Reconcile final names with repository conventions while preservingthese semantics:

{
  "designStudio": {
    "shapeContractBinding": {
      "archetypeKey": "chat_community",
      "recipeKey": "channel_hub",
      "recipeVersion": 1,
      "contractSchemaVersion": "1.3.0",
      "presentationCapabilityVersion": "1.1.0",
      "contractHash": "sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c"
    },
    "bindingLifecycle": {
      "schemaVersion": 1,
      "state": "testing",
      "sealedAt": null,
      "sealedBy": null,
      "certificationRef": null,
      "releaseRef": null
    }
  }
}

For a sealed binding, populate server-owned seal time/operator identity and the boundedcertification/release references. Do not trust a client-supplied timestamp or actor asauthority.

If the current schema cannot safely contain lifecycle metadata, do not silently inventa second authority. Stop and report the smallest reviewed extension required.

8.6 Registry-owned binding values

The operator may accept an expected hash as a stale/wrong-release guard, but it mustderive and validate all binding coordinates from the production registry. It must notaccept arbitrary contract JSON, arbitrary schema coordinates, import paths, orcontract-supplied executable data.

For the current Channel Hub contract, only the final full hash is valid. Unknown,nearest, provisional, draft, deprecated, test-only, wrong-schema, wrong-capability, andwrong-recipe contracts fail closed.

8.7 Concurrency and mutation guarantees

Every mutation must:

load the exact Verse and active recipe instance;

verify exact Verse, archetype, recipe key, recipe version, status, and current bindingstate;

use row locking or exact compare-and-swap through the canonical writer;

accept an expected current hash for destructive/replacement operations;

preserve unrelated root and sibling runtime flags;

be deterministic and idempotent;

make concurrent contenders produce one winner;

re-read through the production binding resolver before reporting success;

emit bounded typed outcomes;

create one bounded audit event through the existing audit owner;

never log request bodies, full runtime flags, credentials, Config Core documents,private profile fields, Resource URLs, or tokens.

Same command, target, expected state, and idempotency coordinate should return theoriginal safe result where existing operator conventions support replay. A changedpayload under the same idempotency coordinate must refuse.

8.8 Existing presentation overrides

Binding/unbinding must never silently delete Config Core history or presentationoverrides.

inspect must state whether dormant presentation overrides already exist.

bind must warn when an existing compatible override document will become active.

If existing overrides would reactivate, require an explicit acknowledgement followingrepository conventions.

unbind makes runtime projection absent but preserves append-only history and durabledata, matching DS-R4 rollback posture.

rotate must validate existing durable presentation state against the successorcontract before changing the binding.

Incompatible state must fail closed. Do not auto-rewrite or discard owner values.

8.9 Safe inspect output

inspect may display only:

Verse ID and safe Verse label/slug if already sanctioned;

recipe-instance ID;

archetype, recipe key, recipe version, and active status;

bound or unbound;

lifecycle state;

exact contract coordinates and hash;

whether the production registry recognizes the binding;

whether the current instance resolves for owner Command eligibility;

whether compatible dormant presentation overrides exist;

seal time, certification reference, and release reference;

typed incompatibility or suspension reason category.

Do not dump raw JSONB, membership records, actor identity internals, tokens, privateprofile content, Resource descriptors, URLs, or database connection information.

8.10 Runtime semantics

Prove the production resolver and Command boundary interpret lifecycle state correctly:

State

Command descriptor

Runtime presentation

Ordinary unbind

unbound

absent

null

n/a

testing

owner-only when otherwise eligible

exact bound contract

allowed

sealed

owner-only when otherwise eligible

exact bound contract

refused

suspended

absent

null

refused

Suspension must preserve the exact binding for later resume/rotation. Unbound andsuspended Verses must fall back to their accepted recipe presentation without mutatingConfig Core or profile state.

9. Migration verdict

Prefer NO_NEW_MIGRATION_REQUIRED if the existing recipe-instance JSONB, canonicalwriter, CAS/locking, and audit owners can enforce the lifecycle safely.

Do not classify application-only convenience as database enforcement. Explicitly statewhat prevents ordinary unbinding of a sealed instance and what privileged break-glasscapability still exists.

If genuine enforcement requires a narrow SQL function or schema extension:

explain why existing authorities are insufficient;

author the smallest additive migration;

make it idempotent;

use fixed search_path and exact grants;

revoke public/anonymous/authenticated execution;

prove it in disposable PostgreSQL, including concurrency and rollback;

do not apply it to a shared or production database;

do not combine it with the existing profile mutation migration.

No new table, broad role/grant system, generic feature-flag framework, or public writeris authorized without stopping for owner review.

10. Verification matrix

10.1 Packaging and startup

Prove:

the failed revision's missing-file condition is reproduced by the old packagingtopology;

the corrected artifact contains all production-reachable shared modules;

designStudioService.js imports successfully;

the production contract registry imports successfully;

the backend reaches healthy startup in the safe production-equivalent environment;

removal of shared/** makes the smoke gate fail;

no synthetic fixture/harness/React dependency enters the backend runtime artifact;

build/start commands work from a fresh checkout/artifact, not only the dirty localworkspace.

10.2 Binding lifecycle

Prove at minimum:

inspect on an unbound eligible instance;

bind produces exact TESTING state;

repeated identical bind is idempotent;

wrong Verse, inactive instance, wrong recipe, wrong version, predefined and pinnedlegacy targets refuse;

unknown, provisional, draft, deprecated, test-only and wrong-hash contracts refuse;

unrelated runtime flags survive bind, unbind, seal, suspend, resume, and rotate;

testing bindings may unbind;

unbind preserves durable presentation history and warns about dormant overrides;

sealed bindings cannot unbind;

sealing records bounded certification/release metadata exactly once;

suspend disables Command/runtime resolution while retaining the sealed binding;

resume restores the identical sealed binding;

rotate requires explicit architecture-change confirmation;

rotate accepts only a registered frozen compatible successor;

rotate returns to TESTING;

incompatible durable overrides block rotation with zero mutation;

stale expected hash refuses;

concurrent mutations have one winner;

a failed audit/mutation transaction creates no partial lifecycle change;

public recipe state never exposes raw binding lifecycle/runtime flags;

client role spoofing grants nothing;

no command mutates Config Core presentation data or profile data.

10.3 Regression floors

Run the relevant current repository floors, including:

backend syntax/startup;

Design Studio DS-R1 through DS-R5 logical/authority/registry/isolation suites;

DS-R4 Apply/rollback and PostgreSQL proofs where safely runnable;

DS-R5 contract/runtime/ingestion/closure suites;

recipe-instance writer/identity/public-projection tests;

Config Core relevant regression;

Channel Hub backend/profile/Resource regression;

production isolation and marker scans;

frontend production build if deployment descriptor changes can affect it.

Do not weaken or delete failing tests to obtain GREEN. Classify proven pre-existingfailures separately with source evidence.

11. Checkpoint B — final certification

Before declaring completion, verify:

the production-equivalent backend starts;

the packaging cause and correction are proven, not inferred;

exactly one binding mutation authority exists;

the CLI is a thin operator interface;

the exact final Channel Hub hash is accepted and the superseded hash refused;

every lifecycle transition and forbidden transition is tested;

sealed bindings cannot use ordinary unbind;

suspension and rotation are reversible and audited;

no real Verse, shared database, migration, deployment, commit, or push occurred;

all scoped tests and relevant regression floors are green.

12. Required report

Write one report under the existing Variant Layer/Design Studio report convention. Itmust include:

executive verdict;

baseline HEAD and worktree ownership;

exact deployment crash cause;

old and corrected build/runtime topology;

files changed;

binding authority and persisted shape;

complete CLI command reference;

lifecycle and forbidden transitions;

concurrency/idempotency/audit behavior;

dormant-override behavior;

migration verdict;

test and startup proof ledger;

security/adversarial matrix;

residual risks;

exact deployment and canary handoff;

no-deploy/no-mutation statement.

Verdicts:

GREEN: packaging and operator lifecycle are complete and certified.

YELLOW: bounded implementation exists but a migration/authority/operational decisionremains before release.

RED: unsafe packaging, dual writer, binding bypass, data-loss risk, or inability toenforce sealed lifecycle.

13. Post-GREEN release handoff — document only, do not execute

The report must provide exact commands for the real release operator, following thisorder:

review the complete diff and intentional release commit;

commit and push through the normal reviewed process;

ensure the backend deployment uses the corrected repository-root artifact;

review and apply the existing profile mutation migration;

verify its function definition and service-role-only grants;

deploy the corrected backend;

verify backend startup and health;

deploy the frontend;

inspect one intentionally chosen owner/canary Channel Hub Verse;

bind that Verse in TESTING using the final exact hash;

perform live authenticated certification:

owner sees the Studio command;

non-owner does not;

Bootstrap verifies the exact binding;

dry-run writes nothing;

Apply persists one reversible change;

refresh resolves it through the real Channel Hub renderer;

reset returns the frozen contract base;

preset selection, desktop, tablet, phone, profile, Resource, conflict, and replaypaths pass;

an unbound comparison Verse remains unchanged;

unbind immediately if certification fails;

seal the binding with certification and release references only after all livechecks pass;

use suspend, not unbind, for an emergency after sealing;

use rotate, not unbind, for a future reviewed architecture/contract successor.

14. Final stop boundary

This execution must not:

deploy backend or frontend code;

apply the profile mutation migration;

apply any newly authored migration;

connect to or mutate a shared/production database;

bind, unbind, seal, suspend, resume, or rotate a real Verse;

stamp every Channel Hub automatically;

expose binding authority through Command, Creator, Design Studio, or a public route;

alter the frozen Channel Hub contract hash;

alter its fourteen-property owner-approved ledger;

change Channel Hub presentation/UI;

change profile content or Resource ownership;

rewrite Config Core history;

restore the retired legacy profile writer;

commit, push, merge, tag, or release unless separately authorized.

The endpoint is a GREEN implementation and deployment handoff, not productionactivation.

Success statement: The backend packages the single repository-level Design Studioauthority correctly and passes a production-layout startup gate. One canonical,operator-only binding lifecycle can inspect, bind, test-unbind, seal, suspend, resume,and rotate exact registered Shape Contract bindings without exposing authority,overwriting sibling flags, deleting durable presentation history, or touching a realVerse during implementation.