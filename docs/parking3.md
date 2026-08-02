Channel Hub Live Design Studio, Profile + Legacy Designer Investigation Brief

Execution key: channel_hub_live_design_studio_profile_legacy_designer_investigationExecutor: Codex 5.6 SolExecution class: source recon + read-only production diagnosis + live certificationRepository: /home/iamnaym0ri/projects/roraTarget Verse: 151 (chatc)Current intended release: bbdd16c707e351ce79c870db97f2100b19045759 or a reviewed descendantRequired outcome: prove the root cause of all three live integration defects and return the smallest evidence-backed correction planImplementation authorization: none — investigate and report only

1. Mission

Perform one continuous, evidence-led investigation of three production symptoms:

The new global Design Studio opens its full-screen host in bound Verse 151, but stops at:

Design Studio is unavailableThe server did not authorize this Design Studio session.

The legacy Channel Hub Customize design overlay is still reachable even though it was understood to be archived/replaced.

The new Channel Hub profile overlay mounts but does not load its projection. The live surface displays:

Profile unavailableCouldn't refresh this profile.STALE

Do not assume these symptoms share one cause. They may share deployment, session, route-mount, or release-skew factors, but each path must be proven independently. Establish the deployed versions, reconstruct all three source paths, inspect the live authenticated read paths, and prove where each behavior originates.

The investigation must answer:

Is production running the intended frontend and backend commits?

Does GET /verses/151/recipeState emit a valid Design Studio descriptor for the authenticated owner?

Does the descriptor survive Command registration, intent dispatch, overlay construction, and the runtime's exact local preflight?

Is GET /verses/151/design-studio/bootstrap emitted at all?

If emitted, what exact server gate rejects or accepts it?

Is the persisted TESTING binding still exact, active, and compatible?

Why is the legacy design:customize command/sheet still registered and reachable?

Was “archived” only documented intent, a fixture-only retirement, or an incomplete production integration?

Which profile renderer mounted: the new recipe-owned overlay or a legacy fallback?

What exact profile projection request was emitted, which target coordinates did it use, and what response or client rejection produced STALE?

Is profile loading blocked by deployed route skew, authentication, target identity, viewer-safe projection, Resource resolution, response adaptation, or stale-response suppression?

Is the profile mutation-authority migration installed, and is it actually relevant to this read failure rather than merely correlated with the release?

What is the narrowest safe fix for each defect, and which tests must certify it?

This is not a fix execution. Do not edit source, mutate production, apply SQL, change deployment configuration, upload profile media, or redeploy. If a defect is obvious, document the exact owning file, branch, and proposed test; do not patch it.

2. Binding and release facts to treat as hypotheses until live-verified

The owner has already run the operator binding flow for Verse 151, and the confirmed result reported bound: true. Treat that as strong context, but verify the current state read-only because production state may change independently of Git.

Expected recipe instance:

Coordinate

Expected value

Verse

151 (chatc)

recipe instance ID

704f42b4-dc85-49bc-a82c-fe83fdde2e07

archetype

chat_community

recipe

channel_hub

recipe version

1 in storage; normalized to "1" where contract-facing

instance status

active

lifecycle

TESTING (runtime-eligible; sealing is not required)

Shape Contract schema

1.3.0

presentation capability

1.1.0

contract hash

sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c

The intended service-local architecture at commit bbdd16c7 is:

Railway root:   /backend-logic
Builder:        Railpack Node auto-detection
Node:           22.x
Start:          node server.js
Backend core:   backend-logic/verseArch/designStudio/core/**
Frontend core:  rora-frontend/src/designStudio/core/**

The repository-root shared/designStudio/** package no longer exists. The following are deliberately absent and must not be recreated:

root Dockerfile;

root .dockerignore;

backend-logic/railway.json;

Procfile;

root shared/designStudio/** runtime source.

Do not recommend changing Railway's root to / or restoring Docker. That was a superseded packaging experiment, not the current architecture.

3. Governing evidence and conflict order

Use the current chat context, but do not trust the chat as executable truth. Reconstruct the result from current source and live evidence.

Read before diagnosing:

AGENTS.md through EOF.

The current repository status, branch, HEAD, and recent commits around:

2c0303304e87b5cd2a484d2039630c4d90813571;

56750edca2872b0494dbd71b7316f819e0c90fdc;

bbdd16c707e351ce79c870db97f2100b19045759.

The complete current handoff/context packet titled Design Studio File Migration and Live-Error Handoff, if present in the repository or supplied chat attachments.

docs/reports/backend-design-studio-service-migration-deployment-sweep-2026-08-01.md.

The binding-operator report, using its lifecycle/SQL sections but treating its Docker packaging guidance as superseded.

The final Channel Hub profile blueprint, three-pass implementation report, logical/persistence/Resource closure report, and pre-DS-R5 integration gate.

DS-R3, DS-R4, and final DS-R5 reports only where they define the overlay, runtime authority, real Channel Hub contract, profile surface, or legacy retirement intent.

Current source for every hop named in §§6–8 below.

Conflict order:

current owner direction in this brief;

current executable repository truth;

live sanitized production evidence;

current decisions and accepted blueprints;

predecessor reports;

superseded packaging prose.

When report prose and source differ, report the mismatch explicitly and follow source.

4. Hard safety boundary

This is a read-only investigation.

Allowed

source inspection;

local read-only tests and import checks;

public health/version checks;

an already-authorized production browser/session;

authenticated GET requests already made by the product;

browser Network, Console, and rendered-state inspection;

sanitized Railway/Vercel deployment metadata and backend logs;

the binding operator's inspect command;

read-only inspection of deployment migration records that are already exposed through the established operator/deployment workflow;

screenshots/evidence that contain no secrets or private content;

a local fixture/harness reproduction if it makes no external writes.

Forbidden

bind, unbind, seal, suspend, resume, or rotate;

dry-run or apply against production;

any Config Core, profile, recipe-instance, Resource Core, or database mutation;

profile save, profile reset, media intake/upload/discard, moderation/member action, or legacy profile edit;

SQL execution or migration application;

deployment, rollback, restart, redeploy, commit, push, PR, or branch operation;

Railway/Vercel root, builder, environment, domain, or start-command changes;

restoring Docker or root-shared Design Studio source;

using the legacy designer as a workaround;

exposing cookies, bearer tokens, authorization headers, credentials, connection strings, private profile data, or raw environment values;

asking the owner to paste credentials, cookies, tokens, or secrets into chat.

If authenticated live access is unavailable, do not fabricate certification. Complete public/source checks, identify the exact missing evidence, and provide a short manual capture recipe for the owner. If the environment supports manual browser takeover, pause for the owner to authenticate directly rather than requesting credentials.

5. Required investigation structure

Run four checkpoints in one execution. Pause only when live authentication or access is genuinely blocking; otherwise continue automatically.

Checkpoint A — source and deployment recon

Establish current truth before opening the Studio:

Record branch, HEAD, clean/dirty status, and whether bbdd16c7 is an ancestor of current HEAD.

Confirm the current tree is service-local and contains no production import of root shared/designStudio/**.

Confirm backend startup and route mounting from the current source.

Identify how /health exposes the deployed SHA.

Determine the actual Railway backend deployed SHA and the actual Vercel frontend deployed SHA independently.

Confirm the backend deployment uses /backend-logic + Railpack and is not running the failed Docker topology.

Record whether production logs show a clean startup, route-attachment failure, import failure, dependency degradation, or recipe-state descriptor error.

Do not infer one service's SHA from the other. Do not infer a successful deploy from origin/main.

Checkpoint A exit: both deployed versions are known, or the exact inability to obtain one is documented; the current source paths for all three symptoms are mapped.

Checkpoint B — live new-Studio authorization certification

Use the authenticated owner session for Verse 151 if available. Perform the sequence in §6 exactly and determine whether failure occurs:

while the server builds recipeState.design_studio;

while frontend Command code validates/transforms it;

while verseNav.jsx/the overlay transports it;

in DesignStudioRuntime local exact-descriptor preflight;

or after an actual Bootstrap call reaches the backend.

Checkpoint B exit: the first failing gate is proven with source plus live evidence. “The server rejected it” is not sufficient without a request and response.

Checkpoint C — legacy designer reachability certification

Trace the old designer independently using §7. Prove:

where design:customize is registered;

where OPEN_DESIGN_CUSTOMIZE_SHEET is dispatched/handled;

which recipe/viewer/state gates make it visible;

whether current binding eligibility is consulted;

whether the old sheet is reached through Command, another UI affordance, or both;

whether a report claimed retirement without a production code transition;

what exact condition should suppress or remove it for Channel Hub.

Checkpoint C exit: the legacy command's complete live/source reachability chain is documented, including the exact missing retirement/suppression gate.

Checkpoint D — live profile projection certification

Trace the new Channel Hub profile from its trigger and target identity through the frontend host/controller/transport, authenticated backend route, viewer-safe projection, Resource descriptor resolution, safe adapter, and rendered state.

Prove whether STALE results from:

no projection request;

a failed request;

an accepted response rejected by the frontend contract;

a late response discarded by generation/target protection;

an unavailable Resource sub-projection incorrectly escalating the whole profile;

route/deployment skew;

authentication/owner/member authority;

or another source-backed branch.

Correlate the result with the Design Studio evidence without presuming a shared root cause.

Checkpoint D exit: the first failing profile gate is proven with source plus live evidence, and the relevance or non-relevance of the profile SQL migration is stated honestly.

6. New Design Studio investigation protocol

6.1 Prove the current source semantics

Inspect at minimum:

the recipe-state HTTP route/controller/service;

production Shape Contract registry and lifecycle resolver;

Design Studio command-descriptor construction;

frontend recipe-state ingestion;

runtime command creation/validation;

verseNav.jsx intent handling and overlay construction;

Verse.jsx payload/Verse ID handoff;

DesignStudioRuntime.jsx exact descriptor preflight;

Bootstrap transport/controller/service/authority path;

binding lifecycle parser/model/service and operator inspect implementation.

In bbdd16c7, the exact visible sentence is associated with local descriptor preflight. Verify current HEAD/deployed source rather than assuming that remains true.

For the known implementation, the descriptor must satisfy all of:

descriptor.status === "available"
descriptor.owner === "design_studio"
descriptor.intent.type === "OPEN_DESIGN_STUDIO"
descriptor.intent.verseId equals the verseId prop
descriptor.binding exists
descriptor.binding.contractHash is a string

Pay special attention to strict equality and type normalization for Verse ID (151 number versus "151" string), recipe version (1 versus "1"), and the descriptor object surviving command/overlay serialization unchanged.

Map the live source chain exactly:

GET /verses/151/recipeState
  -> recipeState.design_studio
  -> runtime command registration
  -> OPEN_DESIGN_STUDIO
  -> overlay descriptor props
  -> Verse payload id / verseId prop
  -> DesignStudioRuntime exact descriptor check
  -> GET /verses/151/design-studio/bootstrap (only if preflight passes)

6.2 Verify binding state read-only

From the repository root, with the already-established authorized production environment only, run:

node backend-logic/scripts/ops/designStudioBinding.mjs inspect \
  --verse-id 151 \
  --json

If current CLI syntax differs, inspect --help and use only the equivalent non-mutating command.

Record only non-secret fields necessary to establish:

Verse/recipe instance identity;

instance status;

bound state;

lifecycle state;

exact contract coordinates/hash;

registry recognition;

owner command eligibility;

canonical presentation compatibility;

suspension/seal state.

Do not rerun bind --confirm, even if an application request fails.

6.3 Inspect recipeState safely

In the authenticated owner browser, inspect the response body for:

GET /verses/151/recipeState

Retain only:

design_studio.status
design_studio.owner
design_studio.intent.type
design_studio.intent.verseId  (including its JSON type)
design_studio.binding.contractHash

Also record the Verse ID value/type passed into the overlay/runtime if it can be observed without exposing unrelated state.

Expected descriptor:

status: available
owner: design_studio
intent.type: OPEN_DESIGN_STUDIO
intent.verseId: 151 (semantically and type-compatibly equal to runtime verseId)
binding.contractHash: sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c

If design_studio is null, correlate with sanitized backend logs around descriptor resolution. The service may deliberately fail closed to null, so absence alone does not identify binding versus owner versus registry versus dependency failure.

6.4 Determine whether Bootstrap exists

Clear the browser Network panel, launch the new Design Studio exactly once, and look for:

GET /verses/151/design-studio/bootstrap

If there is no Bootstrap request

The failure is client-side before server Bootstrap. Compare, value by value and type by type:

recipe-state descriptor;

command descriptor;

intent payload;

overlay props;

runtime verseId prop;

current deployed frontend source.

Identify the first point of loss or mismatch. Check stale recipe-state caching and mixed frontend/backend versions, but do not use “stale” as an explanation without proof.

If Bootstrap is sent

Capture only:

request path;

HTTP status;

safe JSON response body;

frontend deployed SHA;

backend deployed SHA;

a bounded sanitized server log correlation.

Interpret status and body together:

Result

Meaning to verify

route-shaped 404 absent

old/unmounted backend is possible

404 {code:"not_found"}

current route ran; Verse resolution failed

401

session rejected

403 {code:"forbidden"}

active-owner check failed

409 {code:"design_studio_unavailable"}

exact instance/lifecycle/registry/config eligibility did not resolve

429

keyed rate limit

503 {code:"dependency_unavailable"}

required authority unavailable

500 {code:"internal_error"}

correlate with sanitized backend logs

200

inspect the frontend processing failure after Bootstrap

Do not call dry-run or Apply as part of this investigation.

6.5 Refresh discipline

Hard refresh or sign out/in only after deployed SHA, recipe-state descriptor, and request path are captured. A refresh is a confirmation step, not a diagnosis.

7. Legacy Customize Design investigation protocol

The legacy overlay is a separate production path. The current handoff already reports that design:customize and OPEN_DESIGN_CUSTOMIZE_SHEET still exist. Verify current source and live behavior.

7.1 Source recon

Search the complete repository for at least:

design:customize
OPEN_DESIGN_CUSTOMIZE_SHEET
Customize design
customize design
design_customize
presentation preset
accent override

Trace every relevant definition and consumer through:

backend/server Command descriptors, if any;

frontend universal/static/runtime Command providers;

recipe-owned command adapters;

verseNav.jsx or equivalent intent dispatcher;

the action-sheet/overlay host;

the legacy design component and its state/persistence path;

any direct button/menu outside Command;

tests that assert the old command or overlay still exists;

reports/decisions claiming it was archived, retired, or superseded.

Do not stop at the visible component. Produce the full reachability chain:

eligibility source
  -> command/affordance registration
  -> intent dispatch
  -> overlay/sheet mount
  -> legacy state/read/write owner

Classify the legacy path:

production-reachable or fixture-only;

Channel Hub-specific or global/shared;

owner-only, role-derived, or ungated;

read-only, local-only, or still persistence-capable;

aware or unaware of the new exact Design Studio binding;

aware or unaware of new Shape Contract eligibility.

Explicitly determine whether it can still write old design state. Do not perform such a write.

7.2 Live certification

With the same Verse 151 owner session:

Record every visible design command/affordance and its stable identifier if exposed.

Confirm whether both the new Design Studio and old Customize Design are present simultaneously.

Open the old overlay once without changing any value.

Record which command/intent fired, whether any network request occurred, and which component mounted.

Close it without saving.

Confirm whether its presence changes after a hard refresh with the exact TESTING binding intact.

No fields may be changed, previewed into a durable state, saved, or applied.

7.3 Retirement truth

Compare source to the accepted intent:

For an eligible bound Channel Hub Verse, the new Design Studio is the sole design authority. The legacy Channel Hub design command/sheet must not be registered or reachable.

Determine which of these is true:

retirement was never implemented;

retirement was implemented only in a dormant/fixture path;

a production suppression gate exists but receives the wrong eligibility value;

a duplicate command provider bypasses the suppression gate;

the legacy overlay is launched outside Command;

deployed frontend is stale and predates retirement;

another source-backed cause.

If the intended unbound behavior is not explicit in current decisions, do not invent it. Report two possible policies for later owner selection:

retire the old Channel Hub designer unconditionally; or

suppress it whenever the exact new Design Studio descriptor is available, then retire it globally after rollout.

For Verse 151 while exact-bound and eligible, simultaneous reachability is a defect regardless of the broader rollout policy.

8. Channel Hub profile investigation protocol

The visible overlay appears to be the new recipe-owned profile presentation, but source and live evidence must confirm that. Do not infer the failing backend operation from the words Profile unavailable or STALE alone.

8.1 Prove the exact visible-state branch

Search current source for the exact and semantic equivalents of:

Profile unavailable
Couldn't refresh this profile.
STALE
profile_unavailable
stale

Trace the rendered branch backward through, at minimum:

the mounted profile overlay/renderer;

ChannelHubProfileHost.jsx or its current equivalent;

the profile controller/state machine;

request-ledger, abort, request-generation, and stale-response logic;

profile transport and safe client contract/adapter;

current profile HTTP routes/handlers/services;

viewer-safe profile projection and account/subaccount authority;

Resource Core avatar/banner descriptor batching and rendition projection;

recipe profile policy/surface selection;

the profile trigger/intent from member rail, message author, People context, or self identity.

Record the exact condition that renders STALE. Determine whether it means:

a previously known projection is retained after a refresh failure;

no valid projection ever loaded;

the current target changed while a request was pending;

or another state defined by source.

Do not call it a backend failure until a request and response prove that.

8.2 Reconstruct the profile request chain

Map the actual current identifiers and route rather than inventing them:

profile trigger + target
  -> OPEN_PROFILE (or current intent)
  -> Channel Hub recipe profile renderer
  -> controller open generation
  -> profile transport GET
  -> authenticated backend route
  -> Verse + active membership + viewer relationship
  -> safe profile projection
  -> batched avatar/banner Resource resolution
  -> safe frontend adapter
  -> ready / stale / unavailable render

For every boundary, record the exact Verse coordinate, target subaccount coordinate, viewer relationship, and request-generation identifier only in non-sensitive form. Pay attention to:

numeric/string ID mismatch;

self target versus another-member target;

stale subaccount ID retained from an earlier surface;

target coordinates derived from the browser instead of the server;

frontend expecting a payload version/shape different from the deployed backend;

unknown-key rejection versus safe unknown-key dropping;

available/absent/unavailable media semantics;

a missing image incorrectly failing the full projection;

a request aborted or discarded after the overlay mounted;

profile surface selection falling back to a legacy renderer.

8.3 Live read-only profile certification

Use the authenticated owner session and begin with the owner's own profile or the exact profile target that produced the supplied screenshot.

Clear Network and Console.

Open the profile once from its normal Channel Hub affordance.

Record which renderer/component is mounted if observable safely.

Identify the exact profile projection request(s).

Capture only:

request method and path;

safe route parameters, with private opaque identifiers redacted in the report if unnecessary;

HTTP status;

public-safe error code/message;

response envelope kind/version and top-level field names if successful;

frontend/backend deployed SHAs;

bounded sanitized backend logs for the correlation window.

Wait long enough to distinguish initial load, refresh failure, retry, and stale retention—without clicking Save, Edit, media, moderation, or member actions.

Close the overlay and confirm exact focus return only if doing so requires no mutation.

Do not include profile content, raw subaccount payloads, internal user IDs, Resource storage data, rendition URLs, cookies, or headers in the report.

If safe and policy-permitted, repeat only the request-status check on one other already-visible member to distinguish self-only projection failure from profile-wide failure. Do not record or reproduce that member's profile content. If not necessary, do not perform the second check.

Classify the live outcome:

Observation

Next source question

no request

trigger, target, controller generation, or transport guard

route-shaped 404 absent

deployed backend/route skew

401

session/authentication acceptance

403

active membership/viewer projection authority

typed 404/unavailable

Verse/subaccount/target resolution or policy

409

source-defined revision/compatibility gate; do not guess

503

dependency/Resource/profile authority availability

500

correlate source-owned error and sanitized logs

200, then STALE

response contract, safe adapter, generation, or state-machine rejection

profile text succeeds but media fails

Resource sub-projection must degrade safely rather than fail the profile

Use current source to interpret exact status codes; this table is a routing aid, not authority.

8.4 Migration relevance check

The profile logical closure authored:

backend-logic/scripts/sql/2026-07-31_channel_hub_profile_mutation_authority.sql

Verify from existing deployment/migration records whether it is installed. Do not apply it and do not execute a profile mutation to test it.

Then establish whether the failing read/projection path actually calls or depends on mutate_channel_hub_profile_v1. The expected architecture uses that RPC as the canonical writer; a read-only profile open should not be diagnosed as migration failure unless executable source or logs prove a dependency.

The report must say one of:

migration missing and directly causal;

migration missing but not causal to profile read;

migration installed and not causal;

migration state unverified due to access, with source showing whether it could be causal.

8.5 Cross-symptom correlation

After independently proving the new Studio and profile paths, compare them:

Shared observation

Possible shared layer to prove

both requests absent

stale/mismatched frontend or intent plumbing

both 401

session/cookie/backend authentication

both route-absent 404

old backend or missing route mount

both dependency failures

shared backend dependency/health degradation

Studio fails local preflight; profile request fails server-side

separate defects

profile 200 rejected client-side; Studio descriptor mismatches client-side

frontend/backend contract skew

Do not collapse them into one root cause merely because they appeared after the same deployment.

9. Evidence requirements

Capture a small, sanitized evidence set. Do not store secrets or whole private payloads.

Required artifacts in the final report:

current local HEAD and deployed frontend/backend SHAs;

production-layout confirmation (Railpack /backend-logic, no Docker topology);

read-only binding inspection summary;

five-field sanitized recipeState.design_studio summary with JSON types;

explicit Bootstrap result: not emitted, or emitted with path/status/safe body;

first failing new-Studio gate with file/function references;

legacy command reachability map with file/function references;

live proof that both commands are or are not simultaneously present;

exact profile renderer and request timeline;

sanitized profile response classification and first failing gate;

profile migration relevance result;

bounded sanitized logs for each failed server branch, if the backend participates;

screenshots only where they materially prove the visible command or failure state.

If a browser console error is relevant, quote only the error category/message and owned stack frames; omit tokens, URLs containing secrets, and unrelated user data.

10. Required root-cause standard

Do not return a speculative list alone. For each symptom, identify:

Field

Required content

symptom

exact visible/live behavior

first failing gate

earliest proven incorrect branch

authority owner

module/service that owns the decision

source proof

exact file/function/condition

live proof

request/response/descriptor/command evidence

contributing factor

deployment skew, type mismatch, stale state, missing gate, etc.

non-cause

plausible theory disproven by evidence

smallest correction

bounded fix proposal only

certification

exact tests/live checks required after a future fix

Do not label the new Studio issue “binding failed” merely because the UI says unauthorized. Do not label the legacy sheet “cached” merely because it remains visible. Do not label the profile issue “migration failure” merely because a migration exists. Prove all three.

11. Fix-plan constraints for the report

The final report may propose fixes, but must not implement them.

Any future new-Studio fix must preserve:

exact frozen contract/hash matching;

active-owner server authority;

TESTING/SEALED lifecycle eligibility and SUSPENDED fail-closed behavior;

no client role as authority;

lazy Studio loading;

no synthetic fixture/probe content in production;

no Config Core write before explicit dry-run/review/Apply;

current service-local backend/frontend architecture and parity gate.

Any future legacy-retirement fix must preserve:

Command as the owner entry point for the new Design Studio;

no duplicate design authority for an eligible bound Channel Hub Verse;

no deletion or corruption of already-stored legacy values merely to hide the UI;

no global removal of the shared action-sheet primitive used by unrelated flows;

no weakening of owner/recipe/contract eligibility;

explicit behavior for unbound/ineligible Channel Hub Verses;

focused tests proving command inventory and intent routing.

Any future profile fix must preserve:

the recipe-owned Channel Hub profile renderer and existing profile intent;

viewer-safe server projection and unknown-key dropping;

self-only profile content editing;

server-issued member-action authority, separate from content editing;

one canonical profile writer with CAS/idempotency/audit guarantees;

Resource Core-owned avatar/banner descriptors and authenticated renditions;

no durable public/signed URL in profile data;

local draft retention on failure, conflict, offline, or authority loss;

unavailable media degrading locally instead of leaking a reason or collapsing an otherwise valid profile;

no profile content in Config Core;

no migration claim unless the failing read path actually depends on it.

The expected narrow production behavior for Verse 151 after a later approved fix is:

exact active owner + exact eligible TESTING binding
  -> one Design Studio command
  -> valid descriptor handoff
  -> successful Bootstrap
  -> Design Studio content renders
  -> no legacy Customize design command or sheet

Do not evaluate the overlay's apparent “massive” size while it is displaying only the full-screen failure state. DS-R3 intentionally designed a global full-screen overlay. Visual-density judgment should occur only after the authorized Studio renders its actual navigation, preview, and controls. Record this as deferred unless successful Bootstrap is restored during a separate authorized fix execution.

12. Verification that may be run locally

Use current repository conventions and only relevant read-only tests. At minimum, identify and run the existing suites covering:

production Design Studio registry/lifecycle eligibility;

recipe-state Design Studio descriptor;

runtime command construction;

frontend descriptor contract/preflight;

Design Studio Bootstrap authority;

production bundle/isolation;

legacy design command registration and intent routing, if tests exist.

profile projection, safe adapter, controller/request ledger, target-race suppression, and Resource descriptor degradation;

profile route/authentication/model contracts that do not mutate shared or production data;

profile migration contract/proof suites only against disposable local PostgreSQL, if already available and side-effect-free.

You may add no test or edit in this execution. If a required regression test does not exist, specify its exact future name, fixture, assertion, and owning suite.

Do not run broad commands that modify evidence, snapshots, databases, or owner files as a side effect. Use disposable/local test authorities only.

13. Final report contract

Return one Markdown report with:

Executive verdict — DIAGNOSED, PARTIALLY_DIAGNOSED, or BLOCKED.

Safety statement — confirm no production mutation, binding transition, SQL, deploy, commit, or push.

Deployment truth — local, Vercel, and Railway SHAs/topology.

New Studio request timeline — recipe state through Bootstrap, with the first failed gate highlighted.

Binding inspection — sanitized exact lifecycle/contract/eligibility facts.

Legacy designer reachability map — registration through sheet mount and persistence capability.

Profile request timeline — trigger through projection, Resource resolution, safe adapter, and rendered state.

Profile migration relevance — installed/uninstalled/unknown and causal/non-causal, with proof.

Three root-cause tables — one per symptom, following §10.

Cross-symptom correlation — shared cause proven or explicitly disproven.

Source/report mismatches — especially any claim that the legacy overlay was archived when no production suppression/removal existed.

Smallest correction plan — separate bounded changes for the new Studio, profile, and legacy designer; no code.

Future closure test plan — unit, contract, browser, production bundle, and live canary checks.

Residual unknowns — only genuinely unproven facts.

Release recommendation — whether Verse 151 should remain TESTING-bound and unsealed while fixes are prepared.

Recommended release posture during investigation:

keep Verse 151 bound in TESTING;

do not seal it;

do not unbind merely because launch fails;

do not use the legacy designer;

do not activate another Verse;

do not deploy until the later correction execution is reviewed.

The report must distinguish:

source-verified;

live-verified;

inferred;

unverified due to access.

14. Stop conditions

Stop and report rather than expanding scope if:

production authentication is unavailable;

accessing deployment metadata would require new credentials or configuration;

the binding state differs from the owner's reported TESTING binding;

a write would be required to reveal the next gate;

current HEAD materially differs from the context packet and the conflict cannot be resolved safely;

the legacy overlay is found to share a writer whose retirement would require data migration;

profile diagnosis would require viewing another member's private projection or performing a save/upload;

another agent is actively editing the same source during this read-only investigation.

An access blocker may reduce the verdict to PARTIALLY_DIAGNOSED; it does not authorize guessing or mutation.

15. Final instruction

Begin with source and deployment recon, then perform the live authenticated read-only certification for the new Design Studio and profile, then trace the legacy designer. Do not fix any issue in this execution. The purpose is to produce a complete, defensible diagnosis that can be converted directly into one narrow correction brief without reopening DS-R5 architecture, weakening profile authority, or repeating the binding operation.

Success means the first failing gates for the new Studio and profile, plus the complete reachability chain for the legacy designer, are all proven from current source and live evidence—with no production mutation.